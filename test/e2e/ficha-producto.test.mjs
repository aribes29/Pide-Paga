import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, origin, photo } from '../shop-fixture.mjs';
import worker from '../../dist/server/index.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');

test(
  'el detalle cliente de NOCTIVA cabe entero en escritorio y conserva el flujo en móvil',
  { timeout: 30000 },
  async () => {
    const { request, raw, env } = setup();
    const id = '42588624-6fd8-4a56-a01b-cc5addffc111';
    const path = '/comprar/noctiva/productos/' + id;
    const ingredients =
      'LECHE entera, azúcar de panela y cultivos de fermentación (L. helveticus R0052 y B. longum R0175).';
    let browser;
    try {
      raw
        .prepare(
          `INSERT INTO store_products
      (id,store_slug,name,description,ingredients,quantity_milli,unit,price_cents,photo,photo_type,created_at,stock_units,sale_units,catalog_visible)
      VALUES (?,'noctiva','Yocool Helveticus',?,?,400000,'g',450,?,'image/png',1,2,2,1)`,
        )
        .run(
          id,
          'Leche fermentada elaborada con dos cultivos: L. helveticus R0052 y B. longum R0175.',
          ingredients,
          photo,
        );
      const start = await request('/auth/google?modo=cliente');
      const state = new URL(start.headers.get('Location')).searchParams.get('state');
      const callback = await request(
        '/auth/google/callback?code=fixture&state=' + state,
        { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
        1_000_000,
        async () => ({ subject: 'fixture-customer', email: 'customer@example.com' }),
      );
      assert.equal(callback.status, 303);
      const cookie = callback.headers.getSetCookie().at(-1).split(';')[0];
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 1366, height: 650 },
        serviceWorkers: 'block',
      });
      await page.route('**/*', async (route) => {
        const reqUrl = new URL(route.request().url());
        if (reqUrl.origin !== origin) return route.abort();
        const p = reqUrl.pathname + reqUrl.search,
          headers = { Cookie: cookie };
        const response =
          (await request(p, { headers })) ??
          (await worker.fetch(new Request(origin + p, { headers }), env));
        await route.fulfill({
          status: response.status,
          headers: Object.fromEntries(response.headers),
          body: Buffer.from(await response.arrayBuffer()),
        });
      });
      const response = await page.goto(origin + path);
      assert.equal(response.status(), 200);
      await page.locator('.client-detail .product-photo').evaluate((img) => img.decode());
      const photoEl = page.locator('.client-detail .product-photo');
      const facts = page.locator('.client-detail .client-facts');
      const buy = page.getByRole('button', { name: 'Añadir al carrito' });
      const back = page.getByRole('link', { name: 'Volver a productos' });
      await page.getByText(ingredients, { exact: true }).waitFor();
      for (const viewport of [
        { width: 1366, height: 650 },
        { width: 1920, height: 900 },
      ]) {
        await page.setViewportSize(viewport);
        for (const locator of [
          page.getByRole('heading', { name: 'Yocool Helveticus' }),
          photoEl,
          facts,
          buy,
          back,
        ]) {
          const box = await locator.boundingBox();
          assert.ok(
            box && box.y >= 0 && box.y + box.height <= viewport.height,
            'Hay datos fuera de la primera pantalla en ' + viewport.width + '×' + viewport.height,
          );
        }
        const pic = await photoEl.boundingBox(),
          data = await facts.boundingBox();
        assert.ok(pic.x + pic.width <= data.x);
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1),
          true,
        );
      }
      await page.getByRole('button', { name: 'Aumentar cantidad' }).click();
      assert.match(await page.locator('[data-subtotal]').innerText(), /9,00/);
      await page.setViewportSize({ width: 390, height: 844 });
      const pic = await photoEl.boundingBox(),
        data = await facts.boundingBox();
      assert.ok(
        pic.y + pic.height <= data.y + 1,
        'En móvil la información debe seguir debajo de la foto',
      );
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
