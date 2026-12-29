import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, origin, owner } from './shop-fixture.mjs';

async function login(request, subject, email, customer = false) {
  const first = await request('/auth/google' + (customer ? '?modo=cliente' : ''));
  const state = new URL(first.headers.get('Location')).searchParams.get('state');
  const response = await request(
    '/auth/google/callback?code=fixture&state=' + state,
    { headers: { Cookie: first.headers.getSetCookie()[0].split(';')[0] } },
    1_000_000,
    async () => ({ subject, email }),
  );
  assert.equal(response.status, 303);
  return response.headers.getSetCookie().at(-1).split(';')[0];
}
test('directorio: permisos, categorías, reparto distante, privacidad de ubicación y sesión existente', async () => {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = 'admin@example.com';
  try {
    raw.exec(
      "INSERT INTO stores(slug,name) VALUES ('electronica','Electrónica lejana'),('oculta','Oculta')",
    );
    raw.exec("UPDATE stores SET platform_trashed_at=1 WHERE slug='oculta'");
    raw.exec(
      "INSERT INTO stores(slug,name) VALUES ('radio-cerca','Dentro de 50'),('radio-lejos','Fuera de 50'); INSERT INTO store_operating_settings(store_slug,latitude,longitude) VALUES ('radio-cerca',41.57,1.1117),('radio-lejos',41.80,1.1117)",
    );
    raw.exec(
      "INSERT INTO store_operating_settings(store_slug,address,latitude,longitude,home_delivery,radius_km,directory_category,directory_locality) VALUES ('noctiva','Centro privado',41.1489,1.1117,1,1,'Fermentos','Reus 43201'),('electronica','Otro centro privado',40.0,-3.0,1,500,'Electrónica','Madrid')",
    );
    const order = raw.prepare(
      'INSERT INTO customer_orders(id,store_slug,customer_subject,created_at,total_cents,merchant_trashed_at) VALUES (?,?,?,?,450,?)',
    );
    // The test clock is 1 January 1970, after Madrid midnight at 23:00 UTC.
    order.run('owned', 'noctiva', 'fixture', 900_000, null);
    order.run('before-midnight', 'noctiva', 'fixture', -3_600_001, null);
    order.run('trashed', 'noctiva', 'fixture', 900_000, 950_000);
    order.run('other-store', 'electronica', 'fixture', 900_000, null);
    const merchant = await login(request, 'owner-directory', owner),
      admin = await login(request, 'admin-directory', 'admin@example.com'),
      client = await login(request, 'cliente-directory', 'cliente@example.com', true);
    const get = async (path, cookie) => request(path, { headers: { Cookie: cookie } });
    // The authenticated modes must not take over the platform homepage.
    assert.equal(await get('/', merchant), null);
    assert.equal(await get('/', client), null);
    const mine = await (await get('/mis-tiendas', merchant)).text();
    assert.doesNotMatch(mine, />Modo tienda</i);
    assert.match(mine, /data-directory-store="noctiva"/);
    assert.doesNotMatch(mine, /data-directory-store="electronica"/);
    assert.match(mine, /data-directory-query/);
    assert.match(mine, />1 pedido<\/span>/);
    assert.match(mine, /<b>1<\/b><small>Pedidos hoy/);
    const all = await (await get('/mis-tiendas', admin)).text();
    assert.match(all, /data-directory-store="electronica"/);
    assert.match(all, /data-directory-query/);
    assert.doesNotMatch(all, /data-directory-store="oculta"/);
    assert.match(all, /<b>2<\/b><small>Pedidos hoy/);
    order.run('CLIENT-001', 'noctiva', 'cliente-directory', 950_000, null);
    order.run('PRIVATE-001', 'noctiva', 'otro-usuario', 950_000, null);
    const history = await (await get('/comprar?vista=pedidos', client)).text();
    assert.match(history, /Mis pedidos/);
    assert.match(history, /CLIENT-0/);
    assert.doesNotMatch(history, /PRIVATE-|otro-usuario|cliente-directory/);
    assert.match(
      (await get('/comprar?vista=pedidos', '')).headers.get('Location'),
      /^\/auth\/google\?modo=cliente$/,
    );
    const list = await (await get('/comprar', client)).text();
    assert.match(list, /Electrónica/);
    assert.doesNotMatch(list, /Centro privado|41\.1489|1\.1117/);
    const post = () =>
      request('/comprar', {
        method: 'POST',
        headers: { Cookie: client, Origin: origin },
        body: new URLSearchParams({ lat: '41.1489', lng: '1.1117' }),
      });
    const geo = await post();
    assert.equal(geo.status, 200);
    const distances = await geo.json();
    assert.equal(distances.find((d) => d.slug === 'noctiva').km, 0);
    assert.equal(distances.find((d) => d.slug === 'noctiva').searchRadius, 0);
    assert.equal(distances.find((d) => d.slug === 'radio-cerca').searchRadius, 50);
    assert.equal(distances.find((d) => d.slug === 'radio-lejos').searchRadius, null);
    assert.match(list, /type="range" min="0" max="13" step="1"/);
    const remote = distances.find((d) => d.slug === 'electronica');
    assert.ok(remote.km > 300 && remote.km < 500);
    assert.equal(remote.within, true);
    assert.equal(remote.searchRadius, null);
    assert.ok(distances.every((d) => !('latitude' in d) && !('longitude' in d)));
    const bad = await request('/comprar', {
      method: 'POST',
      headers: { Cookie: client, Origin: 'https://otro.example' },
      body: new URLSearchParams({ lat: '0', lng: '0' }),
    });
    assert.equal(bad.status, 403);
    for (let i = 0; i < 4; i++) assert.equal((await post()).status, 200);
    assert.equal((await post()).status, 429);
  } finally {
    raw.close();
  }
});

test('la ciudad y el código postal son centros de radio distintos de la ubicación GPS', async () => {
  const { request, raw } = setup();
  try {
    raw.exec(
      "INSERT INTO stores(slug,name) VALUES ('tarragona-fixture','Comercio ficticio'); INSERT INTO store_operating_settings(store_slug,latitude,longitude,directory_locality) VALUES ('tarragona-fixture',41.11845,1.24861,'Tarragona'),('noctiva',41.1489,1.1117,'Reus')",
    );
    const cookie = await login(request, 'place-test', 'place@example.test', true);
    const post = (body, from = origin) =>
      request('/comprar', {
        method: 'POST',
        headers: { Cookie: cookie, Origin: from },
        body: new URLSearchParams(body),
      });
    const city = await (await post({ locality: 'Tarragona' })).json();
    assert.equal(city.place, 'Tarragona');
    assert.equal(city.distances.find((d) => d.slug === 'tarragona-fixture').km, 0);
    assert.ok(city.distances.find((d) => d.slug === 'noctiva').km > 10);
    assert.ok(city.distances.every((d) => !('latitude' in d) && !('longitude' in d)));
    const postal = await (await post({ locality: '43001' })).json();
    assert.match(postal.place, /43001/);
    assert.ok(postal.distances.find((d) => d.slug === 'tarragona-fixture').km < 1);
    const ambiguous = await (await post({ locality: 'Vilaseca' })).json();
    assert.ok(ambiguous.places.some((p) => p.label.includes('Tarragona')));
    assert.ok(ambiguous.places.some((p) => p.label.includes('Ourense')));
    const refined = await (await post({ locality: 'Vila-Seca, Tarragona' })).json();
    assert.match(refined.place, /Tarragona/);
    const unknown = await (await post({ locality: 'constructor' })).json();
    assert.deepEqual(unknown.places, []);
    assert.equal((await post({ locality: 'Tarragona', lat: '0', lng: '0' })).status, 400);
    assert.equal((await post({ locality: 'Tarragona' }, 'https://otro.example')).status, 403);
  } finally {
    raw.close();
  }
});

test('locality search preserves internal commas, bilingual aliases and all postcode results', async () => {
  const { request, raw } = setup();
  try {
    const cookie = await login(request, 'place-alias', 'alias@example.test', true);
    let at = 1_000_000;
    const post = async (locality) => {
      const response = await request(
        '/comprar',
        {
          method: 'POST',
          headers: { Cookie: cookie, Origin: origin },
          body: new URLSearchParams({ locality }),
        },
        at,
      );
      at += 65000;
      assert.equal(response.status, 200, locality);
      return response.json();
    };
    for (const locality of [
      'Pamplona/Iruña',
      'Pamplona',
      'Iruña',
      "Escala, L'",
      "Escala, L', Girona",
    ]) {
      const result = await post(locality);
      assert.ok(result.place || result.places?.length, locality);
    }
    raw.exec(`INSERT INTO stores(slug,name) VALUES ('ribera-fixture','Ribera'),('pazos-fixture','Pazos');
      INSERT INTO store_operating_settings(store_slug,latitude,longitude) VALUES
      ('ribera-fixture',37.4034,-4.7845),('pazos-fixture',42.3998,-8.1502)`);
    for (const [query, slug] of [
      ['Ribera Baja, Córdoba', 'ribera-fixture'],
      ['Pazos, Ourense', 'pazos-fixture'],
    ]) {
      const result = await post(query);
      assert.equal(result.distances.find((d) => d.slug === slug).km, 0, query);
    }
    const literal = await post('Ribera Baja (Cordoba)');
    assert.ok(literal.distances.find((d) => d.slug === 'ribera-fixture').km > 10);
    const many = await post('01129, Álava');
    assert.equal(many.truncated, false);
    assert.ok(many.places.some((p) => p.label.includes('Korres')));
  } finally {
    raw.close();
  }
});
