import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'Ajustes NOCTIVA integra carta, categorías, idiomas y modalidad sin cambiar su configuración',
  { timeout: 35000 },
  async () => {
    const { request, raw, env } = setup();
    let browser;
    try {
      raw
        .prepare(
          "INSERT OR IGNORE INTO store_product_categories(store_slug,name) VALUES ('noctiva',?)",
        )
        .run('Bebidas de prueba');
      raw
        .prepare(
          "INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,catalog_category) VALUES (?,'noctiva','Agua de prueba','Bebida',250,1,'Bebidas de prueba')",
        )
        .run(crypto.randomUUID());
      const before = raw
        .prepare("SELECT order_mode,table_orders_enabled FROM stores WHERE slug='noctiva'")
        .get();
      const start = await request('/auth/google');
      const login = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(start.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
        1000000,
        async () => ({ subject: 'catalog-settings-owner', email: owner }),
      );
      const cookie = login.headers.getSetCookie().at(-1).split(';')[0];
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
      const base = origin + '/tiendas/noctiva?vista=ajustes';
      await page.goto(base);
      const fold = page.locator('[data-settings-fold="6"]');
      assert.equal(await page.locator('[data-settings-fold]').count(), 6);
      assert.equal(
        await page.locator('[data-settings-fold="1"] a[href$="/modalidad-pedidos"]').count(),
        1,
      );
      assert.equal(await page.locator('a[href$="/modalidad-pedidos"]').count(), 1);
      assert.equal(await page.locator('a[href$="/categorias-productos"]').count(), 1);
      assert.equal(await page.locator('a[href$="/traducciones"]').count(), 1);
      await fold.locator('summary').click();
      await fold.getByText('Bebidas de prueba', { exact: true }).waitFor();
      assert.match(
        await fold.getByText('Bebidas de prueba', { exact: true }).locator('..').innerText(),
        /1 producto asignado/,
      );
      assert.equal(
        await fold.getByRole('link', { name: 'Gestionar categorías' }).getAttribute('href'),
        '/tiendas/noctiva/categorias-productos',
      );
      assert.equal(
        await fold.getByRole('link', { name: 'Traducción automática' }).getAttribute('href'),
        '/tiendas/noctiva/traducciones',
      );
      assert.equal(
        await fold.getByRole('link', { name: 'Ver carta como cliente' }).getAttribute('href'),
        '/comprar/noctiva',
      );
      for (const width of [360, 1280]) {
        await page.setViewportSize({ width, height: 840 });
        for (const colorScheme of ['light', 'dark']) {
          const light = await page.locator('body').evaluate((el) => el.classList.contains('light'));
          if (light !== (colorScheme === 'light')) await page.locator('#theme').click();
          await page.waitForFunction(
            (mode) => document.body.classList.contains('light') === (mode === 'light'),
            colorScheme,
          );
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
            false,
          );
          assert.equal(await fold.locator('summary').isVisible(), true);
          if (process.env.SETTINGS_CAPTURE_DIR) {
            await fold.screenshot({
              path:
                process.env.SETTINGS_CAPTURE_DIR + '/catalog-' + width + '-' + colorScheme + '.png',
            });
          }
        }
      }
      for (const [language, heading] of [
        ['en', 'Menu and catalog'],
        ['ca', 'Carta i catàleg'],
        ['fr', 'Carte et catalogue'],
        ['de', 'Speisekarte und Katalog'],
        ['nl', 'Menu en catalogus'],
        ['es', 'Carta y catálogo'],
      ]) {
        await page.locator('[data-language-picker]').selectOption(language);
        await fold.getByText(heading, { exact: true }).waitFor();
        if (language === 'en')
          await fold.getByRole('link', { name: 'Automatic translation' }).waitFor();
      }
      assert.deepEqual(
        raw
          .prepare("SELECT order_mode,table_orders_enabled FROM stores WHERE slug='noctiva'")
          .get(),
        before,
      );
      assert.equal(
        raw
          .prepare(
            "SELECT count(*) n FROM store_catalog_translation_settings WHERE store_slug='noctiva'",
          )
          .get().n,
        0,
      );
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
