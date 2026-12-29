import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { merchantRoute } from '../dist/server/index.js';
import { setup, origin, owner, photo, productForm } from './shop-fixture.mjs';

const cookie = (r, prefix) =>
  r.headers
    .getSetCookie()
    .find((c) => c.startsWith(prefix + '='))
    .split(';')[0];
async function start(request) {
  const res = await request('/auth/google');
  const google = new URL(res.headers.get('Location'));
  assert.equal(google.hostname, 'accounts.google.com');
  assert.equal(google.searchParams.get('redirect_uri'), origin + '/auth/google/callback');
  assert.equal(google.searchParams.get('scope'), 'openid email');
  assert.equal(google.searchParams.get('prompt'), 'select_account');
  assert.equal(google.searchParams.get('code_challenge_method'), 'S256');
  const headers = { Cookie: cookie(res, '__Host-noctiva-login-flow') };
  const callback = '/auth/google/callback?code=example&state=' + google.searchParams.get('state');
  return { headers, callback };
}
test('sin credenciales el botón falla de forma cerrada y la portada no se entrega', async () => {
  const { request } = setup(false);
  for (const path of [
    '/auth/google',
    '/tiendas/noctiva',
    '/tiendas/noctiva/noche.webp',
    '/mis-tiendas',
  ])
    assert.equal((await request(path)).status, 503);
});
test('solo la cuenta invitada entra y se guarda su identificador de Google', async () => {
  const { request, raw } = setup();
  const flow = await start(request);
  let r = await request(flow.callback, { headers: flow.headers }, 1_000_000, async () => ({
    subject: 'otra',
    email: 'otro@gmail.com',
  }));
  assert.equal(r.status, 403);
  assert.equal(raw.prepare('SELECT count(*) AS n FROM store_memberships').get().n, 0);
  const own = await start(request);
  r = await request(own.callback, { headers: own.headers }, 1_000_000, async () => ({
    subject: 'demo-sub',
    email: owner,
  }));
  assert.equal(r.status, 303);
  assert.equal(r.headers.get('Location'), '/mis-tiendas');
  assert.match(r.headers.getSetCookie().at(-1), /Secure; HttpOnly; SameSite=Lax$/);
  const signed = { Cookie: cookie(r, '__Host-noctiva-merchant') };
  assert.equal(
    raw.prepare("SELECT google_subject FROM store_memberships WHERE store_slug='noctiva'").get()
      .google_subject,
    'demo-sub',
  );
  assert.equal(
    (
      await request(own.callback, { headers: own.headers }, 1_000_000, async () => ({
        subject: 'demo-sub',
        email: owner,
      }))
    ).status,
    400,
  );
  r = await request('/mis-tiendas', { headers: signed });
  assert.match(
    await r.text(),
    /href="\/tiendas\/noctiva" aria-label="Entrar en NOCTIVA">Entrar\s+<svg/,
  );
  r = await request('/tiendas/noctiva', { headers: signed });
  assert.equal(r.status, 200);
  assert.match(await r.text(), /noche\.webp/);
  r = await request('/tiendas/noctiva/dia.webp', { headers: signed });
  assert.equal(r.headers.get('Content-Type'), 'image/webp');
  assert.ok((await r.arrayBuffer()).byteLength > 1000);
  const other = await start(request);
  r = await request(other.callback, { headers: other.headers }, 1_000_000, async () => ({
    subject: 'otro-sub',
    email: owner,
  }));
  assert.equal(r.status, 403);
  r = await request('/auth/google/salir', {
    method: 'POST',
    headers: { ...signed, Origin: origin },
  });
  assert.equal(r.status, 303);
  assert.match(r.headers.getSetCookie()[0], /Max-Age=0/);
  assert.equal((await request('/tiendas/noctiva/dia.webp', { headers: signed })).status, 401);
});
test('cerrar desde tienda o cliente termina ambos modos en ese navegador', async () => {
  for (const path of ['/auth/google/salir', '/cliente/salir']) {
    const { request, raw } = setup();
    try {
      const merchantFlow = await start(request);
      const merchant = await request(
        merchantFlow.callback,
        { headers: merchantFlow.headers },
        1_000_000,
        async () => ({ subject: 'merchant', email: owner }),
      );
      const clientStart = await request('/auth/google?modo=cliente&recordar=1');
      const clientUrl = new URL(clientStart.headers.get('Location'));
      assert.equal(clientUrl.searchParams.get('prompt'), 'select_account');
      const client = await request(
        '/auth/google/callback?code=example&state=' + clientUrl.searchParams.get('state'),
        { headers: { Cookie: cookie(clientStart, '__Host-noctiva-login-flow') } },
        1_000_000,
        async () => ({ subject: 'client', email: 'client@example.com' }),
      );
      const pending = await start(request);
      const headers = {
        Cookie: [
          cookie(merchant, '__Host-noctiva-merchant'),
          cookie(client, '__Host-pide-paga-customer'),
          pending.headers.Cookie,
        ].join('; '),
      };
      assert.equal((await request('/sesion/estado?modo=tienda', { headers })).status, 204);
      assert.equal((await request('/sesion/estado?modo=cliente', { headers })).status, 204);
      const result = await request(path, {
        method: 'POST',
        headers: { ...headers, Origin: origin },
      });
      assert.equal(result.headers.get('Location'), '/');
      assert.equal(result.headers.getSetCookie().filter((c) => c.includes('Max-Age=0')).length, 3);
      assert.equal((await request('/sesion/estado?modo=tienda', { headers })).status, 401);
      assert.equal((await request('/sesion/estado?modo=cliente', { headers })).status, 401);
      assert.equal(
        (await request('/mis-tiendas', { headers })).headers.get('Location'),
        '/auth/google',
      );
      assert.equal(
        (await request('/comprar', { headers })).headers.get('Location'),
        '/auth/google?modo=cliente',
      );
      assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM store_login_flows').get().n, 0);
    } finally {
      raw.close();
    }
  }
});
test('un state incorrecto o una sesión vencida no dan acceso', async () => {
  const { request } = setup();
  const flow = await start(request);
  assert.equal(
    (
      await request(flow.callback + 'extra', { headers: flow.headers }, 1_000_000, async () => {
        throw new Error('No debería llegar al intercambio');
      })
    ).status,
    400,
  );
  assert.equal((await request('/tiendas/noctiva/noche.webp')).status, 401);
  const res = await request(flow.callback, { headers: flow.headers }, 1_000_000, async () => ({
    subject: 'demo-sub',
    email: owner,
  }));
  const signed = { Cookie: cookie(res, '__Host-noctiva-merchant') };
  assert.equal(
    (await request('/tiendas/noctiva', { headers: signed }, 1_000_000 + 30 * 60_000)).status,
    303,
  );
});
test('retirar la membresía invalida una sesión que aún no ha caducado', async () => {
  const { request, raw } = setup();
  const flow = await start(request);
  const res = await request(flow.callback, { headers: flow.headers }, 1_000_000, async () => ({
    subject: 'demo-sub',
    email: owner,
  }));
  const signed = { Cookie: cookie(res, '__Host-noctiva-merchant') };
  assert.equal((await request('/tiendas/noctiva', { headers: signed })).status, 200);
  raw
    .prepare('DELETE FROM store_memberships WHERE store_slug=? AND google_subject=?')
    .run('noctiva', 'demo-sub');
  assert.equal((await request('/tiendas/noctiva', { headers: signed })).status, 404);
  assert.equal((await request('/tiendas/noctiva/dia.webp', { headers: signed })).status, 404);
  const list = await request('/mis-tiendas', { headers: signed });
  assert.match(await list.text(), /ya no tiene acceso/);
});
test('el listado solo contiene las tiendas autorizadas y no admite abrir otras por URL', async () => {
  const { request, raw } = setup();
  raw.exec(
    "INSERT INTO stores(slug,name) VALUES ('panaderia','Pan & masa'),('cafe','Café de otra persona'); INSERT INTO store_memberships(store_slug,google_subject,access_role) VALUES ('panaderia','demo-sub','staff'),('cafe','otro-sub','staff');",
  );
  const f = await start(request);
  const res = await request(f.callback, { headers: f.headers }, 1_000_000, async () => ({
    subject: 'demo-sub',
    email: owner,
  }));
  const signed = { Cookie: cookie(res, '__Host-noctiva-merchant') };
  const page = await request('/mis-tiendas', { headers: signed });
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /NOCTIVA/);
  assert.match(html, /Pan &amp; masa/);
  assert.doesNotMatch(html, /Café de otra persona/);
  assert.equal((await request('/tiendas/panaderia', { headers: signed })).status, 200);
  assert.equal((await request('/tiendas/cafe', { headers: signed })).status, 404);
});
test('un usuario no invitado a NOCTIVA puede acceder a su propia tienda si ya es miembro', async () => {
  const { request, raw } = setup();
  raw.exec(
    "INSERT INTO stores(slug,name) VALUES ('cafe','Mi Café'); INSERT INTO store_memberships(store_slug,google_subject,access_role) VALUES ('cafe','otro-sub','staff');",
  );
  const f = await start(request);
  const res = await request(f.callback, { headers: f.headers }, 1_000_000, async () => ({
    subject: 'otro-sub',
    email: 'otro@gmail.com',
  }));
  const signed = { Cookie: cookie(res, '__Host-noctiva-merchant') };
  const html = await (await request('/mis-tiendas', { headers: signed })).text();
  assert.match(html, /Mi Café/);
  assert.doesNotMatch(html, /NOCTIVA/);
  assert.equal((await request('/tiendas/noctiva/dia.webp', { headers: signed })).status, 404);
});

async function login(request, subject, email) {
  const flow = await start(request);
  const result = await request(flow.callback, { headers: flow.headers }, 1_000_000, async () => ({
    subject,
    email,
  }));
  assert.equal(result.status, 303);
  return { Cookie: cookie(result, '__Host-noctiva-merchant') };
}
const productUrl = '/tiendas/noctiva/productos/nuevo';

test('el propietario da de alta un producto y recupera su foto privada', async () => {
  const { request, raw } = setup();
  const signed = await login(request, 'test-owner', owner);
  const landing = await request('/tiendas/noctiva', { headers: signed });
  const landingHtml = await landing.text();
  assert.match(
    landingHtml,
    /href="\/tiendas\/noctiva\/productos\/nuevo"[^>]+aria-label="Nuevo producto"/,
  );
  assert.doesNotMatch(landingHtml, /No se admiten encargos ni pagos en esta prueba/);
  const form = await request(productUrl, { headers: signed });
  assert.equal(form.status, 200);
  assert.match(await form.text(), /enctype="multipart\/form-data"/);
  assert.equal(form.headers.get('Referrer-Policy'), 'same-origin');
  const created = await request(productUrl, {
    method: 'POST',
    headers: { ...signed, Origin: origin },
    body: productForm({ name: 'Producto <de prueba>' }),
  });
  assert.equal(created.status, 303);
  const row = raw
    .prepare(
      'SELECT id,store_slug,name,description,ingredients,quantity_milli,unit,price_cents FROM store_products',
    )
    .get();
  assert.equal(row.store_slug, 'noctiva');
  assert.equal(row.name, 'Producto <de prueba>');
  assert.equal(row.description, 'Descripción de prueba');
  assert.equal(row.ingredients, 'Leche');
  assert.equal(row.price_cents, 350);
  assert.equal(row.quantity_milli, 250_000);
  assert.equal(row.unit, 'g');
  assert.equal(new URL(created.headers.get('Location'), origin).pathname, '/tiendas/noctiva');
  const recent = await request(created.headers.get('Location'), { headers: signed });
  assert.match(await recent.text(), /Producto guardado en tu tienda.*Producto &lt;de prueba&gt;/s);
  const detailUrl = '/tiendas/noctiva/productos/' + row.id;
  const details = await request(detailUrl, { headers: signed });
  assert.match(
    await details.text(),
    /Descripción de prueba.*Leche.*name="quantity"[^>]+value="250".*name="price"[^>]+value="3,50"/s,
  );
  assert.equal((await request(detailUrl)).status, 303);
  const photoUrl = detailUrl + '/foto';
  const picture = await request(photoUrl, { headers: signed });
  assert.equal(picture.headers.get('Content-Type'), 'image/png');
  assert.deepEqual(Buffer.from(await picture.arrayBuffer()), photo);
  assert.equal((await request(photoUrl)).status, 401);
});

test('valida el alta y mantiene los productos separados por tienda y permisos', async () => {
  const { request, raw } = setup();
  raw.exec(`INSERT INTO stores(slug,name) VALUES ('otra','Otra tienda');
  INSERT INTO store_memberships VALUES ('otra','other-owner','owner'), ('noctiva','staff','staff');`);
  const signed = await login(request, 'test-owner', owner);
  const staff = await login(request, 'staff', 'staff@gmail.com');
  const other = await login(request, 'other-owner', 'other@gmail.com');
  const post = (auth, body, from = origin) =>
    request(productUrl, { method: 'POST', headers: { ...auth, Origin: from }, body });
  assert.equal((await post({}, productForm())).status, 401);
  assert.equal((await post(staff, productForm())).status, 403);
  assert.equal((await post(other, productForm())).status, 404);
  assert.equal((await post(signed, productForm(), 'https://example.test')).status, 403);
  const opaque = await post(signed, productForm(), 'null');
  assert.equal(opaque.status, 403);
  assert.match(await opaque.text(), /No se pudo verificar el envío/);
  assert.equal(
    (
      await request(productUrl, {
        method: 'POST',
        headers: { ...signed, Origin: origin, 'Sec-Fetch-Site': 'same-site' },
        body: productForm(),
      })
    ).status,
    403,
  );
  const invalid = await post(signed, productForm({ price: '1,001' }));
  assert.equal(invalid.status, 422);
  assert.match(await invalid.text(), /Indica un precio/);
  const badPhoto = await post(
    signed,
    productForm({ photo: new File(['no es una foto'], 'foto.png', { type: 'image/png' }) }),
  );
  assert.equal(badPhoto.status, 422);
  const tooLarge = await post(
    signed,
    productForm({
      photo: new File([new Uint8Array(1_600_000)], 'foto.png', { type: 'image/png' }),
    }),
  );
  assert.equal(tooLarge.status, 413);
  assert.equal(raw.prepare('SELECT count(*) n FROM store_products').get().n, 0);
  assert.doesNotMatch(
    await (await request('/tiendas/noctiva', { headers: staff })).text(),
    /aria-label="Nuevo producto"/,
  );
  assert.equal((await post(signed, productForm())).status, 303);
  const { id } = raw.prepare('SELECT id FROM store_products').get();
  assert.equal(
    (await request('/tiendas/otra/productos/' + id + '/foto', { headers: other })).status,
    404,
  );
  assert.equal((await request('/tiendas/otra/productos/' + id, { headers: other })).status, 404);
  assert.equal((await request('/tiendas/noctiva/productos/' + id, { headers: other })).status, 404);
  assert.equal((await request('/tiendas/noctiva/productos/' + id, { headers: staff })).status, 200);
  assert.equal(
    (await request('/tiendas/noctiva/productos/' + id + '/foto', { headers: staff })).status,
    200,
  );
  raw.exec("DELETE FROM store_memberships WHERE google_subject='test-owner'");
  assert.equal((await post(signed, productForm())).status, 404);
  raw.close();
});

test('guardar con solo los tres campos obligatorios muestra el producto sin foto', async () => {
  const { request, raw } = setup();
  const signed = await login(request, 'test-owner', owner);
  const form = new FormData();
  form.set('name', 'Solo lo esencial');
  form.set('category', 'Fermentos lácticos');
  form.set('description', 'Ejemplo sin ingredientes ni cantidad.');
  form.set('price', '24,95');
  form.set('photo', new File([], ''));
  const r = await request(productUrl, {
    method: 'POST',
    headers: { ...signed, Origin: origin, 'Sec-Fetch-Site': 'same-origin' },
    body: form,
  });
  assert.equal(r.status, 303);
  const saved = raw
    .prepare('SELECT id,ingredients,quantity_milli,unit,photo,photo_type FROM store_products')
    .get();
  for (const key of ['ingredients', 'quantity_milli', 'unit', 'photo', 'photo_type'])
    assert.equal(saved[key], null);
  const catalog = await request(r.headers.get('Location'), { headers: signed });
  assert.match(
    await catalog.text(),
    /Sin foto<\/span><span class="catalog-caption">.*?<strong>Solo lo esencial<\/strong>.*24,95/s,
  );
  const path = '/tiendas/noctiva/productos/' + saved.id;
  const details = await request(path, { headers: signed });
  assert.doesNotMatch(await details.text(), /<dt>Ingredientes|<dt>Cantidad/);
  assert.equal((await request(path + '/foto', { headers: signed })).status, 404);
  raw.close();
});

test('el envío mejorado devuelve errores y destino en JSON sin reflejar el formulario', async () => {
  const { request, raw } = setup();
  const signed = await login(request, 'test-owner', owner);
  const headers = {
    ...signed,
    Origin: origin,
    'Sec-Fetch-Site': 'same-origin',
    Accept: 'application/json',
  };
  const fail = await request(productUrl, {
    method: 'POST',
    headers,
    body: productForm({ price: 'no válido', name: 'No reflejar este nombre' }),
  });
  assert.equal(fail.status, 422);
  assert.match(fail.headers.get('Content-Type'), /^application\/json/);
  const payload = await fail.json();
  assert.match(payload.error, /Indica un precio/);
  assert.doesNotMatch(JSON.stringify(payload), /No reflejar/);
  const tooLarge = await request(productUrl, {
    method: 'POST',
    headers,
    body: productForm({
      photo: new File([new Uint8Array(1_600_000)], 'foto.png', { type: 'image/png' }),
    }),
  });
  assert.equal(tooLarge.status, 413);
  assert.match((await tooLarge.json()).error, /tamaño permitido/);
  const ok = await request(productUrl, { method: 'POST', headers, body: productForm() });
  assert.equal(ok.status, 201);
  assert.equal(new URL((await ok.json()).location, origin).pathname, '/tiendas/noctiva');
  assert.equal(raw.prepare('SELECT count(*) n FROM store_products').get().n, 1);
  raw.close();
});

test('el propietario puede editar, borrar y recuperar sin perder la foto', async () => {
  const { request, raw } = setup();
  const signed = await login(request, 'test-owner', owner);
  const headers = { ...signed, Origin: origin, 'Sec-Fetch-Site': 'same-origin' };
  const create = await request(productUrl, { method: 'POST', headers, body: productForm() });
  assert.equal(create.status, 303);
  const { id } = raw.prepare('SELECT id FROM store_products').get();
  const path = '/tiendas/noctiva/productos/' + id;
  const shop = '/tiendas/noctiva',
    bin = shop + '/productos/papelera';
  const launch = await request(shop, { headers: signed });
  const shopHtml = await launch.text();
  assert.match(shopHtml, /Papelera/);
  assert.doesNotMatch(shopHtml, /VISTA PREVIA · TIENDA/);
  const details = await request(path, { headers: signed });
  assert.equal(details.headers.get('Referrer-Policy'), 'same-origin');
  assert.match(await details.text(), /Modificar producto.*Borrar producto/s);
  const edit = await request(path + '/editar', { headers: signed });
  assert.match(await edit.text(), /value="Fermentado de prueba".*value="3,50"/s);
  const updated = await request(path + '/editar', {
    method: 'POST',
    headers: { ...headers, Accept: 'application/json' },
    body: productForm({ name: 'Producto editado', price: '4,25', photo: '' }),
  });
  assert.equal(updated.status, 200);
  assert.equal((await updated.json()).location, shop + '?actualizado=1#catalog-heading');
  const get = async (p) => await request(p, { headers: signed });
  const post = async (p) => await request(p, { method: 'POST', headers });
  const updatedCatalog = await get(shop);
  assert.match(
    await updatedCatalog.text(),
    /<strong>Producto editado<\/strong>[\s\S]*name="price"[^>]+value="4,25"/,
  );
  assert.deepEqual(Buffer.from(await (await get(path + '/foto')).arrayBuffer()), photo);
  assert.equal((await get(path + '/borrar')).status, 405);
  assert.equal((await post(path + '/borrar')).status, 303);
  assert.equal((await get(path)).status, 404);
  assert.equal((await get(path + '/foto')).status, 404);
  assert.doesNotMatch(await (await get(shop)).text(), /Producto editado/);
  const trash = await get(bin);
  assert.equal(trash.headers.get('Referrer-Policy'), 'same-origin');
  const trashMarkup = await trash.text();
  assert.match(trashMarkup, /Producto editado.*4,25.*Recuperar/s);
  assert.doesNotMatch(trashMarkup, /Volver a productos/);
  assert.match(await (await get(bin + '?pagina=2')).text(), /<nav[^>]*>.*Anterior.*<\/nav>/s);
  assert.equal(raw.prepare('SELECT count(*) n FROM store_products').get().n, 1);
  assert.equal((await post(path + '/recuperar')).status, 303);
  assert.equal((await post(path + '/recuperar')).status, 404);
  assert.match(await (await get(shop)).text(), /Producto editado/);
  assert.match(await (await get(bin)).text(), /No hay productos borrados\./);
  assert.deepEqual(Buffer.from(await (await get(path + '/foto')).arrayBuffer()), photo);
  const replacement = await readFile(new URL('../assets/noctiva-day.webp', import.meta.url));
  const editedWithPhoto = productForm({
    name: 'Producto editado',
    photo: new File([replacement], 'foto.webp', { type: 'image/webp' }),
  });
  assert.equal(
    (await request(path + '/editar', { method: 'POST', headers, body: editedWithPhoto })).status,
    303,
  );
  const newPhoto = await get(path + '/foto');
  assert.equal(newPhoto.headers.get('Content-Type'), 'image/webp');
  assert.deepEqual(Buffer.from(await newPhoto.arrayBuffer()), replacement);
  raw.close();
});

test('el detalle modifica ficha y existencias en una sola operación, sin reponer unidades de un pedido concurrente', async () => {
  const { request, raw } = setup();
  try {
    const signed = await login(request, 'test-owner', owner);
    const headers = { ...signed, Origin: origin, Accept: 'application/json' };
    const post = (path, fields) =>
      request(path, { method: 'POST', headers, body: productForm(fields) });
    assert.equal((await post(productUrl, { stockUnits: '4', saleUnits: '3' })).status, 201);
    const { id } = raw.prepare('SELECT id FROM store_products').get();
    const path = '/tiendas/noctiva/productos/' + id;
    const markup = await (await request(path, { headers: signed })).text();
    assert.match(markup, /name="previousStock" value="4".*name="previousSale" value="3"/s);
    assert.match(
      markup,
      /form="product-form"[^>]*>Modificar producto.*Cancelar.*aria-label="Borrar producto"/s,
    );
    const fields = {
      name: 'Ficha actualizada',
      ingredients: 'Leche y cultivos',
      quantity: '400',
      price: '4,25',
      photo: '',
      stockUnits: '6',
      saleUnits: '4',
      previousStock: '4',
      previousSale: '3',
    };
    const product = () => ({
      ...raw
        .prepare(
          'SELECT name,ingredients,quantity_milli,price_cents,stock_units,sale_units FROM store_products',
        )
        .get(),
    });
    const before = product();
    assert.equal((await post(path + '/editar', { ...fields, saleUnits: '7' })).status, 422);
    assert.deepEqual(product(), before);
    raw.prepare('UPDATE store_products SET sale_units = sale_units-1 WHERE id=?').run(id);
    const stale = await post(path + '/editar', fields);
    assert.equal(stale.status, 409);
    assert.match((await stale.json()).error, /han cambiado/);
    assert.deepEqual(product(), { ...before, sale_units: 2 });
    const updated = await post(path + '/editar', { ...fields, previousSale: '2' });
    assert.equal(updated.status, 200);
    assert.deepEqual(product(), {
      name: 'Ficha actualizada',
      ingredients: 'Leche y cultivos',
      quantity_milli: 400000,
      price_cents: 425,
      stock_units: 6,
      sale_units: 4,
    });
    assert.deepEqual(
      Buffer.from(await (await request(path + '/foto', { headers: signed })).arrayBuffer()),
      photo,
    );
  } finally {
    raw.close();
  }
});

test('la papelera y las operaciones de gestión requieren permiso de propietario y mismo origen', async () => {
  const { request, raw } = setup();
  raw.exec(`INSERT INTO stores(slug,name) VALUES ('otra','Otra tienda');
  INSERT INTO store_memberships VALUES ('otra','other-owner','owner'), ('noctiva','staff','staff');`);
  const signed = await login(request, 'test-owner', owner);
  const staff = await login(request, 'staff', 'staff@gmail.com');
  const other = await login(request, 'other-owner', 'other@gmail.com');
  const created = await request(productUrl, {
    method: 'POST',
    headers: { ...signed, Origin: origin },
    body: productForm(),
  });
  assert.equal(created.status, 303);
  const { id } = raw.prepare('SELECT id FROM store_products').get();
  const path = '/tiendas/noctiva/productos/' + id;
  const pathOther = '/tiendas/otra/productos/' + id;
  const staffDetail = await request(path, { headers: staff });
  assert.equal(staffDetail.status, 200);
  assert.doesNotMatch(await staffDetail.text(), /Modificar producto|Borrar producto/);
  assert.equal(
    (await request('/tiendas/noctiva/productos/papelera', { headers: staff })).status,
    403,
  );
  const post = (auth, where, from = origin) =>
    request(where, { method: 'POST', headers: { ...auth, Origin: from } });
  assert.equal((await post(staff, path + '/borrar')).status, 403);
  assert.equal((await post(other, pathOther + '/borrar')).status, 404);
  assert.equal((await post(signed, path + '/borrar', 'https://example.test')).status, 403);
  assert.equal((await post(signed, path + '/borrar')).status, 303);
  assert.equal((await post(other, pathOther + '/recuperar')).status, 404);
  assert.equal((await post(signed, path + '/recuperar', 'null')).status, 403);
  assert.equal((await request(path + '/editar', { headers: signed })).status, 404);
  assert.equal((await request(path, { headers: staff })).status, 404);
  assert.equal(
    raw.prepare('SELECT count(*) n FROM store_products WHERE deleted_at IS NOT NULL').get().n,
    1,
  );
  const purge = (auth, where, fields = { confirmar: '1' }, from = origin) =>
    request(where + '/eliminar', {
      method: 'POST',
      headers: { ...auth, Origin: from },
      body: new URLSearchParams(fields),
    });
  assert.equal((await purge(staff, path)).status, 403);
  assert.equal((await purge(other, pathOther)).status, 404);
  assert.equal((await purge(signed, path, {}, 'https://example.test')).status, 403);
  assert.equal((await purge(signed, path, {})).status, 400);
  const fallback = await request(path + '/eliminar', { headers: signed });
  assert.equal(fallback.status, 200);
  assert.match(await fallback.text(), /¿Eliminar el producto definitivamente\?/);
  const purged = await purge(signed, path);
  assert.equal(purged.status, 303);
  assert.equal(purged.headers.get('Location'), '/tiendas/noctiva/productos/papelera');
  assert.equal((await post(signed, path + '/recuperar')).status, 404);
  assert.equal(raw.prepare('SELECT count(*) n FROM store_products').get().n, 0);
  raw.close();
});

test('el stock suma y resta unidades, no baja de cero y se conserva al restaurar', async () => {
  const { request, raw } = setup();
  raw.exec(`INSERT INTO stores(slug,name) VALUES ('otra','Otra tienda');
  INSERT INTO store_memberships VALUES ('otra','other-owner','owner'), ('noctiva','staff','staff');`);
  const signed = await login(request, 'test-owner', owner);
  const staff = await login(request, 'staff', 'staff@gmail.com');
  const other = await login(request, 'other-owner', 'other@gmail.com');
  const headers = { ...signed, Origin: origin, 'Sec-Fetch-Site': 'same-origin' };
  const created = await request(productUrl, { method: 'POST', headers, body: productForm() });
  assert.equal(created.status, 303);
  const { id } = raw.prepare('SELECT id FROM store_products').get();
  const base = '/tiendas/noctiva',
    item = base + '/productos/' + id,
    action = item + '/stock';
  const post = (body, identity = signed, at = action, from = origin) =>
    request(at, { method: 'POST', headers: { ...identity, Origin: from }, body });
  const inventory = async () => await (await request(base, { headers: signed })).text();
  const count = () => raw.prepare('SELECT stock_units FROM store_products').get().stock_units;
  const stock = (n) => new URLSearchParams({ quantity: String(n) });
  assert.match(await inventory(), /name="stockUnits"[^>]+value="0"/);
  assert.match(
    await (await request(item, { headers: signed })).text(),
    /name="stockUnits"[^>]+required[^>]+value="0"/,
  );
  const removing = item + '/quitar-stock';
  const memberDetails = await request(item, { headers: staff });
  assert.doesNotMatch(await memberDetails.text(), /(Añadir|Quitar) stock/);
  assert.equal((await post(stock(1), staff, removing)).status, 403);
  assert.equal(
    (await post(stock(1), other, '/tiendas/otra/productos/' + id + '/quitar-stock')).status,
    404,
  );
  assert.equal((await post(stock(-1), signed, removing)).status, 422);
  assert.equal((await post(stock(2), staff)).status, 403);
  assert.equal(
    (await post(stock(2), other, '/tiendas/otra/productos/' + id + '/stock')).status,
    404,
  );
  assert.equal((await post(stock(2), signed, action, 'https://example.test')).status, 403);
  assert.equal((await request(action, { headers: signed })).status, 405);
  const blank = await post(stock(''));
  assert.equal(blank.status, 422);
  assert.match(await blank.text(), /Introduce una cantidad entera/);
  assert.equal(count(), 0);
  const sums = await Promise.all([post(stock(2)), post(stock(5))]);
  assert.ok(
    sums.every(
      (r) => r.status === 303 && r.headers.get('Location') === base + '?stock=1#catalog-heading',
    ),
  );
  assert.equal(count(), 7);
  assert.match(await inventory(), /name="stockUnits"[^>]+value="7"/);
  assert.equal((await post(stock(999999))).status, 409);
  assert.equal(count(), 7);
  assert.equal(
    (
      await request(item + '/editar', {
        method: 'POST',
        headers,
        body: productForm({ price: '4,25', photo: '' }),
      })
    ).status,
    303,
  );
  assert.equal(count(), 7);
  assert.equal((await post(undefined, signed, item + '/borrar')).status, 303);
  assert.equal((await post(stock(2))).status, 404);
  assert.doesNotMatch(await inventory(), /Fermentado de prueba/);
  assert.equal((await post(undefined, signed, item + '/recuperar')).status, 303);
  assert.match(await inventory(), /name="stockUnits"[^>]+value="7"/);
  const withdrawals = await Promise.all([
    post(stock(4), signed, removing),
    post(stock(4), signed, removing),
  ]);
  const applied = withdrawals.find((r) => r.status === 303),
    rejected = withdrawals.find((r) => r.status === 409);
  assert.equal(applied?.headers.get('Location'), base + '?stock=quitado#catalog-heading');
  const rejectedHtml = await rejected?.text();
  assert.match(
    rejectedHtml,
    /id="stock-quantity"[^>]*autofocus[^>]*aria-invalid="true"[^>]*value="4".*id="stock-error"[^>]*>No puedes quitar más unidades/s,
  );
  assert.equal(count(), 3);
  assert.match(
    await (await request(base + '?stock=quitado', { headers: signed })).text(),
    /Stock retirado del inventario.*name="stockUnits"[^>]+value="3"/s,
  );
  assert.equal((await post(stock(3), signed, removing)).status, 303);
  assert.equal(count(), 0);
  raw.close();
});

test('las unidades a la venta se ajustan sin alterar el stock y no pueden superar las existencias', async () => {
  const { request, raw } = setup();
  raw.exec(`INSERT INTO store_memberships VALUES ('noctiva','staff','staff');`);
  try {
    const signed = await login(request, 'test-owner', owner);
    const staff = await login(request, 'staff', 'staff@gmail.com');
    const headers = { ...signed, Origin: origin };
    assert.equal(
      (await request(productUrl, { method: 'POST', headers, body: productForm() })).status,
      303,
    );
    const { id } = raw.prepare('SELECT id FROM store_products').get();
    const item = '/tiendas/noctiva/productos/' + id;
    const counts = () => ({
      ...raw.prepare('SELECT stock_units,sale_units FROM store_products').get(),
    });
    const post = (path, n, identity = headers) =>
      request(item + '/' + path, {
        method: 'POST',
        headers: identity,
        body: new URLSearchParams({ quantity: String(n) }),
      });
    assert.deepEqual(counts(), { stock_units: 0, sale_units: 0 });
    assert.equal((await post('stock', 8)).status, 303);
    assert.equal((await post('poner-a-la-venta', 1, { ...staff, Origin: origin })).status, 403);
    assert.equal(
      (await post('retirar-de-la-venta', 1, { ...headers, Origin: 'https://example.test' })).status,
      403,
    );
    assert.equal((await post('poner-a-la-venta', 0)).status, 422);
    const adds = await Promise.all([post('poner-a-la-venta', 5), post('poner-a-la-venta', 5)]);
    assert.deepEqual(adds.map((r) => r.status).sort(), [303, 409]);
    assert.match(
      await adds.find((r) => r.status === 409).text(),
      /id="sale-quantity"[^>]+autofocus[^>]+value="5".*id="sale-error"[^>]+>No puedes poner a la venta/s,
    );
    assert.deepEqual(counts(), { stock_units: 8, sale_units: 5 });
    assert.match(await (await post('quitar-stock', 4)).text(), /Retira primero de la venta/);
    const removes = await Promise.all([
      post('retirar-de-la-venta', 3),
      post('retirar-de-la-venta', 3),
    ]);
    assert.deepEqual(removes.map((r) => r.status).sort(), [303, 409]);
    assert.match(
      await removes.find((r) => r.status === 409).text(),
      /No puedes quitar más unidades de las que ya están a la venta/,
    );
    assert.equal((await post('quitar-stock', 6)).status, 303);
    assert.deepEqual(counts(), { stock_units: 2, sale_units: 2 });
    assert.throws(
      () => raw.exec('UPDATE store_products SET sale_units = 3'),
      /CHECK constraint failed/,
    );
    assert.throws(
      () => raw.exec('UPDATE store_products SET stock_units = 1'),
      /CHECK constraint failed/,
    );
  } finally {
    raw.close();
  }
});

test('OAuth solo arranca en el origen HTTPS configurado', async () => {
  const { env } = setup();
  const req = new Request(origin + '/auth/google');
  for (const candidate of [undefined, 'http://pide-paga.example', origin + '/otra-ruta']) {
    assert.equal((await merchantRoute(req, { ...env, APP_ORIGIN: candidate })).status, 503);
  }
  assert.equal(
    (await merchantRoute(new Request('https://otro.example/auth/google'), env)).status,
    421,
  );
});

test('solo el administrador crea una tienda y aterriza en su portada sin productos', async () => {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = owner;
  async function login(subject, email) {
    const { headers, callback } = await start(request);
    const res = await request(callback, { headers }, 1_000_000, async () => ({ subject, email }));
    assert.equal(res.status, 303);
    return { Cookie: cookie(res, '__Host-noctiva-merchant') };
  }
  const admin = await login('platform-admin', owner);
  const post = (path, headers, body, from = origin) =>
    request(path, {
      method: 'POST',
      headers: { ...headers, Origin: from, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(body),
    });
  const list = await (await request('/mis-tiendas', { headers: admin })).text();
  assert.match(
    list,
    /<a class="ml-create create-store-link" href="\/mis-tiendas\/nueva\/importar" data-full-navigation>[\s\S]*?<span>Crear tienda<\/span>/,
  );
  assert.doesNotMatch(list, /class="ml-admin"|Pide-Paga · Administración/);
  assert.match(
    list,
    /<details class="ml-account">[\s\S]*?<div class="ml-popover"><a href="\/mis-tiendas\/pide-paga">Panel Admin<\/a>[\s\S]*?<\/details>\s*<button[^>]+data-platform-theme-toggle/,
  );
  const form = await request('/mis-tiendas/nueva', { headers: admin });
  assert.equal(form.status, 303);
  assert.equal(form.headers.get('Location'), '/mis-tiendas/nueva/importar');
  assert.equal(
    (await post('/mis-tiendas/nueva', admin, { name: 'Café del Sol' }, 'https://otro.example'))
      .status,
    403,
  );
  const created = await post('/mis-tiendas/nueva', admin, { name: 'Café del Sol' });
  assert.equal(created.status, 303);
  assert.equal(created.headers.get('Location'), '/tiendas/cafe-del-sol');
  assert.match(
    await (await request(created.headers.get('Location'), { headers: admin })).text(),
    /<h1>Café del Sol<\/h1>/,
  );
  assert.equal(
    raw.prepare("SELECT count(*) n FROM store_products WHERE store_slug='cafe-del-sol'").get().n,
    0,
  );
  assert.equal((await post('/mis-tiendas/nueva', admin, { name: 'Cafe del Sol' })).status, 409);
  assert.equal((await post('/mis-tiendas/nueva', admin, { name: 'Pide-Paga' })).status, 422);
  assert.equal(raw.prepare("SELECT count(*) n FROM stores WHERE slug='pide-paga'").get().n, 0);
  const dash = await (await request('/mis-tiendas/pide-paga', { headers: admin })).text();
  assert.match(dash, /Administración privada/);
  assert.match(dash, /0 productos · 0 pedidos/);
  assert.equal(
    (
      await post('/mis-tiendas/pide-paga', admin, {
        action: 'grant',
        store: 'cafe-del-sol',
        email: 'staff@example.test',
      })
    ).status,
    303,
  );
  const staff = await login('member', 'staff@example.test');
  const staffList = await (await request('/mis-tiendas', { headers: staff })).text();
  assert.match(staffList, /Café del Sol/);
  assert.doesNotMatch(staffList, /Crear tienda|Administración|Panel Admin|NOCTIVA/);
  assert.equal(
    (await request('/tiendas/cafe-del-sol?vista=ajustes', { headers: staff })).status,
    403,
  );
  assert.equal((await request('/mis-tiendas/pide-paga', { headers: staff })).status, 403);
  assert.equal((await post('/mis-tiendas/nueva', staff, { name: 'Sin permiso' })).status, 403);
  assert.equal(
    (
      await post('/mis-tiendas/pide-paga', admin, {
        action: 'revoke',
        store: 'cafe-del-sol',
        email: 'staff@example.test',
      })
    ).status,
    303,
  );
  assert.equal((await request('/tiendas/cafe-del-sol', { headers: staff })).status, 404);
  raw.exec("UPDATE store_creators SET enabled=0 WHERE google_subject='platform-admin'");
  assert.equal((await request('/mis-tiendas/pide-paga', { headers: admin })).status, 403);
  assert.equal((await post('/mis-tiendas/nueva', admin, { name: 'Tras revocar' })).status, 403);
});

test('alta e inventario en la tarjeta de NOCTIVA: enteros, publicación y protección frente a cambios simultáneos', async () => {
  const { request, raw } = setup();
  try {
    const flow = await start(request);
    const auth = await request(flow.callback, { headers: flow.headers }, 1_000_000, async () => ({
      subject: 'stock-owner',
      email: owner,
    }));
    const signed = { Cookie: cookie(auth, '__Host-noctiva-merchant') };
    const headers = { ...signed, Origin: origin };
    const base = '/tiendas/noctiva';
    const newProduct = (stockUnits, saleUnits) =>
      request(base + '/productos/nuevo', {
        method: 'POST',
        headers,
        body: productForm({ stockUnits, saleUnits }),
      });
    assert.match(
      await (await request(base + '/productos/nuevo', { headers: signed })).text(),
      /Existencias iniciales.*En inventario.*A la venta/s,
    );
    for (const [total, forSale] of [
      ['1', '2'],
      ['-1', '0'],
      ['3.5', '1'],
    ]) {
      assert.equal((await newProduct(total, forSale)).status, 422);
    }
    assert.equal(raw.prepare('SELECT count(*) n FROM store_products').get().n, 0);
    assert.equal((await newProduct('6', '3')).status, 303);
    const { id } = raw.prepare('SELECT id FROM store_products').get();
    const counts = () => ({
      ...raw
        .prepare('SELECT stock_units,sale_units,catalog_visible FROM store_products WHERE id=?')
        .get(id),
    });
    assert.deepEqual(counts(), { stock_units: 6, sale_units: 3, catalog_visible: 1 });
    const path = base + '/productos/' + id + '/ajustar-existencias?pagina=1';
    const price = () =>
      raw.prepare('SELECT price_cents FROM store_products WHERE id=?').get(id).price_cents;
    const original = (price() / 100).toFixed(2);
    const form = (
      stockUnits,
      saleUnits,
      previousStock,
      previousSale,
      price = original,
      previousPrice = original,
    ) =>
      new URLSearchParams({
        stockUnits,
        saleUnits,
        previousStock,
        previousSale,
        price,
        previousPrice,
      });
    const change = (body, h = headers) => request(path, { method: 'POST', headers: h, body });
    const list = async (location = base) => (await request(location, { headers: signed })).text();
    const initial = await list();
    assert.doesNotMatch(initial, /id="inventory-heading"/);
    assert.match(initial, /name="stockUnits"[^>]+value="6".*name="saleUnits"[^>]+value="3"/s);
    assert.equal(
      (await change(form(7, 4, 6, 3), { ...headers, Origin: 'https://otro.example' })).status,
      403,
    );
    const invalid = await change(form(3, 4, 6, 3));
    assert.match(invalid.headers.get('Location'), /existencias=invalidas/);
    assert.match(await list(invalid.headers.get('Location')), /no pueden superar el inventario/);
    const badPrice = await change(form(7, 4, 6, 3, '4,567'));
    assert.match(badPrice.headers.get('Location'), /existencias=precio/);
    assert.equal(price(), Number(original) * 100);
    assert.equal(counts().stock_units, 6);
    const good = await change(form(7, 4, 6, 3, '4,25'));
    assert.match(good.headers.get('Location'), /existencias=guardadas/);
    const stale = await change(form(8, 5, 6, 3));
    assert.match(stale.headers.get('Location'), /existencias=conflicto/);
    assert.match(
      await list(stale.headers.get('Location')),
      /El inventario o el precio han cambiado/,
    );
    const stalePrice = await change(form(8, 5, 7, 4, '5,00'));
    assert.match(stalePrice.headers.get('Location'), /existencias=conflicto/);
    assert.equal(price(), 425);
    assert.deepEqual(counts(), { stock_units: 7, sale_units: 4, catalog_visible: 1 });
  } finally {
    raw.close();
  }
});

test('la barra común abre una vista por opción y reserva ajustes al propietario', async () => {
  const { request, raw } = setup();
  try {
    const headers = await login(request, 'toolbar-owner', owner);
    const base = '/tiendas/noctiva';
    const cases = [
      ['', 'Productos', /id="catalog-heading"/],
      ['/productos/nuevo', 'Nuevo producto', /id="product-form"/],
      ['/pedidos', 'Pedidos', /class="inventory noctiva-order-list" aria-label="Lista de pedidos"/],
      ['/puntos', 'Puntos de entrega', /Todavía no hay puntos registrados/],
      ['/puntos?vista=nuevo', 'Nuevo punto', /class="point-fields(?: [^"]*)?"/],
      ['/productos/papelera', 'Papelera', /<h2 class="merchant-title sr-only">Papelera<\/h2>/],
      ['?vista=ajustes', 'Ajustes', /data-order-volume/],
    ];
    for (const [suffix, active, content] of cases) {
      const response = await request(base + suffix, { headers });
      assert.equal(response.status, 200);
      const html = await response.text();
      const nav = html.match(/<nav class="merchant-nav"[^>]*>.*?<\/nav>/s)?.[0];
      assert.ok(nav, suffix);
      assert.deepEqual(
        [...nav.matchAll(/aria-label="([^"]+)" aria-current="page"/g)].map((m) => m[1]),
        [active],
      );
      assert.match(html, content);
      assert.match(nav, /aria-label="Papelera"/);
      assert.doesNotMatch(html.match(/<footer[^>]*>.*?<\/footer>/s)?.[0] ?? '', /Papelera/);
      if (active === 'Papelera') {
        assert.doesNotMatch(html, /Al recuperar un producto/);
        assert.match(
          html,
          /<h2 id="product-trash-title">Productos borrados<\/h2><\/div>\s*<p>No hay productos borrados\.<\/p>/,
        );
        assert.match(html, /<p>No hay puntos de entrega borrados\.<\/p>/);
        assert.match(html, /<p>No hay pedidos borrados\.<\/p>/);
      }
      if (active !== 'Ajustes') assert.doesNotMatch(html, /data-order-volume/);
      if (active !== 'Productos') assert.doesNotMatch(html, /id="catalog-heading"/);
    }
    const client = await request('/comprar/noctiva');
    assert.doesNotMatch(await client.text(), /Opciones de tienda/);
  } finally {
    raw.close();
  }
});

test('guarda y edita el nombre corto y color; el cliente recibe la etiqueta persistida', async () => {
  const { request, raw } = setup();
  try {
    const auth = await start(request);
    let response = await request(auth.callback, { headers: auth.headers }, 1_000_000, async () => ({
      subject: 'fixture-label-owner',
      email: owner,
    }));
    const headers = { Cookie: cookie(response, '__Host-noctiva-merchant'), Origin: origin };
    const base = '/tiendas/noctiva';
    const item = {
      name: 'Producto de prueba',
      shortName: 'Etiqueta & prueba',
      badgeColor: '#ABCDEF',
      stockUnits: '2',
      saleUnits: '2',
    };
    response = await request(base + '/productos/nuevo', {
      method: 'POST',
      headers,
      body: productForm(item),
    });
    assert.equal(response.status, 303);
    const id = new URL(response.headers.get('Location'), origin).searchParams.get('guardado');
    const stored = () =>
      raw
        .prepare(
          'SELECT short_name,badge_color,stock_units,sale_units FROM store_products WHERE id=?',
        )
        .get(id);
    assert.deepEqual(
      { ...stored() },
      { short_name: 'Etiqueta & prueba', badge_color: '#ABCDEF', stock_units: 2, sale_units: 2 },
    );
    const editor = await request(base + '/productos/' + id, { headers });
    assert.match(await editor.text(), /id="short-name"[^>]+value="Etiqueta &amp; prueba"/);
    const startClient = await request('/auth/google?modo=cliente');
    const callback =
      '/auth/google/callback?code=fixture&state=' +
      new URL(startClient.headers.get('Location')).searchParams.get('state');
    response = await request(
      callback,
      { headers: { Cookie: startClient.headers.getSetCookie()[0].split(';')[0] } },
      1_000_000,
      async () => ({ subject: 'fixture-label-client', email: 'cliente@example.com' }),
    );
    const customer = { Cookie: response.headers.getSetCookie().at(-1).split(';')[0] };
    for (const suffix of ['', '/productos/' + id]) {
      const html = await (await request('/comprar/noctiva' + suffix, { headers: customer })).text();
      assert.match(html, /data-product-badge-color="#ABCDEF">Etiqueta &amp; prueba</);
    }
    const edit = base + '/productos/' + id + '/editar',
      edits = { ...item, previousStock: '2', previousSale: '2' };
    response = await request(edit, {
      method: 'POST',
      headers,
      body: productForm({ ...edits, badgeColor: 'no es un color' }),
    });
    assert.equal(response.status, 422);
    assert.equal(stored().badge_color, '#ABCDEF');
    response = await request(edit, {
      method: 'POST',
      headers,
      body: productForm({ ...edits, shortName: '', badgeColor: '#123456' }),
    });
    assert.equal(response.status, 303);
    assert.deepEqual(
      { ...stored() },
      { short_name: '', badge_color: '#123456', stock_units: 2, sale_units: 2 },
    );
    const detail = await request('/comprar/noctiva/productos/' + id, { headers: customer });
    assert.doesNotMatch(await detail.text(), /data-product-badge-color=/);
  } finally {
    raw.close();
  }
});

test('customer login retains a specific catalogue target without accepting arbitrary destinations', async () => {
  const { request, raw } = setup();
  try {
    const entry = await request('/comprar/noctiva');
    assert.equal(entry.status, 303);
    assert.equal(entry.headers.get('location'), '/auth/google?modo=cliente&tienda=noctiva');
    const begin = await request(entry.headers.get('location'));
    const flowCookie = cookie(begin, '__Host-noctiva-login-flow');
    const state = new URL(begin.headers.get('location')).searchParams.get('state');
    assert.match(state, /^[A-Za-z0-9_-]{43}\.noctiva$/);
    const claims = async () => ({
      subject: 'return-test-client',
      email: 'return-client@example.org',
    });
    const tampered = await request(
      '/auth/google/callback?code=example&state=' + state.replace('noctiva', 'other'),
      { headers: { Cookie: flowCookie } },
      1_000_000,
      claims,
    );
    assert.equal(tampered.status, 400);
    const end = await request(
      '/auth/google/callback?code=example&state=' + state,
      { headers: { Cookie: flowCookie } },
      1_000_000,
      claims,
    );
    assert.equal(end.status, 303);
    assert.equal(end.headers.get('location'), '/comprar/noctiva');
    const client = cookie(end, '__Host-pide-paga-customer');
    assert.equal((await request('/comprar/noctiva', { headers: { Cookie: client } })).status, 200);
    for (const bad of [
      'https://outside.example',
      '//outside.example',
      '../admin',
      'noctiva\n',
      'noctiva&tienda=other',
    ]) {
      const q = bad.includes('&') ? bad : encodeURIComponent(bad);
      const start = await request('/auth/google?modo=cliente&tienda=' + q, {}, 2_000_000);
      const safe = new URL(start.headers.get('location')).searchParams.get('state');
      assert.match(safe, /^[A-Za-z0-9_-]{43}$/);
    }
  } finally {
    raw.close();
  }
});
