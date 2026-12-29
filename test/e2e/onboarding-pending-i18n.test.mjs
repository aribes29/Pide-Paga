import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'La revisión pendiente cambia de idioma y enfoca el precio erróneo sin perder valores',
  { timeout: 60_000 },
  async () => {
    const { request, raw, env } = setup();
    let browser;
    try {
      const first = await request('/auth/google');
      const flow = first.headers.getSetCookie()[0].split(';')[0];
      const state = new URL(first.headers.get('Location')).searchParams.get('state');
      const login = await request(
        '/auth/google/callback?code=fixture&state=' + state,
        { headers: { Cookie: flow } },
        1_000_000,
        async () => ({ subject: 'pending-localized-owner', email: owner }),
      );
      const cookie = login.headers
        .getSetCookie()
        .find((c) => c.startsWith('__Host-noctiva-merchant='))
        .split(';')[0];
      const id = crypto.randomUUID();
      raw
        .prepare(
          "INSERT INTO store_onboarding_pending_products(store_slug,id,payload_json) VALUES ('noctiva',?,?)",
        )
        .run(
          id,
          JSON.stringify({
            nombre: 'Plato de ejemplo',
            categoria: 'Prueba',
            precio: '',
            precioConflicto: true,
            descripcion: 'Descripción original',
            ingredientes: '',
            extras: [],
            preciosCandidatos: [{ precio: '3,00', original: '3,00 €', fuente: 'web' }],
          }),
        );
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 390, height: 844 },
      });
      await page.route(origin + '/**', async (route) => {
        const req = route.request(),
          url = new URL(req.url()),
          method = req.method();
        const headers = new Headers(await req.allHeaders());
        headers.set('Cookie', cookie);
        if (method === 'POST') headers.set('Origin', origin);
        const opts = { method, headers, body: req.postDataBuffer() ?? undefined };
        const response =
          (await request(url.pathname + url.search, opts)) ??
          (await worker.fetch(new Request(url, opts), env));
        return route.fulfill({
          status: response.status,
          headers: Object.fromEntries(response.headers),
          body: Buffer.from(await response.arrayBuffer()),
        });
      });
      await page.goto(origin + '/tiendas/noctiva/productos/pendientes');
      assert.equal(await page.getByText('Plato de ejemplo', { exact: true }).count(), 1);
      assert.equal(await page.locator('[data-language-picker]').count(), 1);
      await page.getByRole('combobox', { name: 'Idioma / Language' }).selectOption('en');
      await page.getByRole('button', { name: 'Save validated product' }).waitFor();
      await page.getByRole('combobox', { name: 'Idioma / Language' }).selectOption('nl');
      await page.getByRole('button', { name: 'Gecontroleerd product opslaan' }).waitFor();
      await page.getByRole('combobox', { name: 'Idioma / Language' }).selectOption('en');
      await page.locator('input[name=name]').fill('Nombre editado');
      await page.locator('input[name=price]').fill('-5');
      await page.locator('input[name=confirm]').check();
      await page.getByRole('button', { name: 'Save validated product' }).click();
      await page
        .locator('[id^=pending-error-]')
        .getByText('Enter a price in euros above zero, with up to two decimals.', { exact: true })
        .waitFor();
      assert.equal(
        await page.locator('input[name=price]').evaluate((el) => el === document.activeElement),
        true,
      );
      assert.equal(await page.locator('input[name=name]').inputValue(), 'Nombre editado');
      assert.equal(await page.locator('input[name=price]').inputValue(), '-5');
      assert.equal(await page.locator('input[name=price]').getAttribute('aria-invalid'), 'true');
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
