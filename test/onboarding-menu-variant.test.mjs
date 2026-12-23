import test from 'node:test';
import assert from 'node:assert/strict';
import { extraerCatalogoWeb } from '../src/onboarding/web-catalog.mjs';
import { combinar, centimos } from '../src/onboarding/catalogo.mjs';
import { extraerSitioWeb } from '../src/onboarding/web-site.mjs';
import { readPublicSite, publicWebUrl } from '../src/onboarding/public-web.mjs';
const source = 'https://chain.example.org/carta/',
  variant = source + '?restaurante=local_prim';
const card = (name, price = '', description = 'Descripcion verificada') =>
  '<div class="e-loop-item carta-menu type-carta-menu" data-elementor-type="loop-item"><div class="lp-plato-txt"><div><h3>' +
  name +
  '</h3></div><div class="elementor-widget-text-editor"><p>' +
  description +
  '</p></div></div><div class="lp-precio-wrap">' +
  price +
  '</div></div>';
const page = (price) =>
  '<html><h1>Nuestra carta</h1><nav><h3>Carta</h3></nav><section><h2>Publicidad</h2><h3>Reserva ahora</h3><p>Texto</p></section><div class="carta-seccion" id="entrantes"><div><h2>Entrantes</h2></div>' +
  card('Focaccia', price) +
  card('Otro plato', price ? '9 EUR' : '') +
  '<div hidden>' +
  card('Invisible', '2 EUR') +
  '</div><h3>Extras</h3><p>Promociones</p></div><div class="carta-seccion" id="postres"><h2>Postres</h2>' +
  card('Flan', price ? '5 EUR' : '') +
  '</div><div><h3>Horario</h3><p>Texto</p></div></html>';
const publicDns = async () => [{ address: '8.8.8.8', family: 4 }];
test('explicit CMS menu cards without prices remain candidates only; excludes headings, hidden records, modifiers and navigation', () => {
  const r = extraerCatalogoWeb(page(''), source);
  assert.deepEqual(
    r.productos.map((p) => [p.nombre, p.categoria, p.precio, p.sinPrecioWeb]),
    [
      ['Focaccia', 'Entrantes', '', true],
      ['Otro plato', 'Entrantes', '', true],
      ['Flan', 'Postres', '', true],
    ],
  );
  assert.ok(r.productos.every((p) => p.verificar && centimos(p.precio) === null && !p.webFotoUrl));
  assert.equal(r.tienda.nombre, '');
  assert.equal(r.tienda.direccion, '');
  assert.equal(r.productos[0].descripcion, 'Descripcion verificada');
});
test('CMS heading sequence, duplicate attributes, alternative price tags and price variants stay safe', () => {
  const html =
    '<div class="carta-seccion" id="pizza"><h2>Pizzas</h2><div class="type-carta-menu" data-elementor-type="loop-item"><img loading="lazy" loading="lazy"><div class="lp-plato-txt"><h3>Pizza</h3></div><span class="plato-precio">8 EUR</span></div><h2>Piccolinas</h2><div class="type-carta-menu" data-elementor-type="loop-item"><div class="lp-plato-txt"><h3>Pizza pequena</h3></div><span class="plato-precio">4 EUR</span><span class="plato-precio">5 EUR</span></div><div hidden="true" hidden="false">' +
    card('Ambiguo', '7 EUR') +
    '</div></div>';
  const r = extraerCatalogoWeb(html, variant);
  assert.deepEqual(
    r.productos.map((p) => [p.nombre, p.categoria, p.precio]),
    [
      ['Pizza', 'Pizzas', '8'],
      ['Pizza pequena', 'Piccolinas', ''],
    ],
  );
  assert.equal(r.productos[1].precioOriginal, '4 EUR / 5 EUR');
});
test('explicit branch prices stay verified and fill only absent prices, not discrepancies', () => {
  const generic = extraerCatalogoWeb(page(''), source),
    local = extraerCatalogoWeb(page('5,30 EUR'), variant);
  assert.deepEqual(
    local.productos.map((p) => p.precio),
    ['5,30', '9', '5'],
  );
  const merged = combinar([generic, local]);
  assert.deepEqual(
    merged.productos.map((p) => p.precio),
    ['5,30', '9', '5'],
  );
  assert.ok(merged.productos.every((p) => p.verificar));
  const ambiguous = combinar([generic, local, extraerCatalogoWeb(page('7 EUR'), variant)]);
  assert.equal(ambiguous.productos[0].precio, '');
  assert.equal(ambiguous.productos[0].precioConflicto, true);
  assert.equal(combinar([ambiguous, generic, local]).productos[0].precio, '');
});
test('variant links only proposed; explicit variant first checks robots and does not crawl generic or arbitrary query', async () => {
  const requests = [];
  const html =
    '<a href="' +
    variant +
    '">Carta</a><a href="/carta/?restaurante=other&token=secret">Carta</a>' +
    page('');
  const fetched = await readPublicSite(source, {
    resolve: publicDns,
    fetchDocument: async ({ url }) => {
      requests.push(url.href);
      return { status: 200, html };
    },
  });
  assert.deepEqual(requests, [source]);
  const r = extraerSitioWeb(fetched, source, (x) => publicWebUrl(x).href);
  assert.deepEqual(r.webMenuLinks, [variant]);
  requests.length = 0;
  const v = await readPublicSite(variant, {
    resolve: publicDns,
    fetchDocument: async ({ url, robots }) => {
      requests.push(url.href);
      return {
        status: 200,
        html: robots ? 'User-agent: *\nDisallow:' : page('5,30 EUR') + '<a href="/">Inicio</a>',
      };
    },
  });
  assert.deepEqual(requests, ['https://chain.example.org/robots.txt', variant]);
  assert.deepEqual(v.pages, []);
  await assert.rejects(
    readPublicSite(variant + '&token=secret', {
      resolve: publicDns,
      fetchDocument: async () => assert.fail('never fetch arbitrary query'),
    }),
  );
  await assert.rejects(
    readPublicSite(variant, {
      resolve: publicDns,
      fetchDocument: async ({ robots }) => {
        assert.equal(robots, true);
        return { status: 200, html: 'User-agent: *\nDisallow: /*?' };
      },
    }),
  );
});
