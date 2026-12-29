import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { combinar } from '../../src/onboarding/catalogo.mjs';
import { extraerCatalogoWeb } from '../../src/onboarding/web-catalog.mjs';
import { setup, origin, owner } from '../shop-fixture.mjs';

for (const outcome of ['ready', 'quota', 'disabled'])
  test(
    'Browser Run requires independent consent, remains optional and preserves original shop (' +
      outcome +
      ')',
    { timeout: 60000 },
    async () => {
      const configured = outcome !== 'disabled';
      const { request, raw, env } = setup();
      env.STORE_CREATOR_EMAIL = owner;
      let browser, page;
      const home = 'https://merchant.example.org/';
      const menu = 'https://menu.example.org/restaurant';
      const authorization = 'opaque:test-only-render-capability';
      const calls = [],
        external = [],
        errors = [];
      try {
        const first = await request('/auth/google'),
          flow = first.headers.getSetCookie()[0].split(';')[0];
        const state = new URL(first.headers.get('Location')).searchParams.get('state');
        const login = await request(
          '/auth/google/callback?code=fixture&state=' + state,
          { headers: { Cookie: flow } },
          1_000_000,
          async () => ({ subject: 'browser-render-owner', email: owner }),
        );
        const cookie = login.headers
          .getSetCookie()
          .find((c) => c.startsWith('__Host-noctiva-merchant='))
          .split(';')[0];
        browser = await chromium.launch({
          executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
        });
        page = await browser.newPage({ locale: 'en-US', viewport: { width: 390, height: 844 } });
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
            calls.push({ type: 'static', ...body });
            const isHome = body.url === home;
            if (!isHome) assert.equal(body.url, menu);
            const draft = combinar([]);
            draft.tienda.nombre = isHome ? 'Original Cafe' : 'External provider';
            draft.tienda.direccion = isHome ? 'Original address' : 'Other address';
            return route.fulfill({
              status: 200,
              json: {
                ...draft,
                webSource: body.url,
                webIdentity: { color: isHome ? '#123456' : '#654321' },
                webImageAuth: {},
                webMenuLinks: isHome ? [menu] : [],
                webCatalogStatus: isHome ? 'empty' : 'dynamic',
                webPages: [body.url],
                ...(!isHome ? { webRenderAuth: authorization, webRenderSource: menu } : {}),
              },
            });
          }
          if (url.pathname === '/mis-tiendas/nueva/importar/web-render') {
            const body = req.postDataJSON();
            calls.push({ type: 'render', ...body });
            assert.deepEqual(body, { url: menu, authorization, confirmed: true });
            if (outcome === 'quota')
              return route.fulfill({
                status: 429,
                json: { errorCode: 'web-render-quota', retryAt: Date.now() + 3600000 },
              });
            const draft = combinar([
              extraerCatalogoWeb(
                '<section class="menu-category"><h2>Desserts</h2><article class="menu-item"><h3>Rendered Flan</h3><span class="price">3,50 EUR</span><p class="description">Vanilla</p></article></section>',
                menu,
              ),
            ]);
            assert.equal(draft.productos.length, 1);
            draft.tienda.nombre = 'Rendered provider';
            draft.tienda.direccion = 'Wrong address';
            return route.fulfill({
              status: 200,
              json: {
                ...draft,
                webSource: menu,
                webIdentity: { color: '#ff0000' },
                webPages: [menu],
                webCatalogStatus: 'ready',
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
              json: { ...(await response.json()), web: true, webRender: configured },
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
        await page.getByRole('heading', { name: 'Here is what we have' }).waitFor();
        assert.equal(await page.getByRole('button', { name: 'Analyse dynamic menu' }).count(), 0);
        await page
          .getByRole('checkbox', {
            name: 'I authorize importing public menu data from this separate source for my business.',
          })
          .check();
        await page.getByRole('button', { name: 'Analyse linked menu' }).click();
        await page.getByText('Additional menu analysed: ' + menu, { exact: true }).waitFor();
        assert.equal(calls.filter((c) => c.type === 'render').length, 0);
        const action = page.getByRole('button', { name: 'Analyse dynamic menu' });
        if (!configured) {
          assert.equal(await action.count(), 0);
          return;
        }
        assert.equal(await action.isEnabled(), false);
        const consent = page.getByRole('checkbox', {
          name: 'I authorize Cloudflare Browser Run to open this public page to extract products for my business.',
        });
        await consent.check();
        await action.click();
        if (outcome === 'quota') {
          await page.getByText(/The free daily allowance is exhausted/).waitFor();
          assert.equal(calls.filter((c) => c.type === 'render').length, 1);
          assert.equal(await action.isEnabled(), false);
          assert.equal(await consent.isEnabled(), false);
          assert.deepEqual(external, []);
          return;
        }
        await page.getByRole('heading', { name: 'Here is what we have' }).waitFor();
        const renderedDetails = page.locator('[data-summary-section=web]');
        if ((await renderedDetails.getAttribute('open')) === null)
          await renderedDetails.locator('summary').first().click();
        await page.getByText('Dynamic menu analysed: ' + menu, { exact: true }).waitFor();
        await page
          .locator('[data-stat=products] .asistente-summary-value')
          .filter({ hasText: /^1$/ })
          .waitFor();
        await page
          .locator('[data-stat=shop] .asistente-summary-value')
          .filter({ hasText: /^Original Cafe$/ })
          .waitFor();
        await page
          .locator('[data-stat=address] .asistente-summary-value')
          .filter({ hasText: /^Original address$/ })
          .waitFor();
        assert.equal(await action.count(), 0);
        assert.equal(calls.filter((c) => c.type === 'render').length, 1);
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
