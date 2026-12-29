import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { once } from 'node:events';
import worker from '../../dist/server/index.js';
import { origin } from '../shop-fixture.mjs';
import { tableFixture, path, tablePoint, tableSlug } from '../table-layout-fixture.mjs';

test(
  'mesas: navegación autorizada, arrastrar, teclado, enlace QR, móvil y persistencia',
  { timeout: 30000 },
  async () => {
    const { request, raw, env, cookie, now } = await tableFixture();
    let browser, server;
    try {
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
        args: ['--no-sandbox'],
      });
      server = createServer(async (req, res) => {
        try {
          const url = new URL(req.url, origin),
            chunks = [];
          for await (const chunk of req) chunks.push(chunk);
          const headers = new Headers({ Cookie: cookie });
          for (const name of ['Content-Type', 'Sec-Fetch-Site'])
            if (req.headers[name.toLowerCase()]) headers.set(name, req.headers[name.toLowerCase()]);
          if (req.method === 'POST') headers.set('Origin', origin);
          const options = {
            method: req.method,
            headers,
            body: chunks.length ? Buffer.concat(chunks) : undefined,
          };
          const response =
            (await request(url.pathname + url.search, options, now)) ??
            (await worker.fetch(new Request(url, options), env));
          res.writeHead(response.status, Object.fromEntries(response.headers));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (error) {
          res.writeHead(500).end(String(error));
        }
      });
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      const base = 'http://127.0.0.1:' + server.address().port;
      const page = await browser.newPage({
        viewport: { width: 1280, height: 800 },
        locale: 'es-ES',
      });
      const errors = [];
      page.on('pageerror', (error) => errors.push(String(error)));
      await page.goto(base + '/tiendas/' + tableSlug);
      await page.locator('[data-mesas-nav]').waitFor({ state: 'visible' });
      await page.locator('[data-mesas-nav]').click();
      await page.locator('[data-mesas-add]').click();
      const shape = page.locator('[data-table-id]');
      await shape.waitFor();
      await shape.press('ArrowRight');
      const before = await shape.boundingBox();
      await page.mouse.move(before.x + 30, before.y + 30);
      await page.mouse.down();
      await page.mouse.move(before.x + 130, before.y + 90, { steps: 5 });
      await page.mouse.up();
      const moved = await shape.boundingBox();
      assert.ok(moved.x > before.x + 50 && moved.y > before.y + 30);
      await page.locator('[data-table-number]').fill('8');
      await page.locator('[data-table-capacity]').fill('6');
      await page.locator('[data-table-qr]').selectOption(tablePoint);
      await page.locator('[data-mesas-save]').click();
      await page.getByText('Plano guardado', { exact: true }).waitFor();
      const saved = JSON.parse(
        raw.prepare('SELECT layout_json FROM store_table_layouts').get().layout_json,
      );
      assert.deepEqual([saved[0].number, saved[0].capacity, saved[0].pointId], [8, 6, tablePoint]);
      assert.ok(saved[0].x > 35 && saved[0].y > 0);
      await page.reload();
      await shape.waitFor();
      assert.match(await shape.innerText(), /MESA1[\s\S]*6/);
      for (const [lang, title] of [
        ['ca', 'Gestió de taules'],
        ['fr', 'Gestion des tables'],
        ['de', 'Tischverwaltung'],
        ['nl', 'Tafelbeheer'],
        ['en', 'Table management'],
      ]) {
        await page.locator('[data-language-picker]').selectOption(lang);
        await page.getByText(title, { exact: true }).waitFor();
      }
      await page.getByText('Table management', { exact: true }).waitFor();
      await page.locator('[data-platform-theme-toggle]').click();
      await page.setViewportSize({ width: 360, height: 800 });
      assert.ok(
        await page
          .locator('.table-layout-panel')
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 2),
      );
      const phone = await browser.newPage({
        viewport: { width: 360, height: 800 },
        hasTouch: true,
        isMobile: true,
        locale: 'es-ES',
      });
      await phone.goto(base + path);
      const touchShape = phone.locator('[data-table-id]');
      await touchShape.scrollIntoViewIfNeeded();
      const bounds = await touchShape.boundingBox();
      const touch = await phone.context().newCDPSession(phone);
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: bounds.x + 20, y: bounds.y + 20 }],
      });
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: bounds.x + 65, y: bounds.y + 70 }],
      });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      const touchMoved = await touchShape.boundingBox();
      assert.ok(touchMoved.x > bounds.x + 20 && touchMoved.y > bounds.y + 20);
      await phone.locator('[data-mesas-save]').click();
      await phone.getByText('Plano guardado', { exact: true }).waitFor();
      await phone.close();
      await page.reload();
      await shape.click();
      await page.locator('[data-mesas-remove]').click();
      await page.locator('[data-mesas-save]').click();
      await page.getByText('Plan saved', { exact: true }).waitFor();
      assert.equal(
        raw.prepare('SELECT active FROM delivery_points WHERE id=?').get(tablePoint).active,
        1,
      );
      assert.deepEqual(
        JSON.parse(raw.prepare('SELECT layout_json FROM store_table_layouts').get().layout_json),
        [],
      );
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      server?.close();
      raw.close();
    }
  },
);
