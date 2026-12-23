import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'Asistente experimental conserva texto e idioma, detecta datos, permite vista previa y guarda sin publicar',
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

      await page.goto(origin + '/mis-tiendas/nueva/importar');
      await page.getByRole('link', { name: /nuevo asistente/ }).click();
      await page.getByRole('button', { name: 'No', exact: true }).click();
      await page.getByRole('button', { name: 'Pegar texto' }).click();
      await page
        .getByRole('textbox', { name: 'Pegar texto' })
        .fill(
          'Nombre: Bar de prueba\nTipo: Bar / cocteleria\n# Bebidas\nAgua - 2,50 \u20ac - Sin gas',
        );
      await page.getByRole('combobox', { name: 'Idioma / Language' }).selectOption('en');
      assert.match(await page.getByRole('textbox', { name: 'Paste text' }).inputValue(), /Agua/);
      await page.getByRole('combobox', { name: 'Idioma / Language' }).selectOption('es');
      await page.getByRole('button', { name: 'Carta completa' }).click();
      await page.getByRole('heading', { name: 'Hemos encontrado' }).waitFor();
      await page.getByText('1 productos', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Ver mi tienda' }).click();
      const categoria = page.getByRole('combobox', { name: 'Tipo de comercio propuesto' });
      await categoria.selectOption('cocteleria');
      await page.getByRole('button', { name: 'Confirmar categor\u00eda' }).click();
      await page.locator('.vista').getByRole('heading', { name: 'Bar de prueba' }).waitFor();
      assert.equal(
        raw.prepare("SELECT count(*) n FROM stores WHERE slug='bar-de-prueba'").get().n,
        0,
      );
      await page.getByRole('button', { name: 'Guardar borrador' }).click();
      await page.getByText('Borrador guardado en este navegador.').waitFor();
      await page.reload();
      await page.getByRole('button', { name: 'Continuar borrador guardado' }).click();
      await page.getByRole('heading', { name: 'Revisa tu tienda' }).waitFor();
      assert.equal(
        raw.prepare("SELECT count(*) n FROM stores WHERE slug='bar-de-prueba'").get().n,
        0,
      );
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
