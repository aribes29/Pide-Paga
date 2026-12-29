import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, origin } from './shop-fixture.mjs';

export const path = '/mis-tiendas/pide-paga';
const adminEmail = 'admin-focus@example.com';
export const customerEmail = 'client-focus@example.com';
export const shop = 'admin-focus-demo';
export const storeName = 'Comercio ficticio de foco';

export async function adminFixture() {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = adminEmail;
  raw
    .prepare('INSERT INTO store_creations (slug,name,google_subject) VALUES (?,?,?)')
    .run(shop, storeName, 'other-owner');
  raw
    .prepare(
      'INSERT INTO store_operating_settings (store_slug,address,latitude,longitude,home_delivery,radius_km,hours_json) VALUES (?,?,?,?,?,?,?)',
    )
    .run(shop, 'Reus', 41.15, 1.1, 1, 10, '{}');
  async function login(subject, email, customer = false) {
    const start = await request('/auth/google' + (customer ? '?modo=cliente' : ''));
    const res = await request(
      '/auth/google/callback?code=fixture&state=' +
        new URL(start.headers.get('Location')).searchParams.get('state'),
      { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
      1_000_000,
      async () => ({ subject, email }),
    );
    assert.equal(res.status, 303);
    return res.headers.getSetCookie().at(-1).split(';')[0];
  }
  const cookie = await login('focus-admin', adminEmail);
  await login('focus-customer', customerEmail, true);
  return { request, raw, env, cookie };
}

test('Admin: cada error de entrada entrega el campo exacto, conserva borrador y no modifica datos', async () => {
  const { request, raw, cookie } = await adminFixture();
  const post = (body) =>
    request(path, {
      method: 'POST',
      headers: { Cookie: cookie, Origin: origin },
      body: new URLSearchParams(body),
    });
  const get = () => request(path, { headers: { Cookie: cookie } });
  const baseline = () => ({
    fee: raw.prepare('SELECT * FROM platform_settings').all(),
    max: raw.prepare('SELECT * FROM platform_delivery_policy').all(),
    budget: raw.prepare('SELECT * FROM platform_api_budget').all(),
    palette: raw.prepare('SELECT * FROM platform_theme').all(),
    blocks: raw.prepare('SELECT * FROM platform_user_blocks').all(),
    shop: raw.prepare('SELECT * FROM stores WHERE slug=?').get(shop),
    audit: raw.prepare('SELECT count(*) AS n FROM platform_audit').get().n,
  });
  const initial = baseline();
  const expectField = async (body, id, status = 422) => {
    const response = await post(body);
    assert.equal(response.status, status, JSON.stringify(body));
    const html = await response.text();
    const matches = [...html.matchAll(/<input[^>]*id="([^"]+)"[^>]*data-admin-error-focus[^>]*>/g)];
    assert.equal(matches.length, 1, id);
    assert.equal(matches[0][1], id);
    assert.match(matches[0][0], /aria-invalid="true"/);
    return html;
  };
  try {
    for (const email of ['', 'not-an-email', 'user@localhost']) {
      const lookup = await expectField({ action: 'lookup-user', email }, 'lookup-user-email');
      assert.match(lookup, new RegExp('id="lookup-user-email"[^>]+value="' + email + '"'));
      await expectField({ action: 'invite-owner', store: shop, email }, 'owner-email');
    }
    for (const confirm_email of ['', 'not-an-email', 'wrong@example.com'])
      await expectField(
        { action: 'revoke-user', email: customerEmail, confirm_email },
        'confirm-revoke-email',
      );
    for (const fee of ['', '-1', '1,234', '1e2']) {
      await expectField({ action: 'set-order-fee', fee }, 'order-fee');
      await expectField({ action: 'set-api-budget', budget: fee }, 'api-budget');
    }
    for (const max_km of ['', '0', '501', '8.5'])
      await expectField({ action: 'set-delivery-radius', max_km }, 'platform-radius');
    await expectField({ action: 'set-delivery-radius', max_km: '8' }, 'platform-radius', 409);
    const original = await (await get()).text();
    const palette = Object.fromEntries(
      [
        ...original.matchAll(
          /name="((?:night|day)-[a-z]+)" data-swatch="[a-z]+" value="(#[0-9A-Fa-f]{6})"/g,
        ),
      ].map((m) => [m[1], m[2]]),
    );
    assert.equal(Object.keys(palette).length, 10);
    for (const key of Object.keys(palette)) {
      const unsafe = '<script>alert(1)</script>';
      const html = await expectField({ action: 'theme', ...palette, [key]: unsafe }, key);
      assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
      assert.match(html, new RegExp('id="' + key + '"[^>]+value="#[0-9A-F]{6}"'));
    }
    for (const mode of ['night', 'day'])
      for (const key of ['text', 'accent']) {
        const id = mode + '-' + key;
        const chosen = {
          ...palette,
          [id]: palette[mode + '-surface'],
          [mode + '-background']: '#123456',
        };
        const html = await expectField({ action: 'theme', ...chosen }, id);
        assert.match(html, new RegExp('id="' + mode + '-background"[^>]+value="#123456"'));
        assert.match(html, new RegExp('id="' + id + '"[^>]+value="' + chosen[id] + '"'));
      }
    for (const confirmation of ['', 'otro nombre']) {
      const response = await post({ action: 'delete', store: shop, confirmation });
      assert.equal(response.status, 422);
      const html = await response.text();
      assert.match(html, /id="confirm-store"[^>]+aria-invalid="true" autofocus/);
      assert.match(html, new RegExp('id="confirm-store"[^>]+value="' + confirmation + '"'));
    }
    const protectedResult = await post({
      action: 'revoke-user',
      email: adminEmail,
      confirm_email: adminEmail,
    });
    assert.equal(protectedResult.status, 403);
    assert.doesNotMatch(await protectedResult.text(), /data-admin-error-focus/);
    const duplicate = await post([
      ['action', 'set-order-fee'],
      ['fee', '1'],
      ['fee', '2'],
    ]);
    assert.equal(duplicate.status, 422);
    assert.doesNotMatch(await duplicate.text(), /data-admin-error-focus/);
    assert.deepEqual(baseline(), initial);
  } finally {
    raw.close();
  }
});
