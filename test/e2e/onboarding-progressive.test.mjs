import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { assertEditorShell } from './onboarding-shell-assertions.mjs';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'Alta progresiva conserva texto e idioma, detecta datos, permite vista previa y guarda sin publicar',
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

      await page.goto(origin + '/mis-tiendas/nueva/importar');
      await page.getByRole('button', { name: 'No tengo página web', exact: true }).click();
      await page.getByRole('button', { name: 'Pegar texto' }).click();
      await page
        .getByRole('textbox', { name: 'Texto de tu carta' })
        .fill(
          'Nombre: Bar de prueba\nTipo: Bar / cocteleria\n# Bebidas\nAgua - 2,50 \u20ac - Sin gas\nNota sin interpretar',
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
      await categoria.selectOption('cocteleria');
      await page.getByRole('button', { name: 'Confirmar categor\u00eda' }).click();
      await page.getByRole('button', { name: 'Carta y pedidos', exact: true }).click();
      await page.locator('.vista').getByRole('heading', { name: 'Bar de prueba' }).waitFor();
      await assertEditorShell(page, 'aspecto');
      await page.reload();
      await page.getByRole('button', { name: 'Continuar borrador guardado' }).click();
      await assertEditorShell(page, 'aspecto');
      await page.locator('[data-paso="tienda"]').click();
      await assertEditorShell(page, 'tienda');
      const commerce = page.locator('#edicion[data-review-step=tienda]');
      const sections = commerce.locator('.commerce-review-section');
      const opened = commerce.locator('.commerce-review-section[open]');
      assert.equal(await sections.count(), 5);
      assert.equal(await opened.getAttribute('data-commerce-section'), 'identity');
      await page.setViewportSize({ width: 1280, height: 605 });
      if (process.env.COMMERCE_CAPTURE)
        await page.screenshot({ path: process.env.COMMERCE_CAPTURE, fullPage: true });
      const initialLayout = await commerce.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        height: document.documentElement.scrollHeight,
        boxes: Array.from(
          document.querySelectorAll(
            '.barra, #edicion, #edicion .asistente-progreso, #edicion .titulo, #edicion .tabs, #edicion footer, #edicion .commerce-review-section, #edicion #dudas, #edicion .commerce-identity',
          ),
        ).map((el) => ({
          el: el.id || el.className || el.tagName,
          top: el.getBoundingClientRect().top,
          height: el.getBoundingClientRect().height,
        })),
      }));
      assert.ok(
        initialLayout.width <= 1280 && initialLayout.height <= 645,
        JSON.stringify(initialLayout),
      );
      // The import issues belong to the same exclusive group on this tab.
      const issues = commerce.locator('#dudas');
      await issues.locator('summary').click();
      assert.equal(await opened.count(), 0);
      assert.equal(await issues.evaluate((el) => el.open), true);
      await commerce.locator('[data-commerce-section="identity"] > summary').click();
      assert.equal(await issues.evaluate((el) => el.open), false);
      assert.equal(await opened.getAttribute('data-commerce-section'), 'identity');
      assert.ok(await commerce.locator('.tabs [aria-current=step]').isVisible());
      await page.locator('#theme').click();
      assert.equal(await opened.getAttribute('data-commerce-section'), 'identity');
      assert.equal(
        await commerce.evaluate((el) => getComputedStyle(el).backgroundColor),
        'rgb(246, 234, 213)',
      );
      assert.equal(
        await commerce.getByLabel('Nombre del comercio', { exact: true }).inputValue(),
        'Bar de prueba',
      );
      await page.locator('#theme').click();
      for (const key of ['delivery', 'contact', 'payments', 'hours', 'identity']) {
        await commerce.locator('[data-commerce-section="' + key + '"] > summary').click();
        assert.equal(await opened.count(), 1);
        assert.equal(await opened.getAttribute('data-commerce-section'), key);
      }
      await commerce.locator('[data-commerce-section="delivery"] > summary').click();
      await commerce.getByLabel('Dirección', { exact: true }).fill('Calle de prueba');
      await commerce.locator('[data-commerce-section="contact"] > summary').click();
      await commerce.getByLabel('Teléfono', { exact: true }).fill('977000000');
      await commerce.locator('[data-commerce-section="delivery"] > summary').click();
      assert.equal(
        await commerce.getByLabel('Dirección', { exact: true }).inputValue(),
        'Calle de prueba',
      );
      await page.setViewportSize({ width: 390, height: 720 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await commerce.locator('[data-commerce-section="identity"] > summary').click();
      assert.equal(
        await commerce.getByLabel('Nombre del comercio', { exact: true }).inputValue(),
        'Bar de prueba',
      );
      await page.locator('[data-paso="productos"]').click();
      await assertEditorShell(page, 'productos');
      await page.locator('[data-paso="aspecto"]').click();
      await page.locator('.vista').getByRole('heading', { name: 'Bar de prueba' }).waitFor();
      assert.equal(
        raw.prepare("SELECT count(*) n FROM stores WHERE slug='bar-de-prueba'").get().n,
        0,
      );
      await page.getByRole('button', { name: 'Continuar', exact: true }).click();
      await page.getByRole('heading', { name: 'Confirmación de la tienda' }).waitFor();
      await assertEditorShell(page, 'confirmacion');
      await page.getByText('1 productos visibles · 0 pendientes y ocultos').waitFor();
      await page.getByRole('button', { name: 'Revisar apariencia' }).click();
      await page.getByRole('button', { name: 'Guardar borrador' }).click();
      await page.getByText('Borrador guardado en tu cuenta.').waitFor();
      const other = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 1280, height: 800 },
      });
      await other.route(origin + '/**', routeRequest);
      await other.goto(origin + '/mis-tiendas/nueva/importar?asistente=1');
      await other.getByRole('button', { name: 'Continuar borrador guardado' }).click();
      await other.getByRole('heading', { name: 'Revisa tu tienda' }).waitFor();
      await other.locator('.vista').getByRole('heading', { name: 'Bar de prueba' }).waitFor();
      await other.close();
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
