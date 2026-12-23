import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ProductDefinition,
  ProductPrice,
  type ProductDraft,
} from '../src/domain/product-definition.ts';
import { imageType, parseProductPrice, validateProduct } from '../src/application/product.ts';

const validDraft: ProductDraft = {
  name: 'Producto',
  description: 'Descripción',
  ingredients: '',
  badge: null,
  measure: null,
  priceCents: 350,
};

function formWith(overrides: Record<string, string> = {}): FormData {
  const form = new FormData();
  const values = {
    name: 'Producto',
    description: 'Descripción',
    ingredients: '',
    quantity: '',
    unit: '',
    price: '3,50',
    ...overrides,
  };

  for (const [key, value] of Object.entries(values)) {
    form.set(key, value);
  }

  return form;
}

test('precio de producto: valor monetario entero, límites actuales, coma y punto', () => {
  for (const [raw, cents] of [
    ['0,01', 1],
    [' 3.50 ', 350],
    ['000001,01', 101],
    ['999999.99', 99_999_999],
  ] as const) {
    assert.equal(parseProductPrice(raw), cents);
    assert.equal(ProductPrice.create(cents)?.cents, cents);
  }

  for (const raw of ['0', '0.00', '1.001', '1e2', '1,', '1.000,00', '-1', '1000000']) {
    assert.equal(parseProductPrice(raw), undefined);
  }

  for (const cents of [0, -1, 0.5, 100_000_000, Infinity, NaN, undefined]) {
    assert.equal(ProductPrice.create(cents), undefined);
  }

  assert.throws(() => Reflect.construct(ProductPrice, [-1]), RangeError);
});

test('la definición de producto controla su creación y protege su estado', () => {
  const badge = { shortName: '', color: '#aabbcc' };
  const measure = { quantityMilli: 250, unit: 'kg' };
  const draft = { ...validDraft, badge, measure };
  const result = ProductDefinition.create(draft);
  assert.ok('definition' in result);

  draft.name = 'Otro nombre';
  badge.color = '#000000';
  measure.quantityMilli = 500;

  const snapshot = result.definition.toSnapshot();
  assert.deepEqual(snapshot, {
    name: 'Producto',
    shortName: '',
    badgeColor: '#AABBCC',
    description: 'Descripción',
    ingredients: null,
    quantityMilli: 250,
    unit: 'kg',
    priceCents: 350,
  });
  assert.equal(Object.getPrototypeOf(snapshot), Object.prototype);
  Object.assign(snapshot, { priceCents: 0 });
  assert.equal(result.definition.toSnapshot().priceCents, 350);
  assert.throws(() => Reflect.construct(ProductDefinition, [Symbol(), snapshot]), TypeError);
});

test('el dominio controla límites de nombre, descripción, distintivo, cantidad y precio', () => {
  const longest = ProductDefinition.create({
    ...validDraft,
    name: 'n'.repeat(120),
    description: 'd'.repeat(1000),
    ingredients: 'i'.repeat(1000),
    badge: { shortName: 'c'.repeat(24), color: '#fFeEcc' },
    measure: { quantityMilli: 999_999_999, unit: 'g' },
    priceCents: 99_999_999,
  });

  assert.ok('definition' in longest);

  const invalidCases: Array<[Partial<ProductDraft>, string]> = [
    [{ name: ' ' }, 'name'],
    [{ name: 'n'.repeat(121) }, 'name'],
    [{ description: ' ' }, 'description'],
    [{ description: 'd'.repeat(1001) }, 'description'],
    [{ ingredients: 'i'.repeat(1001) }, 'ingredients'],
    [{ badge: { shortName: null, color: '#aabbcc' } }, 'badge-color'],
    [{ badge: { shortName: '', color: '#abc' } }, 'badge-color'],
    [{ badge: { shortName: 'c'.repeat(25), color: '#aabbcc' } }, 'short-name'],
    [{ badge: { shortName: 'a\nb', color: '#aabbcc' } }, 'short-name'],
    [{ measure: { quantityMilli: 1250, unit: 'ud' } }, 'quantity'],
    [{ measure: { quantityMilli: undefined, unit: 'g' } }, 'quantity'],
    [{ measure: { quantityMilli: 0, unit: 'g' } }, 'quantity'],
    [{ measure: { quantityMilli: 1000, unit: 'xx' } }, 'quantity'],
    [{ measure: { quantityMilli: 1000.5, unit: 'g' } }, 'quantity'],
    [{ measure: { quantityMilli: 1_000_000_000, unit: 'g' } }, 'quantity'],
    [{ priceCents: 0 }, 'price'],
  ];

  for (const [input, error] of invalidCases) {
    assert.deepEqual(ProductDefinition.create({ ...validDraft, ...input }), { error });
  }

  assert.ok(
    'definition' in
      ProductDefinition.create({
        ...validDraft,
        measure: { quantityMilli: 1000, unit: 'ud' },
      }),
  );
});

test('validateProduct mantiene el DTO y distingue distintivo omitido de distintivo vacío', async () => {
  const noBadge = await validateProduct(formWith());
  assert.deepEqual(noBadge, {
    product: {
      name: 'Producto',
      shortName: null,
      badgeColor: null,
      description: 'Descripción',
      ingredients: null,
      quantityMilli: null,
      unit: null,
      priceCents: 350,
      photo: null,
      photoType: null,
    },
  });

  const withBadge = await validateProduct(
    formWith({
      shortName: '',
      badgeColor: '#aabbcc',
      quantity: '0,250',
      unit: 'kg',
    }),
  );

  assert.ok('product' in withBadge);
  assert.equal(withBadge.product.shortName, '');
  assert.equal(withBadge.product.badgeColor, '#AABBCC');
  assert.equal(withBadge.product.quantityMilli, 250);
  assert.equal(withBadge.product.unit, 'kg');
});

test('conserva literalmente la precedencia de los errores de dominio y de foto', async () => {
  const form = formWith({
    name: '',
    description: '',
    ingredients: 'i'.repeat(1001),
    shortName: 'c'.repeat(25),
    badgeColor: '#abc',
    quantity: '1,25',
    unit: 'ud',
    price: '0',
  });
  form.set('photo', 'archivo');

  const sequence: Array<[string, () => void]> = [
    ['Escribe un nombre de entre 1 y 120 caracteres.', () => form.set('name', 'Producto')],
    [
      'Escribe una descripción de entre 1 y 1000 caracteres.',
      () => form.set('description', 'Descripción'),
    ],
    ['Los ingredientes no pueden superar los 1000 caracteres.', () => form.set('ingredients', '')],
    ['Elige un color válido para el nombre corto.', () => form.set('badgeColor', '#aabbcc')],
    ['Escribe un nombre corto de hasta 24 caracteres.', () => form.set('shortName', 'Corto')],
    [
      'Indica una cantidad positiva y su unidad. Para unidades, usa un número entero.',
      () => form.set('quantity', '1'),
    ],
    [
      'Indica un precio en euros mayor que cero, con hasta dos decimales.',
      () => form.set('price', '1'),
    ],
    ['Selecciona una foto de hasta 1,5 MB.', () => form.delete('photo')],
  ];

  for (const [expected, fix] of sequence) {
    const result = await validateProduct(form);
    assert.ok('error' in result);
    assert.equal(result.error, expected);
    assert.ok('fields' in result);
    fix();
  }

  assert.ok('product' in (await validateProduct(form)));
});

test('campos malformados y repetidos conservan las reglas de formulario anteriores', async () => {
  const duplicate = formWith();
  duplicate.append('name', 'Duplicado');
  duplicate.append('price', 'Duplicado');
  const result = await validateProduct(duplicate);

  assert.ok('error' in result);
  assert.equal(result.error, 'Escribe un nombre de entre 1 y 120 caracteres.');
  assert.equal(result.fields.name, '');
  assert.equal(result.fields.price, '');

  const badgeMissingName = await validateProduct(formWith({ badgeColor: '#aabbcc' }));
  assert.ok('error' in badgeMissingName);
  assert.equal(badgeMissingName.error, 'Elige un color válido para el nombre corto.');

  const excess = await validateProduct(formWith({ name: 'n'.repeat(123) }));
  assert.ok('error' in excess);
  assert.equal(excess.fields.name.length, 121);
});

test('imageType conserva la comprobación técnica y validateProduct sus errores de foto', async () => {
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf5sAAAAASUVORK5CYII=',
    'base64',
  );

  assert.equal(imageType(png), 'image/png');
  assert.equal(imageType(new Uint8Array([0, 1, 2])), undefined);

  const form = formWith();
  form.set('photo', new File([png], 'foto.png', { type: 'image/png' }));
  const withPhoto = await validateProduct(form);

  assert.ok('product' in withPhoto);
  assert.equal(withPhoto.product.photoType, 'image/png');
  assert.deepEqual(new Uint8Array(withPhoto.product.photo!), new Uint8Array(png));

  form.set('photo', new File([], 'vacia.png', { type: 'image/png' }));
  const empty = await validateProduct(form);
  assert.ok('error' in empty);
  assert.equal(empty.error, 'La foto está vacía. Elige otra o deja el campo sin rellenar.');

  form.set('photo', new File([png], 'foto.jpg', { type: 'image/jpeg' }));
  const wrongType = await validateProduct(form);
  assert.ok('error' in wrongType);
  assert.equal(wrongType.error, 'Usa una foto válida en formato JPEG, PNG o WebP.');

  form.append('photo', new File([png], 'foto2.png', { type: 'image/png' }));
  const duplicate = await validateProduct(form);
  assert.ok('error' in duplicate);
  assert.equal(duplicate.error, 'Selecciona una foto de hasta 1,5 MB.');
});
