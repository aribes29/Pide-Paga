import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { origin } from '../shop-fixture.mjs';
import { tableFixture, tableSlug, tablePoint, pickupPoint } from '../table-layout-fixture.mjs';

test(
  'Ajustes configura mostrador real y desde la carta se puede pedir para llevar sin QR o con el mismo QR',
  { timeout: 60000 },
  async () => {
    const { request, raw, env, cookie, now } = await tableFixture();
    let browser;
    try {
      const base = '/comprar/' + tableSlug,
        admin = '/tiendas/' + tableSlug,
        counter = crypto.randomUUID(),
        product = crypto.randomUUID();
      raw
        .prepare(
          "INSERT INTO delivery_points(id,store_slug,kind,code,name) VALUES (?,?,'pickup','MOSTRADOR','Mostrador de prueba')",
        )
        .run(counter, tableSlug);
      raw
        .prepare(
          "INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units,catalog_visible) VALUES(?,?,'Agua de prueba','Bebida',250,?,5,5,1)",
        )
        .run(product, tableSlug, now);
      raw
        .prepare('UPDATE store_operating_settings SET pickup_enabled=0 WHERE store_slug=?')
        .run(tableSlug);
      const start = await request('/auth/google?modo=cliente', {}, now);
      const logged = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(start.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
        now,
        async () => ({ subject: 'takeaway-ui', email: 'takeaway-ui@example.com' }),
      );
      const customer = logged.headers.getSetCookie().at(-1).split(';')[0];
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const manager = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 360, height: 840 },
        reducedMotion: 'reduce',
      });
      const buyer = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 360, height: 840 },
        reducedMotion: 'reduce',
      });
      let confirmedLocation;
      let confirmedOrder;
      const checkoutResolved = () =>
        new Promise((resolve) => {
          confirmedOrder = resolve;
        });
      manager.setDefaultTimeout(8000);
      buyer.setDefaultTimeout(8000);
      for (const [tab, auth] of [
        [manager, cookie],
        [buyer, customer],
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
          if (
            tab === buyer &&
            req.method() === 'POST' &&
            url.pathname.endsWith('/realizar-pedido')
          ) {
            assert.equal(res.status, 303);
            confirmedLocation = res.headers.get('Location');
            confirmedOrder?.(confirmedLocation);
          }
          if (tab === manager && req.method() === 'POST' && res.status === 303) {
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
      await manager.goto(origin + admin + '?vista=ajustes');
      const services = manager.locator('[data-service-settings]');
      await services.getByText('Servicio en mesa', { exact: true }).waitFor();
      await services.getByText('Para llevar', { exact: true }).waitFor();
      assert.match(await services.locator('[data-table-service]').innerText(), /Mesas activas: 1/);
      assert.match(await services.locator('[data-takeaway-service]').innerText(), /Desactivado/);
      await services
        .locator('[data-takeaway-service]')
        .getByRole('link', { name: 'Configurar' })
        .click();
      const setting = manager.locator('#service-takeaway');
      await setting.locator('select[name=digital]').selectOption('1');
      await setting.locator('select[name=counter]').selectOption(counter);
      const [saved] = await Promise.all([
        manager.waitForResponse(
          (response) =>
            response.request().method() === 'POST' &&
            new URL(response.url()).pathname === admin + '/modalidad-pedidos',
        ),
        setting.getByRole('button', { name: 'Guardar' }).click(),
      ]);
      assert.equal(saved.status(), 200);
      assert.equal(
        raw.prepare('SELECT takeaway_point_id FROM stores WHERE slug=?').get(tableSlug)
          .takeaway_point_id,
        counter,
      );
      await manager.goto(origin + admin + '?vista=ajustes');
      assert.match(
        await services.locator('[data-takeaway-service]').innerText(),
        /Mostrador de prueba/,
      );
      for (const width of [320, 1280]) {
        await manager.setViewportSize({ width, height: 840 });
        assert.equal(
          await manager.evaluate(() => document.documentElement.scrollWidth > innerWidth),
          false,
        );
        if (process.env.SETTINGS_CAPTURE_DIR)
          await services.screenshot({
            path: process.env.SETTINGS_CAPTURE_DIR + '/service-modes-' + width + '.png',
          });
      }
      const add = () => buyer.locator('[data-live-buy] button').first().click();
      await buyer.goto(origin + base);
      assert.equal(new URL(buyer.url()).searchParams.has('punto'), false);
      await buyer.locator('[data-live-buy]').waitFor();
      await add();
      await buyer.locator('[data-open-cart]').click();
      const point = buyer.locator('#checkout-point');
      await point.waitFor();
      assert.equal(await point.locator('option[value="' + pickupPoint + '"]').count(), 0);
      for (const [code, label] of [
        ['es', 'Para llevar'],
        ['ca', 'Per emportar'],
        ['en', 'Takeaway'],
        ['fr', 'À emporter'],
        ['de', 'Zum Mitnehmen'],
        ['nl', 'Afhalen'],
      ]) {
        await buyer.locator('[data-language-picker]').selectOption(code);
        await point.locator('option[value=para-llevar]').waitFor({ state: 'attached' });
        assert.equal(await point.locator('option[value=para-llevar]').textContent(), label);
      }
      await buyer.locator('[data-language-picker]').selectOption('es');
      await point.selectOption('para-llevar');
      const finish = checkoutResolved();
      await buyer.getByRole('button', { name: /Realizar pedido/ }).click();
      await finish;
      // The intercepted fetch cannot reliably simulate HTTP redirects. Confirm the actual 303 then follow its real receipt URL.
      assert.equal(new URL(confirmedLocation, origin).searchParams.get('punto'), counter);
      assert.match(
        await (await request(confirmedLocation, { headers: { Cookie: customer } }, now)).text(),
        /data-order-receipt/,
      );
      await buyer.goto(origin + confirmedLocation);
      assert.equal(
        raw.prepare('SELECT delivery_point_id FROM customer_orders').get().delivery_point_id,
        counter,
      );
      await buyer.goto(origin + base + '?punto=' + counter);
      await add();
      await buyer.locator('[data-open-cart]').click();
      await point.waitFor();
      assert.equal(await point.inputValue(), 'para-llevar');
      const finishQr = checkoutResolved();
      await buyer.getByRole('button', { name: /Realizar pedido/ }).click();
      await finishQr;
      assert.equal(new URL(confirmedLocation, origin).searchParams.get('punto'), counter);
      await buyer.goto(origin + confirmedLocation);
      assert.equal(
        raw.prepare('SELECT count(*) n FROM customer_orders WHERE delivery_point_id=?').get(counter)
          .n,
        2,
      );
      await manager.goto(origin + admin + '/modalidad-pedidos#service-takeaway');
      await setting.locator('select[name=digital]').selectOption('0');
      const [disabled] = await Promise.all([
        manager.waitForResponse(
          (response) =>
            response.request().method() === 'POST' &&
            new URL(response.url()).pathname === admin + '/modalidad-pedidos',
        ),
        setting.getByRole('button', { name: 'Guardar' }).click(),
      ]);
      assert.equal(disabled.status(), 200);
      await buyer.goto(origin + base + '?punto=' + counter);
      await buyer
        .getByText(
          'Los pedidos en este punto están desactivados temporalmente. Puedes consultar la carta.',
          { exact: true },
        )
        .waitFor();
      assert.equal(await buyer.locator('[data-live-buy],[data-open-cart]').count(), 0);
      await buyer.goto(origin + base + '?punto=' + tablePoint);
      await buyer.locator('[data-live-buy]').waitFor();
      assert.equal(
        await buyer.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
      );
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
