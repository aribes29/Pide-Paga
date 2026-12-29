import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, origin, owner } from './shop-fixture.mjs';
import { designElementsMarkup } from '../src/design-elements-view.ts';
import { validateDesign, layoutCss } from '../src/domain/store-design.ts';
async function login(request, email, subject, customer = false) {
  const start = await request('/auth/google' + (customer ? '?modo=cliente' : ''));
  const state = new URL(start.headers.get('Location')).searchParams.get('state');
  const end = await request(
    '/auth/google/callback?code=fixture&state=' + state,
    { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
    1000000,
    async () => ({ subject, email }),
  );
  return end.headers.getSetCookie().at(-1).split(';')[0];
}
const geometry = { x: 12, y: 120, width: 25, height: 48, layer: 1 };
const extra = {
  id: 'element-sample',
  type: 'button',
  label: '<script>test</script>',
  desktop: geometry,
  mobile: { ...geometry, width: 65 },
};
const layout = {
  blocks: { identity: { desktop: { x: 10, y: 15, layer: 3 }, mobile: { x: 0, y: 0, layer: 1 } } },
  elements: [extra],
  subtitle: '<Test>',
  catalogTitle: 'Nueva carta',
};
test('layout rejects arbitrary CSS and invalid ranges', () => {
  assert.ok(validateDesign(layout));
  assert.equal(validateDesign({ ...layout, blocks: { cheat: layout.blocks.identity } }), null);
  assert.equal(
    validateDesign({
      ...layout,
      blocks: {
        identity: { ...layout.blocks.identity, desktop: { x: '10%; color:red', y: 0, layer: 0 } },
      },
    }),
    null,
  );
  assert.equal(validateDesign({ ...layout, elements: [extra, extra] }), null);
  for (const invalid of [
    { ...extra, type: 'script' },
    { ...extra, label: '' },
    { ...extra, desktop: { ...geometry, width: 100 } },
    { ...extra, mobile: { ...geometry, y: 1601 } },
    { ...extra, id: '"><img src=x>' },
  ])
    assert.equal(validateDesign({ ...layout, elements: [invalid] }), null);
  for (const type of ['select', 'checkbox', 'radio', 'date']) {
    const value = validateDesign({ ...layout, elements: [{ ...extra, type }] });
    assert.ok(value);
    const markup = designElementsMarkup(value);
    assert.match(markup, /&lt;script&gt;test&lt;\/script&gt;/);
    assert.doesNotMatch(markup, /<script\b/i);
    assert.match(markup, type === 'select' ? /<select/ : new RegExp('type="' + type + '"'));
    if (type === 'radio') assert.equal((markup.match(/<input type="radio"/g) ?? []).length, 2);
  }
  const clean = validateDesign({
    ...layout,
    elements: [{ ...extra, url: 'https://example.com', onclick: 'alert(1)' }],
  });
  assert.equal(clean.elements[0].url, undefined);
  assert.match(designElementsMarkup(clean), /&lt;script&gt;test&lt;\/script&gt;/);
  assert.doesNotMatch(designElementsMarkup(clean), /<script\b|onclick|https:\/\/example/i);
  assert.match(layoutCss(layout), /translate\(10%,15px\)/);
});
test('master versions and drafts affect new shops only; store ownership, stale revision, published layout', async () => {
  const { raw, request, env } = setup();
  env.STORE_CREATOR_EMAIL = owner;
  try {
    const cookie = await login(request, owner, 'owner-design');
    const headers = { Cookie: cookie, Origin: origin };
    raw.exec(
      "INSERT INTO stores(slug,name) VALUES('before-design','Before'); INSERT INTO store_operating_settings(store_slug,directory_category) VALUES('before-design','Heladerías')",
    );
    const master = '/mis-tiendas/plantillas/noctiva';
    assert.equal((await request('/mis-tiendas/plantillas', { headers })).status, 200);
    const library = await request('/mis-tiendas?vista=plantillas', { headers });
    assert.equal(library.status, 200);
    const listing = await library.text();
    assert.match(listing, /<h1 data-i18n="Mis plantillas">Mis plantillas<\/h1>/);
    assert.equal((listing.match(/class="ml-template-card"/g) ?? []).length, 8);
    assert.doesNotMatch(listing, /merchant-directory-results|Crear tienda|Pedidos hoy/);
    const shopList = await request('/mis-tiendas', { headers });
    assert.doesNotMatch(await shopList.text(), /ml-template-card/);
    const anonymous = await request('/mis-tiendas?vista=plantillas');
    assert.equal(anonymous.status, 303);
    assert.equal(anonymous.headers.get('Location'), '/auth/google');
    raw.exec("UPDATE store_creators SET platform_admin=0 WHERE google_subject='owner-design'");
    assert.equal((await request('/mis-tiendas?vista=plantillas', { headers })).status, 403);
    assert.equal((await request('/mis-tiendas/plantillas', { headers })).status, 403);
    const ordinary = await request('/mis-tiendas', { headers });
    assert.doesNotMatch(await ordinary.text(), /vista=plantillas/);
    raw.exec("UPDATE store_creators SET platform_admin=1 WHERE google_subject='owner-design'");
    const post = (path, action = 'draft', revision = '1', h = headers) =>
      request(path, {
        method: 'POST',
        headers: h,
        body: new URLSearchParams({ action, revision, layout: JSON.stringify(layout) }),
      });
    assert.equal(
      (await post(master, 'draft', '1', { ...headers, Origin: 'https://other.example' })).status,
      403,
    );
    assert.equal((await post(master)).status, 200);
    assert.equal(
      raw.prepare("SELECT version FROM design_templates WHERE id='noctiva'").get().version,
      1,
    );
    const original = raw
      .prepare("SELECT draft_json,draft_revision FROM design_templates WHERE id='noctiva'")
      .get();
    const conflict = await request(master, {
      method: 'POST',
      headers,
      body: new URLSearchParams({
        action: 'publish',
        revision: '1',
        layout: JSON.stringify({ ...layout, subtitle: 'NOT SAVED & <test>' }),
      }),
    });

    assert.equal(conflict.status, 409);
    const recovery = await conflict.text();
    assert.match(recovery, /Copia recuperable del diseño/);
    assert.match(recovery, /name="revision" value="2"/);
    assert.match(recovery, /textarea readonly/);
    assert.match(recovery, /data-download-recovery/);
    assert.match(recovery, /NOT SAVED &amp; &lt;test&gt;/);
    assert.deepEqual(
      raw
        .prepare("SELECT draft_json,draft_revision FROM design_templates WHERE id='noctiva'")
        .get(),
      original,
    );
    assert.equal((await post(master, 'publish', '2')).status, 200);
    assert.equal(
      raw.prepare("SELECT version FROM design_templates WHERE id='noctiva'").get().version,
      2,
    );
    raw.exec(
      "INSERT INTO stores(slug,name) VALUES('after-design','After'); INSERT INTO store_operating_settings(store_slug,directory_category) VALUES('after-design','Heladerías')",
    );
    assert.equal(
      raw
        .prepare("SELECT template_version FROM store_designs WHERE store_slug='before-design'")
        .get().template_version,
      1,
    );
    assert.equal(
      raw
        .prepare("SELECT template_version FROM store_designs WHERE store_slug='after-design'")
        .get().template_version,
      2,
    );
    assert.equal((await request('/tiendas/after-design/diseno', { headers })).status, 403);
    const customer = await login(request, 'test-design@example.com', 'customer-design', true);
    const css = await request('/comprar/after-design/marca/tema.css', {
      headers: { Cookie: customer },
    });
    assert.match(await css.text(), /translate\(10%,15px\)/);
    const old = await request('/comprar/before-design/marca/tema.css', {
      headers: { Cookie: customer },
    });
    assert.doesNotMatch(await old.text(), /translate\(10%,15px\)/);
    assert.equal((await request('/tiendas/noctiva/diseno', { headers })).status, 200);
    assert.equal((await post('/tiendas/noctiva/diseno', 'draft')).status, 200);
    assert.doesNotMatch(
      raw.prepare("SELECT published_json FROM store_designs WHERE store_slug='noctiva'").get()
        .published_json,
      /Nueva carta/,
    );
    assert.equal((await post('/tiendas/noctiva/diseno', 'publish', '2')).status, 200);
    const result = await request('/comprar/noctiva', { headers: { Cookie: customer } });
    assert.equal(result.status, 200);
    const html = await result.text();
    assert.match(html, /&lt;Test&gt;/);
    assert.doesNotMatch(html, /<Test>/);
    assert.match(html, /data-custom-element="element-sample"/);
    assert.match(html, /&lt;script&gt;test&lt;\/script&gt;/);
    assert.doesNotMatch(html, /<script>test/);
  } finally {
    raw.close();
  }
});
