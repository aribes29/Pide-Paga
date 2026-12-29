import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, origin, owner } from './shop-fixture.mjs';

test('common extras stop at 80; pending product extras can be restored at 100', async () => {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = owner;
  try {
    const started = await request('/auth/google');
    const state = new URL(started.headers.get('Location')).searchParams.get('state');
    const response = await request(
      '/auth/google/callback?code=fixture&state=' + state,
      { headers: { Cookie: started.headers.getSetCookie()[0].split(';')[0] } },
      1_000_000,
      async () => ({ subject: 'extra-recovery-merchant', email: owner }),
    );
    const headers = {
      Cookie: response.headers.getSetCookie().at(-1).split(';')[0],
      Origin: origin,
    };
    const common = 'C'.repeat(80);
    const extra = 'E'.repeat(100);
    const dto = {
      progressive: true,
      orderMode: 'catalog',
      importId: crypto.randomUUID(),
      confirmados: true,
      tienda: { nombre: 'Extras recuperados', tipo: 'heladeria' },
      plantilla: 'noctiva',
      apariencia: {},
      productos: [
        {
          nombre: 'Producto pendiente',
          categoria: 'Tarrinas',
          precio: '',
          precioConflicto: true,
          verificar: true,
          extras: [{ nombre: extra, precio: '1,00' }],
        },
      ],
      extrasGlobales: [{ nombre: common, precio: '1,00' }],
    };
    const publish = (body) =>
      request('/mis-tiendas/nueva/importar/publicar', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    const invalid = await publish({
      ...dto,
      extrasGlobales: [{ nombre: common + 'X', precio: '1' }],
    });
    assert.equal(invalid.status, 422);
    assert.match(await invalid.text(), /longitud permitida/);
    const created = await publish(dto);
    assert.equal(created.status, 201, await created.clone().text());
    assert.equal(
      raw.prepare("SELECT name FROM store_extras WHERE store_slug='extras-recuperados'").get().name,
      common,
    );
    const pending = raw
      .prepare(
        "SELECT id,payload_json FROM store_onboarding_pending_products WHERE store_slug='extras-recuperados'",
      )
      .get();
    assert.equal(JSON.parse(pending.payload_json).extras[0].nombre, extra);
    const path = '/tiendas/extras-recuperados/productos/pendientes';
    assert.match(
      await (await request(path, { headers })).text(),
      /name="extra-name-0"[^>]+maxlength="100"/,
    );
    const restore = (name) =>
      request(path, {
        method: 'POST',
        headers,
        body: new URLSearchParams({
          id: pending.id,
          name: 'Producto recuperado',
          price: '2',
          category: 'Tarrinas',
          description: 'Descripción de prueba',
          ingredients: '',
          confirm: 'on',
          'extra-name-0': name,
          'extra-price-0': '1',
        }),
      });
    assert.equal((await restore(extra + 'X')).status, 422);
    const restored = await restore(extra);
    assert.equal(restored.status, 303, await restored.clone().text());
    assert.equal(
      raw.prepare('SELECT name FROM store_product_extras WHERE name=?').get(extra).name,
      extra,
    );
  } finally {
    raw.close();
  }
});
