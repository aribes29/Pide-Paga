import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, owner, origin } from './shop-fixture.mjs';

async function login(request, subject, email, mode = '') {
  const start = await request('/auth/google' + mode);
  const callback = await request(
    '/auth/google/callback?code=fixture&state=' +
      new URL(start.headers.get('Location')).searchParams.get('state'),
    { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
    1_000_000,
    async () => ({ subject, email }),
  );
  return callback.headers.getSetCookie().at(-1).split(';')[0];
}
test('cart icon preference is optional, isolated, validated, owner-only and leaves delivery settings unchanged', async () => {
  const { request, raw } = setup();
  try {
    raw.exec("INSERT INTO stores(slug,name) VALUES ('otra','Otra tienda')");
    const merchant = await login(request, 'icon-owner', owner);
    raw.exec("INSERT INTO store_memberships VALUES ('otra','icon-owner','owner')");
    const customer = await login(request, 'icon-customer', 'customer@example.com', '?modo=cliente');
    const page = async (slug) =>
      (await request('/comprar/' + slug, { headers: { Cookie: customer } })).text();
    const settings = await (
      await request('/tiendas/noctiva?vista=ajustes', { headers: { Cookie: merchant } })
    ).text();
    assert.equal((settings.match(/name="cart_icon"/g) ?? []).length, 12);
    assert.match(settings, /name="cart_icon" value="fun" checked/);
    assert.match(await page('noctiva'), /data-cart-icon="fun"/);
    assert.match(await page('otra'), /data-cart-icon="fine"/);
    const save = (slug, icon, cookie = merchant, from = origin) =>
      request('/tiendas/' + slug + '/ajustes?carrito=1', {
        method: 'POST',
        headers: { Cookie: cookie, Origin: from },
        body: new URLSearchParams({ cart_icon: icon }),
      });
    const before = raw.prepare('SELECT * FROM store_operating_settings ORDER BY store_slug').all();
    assert.equal((await save('otra', 'wheels')).status, 303);
    assert.equal((await save('otra', '<svg>')).status, 422);
    assert.equal((await save('otra', 'classic', merchant, 'https://foreign.invalid')).status, 403);
    assert.notEqual((await save('otra', 'classic', customer)).status, 303);
    assert.match(await page('otra'), /data-cart-icon="wheels"/);
    assert.match(await page('noctiva'), /data-cart-icon="fun"/);
    assert.equal((await save('noctiva', 'basket')).status, 303);
    assert.match(await page('noctiva'), /data-cart-icon="basket"/);
    assert.deepEqual(
      raw.prepare('SELECT * FROM store_operating_settings ORDER BY store_slug').all(),
      before,
    );
    assert.deepEqual(
      raw
        .prepare('SELECT * FROM store_cart_appearance ORDER BY store_slug')
        .all()
        .map((row) => ({ ...row })),
      [
        { store_slug: 'noctiva', icon: 'basket' },
        { store_slug: 'otra', icon: 'wheels' },
      ],
    );
    assert.deepEqual(raw.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    raw.close();
  }
});
