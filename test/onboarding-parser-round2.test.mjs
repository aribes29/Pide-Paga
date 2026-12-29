import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerTexto } from '../src/onboarding/texto.mjs';
import { estadosAlta } from '../src/onboarding/catalogo.mjs';
import { piemontesaIdentity } from '../src/onboarding/web-branch.mjs';
import { extraerCatalogoWeb } from '../src/onboarding/web-catalog.mjs';
import { extractCandidates } from '../src/onboarding/ocr-candidates.mjs';
import { noProductsDiagnostic } from '../src/onboarding/ocr-interpretar.mjs';

test('price ranges never become valid products; zero-alcohol drink remains a valid label', () => {
  for (const dash of ['—', '–', '-']) {
    for (const range of [
      `Sopa 5,00 ${dash} 6,00 €`,
      `Sopa 5 € ${dash} 6 €`,
      `Sopa — 5,00 ${dash} 6,00 €`,
      `Sopa 5 ${dash} 6 €`,
    ]) {
      const reading = leerTexto(range, 'Texto');
      assert.deepEqual(reading.productos, [], range);
      assert.deepEqual(reading.dudas, [range], range);
    }
  }
  for (const dash of ['—', '–']) {
    const reading = leerTexto(`Cerveza 0,0 ${dash} 3,50 €`, 'Texto');
    assert.equal(reading.productos[0].nombre, 'Cerveza 0,0');
    assert.equal(estadosAlta(reading.productos)[0].price, 350);
    assert.equal(estadosAlta(reading.productos)[0].valid, true);
  }
  assert.equal(leerTexto('Sopa — 5,50 € — Verduras', 'Texto').productos[0].nombre, 'Sopa');
});

test('reject malformed or duplicate competing identity metadata', () => {
  const branch = {
    name: 'La Piemontesa Demo',
    url: 'https://lapiemontesa.com/restaurantes/la-piemontesa-demo/',
  };
  const page = `<link rel="canonical" href="${branch.url}"><meta property="og:title" content="${branch.name} | Restaurante">`;
  assert.equal(piemontesaIdentity(page, branch).tienda.nombre, branch.name);
  for (const ambiguous of [
    '<link rel="canonical" href="https://lapiemontesa.com/other/" broken=>',
    '<link rel="canonical" rel="other" href="https://lapiemontesa.com/other/">',
    '<meta property="og:title" content="Other | Restaurante" broken=>',
  ]) {
    assert.equal(piemontesaIdentity(page + ambiguous, branch), null);
  }
});

const dish =
  '<div class="carta-seccion" id="carta"><h2>Platos</h2><div data-elementor-type="loop-item" class="e-loop-item-123 type-carta-menu has-post-thumbnail"><div class="lp-plato-foto" data-id="abc"></div><div class="lp-plato-txt"><h3>Plato sin precio</h3></div></div></div>';
const base = 'https://example.test/menu';
const selector = '.e-loop-item-123 .elementor-element.elementor-element-abc';
const url = 'https://example.test/dish.png';
const readPhoto = (css) =>
  extraerCatalogoWeb('<style>' + css + '</style>' + dish, base).productos[0].webFotoUrl;
const rule = (declarations) => selector + '{' + declarations + '}';

test('CSS image values preserve literal quoted comments and semicolons', () => {
  for (const photo of [url, url + '?crop=/*v*/', 'https://example.test/dish;v=1.png']) {
    assert.equal(readPhoto(rule('background-image:url("' + photo + '") !important;')), photo);
    assert.equal(
      readPhoto(rule("content:'a; /*not a comment*/'; background-image:url('" + photo + "');")),
      photo,
    );
  }
  assert.equal(
    readPhoto(rule('content:"escaped \\";/*literal*/"; background-image:url("' + url + '");')),
    url,
  );
  assert.equal(readPhoto('/* ignored */' + rule('background-image:url("' + url + '");')), url);
});

test('standalone CSS at-rules preserve valid selector even inside media, without relaxing association rules', () => {
  const valid = rule('background-image:url("' + url + '");');
  const imports = '@import url("/font;name.css"); @charset "UTF-8";';
  assert.equal(readPhoto(imports + valid), url);
  assert.equal(readPhoto('@media (min-width: 700px){' + imports + valid + '}'), url);
  assert.equal(readPhoto('@keyframes ignored{' + imports + valid + '}'), undefined);
  assert.equal(
    readPhoto(
      rule(
        'background-image:url("' +
          url +
          '");background-image:url("https://example.test/other.png")',
      ),
    ),
    undefined,
  );
  assert.equal(readPhoto(rule('background-image:url("' + url + '") unsupported;')), undefined);
  assert.equal(readPhoto('/*' + valid + '*/'), undefined);
});

test('top-level CSS legacy delimiters do not hide an explicitly associated photo', () => {
  const valid = rule('background-image:url("' + url + '");');
  for (const css of [
    '<!--' + valid + '-->',
    '<!--\n' + valid + '\n-->',
    '-->' + valid,
    '<!-- /* legacy */ --> <!-- ' + valid,
    '@charset "UTF-8"; <!--' + valid + '-->',
    '.unrelated{color:red} --> ' + valid,
    '<!-- @media (min-width: 700px){' + valid + '} -->',
  ]) {
    assert.equal(readPhoto(css), url, css);
  }
});

test('CSS legacy delimiters are not discarded inside values, blocks or malformed selectors', () => {
  const valid = rule('background-image:url("' + url + '");');
  assert.equal(readPhoto('@media (min-width: 700px){<!--' + valid + '-->}'), undefined);
  assert.equal(readPhoto('.unrelated <!--' + valid), undefined);
  assert.equal(readPhoto('.unrelated -->' + valid), undefined);
  assert.equal(readPhoto(rule('<!--background-image:url("' + url + '");')), undefined);

  for (const literal of ['<!--', '-->']) {
    assert.equal(
      readPhoto(
        rule(
          'content:"' +
            literal +
            '"; --custom:func(' +
            literal +
            '); background-image:url("' +
            url +
            '");',
        ),
      ),
      url,
    );
    // A delimiter inside a URL must stay intact. The URL parser encodes '<' and '>'.
    const photo = url + '?tag=' + literal;
    assert.equal(readPhoto(rule('background-image:url("' + photo + '");')), new URL(photo).href);
  }
});

test('OCR text fallback removes only stale geometry diagnostic and keeps review warnings', () => {
  const source = 'menu.png';
  const fallback = extractCandidates([], 'Sopa — 5,50\nDato desconocido', 600, 400, source);
  assert.equal(fallback.productos.length, 1);
  assert.equal(fallback.productos[0].nombre, 'Sopa');
  assert.equal(fallback.productos[0].verificar, true);
  assert.equal(fallback.productos[0].origenImagen, true);
  assert.ok(fallback.dudas.includes('Dato desconocido'));
  assert.ok(fallback.dudas.includes(source + ': revisa los nombres y los precios reconocidos.'));
  assert.ok(!fallback.dudas.includes(noProductsDiagnostic(source)));
  assert.ok(
    extractCandidates([], 'Dato desconocido', 600, 400, source).dudas.includes(
      noProductsDiagnostic(source),
    ),
  );
});
