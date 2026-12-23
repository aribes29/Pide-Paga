import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { once } from 'node:events';
import worker from '../../dist/server/index.js';
import { setup, origin } from '../shop-fixture.mjs';

test(
  'consumo API: móvil, presupuesto editable, cambios de contador sin recargar',
  { timeout: 60_000 },
  async () => {
    const { request, raw, env } = setup();
    env.STORE_CREATOR_EMAIL = 'admin@example.com';
    let browser, server;
    const now = Date.now();
    try {
      const first = await request('/auth/google', {}, now);
      const signed = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(first.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: first.headers.getSetCookie()[0].split(';')[0] } },
        now,
        async () => ({ subject: 'budget-admin', email: 'admin@example.com' }),
      );
      const cookie = signed.headers
        .getSetCookie()
        .find((c) => c.startsWith('__Host-noctiva-merchant='))
        .split(';')[0];
      env.CLOUDFLARE_BROWSER_RUN_ACCOUNT_ID = 'a'.repeat(32);
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 360, height: 800 },
        reducedMotion: 'reduce',
      });
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      server = createServer(async (req, res) => {
        try {
          const url = new URL(req.url, origin),
            method = req.method,
            chunks = [];
          for await (const part of req) chunks.push(part);
          const headers = new Headers();
          headers.set('Cookie', cookie);
          for (const name of ['Content-Type', 'Sec-Fetch-Site'])
            if (req.headers[name.toLowerCase()]) headers.set(name, req.headers[name.toLowerCase()]);
          if (method === 'POST') headers.set('Origin', origin);
          const options = {
            method,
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
      await page.goto(
        'http://127.0.0.1:' + server.address().port + '/mis-tiendas/pide-paga?consumo=1',
      );
      const section = page.locator('#seccion-6');
      assert.equal(await section.getAttribute('open'), '');
      const input = page.getByLabel('Presupuesto global mensual (€)');
      assert.equal(await input.inputValue(), '0.00');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await input.fill('50');
      await page.getByRole('button', { name: 'Guardar presupuesto' }).click();
      await page.waitForURL(/guardado=presupuesto/);
      assert.equal(await input.inputValue(), '50.00');
      assert.equal(
        raw.prepare('SELECT monthly_cents FROM platform_api_budget').get().monthly_cents,
        5000,
      );
      const d = new Date(now),
        period = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
      raw
        .prepare('INSERT INTO platform_api_spend VALUES(?,?,?,?,?)')
        .run('demo', 'translation', period, 50_000_000, now);
      raw
        .prepare('INSERT INTO store_catalog_translation_usage VALUES(?,?,?,?,?)')
        .run('demo', 'noctiva', period, 1234, now);
      const before = page.url();
      await page.locator('[data-api-refresh]').click();
      await page.waitForFunction(
        () =>
          document
            .querySelector('[data-api-usage=translation]')
            .textContent.includes('1234 caracteres') &&
          document
            .querySelector('[data-api-spend-summary]')
            .textContent.includes('Gasto adicional bloqueado'),
      );
      assert.equal(page.url(), before);
      assert.equal(await input.inputValue(), '50.00');
      await page.setViewportSize({ width: 1280, height: 800 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      server?.close();
      raw.close();
    }
  },
);
