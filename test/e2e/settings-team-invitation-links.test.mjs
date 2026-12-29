import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

const path = '/tiendas/noctiva/equipo/enlace';
const fixtureNow = Date.now();
const getCookie = (response, name) =>
  response.headers
    .getSetCookie()
    .find((c) => c.startsWith(name + '='))
    ?.split(';')[0];
async function login(request, subject, email, query = '') {
  const start = await request('/auth/google' + query, {}, fixtureNow);
  const state = new URL(start.headers.get('Location')).searchParams.get('state');
  return request(
    '/auth/google/callback?state=' + state + '&code=fixture',
    { headers: { Cookie: getCookie(start, '__Host-noctiva-login-flow') } },
    fixtureNow,
    async () => ({ subject, email }),
  );
}
test(
  'invitación por enlace: creación, copia, login dedicado, confirmación y registro en Chromium',
  { timeout: 60000 },
  async () => {
    const { request, raw, env } = setup();
    let browser;
    try {
      const ownerLogin = await login(request, 'browser-owner-link', owner);
      const ownerCookie = getCookie(ownerLogin, '__Host-noctiva-merchant');
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const ownerContext = await browser.newContext({
        locale: 'es-ES',
        viewport: { width: 360, height: 850 },
        reducedMotion: 'reduce',
      });
      const ownerPage = await ownerContext.newPage();
      const bridge = async (route, cookie, update) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        const headers = new Headers(req.headers());
        headers.set('Cookie', cookie());
        const options = {
          method: req.method(),
          headers,
          body: req.postDataBuffer() ?? undefined,
        };
        const response =
          (await request(url.pathname + url.search, options, fixtureNow)) ??
          (await worker.fetch(new Request(url, options), env));
        update?.(response);
        return route.fulfill({
          status: response.status,
          headers: Object.fromEntries(response.headers),
          body: Buffer.from(await response.arrayBuffer()),
        });
      };
      await ownerPage.route('**/*', (route) => bridge(route, () => ownerCookie));
      await ownerPage.goto(origin + '/tiendas/noctiva?vista=ajustes');
      const fold = ownerPage.locator('[data-settings-fold="2"]');
      await fold.locator('summary').click();
      const panel = fold.locator('[data-team-links]');
      await panel.getByText('Sin enlaces registrados', { exact: true }).waitFor();
      await panel.locator('[data-team-link-role]').selectOption('cleaning');
      await panel.locator('[data-team-link-create]').click();
      const value = panel.locator('[data-team-link-value]');
      await value.waitFor();
      const link = await value.inputValue();
      const url = new URL(link),
        token = url.hash.slice(1);
      assert.equal(url.pathname, path);
      assert.equal(url.search, '');
      assert.match(token, /^[A-Za-z0-9_-]{43}$/);
      await panel.locator('[data-team-link-copy]').click();
      await panel.locator('[data-team-link-feedback]').waitFor();
      assert.match(
        await panel.locator('[data-team-link-feedback]').innerText(),
        /Enlace copiado|No se pudo copiar/,
      );
      await panel.locator('[data-team-link-hide]').click();
      assert.equal(await value.inputValue(), '');
      assert.equal(await value.isVisible(), false);
      assert.equal(await panel.locator('.team-link-row').count(), 1);
      for (const [language, label] of [
        ['ca', 'Convidar per enllaç'],
        ['en', 'Invite by link'],
        ['fr', 'Inviter par lien'],
        ['de', 'Per Link einladen'],
        ['nl', 'Uitnodigen via link'],
        ['es', 'Invitar por enlace'],
      ]) {
        await ownerPage.locator('[data-language-picker]').selectOption(language);
        await panel.getByText(label, { exact: true }).waitFor();
      }
      for (const width of [360, 1280]) {
        await ownerPage.setViewportSize({ width, height: 850 });
        assert.equal(
          await ownerPage.evaluate(() => document.documentElement.scrollWidth > innerWidth),
          false,
        );
        if (process.env.SETTINGS_CAPTURE_DIR)
          await panel.screenshot({
            path: process.env.SETTINGS_CAPTURE_DIR + '/invite-owner-' + width + '.png',
          });
      }
      // A real tab starts unauthenticated. The fragment is stripped, and the
      // fixed OAuth URL does not carry the bearer. Use mocked Google exchange
      // at the callback, then keep the same tab/sessionStorage to finish.
      let recipientCookie = '',
        merchantCookie = '',
        seenPost = false;
      const recipientContext = await browser.newContext({
        locale: 'es-ES',
        viewport: { width: 360, height: 800 },
      });
      const recipientPage = await recipientContext.newPage();
      await recipientPage.route('**/*', async (route) => {
        const req = route.request();
        assert.equal(req.url().includes(token), false, 'bearer must never appear in request URL');
        if (req.method() === 'POST' && new URL(req.url()).pathname === path) seenPost = true;
        return bridge(
          route,
          () => [recipientCookie, merchantCookie].filter(Boolean).join('; '),
          (response) => {
            const proposed = getCookie(response, '__Host-noctiva-merchant');
            if (proposed) merchantCookie = proposed;
          },
        );
      });
      await recipientPage.goto(link);
      const loginLink = recipientPage.locator('[data-invitation-login]');
      await loginLink.waitFor();
      assert.equal(new URL(recipientPage.url()).hash, '');
      assert.equal(await loginLink.getAttribute('href'), '/auth/google?equipo=1');
      assert.equal(await recipientPage.locator('[data-invitation-accept]').isVisible(), false);
      assert.equal(membership(), undefined);
      function membership() {
        return raw
          .prepare(
            "SELECT access_role FROM store_memberships WHERE store_slug='noctiva' AND google_subject='browser-recipient-link'",
          )
          .get();
      }
      const proof = await login(
        request,
        'browser-recipient-link',
        'nuevo@example.com',
        '?equipo=1',
      );
      assert.equal(proof.headers.get('Location'), path);
      recipientCookie = getCookie(proof, '__Host-noctiva-equipo-invitacion');
      await recipientPage.goto(origin + path);
      const accepted = recipientPage.locator('[data-invitation-accept]');
      await accepted.waitFor();
      assert.equal(await recipientPage.locator('[data-invitation-role]').innerText(), 'Limpieza');
      assert.match(
        await recipientPage.locator('[data-invitation-recipient]').innerText(),
        /nuevo@example\.com/,
      );
      assert.equal(membership(), undefined);
      if (process.env.SETTINGS_CAPTURE_DIR)
        await recipientPage
          .locator('.invite-card')
          .screenshot({ path: process.env.SETTINGS_CAPTURE_DIR + '/invite-recipient.png' });
      await accepted.click();
      await recipientPage.waitForURL(origin + '/mis-tiendas', { waitUntil: 'domcontentloaded' });
      assert.ok(seenPost && merchantCookie);
      assert.equal(membership().access_role, 'staff');
      await ownerPage.reload();
      await fold.locator('summary').click();
      await panel.getByText('Utilizado', { exact: true }).waitFor();
      assert.equal(await panel.locator('[data-team-link-value]').inputValue(), '');
      assert.equal(await panel.locator('[data-revoke-team-link]').count(), 0);
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
