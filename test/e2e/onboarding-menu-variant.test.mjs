import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { combinar } from '../../src/onboarding/catalogo.mjs';
import { extraerCatalogoWeb } from '../../src/onboarding/web-catalog.mjs';
import { setup, origin, owner } from '../shop-fixture.mjs';

for (const priced of [false, true])
  test(
    'progressive CMS menu exposes ' + (priced ? 'branch price' : 'missing price for review'),
    { timeout: 60000 },
    async () => {
      const { request, raw, env } = setup();
      env.STORE_CREATOR_EMAIL = owner;
      const source = 'https://chain.example.org/carta/' + (priced ? '?restaurante=local_prim' : '');
      let browser, page;
      try {
        const first = await request('/auth/google'),
          flow = first.headers.getSetCookie()[0].split(';')[0];
        const state = new URL(first.headers.get('Location')).searchParams.get('state');
        const login = await request(
          '/auth/google/callback?code=fixture&state=' + state,
          { headers: { Cookie: flow } },
          1_000_000,
          async () => ({ subject: 'menu-owner', email: owner }),
        );
        const cookie = login.headers
          .getSetCookie()
          .find((c) => c.startsWith('__Host-noctiva-merchant='))
          .split(';')[0];
        browser = await chromium.launch({
          executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
        });
        page = await browser.newPage({ locale: 'en-US', viewport: { width: 390, height: 844 } });
        const requests = [],
          external = [],
          errors = [];
        page.on('request', (req) => {
          if (/^https?:/i.test(req.url()) && !req.url().startsWith(origin))
            external.push(req.url());
        });
        page.on('pageerror', (err) => errors.push(err.message));
        await page.route(origin + '/**', async (route) => {
          const req = route.request(),
            u = new URL(req.url()),
            method = req.method();
          if (u.pathname === '/mis-tiendas/nueva/importar/web') {
            requests.push(req.postDataJSON());
            const html =
              '<div class="carta-seccion" id="pizza"><h2>Pizzas</h2><div class="type-carta-menu" data-elementor-type="loop-item"><div class="lp-plato-txt"><h3>Pizza prueba</h3><div class="elementor-widget-text-editor">Tomate</div></div><span class="plato-precio">' +
              (priced ? '9,50 EUR' : '') +
              '</span></div></div>';
            const draft = combinar([extraerCatalogoWeb(html, source)]);
            draft.tienda.nombre = 'Fixture shop';
            draft.tienda.direccion = 'Fixture address';
            draft.tienda.tipo = 'restaurante';
            return route.fulfill({
              status: 200,
              json: { ...draft, webSource: source, webCatalogStatus: 'ready' },
            });
          }
          const headers = new Headers(await req.allHeaders());
          headers.set('Cookie', cookie);
          if (method === 'POST') headers.set('Origin', origin);
          const options = { method, headers, body: req.postDataBuffer() ?? undefined };
          const result =
            (await request(u.pathname + u.search, options)) ??
            (await worker.fetch(new Request(u, options), env));
          if (u.pathname === '/mis-tiendas/nueva/importar/modo')
            return route.fulfill({
              status: result.status,
              json: { ...(await result.json()), web: true },
            });
          return route.fulfill({
            status: result.status,
            headers: Object.fromEntries(result.headers),
            body: Buffer.from(await result.arrayBuffer()),
          });
        });
        const before = raw.prepare('SELECT count(*) n FROM stores').get().n;
        await page.goto(origin + '/mis-tiendas/nueva/importar?asistente=1');
        await page.getByRole('button', { name: 'Yes, I have a website', exact: true }).click();
        await page.getByRole('textbox', { name: 'Website address' }).fill(source);
        await page
          .getByRole('checkbox', { name: /I authorize importing public business data/ })
          .check();
        await page.getByRole('button', { name: 'Continue', exact: true }).click();
        await page.getByRole('heading', { name: 'Here is what we have' }).waitFor();
        await page
          .locator('[data-stat=products] .asistente-summary-value')
          .filter({ hasText: /^1$/ })
          .waitFor();
        if (!priced) {
          const detail = page.locator('[data-summary-section=web]');
          assert.match(
            await detail.locator('summary').first().textContent(),
            /1 without verified prices/,
          );
          await detail.locator('summary').first().click();
          await page.getByText(/1 products without verified EUR prices/).waitFor();
        } else
          assert.equal(await page.getByText(/products without verified EUR prices/).count(), 0);
        await page.getByRole('button', { name: 'Review details', exact: true }).click();
        await page.getByRole('button', { name: 'Confirm category', exact: true }).click();
        await page.getByRole('button', { name: 'Menu and orders', exact: true }).click();
        await page.getByRole('button', { name: 'Yes, correct', exact: true }).click();
        await page.getByRole('button', { name: 'Yes, correct', exact: true }).click();
        await page.getByRole('button', { name: 'Yes, correct', exact: true }).click();
        await page.getByRole('heading', { name: 'Review products and prices' }).waitFor();
        assert.equal(await page.locator('.revision-tabla tbody tr').count(), 1);
        const fields = page.locator('.revision-tabla tbody tr').first().locator('input');
        assert.equal(await fields.nth(1).inputValue(), priced ? '9,50' : '0');
        if (!priced) {
          await page.getByText('Price pending (€0)', { exact: true }).waitFor();
          assert.equal(
            await page.locator('.revision-tabla tbody tr.revision-pending-row').count(),
            1,
          );
        }
        assert.equal(raw.prepare('SELECT count(*) n FROM stores').get().n, before);
        assert.deepEqual(requests, [{ url: source, confirmed: true }]);
        assert.deepEqual(external, []);
        assert.deepEqual(errors, []);
      } finally {
        await page?.unrouteAll({ behavior: 'ignoreErrors' });
        await browser?.close();
        raw.close();
      }
    },
  );
