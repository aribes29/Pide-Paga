import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { leerTexto } from '../src/onboarding/texto.mjs';
import { combinar, estadosAlta, tipos } from '../src/onboarding/catalogo.mjs';
import { safeLogoSvg } from '../src/onboarding/safe-logo-svg.mjs';
import { piemontesaIdentity } from '../src/onboarding/web-branch.mjs';
import { htmlSemantico } from '../src/onboarding/web-table.mjs';
import { interpretarImagen, regionesDescripcion } from '../src/onboarding/ocr-interpretar.mjs';
import { countV2, uiV2 } from '../src/onboarding/ui-v2-language.mjs';

test('price evidence does not discard foreign currency or a zero decimal in the dish name', () => {
  for (const currency of ['CAD', 'AUD', 'MXN', 'COP', 'ARS', 'BRL']) {
    const source = leerTexto('Café ' + currency + ' 4.00', 'Texto');
    assert.equal(source.productos.length, 0);
    assert.equal(source.dudas.length, 1);
  }
  const source = leerTexto('Cerveza 0,0 — 3,50 €', 'Texto');
  assert.equal(source.productos[0].nombre, 'Cerveza 0,0');
  assert.equal(estadosAlta(source.productos)[0].price, 350);
});

test('a newly conflicting price revokes earlier confirmation', () => {
  const prior = leerTexto('Entrantes\nSopa — 5 €', 'Carta');
  prior.productos[0].precioConfirmado = true;
  const incoming = leerTexto('Entrantes\nSopa — 6 €', 'Otra carta');
  const merged = combinar([prior, incoming]);
  assert.equal(merged.productos[0].precioConfirmado, false);
  assert.equal(estadosAlta(merged.productos)[0].valid, false);
});

test('malformed SVG and branch attributes are bounded and ambiguous metadata rejected', () => {
  const start = performance.now();
  assert.equal(safeLogoSvg('<svg ' + ' '.repeat(170000)), false);
  const branch = {
    name: 'La Piemontesa Demo',
    url: 'https://lapiemontesa.com/restaurantes/la-piemontesa-demo/',
  };
  const identity =
    '<link rel="canonical" href="' +
    branch.url +
    '"><meta property="og:title" content="' +
    branch.name +
    ' | Restaurante">';
  assert.equal(
    piemontesaIdentity(
      identity.replace('rel="canonical"', 'rel=alternate rel="canonical"'),
      branch,
    ),
    null,
  );
  assert.equal(
    piemontesaIdentity(identity + '<meta property="og:image">', branch).identity.cabecera,
    undefined,
  );
  assert.equal(
    piemontesaIdentity(identity + '<meta property="og:image" content="">', branch).identity
      .cabecera,
    undefined,
  );
  assert.equal(
    piemontesaIdentity(identity + '<meta property="og:image" content="/cover.png">', branch)
      .identity.cabecera,
    'https://lapiemontesa.com/cover.png',
  );
  assert.equal(
    piemontesaIdentity(identity.replace('<link ', '<link ' + 'a'.repeat(160000) + ' '), branch)
      .tienda.nombre,
    branch.name,
  );
  assert.ok(performance.now() - start < 2500);
});

test('CSS catalog associations exclude comments, templates and wrong selector targets', () => {
  const dish =
    '<div class="carta-seccion" id="carta"><h2>Platos</h2><div data-elementor-type="loop-item" class="e-loop-item-123 type-carta-menu has-post-thumbnail"><div class="lp-plato-foto" data-id="abc"></div><div class="lp-plato-txt"><h3>Plato sin precio</h3></div></div></div>';
  const selector = '.e-loop-item-123 .elementor-element.elementor-element-abc';
  const rule = selector + '{background-image:url("https://example.test/dish.png");}';
  const read = (style) => htmlSemantico(style + dish, (x) => x, 'fixture').productos[0].webFotoUrl;
  assert.equal(read('<style>' + rule + '</style>'), 'https://example.test/dish.png');
  assert.equal(
    read('<style>@media(min-width: 700px){' + rule + '}</style>'),
    'https://example.test/dish.png',
  );
  for (const source of [
    '<!--<style>' + rule + '</style>-->',
    '<template><style>' + rule + '</style></template>',
    '<style>/*' + rule + '*/</style>',
    '<style>' +
      selector +
      ' + .other{background-image:url("https://example.test/wrong.png")}</style>',
    '<style>:not(' + selector + '){background-image:url("https://example.test/wrong.png")}</style>',
    '<style>/*' + 'x'.repeat(100000) + '*/</style>',
  ])
    assert.equal(read(source), undefined);
});

const word = (text, x, y, width = 40, height = 12) => ({ text, x, y, width, height });
const line = (...words) => ({ text: words.map((x) => x.text).join(' '), words });
test('OCR headings containing prices are products, including detached prices', () => {
  for (const separated of [true, false]) {
    const a = word('Helados', 20, 30, 65),
      b = word('€5', 140, 30, 25);
    const reading = interpretarImagen(
      {
        ancho: 600,
        alto: 400,
        lineas: [
          ...(separated ? [line(a), line(b)] : [line(a, b)]),
          line(word('Cafe', 20, 80, 40), word('€3', 140, 80, 25)),
        ],
      },
      'menu',
    );
    assert.deepEqual(
      reading.productos.map((p) => [p.nombre, p.categoria]),
      [
        ['Helados', ''],
        ['Cafe', ''],
      ],
    );
  }
});
test('count grammar, commerce locales and bilingual alias data', () => {
  assert.equal(countV2(1, 1, 'es'), '1 producto válido · 1 pendiente y oculto al cliente.');
  for (const lang of ['ca', 'en', 'fr', 'de', 'nl'])
    for (const kind of Object.values(tipos)) assert.ok(uiV2(kind, lang));
  assert.equal(uiV2('Heladería', 'en'), 'Ice cream shop');
  const index = JSON.parse(
    readFileSync(new URL('../src/data/es-localities.json', import.meta.url), 'utf8'),
  );
  const aliases = JSON.parse(
    readFileSync(new URL('../src/data/es-locality-aliases.json', import.meta.url), 'utf8'),
  );
  for (const [full, a, b] of [
    ['alicantealacant', 'alicante', 'alacant'],
    ['pamplonairuna', 'pamplona', 'iruna'],
  ]) {
    assert.ok(aliases[a].includes(full));
    assert.ok(aliases[b].includes(full));
  }
  for (const [alias, keys] of Object.entries(aliases)) {
    assert.ok(alias && keys.length && new Set(keys).size === keys.length);
    assert.ok(keys.every((key) => index.cities[key]?.length));
  }
});

test('OCR description crop stops before an overlapping displaced heading', () => {
  const size = { ancho: 600, alto: 300 };
  const geometry = {
    ...size,
    lineas: [
      line(word('Cake', 20, 40, 140, 12)),
      line(word('Beverages', 70, 80, 90, 20)),
      line(word('Fresh cold drinks', 70, 101, 80, 6)),
    ],
  };
  const crops = regionesDescripcion(geometry, [
    {
      nombre: 'Cake',
      descripcion: '',
      posiciones: [{ x: 20 / 600, y: 40 / 300, w: 140 / 600, h: 12 / 300 }],
    },
  ]);
  assert.equal(crops.length, 1);
  assert.ok(crops[0].y + crops[0].height < 80);
});
