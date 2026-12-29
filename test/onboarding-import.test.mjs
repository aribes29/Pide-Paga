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
    assert.equal(settings.status, 303);
    assert.equal(settings.headers.get('Location'), route);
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

test('borrador progresivo entre sesiones: revisión CAS e importación parcial segura', async () => {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = owner;
  try {
    const cookie = await signIn(request),
      cookie2 = await signIn(request);
    const headers = { Cookie: cookie, Origin: origin, 'Content-Type': 'application/json' };
    const remote = (cookie) => request(route + '/borrador', { headers: { Cookie: cookie } });
    const save = (revision, value) =>
      request(route + '/borrador', {
        method: 'POST',
        headers,
        body: JSON.stringify({ revision, value }),
      });
    assert.equal((await remote('')).status, 401);
    assert.deepEqual(await (await remote(cookie)).json(), { revision: 0, value: null });
    const text = '😀'.repeat(140000);
    const first = await save(0, { draft: { text }, capture: { estado: 'url' } });
    assert.equal(first.status, 200, await first.clone().text());
    assert.equal((await (await remote(cookie2)).json()).value.draft.text, text);
    assert.equal((await save(0, { draft: 'obsolete' })).status, 409);
    assert.equal(
      (await save(1, { draft: 'second', templateChoice: 'not-a-template' })).status,
      422,
    );
    assert.equal((await save(1, { draft: 'second', templateChoice: ['general'] })).status, 422);
    assert.equal((await save(1, { draft: 'second', templateChoice: 'general' })).status, 200);
    assert.deepEqual((await (await remote(cookie2)).json()).value, {
      draft: 'second',
      templateChoice: 'general',
    });
    assert.equal((await save(1, { draft: 'obsolete', templateChoice: 'cocktail' })).status, 409);

    assert.equal((await save(2, { draft: 'second' })).status, 200);

    const data = {
      progressive: true,
      orderMode: 'partial',
      confirmados: true,
      importId: crypto.randomUUID(),
      plantilla: 'brasa',
      tienda: { nombre: 'Carta Parcial', tipo: 'restaurante' },
      horarioRevision: 'confirmado',
      horario: ['', '', '', '', '', '', '20:00-02:00'],
      apariencia: {},
      productos: [
        {
          nombre: 'Agua',
          categoria: 'Bebidas',
          precio: '2,00',
          precioConfirmado: true,
          verificar: false,
          orderable: true,
          extras: [],
        },
        {
          nombre: 'Tarta',
          categoria: 'Postres',
          precio: '',
          precioConflicto: true,
          verificar: true,
          orderable: false,
          extras: [],
          preciosCandidatos: [
            { precio: '3,00', fuente: 'web' },
            { precio: '5,00', fuente: 'carta' },
          ],
        },
      ],
      extrasGlobales: [],
    };
    const invalidHours = await request(route + '/publicar', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        ...data,
        horario: ['01:00-09:00', '', '', '', '', '', '20:00-02:00'],
      }),
    });
    assert.equal(invalidHours.status, 422);
    assert.match(await invalidHours.text(), /Revisa las franjas de horario/);
    assert.equal(
      raw.prepare("SELECT count(*) n FROM stores WHERE slug='carta-parcial'").get().n,
      0,
    );
    const published = await request(route + '/publicar', {
      method: 'POST',
      headers,
      body: JSON.stringify(data),
    });
    assert.equal(published.status, 201, await published.clone().text());
    assert.deepEqual(
      JSON.parse(
        raw
          .prepare(
            "SELECT hours_json FROM store_operating_settings WHERE store_slug='carta-parcial'",
          )
          .get().hours_json,
      ).sun.first,
      { start: '20:00', end: '02:00' },
    );
    const product = raw
      .prepare(
        "SELECT name,price_cents,catalog_visible,digital_orderable FROM store_products WHERE store_slug='carta-parcial'",
      )
      .all();
    assert.equal(product.length, 1);
    assert.equal(product[0].name, 'Agua');
    assert.equal(product[0].catalog_visible, 1);
    assert.equal(product[0].digital_orderable, 1);
    const pending = raw
      .prepare(
        "SELECT id,payload_json FROM store_onboarding_pending_products WHERE store_slug='carta-parcial'",
      )
      .get();
    assert.equal(JSON.parse(pending.payload_json).preciosCandidatos.length, 2);
    const path = '/tiendas/carta-parcial/productos/pendientes';
    assert.match(await (await request(path, { headers })).text(), /Tarta/);
    const form = new URLSearchParams({
      id: pending.id,
      name: 'Tarta',
      price: '4,00',
      category: 'Postres',
      description: 'Tarta',
      ingredients: '',
      confirm: 'on',
    });
    const invalid = new URLSearchParams(form);
    invalid.set('price', '-5');
    const rejected = await request(path, {
      method: 'POST',
      headers: {
        Cookie: cookie,
        Origin: origin,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: invalid,
    });
    assert.equal(rejected.status, 422);
    const rejectedHtml = await rejected.text();
    assert.match(rejectedHtml, /name="price" autofocus aria-invalid="true"/);
    assert.match(rejectedHtml, /name="price"[^>]+value="-5"/);
    assert.match(rejectedHtml, /Enter a price in euros above zero/);
    assert.match(rejectedHtml, /Voer een prijs in euro boven nul/);
    assert.equal(
      raw
        .prepare(
          "SELECT count(*) n FROM store_onboarding_pending_products WHERE store_slug='carta-parcial'",
        )
        .get().n,
      1,
    );
    const restored = await request(path, {
      method: 'POST',
      headers: {
        Cookie: cookie,
        Origin: origin,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form,
    });
    assert.equal(restored.status, 303, await restored.clone().text());
    assert.equal(
      raw
        .prepare(
          "SELECT count(*) n FROM store_onboarding_pending_products WHERE store_slug='carta-parcial'",
        )
        .get().n,
      0,
    );
    assert.equal(
      raw
        .prepare(
          "SELECT price_cents FROM store_products WHERE store_slug='carta-parcial' AND name='Tarta'",
        )
        .get().price_cents,
      400,
    );
  } finally {
    raw.close();
  }
});

test('cien fichas válidas no se pierden: activa el lote compatible y conserva las restantes', async () => {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = owner;
  try {
    const cookie = await signIn(request);
    const headers = { Cookie: cookie, Origin: origin, 'Content-Type': 'application/json' };
    const data = {
      progressive: true,
      orderMode: 'catalog',
      confirmados: true,
      importId: crypto.randomUUID(),
      plantilla: 'brasa',
      tienda: { nombre: 'Carta Larga', tipo: 'restaurante' },
      apariencia: {},
      productos: Array.from({ length: 100 }, (_, i) => ({
        nombre: 'Plato ' + i,
        categoria: 'Platos',
        precio: '2,00',
        precioConfirmado: true,
        verificar: false,
        extras: [],
      })),
      extrasGlobales: [],
    };
    const published = await request(route + '/publicar', {
      method: 'POST',
      headers,
      body: JSON.stringify(data),
    });
    assert.equal(published.status, 201, await published.clone().text());
    assert.equal(
      raw
        .prepare(
          "SELECT count(*) n FROM store_products WHERE store_slug='carta-larga' AND catalog_visible=1",
        )
        .get().n,
      60,
    );
    assert.equal(
      raw
        .prepare(
          "SELECT count(*) n FROM store_onboarding_pending_products WHERE store_slug='carta-larga'",
        )
        .get().n,
      40,
    );
    assert.equal(
      raw
        .prepare(
          "SELECT count(*) n FROM store_products WHERE store_slug='carta-larga' AND digital_orderable=1",
        )
        .get().n,
      0,
    );
  } finally {
    raw.close();
  }
});

test('alta desde texto pegado propone el horario abreviado sin crear tienda ni confirmarlo', async () => {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = owner;
  try {
    const Cookie = await signIn(request);
    const upload = new FormData();
    upload.set(
      'texto',
      'Comercio: Horario de prueba\nL-V 9-21, S 10-14\nEntrantes\nPan con queso 3.5',
    );
    const response = await request(route + '/analizar', {
      method: 'POST',
      headers: { Cookie, Origin: origin },
      body: upload,
    });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.deepEqual(result.horario, [
      '09:00-21:00',
      '09:00-21:00',
      '09:00-21:00',
      '09:00-21:00',
      '09:00-21:00',
      '10:00-14:00',
      '',
    ]);
    assert.equal(result.productos.length, 1);
    assert.notEqual(result.horarioRevision, 'confirmado');
    assert.equal(
      raw.prepare("SELECT count(*) n FROM stores WHERE slug='horario-de-prueba'").get().n,
      0,
    );
  } finally {
    raw.close();
  }
});
