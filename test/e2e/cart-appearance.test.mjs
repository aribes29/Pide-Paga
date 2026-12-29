import { test } from 'node:test';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'cart icon picker saves independently and live numeric badge follows add and remove at desktop/mobile sizes',
  { timeout: 60000 },
  async () => {
    const { request, raw, env } = setup();
    let browser;
    const servers = [];
    try {
      raw.exec("INSERT INTO stores(slug,name) VALUES ('otra','Otra tienda')");
      const id = crypto.randomUUID();
      raw
        .prepare(
          "INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units,catalog_visible) VALUES(?,'noctiva','Fermento prueba','Demo',350,1,6,6,1)",
        )
        .run(id);
      async function login(subject, email, mode = '') {
        const start = await request('/auth/google' + mode);
        const result = await request(
          '/auth/google/callback?code=fixture&state=' +
            new URL(start.headers.get('Location')).searchParams.get('state'),
          { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
          1000000,
          async () => ({ subject, email }),
        );
        return result.headers.getSetCookie().at(-1).split(';')[0];
      }
      const merchant = await login('icon-owner', owner);
      raw.exec("INSERT INTO store_memberships VALUES ('otra','icon-owner','owner')");
      const customer = await login('icon-client', 'client@example.com', '?modo=cliente');
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      async function makePage(cookie) {
        const server = createServer(async (req, res) => {
          try {
            const chunks = [];
            for await (const chunk of req) chunks.push(chunk);
            const headers = { ...req.headers, cookie };
            if (headers.origin === localOrigin) headers.origin = origin;
            const options = {
              method: req.method,
              headers,
              body: chunks.length ? Buffer.concat(chunks) : undefined,
            };
            const response =
              (await request(req.url, options)) ??
              (await worker.fetch(new Request(origin + req.url, options), env));
            res.writeHead(response.status, Object.fromEntries(response.headers));
            res.end(Buffer.from(await response.arrayBuffer()));
          } catch (error) {
            res.writeHead(500);
            console.error('Fixture request failed', error);
            res.end('Fixture request failed');
          }
        });
        servers.push(server);
        await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
        const localOrigin = 'http://127.0.0.1:' + server.address().port;
        const page = await browser.newPage({
          locale: 'es-ES',
          viewport: { width: 1280, height: 840 },
        });
        page.localOrigin = localOrigin;
        return page;
      }
      const manager = await makePage(merchant);
      manager.setDefaultTimeout(8000);
      manager.setDefaultNavigationTimeout(8000);
      await manager.goto(manager.localOrigin + '/tiendas/noctiva?vista=ajustes');
      await manager.locator('[data-settings-fold="5"] summary').first().click();
      const picker = manager.locator('.settings-cart-icons');
      assert.equal(await picker.locator('input').count(), 12);
      assert.ok(await picker.locator('[value=fun]').isChecked());
      for (const width of [320, 390, 1280]) {
        await manager.setViewportSize({ width, height: 840 });
        assert.equal(
          await manager.evaluate(() => document.documentElement.scrollWidth > innerWidth),
          false,
        );
      }
      await picker.locator('[value=classic]').check();
      await Promise.all([
        manager.waitForURL(/carrito=guardado/),
        picker.getByRole('button', { name: 'Guardar icono' }).click(),
      ]);
      assert.equal(
        raw.prepare("SELECT icon FROM store_cart_appearance WHERE store_slug='noctiva'").get().icon,
        'classic',
      );
      assert.ok(await picker.locator('[value=classic]').isChecked());
      await picker.locator('[value=fun]').check();
      await Promise.all([
        manager.waitForResponse(
          (r) => r.request().method() === 'POST' && r.url().includes('carrito=1'),
        ),
        picker.getByRole('button', { name: 'Guardar icono' }).click(),
      ]);
      assert.equal(
        raw.prepare("SELECT icon FROM store_cart_appearance WHERE store_slug='noctiva'").get().icon,
        'fun',
      );
      const page = await makePage(customer);
      page.setDefaultTimeout(8000);
      await page.goto(page.localOrigin + '/comprar/noctiva');
      const badge = page.locator('[data-cart-badge]');
      const checkHeader = async () => {
        const geometry = await page.locator('.commerce-masthead').evaluate((header) => ({
          top: header.getBoundingClientRect().top,
          spritePosition: getComputedStyle(document.querySelector('.client-cart-sprite')).position,
        }));
        assert.deepEqual(geometry, { top: 0, spritePosition: 'absolute' });
        assert.equal(await page.locator('[data-open-cart] .client-cart-icon').isVisible(), true);
      };
      for (const width of [320, 390, 1280]) {
        await page.setViewportSize({ width, height: 840 });
        await checkHeader();
      }
      const add = page.getByRole('button', { name: 'Añadir Fermento prueba' });
      assert.equal(await badge.textContent(), '0');
      assert.equal(await badge.isVisible(), false);
      assert.equal(await page.locator('[data-open-cart] .client-cart-icon').isVisible(), true);
      assert.equal(await add.locator('.client-cart-icon').getAttribute('data-cart-icon'), 'fun');
      assert.equal(
        await add.locator('.client-add-copy').evaluate((e) => getComputedStyle(e).textTransform),
        'uppercase',
      );
      await add.click();
      await badge.filter({ hasText: /^1$/ }).waitFor();
      await add.click();
      await badge.filter({ hasText: /^2$/ }).waitFor();
      for (const width of [320, 390, 1280]) {
        await page.setViewportSize({ width, height: 840 });
        const geometry = await badge.evaluate((el) => {
          const wrapper = el.parentElement;
          const badge = wrapper.getBoundingClientRect(),
            iconEl = wrapper.nextElementSibling,
            icon = iconEl.getBoundingClientRect();
          const button = el.closest('a').getBoundingClientRect();
          return {
            overIcon:
              badge.top < icon.top &&
              badge.bottom > icon.top + icon.height * 0.25 &&
              Math.abs((badge.left + badge.right - icon.left - icon.right) / 2) < 4,
            inside: badge.left >= button.left && badge.right <= button.right,
            red: getComputedStyle(wrapper, '::before').backgroundColor,
            layering:
              Number(getComputedStyle(wrapper, '::before').zIndex) <
                Number(getComputedStyle(iconEl).zIndex) &&
              Number(getComputedStyle(iconEl).zIndex) < Number(getComputedStyle(el).zIndex),
            overflow: document.documentElement.scrollWidth > innerWidth,
          };
        });
        assert.deepEqual(geometry, {
          overIcon: true,
          inside: true,
          red: 'rgb(213, 17, 39)',
          layering: true,
          overflow: false,
        });
      }
      if (process.env.CART_CAPTURE) {
        await page.locator('.noctiva-quick-feedback').waitFor({ state: 'detached' });
        await page.screenshot({ path: process.env.CART_CAPTURE });
      }
      await page.locator('[data-open-cart]').click();
      await page.getByRole('button', { name: 'Quitar Fermento prueba del carrito' }).click();
      await badge.waitFor({ state: 'hidden' });
      assert.equal(await badge.textContent(), '0');
      await page.reload();
      assert.equal(await badge.textContent(), '0');
      assert.equal(await badge.isVisible(), false);
      await page.goto(page.localOrigin + '/comprar/otra');
      await checkHeader();
      assert.equal(await badge.isVisible(), false);
      assert.equal(
        await page.locator('[data-open-cart] [data-cart-icon]').getAttribute('data-cart-icon'),
        'fine',
      );
    } finally {
      await browser?.close();
      for (const server of servers) await new Promise((resolve) => server.close(resolve));
      raw.close();
    }
  },
);
