import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'Acordeones y estados de revisión coinciden con filtros y precios',
  { timeout: 120_000 },
  async () => {
    const { request, raw, env } = setup();
    env.STORE_CREATOR_EMAIL = owner;
    let browser;
    try {
      const first = await request('/auth/google');
      const flow = first.headers.getSetCookie()[0].split(';')[0];
      const state = new URL(first.headers.get('Location')).searchParams.get('state');
      const login = await request(
        '/auth/google/callback?code=fixture&state=' + state,
        { headers: { Cookie: flow } },
        1_000_000,
        async () => ({ subject: 'compact-review-merchant', email: owner }),
      );
      const cookie = login.headers
        .getSetCookie()
        .find((c) => c.startsWith('__Host-noctiva-merchant='))
        .split(';')[0];
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 390, height: 720 },
      });
      const errors = [];
      page.on('pageerror', (err) => errors.push(err.message));
      await page.route(origin + '/**', async (route) => {
        const req = route.request(),
          url = new URL(req.url()),
          method = req.method();
        const headers = new Headers(await req.allHeaders());
        headers.set('Cookie', cookie);
        if (method === 'POST') headers.set('Origin', origin);
        const options = { method, headers, body: req.postDataBuffer() ?? undefined };
        const response =
          (await request(url.pathname + url.search, options)) ??
          (await worker.fetch(new Request(url, options), env));
        if (method === 'POST' && !response.ok)
          errors.push(
            JSON.stringify({
              path: url.pathname,
              status: response.status,
              contentType: headers.get('Content-Type'),
              fetchSite: headers.get('Sec-Fetch-Site'),
            }),
          );
        return route.fulfill({
          status: response.status,
          headers: Object.fromEntries(response.headers),
          body: Buffer.from(await response.arrayBuffer()),
        });
      });

      await page.goto(origin + '/mis-tiendas/nueva/importar');
      await page.getByRole('button', { name: 'No tengo página web', exact: true }).click();
      await page.getByRole('button', { name: 'Pegar texto' }).click();
      await page
        .getByRole('textbox', { name: 'Texto de tu carta' })
        .fill(
          'Comercio: Prueba de categorías\nEntrantes\nSopa 2,50 €\nPostres\nFlan 0,00 €\nBebidas\nAgua 1,50 €',
        );
      await page.getByRole('button', { name: 'Analizar mi carta' }).click();
      await page.getByRole('button', { name: 'Revisar datos' }).click();
      await page.getByRole('button', { name: 'Confirmar categoría' }).click();
      await page.getByRole('button', { name: 'Carta y pedidos', exact: true }).click();
      await page.getByRole('button', { name: 'Sí, es correcto' }).click();
      await page.getByRole('button', { name: 'Configurar más tarde' }).click();
      await page.getByRole('button', { name: 'Configurar más tarde' }).click();
      const panel = page.locator('#asistente-progresivo[data-state=productos]');
      await panel.waitFor();
      assert.equal(await panel.locator('details[data-review-category]').count(), 3);
      await panel.getByText('Confirmados: 2 · Pendientes: 1', { exact: true }).waitFor();
      assert.equal(await panel.locator('.revision-pending-row').count(), 1);
      assert.equal(
        await panel.getByRole('button', { name: 'Confirmar precio', exact: true }).count(),
        0,
      );
      const dessert = panel.locator('[data-review-category=postres]');
      await dessert.locator('summary').click();
      assert.equal(await dessert.getAttribute('open'), null);
      await panel.getByRole('button', { name: 'Ir al primer pendiente' }).click();
      const field = panel.locator('[data-product-field=precio]');
      assert.equal(await field.evaluate((e) => document.activeElement === e), true);
      assert.equal(await field.inputValue(), '0');
      await field.fill('3.5');
      await panel.getByText('Confirmados: 3 · Pendientes: 0', { exact: true }).waitFor();
      await panel.getByRole('button', { name: 'Todos', exact: true }).click();
      assert.equal(await panel.locator('.revision-pending-row').count(), 0);
      assert.equal(
        raw.prepare("SELECT count(*) n FROM stores WHERE slug='prueba-de-categorias'").get().n,
        0,
      );
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
