import test from 'node:test';
import assert from 'node:assert/strict';
import { extraerCatalogoWeb } from '../src/onboarding/web-catalog.mjs';
import { combinar } from '../src/onboarding/catalogo.mjs';
const web = (data) => '<script type="application/ld+json">' + JSON.stringify(data) + '</script>';
test('extracts structured menu, address and explicit EUR prices without executing scripts', () => {
  const b = combinar([
    extraerCatalogoWeb(
      '<script>throw 1</script>' +
        web({
          '@type': 'Restaurant',
          name: 'Local',
          address: { streetAddress: 'Calle Uno', addressLocality: 'Reus' },
          openingHoursSpecification: {
            dayOfWeek: 'https://schema.org/Monday',
            opens: '10:00',
            closes: '16:00',
          },
          hasMenu: {
            '@type': 'Menu',
            hasMenuSection: {
              '@type': 'MenuSection',
              name: 'Platos',
              hasMenuItem: [
                {
                  '@type': 'MenuItem',
                  name: 'Sopa',
                  description: 'Casera',
                  image: 'https://evil.invalid/foo',
                  offers: { price: 8.5, priceCurrency: 'EUR' },
                },
              ],
            },
          },
        }),
      'https://example.test',
    ),
  ]);
  assert.equal(b.tienda.nombre, 'Local');
  assert.equal(b.tienda.tipo, 'restaurante');
  assert.equal(b.tienda.direccion, 'Calle Uno, Reus');
  assert.equal(b.horario[0], '10:00-16:00');
  assert.equal(b.productos[0].precio, '8,5');
  assert.equal(b.productos[0].categoria, 'Platos');
  assert.equal(b.productos[0].verificar, true);
  assert.equal(b.productos[0].fuente, 'https://example.test');
  assert.equal(b.productos[0].ingredientes, '');
  assert.equal(b.productos[0].foto, undefined);
});
test('does not infer price, currency, remote menu or ingredients', () => {
  const r = extraerCatalogoWeb(
    web({
      '@type': 'BarOrPub',
      name: 'Bar',
      hasMenu: {
        hasMenuItem: [
          { '@type': 'MenuItem', name: 'Copa', offers: { price: 5, priceCurrency: 'USD' } },
          { '@type': 'MenuItem', name: 'Agua' },
        ],
      },
    }),
    'https://example.test',
  );
  assert.equal(r.tienda.tipo, 'cocteleria');
  assert.deepEqual(
    r.productos.map((p) => p.precio),
    ['', ''],
  );
  assert.equal(r.dudas.length, 2);
  assert.equal(
    extraerCatalogoWeb(
      web({ '@type': 'Restaurant', name: 'Otro', hasMenu: 'https://example.test/menu' }),
      'https://example.test',
    ).productos.length,
    0,
  );
});
test('invalid or malicious unstructured markup is inert', () => {
  const r = extraerCatalogoWeb(
    '<script type="application/ld+json">broken</script><script data-type="application/ld+json">{"@type":"Restaurant","name":"wrong"}</script>',
    'x',
  );
  assert.equal(r.tienda.nombre, '');
  assert.equal(r.productos.length, 0);
  assert.throws(() => extraerCatalogoWeb('a'.repeat(1024 * 1024 + 1), 'x'));
});

test('propone la identidad propia sin descargar imágenes ni aceptar dominios externos', () => {
  const result = combinar([
    extraerCatalogoWeb(
      '<script>const text = \'<meta name="theme-color" content="#FF0000">\';</script>' +
        '<meta name="theme-color" content="#123456"><meta property="og:image" content="/cabecera.jpg">' +
        web({
          '@type': 'Restaurant',
          name: 'Local',
          logo: { url: '/logo.png' },
          image: 'https://otro.invalid/imagen.jpg',
        }),
      'https://restaurant.example.org/menu',
    ),
  ]);
  assert.deepEqual(result.webIdentity, {
    color: '#123456',
    logo: 'https://restaurant.example.org/logo.png',
    cabecera: 'https://restaurant.example.org/cabecera.jpg',
  });
  assert.equal(result.productos.length, 0);
  const external = extraerCatalogoWeb(
    web({
      '@type': 'Restaurant',
      name: 'Local',
      image: 'https://otro.invalid/b.jpg',
      logo: 'javascript:alert(1)',
    }),
    'https://restaurant.example.org',
  );
  assert.equal(external.webIdentity, undefined);
});

test('mezcla solo coincidencias inequívocas entre web y OCR y señala precios discrepantes', () => {
  const reading = extraerCatalogoWeb(
    web({
      '@type': 'Restaurant',
      name: 'Local',
      hasMenu: {
        hasMenuSection: {
          '@type': 'MenuSection',
          name: 'Bebidas',
          hasMenuItem: {
            '@type': 'MenuItem',
            name: 'Café',
            offers: { price: 2, priceCurrency: 'EUR' },
          },
        },
      },
    }),
    'https://restaurant.example.org',
  );
  const ocr = {
    ...reading,
    webIdentity: undefined,
    productos: [
      {
        ...reading.productos[0],
        origenWeb: false,
        origenImagen: true,
        precio: '2,50',
        precioOriginal: '2,50 EUR',
        fuente: 'foto-1.png',
        cita: 'Café 2,50 EUR',
        extras: [],
      },
    ],
  };
  for (const readings of [
    [reading, ocr],
    [ocr, reading],
  ]) {
    const merged = combinar(readings);
    assert.equal(merged.productos.length, 1);
    assert.equal(merged.productos[0].precio, '');
    assert.equal(merged.productos[0].verificar, true);
    assert.match(merged.productos[0].fuente, /foto-1.png/);
    assert.match(merged.productos[0].fuente, /restaurant.example.org/);
    assert.ok(merged.dudas.some((d) => d.includes('Café')));
  }
  const different = { ...ocr, productos: [{ ...ocr.productos[0], categoria: 'Postres' }] };
  assert.equal(combinar([reading, different]).productos.length, 2);
});

const tabla = (filas) =>
  '<table><caption>Carta del local</caption><thead><tr><th>Nombre</th><th>Precio</th><th>Categoría</th><th>Descripción</th></tr></thead><tbody>' +
  filas +
  '</tbody></table>';
const fila = (nombre, precio, cat = 'Bebidas', desc = '') =>
  '<tr><td>' +
  nombre +
  '</td><td>' +
  precio +
  '</td><td>' +
  cat +
  '</td><td>' +
  desc +
  '</td></tr>';
test('HTML visible menu table extracts explicit EUR without inventing fields', () => {
  const b = extraerCatalogoWeb(
    '<html><body>' +
      tabla(
        fila('Café', '2,50 &euro;', 'Bebidas', 'Casero') +
          fila('Agua', '1.75 EUR', 'Bebidas', 'Sin gas'),
      ) +
      '</body></html>',
    'https://fixture.test/menu',
  );
  assert.deepEqual(
    b.productos.map((p) => [p.nombre, p.precio, p.categoria, p.descripcion, p.origenWeb]),
    [
      ['Café', '2,50', 'Bebidas', 'Casero', true],
      ['Agua', '1,75', 'Bebidas', 'Sin gas', true],
    ],
  );
});
test('HTML tables reject hidden content, nav, linked rows, multiple prices and absent currency', () => {
  const visible = tabla(
    fila('A', '2') +
      fila('B', '2 € / 3 €') +
      fila('<a href="https://evil.test/">C</a>', '3 EUR') +
      fila('&lt;img src=x&gt;', '3 EUR') +
      fila('D', '4 EUR'),
  );
  const b = extraerCatalogoWeb(
    '<html><body><nav>' +
      tabla(fila('Nav', '3 EUR')) +
      '</nav><div hidden>' +
      tabla(fila('Hidden', '3 EUR')) +
      '</div><div style="display:none">' +
      tabla(fila('Invisible', '3 EUR')) +
      '</div><script>throw 1</script>' +
      visible +
      '</body></html>',
    'https://fixture.test/menu',
  );
  assert.deepEqual(
    b.productos.map((p) => p.nombre),
    ['D'],
  );
  assert.ok(b.dudas.some((d) => d.includes('sin nombre o precio')));
});
test('HTML and JSON-LD deduplicate and flag discrepant prices rather than choosing', () => {
  const j = web({
    '@type': 'Restaurant',
    name: 'Bar',
    hasMenu: {
      hasMenuItem: [
        { '@type': 'MenuItem', name: 'Agua', offers: { price: 1, priceCurrency: 'EUR' } },
      ],
    },
  });
  const b = extraerCatalogoWeb(j + tabla(fila('Agua', '2 EUR')), 'https://fixture.test/menu');
  assert.equal(b.productos.length, 1);
  assert.equal(b.productos[0].precio, '');
  assert.ok(b.dudas.some((d) => d.includes('Precios discrepantes')));
});

test('product images require explicit unique same-host associations', () => {
  const product = (name, image) => ({
    '@type': 'MenuItem',
    name,
    image,
    offers: { price: 3, priceCurrency: 'EUR' },
  });
  const shop = {
    '@type': 'Restaurant',
    name: 'Cafe',
    logo: '/logo.png',
    hasMenu: {
      hasMenuItem: [
        product('Coffee', '/coffee.png'),
        product('Tea', '/shared.png'),
        product('Juice', '/shared.png'),
        product('Generic', '/logo.png'),
        product('Outside', 'https://outside.example.org/a.png'),
        product('Ambiguous', ['/one.png', '/two.png']),
        product('Private', 'https://127.0.0.1/a.png'),
      ],
    },
  };
  const r = extraerCatalogoWeb(web(shop), 'https://merchant.example.org/menu');
  assert.deepEqual(
    r.productos.filter((p) => p.webFotoUrl).map((p) => [p.nombre, p.webFotoUrl]),
    [['Coffee', 'https://merchant.example.org/coffee.png']],
  );
  assert.equal(
    r.productos.some((p) => p.foto),
    false,
  );
  const html =
    '<table><caption>Carta</caption><thead><tr><th>Nombre</th><th>Precio</th><th>Imagen</th></tr></thead><tbody><tr><td>Flan</td><td>3 EUR</td><td><img src="/flan.png" alt="Flan"></td></tr><tr><td>Pie</td><td>4 EUR</td><td><img hidden src="/pie.png"></td></tr><tr><td>Milk</td><td>1 EUR</td><td><img src="/milk.png" srcset="/other.png 2x"></td></tr></tbody></table>';
  const tabla = extraerCatalogoWeb(html, 'https://merchant.example.org/menu');
  assert.deepEqual(
    tabla.productos.filter((p) => p.webFotoUrl).map((p) => [p.nombre, p.webFotoUrl]),
    [['Flan', 'https://merchant.example.org/flan.png']],
  );
  const conflict = extraerCatalogoWeb(
    web({ '@type': 'Restaurant', hasMenu: { hasMenuItem: [product('Flan', '/other.png')] } }) +
      html,
    'https://merchant.example.org/menu',
  );
  assert.equal(conflict.productos.find((p) => p.nombre === 'Flan').webFotoUrl, undefined);
});

test('explicit menu links propose HTTPS external source once and never follow hidden or script candidates', async () => {
  const { enlacesCarta } = await import('../src/onboarding/web-table.mjs');
  const html =
    '<html><body><nav><a href="https://menu.example.org/restaurant">Carta</a></nav><a href="https://menu.example.org/restaurant"><span>Ver la carta</span></a><a href="/contact">Contact</a><a href="/carta" hidden>Carta</a><div aria-hidden="true"><a href="/invisible">Menu</a></div><script>const s=\'<a href="https://outside.example.org/a">Carta</a>\'</script><a href="javascript:alert(1)">Carta</a><a href="http://menu.example.org/">Carta</a><a href="https://user:pass@menu.example.org/">Carta</a><a href="/other#section">Carta</a><a href="https://127.0.0.1/">Carta</a><a href="/menu">Our menu</a></body></html>';
  const links = enlacesCarta(html, 'https://merchant.example.org/', (url) =>
    new URL(url).hostname === '127.0.0.1' ? '' : url,
  );
  assert.deepEqual(links, [
    'https://menu.example.org/restaurant',
    'https://merchant.example.org/menu',
  ]);
});
test('HTML parser fails closed on malformed markup and bounded document size', () => {
  const b = extraerCatalogoWeb(
    '<div hidden>' + tabla(fila('Hidden', '3 EUR')),
    'https://fixture.test/menu',
  );
  assert.equal(b.productos.length, 0);
  assert.throws(() => extraerCatalogoWeb('x'.repeat(1024 * 1024 + 1), 'https://fixture.test/menu'));
});
