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
      const clientStart = await request('/auth/google?modo=cliente');
      const clientLogin = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(clientStart.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: clientStart.headers.getSetCookie()[0].split(';')[0] } },
        1000000,
        async () => ({ subject: 'onboarding-client-fixture', email: 'client@example.org' }),
      );
      const customerCookie = clientLogin.headers
        .getSetCookie()
        .find((c) => c.startsWith('__Host-pide-paga-customer='))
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
        headers.set('Cookie', cookie + '; ' + customerCookie);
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
      // Check the actual server redirect separately because the intercepted browser
      // does not transport empty 303 responses. Then exercise the target and old query links.
      const legacy = await request('/mis-tiendas/nueva', { headers: { Cookie: cookie } });
      assert.equal(legacy.status, 303);
      assert.equal(legacy.headers.get('Location'), '/mis-tiendas/nueva/importar');
      // Bookmarked classic and former opt-in URLs must all enter the same assistant.
      for (const path of [
        legacy.headers.get('Location'),
        '/mis-tiendas/nueva/importar?asistente=0',
        '/mis-tiendas/nueva/importar?asistente=1',
      ]) {
        await page.goto(origin + path);
        await page.getByRole('heading', { name: '¿Tienes página web?' }).waitFor();
        assert.equal(await page.locator('#subida').isVisible(), false);
        assert.equal(
          await page
            .getByRole('link', { name: /experimental|Importar carta y revisar borrador/ })
            .count(),
          0,
        );
      }
      await page.goto(origin + '/mis-tiendas');
      await page.getByRole('link', { name: 'Crear tienda', exact: true }).click();
      await page.waitForURL(origin + '/mis-tiendas/nueva/importar');
      await page.getByRole('heading', { name: '¿Tienes página web?' }).waitFor();
      assert.equal(
        await page
          .getByRole('link', { name: /experimental|Importar carta y revisar borrador/ })
          .count(),
        0,
      );
      await page.getByRole('button', { name: 'No tengo página web', exact: true }).click();
      await page.getByRole('button', { name: 'Pegar texto' }).click();
      await page
        .getByRole('textbox', { name: 'Texto de tu carta' })
        .fill(
          'Nombre: Brasa de prueba\nTipo: Hamburguesería\n# Principales\nClásica - 8,50 € - Descripción original',
        );
      await page.getByRole('button', { name: 'Analizar mi carta' }).click();
      await page.getByRole('heading', { name: 'Esto es lo que tenemos' }).waitFor();
      assert.equal(
        raw.prepare("SELECT count(*) n FROM stores WHERE slug='brasa-de-prueba'").get().n,
        0,
      );
      await page.getByRole('button', { name: 'Ver mi tienda' }).click();
      await page
        .getByRole('combobox', { name: 'Tipo de comercio propuesto' })
        .selectOption('hamburgueseria');
      await page.getByRole('button', { name: 'Confirmar categoría' }).click();
      await page.getByRole('button', { name: 'Carta y pedidos', exact: true }).click();
      await page.locator('.vista').getByRole('heading', { name: 'Brasa de prueba' }).waitFor();
      await page.getByRole('button', { name: 'Guardar borrador' }).click();
      await page.getByText('Borrador guardado en tu cuenta.').waitFor();
      await page.reload();
      await page.getByRole('button', { name: 'Continuar borrador guardado' }).click();
      await page.locator('.vista').getByRole('heading', { name: 'Brasa de prueba' }).waitFor();
      await page.getByRole('button', { name: 'Continuar', exact: true }).click();
      await page.getByRole('heading', { name: 'Confirmación de la tienda' }).waitFor();
      await page.getByText('1 productos visibles · 0 pendientes y ocultos').waitFor();
      await page
        .getByRole('checkbox', {
          name: 'Confirmo publicar solo los productos válidos y guardar los pendientes.',
        })
        .check();
      await page.getByRole('button', { name: 'Crear tienda con este catálogo' }).click();
      await page.waitForURL(origin + '/comprar/brasa-de-prueba');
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
