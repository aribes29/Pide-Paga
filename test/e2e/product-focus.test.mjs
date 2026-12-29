import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'alta: Guardar enfoca el primer obligatorio o erróneo, sin mover el foco al escribir',
  { timeout: 90_000 },
  async () => {
    const { request, raw, env } = setup();
    raw.exec(
      "INSERT INTO stores(slug,name) VALUES ('producto-demo','Tienda genérica'); INSERT INTO store_memberships VALUES ('producto-demo','focus-owner','owner'); INSERT INTO store_product_categories(store_slug,name) VALUES ('producto-demo','Bebidas'),('producto-demo','Postres'),('noctiva','Dulces')",
    );
    let browser;
    try {
      const start = await request('/auth/google');
      const login = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(start.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
        1_000_000,
        async () => ({ subject: 'focus-owner', email: owner }),
      );
      const cookie = login.headers.getSetCookie().at(-1).split(';')[0];
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 360, height: 800 },
        reducedMotion: 'reduce',
      });
      let posts = 0;
      await page.route('**/*', async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        if (req.method() === 'POST' && url.pathname.endsWith('/productos/nuevo')) posts++;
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
      for (const shop of ['noctiva', 'producto-demo']) {
        await page.goto(origin + '/tiendas/' + shop + '/productos/nuevo');
        const form = page.locator('#product-form');
        const field = (name) => form.locator('[name="' + name + '"]');
        const button = page.getByRole('button', { name: 'Guardar producto', exact: true });
        const focused = async (name) => {
          const target = name === 'photo' ? form.locator('[data-product-picker]') : field(name);
          await page.waitForFunction(
            (name) =>
              name === 'photo'
                ? document.activeElement?.hasAttribute('data-product-picker')
                : document.activeElement?.getAttribute('name') === name,
            name,
          );
          assert.equal(await target.evaluate((el) => document.activeElement === el), true);
        };
        const save = async (name) => {
          await button.click();
          await focused(name);
          assert.ok(await page.locator('#product-feedback').isVisible());
        };
        const initialPosts = posts;
        await save('name');
        await field('name').fill('Producto prueba');
        await save('category');
        await field('category').selectOption(shop === 'noctiva' ? 'Fermentos lácticos' : 'Bebidas');
        await save('description');
        await field('description').fill('Descripción real');
        await save('price');
        await field('price').fill('3,50');
        await field('quantity').fill('-1');
        await field('ingredients').fill('Leche');
        await focused('ingredients');
        await save('quantity');
        await field('quantity').fill('1,5');
        await field('unit').selectOption('ud');
        await save('quantity');
        await field('unit').selectOption('g');
        await field('price').fill('1,001');
        await save('price');
        await field('price').fill('3,50');
        await field('stockUnits').fill('');
        await field('saleUnits').fill('');
        await save('stockUnits');
        await field('stockUnits').fill('4');
        await save('saleUnits');
        await field('saleUnits').fill('5');
        await save('saleUnits');
        await field('saleUnits').fill('2');
        await field('stockUnits').fill('-1');
        await field('photo').setInputFiles({
          name: 'invalid.txt',
          mimeType: 'text/plain',
          buffer: Buffer.from('No foto'),
        });
        await save(shop === 'noctiva' ? 'stockUnits' : 'photo');
        await field('stockUnits').fill('4');
        await save('photo');
        await form.getByRole('button', { name: 'Deshacer cambio de foto' }).click();
        assert.equal(posts, initialPosts);
        await field('photo').setInputFiles({
          name: 'invalid.png',
          mimeType: 'image/png',
          buffer: Buffer.from('No foto real'),
        });
        await save('photo');
        assert.equal(posts, initialPosts + 1);
        assert.equal(await field('name').inputValue(), 'Producto prueba');
        assert.equal(await field('description').inputValue(), 'Descripción real');
        assert.equal(await field('price').inputValue(), '3,50');
        assert.equal(await field('stockUnits').inputValue(), '4');
        assert.equal(await field('saleUnits').inputValue(), '2');
        assert.equal(await field('photo').evaluate((el) => el.files.length), 1);
        await page.setViewportSize({ width: 1280, height: 840 });
        // No successful write to the real catalog; the next page is another fictitious form.
        page.once('dialog', (d) => d.accept());
      }
      assert.equal(raw.prepare('SELECT count(*) AS n FROM store_products').get().n, 0);
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
