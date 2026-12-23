import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setup, owner, origin } from './shop-fixture.mjs';

const noctiva = '/tiendas/noctiva/puntos',
  brasa = '/tiendas/brasa-y-barrio/puntos';
const burg = 'e93b1166-40e0-5308-a256-549081511899';
const natural = '64feea24-ad0d-58a0-b266-f9fa4c669c4d';
const pointMatch = /\/puntos\?vista=nuevo&creado=([0-9a-f-]+)/;
async function login(request, entry, subject, email) {
  const first = await request(entry);
  assert.equal(first.status, 303);
  const state = new URL(first.headers.get('Location')).searchParams.get('state');
  const end = await request(
    '/auth/google/callback?code=fixture&state=' + state,
    { headers: { Cookie: first.headers.getSetCookie()[0].split(';')[0] } },
    1_000_000,
    async () => ({ subject, email }),
  );
  assert.equal(end.status, 303);
  return {
    headers: { Cookie: end.headers.getSetCookie().at(-1).split(';')[0] },
    location: end.headers.get('Location'),
  };
}
const post = (request, headers, path, fields, overrides = {}) =>
  request(path, {
    method: 'POST',
    headers: { ...headers, Origin: origin, ...overrides },
    body: new URLSearchParams(fields),
  });
function seed(raw) {
  for (const name of [
    '0012_noctiva_demo_products',
    '0014_brasa_barrio_demo',
    '0015_brasa_barrio_owner',
  ])
    raw.exec(readFileSync(new URL('../drizzle/' + name + '.sql', import.meta.url), 'utf8'));
}
test('el QR lleva a la mesa tras Google y los pedidos guardan un punto válido de la propia tienda', async () => {
  const { request, raw } = setup();
  try {
    const merchant = (await login(request, '/auth/google', 'owner-demo', owner)).headers;
    seed(raw);
    const created = await post(request, merchant, brasa, { kind: 'table', code: 'a-07' });
    assert.equal(created.status, 303);
    const id = pointMatch.exec(created.headers.get('Location'))[1];
    const landing = '/comprar/brasa-y-barrio?punto=' + id;
    const createdPick = await post(request, merchant, noctiva, {
      kind: 'pickup',
      code: 'Centro',
      name: 'Comercio colaborador (prueba)',
      address: 'Calle de prueba, 1',
    });
    assert.equal(createdPick.status, 303);
    const pickupId = pointMatch.exec(createdPick.headers.get('Location'))[1];
    const poster = await (
      await request(brasa + '/' + id + '/cartel', { headers: merchant })
    ).text();
    assert.match(poster, /Mesa A-07/);
    assert.match(poster, /Imprimir cartel/);
    assert.ok(poster.includes(origin + landing));
    const posterNoctiva = await (
      await request(noctiva + '/' + pickupId + '/cartel', { headers: merchant })
    ).text();
    for (const printable of [poster, posterNoctiva]) {
      assert.match(printable, /<html lang="es" class="point-poster">/);
      assert.match(printable, /<meta name="color-scheme" content="only light">/);
    }
    for (const [printable, pointUrl, filename] of [
      [poster, brasa + '/' + id, 'pide-paga-a-07.png'],
      [posterNoctiva, noctiva + '/' + pickupId, 'pide-paga-centro.png'],
    ]) {
      const path = pointUrl + '/qr-png';
      assert.ok(printable.includes('<img src="' + path + '"'));
      assert.equal((await request(path)).status, 401);
      const png = await request(path, { headers: merchant });
      assert.equal(png.status, 200);
      assert.equal(png.headers.get('Content-Type'), 'image/png');
      const thumbnail = Buffer.from(await png.arrayBuffer());
      assert.deepEqual([...thumbnail.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
      assert.equal(png.headers.get('Content-Disposition'), null);
      const downloaded = await request(path + '?descargar=1', { headers: merchant });
      assert.equal(downloaded.status, 200);
      assert.equal(downloaded.headers.get('Content-Type'), 'image/png');
      assert.equal(
        downloaded.headers.get('Content-Disposition'),
        'attachment; filename="' + filename + '"',
      );
      assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()), thumbnail);
      assert.ok(printable.includes('href="' + path + '?descargar=1" download="' + filename + '"'));
      assert.equal((await request(path + '?descargar=1')).status, 401);
    }
    const styles = await (await request('/puntos-entrega.css')).text();
    assert.match(styles, /html\.point-poster\{color-scheme:only light\}/);
    assert.match(
      styles,
      /\.point-paper img\{[^}]*background:#fff;color-scheme:only light;forced-color-adjust:none/,
    );
    assert.equal((await request(brasa + '/' + id + '/qr')).status, 401);
    const qr = await request(brasa + '/' + id + '/qr', { headers: merchant });
    assert.match(qr.headers.get('Content-Type'), /^image\/svg\+xml/);
    assert.match(await qr.text(), /<svg .*viewBox=/);
    const entry = await request(landing);
    assert.equal(entry.headers.get('Location'), '/auth/google?modo=cliente&punto=' + id);
    const customer = await login(
      request,
      entry.headers.get('Location'),
      'buyer-demo',
      'buyer@gmail.com',
    );
    assert.equal(customer.location, landing);
    const menu = await (await request(landing, { headers: customer.headers })).text();
    assert.match(menu, /Mesa A-07/);
    assert.match(menu, new RegExp('/productos/' + burg + '\\?punto=' + id));
    const add = await post(
      request,
      customer.headers,
      '/comprar/brasa-y-barrio/productos/' + burg + '/anadir?punto=' + id,
      { quantity: '1' },
    );
    assert.equal(add.status, 303);
    assert.match(add.headers.get('Location'), new RegExp(id));
    const invalid = await post(
      request,
      customer.headers,
      '/comprar/brasa-y-barrio/realizar-pedido?punto=' + id,
      { pedido: crypto.randomUUID(), total: '890', punto: pickupId },
    );
    assert.equal(invalid.status, 409);
    assert.equal(raw.prepare('SELECT count(*) n FROM customer_orders').get().n, 0);
    const tableOrder = crypto.randomUUID();
    assert.equal(
      (
        await post(
          request,
          customer.headers,
          '/comprar/brasa-y-barrio/realizar-pedido?punto=' + id,
          { pedido: tableOrder, total: '890' },
        )
      ).status,
      303,
    );
    assert.match(
      await (
        await request('/tiendas/brasa-y-barrio/pedidos/' + tableOrder, { headers: merchant })
      ).text(),
      /Mesa A-07/,
    );
    assert.equal(
      (
        await post(request, customer.headers, '/comprar/noctiva/productos/' + natural + '/anadir', {
          quantity: '1',
        })
      ).status,
      303,
    );
    const pickupView = await (
      await request('/comprar/noctiva?ver=pedido', { headers: customer.headers })
    ).text();
    assert.match(
      pickupView,
      /Punto de entrega.*Comercio colaborador \(prueba\).*Calle de prueba, 1/s,
    );
    const pickupOrder = crypto.randomUUID();
    assert.equal(
      (
        await post(request, customer.headers, '/comprar/noctiva/realizar-pedido', {
          pedido: pickupOrder,
          total: '320',
          punto: pickupId,
        })
      ).status,
      303,
    );
    assert.match(
      await (
        await request('/tiendas/noctiva/pedidos/' + pickupOrder, { headers: merchant })
      ).text(),
      /Recogida: Comercio colaborador \(prueba\)/,
    );
    assert.equal((await post(request, merchant, brasa + '/' + id + '/borrar', {})).status, 303);
    assert.equal((await request(landing, { headers: customer.headers })).status, 404);
    assert.equal((await request(brasa + '/' + id + '/qr', { headers: merchant })).status, 404);
    assert.doesNotMatch(await (await request(brasa, { headers: merchant })).text(), /Mesa A-07/);
    const trash = '/tiendas/brasa-y-barrio/productos/papelera',
      pointRoute = brasa + '/' + id;
    const trashHtml = await (await request(trash, { headers: merchant })).text();
    assert.match(trashHtml, /Puntos de entrega borrados/);
    assert.ok(
      trashHtml.includes(pointRoute + '/recuperar') && trashHtml.includes(pointRoute + '/eliminar'),
    );
    const restored = await post(request, merchant, pointRoute + '/recuperar', {});
    assert.equal(restored.headers.get('Location'), trash + '?punto=recuperado');
    assert.doesNotMatch(await (await request(trash, { headers: merchant })).text(), /Mesa A-07/);
    assert.equal((await request(landing, { headers: customer.headers })).status, 200);
    assert.equal(
      (await post(request, merchant, pointRoute + '/eliminar', { confirmar: '1' })).status,
      404,
    );
    assert.equal((await post(request, merchant, pointRoute + '/borrar', {})).status, 303);
    const replacement = await post(request, merchant, brasa, { kind: 'table', code: 'A-07' });
    assert.equal(replacement.status, 303);
    const replacementId = pointMatch.exec(replacement.headers.get('Location'))[1];
    assert.notEqual(replacementId, id);
    assert.equal((await request(landing, { headers: customer.headers })).status, 404);
    const conflict = await post(request, merchant, pointRoute + '/recuperar', {});
    assert.equal(conflict.headers.get('Location'), trash + '?punto=duplicado');
    assert.match(
      await (await request(conflict.headers.get('Location'), { headers: merchant })).text(),
      /ya hay otro activo/,
    );
    const confirmation = await request(pointRoute + '/eliminar', { headers: merchant });
    assert.equal(confirmation.status, 200);
    assert.match(await confirmation.text(), /¿Eliminar el punto definitivamente\?/);
    assert.equal((await post(request, merchant, pointRoute + '/eliminar', {})).status, 400);
    assert.equal(
      (await post(request, merchant, pointRoute + '/eliminar', { confirmar: '1' })).headers.get(
        'Location',
      ),
      trash,
    );
    assert.equal(raw.prepare('SELECT count(*) n FROM delivery_points WHERE id=?').get(id).n, 0);
    const order = raw
      .prepare('SELECT delivery_point_id, delivery_point_code FROM customer_orders WHERE id=?')
      .get(tableOrder);
    assert.equal(order.delivery_point_id, null);
    assert.equal(order.delivery_point_code, 'A-07');
    assert.equal((await request(landing, { headers: customer.headers })).status, 404);
    assert.equal((await post(request, merchant, pointRoute + '/recuperar', {})).status, 404);
    assert.match(
      await (
        await request('/tiendas/brasa-y-barrio/pedidos/' + tableOrder, { headers: merchant })
      ).text(),
      /Mesa A-07/,
    );
  } finally {
    raw.close();
  }
});

test('solo titulares administran puntos; los códigos se aíslan por tienda y no aceptan orígenes ajenos', async () => {
  const { request, raw } = setup();
  try {
    const merchant = (await login(request, '/auth/google', 'owner-demo', owner)).headers;
    raw.exec("INSERT INTO store_memberships VALUES ('noctiva','staff-demo','staff')");
    const staff = (await login(request, '/auth/google', 'staff-demo', 'staff@gmail.com')).headers;
    seed(raw);
    const pick = { kind: 'pickup', code: 'centro', name: 'Solo pruebas' };
    assert.equal((await request(noctiva, { headers: staff })).status, 403);
    assert.equal((await post(request, staff, noctiva, pick)).status, 403);
    assert.equal(
      (await post(request, merchant, noctiva, pick, { Origin: 'https://other.invalid' })).status,
      403,
    );
    assert.equal(
      (await post(request, merchant, noctiva, { kind: 'table', code: '01' })).status,
      422,
    );
    const created = await post(request, merchant, noctiva, pick);
    assert.equal(created.status, 303);
    const id = pointMatch.exec(created.headers.get('Location'))[1];
    assert.equal((await post(request, merchant, noctiva, { ...pick, code: 'CENTRO' })).status, 409);
    assert.equal(
      (await post(request, merchant, brasa, { kind: 'table', code: 'centro' })).status,
      303,
    );
    assert.equal((await request(brasa + '/' + id + '/cartel', { headers: merchant })).status, 404);
    assert.equal((await request('/comprar/brasa-y-barrio?punto=' + id)).status, 404);
    assert.equal((await post(request, merchant, noctiva + '/' + id + '/borrar', {})).status, 303);
    assert.equal((await post(request, staff, noctiva + '/' + id + '/recuperar', {})).status, 403);
    assert.equal(
      (await post(request, merchant, brasa + '/' + id + '/eliminar', { confirmar: '1' })).status,
      404,
    );
    assert.equal(
      (
        await post(
          request,
          merchant,
          noctiva + '/' + id + '/eliminar',
          { confirmar: '1' },
          { Origin: 'https://other.invalid' },
        )
      ).status,
      403,
    );
  } finally {
    raw.close();
  }
});

test('cada tienda separa la lista del formulario y conserva la vista al guardar o corregir', async () => {
  const { request, raw } = setup();
  try {
    const { headers } = await login(request, '/auth/google', 'owner-demo', owner);
    seed(raw);
    for (const [base, point] of [
      [noctiva, { kind: 'pickup', code: 'CENTRO', name: 'Punto de prueba' }],
      [brasa, { kind: 'table', code: '07' }],
    ]) {
      const formUrl = base + '?vista=nuevo',
        dashboard = await (await request(base.slice(0, -7), { headers })).text();
      assert.ok(dashboard.includes('href="' + base + '"'));
      assert.ok(dashboard.includes('href="' + formUrl + '"'));
      const form = await (await request(formUrl, { headers })).text();
      assert.match(form, /Guardar y generar QR/);
      assert.doesNotMatch(form, /point-list-title|class="point-list"/);
      const invalid = await post(request, headers, formUrl, { ...point, code: '??' });
      assert.equal(invalid.status, 422);
      const error = await invalid.text();
      assert.match(error, /role="alert"/);
      assert.match(error, /value="\?\?"/);
      assert.doesNotMatch(error, /point-list-title|class="point-list"/);
      const saved = await post(request, headers, formUrl, point);
      assert.equal(saved.status, 303);
      assert.match(saved.headers.get('Location'), pointMatch);
      const fragmentHeaders = { ...headers, 'X-Pide-Paga-Panel': 'delivery-points' };
      const partial = await request(saved.headers.get('Location'), { headers: fragmentHeaders });
      assert.equal(partial.status, 200);
      assert.equal(partial.headers.get('X-Pide-Paga-Panel'), 'delivery-points');
      assert.match(partial.headers.get('Vary'), /X-Pide-Paga-Panel/i);
      const markup = await partial.text();
      assert.match(markup, /^<div[^>]*data-point-panel/);
      assert.match(markup, /Punto guardado/);
      assert.doesNotMatch(markup, /<!doctype|merchant-nav|<script/i);
      const duplicate = await post(request, fragmentHeaders, formUrl, point);
      assert.equal(duplicate.status, 409);
      assert.equal(duplicate.headers.get('X-Pide-Paga-Panel'), 'delivery-points');
      assert.match(await duplicate.text(), new RegExp('value="' + point.code + '"'));
      const confirmation = await (await request(saved.headers.get('Location'), { headers })).text();
      assert.match(confirmation, /Punto guardado/);
      assert.match(confirmation, /class="point-toast" role="status" data-point-toast/);
      assert.match(confirmation, /src="\/puntos-entrega\.js"/);
      assert.doesNotMatch(confirmation, /point-list-title|class="point-list"/);
      const list = await (await request(base, { headers })).text();
      assert.match(list, /data-point-preview/);
      assert.match(list, /data-point-dialog/);
      assert.match(list, /\/qr-png" width="72" height="72"/);
      assert.match(
        list,
        /\/cartel\?imprimir=1" target="_blank" rel="noopener" aria-label="Imprimir/,
      );
      assert.match(
        list,
        /qr-png\?descargar=1" download="pide-paga-[^"]+\.png" aria-label="Descargar/,
      );
      assert.match(list, /rel="noopener" aria-label="Abrir enlace"/);
      assert.match(
        list,
        /class="danger-button point-delete" aria-label="Borrar [^"]+" title="Borrar"><svg/,
      );
      if (point.kind === 'pickup') {
        assert.doesNotMatch(list, /Puntos registrados/);
        assert.match(list, /<h2 class="merchant-title sr-only">Puntos de recogida<\/h2>/);
        assert.match(form, /<h2 class="merchant-title sr-only">Añadir punto de recogida<\/h2>/);
        assert.doesNotMatch(form, /Registra solo comercios/);
        assert.match(list, /<h2 class="point-name">Recogida: Punto de prueba<\/h2>/);
      } else {
        assert.match(list, /Mesas registradas/);
      }
      assert.doesNotMatch(list, /Guardar y generar QR/);
    }
  } finally {
    raw.close();
  }
});
