import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker, {
  runCatalogTranslationJobs,
  FakeCatalogTranslator,
} from '../../dist/server/index.js';
import { setup, origin, owner, productForm } from '../shop-fixture.mjs';
test(
  'NOCTIVA ingredients and extras change locale without changing ids or totals',
  { timeout: 120_000 },
  async () => {
    const { raw, request, env } = setup();
    let browser;
    try {
      const id = crypto.randomUUID();
      raw
        .prepare(
          "INSERT INTO store_products(id,store_slug,name,description,ingredients,price_cents,created_at,stock_units,sale_units,catalog_visible) VALUES(?,'noctiva','Yocool PREMIUM','Mixto','Leche entera, azúcar de panela, inulina, cultivos.',650,1,4,4,1)",
        )
        .run(id);
      raw.exec(
        "INSERT INTO store_extras(store_slug,id,name,label,price_cents) VALUES('noctiva','_calabaza','Semillas de calabaza','Calabaza',20),('noctiva','_chia','Semillas de chía','Chía',10),('noctiva','_lino','Semillas de lino','Lino',30),('noctiva','_miel','Miel cruda','Miel',20)",
      );
      const start = await request('/auth/google?modo=cliente');
      const login = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(start.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
        1_000_000,
        async () => ({ subject: 'catalog-copy-client', email: 'client@example.com' }),
      );
      const cookie = login.headers.getSetCookie().at(-1).split(';')[0];
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'en-GB',
        viewport: { width: 360, height: 800 },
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
      await page.goto(origin + '/comprar/noctiva/productos/' + id);
      await page.waitForFunction(() => document.documentElement.lang === 'en');
      const picker = page.locator('[data-language-picker]').first();
      const expected = [
        ['en', 'Pumpkin', 'Whole milk'],
        ['ca', 'Carbassa', 'Llet sencera'],
        ['fr', 'Courge', 'Lait entier'],
        ['de', 'Kürbis', 'Vollmilch'],
        ['nl', 'Pompoen', 'Volle melk'],
        ['es', 'Calabaza', 'Leche entera'],
      ];
      await page
        .locator('label.client-extra-tile')
        .filter({ has: page.locator('input[value="_calabaza"]') })
        .click();
      for (const [lang, pumpkin, milk] of expected) {
        await picker.selectOption(lang);
        await page.waitForFunction(
          ([locale, label]) =>
            document.documentElement.lang === locale &&
            document.querySelector('[data-summary-extras]').textContent === label,
          [lang, pumpkin],
        );
        assert.match(await page.locator('.noctiva-product-facts').innerText(), new RegExp(milk));
        assert.match(
          await page
            .locator('label.client-extra-tile')
            .filter({ has: page.locator('input[value="_calabaza"]') })
            .innerText(),
          new RegExp(pumpkin),
        );
        assert.equal(await page.locator('input[value="_calabaza"]').isChecked(), true);
        assert.match(await page.locator('[data-summary-total]').innerText(), /6,70/);
      }
      await picker.selectOption('en');
      await page.locator('[data-detail-form] button[type=submit]').click();
      await page.locator('[data-open-cart]').first().click();
      await page.locator('#customer-cart').waitFor({ state: 'visible' });
      assert.match(await page.locator('.noctiva-cart-extras').innerText(), /Pumpkin/);
      assert.equal(
        raw.prepare('SELECT variant FROM customer_cart_items').get().variant,
        '["_calabaza"]',
      );
      assert.equal(
        raw.prepare("SELECT label FROM store_extras WHERE id='_calabaza'").get().label,
        'Calabaza',
      );
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);

// The application updates persisted translations of new merchant content. The
// browser can switch languages after editing the catalogue without a rebuild.
test(
  'new automatic translations are displayed after a merchant edit without recompiling',
  { timeout: 120_000 },
  async () => {
    const { raw, request, env } = setup();
    let browser;
    try {
      const id = crypto.randomUUID();
      raw
        .prepare(
          "INSERT INTO store_products(id,store_slug,name,description,ingredients,price_cents,created_at,stock_units,sale_units,catalog_visible) VALUES(?,'noctiva','Marca sopa','Crema vegetal','Leche original',350,1,4,4,1)",
        )
        .run(id);
      raw.exec(
        "INSERT INTO store_extras(store_slug,id,name,label,price_cents) VALUES('noctiva','_salsa','Salsa fresca','Salsa',20)",
      );
      const startOwner = await request('/auth/google');
      const merchant = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(startOwner.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: startOwner.headers.getSetCookie()[0].split(';')[0] } },
        1_000_000,
        async () => ({ subject: 'auto-e2e-owner', email: owner }),
      );
      const signed = merchant.headers.getSetCookie().at(-1).split(';')[0];
      const enable = await request('/tiendas/noctiva/traducciones', {
        method: 'POST',
        headers: {
          Cookie: signed,
          Origin: origin,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          accion: 'guardar',
          enabled: '1',
          source_language: 'es',
          protected_terms: 'Marca',
        }),
      });
      assert.equal(enable.status, 303);
      const provider = new FakeCatalogTranslator();
      const drain = async () => {
        for (let i = 0; i < 20; i++) {
          const result = await runCatalogTranslationJobs(env.DB, provider, 1_000_000);
          if (!result.processed && !result.attempted) break;
        }
      };
      await drain();
      const calls = provider.calls.length;
      const start = await request('/auth/google?modo=cliente');
      const login = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(start.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
        1_000_000,
        async () => ({ subject: 'auto-e2e-client', email: 'client@example.com' }),
      );
      const cookie = login.headers.getSetCookie().at(-1).split(';')[0];
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'en-GB',
        viewport: { width: 360, height: 800 },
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
      await page.goto(origin + '/comprar/noctiva/productos/' + id);
      await page.waitForFunction(() =>
        document
          .querySelector('.noctiva-product-description')
          .textContent.includes('[en] Crema vegetal'),
      );
      assert.equal(provider.calls.length, calls);
      const edited = await request('/tiendas/noctiva/productos/' + id + '/editar', {
        method: 'POST',
        headers: { Cookie: signed, Origin: origin },
        body: productForm({
          name: 'Marca sopa',
          description: 'Crema nueva',
          ingredients: 'Leche original',
          quantity: '',
          unit: '',
          price: '3,50',
        }),
      });
      assert.equal(edited.status, 303);
      await drain();
      assert.equal(provider.calls.length, calls + 5);
      await page.reload();
      await page.waitForFunction(() =>
        document
          .querySelector('.noctiva-product-description')
          .textContent.includes('[en] Crema nueva'),
      );
      await page.locator('[data-language-picker]').first().selectOption('fr');
      await page.waitForFunction(() =>
        document
          .querySelector('.noctiva-product-description')
          .textContent.includes('[fr] Crema nueva'),
      );
      assert.match(
        await page.locator('.noctiva-product-facts').innerText(),
        /Original: Leche original/,
      );
      const tile = page
        .locator('label.client-extra-tile')
        .filter({ has: page.locator('input[value="_salsa"]') });
      assert.match(await tile.innerText(), /\[fr\] Salsa/);
      await tile.click();
      assert.match(await page.locator('[data-summary-extras]').innerText(), /\[fr\] Salsa/);
      assert.equal(provider.calls.length, calls + 5);
      assert.match(await page.locator('[data-summary-total]').innerText(), /3,70/);
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
