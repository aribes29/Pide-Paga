import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'Apariencia: paleta y formas en dos vistas, modos independientes y descarte sin publicación',
  { timeout: 45000 },
  async () => {
    const { request, raw, env } = setup();
    let browser;
    try {
      const start = await request('/auth/google');
      const login = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(start.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
        1000000,
        async () => ({ subject: 'settings-appearance-owner', email: owner }),
      );
      const cookie = login.headers.getSetCookie().at(-1).split(';')[0];
      let writes = 0;
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 360, height: 840 },
        reducedMotion: 'reduce',
      });
      await page.route('**/*', async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        if (req.method() === 'POST') writes++;
        const opts = {
          method: req.method(),
          headers: { ...req.headers(), cookie },
          body: req.postDataBuffer() ?? undefined,
        };
        const response =
          (await request(url.pathname + url.search, opts)) ??
          (await worker.fetch(new Request(url, opts), env));
        return route.fulfill({
          status: response.status,
          headers: Object.fromEntries(response.headers),
          body: Buffer.from(await response.arrayBuffer()),
        });
      });
      await page.goto(origin + '/tiendas/noctiva?vista=ajustes');
      const fold = page.locator('[data-settings-fold="5"]');
      await fold.locator('summary').click();
      const editor = page.locator('[data-appearance-editor]');
      await editor.getByRole('heading', { name: 'Tema de la tienda' }).waitFor();
      const modeBefore = await page
        .locator('body')
        .evaluate((el) => el.classList.contains('light'));
      const day = editor.locator('[data-appearance-mode=day]');
      const night = editor.locator('[data-appearance-mode=night]');
      await night.click();
      // Delay a synthetic image decoding error until the other appearance mode is visible.
      await page.evaluate(() => {
        const original = window.createImageBitmap;
        window.createImageBitmap = () =>
          new Promise((resolve, reject) => {
            window.rejectImage = () => reject(new Error('Invalid image'));
          });
        window.restoreImageDecoder = () => {
          window.createImageBitmap = original;
        };
      });
      await editor.locator('[data-appearance-file]').setInputFiles({
        name: 'invalid.png',
        mimeType: 'image/png',
        buffer: Buffer.from('not an image'),
      });
      await page.waitForFunction(() => typeof window.rejectImage === 'function');
      await day.click();
      await page.evaluate(() => window.rejectImage());
      const imageError = editor.locator('[data-appearance-error]');
      assert.equal(await imageError.isVisible(), false);
      await night.click();
      await imageError
        .getByText('No se pudo abrir la imagen de cabecera.', { exact: true })
        .waitFor();
      await day.click();
      assert.equal(await imageError.isVisible(), false);
      await night.click();
      assert.equal(await imageError.isVisible(), true);
      await page.evaluate(() => window.restoreImageDecoder());
      await editor.locator('[data-appearance-builtin]').click();
      assert.equal(await imageError.isVisible(), false);
      const color = editor.locator('[data-palette-text=card]');
      const baseline = await color.inputValue();
      assert.equal(await editor.locator('[data-palette-text]').count(), 20);
      assert.equal(await editor.locator('.appearance-color-group').count(), 8);
      const samples = editor.locator('.appearance-layout-example');
      assert.equal(await samples.count(), 2);
      await color.fill('#F0E7D5');
      const cards = editor.locator('.appearance-layout-product');
      assert.ok(
        (
          await cards.evaluateAll((els) => els.map((el) => getComputedStyle(el).backgroundColor))
        ).every((v) => v === 'rgb(240, 231, 213)'),
      );
      await editor.locator('[data-theme-value=cards]').selectOption('square');
      assert.ok(
        (
          await cards.evaluateAll((els) => els.map((el) => getComputedStyle(el).borderRadius))
        ).every((v) => v === '0px'),
      );
      await day.click();
      assert.notEqual(await color.inputValue(), '#F0E7D5');
      assert.equal(
        await page.locator('body').evaluate((el) => el.classList.contains('light')),
        modeBefore,
      );
      await night.click();
      assert.equal(await color.inputValue(), '#F0E7D5');
      await editor.locator('[data-appearance-discard]').click();
      assert.equal(await color.inputValue(), baseline);
      assert.equal(writes, 0);
      for (const [language, heading] of [
        ['en', 'Store theme'],
        ['ca', 'Tema de la botiga'],
        ['fr', 'Thème de la boutique'],
        ['de', 'Shop-Design'],
        ['nl', 'Winkelthema'],
        ['es', 'Tema de la tienda'],
      ]) {
        await page.locator('[data-language-picker]').selectOption(language);
        await editor.getByRole('heading', { name: heading, exact: true }).waitFor();
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
          false,
          JSON.stringify(
            await page.evaluate(() => ({
              language: document.documentElement.lang,
              width: innerWidth,
              scroll: document.documentElement.scrollWidth,
              overflow: [...document.querySelectorAll('body *')]
                .filter(
                  (e) =>
                    e.getBoundingClientRect().right > innerWidth + 1 &&
                    e.getBoundingClientRect().width > 0,
                )
                .slice(0, 20)
                .map((e) => ({
                  tag: e.tagName,
                  cls: e.className?.baseVal ?? e.className,
                  right: e.getBoundingClientRect().right,
                  width: e.getBoundingClientRect().width,
                  text: e.textContent?.trim().slice(0, 50),
                })),
            })),
          ),
        );
      }
      for (const width of [320, 360, 1280]) {
        await page.setViewportSize({ width, height: 840 });
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
          false,
          JSON.stringify(
            await page.evaluate(() => ({
              language: document.documentElement.lang,
              width: innerWidth,
              scroll: document.documentElement.scrollWidth,
              overflow: [...document.querySelectorAll('body *')]
                .filter(
                  (e) =>
                    e.getBoundingClientRect().right > innerWidth + 1 &&
                    e.getBoundingClientRect().width > 0,
                )
                .slice(0, 20)
                .map((e) => ({
                  tag: e.tagName,
                  cls: e.className?.baseVal ?? e.className,
                  right: e.getBoundingClientRect().right,
                  width: e.getBoundingClientRect().width,
                  text: e.textContent?.trim().slice(0, 50),
                })),
            })),
          ),
        );
        assert.equal(await samples.nth(1).isVisible(), true);
        if (process.env.SETTINGS_CAPTURE_DIR)
          await editor.screenshot({
            path: process.env.SETTINGS_CAPTURE_DIR + '/appearance-' + width + '.png',
          });
      }
      assert.equal(
        writes,
        0,
        'neither selecting a mode nor editing the appearance can persist anything without saving',
      );
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
