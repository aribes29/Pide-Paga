import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { assertEditorShell } from './onboarding-shell-assertions.mjs';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'Revisión compacta: dirección, horario, productos y confirmación conservan navegación',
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

      const language = page.getByRole('combobox', { name: 'Idioma / Language' });
      const theme = page.locator('#theme');
      const checkLayout = async (panel, stage, allowY = false) => {
        for (const locale of ['es', 'ca', 'en', 'fr', 'de', 'nl']) {
          await language.selectOption(locale);
          for (const [width, height] of [
            [1440, 900],
            [1280, 605],
            [1024, 540],
            [360, 640],
          ]) {
            await page.setViewportSize({ width, height });
            for (const mode of ['night', 'day']) {
              if (
                (await page
                  .locator('body')
                  .evaluate((el) => el.classList.contains('asistente-noche'))) !==
                (mode === 'night')
              )
                await theme.click();
              const layout = await panel.evaluate((el) => ({
                scrollW: document.documentElement.scrollWidth,
                scrollH: document.documentElement.scrollHeight,
                bg: getComputedStyle(el).backgroundColor,
                actions: [
                  ...el.querySelectorAll(
                    '.acciones button,.revision-filters button,.confirmation-actions button',
                  ),
                ].map((e) => ({
                  h: e.getBoundingClientRect().height,
                  decoration: getComputedStyle(e).textDecorationLine,
                })),
                back: el.querySelector('.revision-name-back')?.getBoundingClientRect().left,
                save: el.querySelector('.revision-name-save')?.getBoundingClientRect().left,
              }));
              assert.ok(
                layout.scrollW <= width,
                JSON.stringify({ stage, locale, width, mode, layout }),
              );
              assert.ok(
                layout.actions.every((b) => b.h >= 44 && b.decoration === 'none'),
                JSON.stringify({ stage, locale, width, mode, layout }),
              );
              if (layout.back != null && width >= 700) assert.ok(layout.back < layout.save);
              if ((!allowY || height >= 605) && width >= 700)
                assert.ok(
                  layout.scrollH <= height + 1,
                  JSON.stringify({ stage, locale, width, height, mode, layout }),
                );
            }
          }
        }
        await language.selectOption('es');
        await page.setViewportSize({ width: 1280, height: 605 });
        const help = panel.locator('.review-help-button');
        if (await help.count()) {
          await help.focus();
          await help.hover();
          await panel.locator('.review-help-tooltip').waitFor({ state: 'visible' });
          await page.keyboard.press('Escape');
          await panel.locator('.review-help-tooltip').waitFor({ state: 'hidden' });
          await page.mouse.move(0, 0);
        }
        if (process.env.REVIEW_CAPTURE_DIR)
          await page.screenshot({
            path: process.env.REVIEW_CAPTURE_DIR + '/' + stage + '.png',
            fullPage: true,
          });
      };
      await page.goto(origin + '/mis-tiendas/nueva/importar');
      await page.getByRole('button', { name: 'No tengo página web', exact: true }).click();
      await page.getByRole('button', { name: 'Pegar texto' }).click();
      await page
        .getByRole('textbox', { name: 'Texto de tu carta' })
        .fill(
          'Nombre: Bar de prueba\nTipo: Bar / cocteleria\n# Bebidas\nAgua - 2,50 \u20ac - Sin gas\nNota sin interpretar',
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
      await checkLayout(page.locator('#asistente-progresivo[data-state=direccion]'), 'direccion');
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
      await checkLayout(page.locator('#asistente-progresivo[data-state=horario]'), 'horario');
      await page.getByRole('button', { name: 'Editar horario' }).click();
      assert.equal(await page.locator('.revision-hours-fields input').count(), 7);
      await page.getByLabel('Lunes', { exact: true }).fill('10:00-14:00, 17:00-20:00');
      await page.getByRole('button', { name: 'Guardar y continuar' }).click();
      await page.getByRole('heading', { name: 'Revisar productos y precios' }).waitFor();
      await page.getByText('✓ Válido', { exact: true }).waitFor();
      assert.equal(
        await page.getByRole('button', { name: 'Confirmar precio', exact: true }).count(),
        0,
      );
      await checkLayout(page.locator('#asistente-progresivo[data-state=productos]'), 'productos');
      assert.deepEqual(await page.locator('.revision-tabla th').allTextContents(), [
        'Nombre',
        'Precio (\u20ac)',
        'Categor\u00eda',
        'Descripci\u00f3n',
      ]);
      for (const width of [360, 1280]) {
        await page.setViewportSize({ width, height: 720 });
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
      const previewBox = await page.locator('.appearance-preview .vista').boundingBox();
      const controlsBox = await page.locator('.appearance-controls').boundingBox();
      assert.ok(Math.abs(previewBox.y - controlsBox.y) < 3);
      await page.locator('#siguiente').click();
      const confirmation = page.locator('#edicion[data-review-step=confirmacion]');
      await assertEditorShell(page, 'confirmacion');
      await checkLayout(confirmation, 'confirmacion', true);
      assert.match(
        await confirmation.locator('.confirmation-panel [role=status]').innerText(),
        /1 productos visibles/,
      );
      const dataSummary = confirmation.locator('.confirmation-data');
      await dataSummary.locator('summary').click();
      assert.match(await dataSummary.innerText(), /Calle de prueba, Reus/);
      assert.match(await dataSummary.innerText(), /10:00-14:00, 17:00-20:00/);
      assert.match(await dataSummary.innerText(), /Bebidas/);
      await dataSummary.locator('summary').click();
      assert.ok(await confirmation.locator('#dudas summary').isVisible());
      await confirmation.locator('#dudas summary').click();
      assert.match(await confirmation.locator('#dudas').innerText(), /Nota sin interpretar/);
      await confirmation.locator('#dudas summary').click();
      const consent = confirmation.locator('input[type=checkbox]');
      assert.equal(await consent.isChecked(), false);
      await consent.check();
      assert.equal(await consent.isChecked(), true);
      await confirmation.locator('#guardar').click();
      await confirmation.getByRole('button', { name: 'Revisar apariencia' }).click();
      await page.locator('#edicion[data-review-step=aspecto]').waitFor();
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
