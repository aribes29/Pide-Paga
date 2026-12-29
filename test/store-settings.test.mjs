import { createHash } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { origin, owner, setup } from './shop-fixture.mjs';

const settingsPath = '/tiendas/noctiva?vista=ajustes',
  postPath = '/tiendas/noctiva/ajustes';
async function merchantLogin(request, subject, email) {
  const start = await request('/auth/google');
  const state = new URL(start.headers.get('Location')).searchParams.get('state');
  const result = await request(
    '/auth/google/callback?code=fixture&state=' + state,
    { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
    1_000_000,
    async () => ({ subject, email }),
  );
  assert.equal(result.status, 303);
  return result.headers.getSetCookie().at(-1).split(';')[0];
}
function sample(overrides = {}) {
  return new URLSearchParams({
    ...Object.fromEntries(
      ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((day) => [
        'hours_' + day + '_mode',
        'closed',
      ]),
    ),
    address: 'Carrer de prova 12, Reus',
    latitude: '41,1498',
    longitude: '1.1055',
    home_delivery: '1',
    radius_km: '6',
    hours_mon_mode: 'open',
    hours_mon_first_start: '09:00',
    hours_mon_first_end: '14:30',
    hours_mon_second_start: '17:00',
    hours_mon_second_end: '20:00',
    ...overrides,
  });
}
test('el titular guarda y lee ubicación, radio y horario de su tienda; no se mezclan tiendas', async () => {
  const { request, raw } = setup();
  try {
    raw.exec("INSERT INTO stores(slug,name) VALUES ('otra','Otra tienda')");
    const Cookie = await merchantLogin(request, 'owner-fixture', owner);
    const post = (path, body, from = origin) =>
      request(path, { method: 'POST', headers: { Cookie, Origin: from }, body });
    const old = await request(settingsPath, { headers: { Cookie } });
    assert.equal(old.status, 200);
    assert.match(await old.text(), /Reparto a domicilio.*Horario semanal/s);
    assert.equal((await post(postPath, sample({ latitude: '' }))).status, 422);
    assert.equal((await post(postPath, sample({ address: '' }))).status, 422);
    assert.equal((await post(postPath, sample({ radius_km: '501' }))).status, 422);
    assert.equal((await post(postPath, sample({ hours_mon_second_start: '13:00' }))).status, 422);
    assert.equal((await post(postPath, sample(), 'https://fuera.invalid')).status, 403);
    assert.equal((await post('/tiendas/otra/ajustes', sample())).status, 404);
    assert.equal(
      (await request(postPath, { method: 'POST', headers: { Origin: origin }, body: sample() }))
        .status,
      401,
    );
    const invalid = sample({ shipping_cents: '-1,50' });
    const issue = await post(postPath, invalid);
    assert.equal(issue.status, 422);
    assert.match(await issue.text(), /value="-1,50"/);
    const noMethods = sample({ pickup_enabled: '0' });
    noMethods.delete('home_delivery');
    assert.equal((await post(postPath, noMethods)).status, 422);
    const saved = await post(
      postPath,
      sample({
        shipping_cents: '2,90',
        free_shipping_cents: '35',
        minimum_order_cents: '12',
        lead_hours: '24',
      }),
    );
    assert.equal(saved.headers.get('Location'), settingsPath + '&guardado=1');
    const page = await (
      await request(saved.headers.get('Location'), { headers: { Cookie } })
    ).text();
    assert.match(page, /Ajustes guardados.*Carrer de prova 12/s);
    const row = raw.prepare('SELECT * FROM store_operating_settings').get();
    assert.equal(row.store_slug, 'noctiva');
    assert.equal(row.home_delivery, 1);
    assert.equal(row.latitude, 41.1498);
    assert.equal(row.longitude, 1.1055);
    assert.equal(row.radius_km, 6);
    assert.deepEqual(
      [row.shipping_cents, row.free_shipping_cents, row.minimum_order_cents, row.lead_hours],
      [290, 3500, 1200, 24],
    );
    const preview = page.slice(page.indexOf('class="settings-preview"'));
    assert.doesNotMatch(preview, /Carrer de prova 12/);
    assert.deepEqual(JSON.parse(row.hours_json).mon.second, { start: '17:00', end: '20:00' });
    assert.equal(
      (
        await post(
          postPath,
          sample({
            shipping_cents: '2,90',
            free_shipping_cents: '35',
            minimum_order_cents: '12',
            lead_hours: '24',
          }),
        )
      ).status,
      303,
    );
    assert.deepEqual(
      JSON.parse(
        raw
          .prepare("SELECT hours_json FROM store_operating_settings WHERE store_slug='noctiva'")
          .get().hours_json,
      ),
      JSON.parse(row.hours_json),
    );
    const disabled = sample();
    disabled.delete('home_delivery');
    assert.equal((await post(postPath, disabled)).status, 303);
    assert.equal(
      raw.prepare('SELECT home_delivery FROM store_operating_settings').get().home_delivery,
      0,
    );
  } finally {
    raw.close();
  }
});
test('Google Maps está acotado al encargado y no abre permisos externos en el panel', async () => {
  const { request, raw, env } = setup();
  try {
    const Cookie = await merchantLogin(request, 'owner-fixture', owner);
    assert.equal((await request('/mapa-ajustes')).status, 404);
    assert.doesNotMatch(
      await (await request(settingsPath, { headers: { Cookie } })).text(),
      /Cargar Google Maps/,
    );
    env.GOOGLE_MAPS_BROWSER_KEY = 'fixture-placeholder-not-a-key';
    const panel = await request(settingsPath, { headers: { Cookie } });
    assert.match(panel.headers.get('Content-Security-Policy'), /script-src 'self';/);
    assert.doesNotMatch(panel.headers.get('Content-Security-Policy'), /googleapis/);
    assert.match(await panel.text(), /Cargar Google Maps/);
    assert.equal((await request('/mapa-ajustes?tienda=noctiva')).status, 401);
    raw.exec("INSERT INTO store_memberships VALUES ('noctiva','staff-settings','staff')");
    const staff = await merchantLogin(request, 'staff-settings', 'staff-settings@gmail.com');
    assert.equal((await request(settingsPath, { headers: { Cookie: staff } })).status, 403);
    assert.equal(
      (
        await request(postPath, {
          method: 'POST',
          headers: { Cookie: staff, Origin: origin },
          body: sample(),
        })
      ).status,
      403,
    );
    assert.equal(
      (await request('/mapa-ajustes?tienda=noctiva', { headers: { Cookie: staff } })).status,
      403,
    );
    const iframe = await request('/mapa-ajustes?tienda=noctiva', { headers: { Cookie } });
    assert.equal(iframe.status, 200);
    assert.match(iframe.headers.get('Content-Security-Policy'), /sandbox allow-scripts;/);
    assert.doesNotMatch(iframe.headers.get('Content-Security-Policy'), /allow-same-origin/);
    const html = await iframe.text();
    assert.match(html, /data-google-map="fixture-placeholder-not-a-key"/);
    assert.doesNotMatch(html, /src="\/mapa-ajustes\.js"/);
    const bootstrap = html.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1];
    assert.ok(bootstrap);
    const digest = createHash('sha256').update(bootstrap).digest('base64');
    const scripts = iframe.headers
      .get('Content-Security-Policy')
      .split(';')
      .find((d) => d.trim().startsWith('script-src'));
    assert.ok(scripts.includes("'sha256-" + digest + "'"));
    assert.doesNotMatch(scripts, /unsafe-inline|unsafe-eval/);
  } finally {
    raw.close();
  }
});

test('cada error de Ajustes devuelve el identificador de su campo, sin guardar', async () => {
  const { request, raw } = setup();
  try {
    const Cookie = await merchantLogin(request, 'owner-fixture', owner);
    const baseline = raw
      .prepare("SELECT * FROM store_operating_settings WHERE store_slug='noctiva'")
      .get();
    const cases = [
      ['address', { address: '' }],
      ['latitude', { latitude: '91' }],
      ['longitude', { longitude: '181' }],
      ['radius_km', { radius_km: '999' }],
      ['shipping_cents', { shipping_cents: '-1' }],
      ['free_shipping_cents', { free_shipping_cents: '1.999' }],
      ['minimum_order_cents', { minimum_order_cents: 'abc' }],
      ['lead_hours', { lead_hours: '25' }],
      ['directory_category', { directory_category: 'not-a-category' }],
      ['directory_locality', { directory_locality: 'x'.repeat(101) }],
      ['hours_mon_first_start', { hours_mon_first_start: '' }],
      ['hours_mon_first_end', { hours_mon_first_end: '09:00' }],
      ['hours_mon_second_start', { hours_mon_second_start: '12:00' }],
      ['hours_mon_second_end', { hours_mon_second_end: '17:00' }],
      ['contact_phone', { contact_phone: '123' }],
      ['contact_email', { contact_email: 'user@domain' }],
      ['contact_whatsapp', { contact_whatsapp: 'abc' }],
      ['payment_method', { payment_present: '1' }],
      ['payment_phone', { payment_present: '1', payment_method: 'bizum', payment_phone: '123' }],
      ['payment_iban', { payment_present: '1', payment_method: 'transfer', payment_iban: 'ES12' }],
      ['payment_cash', { payment_present: '1', payment_method: 'cash' }],
      [
        'payment_bizum_note',
        {
          payment_present: '1',
          payment_method: 'bizum',
          payment_phone: '612345678',
          payment_bizum_note: 'x'.repeat(281),
        },
      ],
    ];
    for (const [field, values] of cases) {
      const bad = await request(postPath, {
        method: 'POST',
        headers: { Cookie, Origin: origin },
        body: sample(values),
      });
      assert.equal(bad.status, 422, field);
      assert.match(
        await bad.text(),
        new RegExp('data-settings-error-field="' + field + '"'),
        field,
      );
    }
    const fields = {
      exception_present: '1',
      exception_from: '2027-01-03',
      exception_to: '',
      exception_mode: 'open',
      exception_start: '09:00',
      exception_end: '12:00',
      exception_note: '',
    };
    for (const [field, value] of [
      ['exception_from', ''],
      ['exception_to', '2027-01-02'],
      ['exception_start', 'bad'],
      ['exception_end', '09:00'],
      ['exception_note', 'x'.repeat(101)],
    ]) {
      const bad = await request(postPath, {
        method: 'POST',
        headers: { Cookie, Origin: origin },
        body: sample({ ...fields, [field]: value }),
      });
      assert.equal(bad.status, 422, field);
      assert.match(
        await bad.text(),
        new RegExp('data-settings-error-field="' + field + '"'),
        field,
      );
    }
    assert.deepEqual(
      raw.prepare("SELECT * FROM store_operating_settings WHERE store_slug='noctiva'").get(),
      baseline,
    );
  } finally {
    raw.close();
  }
});

test('horario nocturno en Ajustes conserva antelación, rechaza solapamiento y muestra disponibilidad al cliente', async () => {
  const { request, raw } = setup();
  try {
    const Cookie = await merchantLogin(request, 'owner-hours-night', owner);
    const post = (body) =>
      request(postPath, { method: 'POST', headers: { Cookie, Origin: origin }, body });
    const night = sample({
      hours_mon_mode: 'closed',
      hours_sun_mode: 'open',
      hours_sun_first_start: '20:00',
      hours_sun_first_end: '02:00',
      lead_hours: '24',
    });
    const good = await post(night);
    assert.equal(good.status, 303);
    const baseline = raw
      .prepare(
        "SELECT hours_json,exceptions_json,lead_hours FROM store_operating_settings WHERE store_slug='noctiva'",
      )
      .get();
    assert.equal(baseline.lead_hours, 24);
    assert.deepEqual(JSON.parse(baseline.hours_json).sun.first, { start: '20:00', end: '02:00' });
    const bad = new URLSearchParams(night);
    bad.set('hours_mon_mode', 'open');
    bad.set('hours_mon_first_start', '01:45');
    bad.set('hours_mon_first_end', '09:00');
    bad.delete('hours_mon_second_start');
    bad.delete('hours_mon_second_end');
    const invalid = await post(bad);
    assert.equal(invalid.status, 422);
    assert.match(await invalid.text(), /data-settings-error-field="hours_mon_first_start"/);
    assert.deepEqual(
      raw
        .prepare(
          "SELECT hours_json,exceptions_json,lead_hours FROM store_operating_settings WHERE store_slug='noctiva'",
        )
        .get(),
      baseline,
    );
    const now = Date.parse('2026-12-28T00:30:00Z');
    const login = await request('/auth/google?modo=cliente', {}, now);
    const callback = await request(
      '/auth/google/callback?code=fixture&state=' +
        new URL(login.headers.get('Location')).searchParams.get('state'),
      { headers: { Cookie: login.headers.getSetCookie()[0].split(';')[0] } },
      now,
      async () => ({ subject: 'hours-night-customer', email: 'night-customer@example.com' }),
    );
    const customer = callback.headers.getSetCookie().at(-1).split(';')[0];
    const get = (path, time = now) => request(path, { headers: { Cookie: customer } }, time);
    const open = await get('/comprar/noctiva');
    assert.equal(open.status, 200);
    assert.match(await open.text(), /Abierto hasta las 02:00/);
    const closed = await get('/comprar/noctiva', Date.parse('2026-12-28T01:00:00Z'));
    assert.match(await closed.text(), /Cerrado ahora\. Abre/);
    const holiday = new URLSearchParams(night);
    for (const [key, value] of Object.entries({
      exception_present: '1',
      exception_from: '2026-12-28',
      exception_to: '2026-12-28',
      exception_mode: 'closed',
      exception_start: '',
      exception_end: '',
      exception_note: 'Festivo ficticio',
    }))
      holiday.set(key, value);
    assert.equal((await post(holiday)).status, 303);
    const holidayPage = await get('/comprar/noctiva');
    assert.match(await holidayPage.text(), /Cerrado ahora\. Abre/);
    assert.match(await (await get('/comprar/noctiva')).text(), /Festivo ficticio/);
  } finally {
    raw.close();
  }
});
