import { createServer } from 'node:http';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'NOCTIVA: categorías a la izquierda, todas al entrar y navegación sin recarga',
  { timeout: 120_000 },
  async () => {
    const { raw, request, env } = setup();
    let browser;
    try {
      const insert = raw.prepare(
        `INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units,catalog_visible,catalog_category) VALUES(?,'noctiva',?,'Demo',350,1,3,3,1,?)`,
      );
      insert.run(crypto.randomUUID(), 'Fermento de prueba', 'Fermentos lácticos');
      insert.run(crypto.randomUUID(), 'Bebida de prueba', 'Bebidas');
      raw.exec("INSERT INTO store_product_categories(store_slug,name) VALUES('noctiva','Vacía')");
      const start = await request('/auth/google?modo=cliente');
      const login = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(start.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
        1_000_000,
        async () => ({ subject: 'category-client', email: 'client@example.com' }),
      );
      const cookie = login.headers.getSetCookie().at(-1).split(';')[0];
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 1280, height: 840 },
      });
      await page.route('**/*', async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        const options = {
          method: req.method(),
          headers: { ...req.headers(), cookie },
          body: req.postDataBuffer() ?? undefined,
        };
        const response =
          (await request(url.pathname + url.search, options)) ??
          (await worker.fetch(new Request(url, options), env));
        return route.fulfill({
          status: response.status,
          headers: Object.fromEntries(response.headers),
          body: Buffer.from(await response.arrayBuffer()),
        });
      });
      await page.goto(origin + '/comprar/noctiva');
      assert.equal(await page.locator('.client-tag').count(), 0);
      assert.equal(await page.locator('[data-language-picker]').count(), 1);
      assert.equal(await page.locator('#theme').count(), 1);
      const nav = page.locator('.client-categories');
      await nav.getByRole('link', { name: 'Todas', exact: true }).waitFor();
      assert.equal(
        await nav.getByRole('link', { name: 'Todas', exact: true }).getAttribute('aria-current'),
        'true',
      );
      assert.equal(await nav.getByText('Vacía', { exact: true }).count(), 0);
      assert.equal(await page.locator('.catalog-grid>li').count(), 2);
      for (const width of [1280, 360]) {
        await page.setViewportSize({ width, height: 840 });
        const sizes = await page.evaluate(() => {
          const sidebar = document.querySelector('.client-catalog-sidebar').getBoundingClientRect(),
            n = document.querySelector('.client-categories').getBoundingClientRect(),
            title = document.querySelector('#customer-products').getBoundingClientRect(),
            section = document.querySelector('.client-layout>section').getBoundingClientRect(),
            grid = document.querySelector('.catalog-grid').getBoundingClientRect(),
            count = getComputedStyle(document.querySelector('[data-live-count]'));
          return {
            left: n.right <= section.left && title.right <= section.left,
            top: Math.abs(sidebar.top - section.top) < 3,
            titleAboveCategories: title.bottom <= n.top,
            countHidden: count.position === 'absolute' && count.clipPath === 'inset(50%)',
            compact: grid.top - section.top < 20,
            overflow: document.documentElement.scrollWidth > innerWidth,
          };
        });
        assert.deepEqual(
          sizes,
          {
            left: true,
            top: true,
            titleAboveCategories: true,
            countHidden: true,
            compact: true,
            overflow: false,
          },
          'layout ' + width,
        );
      }
      await page.setViewportSize({ width: 1280, height: 840 });
      for (const light of [false, true]) {
        await page.evaluate((enabled) => document.body.classList.toggle('light', enabled), light);
        const colors = await page.evaluate(() => {
          const nav = document.querySelector('.client-categories');
          const selected = nav.querySelector('[aria-current]');
          const other = nav.querySelector('a:not([aria-current])');
          const luminance = (color) => {
            const channels = color
              .match(/\d+(?:\.\d+)?/g)
              .slice(0, 3)
              .map(Number);
            return channels
              .map((channel) => {
                const v = channel / 255;
                return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
              })
              .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
          };
          const contrast = (foreground, background) => {
            const a = luminance(foreground),
              b = luminance(background);
            return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          };
          const bg = getComputedStyle(nav).backgroundColor;
          const activeBg = getComputedStyle(selected).backgroundColor;
          return {
            activeBg,
            normal: contrast(getComputedStyle(other).color, bg),
            active: contrast(getComputedStyle(selected).color, activeBg),
            tabNotConfirm:
              activeBg !==
              getComputedStyle(document.querySelector('.client-quick button')).backgroundColor,
          };
        });
        if (!light) assert.equal(colors.activeBg, 'rgb(158, 69, 159)');
        assert.ok(colors.normal >= 4.5, 'contraste de categoría: ' + JSON.stringify(colors));
        assert.ok(colors.active >= 4.5, 'contraste de pestaña activa: ' + JSON.stringify(colors));
        assert.equal(
          colors.tabNotConfirm,
          true,
          'la categoría activa no usa el verde de confirmación',
        );
      }
      const scrollY = () => page.evaluate(() => window.scrollY);
      const assertScroll = async (position) => {
        await page.evaluate(
          () =>
            new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        );
        assert.equal(await scrollY(), position, 'el filtro no debe mover la pantalla');
        assert.equal(new URL(page.url()).hash, '', 'el filtro no debe navegar a un ancla');
      };
      await page.evaluate(() => {
        window.categoryNavigationMarker = 'kept';
        window.scrollTo(0, 0);
      });
      await nav.getByRole('link', { name: 'Bebidas', exact: true }).click();
      await page.waitForFunction(
        () =>
          document.querySelector('.client-categories [aria-current]')?.textContent === 'Bebidas',
      );
      assert.equal(await page.locator('.catalog-grid>li').count(), 1);
      await assertScroll(0);
      assert.match(await page.locator('.catalog-grid').innerText(), /Bebida de prueba/);
      assert.equal(await page.evaluate(() => window.categoryNavigationMarker), 'kept');
      await nav.getByRole('link', { name: 'Todas', exact: true }).click();
      await page.waitForFunction(() => document.querySelectorAll('.catalog-grid>li').length === 2);
      await assertScroll(0);
      await nav.getByRole('link', { name: 'Todas', exact: true }).click();
      await assertScroll(0);
      await page.setViewportSize({ width: 360, height: 600 });
      await page.evaluate(() => window.scrollTo(0, 55));
      const before = await scrollY();
      assert.ok(before > 0);
      await nav.getByRole('link', { name: 'Bebidas', exact: true }).click();
      await page.waitForFunction(() => document.querySelectorAll('.catalog-grid>li').length === 1);
      await assertScroll(before);
      assert.equal(await page.evaluate(() => window.categoryNavigationMarker), 'kept');
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);

test(
  'NOCTIVA: el propietario abre ajustes y gestiona categorías desde el navegador',
  { timeout: 120_000 },
  async () => {
    const { raw, request, env } = setup();
    let browser, server;
    try {
      const start = await request('/auth/google');
      const login = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(start.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
        1_000_000,
        async () => ({ subject: 'category-owner', email: owner }),
      );
      const cookie = login.headers.getSetCookie().at(-1).split(';')[0];
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 360, height: 840 },
      });
      // Real loopback HTTP navigation: intercepted synthetic HTTPS redirects may bypass Playwright routing.
      server = createServer(async (req, res) => {
        try {
          const chunks = [];
          for await (const chunk of req) chunks.push(chunk);
          const headers = { ...req.headers, cookie };
          if (headers.origin === localOrigin) headers.origin = origin;
          const options = {
            method: req.method,
            headers,
            body: chunks.length ? Buffer.concat(chunks) : undefined,
          };
          const response =
            (await request(req.url, options)) ??
            (await worker.fetch(new Request(origin + req.url, options), env));
          res.writeHead(response.status, Object.fromEntries(response.headers));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (error) {
          res.writeHead(500);
          res.end(String(error));
        }
      });
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const localOrigin = 'http://127.0.0.1:' + server.address().port;
      await page.goto(localOrigin + '/tiendas/noctiva?vista=ajustes');
      assert.equal(await page.locator('.client-tag').count(), 0);
      assert.equal(await page.locator('#theme').count(), 1);
      await page.locator('[data-settings-fold="6"] summary').click();
      await page.getByRole('link', { name: 'Gestionar categorías', exact: true }).click();
      await page.getByRole('heading', { name: 'Categorías de productos' }).last().waitFor();
      await page.getByLabel('Nueva categoría').fill('Postres');
      await page.getByRole('button', { name: 'Añadir categoría', exact: true }).click();
      await page.waitForFunction(() =>
        [...document.querySelectorAll('input[name=name]')].some((i) => i.value === 'Postres'),
      );
      const row = page
        .locator('form')
        .filter({ has: page.locator('input[name=previous][value="Postres"]') });
      await row.getByLabel('Nombre de categoría').fill('Helados');
      await row.getByRole('button', { name: 'Guardar', exact: true }).click();
      await page.locator('input[name=previous][value="Helados"]').waitFor({ state: 'attached' });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
      );
      await page.goto(localOrigin + '/tiendas/noctiva/productos/nuevo');
      const picker = page.getByLabel('Categoría del producto');
      assert.equal(await picker.locator('option[value="Helados"]').count(), 1);
      assert.equal(await picker.getAttribute('required'), '');
      await picker.selectOption('Helados');
      assert.equal(await picker.inputValue(), 'Helados');
    } finally {
      await browser?.close();
      if (server) await new Promise((resolve) => server.close(resolve));
      raw.close();
    }
  },
);
