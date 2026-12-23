import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { combinar } from '../../src/onboarding/catalogo.mjs';
import { leerTexto } from '../../src/onboarding/texto.mjs';
import { setup, origin, owner, photo } from '../shop-fixture.mjs';

test(
  'Asistente web pide consentimiento, conserva captura, complementa carta y propone color',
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
      const pngValida = await page.evaluate(() => {
        const canvas = document.createElement('canvas');
        canvas.width = 2;
        canvas.height = 2;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#123456';
        ctx.fillRect(0, 0, 2, 2);
        return canvas.toDataURL('image/png');
      });
      const errors = [];
      const consultas = [];
      const imagenes = [];
      const externas = [];
      page.on('request', (req) => {
        if (/^https?:/i.test(req.url()) && !req.url().startsWith(origin)) externas.push(req.url());
      });
      page.on('pageerror', (err) => errors.push(err.message));
      await page.route(origin + '/**', async (route) => {
        const req = route.request(),
          url = new URL(req.url()),
          method = req.method();
        if (url.pathname === '/mis-tiendas/nueva/importar/web') {
          consultas.push(req.postDataJSON());
          const borrador = combinar([
            leerTexto(
              'Nombre: Bar de prueba\nTipo: Bar / cocteleria\n# Bebidas\nAgua - 2,50 \u20ac - Sin gas',
              'https://fixture.example/menu',
            ),
          ]);
          return route.fulfill({
            status: 200,
            json: {
              ...borrador,
              productos: borrador.productos.map((p) => ({
                ...p,
                webFotoUrl: 'https://fixture.example/agua.png',
                webFoto: {
                  productId: '5ba5ccf7-bf65-45ad-9059-f6952f6d7725',
                  authorization: 'fixture-auth-product',
                },
              })),
              webSource: 'https://fixture.example/menu',
              webImageAuth: { logo: 'fixture-auth-logo', cabecera: 'fixture-auth-cabecera' },
              webIdentity: {
                color: '#123456',
                logo: 'https://fixture.example/logo.png',
                cabecera: 'https://fixture.example/header.jpg',
              },
            },
          });
        }
        if (url.pathname === '/mis-tiendas/nueva/importar/web-imagen') {
          imagenes.push(req.postDataJSON());
          return route.fulfill({
            status: 200,
            json: {
              imagen:
                imagenes.length === 1
                  ? 'data:image/png;base64,' + photo.toString('base64')
                  : pngValida,
            },
          });
        }
        const headers = new Headers(await req.allHeaders());
        headers.set('Cookie', cookie);
        if (method === 'POST') headers.set('Origin', origin);
        const options = { method, headers, body: req.postDataBuffer() ?? undefined };
        const response =
          (await request(url.pathname + url.search, options)) ??
          (await worker.fetch(new Request(url, options), env));
        if (url.pathname === '/mis-tiendas/nueva/importar/modo') {
          return route.fulfill({
            status: response.status,
            json: { ...(await response.json()), web: true, webImage: true, webProductImage: true },
          });
        }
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

      await page.goto(origin + '/mis-tiendas/nueva/importar?asistente=1');
      await page.getByRole('button', { name: 'S\u00ed', exact: true }).click();
      let permiso = page.getByRole('checkbox', { name: /Autorizo importar/ });
      await permiso.waitFor();
      const sitio = page.getByRole('textbox', { name: 'Tu web o carta online' });
      await sitio.fill('https://fixture.example/menu');
      await permiso.check();
      await page.reload();
      permiso = page.getByRole('checkbox', { name: /Autorizo importar/ });
      await permiso.waitFor();
      assert.equal(await sitio.inputValue(), 'https://fixture.example/menu');
      assert.equal(await permiso.isChecked(), false);
      assert.equal(
        await page.getByRole('button', { name: 'Continuar', exact: true }).isEnabled(),
        false,
      );
      assert.deepEqual(consultas, []);
      await permiso.check();
      await page.getByRole('button', { name: 'Continuar', exact: true }).click();
      await page.getByRole('heading', { name: 'Hemos encontrado' }).waitFor();
      await page.getByText('1 productos', { exact: true }).waitFor();
      await page.getByText('0 im\u00e1genes candidatas', { exact: true }).waitFor();
      assert.deepEqual(consultas, [{ url: 'https://fixture.example/menu', confirmed: true }]);
      await page.getByRole('button', { name: 'Completar informaci\u00f3n' }).click();
      await page.getByRole('button', { name: 'A\u00f1adir archivos' }).click();
      await page.locator('#asistente-progresivo input[type=file]').setInputFiles({
        name: 'carta-privada.png',
        mimeType: 'image/png',
        buffer: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf5sAAAAASUVORK5CYII=',
          'base64',
        ),
      });
      await page.getByText('carta-privada.png', { exact: true }).waitFor();
      assert.equal(
        await page.evaluate(() =>
          Object.keys(localStorage)
            .filter((k) => k.startsWith('pide-paga:alta-captura:'))
            .some((k) => localStorage.getItem(k).includes('carta-privada.png')),
        ),
        false,
      );
      await page.reload();
      await page.getByText(/Vuelve a seleccionar los archivos de tu carta/).waitFor();
      assert.equal(
        await page
          .locator('#asistente-progresivo input[type=file]')
          .evaluate((input) => input.files.length),
        0,
      );
      await page.getByRole('button', { name: 'Pegar texto' }).click();
      const texto = page.getByRole('textbox', { name: 'Pegar texto' });
      await texto.fill(
        'Nombre: Bar de prueba\nTipo: Bar / cocteleria\n# Bebidas\nZumo - 3,50 \u20ac',
      );
      await page.reload();
      await texto.waitFor();
      assert.match(await texto.inputValue(), /Zumo/);
      await page.getByRole('button', { name: 'Carta completa' }).click();
      await page.getByRole('heading', { name: 'Hemos encontrado' }).waitFor();
      await page.getByText('2 productos', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Ver mi tienda' }).click();
      await page
        .getByRole('combobox', { name: 'Tipo de comercio propuesto' })
        .selectOption('cafeteria');
      await page.getByRole('button', { name: 'Confirmar categor\u00eda' }).click();
      await page.locator('.vista').getByRole('heading', { name: 'Bar de prueba' }).waitFor();
      assert.equal(await page.locator('#paso input[type=color]').inputValue(), '#123456');
      await page.locator('.vista').getByText('Agua', { exact: false }).first().waitFor();
      await page.locator('.vista').getByText('Zumo', { exact: false }).first().waitFor();
      const importLogo = page.getByRole('button', { name: 'Importar logotipo de mi web' });
      const importCover = page.getByRole('button', { name: 'Importar cabecera de mi web' });
      assert.equal(await importLogo.isEnabled(), false);
      assert.equal(await importCover.isEnabled(), false);
      assert.deepEqual(imagenes, []);
      const logoPanel = page.locator('.candidato-web').filter({ has: importLogo });
      await logoPanel.getByRole('checkbox').check();
      await importLogo.click();
      await page.getByText('No se pudo importar esta imagen.', { exact: true }).waitFor();
      assert.equal(await page.locator('.vista img.logo').count(), 0);
      await logoPanel.getByRole('checkbox').check();
      await importLogo.click();
      await page.getByText('Imagen web aprobada en el borrador', { exact: true }).waitFor();
      await page.locator('.vista img.logo').waitFor();
      assert.match(
        await page.locator('.vista img.logo').getAttribute('src'),
        /^data:image\/png;base64,/,
      );
      assert.equal(await page.locator('.vista img.cabecera').count(), 0);
      assert.equal(imagenes.length, 2);
      assert.deepEqual(imagenes[0], imagenes[1]);
      assert.deepEqual(imagenes.slice(1), [
        {
          kind: 'logo',
          source: 'https://fixture.example/menu',
          url: 'https://fixture.example/logo.png',
          authorization: 'fixture-auth-logo',
          confirmed: true,
        },
      ]);
      assert.deepEqual(externas, []);
      assert.equal(
        raw.prepare("SELECT count(*) n FROM stores WHERE slug='bar-de-prueba'").get().n,
        0,
      );
      await page.getByRole('button', { name: 'Guardar borrador' }).click();
      await page.getByText('Borrador guardado en este navegador.').waitFor();
      await page.reload();
      await page.getByRole('button', { name: 'Continuar borrador guardado' }).click();
      await page.getByRole('heading', { name: 'Revisa tu tienda' }).waitFor();
      await page.getByRole('button', { name: 'Aspecto y vista previa' }).click();
      await page.locator('.vista img.logo').waitFor();
      await page.getByRole('button', { name: 'Quitar imagen' }).click();
      assert.equal(await page.locator('.vista img.logo').count(), 0);
      await page.getByRole('button', { name: 'Guardar borrador' }).click();
      await page.getByText('Borrador guardado en este navegador.').waitFor();
      await page.reload();
      await page.getByRole('button', { name: 'Continuar borrador guardado' }).click();
      await page.getByRole('button', { name: 'Aspecto y vista previa' }).click();
      assert.equal(await page.locator('.vista img.logo').count(), 0);
      assert.equal(imagenes.length, 2);
      await page.locator('[data-paso="productos"]').click();
      const detalleAgua = page
        .locator('.ficha')
        .filter({ has: page.locator('summary').filter({ hasText: 'Agua' }) });
      if (!(await detalleAgua.evaluate((el) => el.open)))
        await detalleAgua.locator('summary').click();
      const productPanel = page.locator('.candidato-web').filter({
        has: page.getByRole('button', { name: 'Importar foto del producto de mi web' }),
      });
      const importProduct = productPanel.getByRole('button', {
        name: 'Importar foto del producto de mi web',
      });
      assert.equal(await importProduct.isEnabled(), false);
      await productPanel.getByRole('checkbox').check();
      await importProduct.click();
      await page.getByText('Imagen web aprobada en el borrador', { exact: true }).waitFor();
      await page.locator('.ficha img.miniatura').waitFor({ state: 'attached' });
      if (!(await detalleAgua.evaluate((el) => el.open)))
        await detalleAgua.locator('summary').click();
      await page.locator('.ficha img.miniatura').waitFor();
      assert.equal(await page.locator('.ficha img.miniatura').count(), 1);
      assert.deepEqual(imagenes.at(-1), {
        kind: 'producto',
        source: 'https://fixture.example/menu',
        url: 'https://fixture.example/agua.png',
        authorization: 'fixture-auth-product',
        confirmed: true,
        productId: '5ba5ccf7-bf65-45ad-9059-f6952f6d7725',
      });
      await page.getByRole('button', { name: 'Guardar borrador' }).click();
      await page.reload();
      await page.getByRole('button', { name: 'Continuar borrador guardado' }).click();
      await page.locator('[data-paso="productos"]').click();
      if (!(await detalleAgua.evaluate((el) => el.open)))
        await detalleAgua.locator('summary').click();
      await page.locator('.ficha img.miniatura').waitFor();
      await page.getByRole('button', { name: 'Quitar imagen' }).click();
      assert.equal(await page.locator('.ficha img.miniatura').count(), 0);
      assert.deepEqual(externas, []);
      assert.deepEqual(errors, []);
    } finally {
      await page?.unrouteAll({ behavior: 'ignoreErrors' });
      await browser?.close();
      raw.close();
    }
  },
);
