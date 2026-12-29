import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'General se selecciona desde el editor, publica su catálogo real y permite filtrar Otros comercios',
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
          label: 'Bienvenidos a la papelería',
          desktop: { x: 10, y: 65, width: 30, height: 48, layer: 1 },
          mobile: { x: 5, y: 45, width: 70, height: 40, layer: 1 },
        },
      ],
      subtitle: 'Texto maestro',
      catalogTitle: 'Catálogo de papelería',
    };
    raw
      .prepare("UPDATE design_templates SET version=6,published_json=? WHERE id='general'")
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
      let cookie = login.headers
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
      let customerCookie = clientLogin.headers
        .getSetCookie()
        .find((c) => c.startsWith('__Host-pide-paga-customer='))
        .split(';')[0];
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 390, height: 844 },
      });
      page.setDefaultTimeout(10000);
      const errors = [];
      page.on('pageerror', (err) => errors.push(err.message));
      const routeRequest = async (route) => {
        const req = route.request(),
          url = new URL(req.url()),
          method = req.method();
        const headers = new Headers(await req.allHeaders());
        headers.set('Cookie', [cookie, customerCookie].filter(Boolean).join('; '));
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

      await page.goto(origin + '/mis-tiendas/plantillas/general');
      await page.getByRole('link', { name: 'Usar plantilla', exact: true }).click();
      await page.getByText('Propuesta de plantilla: General · v6', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Usar esta plantilla' }).click();
      await page.getByRole('button', { name: 'No tengo página web', exact: true }).click();
      await page.getByRole('button', { name: 'Pegar texto' }).click();
      await page
        .getByRole('textbox', { name: 'Texto de tu carta' })
        .fill(
          'Nombre: Papelería de prueba\nTipo: Otros comercios\n# Papelería\nCuaderno - 2,50 \u20ac - Rayado',
        );
      await page.getByRole('combobox', { name: 'Idioma / Language' }).selectOption('en');
      assert.match(
        await page.getByRole('textbox', { name: 'Your menu text' }).inputValue(),
        /Cuaderno/,
      );
      await page.getByRole('combobox', { name: 'Idioma / Language' }).selectOption('es');
      await page.getByRole('button', { name: 'Analizar mi carta' }).click();
      await page.getByRole('heading', { name: 'Esto es lo que tenemos' }).waitFor();
      await page
        .locator('[data-stat=products] .asistente-summary-value')
        .filter({ hasText: /^1$/ })
        .waitFor();
      await page.getByRole('button', { name: 'Ver mi tienda' }).click();
      const categoria = page.getByRole('combobox', { name: 'Tipo de comercio propuesto' });
      assert.ok(
        (await categoria.locator('option[value=otro]').textContent()) === 'Otros comercios',
      );
      await categoria.selectOption('otro');
      await page.getByRole('button', { name: 'Confirmar categor\u00eda' }).click();
      await page.getByRole('button', { name: 'Carta y pedidos', exact: true }).click();
      await page.locator('.vista').getByRole('heading', { name: 'Papelería de prueba' }).waitFor();
      assert.equal(await page.locator('.vista').getAttribute('data-template-version'), '6');
      assert.equal(await page.locator('.vista').getAttribute('data-template-id'), 'general');
      await page
        .locator('.vista')
        .getByRole('heading', { name: 'Catálogo de papelería' })
        .waitFor();
      await page.locator('.vista').getByText('Texto maestro', { exact: true }).waitFor();
      const customElement = page.locator('.vista [data-custom-element="element-master"]');
      await customElement.getByText('Bienvenidos a la papelería').waitFor();
      assert.equal(await customElement.evaluate((el) => getComputedStyle(el).top), '45px');
      const visual = page.locator('.vista .client-layout>section').first();
      assert.equal(
        await visual.evaluate((el) => getComputedStyle(el).transform.split(',').at(-1).trim()),
        '6)',
      );
      await page.setViewportSize({ width: 1280, height: 800 });
      assert.equal(await customElement.evaluate((el) => getComputedStyle(el).top), '65px');
      assert.equal(
        await visual.evaluate((el) => getComputedStyle(el).transform.split(',').at(-1).trim()),
        '12)',
      );
      await page.getByRole('button', { name: 'Continuar', exact: true }).click();
      await page.getByRole('heading', { name: 'Confirmación de la tienda' }).waitFor();
      await page.getByText('1 productos visibles · 0 pendientes y ocultos').waitFor();
      const language = page.getByRole('combobox', { name: 'Idioma / Language' });
      for (const [locale, heading] of [
        ['en', 'Confirm your store'],
        ['fr', 'Confirmation de la boutique'],
        ['de', 'Geschäft bestätigen'],
        ['nl', 'Winkel bevestigen'],
        ['ca', 'Confirmació de la botiga'],
        ['es', 'Confirmación de la tienda'],
      ]) {
        await language.selectOption(locale);
        await page.getByRole('heading', { name: heading, exact: true }).waitFor();
        await page.locator('#paso').getByText('Papelería de prueba', { exact: true }).waitFor();
      }
      await page.getByText('1 productos visibles · 0 pendientes y ocultos').waitFor();
      await page
        .getByRole('checkbox', {
          name: 'Confirmo publicar solo los productos válidos y guardar los pendientes.',
        })
        .check();
      await page.getByRole('button', { name: 'Crear tienda con este catálogo' }).click();
      await page.waitForURL(/\/comprar\/papeleria-de-prueba$/).catch(async (error) => {
        throw new Error(
          String(error) +
            ' URL=' +
            page.url() +
            ' message=' +
            (await page.locator('#mensaje').textContent()) +
            ' errors=' +
            JSON.stringify(errors),
        );
      });
      await page.locator('body.template-general').waitFor();
      const snapshot = raw
        .prepare(
          "SELECT template_id,template_version,published_json FROM store_designs WHERE store_slug='papeleria-de-prueba'",
        )
        .get();
      assert.equal(snapshot.template_id, 'general');
      assert.equal(snapshot.template_version, 6);
      assert.deepEqual(JSON.parse(snapshot.published_json), layout);
      assert.equal(
        raw
          .prepare(
            "SELECT directory_category FROM store_operating_settings WHERE store_slug='papeleria-de-prueba'",
          )
          .get().directory_category,
        'Otros comercios',
      );
      await page.goto(origin + '/tiendas/papeleria-de-prueba?vista=ajustes');
      assert.equal(
        await page.locator('select[name=directory_category]').inputValue(),
        'Otros comercios',
      );
      assert.equal(await page.locator('nav [data-mesas-nav]:visible').count(), 0);
      const customerStart = await request('/auth/google?modo=cliente');
      const customerSigned = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(customerStart.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: customerStart.headers.getSetCookie()[0].split(';')[0] } },
        1_000_000,
        async () => ({ subject: 'general-browser-customer', email: 'customer@example.com' }),
      );
      cookie = '';
      customerCookie = customerSigned.headers.getSetCookie().at(-1).split(';')[0];
      await page.goto(origin + '/comprar');
      const filter = page.locator('[data-directory-category]');
      await filter.selectOption('Otros comercios');
      const card = page.locator('[data-directory-store="papeleria-de-prueba"]');
      await card.waitFor();
      assert.equal(await page.locator('[data-directory-store]:visible').count(), 1);
      const options = [
        ['en', 'Other businesses'],
        ['ca', 'Altres comerços'],
        ['fr', 'Autres commerces'],
        ['de', 'Andere Geschäfte'],
        ['nl', 'Andere winkels'],
        ['es', 'Otros comercios'],
      ];
      for (const [locale, text] of options) {
        await page.locator('[data-language-picker]').first().selectOption(locale);
        await filter
          .locator('option[value="Otros comercios"]')
          .filter({ hasText: text })
          .waitFor({ state: 'attached' });
      }
      await card.getByRole('link', { name: 'Ver tienda Papelería de prueba' }).click();
      await page.getByText('Cuaderno', { exact: true }).waitFor();
      await page.getByRole('heading', { name: 'Catálogo de papelería' }).waitFor();
      assert.equal(await page.locator('.template-general').count(), 1);
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
