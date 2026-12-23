import test from 'node:test';
import assert from 'node:assert/strict';
import { readPublicSite } from '../src/onboarding/public-web.mjs';
import { extraerSitioWeb } from '../src/onboarding/web-site.mjs';
import { extraerCatalogoWeb } from '../src/onboarding/web-catalog.mjs';
const home = 'https://merchant.example.org/';
const publicDns = async () => [{ address: '93.184.216.34', family: 4 }];
const valid = (url) => new URL(url).href;
const table = (name, price) =>
  '<table><caption>Carta</caption><thead><tr><th>Nombre</th><th>Precio</th></tr></thead><tbody><tr><td>' +
  name +
  '</td><td>' +
  price +
  '</td></tr></tbody></table>';
const jsonLd = (o) => '<script type="application/ld+json">' + JSON.stringify(o) + '</script>';
test('site traversal reads explicit own menu and contact pages only, shares deadline and removes tracking', async () => {
  const requests = [],
    signals = new Set();
  const fixtures = {
    '/':
      '<nav><a href="/menu?utm_source=ads">Carta</a><a href="/contact">Contacto</a><a href="/menu/">Carta</a><a href="/book">Menu</a><a href="/danger?submit=1">Carta</a><a href="/menu.pdf">Carta</a><a href="https://external.example.org/menu">Carta</a><a href="/other">Terms</a><a href="/tracking?token=secret">Carta</a></nav>' +
      jsonLd({ '@type': 'Restaurant', name: 'Local' }),
    '/menu': table('Flan', '3 EUR') + '<a href="/">Inicio</a><a href="/hours">Horario</a>',
    '/contact': jsonLd({
      '@type': 'Restaurant',
      address: 'Calle del comercio 3',
      telephone: '+34000000000',
    }),
    '/hours':
      jsonLd({ '@type': 'Restaurant', openingHours: ['Mo-Fr 10:00-14:00'] }) +
      '<a href="/deeper">Horario</a>',
  };
  const result = await readPublicSite(home, {
    resolve: publicDns,
    fetchDocument: async ({ url, address, signal, maxBytes }) => {
      requests.push(url.href);
      signals.add(signal);
      assert.equal(address, '93.184.216.34');
      assert.ok(maxBytes <= 1024 * 1024);
      assert.ok(fixtures[url.pathname], url.href);
      return { status: 200, html: fixtures[url.pathname] };
    },
  });
  assert.deepEqual(requests, [home, home + 'menu', home + 'contact', home + 'hours']);
  assert.equal(signals.size, 1);
  assert.equal(result.pages.length, 3);
  assert.equal(result.limited, true);
  const r = extraerSitioWeb(result, home, valid);
  assert.equal(r.draft.tienda.nombre, 'Local');
  assert.equal(r.draft.tienda.direccion, 'Calle del comercio 3');
  assert.equal(r.draft.tienda.telefono, '+34000000000');
  assert.equal(r.draft.productos[0].nombre, 'Flan');
  assert.equal(r.draft.productos[0].precio, '3');
  assert.equal(r.draft.productos[0].fuente, home + 'menu');
  assert.deepEqual(r.webEvidence.direccion, [
    { url: home + 'contact', value: 'Calle del comercio 3' },
  ]);
  assert.equal(r.draft.horario[0], '10:00-14:00');
  assert.equal(r.draft.horario[5], '');
  assert.ok(r.webMenuLinks.includes('https://external.example.org/menu'));
  assert.deepEqual(r.webMenuPdfs, [home + 'menu.pdf']);
  assert.equal(r.webCatalogStatus, 'ready');
  assert.equal(r.webPages.length, 4);
});
test('failed or private secondary page never conceals incomplete catalog, no external redirect', async () => {
  const requests = [];
  let resolved = 0;
  const r = await readPublicSite(home, {
    resolve: async () => (++resolved === 1 ? publicDns() : [{ address: '127.0.0.1', family: 4 }]),
    fetchDocument: async ({ url }) => {
      requests.push(url.href);
      return { status: 200, html: '<a href="/menu">Carta</a>' };
    },
  });
  assert.deepEqual(requests, [home]);
  assert.equal(r.warnings[0].code, 'web-dns');
  assert.equal(extraerSitioWeb(r, home, valid).webCatalogStatus, 'partial');
  const s = await readPublicSite(home, {
    resolve: publicDns,
    fetchDocument: async ({ url }) =>
      url.pathname === '/'
        ? { status: 200, html: '<a href="/menu">Carta</a>' }
        : { status: 302, location: 'https://external.example.org/menu' },
  });
  assert.equal(s.pages.length, 0);
  assert.equal(s.warnings[0].code, 'web-redirect');
});
test('site never exceeds aggregate captured bytes, page limit or accepts external helper page', async () => {
  const big = '<a href="/menu">Carta</a>' + 'x'.repeat(1024 * 1024 - 60);
  const requests = [];
  const r = await readPublicSite(home, {
    resolve: publicDns,
    fetchDocument: async ({ url, maxBytes }) => {
      requests.push([url.href, maxBytes]);
      return { status: 200, html: url.pathname === '/' ? big : 'x'.repeat(maxBytes + 1) };
    },
  });
  assert.equal(requests.length, 2);
  assert.ok(requests[1][1] < 100);
  assert.equal(r.pages.length, 0);
  assert.equal(r.warnings.length, 1);
  assert.throws(() =>
    extraerSitioWeb(
      { html: 'x', pages: [{ url: 'https://external.example.org/menu', html: 'x' }] },
      home,
      valid,
    ),
  );
  assert.throws(() =>
    extraerSitioWeb(
      { html: 'x'.repeat(900000), pages: [{ url: home + 'menu', html: 'x'.repeat(200000) }] },
      home,
      valid,
    ),
  );
});
test('semantic business fields and cards read only explicit names, hours and EUR price', () => {
  const html =
    '<main><section itemscope itemtype="https://schema.org/Restaurant"><h1 itemprop="name">Local</h1><address itemprop="address" itemscope itemtype="https://schema.org/PostalAddress"><span itemprop="streetAddress">Calle 4</span><span itemprop="postalCode">43200</span><span itemprop="addressLocality">Reus</span></address><span itemprop="telephone">+34000000000</span><meta itemprop="openingHours" content="Mo-Fr 09:00-12:00"><div itemprop="openingHoursSpecification" itemscope><link itemprop="dayOfWeek" href="https://schema.org/Saturday"><time itemprop="opens" datetime="10:00">10:00</time><time itemprop="closes" datetime="14:00">14:00</time></div></section><section class="menu-section"><h2>Postres</h2><article class="menu-item"><h3>Flan</h3><span class="price">3,50 EUR</span><p class="description">Casero</p></article><article class="menu-item"><h3>Helado</h3><span class="price">4</span></article><article hidden class="menu-item"><h3>Hidden</h3><span class="price">5 EUR</span></article></section><article><h3>Not menu</h3><span class="price">10 EUR</span></article></main>';
  const r = extraerCatalogoWeb(html, home);
  assert.equal(r.tienda.nombre, 'Local');
  assert.equal(r.tienda.direccion, 'Calle 4, 43200, Reus');
  assert.equal(r.tienda.telefono, '+34000000000');
  assert.equal(r.horario[0], '09:00-12:00');
  assert.equal(r.horario[5], '10:00-14:00');
  assert.deepEqual(
    r.productos.map((p) => [p.nombre, p.precio, p.categoria, p.descripcion]),
    [['Flan', '3,50', 'Postres', 'Casero']],
  );
});
test('discrepant shop identity stays unconfirmed with both sources, shared photo not granted automatically', () => {
  const a = {
    url: home,
    html: jsonLd({ '@type': 'Restaurant', name: 'First', address: 'First address' }),
  };
  const page = {
    url: home + 'contact',
    html: jsonLd({ '@type': 'Restaurant', name: 'Second', address: 'Second address' }),
  };
  const result = extraerSitioWeb({ ...a, pages: [page] }, home, valid);
  assert.equal(result.draft.tienda.nombre, '');
  assert.equal(result.draft.tienda.direccion, '');
  assert.equal(result.webEvidence.nombre.length, 2);
  assert.ok(result.draft.dudas.some((d) => d.includes('nombre')));
});
