import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { setup, origin, owner } from './shop-fixture.mjs';

const minute = 60_000;
const t = 1_000_000;
async function login(request, subject, email, mode = '', now = t, previous = '') {
  const first = await request('/auth/google' + mode, {}, now);
  const state = new URL(first.headers.get('Location')).searchParams.get('state');
  const response = await request(
    '/auth/google/callback?code=fixture&state=' + state,
    {
      headers: {
        Cookie:
          first.headers.getSetCookie().at(0).split(';')[0] + (previous ? '; ' + previous : ''),
      },
    },
    now,
    async () => ({ subject, email }),
  );
  assert.equal(response.status, 303);
  return { cookie: response.headers.getSetCookie().at(-1).split(';')[0], response };
}
test('session policies are admin-only, bounded, audited and apply to new sessions', async () => {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = 'admin@example.com';
  env.PLATFORM_SESSION_SSE = '1';
  const base = '/mis-tiendas/pide-paga';
  try {
    const admin = await login(request, 'admin', env.STORE_CREATOR_EMAIL);
    const merchant = await login(request, 'owner', owner);
    const original = await login(request, 'old', 'old@example.com', '?modo=cliente');
    const status = (cookie, mode, now = t) =>
      request('/sesion/estado?modo=' + mode, { headers: { Cookie: cookie } }, now);
    const post = (who, fields, site = origin) =>
      request(
        base,
        {
          method: 'POST',
          headers: { Cookie: who.cookie, Origin: site },
          body: new URLSearchParams(fields),
        },
        t,
      );
    const values = (kind, idle, absolute, poll) => ({
      action: 'set-session-policy',
      kind,
      idle_minutes: String(idle),
      absolute_minutes: String(absolute),
      poll_seconds: String(poll),
    });
    const row = (kind) =>
      raw
        .prepare(
          'SELECT idle_minutes,absolute_minutes,poll_seconds FROM platform_session_policies WHERE kind=?',
        )
        .get(kind);
    assert.deepEqual(
      { ...row('customer') },
      { idle_minutes: 120, absolute_minutes: 1440, poll_seconds: 600 },
    );
    assert.equal((await status(original.cookie, 'cliente')).headers.get('X-Session-SSE'), '0');
    assert.equal(
      (await status(original.cookie, 'cliente')).headers.get('X-Session-Poll-Seconds'),
      '600',
    );
    assert.equal((await status(merchant.cookie, 'tienda')).headers.get('X-Session-SSE'), '1');
    assert.equal(
      (await status(merchant.cookie, 'tienda')).headers.get('X-Session-Poll-Seconds'),
      '5',
    );
    assert.equal(
      (await request('/sesion/eventos?modo=cliente', { headers: { Cookie: original.cookie } }, t))
        .status,
      503,
    );
    assert.equal((await post(merchant, values('customer', 60, 90, 120))).status, 403);
    assert.equal(
      (await post(admin, values('customer', 60, 90, 120), 'https://other.example')).status,
      403,
    );
    for (const invalid of [
      values('customer', 0, 90, 120),
      values('customer', 100, 90, 120),
      values('customer', 60, 10081, 120),
      values('customer', 60, 90, 5),
      values('merchant', 30, 480, 61),
      values('fake', 30, 480, 5),
    ]) {
      assert.equal((await post(admin, invalid)).status, 422);
    }
    const rejected = await post(admin, values('customer', 180, 90, 120));
    assert.equal(rejected.status, 422);
    const rejectedHtml = await rejected.text();
    for (const [field, value] of [
      ['idle_minutes', '180'],
      ['absolute_minutes', '90'],
      ['poll_seconds', '120'],
    ]) {
      assert.match(
        rejectedHtml,
        new RegExp('id="session-customer-' + field + '"[^>]*value="' + value + '"'),
      );
    }
    assert.equal(row('customer').idle_minutes, 120);
    const saved = await post(admin, values('customer', 60, 90, 120));
    assert.equal(saved.status, 303);
    assert.match(saved.headers.get('Location'), /guardado=sesion#seccion-8$/);
    const panel = await request(
      base + '?guardado=sesion',
      { headers: { Cookie: admin.cookie } },
      t,
    );
    assert.match(await panel.text(), /id="seccion-8" open/);
    assert.equal((await post(admin, values('remembered', 1440, 2880, 900))).status, 303);
    assert.equal((await post(admin, values('merchant', 20, 120, 15))).status, 303);
    assert.equal(
      raw
        .prepare(
          "SELECT count(*) n FROM platform_audit WHERE action='Política de sesión actualizada'",
        )
        .get().n,
      3,
    );
    const old = raw
      .prepare(
        "SELECT idle,absolute,idle_duration_ms FROM customer_sessions WHERE google_subject='old'",
      )
      .get();
    assert.equal(old.idle, t + 120 * minute);
    assert.equal(old.absolute, t + 1440 * minute);
    assert.equal(old.idle_duration_ms, 120 * minute);
    assert.equal(
      (await status(original.cookie, 'cliente', t + minute)).headers.get('X-Session-Poll-Seconds'),
      '120',
    );
    assert.deepEqual(
      raw
        .prepare(
          "SELECT idle,absolute,idle_duration_ms FROM customer_sessions WHERE google_subject='old'",
        )
        .get(),
      old,
    );
    const fresh = await login(request, 'fresh', 'fresh@example.com', '?modo=cliente');
    const remembered = await login(
      request,
      'remembered',
      'remembered@example.com',
      '?modo=cliente&recordar=1',
    );
    assert.match(remembered.response.headers.getSetCookie().at(-1), /Max-Age=172800$/);
    for (const [subject, idle, absolute] of [
      ['fresh', 60, 90],
      ['remembered', 1440, 2880],
    ]) {
      const session = raw
        .prepare(
          'SELECT idle,absolute,idle_duration_ms FROM customer_sessions WHERE google_subject=?',
        )
        .get(subject);
      assert.equal(session.idle, t + idle * minute);
      assert.equal(session.absolute, t + absolute * minute);
      assert.equal(session.idle_duration_ms, idle * minute);
    }
    assert.equal(
      (await status(remembered.cookie, 'cliente')).headers.get('X-Session-Poll-Seconds'),
      '900',
    );
    raw.exec(
      "UPDATE merchant_account_sessions SET idle_duration_ms=NULL WHERE google_subject='owner'",
    );
    await request(
      '/tiendas/noctiva',
      { headers: { Cookie: merchant.cookie, Accept: 'text/html' } },
      t + 20 * minute,
    );
    assert.equal(
      raw.prepare("SELECT idle FROM merchant_account_sessions WHERE google_subject='owner'").get()
        .idle,
      t + 30 * minute,
    );
    assert.equal((await status(merchant.cookie, 'tienda', t + 31 * minute)).status, 401);
    const freshMerchant = await login(
      request,
      'admin',
      env.STORE_CREATOR_EMAIL,
      '',
      t,
      admin.cookie,
    );
    const merchantRow = () =>
      raw
        .prepare(
          "SELECT idle,absolute,idle_duration_ms FROM merchant_account_sessions WHERE google_subject='admin'",
        )
        .get();
    assert.equal(merchantRow().idle, t + 20 * minute);
    assert.equal(merchantRow().absolute, t + 120 * minute);
    assert.equal(
      (await status(freshMerchant.cookie, 'tienda', t + 10 * minute)).headers.get(
        'X-Session-Poll-Seconds',
      ),
      '15',
    );
    assert.equal(merchantRow().idle, t + 20 * minute);
    await request(
      '/mis-tiendas/pide-paga?api-consumo=1',
      { headers: { Cookie: freshMerchant.cookie } },
      t + 10 * minute,
    );
    assert.equal(merchantRow().idle, t + 20 * minute);
    const activity = await request(
      base,
      { headers: { Cookie: freshMerchant.cookie, Accept: 'text/html' } },
      t + 15 * minute,
    );
    assert.equal(activity.status, 200);
    assert.equal(merchantRow().idle, t + 35 * minute);
    assert.equal((await status(freshMerchant.cookie, 'tienda', t + 36 * minute)).status, 401);
    const freshRow = () =>
      raw.prepare("SELECT idle,absolute FROM customer_sessions WHERE google_subject='fresh'").get();
    await request(
      '/comprar/noctiva/disponibilidad',
      { headers: { Cookie: fresh.cookie } },
      t + 10 * minute,
    );
    assert.equal(freshRow().idle, t + 60 * minute);
    await request('/comprar/noctiva', { headers: { Cookie: fresh.cookie } }, t + 40 * minute);
    assert.equal(freshRow().idle, t + 90 * minute);
    raw.exec("DELETE FROM customer_sessions WHERE google_subject='fresh'");
    assert.equal(
      (
        await request(
          '/comprar/noctiva/realizar-pedido',
          {
            method: 'POST',
            headers: { Cookie: fresh.cookie, Origin: origin },
            body: new URLSearchParams(),
          },
          t + 45 * minute,
        )
      ).status,
      401,
    );
    assert.equal(raw.prepare('SELECT count(*) n FROM customer_orders').get().n, 0);
    // Missing row falls back to safe defaults for next login and status.
    raw.exec("DELETE FROM platform_session_policies WHERE kind='customer'");
    const defaults = await login(request, 'default', 'default@example.com', '?modo=cliente');
    assert.equal(
      (await status(defaults.cookie, 'cliente')).headers.get('X-Session-Poll-Seconds'),
      '600',
    );
    assert.equal(
      raw.prepare("SELECT idle FROM customer_sessions WHERE google_subject='default'").get().idle,
      t + 120 * minute,
    );
  } finally {
    raw.close();
  }
});

test('migration preserves pre-existing sessions and carts without extending expiration', () => {
  const { raw } = setup(true, true, origin, false);
  try {
    raw.exec(`INSERT INTO customer_sessions(token_hash,google_subject,remembered,idle,absolute)
      VALUES ('legacy-customer','old-customer',1,1234567,2345678);
      INSERT INTO merchant_account_sessions(token_hash,google_subject,idle,absolute)
      VALUES ('legacy-merchant','old-merchant',3456789,4567890);
      INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units,catalog_visible)
      VALUES ('legacy-product','noctiva','Prueba','Prueba',100,1,1,1,1);
      INSERT INTO customer_cart_items(session_hash,store_slug,product_id,units) VALUES ('legacy-customer','noctiva','legacy-product',1);`);
    const snapshots = ['customer_sessions', 'merchant_account_sessions', 'customer_cart_items'].map(
      (table) => raw.prepare('SELECT * FROM ' + table).all(),
    );
    raw.exec(
      readFileSync(
        new URL('../drizzle/0069_platform_session_policies.sql', import.meta.url),
        'utf8',
      ),
    );
    assert.deepEqual(
      raw
        .prepare('SELECT token_hash,google_subject,remembered,idle,absolute FROM customer_sessions')
        .all(),
      snapshots[0],
    );
    assert.deepEqual(
      raw
        .prepare('SELECT token_hash,google_subject,idle,absolute FROM merchant_account_sessions')
        .all(),
      snapshots[1],
    );
    assert.deepEqual(raw.prepare('SELECT * FROM customer_cart_items').all(), snapshots[2]);
    assert.equal(
      raw.prepare('SELECT idle_duration_ms FROM customer_sessions').get().idle_duration_ms,
      null,
    );
    assert.equal(
      raw.prepare('SELECT idle_duration_ms FROM merchant_account_sessions').get().idle_duration_ms,
      null,
    );
    assert.equal(raw.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    assert.deepEqual(raw.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    raw.close();
  }
});

test('failed optional merchant renewal preserves an already successful response and original expiry', async () => {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = 'admin@example.com';
  try {
    const { cookie } = await login(request, 'admin', env.STORE_CREATOR_EMAIL);
    const originalIdle = raw.prepare('SELECT idle FROM merchant_account_sessions').get().idle;
    const prepare = env.DB.prepare;
    let attempted = 0;
    env.DB.prepare = (sql) => {
      if (sql.startsWith('UPDATE merchant_account_sessions SET idle=max')) {
        attempted++;
        throw Error('test renewal write failure');
      }
      return prepare(sql);
    };
    const response = await request(
      '/mis-tiendas/pide-paga',
      {
        method: 'POST',
        headers: { Cookie: cookie, Origin: origin },
        body: new URLSearchParams({
          action: 'set-session-policy',
          kind: 'customer',
          idle_minutes: '90',
          absolute_minutes: '1440',
          poll_seconds: '600',
        }),
      },
      t + minute,
    );
    assert.equal(response.status, 303);
    assert.equal(attempted, 1);
    assert.equal(
      raw.prepare("SELECT idle_minutes FROM platform_session_policies WHERE kind='customer'").get()
        .idle_minutes,
      90,
    );
    assert.equal(
      raw.prepare('SELECT idle FROM merchant_account_sessions').get().idle,
      originalIdle,
    );
  } finally {
    raw.close();
  }
});
