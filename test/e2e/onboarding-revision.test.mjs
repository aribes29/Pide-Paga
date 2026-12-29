import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
      let rejectDraft = false;
      let transientDraftFailure = false;
      page.on('pageerror', (err) => errors.push(err.message));
      await page.route(origin + '/**', async (route) => {
        const req = route.request(),
          url = new URL(req.url()),
          method = req.method();
        const headers = new Headers(await req.allHeaders());
        headers.set('Cookie', cookie);
        if (method === 'POST') headers.set('Origin', origin);
        if (
          transientDraftFailure &&
          method === 'POST' &&
          url.pathname.endsWith('/importar/borrador') &&
          req.postDataJSON()?.value?.draft?.tienda?.nombre === 'Guardado tras reintento'
        ) {
          return route.fulfill({ status: 503, json: { error: 'Fallo transitorio simulado' } });
        }
        if (
          rejectDraft &&
          method === 'POST' &&
          url.pathname.endsWith('/importar/borrador') &&
          req.postDataJSON()?.value?.draft?.tienda?.nombre === 'Recuperación sin sincronizar'
        ) {
          return route.fulfill({ status: 409, json: { error: 'Conflicto de edición simulado' } });
        }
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
          'Nombre: Bar de prueba\nTipo: Bar / cocteleria\n# Bebidas\nAgua - 2,50 \u20ac - Sin gas',
        );
      await page.getByRole('button', { name: 'Analizar mi carta' }).click();
      await page.getByRole('button', { name: 'Revisar datos' }).click();
      await page.getByRole('button', { name: 'Confirmar categor\u00eda' }).click();
      await page.getByRole('button', { name: 'Carta y pedidos', exact: true }).click();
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
      await page.getByText(/Precio pendiente/).waitFor();
      await page.getByText(/Precio pendiente/).waitFor();
      await page.getByRole('textbox', { name: 'Precio (\u20ac) 1' }).fill('2,75');
      await page.getByRole('button', { name: 'Confirmados', exact: true }).click();
      await page.getByRole('button', { name: 'A\u00f1adir producto' }).click();
      await page.getByRole('textbox', { name: 'Nombre 2' }).fill('Agua');
      await page.getByRole('textbox', { name: 'Categor\u00eda 2' }).fill('Bebidas');
      await page.getByRole('textbox', { name: 'Precio (\u20ac) 2' }).fill('2,75');
      assert.equal(await page.getByText(/Posible duplicado/).count(), 2);
      await page.getByRole('button', { name: 'Quitar 2' }).click();
      assert.equal(await page.getByText(/Posible duplicado/).count(), 0);
      assert.equal(await page.getByText(/Precio o nombre pendiente/).count(), 0);
      await page.getByText('Confirmados: 1 · Pendientes: 0', { exact: true }).waitFor();
      await page.getByText('✓ Válido', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Ver mi tienda' }).click();
      await page.locator('.vista').getByRole('heading', { name: 'Bar corregido' }).waitFor();
      await page.locator('.vista').getByText('Calle de prueba, Reus', { exact: true }).waitFor();
      await page.locator('.vista').getByText(/2,75/).waitFor();
      await page.locator('.vista').getByText('Horario', { exact: true }).click();
      await page
        .locator('.vista')
        .getByText(/10:00-14:00, 17:00-20:00/)
        .waitFor();
      await page.locator('[data-paso="tienda"]').click();
      const hours = page.locator('details[data-commerce-section="hours"]');
      if (!(await hours.evaluate((el) => el.open))) await hours.locator('summary').click();
      await hours.getByLabel('Lunes', { exact: true }).fill('11:00-14:00');
      await hours.getByRole('button', { name: 'Confirmar horario' }).click();
      await page.getByText('Horario confirmado.', { exact: true }).waitFor();
      const persistedHours = page.waitForResponse(
        (r) =>
          r.url().endsWith('/importar/borrador') &&
          r.request().method() === 'POST' &&
          r.ok() &&
          r.request().postDataJSON().value?.draft?.horarioRevision === 'confirmado',
      );
      await page.getByRole('button', { name: 'Guardar borrador' }).click();
      await persistedHours;
      const saved = await request('/mis-tiendas/nueva/importar/borrador', {
        headers: { Cookie: cookie },
      });
      const { value } = await saved.json();
      assert.equal(value.draft.horarioRevision, 'confirmado');
      assert.equal(value.draft.horario[0], '11:00-14:00');
      await page.locator('details[data-commerce-section="identity"] summary').click();
      transientDraftFailure = true;
      const name = page.getByLabel('Nombre del comercio', { exact: true });
      await name.fill('Guardado tras reintento');
      await page.getByRole('button', { name: 'Descargar copia de recuperación' }).waitFor();
      transientDraftFailure = false;
      await page.getByRole('button', { name: 'Guardar borrador' }).click();
      await page.locator('#draft-recovery').waitFor({ state: 'detached' });
      await name.fill('Bar corregido');
      const restoredName = page.waitForResponse(
        (r) =>
          r.url().endsWith('/importar/borrador') &&
          r.request().method() === 'POST' &&
          r.ok() &&
          r.request().postDataJSON().value?.draft?.tienda?.nombre === 'Bar corregido',
      );
      await page.getByRole('button', { name: 'Guardar borrador' }).click();
      await restoredName;
      rejectDraft = true;
      await page
        .getByLabel('Nombre del comercio', { exact: true })
        .fill('Recuperación sin sincronizar');
      await page.getByRole('button', { name: 'Descargar copia de recuperación' }).waitFor();
      rejectDraft = false;
      await page.reload();
      const download = page.getByRole('button', { name: 'Descargar copia de recuperación' });
      await download.waitFor();
      const downloaded = page.waitForEvent('download');
      await download.click();
      const file = await downloaded;
      assert.equal(file.suggestedFilename(), 'pide-paga-borrador-recuperacion.json');
      const exported = JSON.parse(readFileSync(await file.path(), 'utf8'));
      assert.equal(exported.tienda.nombre, 'Recuperación sin sincronizar');
      const unchanged = await request('/mis-tiendas/nueva/importar/borrador', {
        headers: { Cookie: cookie },
      });
      assert.equal((await unchanged.json()).value.draft.tienda.nombre, 'Bar corregido');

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
