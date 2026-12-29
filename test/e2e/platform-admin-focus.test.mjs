import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin } from '../shop-fixture.mjs';

test(
  'Admin: campos obligatorios, 422 y 409 enfocan el control exacto',
  { timeout: 120_000 },
  async () => {
    const { request, raw, env } = setup();
    env.STORE_CREATOR_EMAIL = 'admin-focus@example.com';
    raw
      .prepare('INSERT INTO store_creations (slug,name,google_subject) VALUES (?,?,?)')
      .run('admin-focus-demo', 'Comercio ficticio', 'other-owner');
    raw
      .prepare(
        'INSERT INTO store_operating_settings (store_slug,address,latitude,longitude,home_delivery,radius_km,hours_json) VALUES (?,?,?,?,?,?,?)',
      )
      .run('admin-focus-demo', 'Reus', 41.15, 1.1, 1, 10, '{}');
    async function login(subject, email, customer = false) {
      const start = await request('/auth/google' + (customer ? '?modo=cliente' : ''));
      const res = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(start.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
        1_000_000,
        async () => ({ subject, email }),
      );
      assert.equal(res.status, 303);
      return res.headers.getSetCookie().at(-1).split(';')[0];
    }
    let browser, server;
    try {
      const cookie = await login('focus-admin', env.STORE_CREATOR_EMAIL);
      const email = 'client-focus@example.com';
      await login('focus-client', email, true);
      server = createServer(async (req, res) => {
        try {
          const url = new URL(req.url, origin),
            method = req.method,
            chunks = [];
          for await (const part of req) chunks.push(part);
          const headers = new Headers({ Cookie: cookie });
          for (const name of ['Content-Type', 'Sec-Fetch-Site'])
            if (req.headers[name.toLowerCase()]) headers.set(name, req.headers[name.toLowerCase()]);
          if (method === 'POST') headers.set('Origin', origin);
          const opts = { method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined };
          const response =
            (await request(url.pathname + url.search, opts)) ??
            (await worker.fetch(new Request(url, opts), env));
          res.writeHead(response.status, Object.fromEntries(response.headers));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (error) {
          res.writeHead(500).end(String(error));
        }
      });
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      const base = 'http://127.0.0.1:' + server.address().port + '/mis-tiendas/pide-paga';
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 360, height: 800 },
        reducedMotion: 'reduce',
      });
      await page.goto(base);
      const open = async (n) =>
        page.locator('#seccion-' + n).evaluate((el) => {
          el.open = true;
        });
      const focused = async (id) => {
        await page.waitForFunction((id) => document.activeElement?.id === id, id);
        assert.equal(
          await page.locator('#' + id).evaluate((el) => document.activeElement === el),
          true,
        );
      };
      const invalid = async (id, value, button, status = 422) => {
        const input = page.locator('#' + id);
        await input.fill(value);
        const response = page.waitForResponse(
          (r) => r.request().method() === 'POST' && r.status() === status,
        );
        await page.getByRole('button', { name: button, exact: true }).click();
        await response;
        await page.waitForLoadState('domcontentloaded');
        await focused(id);
        assert.equal(await input.getAttribute('aria-invalid'), 'true');
        assert.equal(await input.inputValue(), value);
      };
      await open(2);
      await page.getByRole('button', { name: 'Consultar usuario', exact: true }).click();
      await focused('lookup-user-email');
      await invalid('lookup-user-email', 'user@localhost', 'Consultar usuario');
      await page.locator('#lookup-user-email').fill(email);
      await page.getByRole('button', { name: 'Consultar usuario', exact: true }).click();
      await page.locator('#confirm-revoke-email').waitFor();
      await page
        .getByRole('button', { name: 'Revocar acceso y cerrar sesiones', exact: true })
        .click();
      await focused('confirm-revoke-email');
      await invalid(
        'confirm-revoke-email',
        'wrong@example.com',
        'Revocar acceso y cerrar sesiones',
      );
      await page.goto(base + '?tienda=admin-focus-demo');
      await page.getByRole('button', { name: 'Preparar invitación', exact: true }).click();
      await focused('owner-email');
      await invalid('owner-email', 'user@localhost', 'Preparar invitación');
      await page.setViewportSize({ width: 1280, height: 840 });
      await open(3);
      await page.getByRole('button', { name: 'Guardar tarifa', exact: true }).click();
      await focused('order-fee');
      await invalid('order-fee', '-1', 'Guardar tarifa');
      await page.locator('#platform-radius').fill('0');
      await page.getByRole('button', { name: 'Guardar límite', exact: true }).click();
      await focused('platform-radius');
      await invalid('platform-radius', '8', 'Guardar límite', 409);
      await open(6);
      await page.locator('#api-budget').fill('');
      await page.getByRole('button', { name: 'Guardar presupuesto', exact: true }).click();
      await focused('api-budget');
      await invalid('api-budget', '-1', 'Guardar presupuesto');
      for (const mode of ['night', 'day'])
        for (const key of ['text', 'accent']) {
          await page.goto(base);
          await open(5);
          const surface = await page.locator('#' + mode + '-surface').inputValue();
          await page.locator('#' + mode + '-background').fill('#123456');
          await invalid(mode + '-' + key, surface, 'Guardar apariencia');
          assert.equal(await page.locator('#' + mode + '-background').inputValue(), '#123456');
        }
      await page.goto(base + '?borrar=admin-focus-demo');
      await page.getByRole('button', { name: 'Enviar a la papelera', exact: true }).click();
      await focused('confirm-store');
      await invalid('confirm-store', 'Otro nombre', 'Enviar a la papelera');
      assert.equal(raw.prepare('SELECT count(*) AS n FROM platform_audit').get().n, 0);
      assert.equal(raw.prepare('SELECT count(*) AS n FROM platform_user_blocks').get().n, 0);
    } finally {
      await browser?.close();
      server?.close();
      raw.close();
    }
  },
);
