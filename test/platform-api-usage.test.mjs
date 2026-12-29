import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, owner, origin } from './shop-fixture.mjs';
import { D1ApiSpend, executeMeteredApi, ApiSpendLimit } from '../dist/server/index.js';

test('consumo API privado, cuotas contabilizadas, bloqueo, reinicio y sin exponer claves', async () => {
  const { request, raw, env } = setup();
  const root = '/mis-tiendas/pide-paga';
  env.STORE_CREATOR_EMAIL = 'admin@example.com';
  const now = Date.UTC(2026, 11, 23, 12);
  async function login(subject, email) {
    const first = await request('/auth/google', {}, now);
    const flow = first.headers.getSetCookie().at(0).split(';')[0];
    const state = new URL(first.headers.get('Location')).searchParams.get('state');
    const done = await request(
      '/auth/google/callback?code=fixture&state=' + state,
      { headers: { Cookie: flow } },
      now,
      async () => ({ subject, email }),
    );
    return done.headers
      .getSetCookie()
      .find((c) => c.startsWith('__Host-noctiva-merchant='))
      ?.split(';')[0];
  }
  try {
    const admin = await login('test-admin', 'admin@example.com');
    const merchant = await login('test-owner', owner);
    assert.ok(admin && merchant);
    const read = (cookie, at = now) =>
      request(root + '?api-consumo=1', { headers: { Cookie: cookie } }, at);
    assert.equal((await read(merchant)).status, 403);
    const before = await (await read(admin)).json();
    assert.match(before.rows.find((r) => r.id === 'browser').cells.join(' '), /Desactivada/);
    assert.equal(before.rows.find((r) => r.id === 'browser').cells[1], 'No medido');
    assert.match(before.rows.find((r) => r.id === 'whisper').cells[6], /Desactivada/);
    assert.equal(before.rows.find((r) => r.id === 'whisper').cells[1], 'No medido');
    assert.match(before.rows.find((r) => r.id === 'translation').cells[1], /^0 caracteres/);
    const account = 'a'.repeat(32),
      token = 'syntheticSecretToken0123456789',
      translationKey = 'synthetic-translation-key';
    Object.assign(env, {
      CLOUDFLARE_BROWSER_RUN_FREE_VERIFIED: '1',
      CLOUDFLARE_BROWSER_RUN_ACCOUNT_ID: account,
      CLOUDFLARE_BROWSER_RUN_TOKEN: token,
      CLOUDFLARE_BROWSER_RUN_HOSTS: 'example.com',
      CATALOG_TRANSLATION_ENABLED: '1',
      GOOGLE_TRANSLATION_API_KEY: translationKey,
      CLOUDFLARE_WHISPER_FREE_VERIFIED: '1',
      CLOUDFLARE_WHISPER_ACCOUNT_ID: account,
      CLOUDFLARE_WHISPER_TOKEN: 'synthetic_whisper_token_123456',
      GOOGLE_TRANSLATION_FREE_VERIFIED: '1',
    });
    const day = now - (now % 86400000);
    const d = new Date(now),
      period = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
    const started = Math.min(day + 1000, now);
    raw
      .prepare('INSERT INTO browser_run_reservations VALUES(?,?,?,?,?,?)')
      .run('one', account, day, started, 60000, 1);
    raw
      .prepare('INSERT INTO browser_run_reservations VALUES(?,?,?,?,?,?)')
      .run('two', account, day, started, 60000, 0);
    raw
      .prepare('INSERT INTO browser_run_reservations VALUES(?,?,?,?,?,?)')
      .run('other', 'b'.repeat(32), day, started, 60000, 1);
    raw
      .prepare('INSERT INTO store_catalog_translation_usage VALUES(?,?,?,?,?)')
      .run('translation-one', 'noctiva', period, 1000, now);
    raw
      .prepare('INSERT INTO voice_transcription_reservations VALUES(?,?,?,?,?,?,?)')
      .run('voice-1', account, day, 'synthetic', started, 30000, 47);
    const response = await read(admin);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    const body = await response.text();
    assert.ok(!body.includes(token) && !body.includes(translationKey) && !body.includes(account));
    assert.ok(!body.includes('synthetic_whisper_token_123456'));
    const data = JSON.parse(body),
      browser = data.rows.find((r) => r.id === 'browser').cells,
      translation = data.rows.find((r) => r.id === 'translation').cells;
    assert.match(browser[1], /^2 min 0 s/);
    assert.equal(browser[4], '7 min 0 s');
    assert.equal(translation[1], '1000 caracteres');
    const whisper = data.rows.find((r) => r.id === 'whisper').cells;
    assert.match(whisper[1], /47 neuronas reservadas/);
    assert.match(whisper[4], /8[. ]?953 neuronas/);
    assert.match(whisper[6], /cuota compartida/);
    raw.prepare('INSERT INTO voice_transcription_daily_blocks VALUES(?,?)').run(account, day);
    const whisperBlocked = (await (await read(admin)).json()).rows.find(
      (r) => r.id === 'whisper',
    ).cells;
    assert.match(whisperBlocked[6], /Bloqueada/);
    assert.match(whisperBlocked[4], /^0/);
    assert.match(translation[4], /249[. ]?000 caracteres/);
    raw.prepare('INSERT INTO browser_run_daily_blocks VALUES(?,?)').run(account, day);
    const blocked = (await (await read(admin)).json()).rows.find((r) => r.id === 'browser').cells;
    assert.match(blocked[6], /Bloqueada/);
    assert.match(blocked[4], /^0/);
    const page = await (
      await request(root + '?consumo=1', { headers: { Cookie: admin } }, now)
    ).text();
    assert.match(page, /id="seccion-6" open/);
    assert.match(page, /Consumo de API/);
    assert.match(page, /Total facturado/);
    const script = await (
      await request('/administracion-plataforma.js', { headers: { Cookie: admin } }, now)
    ).text();
    assert.match(script, /setInterval\(refreshApi,15000\)/);
    assert.match(script, /textContent=item.cells\[i\]/);
    const cross = await request(
      root + '?api-consumo=1',
      { headers: { Cookie: admin, 'Sec-Fetch-Site': 'cross-site' } },
      now,
    );
    assert.equal(cross.status, 403);
    const save = (Cookie, budget, Origin = origin) =>
      request(
        root,
        {
          method: 'POST',
          headers: { Cookie, Origin },
          body: new URLSearchParams({ action: 'set-api-budget', budget }),
        },
        now,
      );
    assert.equal((await save(merchant, '50')).status, 403);
    assert.equal((await save(admin, '50', 'https://other.example')).status, 403);
    assert.equal((await save(admin, '-1')).status, 422);
    assert.equal((await save(admin, '50')).status, 303);
    assert.equal(
      raw.prepare('SELECT monthly_cents FROM platform_api_budget').get().monthly_cents,
      5000,
    );
    assert.equal(
      raw
        .prepare(
          "SELECT count(*) AS n FROM platform_audit WHERE action='Presupuesto de API actualizado'",
        )
        .get().n,
      1,
    );
    const spend = new D1ApiSpend(env.DB);
    let calls = 0;
    await executeMeteredApi(spend, 'browser', 20_000_000, now, async () => ++calls);
    await executeMeteredApi(spend, 'translation', 30_000_000, now, async () => ++calls);
    await assert.rejects(
      executeMeteredApi(spend, 'maps', 1, now, async () => ++calls),
      ApiSpendLimit,
    );
    assert.equal(calls, 2);
    const full = await (await read(admin)).json();
    assert.match(full.spendSummary, /Gasto adicional bloqueado/);
    assert.match(full.spendSummary, /50[,.]00/);
    assert.equal((await save(admin, '0')).status, 303);
    await executeMeteredApi(spend, 'browser', 0, now, async () => ++calls);
    await assert.rejects(
      executeMeteredApi(spend, 'translation', null, now, async () => ++calls),
      ApiSpendLimit,
    );
    assert.equal(calls, 3);
  } finally {
    raw.close();
  }
});

test('la reserva de gasto global comparte proveedores, limita carreras y reinicia al mes UTC siguiente', async () => {
  const { raw, env } = setup();
  try {
    const spend = new D1ApiSpend(env.DB);
    const now = Date.UTC(2026, 11, 23);
    assert.equal(await spend.reserve('browser', 1, now), false);
    raw.prepare('UPDATE platform_api_budget SET monthly_cents=100').run();
    const reservations = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        spend.reserve(i % 2 ? 'browser' : 'translation', 250_000, now),
      ),
    );
    assert.equal(reservations.filter(Boolean).length, 4);
    assert.equal(
      raw.prepare('SELECT SUM(reserved_micros) AS n FROM platform_api_spend').get().n,
      1_000_000,
    );
    assert.equal(await spend.reserve('maps', 1, now), false);
    const next = Date.UTC(2027, 0, 1);
    assert.equal(await spend.reserve('translation', 1_000_000, next), true);
    assert.equal(await spend.reserve('browser', 1, next), false);
    const calls = () => {
      throw new Error('network uncertain');
    };
    raw.prepare('UPDATE platform_api_budget SET monthly_cents=200').run();
    await assert.rejects(
      executeMeteredApi(spend, 'maps', 1_000_000, next, async () => calls()),
      /network uncertain/,
    );
    assert.equal(await spend.reserve('maps', 1, next), false);
  } finally {
    raw.close();
  }
});
