import {
  DeliveryPolicy,
  type Coverage,
  type DeliveryQuote,
  type DeliveryRules,
} from './delivery-policy.ts';

export type PricedCartLine = Readonly<{
  units: number;
  price_cents: number;
  available: boolean;
}>;

/** Subtotal de las líneas disponibles, expresado en céntimos (sin el envío). */
export function cartSubtotal(cart: readonly PricedCartLine[]): number {
  return cart.reduce((sum, row) => sum + (row.available ? row.units * row.price_cents : 0), 0);
}

type CheckoutRequest = Readonly<{
  cart: readonly PricedCartLine[];
  rules: Readonly<DeliveryRules>;
  submittedSubtotal: number;
  submittedShipping: string;
  now: number;
}>;

export type DeliveryCheckoutProblem =
  | { reason: 'cart-changed' }
  | { reason: 'below-minimum'; minimumCents: number }
  | { reason: 'shipping-changed' };

type CheckoutResult = { checkout: DeliveryCheckout } | { error: DeliveryCheckoutProblem };

const validated = Symbol('validated-delivery-checkout');

/**
 * Presupuesto que ya pasó las comprobaciones del carrito y la configuración.
 * No reserva stock: el repositorio de pedidos sigue revalidando de forma atómica.
 */
export class DeliveryCheckout {
  readonly #policy: DeliveryPolicy;
  readonly #subtotal: number;
  readonly #fee: number;
  readonly #readyAt: number;

  private constructor(
    key: typeof validated,
    policy: DeliveryPolicy,
    subtotal: number,
    fee: number,
    readyAt: number,
  ) {
    if (key !== validated) {
      throw new TypeError(
        'Usa DeliveryCheckout.validateCartQuote para obtener un presupuesto válido.',
      );
    }

    this.#policy = policy;
    this.#subtotal = subtotal;
    this.#fee = fee;
    this.#readyAt = readyAt;
  }

  static validateCartQuote(request: CheckoutRequest): CheckoutResult {
    const { cart, rules, submittedSubtotal, submittedShipping, now } = request;
    const subtotal = cartSubtotal(cart);

    if (subtotal !== submittedSubtotal || !cart.length || cart.some((row) => !row.available)) {
      return { error: { reason: 'cart-changed' } };
    }

    const policy = new DeliveryPolicy(rules);

    if (subtotal < policy.minimumOrderCents) {
      return { error: { reason: 'below-minimum', minimumCents: policy.minimumOrderCents } };
    }

    const fee = policy.shippingFee(subtotal);

    // Preservamos el contrato exacto del dato enviado: por ejemplo, "0222" no es "222".
    if (submittedShipping !== String(fee)) {
      return { error: { reason: 'shipping-changed' } };
    }

    return {
      checkout: new DeliveryCheckout(validated, policy, subtotal, fee, policy.readyAt(now)),
    };
  }

  get subtotal(): number {
    return this.#subtotal;
  }

  /** La comprobación de cobertura sucede después de validar y aprobar el límite de consultas. */
  complete(coverage: Coverage): DeliveryQuote {
    return {
      rules: this.#policy.toSnapshot(),
      fee: this.#fee,
      readyAt: this.#readyAt,
      coverage,
    };
  }
}
