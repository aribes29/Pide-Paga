import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin } from '../shop-fixture.mjs';

test(
  'la pestaña de un cliente expulsado vuelve al inicio sin SSE',
  { timeout: 35000 },
  async () => {
    const { request, raw, env } = setup();
    env.STORE_CREATOR_EMAIL = 'admin-vigilancia@example.com';
    let browser;
    async function login(subject, email, asCustomer = false) {
      const first = await request(
        '/auth/google' + (asCustomer ? '?modo=cliente' : ''),
        {},
        Date.now(),
      );
      const flow = first.headers.getSetCookie().at(0).split(';')[0];
      const state = new URL(first.headers.get('Location')).searchParams.get('state');
      const response = await request(
        '/auth/google/callback?code=fixture&state=' + state,
        { headers: { Cookie: flow } },
        Date.now(),
        async () => ({ subject, email }),
      );
      assert.equal(response.status, 303);
      return response.headers.getSetCookie().at(-1).split(';')[0];
    }
    try {
      const email = 'cliente-vigilancia@example.com';
      const admin = await login('admin-vigilancia', 'admin-vigilancia@example.com');
      const customer = await login('cliente-vigilancia', email, true);
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 360, height: 800 },
      });
      await page.route('**/*', async (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        const response = await worker.fetch(
          new Request(url, { headers: { Cookie: customer } }),
          env,
        );
        return route.fulfill({
          status: response.status,
          headers: Object.fromEntries(response.headers),
          body: Buffer.from(await response.arrayBuffer()),
        });
      });
      const firstPing = page.waitForResponse(
        (r) => r.url().includes('/sesion/estado') && r.status() === 204,
      );
      await page.goto(origin + '/comprar');
      await firstPing;
      const moved = page.waitForURL(/sesion=finalizada/, { timeout: 10000 });
      const changed = await request(
        '/mis-tiendas/pide-paga',
        {
          method: 'POST',
          headers: { Cookie: admin, Origin: origin },
          body: new URLSearchParams({ action: 'revoke-user', email, confirm_email: email }),
        },
        Date.now(),
      );
      assert.equal(changed.status, 200);
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await moved;
      await page.getByText('Tu sesión ya no está activa.').waitFor();
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
