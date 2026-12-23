import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { origin, owner, setup } from './shop-fixture.mjs';

const slug = 'brasa-y-barrio',
  shop = '/tiendas/' + slug,
  menu = '/comprar/' + slug;
const burger = 'e93b1166-40e0-5308-a256-549081511899';
async function login(request, mode, subject, email) {
  const start = await request('/auth/google' + (mode === 'customer' ? '?modo=cliente' : ''));
  const state = new URL(start.headers.get('Location')).searchParams.get('state');
  const end = await request(
    '/auth/google/callback?code=fixture&state=' + state,
    { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
    1_000_000,
    async () => ({ subject, email }),
  );
  assert.equal(end.status, 303);
  return { Cookie: end.headers.getSetCookie().at(-1).split(';')[0] };
}
function seed(raw) {
  for (const name of ['0014_brasa_barrio_demo', '0015_brasa_barrio_owner']) {
    raw.exec(readFileSync(new URL('../drizzle/' + name + '.sql', import.meta.url), 'utf8'));
  }
}

test('Brasa & Barrio reutiliza el titular verificado de NOCTIVA, sin conceder acceso al personal', async () => {
  const { request, raw } = setup();
  try {
    const merchant = await login(request, 'store', 'owner-demo', owner);
    raw.exec("INSERT INTO store_memberships VALUES ('noctiva','staff-demo','staff')");
    const staff = await login(request, 'store', 'staff-demo', 'staff@example.com');
    seed(raw);
    assert.deepEqual(
      raw
        .prepare('SELECT google_subject,access_role FROM store_memberships WHERE store_slug=?')
        .all(slug)
        .map((x) => ({ ...x })),
      [{ google_subject: 'owner-demo', access_role: 'owner' }],
    );
    const list = await (await request('/mis-tiendas', { headers: merchant })).text();
    assert.match(list, /Brasa &amp; Barrio/);
    assert.match(list, /NOCTIVA/);
    const panel = await (await request(shop, { headers: merchant })).text();
    assert.match(
      panel,
      /brasa-ui merchant-ui.*RESTAURANTE DE PRUEBA.*Opciones de tienda.*Productos.*Nuevo producto.*Pedidos.*Puntos de entrega.*Nuevo punto.*Ajustes/s,
    );
    assert.equal((await request(shop, { headers: staff })).status, 404);
    assert.equal((await request(shop + '/pedidos', { headers: staff })).status, 404);
    assert.equal(
      (await request(shop + '/productos/' + burger + '/foto', { headers: staff })).status,
      404,
    );
    assert.match(
      await (await request('/tiendas/noctiva', { headers: merchant })).text(),
      /noctiva-ui merchant-ui/,
    );
  } finally {
    raw.close();
  }
});

test('la carta de Brasa conserva platos, ilustraciones y extras; los encargos no mezclan las tiendas', async () => {
  const { request, raw } = setup();
  try {
    const merchant = await login(request, 'store', 'owner-demo', owner);
    seed(raw);
    const buyer = await login(request, 'customer', 'client-demo', 'client@example.com');
    const page = await (await request(menu, { headers: buyer })).text();
    assert.match(
      page,
      /brasa-ui.*Brasa &amp; Barrio.*Principales.*Para compartir.*Bebidas.*Postres.*Brasa de la casa.*Bowl mediterráneo.*Patatas crujientes.*Limonada de la casa.*Tarta de queso.*Agotado/s,
    );
    assert.match(page, /Personalizar Brasa de la casa/);
    assert.doesNotMatch(page, /noctiva-ui|MESA 07|tiendas\/brasa-y-barrio\/productos\/nuevo/);
    assert.match(
      await (await request('/comprar', { headers: buyer })).text(),
      /Brasa &amp; Barrio/,
    );
    assert.deepEqual(
      raw
        .prepare(
          'SELECT name,price_cents,sale_units FROM store_products WHERE store_slug=? ORDER BY created_at DESC',
        )
        .all(slug)
        .map((x) => [x.name, x.price_cents, x.sale_units]),
      [
        ['Brasa de la casa', 890, 8],
        ['Bowl mediterráneo', 760, 4],
        ['Patatas crujientes', 340, 6],
        ['Limonada de la casa', 290, 9],
        ['Tarta de queso', 460, 0],
      ],
    );
    const img = await request(menu + '/productos/' + burger + '/foto', { headers: buyer });
    assert.equal(img.headers.get('Content-Type'), 'image/webp');
    assert.equal(Buffer.from(await img.arrayBuffer()).toString('ascii', 8, 12), 'WEBP');
    const post = (path, body) =>
      request(path, {
        method: 'POST',
        headers: { ...buyer, Origin: origin },
        body: new URLSearchParams(body),
      });
    assert.equal(
      (
        await post('/comprar/noctiva/productos/' + burger + '/anadir', {
          quantity: '1',
          extra: 'queso',
        })
      ).status,
      404,
    );
    assert.equal(
      (await post(menu + '/productos/' + burger + '/anadir', { quantity: '1', extra: 'queso' }))
        .status,
      303,
    );
    const orderId = crypto.randomUUID();
    assert.equal(
      (await post(menu + '/realizar-pedido', { pedido: orderId, total: '980' })).status,
      303,
    );
    const orderPage = await (
      await request(shop + '/pedidos/' + orderId, { headers: merchant })
    ).text();
    assert.match(orderPage, /Extras: Queso extra/);
    const ordersPage = await (await request(shop + '/pedidos', { headers: merchant })).text();
    for (const html of [orderPage, ordersPage]) {
      assert.doesNotMatch(html, /data-order-volume|data-order-sound|<summary>/);
      assert.match(html, /data-order-notice/);
    }
    assert.equal(
      (await request('/tiendas/noctiva/pedidos/' + orderId, { headers: merchant })).status,
      404,
    );
    assert.equal(
      raw.prepare('SELECT sale_units FROM store_products WHERE id=?').get(burger).sale_units,
      7,
    );
  } finally {
    raw.close();
  }
});
