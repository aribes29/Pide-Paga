/** Datos de un producto antes de guardarlo, independientes de formularios y persistencia. */
export const units = ['g', 'kg', 'ml', 'l', 'ud'] as const;
export type Unit = (typeof units)[number];

const maxPriceCents = 99_999_999;
const maxQuantityMilli = 999_999_999;

function positiveInteger(value: number | undefined, maximum: number): value is number {
  return value !== undefined && Number.isInteger(value) && value > 0 && value <= maximum;
}

export class ProductPrice {
  readonly #cents: number;

  private constructor(cents: number) {
    if (!positiveInteger(cents, maxPriceCents)) {
      throw new RangeError('Precio de producto inválido.');
    }

    this.#cents = cents;
  }

  static create(cents: number | undefined): ProductPrice | undefined {
    return positiveInteger(cents, maxPriceCents) ? new ProductPrice(cents) : undefined;
  }

  get cents(): number {
    return this.#cents;
  }
}

export type ProductDetails = Readonly<{
  name: string;
  shortName: string | null;
  badgeColor: string | null;
  description: string;
  ingredients: string | null;
  quantityMilli: number | null;
  unit: Unit | null;
  priceCents: number;
}>;

export type ProductDraft = Readonly<{
  name: string;
  description: string;
  ingredients: string;
  badge: Readonly<{ shortName: string | null; color: string | null }> | null;
  measure: Readonly<{ quantityMilli: number | undefined; unit: string }> | null;
  priceCents: number | undefined;
}>;

export type ProductValidationError =
  | 'name'
  | 'description'
  | 'ingredients'
  | 'badge-color'
  | 'short-name'
  | 'quantity'
  | 'price';

type DefinitionResult = { definition: ProductDefinition } | { error: ProductValidationError };

// La instancia solo se crea después de validar todas las reglas de negocio.
const validated = Symbol('validated-product');

export class ProductDefinition {
  readonly #details: ProductDetails;

  private constructor(key: typeof validated, details: ProductDetails) {
    if (key !== validated) {
      throw new TypeError('Usa ProductDefinition.create para crear un producto válido.');
    }

    this.#details = Object.freeze({ ...details });
  }

  static create(draft: ProductDraft): DefinitionResult {
    if (!draft.name.trim() || draft.name.length > 120) {
      return { error: 'name' };
    }
    if (!draft.description.trim() || draft.description.length > 1000) {
      return { error: 'description' };
    }
    if (draft.ingredients.length > 1000) {
      return { error: 'ingredients' };
    }

    let shortName: string | null = null;
    let badgeColor: string | null = null;

    if (draft.badge !== null) {
      const { shortName: name, color } = draft.badge;
      if (name === null || color === null || !/^#[0-9a-f]{6}$/i.test(color)) {
        return { error: 'badge-color' };
      }
      if (name.length > 24 || /[\x00-\x1f\x7f]/.test(name)) {
        return { error: 'short-name' };
      }

      shortName = name;
      badgeColor = color.toUpperCase();
    }

    let quantityMilli: number | null = null;
    let unit: Unit | null = null;

    if (draft.measure !== null) {
      const { quantityMilli: quantity, unit: candidateUnit } = draft.measure;
      const validUnit = units.find((option) => option === candidateUnit);

      if (
        !validUnit ||
        !positiveInteger(quantity, maxQuantityMilli) ||
        (validUnit === 'ud' && quantity % 1000 !== 0)
      ) {
        return { error: 'quantity' };
      }

      quantityMilli = quantity;
      unit = validUnit;
    }

    const price = ProductPrice.create(draft.priceCents);

    if (!price) {
      return { error: 'price' };
    }

    return {
      definition: new ProductDefinition(validated, {
        name: draft.name,
        shortName,
        badgeColor,
        description: draft.description,
        ingredients: draft.ingredients || null,
        quantityMilli,
        unit,
        priceCents: price.cents,
      }),
    };
  }

  /** Devuelve una copia compatible con el repositorio actual, sin exponer estado interno. */
  toSnapshot(): ProductDetails {
    return { ...this.#details };
  }
}
