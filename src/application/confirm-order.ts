import { DeliveryCheckout, type PricedCartLine } from '../domain/delivery-checkout.ts';
import type { Coverage, DeliveryQuote, DeliveryRules } from '../domain/delivery-policy.ts';
import { validOrderId } from '../domain/order-id.ts';
import { selectPayment, type PaymentSelection, type PaymentState } from './store-payment-state.ts';

type Point = Readonly<{ id: string; kind: 'table' | 'pickup' }>;
type Scope = Readonly<{ session: string; slug: string; now: number }>;
type OrderReceipt = Readonly<{ id: string }>;
type Limit =
  | { allowed: true }
  | { allowed: false; status: 429 | 503; seconds: number; message: string };

export type ConfirmOrderInput<P extends Point> = Scope &
  Readonly<{
    id: string;
    total: number;
    point: P | null;
    chosen: string | null;
    address: string;
    shipping: string;
    paymentValues: readonly string[];
    pickupAvailable: boolean;
    takeawayPointId?: string;
    expectedTakeawayPointId?: string | null;
    viaPickupQr?: boolean;
    rules: DeliveryRules | null;
    payments?: PaymentState;
  }>;

export type PlaceOrder = Scope &
  Readonly<{
    id: string;
    total: number;
    pointId: string | null;
    homeAddress: string | null;
    payment: PaymentSelection | null;
    quote: DeliveryQuote | null;
    requireTakeaway?: boolean;
    viaPickupQr?: boolean;
  }>;

/**
 * Puertos de la confirmación. place debe revalidar sesión, carrito, stock,
 * punto, reparto y configuración de pago en la misma operación atómica.
 */
export interface ConfirmOrderPorts<P extends Point> {
  receipt(scope: Scope, id: string): Promise<OrderReceipt | null>;
  account(scope: Scope): Promise<{ google_subject: string } | null>;
  consume(action: 'checkout' | 'delivery-geocode', account: string, now: number): Promise<Limit>;
  publicPoint(slug: string, id: string): Promise<P | null>;
  cart(scope: Scope): Promise<readonly PricedCartLine[]>;
  hasGeocoder(rules: DeliveryRules): boolean;
  coverage(rules: DeliveryRules, address: string): Promise<Coverage>;
  place(input: PlaceOrder): Promise<OrderReceipt | null>;
  paymentState(slug: string): Promise<PaymentState>;
  homeDeliveryAvailable(slug: string): Promise<boolean>;
}

export type ConfirmOrderProblem =
  | { reason: 'home-unavailable' }
  | { reason: 'address-empty' }
  | { reason: 'address-invalid' }
  | { reason: 'point-unavailable' }
  | { reason: 'point-required' }
  | { reason: 'payment-unavailable' }
  | { reason: 'cart-changed' }
  | { reason: 'below-minimum'; minimumCents: number }
  | { reason: 'shipping-changed' }
  | { reason: 'payment-changed' }
  | { reason: 'home-disabled' }
  | { reason: 'point-disabled' }
  | { reason: 'stock-or-cart-changed' };

export type ConfirmOrderResult<P extends Point> =
  | { status: 'confirmed'; orderId: string; point: P | null }
  | { status: 'unauthorized' }
  | { status: 'limited'; limit: Extract<Limit, { allowed: false }>; point: P | null }
  | {
      status: 'rejected';
      problem: ConfirmOrderProblem;
      point: P | null;
      homeAddress: string | undefined;
    };

/** Orquesta la confirmación; no conoce HTTP, HTML, D1 ni proveedores de mapas. */
export class ConfirmCustomerOrder<P extends Point> {
  readonly #ports: ConfirmOrderPorts<P>;

  constructor(ports: ConfirmOrderPorts<P>) {
    this.#ports = ports;
  }

  async execute(input: ConfirmOrderInput<P>): Promise<ConfirmOrderResult<P>> {
    const { id, total, chosen, rules, payments, now, slug, session } = input;
    const scope = { session, slug, now };
    const ports = this.#ports;
    let point = input.point;
    let homeAddress: string | undefined;
    const reject = (problem: ConfirmOrderProblem): ConfirmOrderResult<P> => ({
      status: 'rejected',
      problem,
      point,
      homeAddress,
    });

    // Reintentar un pedido existente no consume otra cuota ni repite la escritura.
    const previous = await ports.receipt(scope, id);
    if (previous) return { status: 'confirmed', orderId: previous.id, point };
    const actor = await ports.account(scope);
    if (!actor) return { status: 'unauthorized' };
    const budget = await ports.consume('checkout', actor.google_subject, now);
    if (!budget.allowed) return { status: 'limited', limit: budget, point };

    if (chosen === 'domicilio') {
      const address = input.address.trim();
      homeAddress = address.slice(0, 240);
      if (!rules) return reject({ reason: 'home-unavailable' });
      if (!address || address.length > 240 || /[\x00-\x1f\x7f]/.test(address))
        return reject({ reason: address ? 'address-invalid' : 'address-empty' });
      point = null;
    } else if (chosen === 'para-llevar') {
      const expected = input.expectedTakeawayPointId;
      const selected =
        expected && expected === input.takeawayPointId && validOrderId.test(expected)
          ? await ports.publicPoint(slug, expected)
          : null;
      if (!selected || selected.kind !== 'pickup' || point?.kind === 'table')
        return reject({ reason: 'point-unavailable' });
      point = selected;
    } else if (chosen) {
      const selected = validOrderId.test(chosen) ? await ports.publicPoint(slug, chosen) : null;
      if (!selected || selected.kind !== 'pickup' || point?.kind === 'table')
        return reject({ reason: 'point-unavailable' });
      point = selected;
    } else if (!point && (input.pickupAvailable || !!rules)) {
      return reject({ reason: 'point-required' });
    }

    let payment: PaymentSelection | null = null;
    if (payments?.raw) {
      payment = selectPayment(
        payments,
        homeAddress !== undefined || point?.kind === 'pickup',
        input.paymentValues,
      );
      if (!payment) return reject({ reason: 'payment-unavailable' });
    }

    let quote: DeliveryQuote | null = null;
    if (homeAddress !== undefined && rules) {
      const prepared = DeliveryCheckout.validateCartQuote({
        cart: await ports.cart(scope),
        rules,
        submittedSubtotal: total,
        submittedShipping: input.shipping,
        now,
      });
      if ('error' in prepared) return reject(prepared.error);
      if (ports.hasGeocoder(rules)) {
        const geocodeBudget = await ports.consume('delivery-geocode', actor.google_subject, now);
        if (!geocodeBudget.allowed) return { status: 'limited', limit: geocodeBudget, point };
      }
      quote = prepared.checkout.complete(await ports.coverage(rules, homeAddress));
    }

    const order = await ports.place({
      ...scope,
      id,
      total,
      pointId: point?.id ?? null,
      homeAddress: homeAddress ?? null,
      payment,
      quote,
      ...(point && point.id === input.takeawayPointId ? { requireTakeaway: true } : {}),
      ...(input.viaPickupQr &&
      point?.kind === 'pickup' &&
      point.id === input.point?.id &&
      point.id !== input.takeawayPointId
        ? { viaPickupQr: true }
        : {}),
    });
    if (order) return { status: 'confirmed', orderId: order.id, point };

    // Diagnóstico posterior al intento atómico: mantiene el orden de prioridad.
    if (slug === 'noctiva' && (await ports.paymentState(slug)).raw !== payments?.raw)
      return reject({ reason: 'payment-changed' });
    if (homeAddress !== undefined && !(await ports.homeDeliveryAvailable(slug)))
      return reject({ reason: 'home-disabled' });
    if (point && !(await ports.publicPoint(slug, point.id)))
      return reject({ reason: 'point-disabled' });
    return reject({ reason: 'stock-or-cart-changed' });
  }
}
