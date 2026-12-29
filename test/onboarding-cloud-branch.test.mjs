import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, origin as cloudOrigin, owner, photo } from './shop-fixture.mjs';
import { piemontesaBranch, piemontesaIdentity } from '../src/onboarding/web-branch.mjs';
import { safeLogoSvg } from '../src/onboarding/safe-logo-svg.mjs';
import { estadosPublicacion } from '../src/onboarding/catalogo.mjs';

const host = 'lapiemontesa.com',
  root = 'https://' + host;
const menu = root + '/carta/?restaurante=demo_centro';
const branch = root + '/restaurantes/la-piemontesa-demo-centro/';
const picture = root + '/wp-content/uploads/dish.webp';
const cover = root + '/wp-content/uploads/cover.png';
const logo = root + '/wp-content/uploads/la-piemontesa-logo.svg';
const literal =
  '<script>window.dataLayer=window.dataLayer||[];dataLayer.push({restaurante:"La Piemontesa Demo Centro",restaurante_id:1});</script>';
const menuHtml =
  literal +
  '<style>.e-loop-item-123 .elementor-element.elementor-element-abc:not(.placeholder){background-image:url("' +
  picture +
  '");}</style><div class="carta-seccion" id="carta"><h2>Platos</h2><div data-elementor-type="loop-item" class="e-loop-item-123 type-carta-menu has-post-thumbnail"><div class="lp-plato-foto" data-id="abc"></div><div class="lp-plato-txt"><h3>Plato sin precio</h3></div></div></div>';
const branchHtml =
  '<link rel="canonical" href="' +
  branch +
  '"><meta property="og:title" content="La Piemontesa Demo Centro | Restaurante italiano"><meta property="og:image" content="' +
  cover +
  '"><img alt="La Piemontesa" src="' +
  logo +
  '"><span class="elementor-heading-title">Calle Prueba, 1 · 12345 Demo · Provincia</span><div data-elementor-type="loop-item" class="type-restaurantes"><p class="elementor-heading-title">Calle Otra, 2 · 12345 Demo · Provincia</p></div>';
const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50" viewBox="0 0 100 50"><path fill="#123456" d="M0 0 L100 50 Z"/></svg>';
test('branch identity requires exact slug, canonical and title, excludes neighboring stores', () => {
  const selected = piemontesaBranch(menuHtml, menu);
  assert.deepEqual(selected, { name: 'La Piemontesa Demo Centro', url: branch });
  assert.equal(piemontesaBranch(menuHtml, menu.replace('demo_centro', 'other')), null);
  assert.equal(piemontesaBranch(menuHtml, menu.replace(host, 'outside.org')), null);
  assert.equal(
    piemontesaIdentity(branchHtml, selected).tienda.direccion,
    'Calle Prueba, 1 · 12345 Demo · Provincia',
  );
  assert.equal(piemontesaIdentity(branchHtml.replace(branch, root + '/other/'), selected), null);
});
test('branch extraction ignores inert and malformed fragments rather than joining them', () => {
  const selected = { name: 'La Piemontesa Demo Centro', url: branch };
  for (const hidden of [
    '<!--' + branchHtml + '-->',
    '<script>' + branchHtml + '</script>',
    '<ScRiPt>' + branchHtml + '</ScRiPt\t\n ignored>',
    '<style>' + branchHtml + '</style>',
    '<template><template>' + branchHtml + '</template></template>',
    '<noscript>' + branchHtml + '</noscript>',
    '<textarea>' + branchHtml + '</textarea>',
  ]) {
    assert.equal(piemontesaIdentity(hidden, selected), null);
    assert.deepEqual(
      piemontesaIdentity(hidden + branchHtml, selected),
      piemontesaIdentity(branchHtml, selected),
    );
  }
  assert.equal(piemontesaBranch('<!--' + literal + '-->', menu), null);
  assert.equal(piemontesaBranch('<template>' + literal + '</template>', menu), null);
  assert.equal(
    piemontesaIdentity(branchHtml.replace('<link', '<li<!--fragment-->nk'), selected),
    null,
  );
  assert.equal(piemontesaIdentity('<!-- unclosed ' + branchHtml, selected), null);
  assert.equal(piemontesaIdentity('<script>' + branchHtml, selected), null);
  assert.equal(piemontesaIdentity('<template>' + branchHtml, selected), null);
  assert.equal(piemontesaIdentity(' '.repeat(1024 * 1024 + 1), selected), null);
  assert.equal(
    piemontesaIdentity(branchHtml.replace('<link ', '<link data-test="x > y" '), selected).tienda
      .nombre,
    selected.name,
  );
});
test('SVG only accepts static local geometry with bounded dimensions', () => {
  assert.equal(safeLogoSvg(svg), true);
  for (const payload of [
    svg.replace('<path', '<path onclick="alert(1)"'),
    svg.replace('<path', '<image href="https://outside.org/x"'),
    svg.replace('100" height', '99999" height'),
    svg.replace('#123456', 'url(https://outside.org/x)'),
    svg.replace('</svg>', '<script>alert(1)</script></svg>'),
    '<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]>' + svg,
  ])
    assert.equal(safeLogoSvg(payload), false, payload);
});
for (const origin of [cloudOrigin, 'https://localhost:8787']) {
  test('branch identity and signed images: ' + origin, async (t) => {
    const { raw, env, request } = setup(true, true, origin);
    try {
      env.STORE_CREATOR_EMAIL = owner;
      if (origin === cloudOrigin) env.PIDE_PAGA_SITES_TEST_ADMIN_EMAIL = owner;
      env.ONBOARDING_CLOUD_WEB_HOSTS = host;
      const start = await request('/auth/google');
      const login = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(start.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
        1000000,
        async () => ({ subject: 'branch-fixture', email: owner }),
      );
      const cookie = login.headers.getSetCookie().at(-1).split(';')[0];
      const headers = { Cookie: cookie, Origin: origin, 'Content-Type': 'application/json' };
      let calls = [],
        mode = 'ok',
        now = 1000000;
      const respond = (body, ct = 'text/html', status = 200) =>
        new Response(body, { status, headers: { 'Content-Type': ct } });
      t.mock.method(globalThis, 'fetch', async function (input, init) {
        assert.equal(this, globalThis);
        assert.equal(init.redirect, 'manual');
        assert.equal(new Headers(init.headers).get('Cookie'), null);
        assert.equal(new Headers(init.headers).get('Authorization'), null);
        const u = new URL(input);
        calls.push(u.href);
        if (u.host === 'cloudflare-dns.com')
          return respond(
            JSON.stringify({
              Status: 0,
              Answer:
                u.searchParams.get('type') === 'A'
                  ? [{ type: 1, data: mode === 'private' ? '127.0.0.1' : '93.184.216.34' }]
                  : [],
            }),
            'application/dns-json',
          );
        assert.equal(u.host, host);
        if (u.pathname === '/robots.txt')
          return respond('User-agent: *\nDisallow: /private', 'text/plain');
        if (u.href === menu) return respond(menuHtml);
        if (u.href === branch) return respond(branchHtml);
        if (mode === 'redirect')
          return new Response(null, { status: 302, headers: { Location: 'https://127.0.0.1/' } });
        if (u.href === logo)
          return respond(
            mode === 'svg-bad' ? svg.replace('<path', '<script type="text/javascript"') : svg,
            'image/svg+xml',
          );
        if (u.href === cover || u.href === picture) return respond(photo, 'image/png');
        throw Error('unexpected URL ' + u.href);
      });
      const post = (path, input) =>
        request(
          '/mis-tiendas/nueva/importar/' + path,
          { method: 'POST', headers, body: JSON.stringify(input) },
          (now += 90000),
        );
      const count = raw.prepare('SELECT count(*) n FROM stores').get().n;
      let r = await post('web', { url: menu, confirmed: true });
      assert.equal(r.status, 200);
      const d = await r.json();
      assert.equal(d.tienda.nombre, 'La Piemontesa Demo Centro');
      assert.equal(d.tienda.tipo, 'restaurante');
      assert.equal(d.tienda.direccion, 'Calle Prueba, 1 · 12345 Demo · Provincia');
      assert.equal(d.webIdentity.logo, logo);
      assert.equal(d.webIdentity.cabecera, cover);
      assert.deepEqual(d.webPages, [menu, branch]);
      assert.equal(d.webEvidence.direccion[0].url, branch);
      const p = d.productos[0];
      assert.equal(p.webFotoUrl, picture);
      assert.ok(p.webFoto.authorization);
      assert.equal(p.precio, '');
      assert.equal(p.sinPrecioWeb, true);
      assert.equal(
        estadosPublicacion([{ ...p, precio: '0', precioConfirmado: true }])[0].valid,
        false,
      );
      assert.equal(
        calls.some((u) => [logo, cover, picture].includes(u)),
        false,
      );
      const data = {
        confirmed: true,
        kind: 'logo',
        source: menu,
        url: logo,
        authorization: d.webImageAuth.logo,
      };
      const before = calls.length;
      assert.equal((await post('web-imagen', { ...data, confirmed: false })).status, 422);
      assert.equal((await post('web-imagen', { ...data, url: cover })).status, 422);
      assert.equal(calls.length, before);
      r = await post('web-imagen', data);
      assert.equal(r.status, 200);
      assert.equal((await r.json()).svg, svg);
      r = await post('web-imagen', {
        confirmed: true,
        kind: 'producto',
        source: menu,
        url: picture,
        productId: p.webFoto.productId,
        authorization: p.webFoto.authorization,
      });
      assert.equal(r.status, 200);
      assert.match((await r.json()).imagen, /^data:image\/png;base64,/);
      mode = 'redirect';
      assert.equal((await post('web-imagen', data)).status, 422);
      mode = 'private';
      assert.equal((await post('web-imagen', data)).status, 422);
      mode = 'svg-bad';
      assert.equal((await post('web-imagen', data)).status, 422);
      assert.equal(raw.prepare('SELECT count(*) n FROM stores').get().n, count);
    } finally {
      raw.close();
    }
  });
}
