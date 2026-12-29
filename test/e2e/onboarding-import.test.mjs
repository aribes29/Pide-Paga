import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'Crear tienda + importa, conserva el borrador y crea la tienda desde Edge/Chromium',
  { timeout: 60_000 },
  async () => {
    const { request, raw, env } = setup();
    env.STORE_CREATOR_EMAIL = owner;
    let browser, page;
    try {
      const first = await request('/auth/google');
      const flow = first.headers.getSetCookie()[0].split(';')[0];
      const state = new URL(first.headers.get('Location')).searchParams.get('state');
      const login = await request(
        '/auth/google/callback?code=fixture&state=' + state,
        { headers: { Cookie: flow } },
        1_000_000,
        async () => ({ subject: 'browser-onboarding-merchant', email: owner }),
      );
      const cookie = login.headers
        .getSetCookie()
        .find((c) => c.startsWith('__Host-noctiva-merchant='))
        .split(';')[0];
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      page = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 390, height: 844 },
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
      await page.goto(origin + '/mis-tiendas');
      await page.getByRole('link', { name: 'Crear tienda', exact: true }).click();
      await page.getByRole('link', { name: 'Importar carta y revisar borrador' }).click();
      await page
        .getByLabel('Pegar texto')
        .fill(
          'Nombre: Brasa de prueba\nTipo: Hamburguesería\n# Principales\nClásica - 8,50 € - Descripción original',
        );
      await page.getByRole('button', { name: 'Preparar borrador' }).click();
      await page
        .getByRole('heading', { name: 'Revisa tu tienda' })
        .waitFor({ timeout: 8000 })
        .catch(async (e) => {
          throw new Error(
            JSON.stringify({
              errors,
              status: await page.locator('#mensaje').textContent(),
              mode: await page.locator('#modo').textContent(),
            }),
            { cause: e },
          );
        });
      assert.equal(
        raw.prepare("SELECT count(*) n FROM stores WHERE slug='brasa-de-prueba'").get().n,
        0,
      );
      await page.getByRole('button', { name: 'Productos', exact: true }).click();
      assert.equal((await page.locator('#paso input').filter({ visible: true }).count()) > 0, true);
      await page.getByRole('button', { name: 'Guardar borrador' }).click();
      await page.getByText('Borrador guardado en este navegador.').waitFor();
      await page.reload();
      await page.getByRole('button', { name: 'Continuar borrador guardado' }).click();
      await page.getByRole('button', { name: 'Aspecto y vista previa' }).click();
      await page.getByRole('checkbox', { name: /He revisado los productos/ }).check();
      await page.getByRole('button', { name: 'Crear tienda con este catálogo' }).click();
      await page.waitForURL(origin + '/tiendas/brasa-de-prueba');
      assert.equal(
        raw.prepare("SELECT template FROM store_menu_imports WHERE slug='brasa-de-prueba'").get()
          .template,
        'brasa',
      );
      const row = raw
        .prepare(
          "SELECT name,description,price_cents,sale_units FROM store_products WHERE store_slug='brasa-de-prueba'",
        )
        .get();
      assert.deepEqual(
        { ...row },
        { name: 'Clásica', description: 'Descripción original', price_cents: 850, sale_units: 0 },
      );
      assert.deepEqual(errors, []);
    } finally {
      await page?.unrouteAll({ behavior: 'ignoreErrors' });
      await browser?.close();
      raw.close();
    }
  },
);
