import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './shop-fixture.mjs';

test('Mis tiendas presenta el estado calculado sin confundir horarios desconocidos y cierre', async () => {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = 'admin@example.com';
  try {
    raw.exec(
      "INSERT INTO stores(slug,name) VALUES ('open-demo','Abierta demo'),('closed-demo','Cerrada demo'),('unknown-demo','Sin horario demo')",
    );
    const add = raw.prepare(
      'INSERT INTO store_operating_settings(store_slug,hours_json) VALUES (?,?)',
    );
    const days = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
    const schedule = (closed) =>
      JSON.stringify(
        Object.fromEntries(
          days.map((day) => [
            day,
            { closed, first: closed ? null : { start: '00:00', end: '23:59' }, second: null },
          ]),
        ),
      );
    add.run('open-demo', schedule(false));
    add.run('closed-demo', schedule(true));
    add.run('unknown-demo', '{}');
    const login = await request('/auth/google');
    const state = new URL(login.headers.get('Location')).searchParams.get('state');
    const signed = await request(
      '/auth/google/callback?code=fixture&state=' + state,
      { headers: { Cookie: login.headers.getSetCookie()[0].split(';')[0] } },
      1_000_000,
      async () => ({ subject: 'status-admin', email: 'admin@example.com' }),
    );
    assert.equal(signed.status, 303);
    const cookie = signed.headers.getSetCookie().at(-1).split(';')[0];
    const page = await (await request('/mis-tiendas', { headers: { Cookie: cookie } })).text();
    const row = (slug) =>
      page.match(
        new RegExp('<li[^>]*data-directory-store="' + slug + '"[^>]*>[\\s\\S]*?<\\/li>'),
      )?.[0];
    for (const [slug, expected, label] of [
      ['open-demo', 'open', 'Abierta ahora'],
      ['closed-demo', 'closed', 'Cerrada'],
      ['unknown-demo', 'unknown', 'Sin horario'],
    ]) {
      assert.match(
        row(slug),
        new RegExp('class="ml-pill" data-state="' + expected + '">' + label + '<'),
      );
      assert.equal((row(slug).match(/data-state="/g) || []).length, 1);
      assert.match(row(slug), /class="ml-enter"/);
      assert.match(row(slug), /class="ml-more"/);
    }
    assert.match(page, /<b>1<\/b><small>Abiertas ahora/);
    assert.match(page, /data-directory-query/);
    assert.match(page, /data-directory-category/);
    assert.match(page, /data-directory-pages/);
  } finally {
    raw.close();
  }
});
