import { CartVariant } from '../domain/cart-variant.ts';

type CartScope = Readonly<{ session: string; slug: string; id: string; now: number }>;
type CartUnits = { units: number };
type RemovedLine = { product_id: string; units: number };
type ExtraId = { id: string };
type ChangeAction = 'quitar' | 'ajustar' | 'deshacer';
type CartChange =
  | { action: 'quitar'; variant: CartVariant }
  | { action: 'deshacer'; variant: CartVariant; units: number }
  | { action: 'ajustar'; variant: CartVariant; expected: number; step: 1 | -1 };

/** Interpretación de campos, no del transporte HTTP. */
export function parseCartChange(
  fields: Pick<URLSearchParams, 'get' | 'getAll'>,
  action: ChangeAction,
): CartChange | undefined {
  if (fields.getAll('variant').length > 1) return undefined;
  const variant = CartVariant.fromKey(fields.get('variant') ?? '[]');
  if (!variant) return undefined;
  if (action === 'quitar') return { action, variant };

  // Para modificar/restaurar una línea se exige representación decimal exacta:
  // a diferencia del selector de nueva cantidad, aquí no se admiten ceros iniciales.
  const positive = (field: string) => {
    const values = fields.getAll(field);
    return values.length === 1 && /^[1-9][0-9]{0,5}$/.test(values[0])
      ? Number(values[0])
      : undefined;
  };
  if (action === 'deshacer') {
    const units = positive('cantidad');
    return units === undefined ? undefined : { action, variant, units };
  }
  const expected = positive('actual'),
    step = fields.get('paso');
  if (
    expected === undefined ||
    fields.getAll('paso').length !== 1 ||
    (step !== '1' && step !== '-1')
  )
    return undefined;
  return { action, variant, expected, step: step === '1' ? 1 : -1 };
}

export interface CartChangePorts<E extends ExtraId> {
  extras(slug: string, id: string): Promise<E[]>;
  add(
    scope: CartScope,
    units: number,
    extras: readonly string[],
    onlyIfAbsent?: boolean,
  ): Promise<CartUnits | null>;
  remove(scope: CartScope, variant: string): Promise<RemovedLine | null>;
  adjust(
    scope: CartScope,
    variant: string,
    expected: number,
    step: 1 | -1,
  ): Promise<CartUnits | null>;
}

export type AddCartResult<E extends ExtraId> = {
  status: 'invalid-quantity' | 'invalid-extras' | 'unavailable' | 'added';
  extraOptions: E[];
  added: CartUnits | null;
};

export type ChangeCartResult =
  | { action: 'quitar'; removed: RemovedLine | null }
  | { action: 'deshacer' | 'ajustar'; changed: CartUnits | null };

/**
 * Operaciones del carrito. No calcula disponibilidad dinámica ni reserva stock:
 * las escrituras del adaptador revalidan sesión, producto, variantes, límites y stock atómicamente.
 */
export class CartChanges<E extends ExtraId> {
  readonly #ports: CartChangePorts<E>;

  constructor(ports: CartChangePorts<E>) {
    this.#ports = ports;
  }

  async change(scope: CartScope, command: CartChange): Promise<ChangeCartResult> {
    const { action, variant } = command;
    if (action === 'quitar')
      return { action, removed: await this.#ports.remove(scope, variant.key) };
    if (action === 'deshacer')
      return { action, changed: await this.#ports.add(scope, command.units, variant.extras, true) };
    return {
      action,
      changed: await this.#ports.adjust(scope, variant.key, command.expected, command.step),
    };
  }

  async add(
    scope: CartScope,
    units: number | undefined,
    chosen: readonly string[],
    quick: boolean,
  ): Promise<AddCartResult<E>> {
    // Conserva incluso la lectura previa a un error de cantidad, necesaria para volver a mostrar extras.
    const extraOptions =
      chosen.length || !quick ? await this.#ports.extras(scope.slug, scope.id) : [];
    const valid = CartVariant.selectionAvailable(chosen, extraOptions);
    if (units === undefined) return { status: 'invalid-quantity', extraOptions, added: null };
    if (!valid) return { status: 'invalid-extras', extraOptions, added: null };
    const added = await this.#ports.add(scope, units, chosen);
    return { status: added ? 'added' : 'unavailable', extraOptions, added };
  }
}
