import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import { setup, origin } from './shop-fixture.mjs';

const now = Date.now();
const cookie = (response, name) =>
  response.headers
    .getSetCookie()
    .find((c) => c.startsWith(name + '='))
    ?.split(';')[0];
async function signIn(request, subject, email, asCustomer = false, time = now) {
  const first = await request('/auth/google' + (asCustomer ? '?modo=cliente' : ''), {}, time);
  const state = new URL(first.headers.get('Location')).searchParams.get('state');
  const response = await request(
    '/auth/google/callback?code=fixture&state=' + state,
    { headers: { Cookie: cookie(first, '__Host-noctiva-login-flow') } },
    time,
    async () => ({ subject, email }),
  );
  assert.equal(response.status, 303);
  return cookie(response, asCustomer ? '__Host-pide-paga-customer' : '__Host-noctiva-merchant');
}
const post = (request, path, Cookie, body, time = now, Origin = origin) =>
  request(path, { method: 'POST', headers: { Cookie, Origin }, body }, time);

test('limita el inicio de sesión por navegador y recupera capacidad sin usar la IP', async () => {
  const { request, raw } = setup();
  try {
    const first = await request('/auth/google', {}, now);
    assert.equal(first.status, 303);
    const browser = cookie(first, '__Host-pide-paga-login-budget');
    assert.ok(browser);
    const session = { headers: { Cookie: browser } };
    for (let i = 0; i < 7; i++)
      assert.equal((await request('/auth/google', session, now)).status, 303);
    const limited = await request('/auth/google', session, now);
    assert.equal(limited.status, 429);
    assert.equal(limited.headers.get('Retry-After'), '38');
    assert.match(await limited.text(), /Has hecho varias solicitudes/);
    assert.equal((await request('/auth/google', {}, now)).status, 303);
    assert.equal((await request('/auth/google', session, now + 37500)).status, 303);
    const keys = raw
      .prepare("SELECT key_digest FROM platform_rate_limits WHERE action='google-login'")
      .all();
    assert.equal(keys.length, 2);
    assert.ok(
      keys.every((k) => /^[a-f0-9]{64}$/.test(k.key_digest) && !browser.includes(k.key_digest)),
    );
  } finally {
    raw.close();
  }
});

test('pedidos concurrentes y sesiones nuevas comparten cuota por cuenta, otras cuentas no', async () => {
  const { request, raw, env } = setup();
  const path = '/comprar/noctiva/realizar-pedido';
  const form = () => new URLSearchParams({ pedido: crypto.randomUUID(), total: '0' });
  try {
    const same = await signIn(request, 'quota-customer', 'cuota-cliente@example.com', true);
    const anotherSession = await signIn(
      request,
      'quota-customer',
      'cuota-cliente@example.com',
      true,
    );
    const unrelated = await signIn(request, 'quota-other', 'otra-cuota@example.com', true);
    assert.equal(
      (await post(request, path, same, form(), now, 'https://otro.example')).status,
      403,
    );
    const attempts = await Promise.all(
      Array.from({ length: 9 }, (_, i) =>
        post(request, path, i % 2 ? same : anotherSession, form()),
      ),
    );
    assert.equal(attempts.filter((r) => r.status === 409).length, 8);
    assert.equal(attempts.filter((r) => r.status === 429).length, 1);
    const wait = attempts.find((r) => r.status === 429);
    assert.equal(wait.headers.get('Retry-After'), '8');
    assert.match(await wait.text(), /Volver al pedido/);
    assert.equal((await post(request, path, unrelated, form())).status, 409);
    assert.equal((await post(request, path, anotherSession, form(), now + 7500)).status, 409);
    assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM customer_orders').get().n, 0);
    const pending = [];
    const first = await worker.fetch(
      new Request(origin + path, {
        method: 'POST',
        headers: { Cookie: same, Origin: origin },
        body: form(),
      }),
      env,
      {
        waitUntil(p) {
          pending.push(p);
        },
      },
    );
    await Promise.all(pending);
    assert.equal(first.status, 429);
    assert.equal(
      raw
        .prepare(
          "SELECT SUM(hits) AS hits FROM platform_request_hourly WHERE status=429 AND route='/comprar/:slug/realizar-pedido'",
        )
        .get().hits,
      1,
    );
  } finally {
    raw.close();
  }
});

test('la cuota de geocodificación corta antes de Google y conserva el carrito', async () => {
  const { request, raw, env } = setup();
  const product = crypto.randomUUID(),
    checkout = '/comprar/noctiva/realizar-pedido';
  const fetchOriginal = globalThis.fetch;
  let providerCalls = 0;
  try {
    env.GOOGLE_MAPS_GEOCODING_KEY = 'fixture';
    globalThis.fetch = async (input) => {
      const url = new URL(input instanceof Request ? input.url : input);
      assert.equal(url.origin, 'https://maps.googleapis.com');
      providerCalls++;
      return Response.json({
        status: 'OK',
        results: [{ geometry: { location_type: 'ROOFTOP', location: { lat: 41.15, lng: 1.1 } } }],
      });
    };
    raw
      .prepare(
        "INSERT INTO store_operating_settings (store_slug,address,latitude,longitude,home_delivery) VALUES ('noctiva','Reus',41.15,1.10,1)",
      )
      .run();
    raw
      .prepare(
        "INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units,catalog_visible) VALUES (?,'noctiva','Pedido ficticio','Prueba',450,1,8,8,1)",
      )
      .run(product);
    const client = await signIn(request, 'geo-customer', 'geo-cliente@example.com', true);
    const ids = [];
    for (let i = 0; i < 6; i++) {
      const added = await post(
        request,
        '/comprar/noctiva/productos/' + product + '/anadir',
        client,
        new URLSearchParams({ quantity: '1' }),
      );
      assert.equal(added.status, 303, await added.text());
      const id = crypto.randomUUID();
      ids.push(id);
      const response = await post(
        request,
        checkout,
        client,
        new URLSearchParams({
          pedido: id,
          total: '450',
          punto: 'domicilio',
          direccion: 'Dirección ficticia, Reus',
          envio: '0',
        }),
      );
      assert.equal(response.status, i === 5 ? 429 : 303, await response.text());
    }
    assert.equal(providerCalls, 5);
    assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM customer_orders').get().n, 5);
    assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM customer_cart_items').get().n, 1);
    const repeated = await post(
      request,
      checkout,
      client,
      new URLSearchParams({ pedido: ids[0], total: '450' }),
    );
    assert.equal(repeated.status, 303);
    assert.equal(providerCalls, 5);
  } finally {
    globalThis.fetch = fetchOriginal;
    raw.close();
  }
});

test('importar y publicar carta tienen límites separados por cuenta y respuesta JSON', async () => {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = 'importador@example.com';
  try {
    const merchant = await signIn(request, 'quota-ocr', 'importador@example.com');
    const again = await signIn(request, 'quota-ocr', 'importador@example.com');
    const analyzing = '/mis-tiendas/nueva/importar/analizar';
    for (let i = 0; i < 5; i++) {
      const body = new FormData();
      body.set('texto', 'Carta ficticia\nHamburguesa 4,50 €');
      const result = await post(request, analyzing, i === 4 ? again : merchant, body);
      assert.equal(result.status, i === 4 ? 429 : 200);
      if (i === 4) {
        assert.equal(result.headers.get('Retry-After'), '75');
        assert.match((await result.json()).error, /75 s/);
      }
    }
    assert.equal(
      raw.prepare("SELECT COUNT(*) AS n FROM platform_rate_limits WHERE action='menu-import'").get()
        .n,
      1,
    );
    assert.equal(
      raw
        .prepare("SELECT COUNT(*) AS n FROM platform_rate_limits WHERE action='menu-publish'")
        .get().n,
      0,
    );
    for (let i = 0; i < 6; i++) {
      const result = await request(
        '/mis-tiendas/nueva/importar/publicar',
        {
          method: 'POST',
          headers: { Cookie: merchant, Origin: origin, 'Content-Type': 'application/json' },
          body: '{}',
        },
        now,
      );
      assert.equal(result.status, i === 5 ? 429 : 422);
      if (i === 5) assert.equal(result.headers.get('Retry-After'), '60');
    }
  } finally {
    raw.close();
  }
});
