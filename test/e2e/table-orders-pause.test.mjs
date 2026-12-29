import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { origin } from '../shop-fixture.mjs';
import { tableFixture, tablePoint, pickupPoint } from '../table-layout-fixture.mjs';

test(
  'La misma carta de mesa cambia a consulta sin perder QR y permite pedir de nuevo al reanudar',
  { timeout: 65000 },
  async () => {
    const { request, raw, env, cookie, now } = await tableFixture();
    let browser;
    raw.exec(
      readFileSync(new URL('../../drizzle/0061_menu_template_visual.sql', import.meta.url), 'utf8'),
    );
    raw.exec(
      readFileSync(
        new URL('../../drizzle/0062_menu_template_visual_remaining.sql', import.meta.url),
        'utf8',
      ),
    );
    raw.exec(
      "UPDATE store_designs SET published_json=(SELECT published_json FROM design_templates WHERE id='restaurant'),template_version=2 WHERE store_slug='prueba-mesas'",
    );

    try {
      const product = crypto.randomUUID(),
        base = '/comprar/prueba-mesas',
        qr = '?punto=' + tablePoint;
      raw
        .prepare(
          "INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units,catalog_visible) VALUES(?,'prueba-mesas','Agua de prueba','Bebida',250,?,5,5,1)",
        )
        .run(product, now);
      const first = await request('/auth/google?modo=cliente', {}, now);
      const login = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(first.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: first.headers.getSetCookie()[0].split(';')[0] } },
        now,
        async () => ({ subject: 'qr-browser', email: 'qr-browser@example.com' }),
      );
      const customer = login.headers.getSetCookie().at(-1).split(';')[0];
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'en-GB',
        colorScheme: 'dark',
        viewport: { width: 360, height: 840 },
      });
      const manager = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 1280, height: 840 },
      });
      for (const [tab, auth] of [
        [page, customer],
        [manager, cookie],
      ]) {
        await tab.route('**/*', async (route) => {
          const req = route.request(),
            url = new URL(req.url());
          if (url.origin !== origin) return route.abort();
          const headers = { ...req.headers(), cookie: auth };
          if (req.method() === 'POST') headers.origin = origin;
          const opts = { method: req.method(), headers, body: req.postDataBuffer() ?? undefined };
          let res =
            (await request(url.pathname + url.search, opts, now)) ??
            (await worker.fetch(new Request(url, opts), env));
          // Playwright's intercepted redirects are not a real network server.
          // Verify the actual POST response, then render the redirected GET under the same test origin.
          if (tab === manager && req.method() === 'POST') {
            assert.equal(res.status, 303);
            const next = new URL(res.headers.get('Location'), origin);
            assert.equal(next.origin, origin);
            res = await request(next.pathname + next.search, { headers: { Cookie: auth } }, now);
          }
          return route.fulfill({
            status: res.status,
            headers: Object.fromEntries(res.headers),
            body: Buffer.from(await res.arrayBuffer()),
          });
        });
      }
      await page.goto(origin + base + qr);
      await page.locator('[data-live-buy]').waitFor();
      await manager.goto(origin + '/tiendas/prueba-mesas/modalidad-pedidos');
      const control = manager.locator('section[aria-labelledby=table-orders-title]');
      await control.locator('select').selectOption('0');
      // Submit via the actual control and wait for persisted state.
      await control.getByRole('button', { name: 'Guardar' }).click();
      await manager.waitForFunction(
        () =>
          document.querySelector('section[aria-labelledby=table-orders-title] select')?.value ===
          '0',
      );
      await page.locator('[data-order-mode=catalog]').waitFor({ timeout: 30000 });
      assert.equal(new URL(page.url()).searchParams.get('punto'), tablePoint);
      await page
        .getByText('Menu available to browse. QR ordering temporarily unavailable.', {
          exact: true,
        })
        .waitFor();
      assert.equal(
        await page.locator('[data-live-buy],[data-open-cart],[data-live-sold]').count(),
        0,
      );
      assert.equal(await page.locator('.catalog-grid>li').count(), 1);
      const colors = await page.evaluate(() => ({
        background: getComputedStyle(document.querySelector('main.client-shell')).backgroundColor,
        body: getComputedStyle(document.body).backgroundColor,
        label: getComputedStyle(document.querySelector('.menu-search label')).color,
        card: getComputedStyle(document.querySelector('.menu-search')).backgroundColor,
      }));
      assert.equal(colors.background, 'rgba(0, 0, 0, 0)');
      assert.equal(colors.body, 'rgb(33, 20, 38)');
      assert.notEqual(colors.label, colors.card);
      assert.equal(colors.label, 'rgb(50, 30, 56)');

      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
      );
      await page.getByRole('link', { name: 'Agua de prueba' }).click();
      assert.equal(new URL(page.url()).searchParams.get('punto'), tablePoint);
      assert.equal(await page.locator('[data-detail-form]').count(), 0);
      await page
        .getByText('Menu available to browse. QR ordering temporarily unavailable.', {
          exact: true,
        })
        .waitFor();
      await control.locator('select').selectOption('1');
      await control.getByRole('button', { name: 'Guardar' }).click();
      await manager.waitForFunction(
        () =>
          document.querySelector('section[aria-labelledby=table-orders-title] select')?.value ===
          '1',
      );
      await page.locator('[data-order-mode=full]').waitFor({ timeout: 30000 });
      assert.equal(await page.locator('[data-detail-form]').count(), 1);
      await page.goto(origin + base + '?punto=' + pickupPoint);
      await page.locator('[data-live-buy]').waitFor();
      assert.equal(raw.prepare('SELECT count(*) n FROM customer_orders').get().n, 0);
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
