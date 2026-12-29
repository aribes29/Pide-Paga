import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin } from '../shop-fixture.mjs';

// The seven masters are real v2 layouts. Commerce names/products/QRs are fictitious.
const variants = [
  [
    'brasa',
    'Hamburgueserías',
    'Hamburguesería de prueba',
    'Hamburguesa clásica',
    'Bebida de prueba',
  ],
  ['cafe', 'Cafeterías', 'Cafetería de prueba', 'Café con leche', 'Tostada de prueba'],
  [
    'cocktail',
    'Bar / coctelería',
    'Coctelería de prueba',
    'Cóctel de prueba',
    'Aperitivo de prueba',
  ],
  ['restaurant', 'Restaurantes', 'Restaurante de prueba', 'Ensalada de prueba', 'Postre de prueba'],
  ['general', 'Otros comercios', 'Comercio de prueba', 'Artículo de prueba', 'Otro artículo'],
  ['pastry', 'Pastelerías', 'Pastelería de prueba', 'Tarta de prueba', 'Pastel de prueba'],
  ['noctiva', 'Fermentos', 'Fermentos de prueba', 'Fermento de prueba', 'Bebida de prueba'],
];
test(
  'Las siete cartas en consulta conservan precios sin solape y nombres de idioma completos',
  { timeout: 90000 },
  async () => {
    const { request, raw, env } = setup();
    let browser;
    try {
      for (const migration of ['0061_menu_template_visual', '0062_menu_template_visual_remaining'])
        raw.exec(
          readFileSync(new URL('../../drizzle/' + migration + '.sql', import.meta.url), 'utf8'),
        );
      const start = await request('/auth/google?modo=cliente');
      const login = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(start.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
        1000000,
        async () => ({ subject: 'catalog-layout-fixture', email: 'buyer@example.com' }),
      );
      const cookie = login.headers.getSetCookie().at(-1).split(';')[0];
      const shops = variants.map(([id, category, name, p1, p2]) => {
        const slug = 'captura-' + id,
          point = crypto.randomUUID();
        raw
          .prepare('INSERT INTO stores(slug,name,table_orders_enabled) VALUES(?,?,0)')
          .run(slug, name);
        raw
          .prepare(
            'INSERT INTO store_operating_settings(store_slug,directory_category) VALUES (?,?)',
          )
          .run(slug, category);
        raw
          .prepare(
            "INSERT INTO delivery_points(id,store_slug,kind,code) VALUES (?,?,'table','MESA7')",
          )
          .run(point, slug);
        const add = raw.prepare(
          'INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,catalog_category,stock_units,sale_units,catalog_visible) VALUES (?,?,?,?,?,1,?,3,3,1)',
        );
        add.run(
          crypto.randomUUID(),
          slug,
          p1,
          'Descripción ficticia para la demostración.',
          450,
          'Selección',
        );
        add.run(
          crypto.randomUUID(),
          slug,
          p2,
          'Producto ficticio, sin pedidos reales.',
          250,
          'Otros',
        );
        return { id, slug, point };
      });
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'es-ES',
        colorScheme: 'dark',
        viewport: { width: 390, height: 844 },
        reducedMotion: 'reduce',
      });
      await page.route('**/*', async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        const opts = {
          method: req.method(),
          headers: { ...req.headers(), cookie },
          body: req.postDataBuffer() ?? undefined,
        };
        const response =
          (await request(url.pathname + url.search, opts)) ??
          (await worker.fetch(new Request(url, opts), env));
        return route.fulfill({
          status: response.status,
          headers: Object.fromEntries(response.headers),
          body: Buffer.from(await response.arrayBuffer()),
        });
      });
      for (const shop of shops) {
        await page.goto(origin + '/comprar/' + shop.slug + '?punto=' + shop.point);
        await page
          .getByText(
            'Carta disponible para consulta. Pedidos por QR temporalmente no disponibles.',
            { exact: true },
          )
          .waitFor();
        assert.equal(await page.locator('.menu-style-v1').count(), 1);
        assert.equal(
          await page.locator('[data-live-buy],[data-open-cart],[data-live-sold]').count(),
          0,
        );
        assert.equal(await page.locator('.catalog-grid>li').count(), 2);
        assert.deepEqual(
          (await page.locator('.catalog-grid .catalog-price').allTextContents())
            .map((s) => s.trim().replace(/\s+/g, ' '))
            .sort(),
          ['2,50 €', '4,50 €'],
        );
        for (const width of [320, 390, 1280]) {
          await page.setViewportSize({ width, height: 844 });
          for (const mode of ['night', 'day']) {
            const current =
              (await page.locator('.platform-theme-toggle').getAttribute('aria-pressed')) === 'true'
                ? 'day'
                : 'night';
            if (current !== mode) {
              await page.locator('.platform-theme-toggle').click();
              await page.waitForFunction(
                (mode) => document.documentElement.dataset.platformTheme === mode,
                mode,
              );
            }
            const geo = await page.evaluate(() => {
              const rect = (el) => el.getBoundingClientRect();
              const footer = document.querySelector('.client-dock-consultation'),
                last = Array.from(document.querySelectorAll('.catalog-grid>li')).map(rect),
                header = document.querySelector('.client-top-inner'),
                lang = document.querySelector('[data-language-picker]');
              const style = getComputedStyle(lang),
                canvas = document.createElement('canvas'),
                ctx = canvas.getContext('2d');
              ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
              const textWidth = Math.max(
                ...Array.from(lang.options).map((o) => ctx.measureText(o.textContent).width),
              );
              return {
                position: getComputedStyle(footer).position,
                footerTop: rect(footer).top,
                maxProductBottom: Math.max(...last.map((r) => r.bottom)),
                pageWidth: document.documentElement.scrollWidth,
                langWidth: rect(lang).width,
                requiredWidth:
                  textWidth + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) + 22,
                headerContains:
                  rect(lang).left >= rect(header).left && rect(lang).right <= rect(header).right,
                logoutFits: rect(footer.querySelector('button')).right <= rect(footer).right,
              };
            });
            assert.equal(geo.position, 'static', shop.id);
            assert.ok(geo.footerTop >= geo.maxProductBottom, JSON.stringify(geo));
            assert.ok(geo.pageWidth <= width, JSON.stringify(geo));
            assert.ok(geo.langWidth >= geo.requiredWidth, JSON.stringify(geo));
            assert.ok(geo.headerContains && geo.logoutFits, JSON.stringify(geo));
            if (width === 390 && mode === 'night' && process.env.QR_CAPTURE_DIR)
              await page.screenshot({
                path: process.env.QR_CAPTURE_DIR + '/' + shop.id + '.png',
                fullPage: true,
              });
          }
        }
        await page.setViewportSize({ width: 320, height: 844 });
        for (const language of ['ca', 'en', 'fr', 'de', 'nl', 'es']) {
          await page.locator('[data-language-picker]').selectOption(language);
          assert.equal(await page.locator('html').getAttribute('lang'), language);
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
            false,
            shop.id + ' ' + language,
          );
        }
      }
      raw.prepare('UPDATE stores SET table_orders_enabled=1 WHERE slug=?').run(shops[0].slug);
      await page.goto(origin + '/comprar/' + shops[0].slug + '?punto=' + shops[0].point);
      await page.locator('[data-open-cart]').waitFor();
      assert.equal(await page.locator('.client-dock-consultation').count(), 0);
      assert.equal(
        await page.locator('.client-dock').evaluate((el) => getComputedStyle(el).position),
        'fixed',
      );
      assert.equal(raw.prepare('SELECT count(*) n FROM customer_orders').get().n, 0);
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
