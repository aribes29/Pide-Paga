import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'Revision progresiva desde alta manual, corrige identidad y horario, controla precios y guarda sin publicar',
  { timeout: 60_000 },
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
        async () => ({ subject: 'browser-onboarding-merchant', email: owner }),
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

      await page.goto(origin + '/mis-tiendas/nueva');
      await page.getByRole('link', { name: /Crear tienda paso a paso/ }).click();
      await page.getByRole('button', { name: 'No', exact: true }).click();
      await page.getByRole('button', { name: 'Pegar texto' }).click();
      await page
        .getByRole('textbox', { name: 'Pegar texto' })
        .fill(
          'Nombre: Bar de prueba\nTipo: Bar / cocteleria\n# Bebidas\nAgua - 2,50 \u20ac - Sin gas',
        );
      await page.getByRole('button', { name: 'Carta completa' }).click();
      await page.getByRole('button', { name: 'Revisar datos' }).click();
      await page.getByRole('button', { name: 'Confirmar categor\u00eda' }).click();
      await page.getByRole('heading', { name: /Es correcto el nombre/ }).waitFor();
      await page.getByText('Bar de prueba', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Corregir', exact: true }).click();
      await page.getByRole('textbox', { name: 'Nombre del comercio' }).fill('Bar corregido');
      await page.getByRole('button', { name: 'Guardar y continuar' }).click();
      await page.getByRole('heading', { name: /Es correcta la direcci/ }).waitFor();
      await page
        .getByRole('textbox', { name: 'Direcci\u00f3n del comercio' })
        .fill('Calle de prueba, Reus');
      await page.getByRole('button', { name: 'Guardar borrador' }).click();
      await page.getByText('Borrador guardado', { exact: true }).waitFor();
      await page.reload();
      await page.getByRole('button', { name: 'Continuar borrador guardado' }).click();
      await page.getByRole('heading', { name: /Es correcta la direcci/ }).waitFor();
      await page.getByText('Calle de prueba, Reus', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'S\u00ed, es correcto' }).click();
      await page.getByRole('button', { name: 'Editar horario' }).click();
      await page.getByLabel('Lunes', { exact: true }).fill('10:00-14:00, 17:00-20:00');
      await page.getByRole('button', { name: 'Guardar y continuar' }).click();
      await page.getByRole('heading', { name: 'Revisar productos y precios' }).waitFor();
      assert.deepEqual(await page.locator('.revision-tabla th').allTextContents(), [
        'Nombre',
        'Precio (\u20ac)',
        'Categor\u00eda',
        'Descripci\u00f3n',
      ]);
      for (const width of [360, 1280]) {
        await page.setViewportSize({ width, height: 844 });
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          true,
        );
        assert.equal(await page.locator('.revision-tabla tbody tr').count(), 1);
        assert.equal(await page.locator('.revision-tabla tbody tr td').count(), 4);
      }
      await page
        .getByRole('textbox', { name: 'Descripci\u00f3n 1' })
        .fill('Descripci\u00f3n corregida');
      await page.getByRole('button', { name: /Descripci.* 1/ }).click();
      await page.locator('dialog textarea').fill('Descripci\u00f3n completa del plato');
      await page.locator('dialog').getByRole('button', { name: 'Guardar y continuar' }).click();
      assert.equal(
        await page.getByRole('textbox', { name: 'Descripci\u00f3n 1' }).inputValue(),
        'Descripci\u00f3n completa del plato',
      );
      await page.getByRole('textbox', { name: 'Precio (\u20ac) 1' }).fill('abc');
      await page.getByText(/Precio o nombre pendiente/).waitFor();
      await page.getByRole('button', { name: 'Confirmar precios v\u00e1lidos' }).click();
      await page.getByText(/Precio o nombre pendiente/).waitFor();
      await page.getByRole('textbox', { name: 'Precio (\u20ac) 1' }).fill('2,75');
      await page.getByRole('button', { name: 'A\u00f1adir producto' }).click();
      await page.getByRole('textbox', { name: 'Nombre 2' }).fill('Agua');
      await page.getByRole('textbox', { name: 'Categor\u00eda 2' }).fill('Bebidas');
      await page.getByRole('textbox', { name: 'Precio (\u20ac) 2' }).fill('2,75');
      assert.equal(await page.getByText(/Posible duplicado/).count(), 2);
      await page.getByRole('button', { name: 'Quitar 2' }).click();
      await page.getByRole('button', { name: 'Confirmar precios v\u00e1lidos' }).click();
      assert.equal(await page.getByText(/Posible duplicado/).count(), 0);
      assert.equal(await page.getByText(/Precio o nombre pendiente/).count(), 0);
      await page.getByText(/Por revisar.*Precio/).waitFor();
      await page.getByRole('button', { name: 'Ver mi tienda' }).click();
      await page.locator('.vista').getByRole('heading', { name: 'Bar corregido' }).waitFor();
      await page.locator('.vista').getByText('Calle de prueba, Reus', { exact: true }).waitFor();
      await page.locator('.vista').getByText(/2,75/).waitFor();
      await page.locator('.vista').getByText('Horario', { exact: true }).click();
      await page
        .locator('.vista')
        .getByText(/10:00-14:00, 17:00-20:00/)
        .waitFor();
      assert.equal(
        raw.prepare("SELECT count(*) n FROM stores WHERE slug='bar-corregido'").get().n,
        0,
      );
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
