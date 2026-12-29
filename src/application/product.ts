import {
  ProductDefinition,
  ProductPrice,
  units,
  type ProductDetails,
  type ProductDraft,
  type ProductValidationError,
} from '../domain/product-definition.ts';
import { readProductPhoto, type ProductPhoto } from './product-photo.ts';

export { units } from '../domain/product-definition.ts';
export { maxPhotoBytes } from './photo-limit.ts';
export { imageType } from './product-photo.ts';

export type NewProduct = ProductDetails & ProductPhoto;

function decimal(raw: string, places: number): number | undefined {
  const match = /^(\d{1,6})(?:[,.](\d{1,3}))?$/.exec(raw);

  if (!match || (match[2]?.length ?? 0) > places) {
    return undefined;
  }

  const value = Number(match[1]) * 10 ** places + Number((match[2] ?? '').padEnd(places, '0'));
  return value > 0 ? value : undefined;
}

export function parseProductPrice(raw: string): number | undefined {
  return ProductPrice.create(decimal(raw.trim(), 2))?.cents;
}

/** A zero draft price is not a sale price. Stock publication is checked separately. */
export function parseProvisionalProductPrice(raw: string): number | undefined {
  return /^0{1,6}(?:[,.]0{1,2})?$/.test(raw.trim()) ? 0 : parseProductPrice(raw);
}

export type ProductFields = {
  [K in
    | 'name'
    | 'shortName'
    | 'badgeColor'
    | 'description'
    | 'ingredients'
    | 'quantity'
    | 'unit'
    | 'price']: string;
};

export type ProductFormField =
  | keyof ProductFields
  | 'category'
  | 'stockUnits'
  | 'saleUnits'
  | 'photo';
export type ProductFieldIssue = { field: ProductFormField; error: string };
export type ProductResult =
  | { product: NewProduct }
  | ({ fields: ProductFields } & ProductFieldIssue);

const validationMessages: Record<ProductValidationError, string> = {
  name: 'Escribe un nombre de entre 1 y 120 caracteres.',
  description: 'Escribe una descripción de entre 1 y 1000 caracteres.',
  ingredients: 'Los ingredientes no pueden superar los 1000 caracteres.',
  'badge-color': 'Elige un color válido para el nombre corto.',
  'short-name': 'Escribe un nombre corto de hasta 24 caracteres.',
  quantity: 'Indica una cantidad positiva y su unidad. Para unidades, usa un número entero.',
  price: 'Indica un precio en euros mayor que cero, con hasta dos decimales.',
};

/** Lectura de datos del formulario; conserva los límites y la detección de duplicados. */
function readProductFields(form: FormData): ProductFields {
  const field = (key: string, max: number) => {
    const entries = form.getAll(key);

    return entries.length === 1 && typeof entries[0] === 'string'
      ? entries[0].trim().slice(0, max + 1)
      : '';
  };

  return {
    name: field('name', 120),
    shortName: field('shortName', 24),
    badgeColor: field('badgeColor', 7),
    description: field('description', 1000),
    ingredients: field('ingredients', 1000),
    quantity: field('quantity', 12),
    unit: field('unit', 2),
    price: field('price', 12),
  };
}

function readProductDraft(
  form: FormData,
  fields: ProductFields,
  allowProvisionalPrice = false,
  allowEmptyDescription = false,
): ProductDraft {
  const badgeSubmitted = form.has('shortName') || form.has('badgeColor');
  const shortNameValid =
    form.getAll('shortName').length === 1 && typeof form.get('shortName') === 'string';

  return {
    name: fields.name,
    description: fields.description,
    ingredients: fields.ingredients,
    badge: badgeSubmitted
      ? {
          shortName: shortNameValid ? fields.shortName : null,
          color: form.getAll('badgeColor').length === 1 ? fields.badgeColor : null,
        }
      : null,
    measure: fields.quantity
      ? { quantityMilli: decimal(fields.quantity, 3), unit: fields.unit }
      : null,
    priceCents: allowProvisionalPrice
      ? parseProvisionalProductPrice(fields.price)
      : parseProductPrice(fields.price),
    allowProvisionalPrice,
    allowEmptyDescription,
  };
}

function issue(error: ProductValidationError, draft: ProductDraft): ProductFieldIssue {
  const field =
    error === 'badge-color'
      ? draft.badge?.shortName === null
        ? 'shortName'
        : 'badgeColor'
      : error === 'short-name'
        ? 'shortName'
        : error === 'quantity' &&
            draft.measure?.quantityMilli !== undefined &&
            !units.some((unit) => unit === draft.measure?.unit)
          ? 'unit'
          : error;
  return { field, error: validationMessages[error] };
}

/** Permite presentar los errores en orden de formulario sin duplicar reglas de dominio. */
export function productInputIssues(
  form: FormData,
  allowProvisionalPrice = false,
  allowEmptyDescription = false,
) {
  const fields = readProductFields(form);
  const draft = readProductDraft(form, fields, allowProvisionalPrice, allowEmptyDescription);
  return {
    fields,
    issues: ProductDefinition.validationErrors(draft).map((error) => issue(error, draft)),
  };
}

/** Fachada compatible: interpreta el formulario, valida el dominio y comprueba la foto. */
export async function validateProduct(
  form: FormData,
  allowProvisionalPrice = false,
  allowEmptyDescription = false,
): Promise<ProductResult> {
  const fields = readProductFields(form);
  const draft = readProductDraft(form, fields, allowProvisionalPrice, allowEmptyDescription);
  const result = ProductDefinition.create(draft);

  if ('error' in result) {
    return { ...issue(result.error, draft), fields };
  }

  const photo = await readProductPhoto(form);

  if ('error' in photo) {
    return { field: 'photo', error: photo.error, fields };
  }

  return {
    product: {
      ...result.definition.toSnapshot(),
      ...photo.value,
    },
  };
}
