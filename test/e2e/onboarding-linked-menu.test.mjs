import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { combinar } from '../../src/onboarding/catalogo.mjs';
import { extraerCatalogoWeb } from '../../src/onboarding/web-catalog.mjs';
import { setup, origin, owner } from '../shop-fixture.mjs';

for (const dynamic of [true, false])
  test(
    'Linked menu requires separate consent, preserves original shop and handles ' +
      (dynamic ? 'dynamic shell' : 'verified products'),
    { timeout: 60_000 },
    async () => {
      const { request, raw, env } = setup();
      env.STORE_CREATOR_EMAIL = owner;
      let browser, page;
      const home = 'https://merchant.example.org/',
        menu = 'https://menu.example.org/restaurant';
      try {
        const first = await request('/auth/google'),
          flow = first.headers.getSetCookie()[0].split(';')[0];
        const state = new URL(first.headers.get('Location')).searchParams.get('state');
        const login = await request(
          '/auth/google/callback?code=fixture&state=' + state,
          { headers: { Cookie: flow } },
          1_000_000,
          async () => ({ subject: 'linked-menu-owner', email: owner }),
        );
        const cookie = login.headers
          .getSetCookie()
          .find((c) => c.startsWith('__Host-noctiva-merchant='))
          .split(';')[0];
        browser = await chromium.launch({
          executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
        });
        page = await browser.newPage({ locale: 'en-US', viewport: { width: 390, height: 844 } });
        const calls = [],
          external = [],
          errors = [];
        page.on('request', (req) => {
          if (/^https?:/i.test(req.url()) && !req.url().startsWith(origin))
            external.push(req.url());
        });
        page.on('pageerror', (err) => errors.push(err.message));
        await page.route(origin + '/**', async (route) => {
          const req = route.request(),
            url = new URL(req.url()),
            method = req.method();
          if (url.pathname === '/mis-tiendas/nueva/importar/web') {
            const body = req.postDataJSON();
            calls.push(body);
            if (dynamic && calls.length === 1)
              return route.fulfill({
                status: 422,
                json: { error: 'No se pudo analizar la web.', errorCode: 'web-connector' },
              });
            if (body.url === home) {
              const draft = combinar([]);
              draft.tienda.nombre = 'Original Cafe';
              draft.tienda.tipo = 'cafeteria';
              draft.tienda.direccion = 'Original address';
              return route.fulfill({
                status: 200,
                json: {
                  ...draft,
                  webSource: home,
                  webIdentity: { color: '#123456' },
                  webImageAuth: {},
                  webMenuLinks: [menu],
                  webCatalogStatus: 'empty',
                  webPages: [home, home + 'contact'],
                  webWarnings: [{ url: home + 'hours', code: 'web-http' }],
                  webLimited: true,
                  webMenuPdfs: [home + 'menu.pdf'],
                },
              });
            }
            const draft = dynamic
              ? combinar([])
              : combinar([
                  extraerCatalogoWeb(
                    '<table><caption>Carta</caption><thead><tr><th>Nombre</th><th>Precio</th></tr></thead><tbody><tr><td>Flan</td><td>3,50 EUR</td></tr></tbody></table>',
                    menu,
                  ),
                ]);
            draft.tienda.nombre = 'External provider';
            draft.tienda.tipo = 'restaurante';
            draft.tienda.direccion = 'Other address';
            return route.fulfill({
              status: 200,
              json: {
                ...draft,
                webSource: menu,
                webIdentity: { color: '#654321' },
                webImageAuth: {},
                webMenuLinks: [],
                webCatalogStatus: dynamic ? 'dynamic' : 'ready',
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
          if (url.pathname === '/mis-tiendas/nueva/importar/modo')
            return route.fulfill({
              status: response.status,
              json: { ...(await response.json()), web: true },
            });
          return route.fulfill({
            status: response.status,
            headers: Object.fromEntries(response.headers),
            body: Buffer.from(await response.arrayBuffer()),
          });
        });
        await page.goto(origin + '/mis-tiendas/nueva/importar?asistente=1');
        await page.getByRole('button', { name: 'Yes, I have a website', exact: true }).click();
        await page.getByRole('textbox', { name: 'Website address' }).fill(home);
        await page
          .getByRole('checkbox', { name: /I authorize importing public business data/ })
          .check();
        await page.getByRole('button', { name: 'Continue', exact: true }).click();
        if (dynamic) {
          await page
            .getByText(
              'The local reader did not respond correctly. Check that it is running and try again.',
              { exact: true },
            )
            .waitFor();
          await page.getByRole('button', { name: 'Continue', exact: true }).click();
        }
        await page.getByRole('heading', { name: 'Here is what we have' }).waitFor();
        await page.getByText(menu, { exact: true }).waitFor();
        await page
          .locator('[data-summary-section=web] details>summary')
          .filter({ hasText: '2' })
          .first()
          .click();
        await page.getByText(home + 'contact', { exact: true }).waitFor();
        await page
          .locator('[data-stat=shop] .asistente-summary-value')
          .filter({ hasText: /^Original Cafe$/ })
          .waitFor();
        const second = page.getByRole('button', { name: 'Analyse linked menu' });
        assert.equal(await second.isEnabled(), false);
        assert.equal(calls.filter((c) => c.url === menu).length, 0);
        await page
          .getByRole('checkbox', {
            name: 'I authorize importing public menu data from this separate source for my business.',
          })
          .check();
        await second.click();
        await page.getByRole('heading', { name: 'Here is what we have' }).waitFor();
        const webDetail = page.locator('[data-summary-section=web]');
        if ((await webDetail.getAttribute('open')) === null)
          await webDetail.locator('summary').first().click();
        await page.getByText('Additional menu analysed: ' + menu, { exact: true }).waitFor();
        assert.equal(calls.filter((c) => c.url === menu && c.confirmed === true).length, 1);
        await page
          .locator('[data-stat=shop] .asistente-summary-value')
          .filter({ hasText: /^Original Cafe$/ })
          .waitFor();
        await page
          .locator('[data-stat=address] .asistente-summary-value')
          .filter({ hasText: /^Original address$/ })
          .waitFor();
        assert.equal(
          await page
            .locator('[data-stat=shop] .asistente-summary-value')
            .filter({ hasText: /^External provider$/ })
            .count(),
          0,
        );
        if (dynamic)
          await page.getByText(/This menu appears to load its products with JavaScript/).waitFor();
        else
          await page
            .locator('[data-stat=products] .asistente-summary-value')
            .filter({ hasText: /^1$/ })
            .waitFor();
        assert.deepEqual(external, []);
        assert.deepEqual(errors, []);
        assert.equal(
          raw.prepare("SELECT count(*) n FROM stores WHERE slug='original-cafe'").get().n,
          0,
        );
      } finally {
        await page?.unrouteAll({ behavior: 'ignoreErrors' });
        await browser?.close();
        raw.close();
      }
    },
  );
