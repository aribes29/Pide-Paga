import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultAppearance, warnings } from '../src/noctiva-theme-model.ts';
import { origin, owner, photo, setup } from './shop-fixture.mjs';

const path = '/tiendas/noctiva/ajustes/apariencia';
async function login(request, subject, email, customer = false) {
  const start = await request('/auth/google' + (customer ? '?modo=cliente' : ''));
  const state = new URL(start.headers.get('Location')).searchParams.get('state');
  const response = await request(
    '/auth/google/callback?code=fixture&state=' + state,
    { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
    1_000_000,
    async () => ({ subject, email }),
  );
  assert.equal(response.status, 303);
  return response.headers.getSetCookie().at(-1).split(';')[0];
}
function payload(appearance, revision, opts = {}) {
  const form = new FormData();
  form.set('appearance', JSON.stringify(appearance));
  form.set('revision', String(revision));
  if (opts.night) form.append('photo_night', new File([photo], 'test.png', { type: 'image/png' }));
  if (opts.ok) form.set('contrast_night', '1');
  return form;
}

test('la apariencia conserva los dos modos, los originales y el aislamiento de permisos', async () => {
  const { request, raw } = setup();
  try {
    raw.exec("INSERT INTO store_memberships VALUES ('noctiva','staff-theme','staff')");
    const Cookie = await login(request, 'fixture-owner-appearance', owner);
    const staff = await login(request, 'staff-theme', 'staff-theme@gmail.com');
    const customer = await login(request, 'theme-customer', 'theme-customer@gmail.com', true);
    const post = (body, cookie = Cookie, from = origin) =>
      request(path, { method: 'POST', headers: { Cookie: cookie, Origin: from }, body });
    const settings = await (
      await request('/tiendas/noctiva?vista=ajustes', { headers: { Cookie } })
    ).text();
    assert.doesNotMatch(settings, /data-theme-reset/);
    assert.match(settings, /data-appearance-discard/);
    assert.match(settings, /data-settings-fold="1" name="noctiva-settings" open/);
    assert.match(settings, /data-settings-fold="5" name="noctiva-settings">/);
    assert.match(settings, /\/noctiva-apariencia.css/);
    assert.equal(
      (await request('/tiendas/noctiva?vista=ajustes', { headers: { Cookie: staff } })).status,
      403,
    );
    const original = Buffer.from(
      await (await request('/tiendas/noctiva/noche.webp', { headers: { Cookie } })).arrayBuffer(),
    );
    const day = Buffer.from(
      await (await request('/tiendas/noctiva/dia.webp', { headers: { Cookie } })).arrayBuffer(),
    );
    const initial = defaultAppearance(),
      draft = structuredClone(initial);
    delete draft.night.colors.tab;
    delete draft.night.colors.tabHover;
    for (const key of [
      'navBg',
      'tabSelectedHover',
      'confirmHover',
      'confirmPressed',
      'trash',
      'trashHover',
      'trashPressed',
    ])
      delete draft.night.colors[key];
    delete draft.day.colors.confirmHover;
    draft.day.colors.tabHover = '#D1C0E0';
    draft.name = 'NOCTIVA de Reus';
    draft.night.colors.card = '#F0E7D5';
    draft.night.buttons = 'square';
    draft.night.image = 'custom';
    assert.equal((await post(payload(draft, 0, { night: true }), staff)).status, 403);
    assert.equal(
      (await post(payload(draft, 0, { night: true }), Cookie, 'https://otro.example')).status,
      403,
    );
    const bad = structuredClone(draft);
    bad.night.colors.text = bad.night.colors.card;
    assert.ok(warnings(bad.night, 'night').length);
    assert.equal((await post(payload(bad, 0, { night: true }))).status, 422);
    const saved = await post(payload(draft, 0, { night: true }));
    assert.equal(saved.status, 200, await saved.clone().text());
    const applied = (await saved.json()).appearance;
    assert.deepEqual(applied.day, {
      ...initial.day,
      colors: { ...initial.day.colors, tabHover: '#D1C0E0', confirmHover: '#D1C0E0' },
    });
    assert.equal(applied.night.colors.navBg, '#2F2042');
    assert.equal(applied.night.colors.trashPressed, initial.night.colors.trashPressed);
    assert.equal(applied.night.colors.tab, initial.night.colors.tab);
    assert.equal(applied.night.colors.tabHover, initial.night.colors.tabHover);
    assert.equal((await post(payload(draft, 0, { night: true }))).status, 409);
    assert.equal(
      (await request('/comprar/noctiva/noche.webp', { headers: { Cookie: customer } })).headers.get(
        'Content-Type',
      ),
      'image/png',
    );
    assert.deepEqual(
      Buffer.from(
        await (await request('/tiendas/noctiva/noche.webp', { headers: { Cookie } })).arrayBuffer(),
      ),
      photo,
    );
    assert.deepEqual(
      Buffer.from(
        await (
          await request('/tiendas/noctiva/noche.webp?original=1', { headers: { Cookie } })
        ).arrayBuffer(),
      ),
      original,
    );
    assert.deepEqual(
      Buffer.from(
        await (await request('/tiendas/noctiva/dia.webp', { headers: { Cookie } })).arrayBuffer(),
      ),
      day,
    );
    const css = await (await request('/noctiva-apariencia.css')).text();
    assert.match(css, /body\.commerce-ui\.noctiva-ui:not\(\.light\)/);
    assert.match(css, /--n-custom-card:#F0E7D5/);
    assert.match(css, /body\.commerce-ui\.noctiva-ui\.light\{[^}]*--n-custom-card:#FFFBF5/);
    assert.equal((await (await request('/noctiva-identidad.json')).json()).name, draft.name);
    // Saved values must round-trip, even if they equal an older palette's colors.
    draft.night.colors.tab = '#E9DCF4';
    draft.night.colors.confirm = '#5DB054';
    draft.day.colors.confirmHover = '#1DC950';
    draft.night.image = 'none';
    assert.equal((await post(payload(draft, 1))).status, 200);
    const restored = (await (await request('/noctiva-identidad.json')).json()).appearance;
    assert.equal(restored.night.colors.tab, '#E9DCF4');
    assert.equal(restored.night.colors.confirm, '#5DB054');
    assert.equal(restored.day.colors.confirmHover, '#1DC950');
    const defaultImage = await request('/tiendas/noctiva/noche.webp', { headers: { Cookie } });
    assert.equal(defaultImage.headers.get('Content-Type'), 'image/png');
    assert.equal(
      raw.prepare("SELECT night_photo FROM store_appearance WHERE store_slug='noctiva'").get()
        .night_photo,
      null,
    );
  } finally {
    raw.close();
  }
});
