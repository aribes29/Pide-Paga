import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin } from '../shop-fixture.mjs';

test(
  'idioma del navegador, selección manual y persistencia en la interfaz cliente',
  { timeout: 60_000 },
  async () => {
    const { request, raw, env } = setup();
    let browser;
    try {
      const start = await request('/auth/google?modo=cliente');
      const login = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(start.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
        1_000_000,
        async () => ({ subject: 'language-client', email: 'client@example.com' }),
      );
      const cookie = login.headers.getSetCookie().at(-1).split(';')[0];
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const context = await browser.newContext({
        locale: 'en-GB',
        viewport: { width: 360, height: 800 },
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(String(error)));
      await page.route('**/*', async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        const options = {
          method: req.method(),
          headers: { ...req.headers(), cookie },
          body: req.postDataBuffer() ?? undefined,
        };
        const response =
          (await request(url.pathname + url.search, options)) ??
          (await worker.fetch(new Request(url, options), env));
        return route.fulfill({
          status: response.status,
          headers: Object.fromEntries(response.headers),
          body: Buffer.from(await response.arrayBuffer()),
        });
      });
      await page.goto(origin + '/');
      await page.waitForFunction(() => document.documentElement.lang === 'en');
      assert.equal(await page.locator('[data-language-picker]').inputValue(), 'en');
      assert.equal(await page.locator('.entry-header a[href="#elegir-acceso"]').count(), 0);
      assert.equal(await page.locator('#google-client-link').isVisible(), true);
      assert.equal(await page.locator('.entry-card-shop a[href="/mis-tiendas"]').isVisible(), true);
      assert.equal(
        await page.locator('#elegir-acceso .entry-badge').first().textContent(),
        'For you',
      );
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
      await page.locator('[data-language-picker]').selectOption('ca');
      await page.waitForFunction(() => document.documentElement.lang === 'ca');
      assert.equal(
        await page.locator('#elegir-acceso .entry-badge').first().textContent(),
        'Per a tu',
      );
      await page.goto(origin + '/comprar');
      await page.waitForFunction(() => document.documentElement.lang === 'ca');
      assert.equal(await page.locator('.cd-head h1').textContent(), 'Botigues a prop teu');
      assert.equal(
        await page.locator('[data-directory-category] option[value="@favoritas"]').textContent(),
        'Preferides',
      );
      await page.locator('[data-language-picker]').selectOption('es');
      assert.equal(await page.locator('.cd-head h1').textContent(), 'Tiendas cerca de ti');
      await page.goto(origin + '/comprar/noctiva');
      assert.equal(await page.locator('[data-language-picker]').inputValue(), 'es');
      await page.locator('[data-language-picker]').selectOption('en');
      await page.waitForFunction(() => document.documentElement.lang === 'en');
      assert.equal(await page.locator('#customer-products').textContent(), 'Menu');
      assert.equal(await page.locator('.client-shop-name').textContent(), 'NOCTIVA');
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
      for (const [language, menu] of [
        ['fr', 'La carte'],
        ['de', 'Speisekarte'],
        ['nl', 'Menu'],
      ]) {
        await page.locator('[data-language-picker]').selectOption(language);
        await page.waitForFunction((value) => document.documentElement.lang === value, language);
        assert.equal(await page.locator('#customer-products').textContent(), menu);
        assert.equal(await page.locator('.client-shop-name').textContent(), 'NOCTIVA');
      }
      await page.reload();
      await page.waitForFunction(() => document.documentElement.lang === 'nl');
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
