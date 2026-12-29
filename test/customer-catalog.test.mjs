import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { origin, owner, photo, setup } from './shop-fixture.mjs';

const login = async (request, subject, entry = '/auth/google?modo=cliente') => {
  const start = await request(entry);
  assert.equal(start.status, 303);
  const auth = new URL(start.headers.get('Location'));
  assert.equal(auth.hostname, 'accounts.google.com');
  assert.equal(auth.searchParams.get('redirect_uri'), origin + '/auth/google/callback');
  const callback = '/auth/google/callback?code=fixture&state=' + auth.searchParams.get('state');
  const result = await request(
    callback,
    { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
    1_000_000,
    async () => ({ subject, email: subject === 'owner' ? owner : subject + '@gmail.com' }),
  );
  return result;
};
const cookie = (r) => r.headers.getSetCookie().at(-1).split(';')[0];
const a = '11111111-1111-4111-8111-111111111111';
const b = '22222222-2222-4222-8222-222222222222';
const c = '33333333-3333-4333-8333-333333333333';
const d = '44444444-4444-4444-8444-444444444444';

test('cliente Google ve todas las tiendas sin permisos de gestión ni productos no vendibles', async () => {
  const { request, raw } = setup();
  try {
    raw.exec(`INSERT INTO stores(slug,name) VALUES ('otra','Otra tienda');`);
    const product =
      raw.prepare(`INSERT INTO store_products(id,store_slug,name,description,quantity_milli,unit,price_cents,created_at,stock_units,sale_units,deleted_at,photo,photo_type)
      VALUES (?,? ,?,'Descripción visible',250000,'g',350,1,8,?,?,?,'image/png')`);
    product.run(a, 'noctiva', 'Fermentado', 5, null, photo);
    product.run(b, 'noctiva', 'Solo inventario', 0, null, photo);
    product.run(c, 'noctiva', 'En papelera', 2, 1, photo);
    product.run(d, 'otra', 'Otro producto', 3, null, photo);
    assert.equal((await request('/comprar')).headers.get('Location'), '/auth/google?modo=cliente');
    const customer = await login(request, 'cliente');
    assert.equal(customer.headers.get('Location'), '/comprar');
    assert.match(
      customer.headers.getSetCookie().at(-1),
      /^__Host-pide-paga-customer=.*Secure; HttpOnly; SameSite=Lax$/,
    );
    const headers = { Cookie: cookie(customer) };
    const onlyMerchant = await login(request, 'owner', '/auth/google');
    assert.equal(onlyMerchant.headers.get('Location'), '/mis-tiendas');
    assert.equal(
      (await request('/comprar', { headers: { Cookie: cookie(onlyMerchant) } })).headers.get(
        'Location',
      ),
      '/auth/google?modo=cliente',
    );
    assert.equal(
      (await request('/mis-tiendas', { headers })).headers.get('Location'),
      '/auth/google',
    );
    const stores = await (await request('/comprar', { headers })).text();
    assert.match(stores, /\/comprar\/noctiva.*\/comprar\/otra/s);
    const shop = await (await request('/comprar/noctiva', { headers })).text();
    assert.doesNotMatch(shop, /class="client-tag"|>MODO CLIENTE</);
    assert.match(shop, /data-language-picker/);
    assert.match(shop, /Fermentado/);
    assert.doesNotMatch(
      shop,
      /Solo inventario|En papelera|Otro producto|Inventario|Modificar producto/,
    );
    for (const id of [b, c, d]) {
      assert.equal((await request('/comprar/noctiva/productos/' + id, { headers })).status, 404);
      assert.equal(
        (await request('/comprar/noctiva/productos/' + id + '/foto', { headers })).status,
        404,
      );
    }
    const detail = '/comprar/noctiva/productos/' + a;
    const productPage = await (await request(detail, { headers })).text();
    assert.match(
      productPage,
      /Descripción visible.*Datos del producto"><li>250 g<\/li><li class="noctiva-product-price">3,50/s,
    );
    assert.doesNotMatch(productPage, /Unidades a la venta/i);
    assert.match(productPage, /name="quantity"[^>]+max="5"/);
    assert.match(
      shop,
      /<span class="client-add-copy" data-i18n="Añadir">Añadir<\/span> <svg class="client-cart-icon"/,
    );
    const cssPath = shop.match(/href="(\/carta-cliente\.css\?v=[0-9a-f]+)"/)?.[1];
    assert.ok(cssPath);
    const stylesheet = await request(cssPath);
    assert.equal(stylesheet.status, 200);
    assert.match(await stylesheet.text(), /client-cart-badge\{/);
    assert.match(
      shop,
      /Volver a tiendas<\/span>.*Ver pedido.*class="client-cart-badge" aria-hidden="true" hidden><span data-cart-badge>0<\/span><\/span>.*<strong class="client-cart-count-sr" data-cart-count>0 artículos<\/strong>.*Cerrar sesión/s,
    );
    assert.match(
      shop,
      /data-open-cart[^>]*><span data-i18n="Ver pedido">Ver pedido<\/span><strong data-cart-total>[^<]+<\/strong><span class="client-cart-mark"><span class="client-cart-badge"/,
    );
    assert.equal(
      (await request(detail + '/foto', { headers })).headers.get('Content-Type'),
      'image/png',
    );
    assert.equal(raw.prepare('SELECT count(*) n FROM store_memberships').get().n, 1);
  } finally {
    raw.close();
  }
});

test('el carrito ajusta cantidades de forma atómica y deshace el borrado sin duplicar la línea', async () => {
  const { request, raw } = setup();
  try {
    raw.exec(`INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units)
      VALUES ('${a}','noctiva','Fermentado','Descripción',450,1,3,3);`);
    const base = '/comprar/noctiva',
      product = base + '/productos/' + a;
    const one = { Cookie: cookie(await login(request, 'carrito-uno')) },
      other = { Cookie: cookie(await login(request, 'carrito-dos')) };
    const post = (path, form, identity = one) =>
      request(path, {
        method: 'POST',
        headers: { ...identity, Origin: origin, Accept: 'application/json' },
        body: new URLSearchParams(form),
      });
    const line = () => raw.prepare('SELECT units FROM customer_cart_items').get()?.units;
    assert.equal((await post(product + '/anadir', { quantity: '1', quick: '1' })).status, 200);
    const inc = { actual: '1', paso: '1', variant: '[]' };
    const both = await Promise.all([
      post(product + '/ajustar', inc),
      post(product + '/ajustar', inc),
    ]);
    assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
    assert.equal(line(), 2);
    assert.equal((await post(product + '/ajustar', { ...inc, actual: '2' }, other)).status, 409);
    raw.exec('UPDATE store_products SET sale_units=1;');
    assert.equal((await post(product + '/ajustar', { ...inc, actual: '2' })).status, 409);
    assert.equal(
      (await post(product + '/ajustar', { ...inc, actual: '2', paso: '-1' })).status,
      200,
    );
    assert.equal(line(), 1);
    const removed = await (await post(product + '/quitar', { variant: '[]' })).json();
    assert.match(removed.cart, /Deshacer/);
    assert.equal(line(), undefined);
    assert.equal((await post(product + '/deshacer', { variant: '[]', cantidad: '1' })).status, 200);
    assert.equal((await post(product + '/deshacer', { variant: '[]', cantidad: '1' })).status, 409);
    assert.equal(line(), 1);
    assert.equal(raw.prepare('SELECT sale_units FROM store_products').get().sale_units, 1);
  } finally {
    raw.close();
  }
});

test('el carrito aísla sesiones y tiendas, suma enteros sin reservar stock antes de realizar el pedido', async () => {
  const { request, raw } = setup();
  try {
    raw.exec(`INSERT INTO stores(slug,name) VALUES ('otra','Otra tienda');
      INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units) VALUES
      ('${a}','noctiva','Fermentado','Descripción',350,1,8,5),
      ('${b}','noctiva','Yocur','Descripción',120,1,8,8),
      ('${d}','otra','Otro producto','Descripción',470,1,8,4);`);
    const first = await login(request, 'cliente', '/auth/google?modo=cliente&recordar=1'),
      second = await login(request, 'otra');
    assert.match(first.headers.getSetCookie().at(-1), /Max-Age=2592000/);
    const headers = { Cookie: cookie(first) },
      other = { Cookie: cookie(second) };
    const base = '/comprar/noctiva';
    const add = (id, quantity, slug = 'noctiva', who = headers, from = origin) =>
      request('/comprar/' + slug + '/productos/' + id + '/anadir', {
        method: 'POST',
        headers: { ...who, Origin: from },
        body: new URLSearchParams({ quantity }),
      });
    assert.equal((await add(a, '-2')).status, 422);
    assert.equal((await add(a, '0')).status, 422);
    assert.equal((await add(a, '1.5')).status, 422);
    assert.equal((await add(a, '1', 'noctiva', headers, 'https://other.invalid')).status, 403);
    assert.equal((await add(a, '1', 'otra')).status, 404);
    const added = await Promise.all([add(a, '3'), add(a, '3')]);
    assert.deepEqual(added.map((r) => r.status).sort(), [303, 409]);
    assert.equal(
      added.find((r) => r.status === 303).headers.get('Location'),
      base + '?anadido=1#customer-products',
    );
    assert.equal((await add(b, '2')).status, 303);
    assert.equal((await add(d, '1', 'otra')).status, 303);
    const cart = await (await request(base, { headers })).text();
    assert.match(
      cart,
      /Fermentado.*10,50.*3 unidades.*Yocur.*2,40.*2 unidades.*Total a pagar:.*12,90/s,
    );
    assert.match(
      cart,
      /<button type="submit"><span data-i18n="Realizar pedido">Realizar pedido<\/span> · <span data-checkout-count>[^<]+<\/span> · <span data-checkout-submit-total>[^<]+<\/span> <svg class="client-cart-icon"/,
    );
    assert.match(await (await request(base, { headers: other })).text(), /Tu carrito está vacío/);
    assert.match(
      await (await request('/comprar/otra', { headers })).text(),
      /Total a pagar:.*4,70/,
    );
    assert.equal(
      raw.prepare('SELECT sale_units FROM store_products WHERE id=?').get(a).sale_units,
      5,
    );
    assert.equal(
      (await request('/cliente/salir', { method: 'POST', headers: { ...headers, Origin: origin } }))
        .status,
      303,
    );
    assert.equal(raw.prepare('SELECT count(*) n FROM customer_cart_items').get().n, 0);
    assert.equal((await add(a, '1')).status, 401);
  } finally {
    raw.close();
  }
});

test('realizar pedido guarda líneas y descuenta stock una sola vez; solo la tienda lo puede gestionar', async () => {
  const { request, raw } = setup();
  try {
    raw.exec(`INSERT INTO stores(slug,name) VALUES ('otra','Otra tienda');
      INSERT INTO store_memberships VALUES ('noctiva','staff','staff'),('otra','other-owner','owner');
      INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units) VALUES
      ('${a}','noctiva','Fermentado original','Descripción',350,1,7,5);`);
    const first = { Cookie: cookie(await login(request, 'cliente')) },
      second = { Cookie: cookie(await login(request, 'otro-cliente')) };
    const merchant = { Cookie: cookie(await login(request, 'owner', '/auth/google')) };
    const staff = { Cookie: cookie(await login(request, 'staff', '/auth/google')) };
    const otherOwner = { Cookie: cookie(await login(request, 'other-owner', '/auth/google')) };
    const nonce = () => crypto.randomUUID();
    const base = '/comprar/noctiva',
      shop = '/tiendas/noctiva';
    const post = (path, body, h, from = origin) =>
      request(path, {
        method: 'POST',
        headers: { ...h, Origin: from },
        body: new URLSearchParams(body),
      });
    const confirm = (pedido, h, total = '1050', from = origin) =>
      post(base + '/realizar-pedido', { pedido, total }, h, from);
    const count = () => raw.prepare('SELECT count(*) n FROM customer_orders').get().n;
    assert.equal((await confirm(nonce(), first)).status, 409);
    assert.equal(count(), 0);
    for (const h of [first, second])
      assert.equal(
        (await post(base + '/productos/' + a + '/anadir', { quantity: '3' }, h)).status,
        303,
      );
    assert.equal((await confirm(nonce(), first, '1049')).status, 409);
    assert.equal((await confirm(nonce(), first, '1050', 'https://other.invalid')).status, 403);
    assert.equal(count(), 0);
    const attempts = [
      { id: nonce(), headers: first, subject: 'cliente' },
      { id: nonce(), headers: second, subject: 'otro-cliente' },
    ];
    const results = await Promise.all(attempts.map(({ id, headers }) => confirm(id, headers)));
    assert.deepEqual(
      results.map((r) => r.status).sort((a, b) => a - b),
      [303, 409],
    );
    // The transactional winner is not guaranteed to be the first promise.
    const winnerIndex = results.findIndex((r) => r.status === 303);
    const loserIndex = 1 - winnerIndex;
    const { id, headers: winner, subject: winnerSubject } = attempts[winnerIndex];
    const { headers: loser, subject: loserSubject } = attempts[loserIndex];
    const winningResponse = results[winnerIndex];
    const losingScreen = await results[loserIndex].text();
    assert.match(
      losingScreen,
      /No se ha podido realizar el pedido.*Fermentado original:.*pediste 3; quedan 2/s,
    );
    assert.equal(count(), 1);
    assert.equal(winningResponse.headers.get('Location'), base + '?pedido=' + id);
    assert.equal(
      (await confirm(id, winner)).headers.get('Location'),
      winningResponse.headers.get('Location'),
    );
    const stock = raw
      .prepare('SELECT stock_units,sale_units FROM store_products WHERE id=?')
      .get(a);
    assert.deepEqual({ ...stock }, { stock_units: 4, sale_units: 2 });
    assert.equal(
      raw.prepare('SELECT checkout_source FROM customer_orders').get().checkout_source,
      null,
    );
    assert.equal(count(), 1);
    assert.match(
      await (await request(base + '?pedido=' + id, { headers: winner })).text(),
      /Pedido de prueba.*recibido/,
    );
    assert.doesNotMatch(
      await (await request(base + '?pedido=' + id, { headers: loser })).text(),
      /Pedido de prueba.*recibido/,
    );
    assert.equal((await request(shop + '/pedidos/' + id, { headers: staff })).status, 403);
    assert.equal(
      (await request('/tiendas/otra/pedidos/' + id, { headers: otherOwner })).status,
      404,
    );
    assert.equal(
      (await request(shop + '/pedidos/' + id, { headers: winner })).headers.get('Location'),
      '/auth/google',
    );
    assert.match(
      await (await request(shop, { headers: merchant })).text(),
      /href="\/tiendas\/noctiva\/pedidos"[^>]*>(?:(?!<\/a>)[\s\S])*?<strong data-live-count[^>]*>1<\/strong>/,
    );
    const statusPath = shop + '/pedidos/estado';
    assert.equal((await request(statusPath, { headers: staff })).status, 403);
    assert.equal((await request(statusPath, { headers: winner })).status, 401);
    assert.deepEqual(await (await request(statusPath, { headers: merchant })).json(), {
      count: 1,
      lifetime: 1,
      revision: 0,
    });
    assert.deepEqual(
      await (await request(statusPath + '?lista=1&version=1:0', { headers: merchant })).json(),
      { count: 1, lifetime: 1, revision: 0 },
    );
    const live = await (
      await request(statusPath + '?lista=1&version=0:0', { headers: merchant })
    ).json();
    assert.equal(live.count, 1);
    assert.equal(live.orders[0].id, id);
    assert.equal(live.next, false);
    assert.match(
      await (await request(shop + '/pedidos', { headers: merchant })).text(),
      new RegExp(id),
    );
    raw.prepare("UPDATE store_products SET name='Cambiado', price_cents=700 WHERE id=?").run(a);
    const details = await (await request(shop + '/pedidos/' + id, { headers: merchant })).text();
    assert.match(details, /Fermentado original.*3 × 3,50.*10,50/s);
    assert.doesNotMatch(details, /Pedido de prueba\. Sin pago registrado\./);
    assert.doesNotMatch(details, /Cambiado/);
    assert.ok(!details.includes('>' + loserSubject + '@gmail.com<'));
    assert.match(
      details,
      new RegExp(
        /Resumen del pedido"><p>[^<]+<time[^>]+>[^<]+<\/time>[^<]+<span class="order-customer-email">cliente@gmail\.com<\/span><\/p>/.source.replace(
          'cliente@',
          winnerSubject + '@',
        ),
      ),
    );
    assert.doesNotMatch(JSON.stringify(live), /(?:otro-)?cliente@gmail\.com/);
    assert.doesNotMatch(
      await (await request(base + '?pedido=' + id, { headers: winner })).text(),
      /order-customer-email/,
    );
    raw
      .prepare('UPDATE platform_identities SET email=? WHERE google_subject=?')
      .run('unsafe<&@example.test', winnerSubject);
    const escaped = await (await request(shop + '/pedidos/' + id, { headers: merchant })).text();
    assert.match(escaped, /unsafe&lt;&amp;@example\.test/);
    raw.prepare('DELETE FROM platform_identities WHERE google_subject=?').run(winnerSubject);
    const withoutEmail = await (
      await request(shop + '/pedidos/' + id, { headers: merchant })
    ).text();
    assert.doesNotMatch(withoutEmail, /order-customer-email/);
    const row = shop + '/pedidos/' + id,
      bin = shop + '/productos/papelera';
    assert.equal((await request(row + '/borrar', { headers: merchant })).status, 405);
    assert.equal((await post(row + '/borrar', {}, staff)).status, 403);
    assert.equal(
      (await post('/tiendas/otra/pedidos/' + id + '/borrar', {}, otherOwner)).status,
      404,
    );
    assert.equal((await post(row + '/borrar', {}, merchant, 'https://other.invalid')).status, 403);
    assert.equal((await post(row + '/borrar', {}, merchant)).status, 303);
    assert.equal((await request(row, { headers: merchant })).status, 404);
    const archived = await (await request(statusPath + '?lista=1', { headers: merchant })).json();
    assert.deepEqual(archived, { count: 0, lifetime: 1, revision: 1, next: false, orders: [] });
    assert.match(
      await (await request(bin, { headers: merchant })).text(),
      new RegExp(id + '/recuperar'),
    );
    assert.match(
      await (await request(base + '?pedido=' + id, { headers: winner })).text(),
      /Pedido de prueba.*recibido/,
    );
    assert.deepEqual(
      raw.prepare('SELECT stock_units,sale_units FROM store_products WHERE id=?').get(a),
      stock,
    );
    assert.equal((await post(row + '/recuperar', {}, merchant)).status, 303);
    assert.equal((await post(row + '/recuperar', {}, merchant)).status, 404);
    assert.equal((await request(row, { headers: merchant })).status, 200);
    assert.doesNotMatch(
      await (await request(bin, { headers: merchant })).text(),
      new RegExp(id + '/recuperar'),
    );
    assert.deepEqual(await (await request(statusPath, { headers: merchant })).json(), {
      count: 1,
      lifetime: 1,
      revision: 2,
    });

    const stale = await (await request(base, { headers: loser })).text();
    assert.match(
      stale,
      /Quedan 2.*aria-label="Quitar Cambiado del carrito".*<svg.*Realizar pedido/s,
    );
    const removed = await post(base + '/productos/' + a + '/quitar', {}, loser);
    assert.equal(removed.status, 303);
    const destination = removed.headers.get('Location');
    assert.match(destination, /quitado=1/);
    const emptyWithNotice = await (await request(destination, { headers: loser })).text();
    assert.match(
      emptyWithNotice,
      /role="status" data-notice-query="quitado" data-i18n="Producto eliminado.">Producto eliminado\.<\/p>.*Tu carrito está vacío/s,
    );
    const repeated = await post(base + '/productos/' + a + '/quitar', {}, loser);
    assert.equal(repeated.status, 303);
    assert.doesNotMatch(repeated.headers.get('Location'), /quitado=1/);
    const product = shop + '/productos/' + a;
    assert.equal((await post(product + '/eliminar', { confirmar: '1' }, merchant)).status, 404);
    assert.equal((await post(product + '/borrar', {}, merchant)).status, 303);
    assert.equal((await post(product + '/eliminar', { confirmar: '1' }, merchant)).status, 303);
    assert.equal(raw.prepare('SELECT id FROM store_products WHERE id=?').get(a), undefined);
    assert.match(
      await (await request(row, { headers: merchant })).text(),
      /Fermentado original.*3 × 3,50.*10,50/s,
    );

    const purge = row + '/eliminar';
    assert.equal(
      (await request(purge, { headers: merchant })).status,
      404,
      'un pedido activo no se puede purgar',
    );
    assert.equal((await post(purge, { confirmar: '1' }, merchant)).status, 404);
    assert.equal((await post(row + '/borrar', {}, merchant)).status, 303);
    const trash = await (await request(bin, { headers: merchant })).text();
    assert.match(trash, new RegExp(purge));
    assert.match(
      await (await request(purge, { headers: merchant })).text(),
      /no podrás recuperarlo/,
    );
    assert.equal((await post(purge, {}, merchant)).status, 400);
    assert.equal((await post(purge, { confirmar: '1' }, staff)).status, 403);
    assert.equal(
      (await post('/tiendas/otra/pedidos/' + id + '/eliminar', { confirmar: '1' }, otherOwner))
        .status,
      404,
    );
    assert.equal(
      (await post(purge, { confirmar: '1' }, merchant, 'https://other.invalid')).status,
      403,
    );
    const purged = await post(purge, { confirmar: '1' }, merchant);
    assert.equal(purged.status, 303);
    assert.equal(purged.headers.get('Location'), bin);
    const after = await (await request(bin, { headers: merchant })).text();
    assert.doesNotMatch(after, new RegExp(id));
    assert.equal((await post(row + '/recuperar', {}, merchant)).status, 404);
    assert.equal((await post(purge, { confirmar: '1' }, merchant)).status, 404);
    assert.equal((await request(row, { headers: merchant })).status, 404);
    assert.match(
      await (await request(base + '?pedido=' + id, { headers: winner })).text(),
      /Pedido de prueba.*recibido/,
    );
    assert.equal((await confirm(id, winner)).headers.get('Location'), base + '?pedido=' + id);
    assert.equal(count(), 1);
    assert.deepEqual(await (await request(statusPath, { headers: merchant })).json(), {
      count: 0,
      lifetime: 1,
      revision: 3,
    });
  } finally {
    raw.close();
  }
});

for (const concurrent of [true, false]) {
  test(
    'si se agota un producto, el carrito perdedor no compra ninguna línea y recibe su nombre' +
      (concurrent ? ' (concurrencia)' : ' (carrito múltiple rechazado)'),
    async () => {
      const { request, raw } = setup();
      try {
        raw.exec(`INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units) VALUES
      ('${a}','noctiva','Último plato','Descripción',350,1,1,1),
      ('${b}','noctiva','Plato disponible','Descripción',500,1,4,4);`);
        const first = { Cookie: cookie(await login(request, 'cliente')) },
          second = { Cookie: cookie(await login(request, 'otro-cliente')) };
        const post = (path, body, h) =>
          request('/comprar/noctiva' + path, {
            method: 'POST',
            headers: { ...h, Origin: origin },
            body: new URLSearchParams(body),
          });
        for (const h of [first, second])
          await post('/productos/' + a + '/anadir', { quantity: '1' }, h);
        await post('/productos/' + b + '/anadir', { quantity: '2' }, second);
        const confirmFirst = () =>
          post('/realizar-pedido', { pedido: crypto.randomUUID(), total: '350' }, first);
        const confirmSecond = () =>
          post('/realizar-pedido', { pedido: crypto.randomUUID(), total: '1350' }, second);
        // Keep a true race, plus a controlled case in which the multi-line cart loses.
        const results = concurrent
          ? await Promise.all([confirmFirst(), confirmSecond()])
          : [await confirmFirst(), await confirmSecond()];
        assert.deepEqual(
          results.map((response) => response.status).sort((a, b) => a - b),
          [303, 409],
        );
        const secondWon = results[1].status === 303;
        if (!concurrent) assert.equal(secondWon, false);
        const loser = results[secondWon ? 0 : 1];
        const error = (await loser.text())
          .split('<div class="notice error" role="alert">')[1]
          .split('</div>')[0];
        assert.match(error, /Último plato:.*no quedan unidades/s);
        assert.doesNotMatch(error, /Plato disponible/);
        assert.equal(
          raw.prepare('SELECT sale_units FROM store_products WHERE id=?').get(b).sale_units,
          secondWon ? 2 : 4,
        );
        assert.equal(
          raw.prepare('SELECT sale_units FROM store_products WHERE id=?').get(a).sale_units,
          0,
        );
        assert.equal(raw.prepare('SELECT count(*) n FROM customer_orders').get().n, 1);
        assert.equal(
          raw.prepare('SELECT count(*) n FROM customer_order_lines').get().n,
          secondWon ? 2 : 1,
        );
        assert.equal(
          raw.prepare('SELECT count(*) n FROM customer_cart_items').get().n,
          secondWon ? 1 : 2,
        );
      } finally {
        raw.close();
      }
    },
  );
}

test('la nueva carta muestra los productos ilustrados y archiva los anteriores solo en NOCTIVA', async () => {
  const { request, raw } = setup();
  try {
    raw.exec(`INSERT INTO stores(slug,name) VALUES ('otra','Otra tienda');
      INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units)
      VALUES ('${a}','noctiva','Producto anterior','Descripción',350,1,8,5),
      ('${b}','otra','Producto ajeno','Descripción',400,1,8,4);`);
    const h = { Cookie: cookie(await login(request, 'cliente')) };
    raw.exec(
      readFileSync(new URL('../drizzle/0012_noctiva_demo_products.sql', import.meta.url), 'utf8'),
    );
    assert.equal(
      raw
        .prepare('SELECT stock_units FROM store_products WHERE id=? AND deleted_at IS NOT NULL')
        .get(a)?.stock_units,
      8,
    );
    assert.equal(
      raw.prepare('SELECT deleted_at FROM store_products WHERE id=?').get(b)?.deleted_at,
      null,
    );
    const seeds = raw
      .prepare(
        "SELECT id,name,price_cents,sale_units,photo_type FROM store_products WHERE store_slug='noctiva' AND deleted_at IS NULL ORDER BY created_at DESC",
      )
      .all();
    assert.deepEqual(
      seeds.map((p) => [p.name, p.price_cents, p.sale_units, p.photo_type]),
      [
        ['Natural', 320, 6, 'image/webp'],
        ['Vainilla', 360, 4, 'image/webp'],
        ['Dúo para compartir', 590, 5, 'image/webp'],
        ['Cacao', 390, 0, 'image/webp'],
      ],
    );
    const shop = await (await request('/comprar/noctiva', { headers: h })).text();
    assert.match(
      shop,
      /client-hero-art.*Fermentados.*Packs.*Natural.*Vainilla.*Dúo para compartir.*Ver pedido/s,
    );
    assert.match(shop, /Cacao.*Agotado/s);
    assert.doesNotMatch(shop, /Producto anterior|Producto ajeno/);
    const packs = await (await request('/comprar/noctiva?categoria=Packs', { headers: h })).text();
    assert.match(packs, /categoria=Packs" aria-current="true".*Dúo para compartir/s);
    assert.doesNotMatch(packs, /id="price-64feea24/);
    const img = await request('/comprar/noctiva/productos/' + seeds[0].id + '/foto', {
      headers: h,
    });
    assert.equal(img.headers.get('Content-Type'), 'image/webp');
    const buf = Buffer.from(await img.arrayBuffer());
    assert.equal(buf.toString('ascii', 8, 12), 'WEBP');
    const other = await (await request('/comprar/otra', { headers: h })).text();
    assert.match(other, /customer-ui.*Producto ajeno/s);
    assert.doesNotMatch(other, /client-hero-art|noche.webp|Dúo para compartir/);
  } finally {
    raw.close();
  }
});

test('el botón rápido y los extras usan precios del servidor y no dividen el stock del mismo producto', async () => {
  const { request, raw } = setup();
  try {
    raw.exec(
      readFileSync(new URL('../drizzle/0012_noctiva_demo_products.sql', import.meta.url), 'utf8'),
    );
    const natural = '64feea24-ad0d-58a0-b266-f9fa4c669c4d',
      path = '/comprar/noctiva',
      post = path + '/productos/' + natural;
    raw.prepare('UPDATE store_products SET sale_units=3,stock_units=3 WHERE id=?').run(natural);
    const headers = { Cookie: cookie(await login(request, 'cliente')), Origin: origin };
    const send = (url, entries, extraHeaders = {}) =>
      request(url, {
        method: 'POST',
        headers: { ...headers, ...extraHeaders },
        body: new URLSearchParams(entries),
      });
    const empty = await (await request(path, { headers })).text();
    assert.match(
      empty,
      /<dialog class="client-cart noctiva-cart" id="customer-cart" aria-labelledby="cart-title">/,
    );
    const quick = await send(
      post + '/anadir',
      { quantity: '1', quick: '1' },
      { Accept: 'application/json' },
    );
    assert.equal(quick.status, 200);
    assert.equal((await quick.json()).count, '1 artículo');
    assert.equal((await send(post + '/anadir', { quantity: '1', extra: 'inventado' })).status, 422);
    assert.equal((await send(post + '/anadir', { quantity: '3', extra: 'canela' })).status, 409);
    assert.equal(
      (await send(post + '/anadir', { quantity: '2', extra: 'canela', price: '1' })).status,
      303,
    );
    const opened = await (await request(path + '?ver=pedido', { headers })).text();
    assert.match(opened, /<dialog[^>]+open data-auto-open/);
    assert.match(opened, /Canela.*Total a pagar:.*10,20/s);
    const id = crypto.randomUUID();
    assert.equal(
      (await send(path + '/realizar-pedido', { pedido: id, total: '1020' })).status,
      303,
    );
    const lines = raw
      .prepare(
        'SELECT unit_cents,units,extras_label FROM customer_order_lines WHERE order_id=? ORDER BY unit_cents',
      )
      .all(id);
    assert.deepEqual(
      lines.map((x) => [x.unit_cents, x.units, x.extras_label]),
      [
        [320, 1, ''],
        [350, 2, 'Canela'],
      ],
    );
    assert.equal(
      raw.prepare('SELECT sale_units FROM store_products WHERE id=?').get(natural).sale_units,
      0,
    );
    const sold = await (await request(path, { headers })).text();
    assert.match(sold, /Natural.*Agotado/s);
    assert.match(
      sold,
      /data-quick-add data-live-buy hidden>[\s\S]*?<button type="submit" disabled aria-label="Añadir Natural"/,
    );
  } finally {
    raw.close();
  }
});

test('domicilio es explícito, preserva el recibo y solo se guarda en tiendas activadas', async () => {
  const { request, raw } = setup();
  try {
    raw.exec(`INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units)
      VALUES ('${a}','noctiva','Fermentado','Descripción',350,1,7,5);`);
    const base = '/comprar/noctiva',
      shop = '/tiendas/noctiva';
    const customer = { Cookie: cookie(await login(request, 'cliente-domicilio')) },
      other = { Cookie: cookie(await login(request, 'otro-domicilio')) };
    const merchant = { Cookie: cookie(await login(request, 'owner', '/auth/google')) };
    const post = (path, body, h = customer) =>
      request(path, {
        method: 'POST',
        headers: { ...h, Origin: origin },
        body: new URLSearchParams(body),
      });
    const id = crypto.randomUUID(),
      address = 'Calle <Luz>, 12, 43201 Reus';
    const payload = { pedido: id, total: '350', punto: 'domicilio', direccion: address };
    assert.equal((await post(base + '/productos/' + a + '/anadir', { quantity: '1' })).status, 303);
    assert.doesNotMatch(
      await (await request(base + '?ver=pedido', { headers: customer })).text(),
      /value="domicilio"/,
    );
    assert.equal((await post(base + '/realizar-pedido', payload)).status, 409);
    raw.exec(
      "INSERT INTO store_operating_settings (store_slug,address,latitude,longitude,home_delivery) VALUES ('noctiva','Reus',41.15,1.10,1)",
    );
    const menu = await (await request(base + '?ver=pedido', { headers: customer })).text();
    assert.match(
      menu,
      /type="radio" name="punto" value="domicilio"[^>]+>\s*<span><strong data-i18n="A domicilio">A domicilio/,
    );
    assert.match(menu, /Entrega sujeta a confirmación/);
    const withoutMode = await post(base + '/realizar-pedido', { ...payload, punto: '' });
    assert.equal(withoutMode.status, 409);
    assert.match(
      await withoutMode.text(),
      /id="checkout-point-error"[^>]+>Elige un punto de entrega para continuar/,
    );

    const missing = await post(base + '/realizar-pedido', { ...payload, direccion: ' ' });
    assert.equal(missing.status, 409);
    const page = await missing.text();
    assert.match(
      page,
      /role="alert" data-notice-only data-address-error><p[^>]*>Indica la dirección/,
    );
    assert.match(page, /id="checkout-address"[^>]+aria-invalid="true" autofocus/);
    assert.equal(raw.prepare('SELECT count(*) n FROM customer_orders').get().n, 0);
    raw.exec(
      "UPDATE store_operating_settings SET shipping_cents=222,free_shipping_cents=400,minimum_order_cents=399,lead_hours=2 WHERE store_slug='noctiva'",
    );
    const minimum = await post(base + '/realizar-pedido', payload);
    assert.equal(minimum.status, 409);
    assert.match(await minimum.text(), /pedido mínimo para entrega/);
    raw.exec(
      "UPDATE store_operating_settings SET minimum_order_cents=300 WHERE store_slug='noctiva'",
    );
    const outdated = await post(base + '/realizar-pedido', payload);
    assert.equal(outdated.status, 409);
    assert.match(await outdated.text(), /coste del envío ha cambiado/);
    const result = await post(base + '/realizar-pedido', { ...payload, envio: '222' });
    assert.equal(result.status, 303);
    assert.deepEqual(
      {
        ...raw
          .prepare(
            'SELECT home_delivery_address,total_cents,shipping_cents,delivery_ready_at,delivery_status FROM customer_orders',
          )
          .get(),
      },
      {
        home_delivery_address: address,
        total_cents: 572,
        shipping_cents: 222,
        delivery_ready_at: 8200000,
        delivery_status: 'unverified',
      },
    );
    assert.match(
      await (await request(base + '?pedido=' + id, { headers: customer })).text(),
      /A domicilio<\/strong> · Calle &lt;Luz&gt;/,
    );
    assert.doesNotMatch(
      await (await request(base + '?pedido=' + id, { headers: other })).text(),
      /Calle &lt;Luz&gt;/,
    );
    assert.match(
      await (await request(shop + '/pedidos/' + id, { headers: merchant })).text(),
      /A domicilio<\/strong> · Calle &lt;Luz&gt;/,
    );
    const listing = await (await request(shop + '/pedidos', { headers: merchant })).text();
    assert.match(
      listing,
      /class="order-list-reference">Pedido [0-9A-F]+<\/strong>\s*<small class="order-list-delivery order-fulfilment order-fulfilment-home"[^>]*>A domicilio<\/small><time/,
    );
    assert.ok(listing.includes('href="' + shop + '/pedidos/' + id + '"'));
    assert.match(listing, />Ver detalle<\/a>/);
    assert.doesNotMatch(listing, /Calle &lt;Luz&gt;/);

    assert.doesNotMatch(
      await (await request(shop + '/pedidos/estado?lista=1', { headers: merchant })).text(),
      /Calle/,
    );
    assert.equal(
      (await post(shop + '/pedidos/' + id + '/aceptar-envio', {}, merchant)).status,
      303,
    );
    assert.equal(
      raw.prepare('SELECT delivery_status FROM customer_orders').get().delivery_status,
      'accepted',
    );
    raw.exec("UPDATE store_operating_settings SET home_delivery=0 WHERE store_slug='noctiva'");
    assert.equal(
      (await post(base + '/realizar-pedido', payload)).headers.get('Location'),
      result.headers.get('Location'),
    );
    assert.equal(
      raw.prepare('SELECT sale_units FROM store_products WHERE id=?').get(a).sale_units,
      4,
    );
  } finally {
    raw.close();
  }
});

test('extras de tienda con foto: válidos en productos futuros, aislados por tienda y con precio guardado en el pedido', async () => {
  const { request, raw } = setup();
  const seed = readFileSync(
    new URL('../drizzle/0025_noctiva_trial_extras.sql', import.meta.url),
    'utf8',
  );
  try {
    raw.exec(seed);
    raw.exec(seed);
    assert.equal(raw.prepare('SELECT count(*) n FROM store_extras').get().n, 4);
    raw.exec(`INSERT INTO stores(slug,name) VALUES ('otra','Otra tienda');
      INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units) VALUES
      ('${a}','noctiva','Original','Descripción',450,1,8,5),
      ('${b}','noctiva','Shirota','Descripción',450,1,8,5),
      ('${d}','otra','Otro producto','Descripción',450,1,8,5)`);
    const merchant = { Cookie: cookie(await login(request, 'owner', '/auth/google')) },
      cust = { Cookie: cookie(await login(request, 'cliente')) };
    const manage = '/tiendas/noctiva/extras',
      catalog = '/comprar/noctiva';
    const manager = await (await request(manage, { headers: merchant })).text();
    assert.doesNotMatch(manager, /Los extras activos y disponibles/);
    assert.match(
      manager,
      /<div class="extras-list-layout">\s*<a class="action-link extras-new"[^>]+>\+ Nuevo extra<\/a>\s*<ul>/,
    );
    assert.match(manager, /Semillas de calabaza/);
    assert.match(manager, /<h2 class="merchant-title sr-only">Extras<\/h2>/);
    const p = (prefix, id) => prefix + '/productos/' + id;
    const picture = '/extras/_lino/foto';
    for (const id of [a, b])
      assert.match(
        await (await request(p(catalog, id), { headers: cust })).text(),
        /id="client-extras-title" data-i18n="Extras">Extras<\/h2>.*class="client-extra-grid".*_lino/s,
      );
    assert.doesNotMatch(
      await (await request(p('/comprar/otra', d), { headers: cust })).text(),
      /client-extra-grid/,
    );
    assert.equal((await request('/comprar/otra' + picture, { headers: cust })).status, 404);
    assert.equal((await request(catalog + picture)).status, 401);
    const image = await request(catalog + picture, { headers: cust });
    assert.equal(image.headers.get('Content-Type'), 'image/webp');
    assert.equal(Buffer.from(await image.arrayBuffer()).toString('ascii', 8, 12), 'WEBP');
    const form = (name, label, price, active, file) => {
      const f = new FormData();
      for (const [k, v] of Object.entries({ name, label, price })) f.set(k, v);
      if (active) f.set('active', '1');
      if (file) f.set('photo', file);
      return f;
    };
    const save = (url, body, from = origin) =>
      request(manage + url, { method: 'POST', headers: { ...merchant, Origin: from }, body });
    assert.equal(
      (
        await save(
          '/_lino',
          form('Semillas de lino', 'Lino', '0,20', true),
          'https://other.invalid',
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await save(
          '/nuevo',
          form(
            'Extra nuevo',
            'Nuevo',
            '0,25',
            true,
            new File(['<svg/>'], 'test.png', { type: 'image/png' }),
          ),
        )
      ).status,
      422,
    );
    assert.equal(
      (await save('/_lino', form('Semillas de lino', 'Lino', '0,20', true))).status,
      303,
    );
    assert.equal(
      (
        await save(
          '/nuevo',
          form(
            'Extra nuevo',
            'Nuevo',
            '0,25',
            true,
            new File([photo], 'test.png', { type: 'image/png' }),
          ),
        )
      ).status,
      303,
    );
    const requestJson = (url, body, extra = {}) =>
      request(manage + url, {
        method: 'POST',
        headers: { ...merchant, Origin: origin, Accept: 'application/json', ...extra },
        body,
      });
    const rejected = await requestJson(
      '/nuevo',
      form(
        'Archivo malo',
        'Malo',
        '0,25',
        true,
        new File(['no es imagen'], 'extra.png', { type: 'image/png' }),
      ),
    );
    assert.equal(rejected.status, 422);
    assert.deepEqual(await rejected.json(), {
      error: 'Usa una foto válida en JPEG, PNG o WebP de hasta 1,5 MB.',
    });
    const oversized = await requestJson(
      '/_lino',
      form(
        'Semillas de lino',
        'Lino',
        '0,20',
        true,
        new File([new Uint8Array(2_000_000)], 'grande.png', { type: 'image/png' }),
      ),
    );
    assert.equal(oversized.status, 413);
    assert.match((await oversized.json()).error, /1,5 MB/);
    const updated = await requestJson(
      '/_lino',
      form(
        'Semillas de lino',
        'Lino',
        '0,20',
        true,
        new File([photo], 'test.png', { type: 'image/png' }),
      ),
    );
    assert.equal(updated.status, 200);
    assert.deepEqual(await updated.json(), { location: manage + '?guardado=1' });
    assert.equal(updated.headers.has('Location'), false);
    assert.equal(
      (await request(catalog + picture, { headers: cust })).headers.get('Content-Type'),
      'image/png',
    );
    assert.match(await (await request(p(catalog, b), { headers: cust })).text(), /Extra nuevo/);
    const customerPost = (url, fields) =>
      request(url, {
        method: 'POST',
        headers: { ...cust, Origin: origin },
        body: new URLSearchParams(fields),
      });
    assert.equal(
      (
        await customerPost(p(catalog, a) + '/anadir', [
          ['quantity', '2'],
          ['extra', '_lino'],
        ])
      ).status,
      303,
    );
    const id = 'aa000000-0000-4000-8000-000000000001';
    const checkout = await customerPost(catalog + '/realizar-pedido', { pedido: id, total: '940' });
    assert.equal(checkout.status, 303);
    const order = raw
      .prepare('SELECT unit_cents,units,extras_label FROM customer_order_lines WHERE order_id=?')
      .get(id);
    assert.deepEqual({ ...order }, { unit_cents: 470, units: 2, extras_label: 'Semillas de lino' });
    const detailUrl = '/tiendas/noctiva/pedidos/' + id;
    const compact = await (await request(detailUrl, { headers: merchant })).text();
    assert.match(
      compact,
      /order-line-name">Original<\/strong>\s*<small class="order-line-extras" title="Extras: Semillas de lino">Extras: Lino<\/small>.*order-line-quantity">2 × 4,70.*order-line-total">9,40/s,
    );
    assert.equal(
      (await save('/_lino', form('Lino alternativo', 'Lino', '0,65', false))).status,
      303,
    );
    const historical = await (await request(detailUrl, { headers: merchant })).text();
    assert.match(historical, /Extras: Semillas de lino<\/small>/);
    assert.doesNotMatch(historical, /Lino alternativo/);
    assert.equal((await request(catalog + picture, { headers: cust })).status, 404);
    assert.doesNotMatch(
      await (await request(p(catalog, b), { headers: cust })).text(),
      /value="_lino"/,
    );
    assert.equal(
      raw.prepare('SELECT unit_cents FROM customer_order_lines WHERE order_id=?').get(id)
        .unit_cents,
      470,
    );
    const exhausted = form('Lino alternativo', 'Lino', '0,65', true);
    exhausted.set('sold_out', '1');
    assert.equal((await save('/_lino', exhausted)).status, 303);
    assert.match(await (await request(manage, { headers: merchant })).text(), /0,65.*Agotado/);
    assert.doesNotMatch(
      await (await request(p(catalog, b), { headers: cust })).text(),
      /value="_lino"/,
    );
    assert.equal((await request(catalog + picture, { headers: cust })).status, 404);
    assert.equal(
      (
        await customerPost(p(catalog, b) + '/anadir', [
          ['quantity', '1'],
          ['extra', '_lino'],
        ])
      ).status,
      422,
    );
    exhausted.delete('sold_out');
    assert.equal((await save('/_lino', exhausted)).status, 303);
    assert.equal((await request(catalog + picture, { headers: cust })).status, 200);
    const remove = (values, from = origin) =>
      request(manage + '/_lino/eliminar', {
        method: 'POST',
        headers: { ...merchant, Origin: from },
        body: new URLSearchParams(values),
      });
    assert.equal((await remove({ confirmar: '1' }, 'https://other.invalid')).status, 403);
    assert.equal((await remove({})).status, 400);
    assert.equal((await remove({ confirmar: '1' })).status, 303);
    assert.equal(
      raw
        .prepare("SELECT count(*) n FROM store_extras WHERE store_slug='noctiva' AND id='_lino'")
        .get().n,
      0,
    );
    assert.equal((await request(catalog + picture, { headers: cust })).status, 404);
    assert.equal(
      raw.prepare('SELECT unit_cents FROM customer_order_lines WHERE order_id=?').get(id)
        .unit_cents,
      470,
    );
  } finally {
    raw.close();
  }
});

test('los primeros planos del piloto reemplazan solo las fotos originales de NOCTIVA', () => {
  const { raw } = setup();
  const migrate = (name) =>
    raw.exec(readFileSync(new URL('../drizzle/' + name + '.sql', import.meta.url), 'utf8'));
  const picture = (id) =>
    raw
      .prepare(
        "SELECT photo,photo_type,label,price_cents,active FROM store_extras WHERE store_slug='noctiva' AND id=?",
      )
      .get(id);
  try {
    migrate('0025_noctiva_trial_extras');
    const before = picture('_calabaza');
    raw
      .prepare(
        "UPDATE store_extras SET photo=?,photo_type='image/png',price_cents=20 WHERE store_slug='noctiva' AND id='_lino'",
      )
      .run(photo);
    const custom = picture('_lino');
    raw.exec(`INSERT INTO stores(slug,name) VALUES ('otra','Otra tienda');
      INSERT INTO store_extras(store_slug,id,name,label,price_cents,active,photo,photo_type) SELECT 'otra',id,name,label,price_cents,active,photo,photo_type FROM store_extras WHERE store_slug='noctiva' AND id='_calabaza'`);
    migrate('0026_noctiva_trial_extra_photo_closeups');
    migrate('0026_noctiva_trial_extra_photo_closeups');
    const after = picture('_calabaza');
    assert.notDeepEqual(after.photo, before.photo);
    assert.equal(after.photo_type, 'image/webp');
    assert.equal(after.label, before.label);
    assert.equal(after.price_cents, before.price_cents);
    assert.equal(after.active, before.active);
    assert.deepEqual(picture('_lino'), custom);
    assert.deepEqual(
      raw.prepare("SELECT photo FROM store_extras WHERE store_slug='otra' AND id='_calabaza'").get()
        .photo,
      before.photo,
    );
  } finally {
    raw.close();
  }
});

test('renueva solo el lino, la chía y la miel de muestra, sin alterar fotos personalizadas', () => {
  const { raw } = setup();
  const migrate = (name) =>
    raw.exec(readFileSync(new URL('../drizzle/' + name + '.sql', import.meta.url), 'utf8'));
  const picture = (id) =>
    raw
      .prepare(
        "SELECT photo,name,price_cents,active FROM store_extras WHERE store_slug='noctiva' AND id=?",
      )
      .get(id);
  try {
    migrate('0025_noctiva_trial_extras');
    migrate('0026_noctiva_trial_extra_photo_closeups');
    const before = Object.fromEntries(
      ['_lino', '_chia', '_calabaza', '_miel'].map((id) => [id, picture(id)]),
    );
    migrate('0027_noctiva_extra_distinct_photos');
    for (const id of ['_lino', '_chia', '_miel']) {
      const after = picture(id);
      assert.notDeepEqual(after.photo, before[id].photo);
      assert.deepEqual({ ...after, photo: null }, { ...before[id], photo: null });
    }
    assert.deepEqual(picture('_calabaza'), before._calabaza);
    raw
      .prepare(
        "UPDATE store_extras SET photo=?,photo_type='image/png',price_cents=25 WHERE store_slug='noctiva' AND id='_chia'",
      )
      .run(photo);
    const custom = picture('_chia'),
      flax = picture('_lino');
    migrate('0027_noctiva_extra_distinct_photos');
    assert.deepEqual(picture('_chia'), custom);
    assert.deepEqual(picture('_lino'), flax);
  } finally {
    raw.close();
  }
});
test('NOCTIVA presenta peso, precio y disponibilidad reales en la carta de cliente', async () => {
  const { request, raw } = setup();
  try {
    raw.exec(`INSERT INTO store_products(id,store_slug,name,description,quantity_milli,unit,price_cents,created_at,stock_units,sale_units)
      VALUES ('${a}','noctiva','Yocool MIXTO','Descripción anterior',400000,'g',450,1,5,5),
      ('${b}','noctiva','Yocool Shirota','Descripción anterior',400000,'g',489,2,3,3),
      ('${c}','noctiva','Yocool Helveticus','Descripción anterior',300000,'g',490,3,1,0)`);
    raw.prepare('UPDATE store_products SET catalog_visible=1 WHERE id=?').run(c);
    const customer = await login(request, 'cliente'),
      headers = { Cookie: cookie(customer) };
    const page = await (await request('/comprar/noctiva', { headers })).text();
    assert.match(
      page,
      /data-culture="premium">4 cultivos.*Yocool MIXTO.*4,50.*400 g.*100 g de cada uno.*Quedan 5/s,
    );
    assert.match(page, /data-culture="shirota">Shirota.*4,89.*400 g.*Quedan 3/s);
    assert.match(
      page,
      /class="noctiva-unavailable".*data-culture="helveticus".*4,90.*300 g.*Agotado/s,
    );
    assert.match(page, /Elaborado en Reus.*Conservar en frío.*Contiene leche.*Pequeños lotes/s);
    const detail = await (await request('/comprar/noctiva/productos/' + a, { headers })).text();
    assert.match(detail, /Reducir cantidad.*cart-quantity.*Aumentar cantidad/s);
    assert.match(detail, /Añadir al pedido.*data-subtotal.*4,50/s);
    assert.doesNotMatch(detail, /class="client-subtotal"/);
    assert.match(
      detail,
      /Mezcla de los cuatro cultivos: Original, Shirota, Gasseri y Helveticus, 100 g de cada uno/,
    );
  } finally {
    raw.close();
  }
});

test('consulta de disponibilidad solo devuelve stock publicado de esa tienda y no prolonga la sesión', async () => {
  const { request, raw } = setup();
  try {
    raw.exec(`INSERT INTO stores(slug,name) VALUES ('otra','Otra tienda');
      INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units,catalog_visible) VALUES
        ('${a}','noctiva','Disponible','Ficha',450,1,3,3,1),
        ('${b}','noctiva','Agotado','Ficha',450,2,0,0,1),
        ('${c}','noctiva','No publicado','Ficha',450,3,0,0,0),
        ('${d}','otra','Otra tienda','Ficha',450,4,3,3,1);
      INSERT INTO store_extras(store_slug,id,name,label,price_cents,active,sold_out) VALUES
        ('noctiva','_chia','Semillas de chía','Chía',10,1,1),
        ('noctiva','_lino','Lino','Lino',30,1,0),
        ('noctiva','_no','Oculto','Oculto',100,0,0),
        ('otra','_otro','Otra tienda','Otro',100,1,1);
      INSERT INTO store_product_extras(product_id,id,name,price_cents) VALUES ('${a}','canela','Canela',20)`);
    const url = '/comprar/noctiva/disponibilidad';
    assert.equal((await request(url + '?id=' + a)).status, 401);
    const headers = { Cookie: cookie(await login(request, 'watcher-stock')) };
    const idle = raw.prepare('SELECT idle FROM customer_sessions').get().idle;
    const get = (path) => request(path, { headers }, 1_005_000);
    const response = await get(url + '?id=' + a + '&id=' + b + '&id=' + c + '&id=' + d);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('Cache-Control'), /no-store/);
    const availability = await response.json();
    assert.deepEqual(
      availability.products.sort((x, y) => x.id.localeCompare(y.id)),
      [
        { id: a, sale_units: 3 },
        { id: b, sale_units: 0 },
      ],
    );
    assert.deepEqual(availability.extras, []);
    const check = (id) => get(url + '?id=' + id + '&detalle=' + id).then((r) => r.json());
    const detail = await check(a);
    assert.deepEqual(
      detail.extras.sort((x, y) => x.id.localeCompare(y.id)),
      [
        { id: '_chia', sold_out: 1 },
        { id: '_lino', sold_out: 0 },
        { id: 'canela', sold_out: 0 },
      ],
    );
    assert.deepEqual(await check(d), { version: availability.version, products: [], extras: [] });
    raw.exec(
      `DELETE FROM store_extras WHERE id='_chia'; UPDATE store_products SET deleted_at=100 WHERE id='${a}';`,
    );
    assert.deepEqual(await check(a), {
      version: availability.version + 2,
      products: [],
      extras: [],
    });
    assert.equal((await get(url + '?id=' + a + '&id=' + a)).status, 400);
    assert.equal((await get(url + '?id=' + a + '&detalle=' + b)).status, 400);
    assert.equal(
      (
        await get(
          url +
            '?' +
            new URLSearchParams(Array.from({ length: 25 }, (_, i) => ['id', crypto.randomUUID()])),
        )
      ).status,
      400,
    );
    assert.equal(raw.prepare('SELECT idle FROM customer_sessions').get().idle, idle);
  } finally {
    raw.close();
  }
});

test('disponibilidad conserva versiones y eventos transaccionales sin precios, aislados por tienda y ficha', async () => {
  const { request, raw } = setup();
  try {
    raw.exec(`INSERT INTO stores(slug,name) VALUES ('otra','Otra tienda');
      INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units,catalog_visible) VALUES
        ('${a}','noctiva','Fermentado','Ficha',450,1,3,3,1),
        ('${b}','noctiva','Fuera de pantalla','Ficha',450,1,2,2,1),
        ('${d}','otra','Otra tienda','Ficha',450,1,2,2,1);
      INSERT INTO store_extras(store_slug,id,name,label,price_cents) VALUES
        ('noctiva','_chia','Chía','Chía',10), ('otra','_otro','Privado de otra tienda','Otro',10);
      INSERT INTO store_product_extras(product_id,id,name,price_cents) VALUES ('${b}','canela','Canela',20)`);
    const headers = { Cookie: cookie(await login(request, 'versiones-stock')) };
    const url = '/comprar/noctiva/disponibilidad?id=' + a + '&detalle=' + a;
    const get = (cursor) =>
      request(url + (cursor === undefined ? '' : '&version=' + cursor), { headers });
    const { version: start } = await (await get()).json();
    assert.equal((await get(start)).status, 304);
    assert.equal((await get('01')).status, 400);
    assert.equal((await request('/comprar/desconocido/disponibilidad', { headers })).status, 404);
    raw.exec(`UPDATE store_products SET price_cents=500 WHERE id='${a}';
      UPDATE store_extras SET price_cents=20 WHERE store_slug='noctiva';
      UPDATE store_extras SET sold_out=1 WHERE store_slug='otra';
      BEGIN;
      UPDATE store_extras SET sold_out=1 WHERE store_slug='noctiva';
      ROLLBACK;`);
    assert.equal((await get(start)).status, 304);
    raw.exec(`UPDATE store_products SET sale_units=0 WHERE id='${a}';
      UPDATE store_products SET sale_units=0 WHERE id='${b}';
      UPDATE store_extras SET sold_out=1 WHERE store_slug='noctiva';
      DELETE FROM store_product_extras WHERE product_id='${b}';`);
    const delta = await (await get(start)).json();
    assert.deepEqual(delta, {
      version: start + 4,
      changes: [
        {
          id: 'noctiva:' + (start + 1),
          version: start + 1,
          tiendaId: 'noctiva',
          tipo: 'producto_agotado',
          entidad: 'producto',
          entidadId: a,
          nombre: 'Fermentado',
          estado: 'agotado',
          stock: 0,
        },
        {
          id: 'noctiva:' + (start + 3),
          version: start + 3,
          tiendaId: 'noctiva',
          tipo: 'extra_agotado',
          entidad: 'extra',
          entidadId: '_chia',
          nombre: 'Chía',
          estado: 'agotado',
        },
      ],
    });
    raw.exec(`UPDATE store_products SET sale_units=1 WHERE id='${a}';
      UPDATE store_extras SET sold_out=0 WHERE store_slug='noctiva';`);
    assert.deepEqual(
      (await (await get(delta.version)).json()).changes.map((c) => c.tipo),
      ['producto_disponible', 'extra_disponible'],
    );
    raw.exec(
      `DELETE FROM store_extras WHERE id='_chia'; UPDATE store_products SET deleted_at=100 WHERE id='${a}';`,
    );
    const retired = await (await get(delta.version + 2)).json();
    assert.equal(retired.version, delta.version + 4);
    assert.equal(retired.changes.at(-1).tipo, 'producto_retirado');
    assert.equal('stock' in retired.changes.at(-1), false);
    raw.exec(`UPDATE store_products SET deleted_at=NULL WHERE id='${a}';`);
    assert.equal(
      (await (await get(retired.version)).json()).changes[0].tipo,
      'producto_disponible',
    );
    for (let i = 0; i < 130; i++)
      raw.prepare('UPDATE store_products SET sale_units=? WHERE id=?').run((i % 2) + 1, a);
    assert.equal(
      raw
        .prepare("SELECT count(*) n FROM customer_availability_events WHERE store_slug='noctiva'")
        .get().n,
      128,
    );
    const old = await (await get(start)).json();
    assert.ok(old.version > start + 128);
    assert.deepEqual(old.products, [{ id: a, sale_units: 2 }]);
    assert.deepEqual(old.extras, []);
    const onlyVersion = await (
      await request('/comprar/noctiva/disponibilidad', { headers })
    ).json();
    assert.deepEqual(onlyVersion, { version: old.version, products: [], extras: [] });
    assert.deepEqual(await (await get(old.version + 3)).json(), old);
  } finally {
    raw.close();
  }
});

test('reconciliar el carrito quita retirados, fusiona variantes y respeta sesiones, agotados y precios', async () => {
  const { request, raw } = setup();
  try {
    raw.exec(`INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units)
      VALUES ('${a}','noctiva','Fermentado','Descripción',450,1,6,6),('${b}','noctiva','Otro','Descripción',450,1,6,6);
      INSERT INTO store_extras(store_slug,id,name,label,price_cents) VALUES ('noctiva','_lino','Lino','Lino',10);`);
    const base = '/comprar/noctiva',
      path = base + '/carrito/reconciliar';
    const one = { Cookie: cookie(await login(request, 'reconcilia-uno')) },
      other = { Cookie: cookie(await login(request, 'reconcilia-dos')) };
    const post = (route, form, identity = one) =>
      request(route, {
        method: 'POST',
        headers: { ...identity, Origin: origin, Accept: 'application/json' },
        ...(form ? { body: new URLSearchParams(form) } : {}),
      });
    const add = (id, extra, identity) =>
      post(
        base + '/productos/' + id + '/anadir',
        { quantity: '1', ...(extra ? { extra } : {}) },
        identity,
      );
    assert.equal((await add(a, '_lino', one)).status, 200);
    assert.equal((await add(a, null, one)).status, 200);
    assert.equal((await add(b, null, one)).status, 200);
    assert.equal((await add(a, '_lino', other)).status, 200);
    raw.exec("UPDATE store_extras SET sold_out=1 WHERE id='_lino';");
    assert.deepEqual((await (await post(path)).json()).removed, []);
    raw.exec(
      `UPDATE store_extras SET active=0 WHERE id='_lino'; UPDATE store_products SET deleted_at=100 WHERE id='${b}';`,
    );
    const r = await post(path);
    assert.equal(r.status, 200);
    const data = await r.json();
    assert.deepEqual(data.removed, [
      { entity: 'extra', id: '_lino', name: 'Lino' },
      { entity: 'producto', id: b, name: 'Otro' },
    ]);
    assert.match(data.cart, /2 artículos/);
    assert.doesNotMatch(data.cart, /Otro|Lino/);
    assert.equal(
      raw.prepare('SELECT count(*) n FROM customer_cart_items WHERE variant=\'["_lino"]\'').get().n,
      1,
    );
    assert.deepEqual((await (await post(path)).json()).removed, []);
    assert.equal(
      (await request(path, { method: 'POST', headers: { ...one, Origin: 'https://otro.example' } }))
        .status,
      403,
    );
  } finally {
    raw.close();
  }
});

test('dos clientes no pueden confirmar simultáneamente la última unidad', async () => {
  const { request, raw } = setup();
  try {
    raw.exec(`INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units)
      VALUES ('${a}','noctiva','Último tarro','Descripción',450,1,1,1);`);
    const base = '/comprar/noctiva';
    const clients = await Promise.all(
      ['ultimo-a', 'ultimo-b'].map(async (name) => ({
        Cookie: cookie(await login(request, name)),
        Origin: origin,
      })),
    );
    const post = (route, fields, headers) =>
      request(base + route, { method: 'POST', headers, body: new URLSearchParams(fields) });
    assert.deepEqual(
      (
        await Promise.all(
          clients.map((h) => post('/productos/' + a + '/anadir', { quantity: '1' }, h)),
        )
      ).map((r) => r.status),
      [303, 303],
    );
    const placed = await Promise.all(
      clients.map((h) =>
        post('/realizar-pedido', { pedido: crypto.randomUUID(), total: '450' }, h),
      ),
    );
    assert.deepEqual(placed.map((r) => r.status).sort(), [303, 409]);
    assert.match(
      await placed.find((r) => r.status === 409).text(),
      /Último tarro:<\/strong> <span data-i18n="no quedan unidades\.">no quedan unidades/,
    );
    assert.equal(raw.prepare('SELECT count(*) n FROM customer_orders').get().n, 1);
    assert.equal(raw.prepare('SELECT sale_units n FROM store_products WHERE id=?').get(a).n, 0);
  } finally {
    raw.close();
  }
});

test('carrito compacto: etiqueta corta, precio unitario condicional e ingredientes legibles', async () => {
  const { request, raw } = setup();
  try {
    raw
      .prepare(
        "INSERT INTO store_products(id,store_slug,name,description,ingredients,price_cents,created_at,stock_units,sale_units) VALUES (?,'noctiva','Original','Ficha','LECHE entera, azucar.',450,1,8,5)",
      )
      .run(a);
    raw.exec(
      "INSERT INTO store_extras(store_slug,id,name,label,price_cents,active,sold_out) VALUES ('noctiva','_prueba','Semillas de lino','Lino',20,1,0)",
    );
    const base = '/comprar/noctiva',
      product = base + '/productos/' + a;
    const headers = { Cookie: cookie(await login(request, 'carrito-compacto')) };
    const detail = await (await request(product, { headers })).text();
    assert.match(detail, /Leche entera, az.car/);
    const add = () =>
      request(product + '/anadir', {
        method: 'POST',
        headers: { ...headers, Origin: origin },
        body: new URLSearchParams([
          ['quantity', '1'],
          ['extra', '_prueba'],
        ]),
      });
    assert.equal((await add()).status, 303);
    const first = await (await request(base + '?ver=pedido', { headers })).text();
    assert.match(first, /<span>Lino<\/span><small data-cart-extra-price="_prueba">/);
    assert.doesNotMatch(first, /data-cart-unit-price/);
    assert.equal((await add()).status, 303);
    const second = await (await request(base + '?ver=pedido', { headers })).text();
    assert.match(second, /data-cart-unit-price>4,70.*por unidad/);
    assert.equal(
      raw.prepare('SELECT ingredients FROM store_products WHERE id=?').get(a).ingredients,
      'LECHE entera, azucar.',
    );
  } finally {
    raw.close();
  }
});

test('NOCTIVA verifica el método activo, protege el IBAN y conserva el método en pedidos antiguos', async () => {
  const { request, raw } = setup();
  const base = '/comprar/noctiva',
    postSettings = '/tiendas/noctiva/ajustes';
  const iban = 'ES9121000418450200051332';
  const hours = Object.fromEntries(
    ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((day) => [
      'hours_' + day + '_mode',
      'closed',
    ]),
  );
  try {
    raw
      .prepare(
        "INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units) VALUES (?,'noctiva','Prueba','Ficha',350,1,7,5)",
      )
      .run(a);
    const customer = { Cookie: cookie(await login(request, 'fixture-pay')) },
      other = { Cookie: cookie(await login(request, 'fixture-other-pay')) };
    const merchant = { Cookie: cookie(await login(request, 'owner', '/auth/google')) };
    const payload = {
      ...hours,
      hours_sat_mode: 'open',
      hours_sat_first_start: '10:00',
      hours_sat_first_end: '12:00',
      address: 'Reus',
      latitude: '41,15',
      longitude: '1,10',
      radius_km: '3',
      home_delivery: '1',
      payment_present: '1',
      exception_present: '1',
    };
    const post = (path, body, h) =>
      request(path, {
        method: 'POST',
        headers: { ...h, Origin: origin },
        body: body instanceof URLSearchParams ? body : new URLSearchParams(body),
      });
    const save = (...methods) => {
      const fields = new URLSearchParams({
        ...payload,
        payment_phone: '612345678',
        payment_iban: iban,
        payment_cash: '1',
        exception_from: '1970-01-01',
        exception_to: '1970-01-02',
        exception_mode: 'closed',
        exception_start: '',
        exception_end: '',
        exception_note: 'Vacaciones',
      });
      for (const method of methods) fields.append('payment_method', method);
      return post(postSettings, fields, merchant);
    };
    assert.equal((await save()).status, 422);
    assert.equal(
      (await post(postSettings, { ...payload, payment_method: 'bizum' }, merchant)).status,
      422,
    );
    assert.equal((await save('card')).status, 422);
    assert.notEqual(
      (
        await post(
          postSettings,
          { ...payload, payment_method: 'cash', payment_cash: '1' },
          customer,
        )
      ).status,
      303,
    );
    assert.equal((await save('bizum', 'cash', 'transfer')).status, 303);
    assert.equal(
      (await post(base + '/productos/' + a + '/anadir', { quantity: '1' }, customer)).status,
      303,
    );
    const cart = await (await request(base + '?ver=pedido', { headers: customer })).text();
    assert.match(cart, /option value="bizum".*option value="cash".*option value="transfer"/s);
    assert.doesNotMatch(cart, /option value="card"|ES9121000418450200051332|612345678/);
    assert.match(
      cart,
      /class="client-shop-hours".*Cerrado ahora\. Abre sábado 03\/01\/1970 a las 10:00/s,
    );
    assert.match(cart, /Vacaciones/);
    assert.match(cart, /Sáb\. 10:00–12:00/);
    const id = crypto.randomUUID();
    const order = { pedido: id, total: '350', punto: 'domicilio', direccion: 'Reus' };
    assert.equal(
      (await post(base + '/realizar-pedido', { ...order, pago: 'card' }, customer)).status,
      409,
    );
    assert.equal(
      raw.prepare('SELECT sale_units FROM store_products WHERE id=?').get(a).sale_units,
      5,
    );
    assert.equal(
      (await post(base + '/realizar-pedido', { ...order, pago: 'transfer' }, customer)).status,
      303,
      'las vacaciones informan, no bloquean',
    );
    assert.equal(
      raw.prepare('SELECT sale_units FROM store_products WHERE id=?').get(a).sale_units,
      4,
    );
    assert.doesNotMatch(
      await (await request(base + '?pedido=' + id, { headers: customer })).text(),
      new RegExp(iban),
    );
    assert.equal(
      (await post('/tiendas/noctiva/pedidos/' + id + '/aceptar-envio', {}, merchant)).status,
      303,
    );
    assert.match(
      await (await request(base + '?pedido=' + id, { headers: customer })).text(),
      new RegExp(iban),
    );
    assert.doesNotMatch(
      await (await request(base + '?pedido=' + id, { headers: other })).text(),
      new RegExp(iban),
    );
    assert.equal((await save('cash')).status, 303);
    assert.match(
      await (await request(base + '?pedido=' + id, { headers: customer })).text(),
      new RegExp(iban),
    );
    assert.equal(
      (await post(base + '/productos/' + a + '/anadir', { quantity: '1' }, customer)).status,
      303,
    );
    const second = await (await request(base + '?ver=pedido', { headers: customer })).text();
    assert.match(second, /option value="cash"/);
    assert.doesNotMatch(second, /option value="transfer"/);
  } finally {
    raw.close();
  }
});
