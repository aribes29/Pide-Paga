import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin } from '../shop-fixture.mjs';

test(
  'public menu modes remain visually distinct on desktop/mobile and in English',
  { timeout: 120_000 },
  async () => {
    const { raw, request, env } = setup();
    let browser;
    try {
      const beer = crypto.randomUUID(),
        meal = crypto.randomUUID();
      const ins = raw.prepare(
        "INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units,catalog_visible,digital_orderable,catalog_category) VALUES(?,'noctiva',?,'Demo',350,1,?,?,1,?,?)",
      );
      ins.run(beer, 'Bebida', 5, 5, 1, 'Bebidas');
      ins.run(meal, 'Plato', 0, 0, 0, 'Platos');
      const start = await request('/auth/google?modo=cliente');
      const login = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(start.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
        1_000_000,
        async () => ({ subject: 'mode-client', email: 'client@example.com' }),
      );
      const cookie = login.headers.getSetCookie().at(-1).split(';')[0];
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'en-GB',
        viewport: { width: 1280, height: 840 },
      });
      await page.route('**/*', async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        const opts = {
          method: req.method(),
          headers: { ...req.headers(), cookie },
          body: req.postDataBuffer() ?? undefined,
        };
        const res =
          (await request(url.pathname + url.search, opts)) ??
          (await worker.fetch(new Request(url, opts), env));
        return route.fulfill({
          status: res.status,
          headers: Object.fromEntries(res.headers),
          body: Buffer.from(await res.arrayBuffer()),
        });
      });
      raw.exec("UPDATE stores SET order_mode='catalog' WHERE slug='noctiva'");
      await page.goto(origin + '/comprar/noctiva');
      await page.getByText('Menu available to browse', { exact: true }).waitFor();
      assert.equal(
        await page.locator('[data-live-buy],[data-open-cart],[data-live-sold]').count(),
        0,
      );
      assert.equal(await page.locator('.catalog-grid>li').count(), 2);
      for (const width of [1280, 360]) {
        await page.setViewportSize({ width, height: 840 });
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
          false,
        );
      }
      await page.goto(origin + '/comprar/noctiva/productos/' + meal);
      assert.equal(await page.locator('[data-detail-form]').count(), 0);
      raw.exec("UPDATE stores SET order_mode='partial' WHERE slug='noctiva'");
      await page.goto(origin + '/comprar/noctiva');
      await page.getByText('Order with the waiter', { exact: true }).waitFor();
      assert.equal(await page.locator('[data-live-buy]').count(), 1);
      assert.equal(await page.locator('[data-live-sold]').count(), 0);
      raw.prepare('UPDATE store_products SET catalog_visible=0 WHERE id=?').run(beer);
      await page
        .locator('[data-live-product="' + beer + '"]')
        .waitFor({ state: 'hidden', timeout: 30000 });
      assert.ok(await page.locator('[data-live-product="' + meal + '"]').isVisible());
      await page.waitForFunction(
        () => document.querySelector('[data-live-count]')?.textContent === '1 option',
      );
      assert.equal(await page.locator('.catalog-grid>li:visible').count(), 1);
      raw.prepare('UPDATE store_products SET catalog_visible=1 WHERE id=?').run(beer);
      await page
        .locator('[data-live-product="' + beer + '"]')
        .waitFor({ state: 'visible', timeout: 30000 });
      raw.exec("UPDATE stores SET order_mode='full' WHERE slug='noctiva'");
      await page.locator('[data-order-mode=full]').waitFor({ timeout: 30000 });
      assert.equal(await page.locator('[data-live-buy]').count(), 2);
      assert.equal(await page.locator('[data-live-sold]').count(), 1);
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
