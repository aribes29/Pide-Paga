import { createServer } from 'node:https';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { origin, setup } from '../shop-fixture.mjs';
import worker from '../../dist/server/index.js';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');

test(
  'reparto muestra la tarifa en móvil y guarda el pedido pendiente de aceptación',
  { timeout: 30000 },
  async () => {
    const { request, raw, env } = setup();
    const dir = await mkdtemp(join(tmpdir(), 'pide-paga-reparto-'));
    let browser, server;
    try {
      const key = join(dir, 'key.pem'),
        cert = join(dir, 'cert.pem');
      execFileSync(
        'openssl',
        [
          'req',
          '-x509',
          '-newkey',
          'rsa:2048',
          '-nodes',
          '-keyout',
          key,
          '-out',
          cert,
          '-days',
          '1',
          '-subj',
          '/CN=localhost',
        ],
        { stdio: 'ignore' },
      );
      const id = crypto.randomUUID(),
        base = '/comprar/noctiva';
      raw
        .prepare(
          "INSERT INTO store_operating_settings (store_slug,address,latitude,longitude,home_delivery,shipping_cents,minimum_order_cents,lead_hours) VALUES ('noctiva','Reus',41.15,1.10,1,220,350,2)",
        )
        .run();
      raw
        .prepare(
          "INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units) VALUES (?,'noctiva','Producto para reparto','Prueba',450,1,2,2)",
        )
        .run(id);
      const start = await request('/auth/google?modo=cliente');
      const state = new URL(start.headers.get('Location')).searchParams.get('state');
      const authenticated = await request(
        '/auth/google/callback?code=fixture&state=' + state,
        { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
        1000000,
        async () => ({ subject: 'fixture-reparto', email: 'fixture-reparto@gmail.com' }),
      );
      const [name, value] = authenticated.headers.getSetCookie().at(-1).split(';')[0].split('=');
      let localOrigin;
      server = createServer(
        { key: await readFile(key), cert: await readFile(cert) },
        async (req, res) => {
          try {
            const parts = [];
            for await (const part of req) parts.push(part);
            const headers = new Headers();
            for (const [key, value] of Object.entries(req.headers))
              if (typeof value === 'string') headers.set(key, value);
            if (headers.get('origin') === localOrigin) headers.set('origin', origin);
            const options = {
              method: req.method,
              headers,
              body: parts.length ? Buffer.concat(parts) : undefined,
            };
            const response =
              (await request(req.url, options)) ??
              (await worker.fetch(new Request(origin + req.url, options), env));
            res.writeHead(response.status, Object.fromEntries(response.headers));
            res.end(Buffer.from(await response.arrayBuffer()));
          } catch {
            res.writeHead(500).end();
          }
        },
      );
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      localOrigin = 'https://127.0.0.1:' + server.address().port;
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const context = await browser.newContext({
        locale: 'es-ES',
        viewport: { width: 390, height: 844 },
        ignoreHTTPSErrors: true,
        serviceWorkers: 'block',
      });
      await context.addCookies([
        { name, value, url: localOrigin, secure: true, httpOnly: true, sameSite: 'Lax' },
      ]);
      await context.route('**/*', (route) =>
        new URL(route.request().url()).origin === localOrigin ? route.continue() : route.abort(),
      );
      const client = await context.newPage();
      await client.goto(localOrigin + base + '/productos/' + id);
      await client.getByRole('button', { name: /Añadir al (?:carrito|pedido)/ }).click();
      await client.getByRole('link', { name: /Ver pedido.*4,50/ }).click();
      const dialog = client.getByRole('dialog', { name: 'Tu pedido' });
      await dialog.getByRole('radio', { name: /A domicilio/ }).check();
      assert.match(await dialog.locator('[data-shipping]').innerText(), /2,20/);
      assert.match(await dialog.locator('[data-full-cart-total]').innerText(), /6,70/);
      assert.match(
        await dialog.getByRole('button', { name: /Realizar pedido/ }).innerText(),
        /6,70/,
      );
      await dialog.getByLabel('Dirección para entrega').fill('Calle de prueba, 1, Reus');
      await dialog.getByRole('button', { name: /Realizar pedido/ }).click();
      await client.getByText(/Pendiente de aceptación por la tienda/).waitFor();
      assert.deepEqual(
        {
          ...raw
            .prepare('SELECT total_cents,shipping_cents,delivery_status FROM customer_orders')
            .get(),
        },
        { total_cents: 670, shipping_cents: 220, delivery_status: 'unverified' },
      );
    } finally {
      await browser?.close();
      if (server) {
        server.closeAllConnections();
        server.close();
      }
      raw.close();
      await rm(dir, { recursive: true, force: true });
    }
  },
);
