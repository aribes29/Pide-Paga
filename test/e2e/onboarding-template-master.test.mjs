import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

for (const [template, businessType, declaredType] of [
  ['cocktail', 'cocteleria', 'Bar / cocteleria'],
  ['restaurant', 'restaurante', 'Restaurante'],
]) {
  test(
    'Vista previa y cliente real conservan la plantilla maestra ' + template,
    { timeout: 60_000 },
    async () => {
      const { request, raw, env } = setup();
      env.STORE_CREATOR_EMAIL = owner;
      const layout = {
        blocks: {
          catalog: { desktop: { x: 4, y: 12, layer: 3 }, mobile: { x: 2, y: 6, layer: 1 } },
        },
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
      };
      raw
        .prepare('UPDATE design_templates SET version=6,published_json=? WHERE id=?')
        .run(JSON.stringify(layout), template);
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
        };
        await page.route(origin + '/**', routeRequest);

        await page.goto(origin + '/mis-tiendas/nueva/importar');
        await page.getByRole('button', { name: 'No tengo página web', exact: true }).click();
        await page.getByRole('button', { name: 'Pegar texto' }).click();
        await page
          .getByRole('textbox', { name: 'Texto de tu carta' })
          .fill(
            'Nombre: Bar de prueba\nTipo: ' +
              declaredType +
              '\n# Bebidas\nAgua - 2,50 \u20ac - Sin gas',
          );
        await page.getByRole('combobox', { name: 'Idioma / Language' }).selectOption('en');
        assert.match(
          await page.getByRole('textbox', { name: 'Your menu text' }).inputValue(),
          /Agua/,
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
        await categoria.selectOption(businessType);
        await page.getByRole('button', { name: 'Confirmar categor\u00eda' }).click();
        await page.getByRole('button', { name: 'Carta y pedidos', exact: true }).click();
        await page.locator('.vista').getByRole('heading', { name: 'Bar de prueba' }).waitFor();
        assert.equal(await page.locator('.vista').getAttribute('data-template-version'), '6');
        assert.equal(await page.locator('.vista').getAttribute('data-template-id'), template);
        await page.locator('.vista').getByRole('heading', { name: 'Carta maestra' }).waitFor();
        await page.locator('.vista').getByText('Texto maestro', { exact: true }).waitFor();
        const customElement = page.locator('.vista [data-custom-element="element-master"]');
        await customElement.getByText('Bienvenidos al bar').waitFor();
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
          await page.locator('#paso').getByText('Bar de prueba', { exact: true }).waitFor();
        }
        await page.getByText('1 productos visibles · 0 pendientes y ocultos').waitFor();
        await page
          .getByRole('checkbox', {
            name: 'Confirmo publicar solo los productos válidos y guardar los pendientes.',
          })
          .check();
        await page.getByRole('button', { name: 'Crear tienda con este catálogo' }).click();
        await page.waitForURL(/\/comprar\/bar-de-prueba$/);
        await page.locator('body.template-' + template).waitFor();
        await page.getByRole('heading', { name: 'Carta maestra' }).waitFor();
        await page.getByText('Texto maestro', { exact: true }).waitFor();
        await page
          .locator('[data-custom-element="element-master"]')
          .getByText('Bienvenidos al bar')
          .waitFor();
        const snapshot = raw
          .prepare(
            "SELECT template_id,template_version,published_json FROM store_designs WHERE store_slug='bar-de-prueba'",
          )
          .get();
        assert.equal(snapshot.template_id, template);
        assert.equal(snapshot.template_version, 6);
        assert.deepEqual(JSON.parse(snapshot.published_json), layout);
        assert.deepEqual(errors, []);
      } finally {
        await browser?.close();
        raw.close();
      }
    },
  );
}
