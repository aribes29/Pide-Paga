import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin as cloudOrigin, owner } from '../shop-fixture.mjs';

// Real onboarding UI and server route against a fake public transport, no business data.
for (const origin of [cloudOrigin, 'https://localhost:8787']) {
  test(
    'Onboarding reads a URL with consent and reaches review without publishing: ' + origin,
    { timeout: 60000 },
    async (t) => {
      const { request, raw, env } = setup(true, true, origin);
      env.STORE_CREATOR_EMAIL = owner;
      if (origin === cloudOrigin) env.PIDE_PAGA_SITES_TEST_ADMIN_EMAIL = 'fixture@example.invalid';
      env.ONBOARDING_CLOUD_WEB_HOSTS = 'merchant.example.org';
      const source = 'https://merchant.example.org/carta/?restaurante=reus_prim';
      let browser;
      const calls = [];
      let releaseMenu;
      const gate = new Promise((resolve) => {
        releaseMenu = resolve;
      });
      try {
        const first = await request('/auth/google'),
          flow = first.headers.getSetCookie()[0].split(';')[0];
        const state = new URL(first.headers.get('Location')).searchParams.get('state');
        const login = await request(
          '/auth/google/callback?code=fixture&state=' + state,
          { headers: { Cookie: flow } },
          1_000_000,
          async () => ({ subject: 'cloud-reader-browser', email: owner }),
        );
        const cookie = login.headers
          .getSetCookie()
          .find((c) => c.startsWith('__Host-noctiva-merchant='))
          .split(';')[0];
        t.mock.method(globalThis, 'fetch', async function (input, init) {
          if (this !== globalThis)
            throw new TypeError('Illegal invocation: incorrect this reference');
          const u = new URL(input);
          calls.push(u.href);
          assert.equal(init.redirect, 'manual');
          if (u.host === 'cloudflare-dns.com')
            return Response.json({
              Status: 0,
              Answer:
                u.searchParams.get('type') === 'A' ? [{ type: 1, data: '93.184.216.34' }] : [],
            });
          if (u.href === 'https://merchant.example.org/robots.txt')
            return new Response('User-agent: *\nDisallow:', {
              headers: { 'Content-Type': 'text/plain' },
            });
          assert.equal(u.href, source);
          await gate;
          return new Response(
            Array.from(
              { length: 17 },
              (_, cat) =>
                '<div class="carta-seccion" id="categoria-' +
                cat +
                '"><h2>Categoría ' +
                cat +
                '</h2>' +
                Array.from({ length: cat < 4 ? 7 : 6 }, (_, n) => {
                  const index = cat * 6 + Math.min(cat, 4) + n;
                  return (
                    '<div class="type-carta-menu" data-elementor-type="loop-item"><div class="lp-plato-txt"><h3>Plato ' +
                    index +
                    '</h3><div class="elementor-widget-text-editor">Descripción de la carta</div></div><span class="plato-precio">' +
                    (index < 94 ? '9,50 EUR' : index === 94 ? '8 EUR / 12 EUR' : '') +
                    '</span></div>'
                  );
                }).join('') +
                '</div>',
            ).join(''),
            { headers: { 'Content-Type': 'text/html' } },
          );
        });
        browser = await chromium.launch({
          executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
          args: ['--no-sandbox', '--disable-dev-shm-usage'],
        });
        const page = await browser.newPage({
          locale: 'es-ES',
          viewport: { width: 1280, height: 720 },
        });
        const errors = [];
        page.on('pageerror', (err) => errors.push(err.message));
        await page.route(origin + '/**', async (route) => {
          const req = route.request(),
            u = new URL(req.url()),
            method = req.method();
          const headers = new Headers(await req.allHeaders());
          headers.set('Cookie', cookie);
          if (method === 'POST') headers.set('Origin', origin);
          const opts = { method, headers, body: req.postDataBuffer() ?? undefined };
          const r =
            (await request(u.pathname + u.search, opts)) ??
            (await worker.fetch(new Request(u, opts), env));
          return route.fulfill({
            status: r.status,
            headers: Object.fromEntries(r.headers),
            body: Buffer.from(await r.arrayBuffer()),
          });
        });
        const before = raw.prepare('SELECT count(*) n FROM stores').get().n;
        await page.goto(origin + '/mis-tiendas/nueva/importar');
        await page.getByRole('button', { name: 'Sí, tengo página web', exact: true }).click();
        const address = page.getByRole('textbox', { name: 'Dirección web' });
        const tooltip = page.locator('#asistente-url-help');
        assert.equal(await page.locator('label[for=asistente-web-url]').count(), 0);
        assert.equal(await address.getAttribute('aria-label'), 'Dirección web');
        await page.mouse.move(0, 0);
        assert.equal(await tooltip.isVisible(), false);
        assert.equal(await address.getAttribute('aria-describedby'), 'asistente-url-help');
        const original = await address.boundingBox();
        await address.hover();
        assert.equal(await tooltip.isVisible(), true);
        assert.equal(
          await tooltip.textContent(),
          'Pega la dirección de tu web o de tu carta online y la usaremos para preparar tu tienda.',
        );
        assert.deepEqual(await address.boundingBox(), original);
        await page.mouse.move(0, 0);
        assert.equal(await tooltip.isVisible(), false);
        await page.setViewportSize({ width: 360, height: 640 });
        await address.hover();
        assert.equal(await tooltip.isVisible(), false);
        await page.setViewportSize({ width: 1280, height: 720 });
        const selector = page.getByRole('combobox', { name: 'Idioma / Language' });
        const urlField = page.locator('#asistente-web-url');
        const texts = new Set();
        for (const language of ['es', 'ca', 'en', 'fr', 'de', 'nl']) {
          await selector.selectOption(language);
          await page.mouse.move(0, 0);
          assert.equal(await tooltip.isVisible(), false);
          await urlField.hover();
          assert.equal(await tooltip.isVisible(), true);
          texts.add(await tooltip.textContent());
        }
        assert.equal(texts.size, 6);
        await selector.selectOption('es');
        await address.fill('http://invalida');
        const panel = page.locator('#asistente-progresivo');
        const beforeError = await panel.boundingBox();
        const startNotice = Date.now();
        await page.getByRole('button', { name: 'Continuar', exact: true }).click();
        const notice = page.locator('#mensaje.platform-toast');
        assert.equal(await notice.getAttribute('data-platform-toast-tone'), 'error');
        assert.equal(await notice.evaluate((el) => getComputedStyle(el).position), 'fixed');
        assert.deepEqual(await panel.boundingBox(), beforeError);
        assert.equal(await page.locator('#url-error').isVisible(), false);
        await notice.waitFor({ state: 'hidden', timeout: 5000 });
        assert.ok(Date.now() - startNotice >= 3000 && Date.now() - startNotice < 5000);
        assert.equal(await address.getAttribute('aria-invalid'), 'true');
        assert.equal(
          await address.getAttribute('aria-describedby'),
          'asistente-url-help url-error',
        );
        assert.equal(await address.evaluate((e) => document.activeElement === e), true);
        await address.fill(source);
        assert.equal(await address.getAttribute('aria-describedby'), 'asistente-url-help');
        const consent = page.getByRole('checkbox', { name: /Autorizo importar/ });
        await consent.waitFor();
        await page.getByRole('button', { name: 'Continuar', exact: true }).click();
        assert.equal(calls.length, 0);
        assert.equal(await consent.evaluate((e) => document.activeElement === e), true);
        await consent.check();
        await page.getByRole('button', { name: 'Continuar', exact: true }).click();
        await page.locator('.asistente-loading-spinner').waitFor();
        assert.equal(await page.locator('#mensaje.platform-toast').count(), 0);
        assert.equal(await page.getByRole('heading', { name: 'Analizando…' }).count(), 1);
        releaseMenu();
        await page.getByRole('heading', { name: 'Esto es lo que tenemos' }).waitFor();
        assert.equal(await page.locator('.asistente-loading-spinner').count(), 0);
        await page
          .locator('[data-stat=products] .asistente-summary-value')
          .filter({ hasText: /^106$/ })
          .waitFor();
        assert.equal(
          await page.locator('[data-stat=prices] .asistente-summary-value').textContent(),
          '94 de 106',
        );
        const summary = page.locator('#asistente-progresivo[data-state=summary]');
        const categories = summary.locator('[data-summary-section=categories]');
        const webDetails = summary.locator('[data-summary-section=web]');
        assert.equal(await categories.getAttribute('open'), null);
        assert.equal(await webDetails.getAttribute('open'), null);
        assert.match(
          await webDetails.locator('summary').first().textContent(),
          /12 sin precio verificado/,
        );
        assert.equal(await categories.locator('li').count(), 17);
        for (const [width, height] of [
          [1363, 936],
          [1280, 720],
          [360, 640],
        ]) {
          await page.setViewportSize({ width, height });
          const layout = await summary.evaluate((el) => ({
            scrollW: document.documentElement.scrollWidth,
            scrollH: document.documentElement.scrollHeight,
            panelBottom: el.getBoundingClientRect().bottom,
          }));
          assert.ok(layout.scrollW <= width, JSON.stringify(layout));
          if (width >= 700)
            assert.ok(
              layout.scrollH <= height + 1 && layout.panelBottom <= height,
              JSON.stringify(layout),
            );
        }
        await page.setViewportSize({ width: 1280, height: 720 });
        if (process.env.SUMMARY_CAPTURE)
          await page.screenshot({ path: process.env.SUMMARY_CAPTURE });
        await categories.locator('summary').click();
        assert.equal(await categories.locator('li').first().isVisible(), true);
        await categories.locator('summary').click();
        await webDetails.locator('summary').first().click();
        assert.equal(
          await webDetails.getByText(/productos sin precio EUR verificado/).isVisible(),
          true,
        );
        await webDetails.locator('summary').first().click();
        assert.equal(
          await webDetails.getByText(/productos sin precio EUR verificado/).isVisible(),
          false,
        );
        assert.ok(await summary.locator('.asistente-web-continuar').isVisible());
        assert.equal(calls.length, 4);
        await page.getByRole('button', { name: 'Revisar datos' }).click();
        await page
          .getByRole('combobox', { name: 'Tipo de comercio propuesto' })
          .selectOption('restaurante');
        await page.getByRole('button', { name: 'Confirmar categoría' }).click();
        await page.getByRole('button', { name: 'Carta y pedidos', exact: true }).click();
        await page
          .getByRole('textbox', { name: 'Nombre del comercio' })
          .fill('Restaurante de prueba');
        await page.getByRole('button', { name: 'Guardar y continuar' }).click();
        await page.getByRole('button', { name: 'Configurar más tarde' }).click();
        await page.getByRole('button', { name: 'Configurar más tarde' }).click();
        await page.getByRole('heading', { name: 'Revisar productos y precios' }).waitFor();
        const inputs = page.locator('[data-product-field=precio]');
        assert.equal(
          await inputs.evaluateAll((es) => es.filter((e) => e.value === '0').length),
          12,
        );
        assert.equal(await page.getByText('Precio pendiente (0 €)', { exact: true }).count(), 12);
        assert.deepEqual(errors, []);
        assert.equal(raw.prepare('SELECT count(*) n FROM stores').get().n, before);
      } finally {
        releaseMenu();
        await browser?.close();
        raw.close();
      }
    },
  );
}
