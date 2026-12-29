import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, origin, owner } from './shop-fixture.mjs';

async function login(request, email, subject) {
  const start = await request('/auth/google');
  const end = await request(
    '/auth/google/callback?code=fixture&state=' +
      new URL(start.headers.get('Location')).searchParams.get('state'),
    { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
    1_000_000,
    async () => ({ email, subject }),
  );
  return end.headers.getSetCookie().at(-1).split(';')[0];
}
function sampleWav() {
  const buffer = new ArrayBuffer(364),
    v = new DataView(buffer);
  for (const [offset, text] of [
    [0, 'RIFF'],
    [8, 'WAVE'],
    [12, 'fmt '],
    [36, 'data'],
  ])
    for (let i = 0; i < text.length; i++) v.setUint8(offset + i, text.charCodeAt(i));
  for (const [offset, n] of [
    [4, 356],
    [16, 16],
    [24, 16000],
    [28, 32000],
    [40, 320],
  ])
    v.setUint32(offset, n, true);
  for (const [offset, n] of [
    [20, 1],
    [22, 1],
    [32, 2],
    [34, 16],
  ])
    v.setUint16(offset, n, true);
  return buffer;
}
test('solicitudes privadas: autorización, texto escapado, estados y transcripción desactivada', async () => {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = owner;
  try {
    const admin = await login(request, owner, 'improvement-admin');
    raw.exec(
      "INSERT INTO stores(slug,name) VALUES('private-shop','Tienda privada'); INSERT INTO store_memberships(store_slug,google_subject,access_role) VALUES('private-shop','improvement-owner','owner')",
    );
    const merchant = await login(request, 'merchant@example.com', 'improvement-owner');
    const target = '/tiendas/private-shop/diseno',
      payload = {
        id: 'element-amount',
        type: 'input',
        label: 'Importe',
        text: '<script>Debe ser mayor que cero</script>',
      };
    const post = (path, cookie, value, requestOrigin = origin) =>
      request(path, {
        method: 'POST',
        headers: { Cookie: cookie, Origin: requestOrigin, 'Content-Type': 'application/json' },
        body: JSON.stringify(value),
      });
    assert.equal((await post(target + '/solicitud', '', '', origin)).status, 401);
    assert.equal(
      (await post(target + '/solicitud', merchant, payload, 'https://other.example')).status,
      403,
    );
    assert.equal((await post('/tiendas/noctiva/diseno/solicitud', merchant, payload)).status, 403);
    assert.equal(
      (await post(target + '/solicitud', merchant, { ...payload, type: 'text' })).status,
      422,
    );
    const created = await post(target + '/solicitud', merchant, payload);
    assert.equal(created.status, 201);
    const id = (await created.json()).id;
    assert.equal(
      raw.prepare('SELECT status,request_text FROM design_improvement_requests WHERE id=?').get(id)
        .status,
      'pending',
    );
    assert.equal(
      (await request('/mis-tiendas/pide-paga?solicitudes=1', { headers: { Cookie: merchant } }))
        .status,
      403,
    );
    const page = await request('/mis-tiendas/pide-paga?solicitudes=1', {
      headers: { Cookie: admin },
    });
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /id="seccion-7" open/);
    assert.match(html, /&lt;script&gt;Debe ser mayor que cero&lt;\/script&gt;/);
    assert.doesNotMatch(html, /<script>Debe ser mayor/);
    const status = (cookie, value) =>
      request('/mis-tiendas/pide-paga', {
        method: 'POST',
        headers: { Cookie: cookie, Origin: origin },
        body: new URLSearchParams({ action: 'improvement-status', request: id, status: value }),
      });
    assert.equal((await status(merchant, 'review')).status, 403);
    assert.equal((await status(admin, 'invalid')).status, 422);
    assert.equal((await status(admin, 'review')).status, 303);
    assert.equal((await status(admin, 'resolved')).status, 303);
    assert.equal(
      raw.prepare('SELECT status FROM design_improvement_requests WHERE id=?').get(id).status,
      'resolved',
    );
    const transcribe = (cookie, consent, path = target) =>
      request(path + '/transcribir', {
        method: 'POST',
        headers: {
          Cookie: cookie,
          Origin: origin,
          'Content-Type': 'audio/wav',
          ...(consent ? { 'X-Voice-Consent': '1' } : {}),
        },
        body: sampleWav(),
      });
    assert.equal((await transcribe(merchant, false)).status, 415);
    assert.equal((await transcribe(merchant, true, '/tiendas/noctiva/diseno')).status, 403);
    const offline = await transcribe(merchant, true);
    assert.equal(offline.status, 503);
    assert.equal((await offline.json()).code, 'not-configured');
    assert.equal(raw.prepare('SELECT count(*) n FROM design_improvement_requests').get().n, 1);
    assert.equal(
      raw
        .prepare(
          "SELECT count(*) n FROM pragma_table_info('design_improvement_requests') WHERE name LIKE '%audio%'",
        )
        .get().n,
      0,
    );
  } finally {
    raw.close();
  }
});
