import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test('Carta pegada: diseño compacto y análisis real del ejemplo', { timeout: 45000 }, async () => {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = owner;
  const storesBefore = raw.prepare('SELECT count(*) n FROM stores').get().n;
  let browser;
  let analysisRequests = 0;
  let savedDraft;
  try {
    const start = await request('/auth/google');
    const login = await request(
      '/auth/google/callback?code=fixture&state=' +
        new URL(start.headers.get('Location')).searchParams.get('state'),
      { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
      1000000,
      async () => ({ subject: 'text-compact-fixture', email: owner }),
    );
    const cookie = login.headers
      .getSetCookie()
      .find((c) => c.startsWith('__Host-noctiva-merchant='))
      .split(';')[0];
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
    });
    const page = await browser.newPage({
      locale: 'es-ES',
      viewport: { width: 1280, height: 605 },
      colorScheme: 'dark',
      reducedMotion: 'reduce',
    });
    await page.route('**/*', async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      const headers = new Headers(await req.allHeaders());
      headers.set('Cookie', cookie);
      if (req.method() === 'POST') headers.set('Origin', origin);
      // A server-side menu-reader outage must not prevent plain pasted text.
      if (url.pathname.endsWith('/importar/analizar')) {
        analysisRequests++;
        return route.fulfill({ status: 503, json: { error: 'Reader unavailable' } });
      }
      const opts = { method: req.method(), headers, body: req.postDataBuffer() ?? undefined };
      if (url.pathname.endsWith('/importar/borrador') && req.method() === 'POST') {
        const input = JSON.parse(req.postData() || '{}');
        if (input.value?.draft?.productos?.length) savedDraft = input.value.draft;
      }
      const response =
        (await request(url.pathname + url.search, opts)) ??
        (await worker.fetch(new Request(url, opts), env));
      if (url.pathname === '/mis-tiendas/nueva/importar/modo')
        return route.fulfill({
          status: response.status,
          json: { ...(await response.json()), web: false, browserOCR: true },
        });
      assert.notEqual(url.pathname, '/mis-tiendas/nueva/importar/web');
      return route.fulfill({
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: Buffer.from(await response.arrayBuffer()),
      });
    });
    await page.goto(origin + '/mis-tiendas');
    await page.getByRole('link', { name: /Crear tienda/ }).click();
    const first = page.locator('#asistente-progresivo[data-state=web]');
    await first.getByRole('heading', { name: '¿Tienes página web?' }).waitFor();
    await first.locator('[data-choice=no]').click();
    await page.locator('#asistente-progresivo[data-state=source] [data-choice=text]').click();
    const upload = page.locator('#asistente-progresivo[data-state=text]');
    await upload.waitFor();
    const select = page.getByRole('combobox', { name: 'Idioma / Language' });
    for (const language of ['es', 'ca', 'en', 'fr', 'de', 'nl']) {
      await select.selectOption(language);
      for (const [width, height] of [
        [1440, 900],
        [1280, 605],
        [1024, 540],
        [360, 640],
      ]) {
        await page.setViewportSize({ width, height });
        for (const mode of ['night', 'day']) {
          const night = await page
            .locator('body')
            .evaluate((el) => el.classList.contains('asistente-noche'));
          if (night !== (mode === 'night')) await page.locator('#theme').click();
          const layout = await upload.evaluate((el) => ({
            scrollW: document.documentElement.scrollWidth,
            scrollH: document.documentElement.scrollHeight,
            panelBottom: el.getBoundingClientRect().bottom,
            controls: [...el.querySelectorAll('button')].map((e) => ({
              height: e.getBoundingClientRect().height,
              bottom: e.getBoundingClientRect().bottom,
              scrollWidth: e.scrollWidth,
              clientWidth: e.clientWidth,
            })),
          }));
          assert.ok(await upload.locator('.asistente-web-continuar').isDisabled());
          assert.ok(await upload.locator('#asistente-menu-text').isVisible());
          assert.ok(layout.scrollW <= width, JSON.stringify({ language, width, mode, layout }));
          assert.ok(
            layout.controls.every((c) => c.height >= 44 && c.scrollWidth <= c.clientWidth + 1),
            JSON.stringify({ language, width, mode, layout }),
          );
          if (width >= 700) {
            assert.ok(
              layout.scrollH <= height + 1 &&
                layout.panelBottom <= height &&
                layout.controls.every((c) => c.bottom <= height),
              JSON.stringify({ language, width, height, mode, layout }),
            );
          }
        }
      }
    }
    await select.selectOption('es');
    await page.setViewportSize({ width: 1280, height: 605 });
    const analyze = upload.locator('.asistente-web-continuar');
    const menu = upload.locator('#asistente-menu-text');
    await menu.fill('Comercio: Tita luisa\nEntrantes\nPan con queso 3.5\nPostres\nFlan 6.5');
    assert.ok(await analyze.isEnabled());
    if (process.env.PASTE_CAPTURE) await page.screenshot({ path: process.env.PASTE_CAPTURE });
    await analyze.click();
    const review = page.locator('#asistente-progresivo[data-state=summary]');
    await review.waitFor();
    await review.locator('.asistente-entrada-guardar').click();
    await review.locator('#draft-save-status').filter({ hasText: 'Sincronizado' }).waitFor();
    assert.equal(analysisRequests, 0);
    const draft = savedDraft;
    assert.ok(draft, 'The browser-produced draft is persisted on the existing account endpoint');
    assert.equal(draft.tienda.nombre, 'Tita luisa');
    assert.deepEqual(
      draft.productos.map((p) => [p.nombre, p.categoria, p.precio, p.verificar]),
      [
        ['Pan con queso', 'Entrantes', '3.5', true],
        ['Flan', 'Postres', '6.5', true],
      ],
    );
    assert.equal(await review.locator('[data-stat=products] strong').innerText(), '2');
    assert.equal(await review.locator('[data-stat=shop] strong').innerText(), 'Tita luisa');
    await review.locator('[data-summary-section=categories] summary').click();
    assert.match(
      await review.locator('[data-summary-section=categories]').innerText(),
      /Entrantes: 1/,
    );
    assert.match(
      await review.locator('[data-summary-section=categories]').innerText(),
      /Postres: 1/,
    );
    assert.equal(raw.prepare('SELECT count(*) n FROM stores').get().n, storesBefore);
  } finally {
    await browser?.close();
    raw.close();
  }
});
