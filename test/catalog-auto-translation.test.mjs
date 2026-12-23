import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, origin, owner, productForm } from './shop-fixture.mjs';
import worker, {
  runCatalogTranslationJobs,
  FakeCatalogTranslator,
  GoogleCatalogTranslator,
  configuredCatalogTranslator,
  TranslationFailure,
} from '../dist/server/index.js';

async function login(request, customer = false, subject = 'auto-owner') {
  const start = await request('/auth/google' + (customer ? '?modo=cliente' : ''));
  const r = await request(
    '/auth/google/callback?code=fixture&state=' +
      new URL(start.headers.get('Location')).searchParams.get('state'),
    { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
    1_000_000,
    async () => ({ subject, email: customer ? 'client@example.com' : owner }),
  );
  assert.equal(r.status, 303);
  return r.headers.getSetCookie().at(-1).split(';')[0];
}
const formHeaders = (Cookie) => ({
  Cookie,
  Origin: origin,
  'Content-Type': 'application/x-www-form-urlencoded',
});
const enable = (request, signed, extra = {}) =>
  request('/tiendas/noctiva/traducciones', {
    method: 'POST',
    headers: formHeaders(signed),
    body: new URLSearchParams({
      accion: 'guardar',
      enabled: '1',
      source_language: 'es',
      protected_terms: 'Marca Fiesta',
      ...extra,
    }),
  });
async function drain(db, provider, now = 1_000_000) {
  for (let i = 0; i < 30; i++) {
    const result = await runCatalogTranslationJobs(db, provider, now, 'noctiva');
    if (!result.attempted && !result.processed) break;
  }
}
test('automatic catalog translations queue saved/edited products, cache unchanged text, retain manual and do not call provider on reads', async () => {
  const { request, raw, env } = setup();
  const provider = new FakeCatalogTranslator();
  try {
    const signed = await login(request);
    const client = await login(request, true, 'auto-client');
    const product = productForm({
      name: 'Marca Fiesta sopa',
      description: 'Crema vegetal',
      ingredients: 'Leche original',
      quantity: '250',
      unit: 'g',
      price: '3,50',
    });
    let r = await request('/tiendas/noctiva/productos/nuevo', {
      method: 'POST',
      headers: { Cookie: signed, Origin: origin },
      body: product,
    });
    assert.equal(r.status, 303);
    const id = raw.prepare("SELECT id FROM store_products WHERE name='Marca Fiesta sopa'").get().id;
    const detail = '/comprar/noctiva/productos/' + id;
    raw.exec(
      "UPDATE store_products SET sale_units=3,stock_units=3,catalog_visible=1 WHERE name='Marca Fiesta sopa'",
    );
    raw.exec(
      "INSERT INTO store_extras(store_slug,id,name,label,price_cents) VALUES('noctiva','_new','Salsa fresca','Salsa',20)",
    );
    await drain(env.DB, provider);
    assert.equal(provider.calls.length, 0);
    r = await enable(request, signed);
    assert.equal(r.status, 303);
    await drain(env.DB, provider);
    let count = provider.calls.length;
    assert.equal(count, 25);
    assert.ok(provider.calls.some((c) => c.text.includes('__PP_KEEP_')));
    assert.ok(provider.calls.every((c) => !c.text.includes('Marca Fiesta')));
    let content = await (await request(detail, { headers: { Cookie: client } })).text();
    assert.match(content, /\[en\] Marca Fiesta sopa/);
    assert.match(content, /\[en\] Crema vegetal/);
    assert.match(content, /\[en\] Leche original/);
    assert.match(content, /Original: Leche original/);
    assert.match(content, /\[en\] Salsa/);
    await drain(env.DB, provider);
    assert.equal(provider.calls.length, count);
    let original = {
      name: 'Marca Fiesta sopa',
      description: 'Crema vegetal',
      ingredients: 'Leche original',
    };
    const manual = '/tiendas/noctiva/productos/' + id + '/traducciones?idioma=en';
    r = await request(manual, {
      method: 'POST',
      headers: formHeaders(signed),
      body: new URLSearchParams({
        source: JSON.stringify(original),
        reviewed: '1',
        name: '',
        description: 'Manual reviewed',
        ingredients: '',
      }),
    });
    assert.equal(r.status, 303);
    content = await (await request(detail, { headers: { Cookie: client } })).text();
    assert.match(content, /Manual reviewed/);
    // Browser path for changing only description, with existing exact originals.
    r = await request('/tiendas/noctiva/productos/' + id + '/editar', {
      method: 'POST',
      headers: { Cookie: signed, Origin: origin },
      body: productForm({
        name: original.name,
        description: 'Crema nueva',
        ingredients: original.ingredients,
        quantity: '250',
        unit: 'g',
        price: '3,50',
      }),
    });
    assert.equal(r.status, 303);
    content = await (await request(detail, { headers: { Cookie: client } })).text();
    assert.doesNotMatch(content, /Manual reviewed/);
    assert.match(content, /Crema nueva/);
    await drain(env.DB, provider);
    assert.equal(provider.calls.length, count + 5);
    count = provider.calls.length;
    content = await (await request(detail, { headers: { Cookie: client } })).text();
    assert.match(content, /\[en\] Crema nueva/);
    assert.match(
      await (await request(manual, { headers: { Cookie: signed } })).text(),
      /manual anterior desactualizada/,
    );
    assert.equal(
      raw.prepare('SELECT name,price_cents FROM store_products WHERE id=?').get(id).name,
      original.name,
    );
    assert.equal(
      raw.prepare('SELECT price_cents FROM store_products WHERE id=?').get(id).price_cents,
      350,
    );
    assert.match(
      raw
        .prepare("SELECT data FROM store_catalog_translations WHERE entity_id=? AND language='en'")
        .get(id).data,
      /Manual reviewed/,
    );
    // Reverting source can reuse the per-shop hash cache, without a provider call.
    raw.prepare("UPDATE store_products SET description='Crema vegetal' WHERE id=?").run(id);
    await drain(env.DB, provider);
    assert.equal(provider.calls.length, count);
    assert.ok(configuredCatalogTranslator({ GOOGLE_TRANSLATION_API_KEY: 'fake' }) === null);
    const scheduled = [];
    worker.scheduled({}, env, { waitUntil: (p) => scheduled.push(p) });
    assert.equal(scheduled.length, 0);
    r = await enable(request, signed, { enabled: '' });
    assert.equal(r.status, 303);
    raw
      .prepare("UPDATE store_products SET description='Nuevo sin consentimiento' WHERE id=?")
      .run(id);
    await drain(env.DB, provider);
    assert.equal(provider.calls.length, count);
  } finally {
    raw.close();
  }
});
test('concurrency, uncertainty and budget do not repeatedly call or block catalogue saves', async () => {
  const { request, raw, env } = setup();
  const provider = new FakeCatalogTranslator();
  try {
    const signed = await login(request);
    assert.equal((await enable(request, signed)).status, 303);
    const id = crypto.randomUUID();
    raw
      .prepare(
        "INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at) VALUES(?,'noctiva','Nueva sopa','Nueva crema',350,1)",
      )
      .run(id);
    await Promise.all([
      runCatalogTranslationJobs(env.DB, provider, 1_000_000),
      runCatalogTranslationJobs(env.DB, provider, 1_000_000),
    ]);
    assert.equal(provider.calls.length, 5);
    await drain(env.DB, provider);
    assert.equal(provider.calls.length, 10);
    raw.prepare("UPDATE store_products SET description='Cambio dudoso' WHERE id=?").run(id);
    let calls = 0;
    const uncertain = {
      async translate() {
        calls++;
        throw new TranslationFailure('uncertain');
      },
    };
    await drain(env.DB, uncertain);
    assert.equal(calls, 5);
    await drain(env.DB, uncertain);
    assert.equal(calls, 5);
    assert.equal(
      raw
        .prepare("SELECT count(*) n FROM store_catalog_translation_jobs WHERE status='failed'")
        .get().n,
      5,
    );
    // Authorizing retry is explicit, and monthly limits remain enforced.
    raw.exec(
      "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<25) INSERT INTO store_catalog_translation_usage(attempt,store_slug,period,characters,created_at) SELECT 'fixture'||i,'noctiva',0,4000,1000000 FROM n",
    );
    const retry = await request('/tiendas/noctiva/traducciones', {
      method: 'POST',
      headers: formHeaders(signed),
      body: new URLSearchParams({ accion: 'reintentar', confirm_retry: '1' }),
    });
    assert.equal(retry.status, 303);
    await drain(env.DB, provider);
    assert.equal(provider.calls.length, 10);
    assert.equal(
      raw
        .prepare("SELECT count(*) n FROM store_catalog_translation_jobs WHERE reason='budget'")
        .get().n,
      5,
    );
  } finally {
    raw.close();
  }
});
test('Google NMT adapter uses a fixed endpoint and credential header and no actual external requests in tests', async () => {
  let called = 0;
  const adapter = new GoogleCatalogTranslator('fixture-key', async (url, options) => {
    called++;
    assert.equal(url, 'https://translation.googleapis.com/language/translate/v2');
    assert.equal(options.headers['X-Goog-Api-Key'], 'fixture-key');
    assert.equal(options.redirect, 'error');
    assert.deepEqual(JSON.parse(options.body), {
      q: ['Texto'],
      source: 'es',
      target: 'en',
      format: 'text',
      model: 'nmt',
    });
    return new Response(JSON.stringify({ data: { translations: [{ translatedText: 'Text' }] } }), {
      status: 200,
    });
  });
  assert.equal(await adapter.translate({ text: 'Texto', source: 'es', target: 'en' }), 'Text');
  assert.equal(called, 1);
});
