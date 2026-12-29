import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, origin, owner, photo } from './shop-fixture.mjs';

import { interpretarImagen } from '../src/onboarding/ocr-interpretar.mjs';
import { combinar } from '../src/onboarding/catalogo.mjs';

const route = '/mis-tiendas/nueva/importar';
async function signIn(request, as = 'store') {
  const first = await request('/auth/google' + (as === 'store' ? '' : '?modo=cliente'));
  const state = new URL(first.headers.get('Location')).searchParams.get('state');
  const response = await request(
    '/auth/google/callback?code=fixture&state=' + state,
    { headers: { Cookie: first.headers.getSetCookie()[0].split(';')[0] } },
    1_000_000,
    async () => ({
      subject: 'import-' + as,
      email: as === 'store' ? owner : 'import-customer@example.com',
    }),
  );
  return response.headers.getSetCookie().at(-1).split(';')[0];
}
test('alta desde carta: revisión, autorización, alta atómica repetible y carta real', async () => {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = owner;
  try {
    const mer = await signIn(request),
      client = await signIn(request, 'client');
    const headers = { Cookie: mer, Origin: origin };
    const settings = await request('/mis-tiendas/nueva', { headers });
    assert.match(await settings.text(), /Importar carta y revisar borrador/);
    const page = await request(route, { headers });
    assert.equal(page.status, 200);
    assert.match(await page.text(), /Preparar borrador/);
    const mod = await (await request(route + '/modo', { headers })).json();
    assert.equal(mod.imagenes, false);
    assert.match(mod.draftKey, /^[a-f0-9]{64}$/);
    const upload = new FormData();
    upload.set(
      'texto',
      'Nombre: Gelateria de prova\nTipo: Heladería\nLunes: 10:30-19:30\n# Tarrinas\nCrema pequeña - 3,50 € - Vainilla\nExtra: Salsa - 0,40 €',
    );
    upload.append(
      'cartas',
      new File(['# Tarrinas\nCrema pequeña - 3,50 € - Vainilla'], 'solape.txt', {
        type: 'text/plain',
      }),
    );
    assert.equal(
      (
        await request(route + '/analizar', {
          method: 'POST',
          headers: { ...headers, Origin: 'https://otro.example' },
          body: upload,
        })
      ).status,
      403,
    );
    const extraction = await request(route + '/analizar', {
      method: 'POST',
      headers,
      body: upload,
    });
    assert.equal(extraction.status, 200);
    const draft = await extraction.json();
    assert.equal(draft.productos.length, 1);
    assert.equal(draft.productos[0].precio, '3,50');
    assert.equal(draft.productos[0].categoria, 'Tarrinas');
    assert.equal(
      raw.prepare("SELECT count(*) n FROM stores WHERE slug='gelateria-de-prova'").get().n,
      0,
    );
    const dto = {
      ...draft,
      importId: crypto.randomUUID(),
      confirmados: true,
      plantilla: 'noctiva',
      apariencia: { color: '#563756', logo: 'data:image/png;base64,' + photo.toString('base64') },
      productos: draft.productos.map((p) => ({
        ...p,
        foto: 'data:image/png;base64,' + photo.toString('base64'),
      })),
    };
    const post = (body) =>
      request(route + '/publicar', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    assert.equal((await post({ ...dto, confirmados: false })).status, 422);
    assert.equal(
      (await post({ ...dto, productos: [...dto.productos, ...dto.productos] })).status,
      422,
    );
    assert.equal(
      raw.prepare("SELECT count(*) n FROM stores WHERE slug='gelateria-de-prova'").get().n,
      0,
    );
    const created = await post(dto);
    assert.equal(created.status, 201, await created.clone().text());
    assert.deepEqual(await created.json(), { location: '/tiendas/gelateria-de-prova' });
    assert.equal((await post(dto)).status, 201);
    assert.equal((await post({ ...dto, importId: crypto.randomUUID() })).status, 409);
    const product = raw
      .prepare(
        "SELECT id,price_cents,sale_units,catalog_category,import_price_text,photo_type FROM store_products WHERE store_slug='gelateria-de-prova'",
      )
      .get();
    assert.equal(product.price_cents, 350);
    assert.equal(product.sale_units, 0);
    assert.equal(product.catalog_category, 'Tarrinas');
    assert.ok(product.import_price_text);
    assert.equal(product.photo_type, 'image/png');
    assert.equal(
      raw
        .prepare("SELECT count(*) n FROM store_products WHERE store_slug='gelateria-de-prova'")
        .get().n,
      1,
    );
    const manage = await request('/tiendas/gelateria-de-prova?vista=ajustes', { headers });
    const adjust = await manage.text();
    assert.match(adjust, /Apariencia de la tienda/);
    assert.match(adjust, /Plantilla: NOCTIVA/);
    assert.match(adjust, /10:30/);
    const before = await request('/comprar/gelateria-de-prova/productos/' + product.id, {
      headers: { Cookie: client },
    });
    assert.equal(before.status, 404);
    raw.prepare('UPDATE store_products SET stock_units=1,sale_units=1 WHERE id=?').run(product.id);
    const view = await request('/comprar/gelateria-de-prova', { headers: { Cookie: client } });
    assert.match(await view.text(), /marca\/tema\.css.*Crema pequeña/su);
    const styles = await request('/comprar/gelateria-de-prova/marca/tema.css', {
      headers: { Cookie: client },
    });
    assert.match(await styles.text(), /#563756/);
    assert.equal(
      (
        await request('/comprar/gelateria-de-prova/marca/logo', { headers: { Cookie: client } })
      ).headers.get('Content-Type'),
      'image/png',
    );
  } finally {
    raw.close();
  }
});

test('OCR propone importes de otra divisa, conserva la evidencia y no convierte', () => {
  const lectura = (texto, fuente) =>
    interpretarImagen(
      {
        ancho: 600,
        alto: 400,
        lineas: [{ text: texto, words: [{ text: texto, x: 32, y: 30, width: 220, height: 22 }] }],
      },
      fuente,
    );
  const casos = [
    ['Salmon $16', '16', '$16'],
    ['Steak £12.50', '12.50', '£12.50'],
    ['Pasta 9,25 USD', '9,25', '9,25 USD'],
    ['Sopa 6,50 €', '6,50', '6,50 €'],
  ];
  for (const [texto, precio, original] of casos) {
    const borrador = combinar([lectura(texto, 'carta.jpg')]);
    assert.equal(borrador.productos.length, 1, texto);
    assert.equal(borrador.productos[0].precio, precio);
    assert.equal(borrador.productos[0].precioOriginal, original);
    assert.equal(borrador.productos[0].verificar, true);
    assert.equal(
      borrador.dudas.some((d) => d.includes('sin convertirlo')),
      !original.includes('€'),
    );
  }
  const conflicto = combinar([
    lectura('Salmon $16', 'primera.jpg'),
    lectura('Salmon $17', 'segunda.jpg'),
  ]);
  assert.equal(conflicto.productos.length, 1);
  assert.equal(conflicto.productos[0].precio, '');
  assert.equal(conflicto.productos[0].verificar, true);
});
