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
  allowProvisionalPrice?: boolean;
  allowEmptyDescription?: boolean;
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

  /** Todas las incidencias, en el orden histórico del dominio. */
  static validationErrors(draft: ProductDraft): ProductValidationError[] {
    const errors: ProductValidationError[] = [];
    if (!draft.name.trim() || draft.name.length > 120) errors.push('name');
    if (
      (!draft.allowEmptyDescription && !draft.description.trim()) ||
      draft.description.length > 1000
    )
      errors.push('description');
    if (draft.ingredients.length > 1000) errors.push('ingredients');
    if (draft.badge !== null) {
      const { shortName: name, color } = draft.badge;
      if (name === null || color === null || !/^#[0-9a-f]{6}$/i.test(color))
        errors.push('badge-color');
      if (name !== null && (name.length > 24 || /[\x00-\x1f\x7f]/.test(name)))
        errors.push('short-name');
    }
    if (draft.measure !== null) {
      const { quantityMilli: quantity, unit: candidateUnit } = draft.measure;
      const validUnit = units.find((option) => option === candidateUnit);
      if (
        !validUnit ||
        !positiveInteger(quantity, maxQuantityMilli) ||
        (validUnit === 'ud' && quantity % 1000 !== 0)
      )
        errors.push('quantity');
    }
    if (
      !ProductPrice.create(draft.priceCents) &&
      !(draft.allowProvisionalPrice && draft.priceCents === 0)
    )
      errors.push('price');
    return errors;
  }

  static create(draft: ProductDraft): DefinitionResult {
    const first = ProductDefinition.validationErrors(draft)[0];
    if (first) return { error: first };
    return {
      definition: new ProductDefinition(validated, {
        name: draft.name,
        shortName: draft.badge?.shortName ?? null,
        badgeColor: draft.badge?.color?.toUpperCase() ?? null,
        description: draft.description,
        ingredients: draft.ingredients || null,
        quantityMilli: draft.measure?.quantityMilli ?? null,
        unit: draft.measure ? (draft.measure.unit as Unit) : null,
        priceCents: draft.priceCents!,
      }),
    };
  }

  /** Devuelve una copia compatible con el repositorio actual, sin exponer estado interno. */
  toSnapshot(): ProductDetails {
    return { ...this.#details };
  }
}
