import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'Elección explícita conserva borrador, valida categoría y muestra plantilla publicada',
  { timeout: 60_000 },
  async () => {
    const { request, raw, env } = setup();
    env.STORE_CREATOR_EMAIL = owner;
    const layout = {
      blocks: { catalog: { desktop: { x: 4, y: 12, layer: 3 }, mobile: { x: 2, y: 6, layer: 1 } } },
      elements: [
        {
          id: 'element-master',
          type: 'text',
          label: 'Bienvenidos al bar',
          desktop: { x: 10, y: 65, width: 30, height: 48, layer: 1 },
          mobile: { x: 5, y: 45, width: 70, height: 40, layer: 1 },
        },
      ],
      subtitle: 'Texto maestro',
      catalogTitle: 'Carta maestra',
      menuStyle: { palette: 'sage' },
    };
    raw
      .prepare("UPDATE design_templates SET version=6,published_json=? WHERE id='cocktail'")
      .run(JSON.stringify(layout));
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
      const routeRequest = async (route) => {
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
      };
      await page.route(origin + '/**', routeRequest);

      await page.goto(origin + '/mis-tiendas/nueva/importar?plantilla=brasa');
      await page
        .getByText('Propuesta de plantilla: Brasa & Barrio · v1', { exact: true })
        .waitFor();
      const remote = () =>
        request('/mis-tiendas/nueva/importar/borrador', { headers: { Cookie: cookie } }).then((r) =>
          r.json(),
        );
      assert.deepEqual(await remote(), { revision: 0, value: null });
      await page.getByRole('button', { name: 'Usar esta plantilla' }).click();
      await page.locator('#asistente-progresivo[data-state=web]').waitFor();
      assert.equal(await page.locator('.asistente-template-choice').count(), 0);
      const saved = async (choice) => {
        for (let i = 0; i < 80; i++) {
          const draft = await remote();
          if (draft.value?.templateChoice === choice) return draft;
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        throw new Error('Template choice not saved');
      };
      await saved('brasa');
      await page.locator('[data-choice=yes]').click();
      const urlEntry = page.locator('#asistente-progresivo[data-state=url]');
      await urlEntry.waitFor();
      assert.equal(await urlEntry.locator('.asistente-template-choice').count(), 0);
      await urlEntry.locator('.asistente-entrada-atras').click();
      await page.getByRole('button', { name: 'No tengo página web', exact: true }).click();
      await page.locator('[data-choice=files]').click();
      const filesEntry = page.locator('#asistente-progresivo[data-state=files]');
      await filesEntry.waitFor();
      assert.equal(await filesEntry.locator('.asistente-template-choice').count(), 0);
      await filesEntry.locator('.asistente-entrada-atras').click();
      assert.equal((await saved('brasa')).value.templateChoice, 'brasa');
      await page.getByRole('button', { name: 'Pegar texto' }).click();
      await page
        .getByRole('textbox', { name: 'Texto de tu carta' })
        .fill('Nombre: Bar de prueba\nTipo: Bar / cocteleria\n# Bebidas\nAgua - 2,50 € - Sin gas');
      await page.getByRole('button', { name: 'Analizar mi carta' }).click();
      await page.getByRole('heading', { name: 'Esto es lo que tenemos' }).waitFor();
      await page.getByRole('button', { name: 'Ver mi tienda' }).click();
      const categoria = page.getByRole('combobox', { name: 'Tipo de comercio propuesto' });
      await categoria.selectOption('cocteleria');
      const visual = page.getByRole('combobox', { name: 'Plantilla visual' });
      assert.deepEqual(
        await visual.locator('option').evaluateAll((options) => options.map((o) => o.value)),
        ['cocktail'],
      );
      assert.equal(await categoria.inputValue(), 'cocteleria');
      await visual.selectOption('cocktail');
      assert.equal(await page.locator('.asistente-template-choice').count(), 0);
      assert.equal(await visual.inputValue(), 'cocktail');
      await saved('cocktail');
      await page.getByRole('button', { name: 'Confirmar categoría' }).click();
      await page.getByRole('button', { name: 'Carta y pedidos', exact: true }).click();
      await page.locator('.vista').getByRole('heading', { name: 'Bar de prueba' }).waitFor();
      assert.equal(await page.locator('.vista').getAttribute('data-template-version'), '6');
      assert.equal(await page.locator('.vista').getAttribute('data-template-id'), 'cocktail');
      assert.equal(await page.locator('.preview-template-choice').count(), 0);
      await page.getByRole('heading', { name: 'Carta maestra' }).waitFor();
      const preview = page.locator('.vista .commerce-ui.menu-style-v1');
      await preview.waitFor();
      assert.equal(await preview.getAttribute('data-menu-palette'), 'sage');
      assert.ok(await preview.getByRole('searchbox', { name: 'Buscar productos' }).isVisible());
      await preview.getByRole('searchbox', { name: 'Buscar productos' }).fill('no-existe');
      assert.equal(await preview.locator('.catalog-grid li:visible').count(), 0);
      await preview.getByRole('searchbox', { name: 'Buscar productos' }).fill('');
      assert.equal(await preview.locator('.catalog-grid li:visible').count(), 1);

      const language = page.getByRole('combobox', { name: 'Idioma / Language' });
      for (const [locale, name] of [
        ['en', 'Visual template'],
        ['fr', 'Modèle visuel'],
        ['de', 'Designvorlage'],
        ['nl', 'Visueel sjabloon'],
        ['ca', 'Plantilla visual'],
        ['es', 'Plantilla visual'],
      ]) {
        await language.selectOption(locale);
        await page.getByRole('combobox', { name, exact: true }).waitFor();
        assert.equal(
          await page.getByRole('combobox', { name, exact: true }).inputValue(),
          'cocktail',
        );
      }
      await page.getByRole('button', { name: 'Guardar borrador', exact: true }).click();
      const before = await saved('cocktail');
      // Following another master link must not silently overwrite an account draft.
      await page.goto(origin + '/mis-tiendas/nueva/importar?plantilla=cafe');
      await page.getByText(/Propuesta de plantilla: Cafeterías/).waitFor();
      assert.deepEqual(await remote(), before);
      await page.getByRole('button', { name: 'Conservar borrador', exact: true }).click();
      await page.locator('#asistente-progresivo[data-state=web]').waitFor();
      assert.equal(await page.locator('.asistente-template-choice').count(), 0);
      assert.deepEqual(await remote(), before);
      // A fresh device receives the persisted choice (no reliance on URL or browser storage).
      const fresh = await browser.newPage({
        locale: 'en-GB',
        viewport: { width: 360, height: 800 },
      });
      await fresh.route(origin + '/**', routeRequest);
      await fresh.goto(origin + '/mis-tiendas/nueva/importar');
      await fresh.locator('#asistente-progresivo[data-state=web]').waitFor();
      assert.equal(await fresh.locator('.asistente-template-choice').count(), 0);
      assert.equal((await remote()).value.templateChoice, 'cocktail');
      await fresh.close();
      await page.goto(origin + '/mis-tiendas/nueva/importar?plantilla=cafe&plantilla=brasa');
      await page
        .getByText('Esta plantilla no está disponible para el alta.', { exact: true })
        .waitFor();
      assert.deepEqual(await remote(), before);
      await page.goto(origin + '/mis-tiendas/nueva/importar?plantilla=cafe');
      await page.getByRole('button', { name: 'Usar esta plantilla' }).click();
      const changed = await saved('cafe');
      assert.deepEqual(changed.value.draft.tienda, before.value.draft.tienda);
      assert.deepEqual(changed.value.draft.productos, before.value.draft.productos);
      assert.equal(changed.value.draft.confirmados, false);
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
