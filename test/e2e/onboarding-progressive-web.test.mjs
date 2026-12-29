import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { assertEditorShell } from './onboarding-shell-assertions.mjs';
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
            json:
              imagenes.length === 3 && imagenes.at(-1).kind === 'logo'
                ? {
                    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50" viewBox="0 0 100 50"><path fill="#123456" d="M0 0 L100 50 Z"/></svg>',
                  }
                : {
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
      await page.getByRole('button', { name: 'Sí, tengo página web', exact: true }).click();
      let permiso = page.getByRole('checkbox', { name: /Autorizo importar/ });
      await permiso.waitFor();
      const sitio = page.getByRole('textbox', { name: 'Dirección web' });
      await sitio.fill('https://fixture.example/menu');
      await permiso.check();
      await page.reload();
      permiso = page.getByRole('checkbox', { name: /Autorizo importar/ });
      await permiso.waitFor();
      assert.equal(await sitio.inputValue(), 'https://fixture.example/menu');
      assert.equal(await permiso.isChecked(), false);
      await page.getByRole('button', { name: 'Continuar', exact: true }).click();
      assert.equal(await permiso.evaluate((el) => document.activeElement === el), true);
      await page
        .locator('#mensaje')
        .filter({ hasText: 'Confirma el permiso para analizar la web.' })
        .waitFor();
      assert.deepEqual(consultas, []);
      await permiso.check();
      await page.getByRole('button', { name: 'Continuar', exact: true }).click();
      await page.getByRole('heading', { name: 'Esto es lo que tenemos' }).waitFor();
      await page
        .locator('[data-stat=products] .asistente-summary-value')
        .filter({ hasText: /^1$/ })
        .waitFor();
      await page
        .locator('[data-stat=images] .asistente-summary-value')
        .filter({ hasText: /^3$/ })
        .waitFor();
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
      const restoreNotice = page.locator(
        '#mensaje.platform-toast[data-platform-toast-tone=success]',
      );
      await restoreNotice
        .filter({ hasText: /Vuelve a seleccionar los archivos de tu carta/ })
        .waitFor();
      assert.equal(
        await page
          .locator('#asistente-progresivo')
          .getByText(/Vuelve a seleccionar los archivos de tu carta/)
          .count(),
        0,
      );
      await restoreNotice.waitFor({ state: 'hidden', timeout: 5000 });
      assert.equal(
        await page
          .locator('#asistente-progresivo input[type=file]')
          .evaluate((input) => input.files.length),
        0,
      );
      await page.getByRole('button', { name: 'Pegar texto' }).click();
      const texto = page.getByRole('textbox', { name: 'Texto de tu carta' });
      await texto.fill(
        'Nombre: Bar de prueba\nTipo: Bar / cocteleria\n# Bebidas\nZumo - 3,50 \u20ac',
      );
      await page.reload();
      await texto.waitFor();
      assert.match(await texto.inputValue(), /Zumo/);
      await page.getByRole('button', { name: 'Analizar mi carta' }).click();
      await page.getByRole('heading', { name: 'Esto es lo que tenemos' }).waitFor();
      await page
        .locator('[data-stat=products] .asistente-summary-value')
        .filter({ hasText: /^2$/ })
        .waitFor();
      await page.getByRole('button', { name: 'Ver mi tienda' }).click();
      await page
        .getByRole('combobox', { name: 'Tipo de comercio propuesto' })
        .selectOption('cafeteria');
      await page.getByRole('button', { name: 'Confirmar categor\u00eda' }).click();
      await page.getByRole('button', { name: 'Carta y pedidos', exact: true }).click();
      await page.locator('.vista').getByRole('heading', { name: 'Bar de prueba' }).waitFor();
      await assertEditorShell(page, 'aspecto');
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
      await page.getByText('Borrador guardado en tu cuenta.').waitFor();
      await page.reload();
      await page.getByRole('button', { name: 'Continuar borrador guardado' }).click();
      await page.getByRole('heading', { name: 'Revisa tu tienda' }).waitFor();
      await page.getByRole('button', { name: 'Aspecto y vista previa' }).click();
      await page.locator('.vista img.logo').waitFor();
      await page.getByRole('button', { name: 'Quitar imagen' }).click();
      assert.equal(await page.locator('.vista img.logo').count(), 0);
      await page.getByRole('button', { name: 'Guardar borrador' }).click();
      await page.getByText('Borrador guardado en tu cuenta.').waitFor();
      await page.reload();
      await page.getByRole('button', { name: 'Continuar borrador guardado' }).click();
      await page.getByRole('button', { name: 'Aspecto y vista previa' }).click();
      assert.equal(await page.locator('.vista img.logo').count(), 0);
      assert.equal(imagenes.length, 2);
      // The SVG logo is fetched only by express consent, then rasterized,
      // never inserted as markup or stored in the account draft as SVG.
      await logoPanel.getByRole('checkbox').check();
      await importLogo.click();
      await page.locator('.vista img.logo').waitFor();
      assert.match(
        await page.locator('.vista img.logo').getAttribute('src'),
        /^data:image\/webp;base64,/,
      );
      assert.equal(imagenes.length, 3);
      await page.getByRole('button', { name: 'Quitar imagen' }).click();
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
      const thumb = detalleAgua.locator('summary .review-product-thumbnail');
      const assigned = await detalleAgua.locator('img.miniatura').getAttribute('src');
      assert.equal(await thumb.getAttribute('src'), assigned);
      await detalleAgua.locator('summary').click();
      assert.equal(await detalleAgua.evaluate((el) => el.open), false);
      assert.equal(await thumb.isVisible(), true);
      assert.ok(await thumb.evaluate((image) => image.complete && image.naturalWidth > 0));
      assert.equal(
        await page.locator('.ficha summary .review-product-thumbnail').count(),
        1,
        'Only the product with an assigned photo gets the thumbnail',
      );
      await page.locator('[data-paso="aspecto"]').click();
      await page.locator('#siguiente').click();
      const confirmation = page.locator('#edicion[data-review-step=confirmacion]');
      await assertEditorShell(page, 'confirmacion');
      await confirmation.locator('.confirmation-data summary').click();
      const list = confirmation.locator('.confirmation-product-list');
      assert.equal(await list.locator('li').count(), 2);
      const item = list.locator('li').filter({ hasText: 'Agua' });
      assert.equal(await item.locator('img').getAttribute('src'), assigned);
      assert.equal(await item.locator('img').isVisible(), true);
      assert.equal(await list.locator('img').count(), 1);
      await confirmation.locator('.confirmation-data summary').click();
      await page.locator('[data-paso="productos"]').click();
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
      assert.equal(await thumb.getAttribute('src'), assigned);
      await page.getByRole('button', { name: 'Quitar imagen' }).click();
      assert.equal(await page.locator('.ficha img.miniatura').count(), 0);
      assert.equal(await thumb.count(), 0);
      assert.deepEqual(externas, []);
      assert.deepEqual(errors, []);
    } finally {
      await page?.unrouteAll({ behavior: 'ignoreErrors' });
      await browser?.close();
      raw.close();
    }
  },
);
