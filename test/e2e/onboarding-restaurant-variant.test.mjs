import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

for (const variant of ['restaurant', 'restaurantv2']) {
  test('Selector compacto y catálogo final: ' + variant, { timeout: 30000 }, async () => {
    const { request, raw, env } = setup();
    env.STORE_CREATOR_EMAIL = owner;
    raw.exec(
      readFileSync(
        new URL('../../drizzle/0062_menu_template_visual_remaining.sql', import.meta.url),
        'utf8',
      ),
    );
    let browser;
    async function login(customer = false) {
      const start = await request('/auth/google' + (customer ? '?modo=cliente' : ''));
      const response = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(start.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
        1000000,
        async () => ({
          subject: customer ? 'empty-e2e-customer' : 'empty-e2e-owner',
          email: customer ? 'customer@example.org' : owner,
        }),
      );
      return response.headers
        .getSetCookie()
        .find((c) =>
          c.startsWith(customer ? '__Host-pide-paga-customer=' : '__Host-noctiva-merchant='),
        )
        .split(';')[0];
    }
    try {
      const cookies = (await login()) + '; ' + (await login(true));
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 1280, height: 720 },
      });
      await page.route(origin + '/**', async (route) => {
        const req = route.request(),
          url = new URL(req.url()),
          headers = new Headers(await req.allHeaders());
        headers.set('Cookie', cookies);
        if (req.method() === 'POST') headers.set('Origin', origin);
        const opts = { method: req.method(), headers, body: req.postDataBuffer() ?? undefined };
        const res =
          (await request(url.pathname + url.search, opts)) ??
          (await worker.fetch(new Request(url, opts), env));
        return route.fulfill({
          status: res.status,
          headers: Object.fromEntries(res.headers),
          body: Buffer.from(await res.arrayBuffer()),
        });
      });
      await page.goto(origin + '/mis-tiendas/nueva/importar');
      await page.getByRole('button', { name: 'No tengo página web', exact: true }).click();
      await page.getByRole('button', { name: 'Introducir a mano', exact: true }).click();
      await page
        .getByRole('combobox', { name: 'Tipo de comercio', exact: true })
        .selectOption('restaurante');
      const category = page.getByRole('combobox', { name: 'Tipo de comercio', exact: true });
      const select = page.getByRole('combobox', { name: 'Plantilla visual', exact: true });
      const options = () =>
        select.locator('option').evaluateAll((nodes) => nodes.map((o) => o.value));
      assert.deepEqual(await options(), ['restaurant', 'restaurantv2']);
      assert.match(await select.getAttribute('title'), /compatible/);
      assert.equal(
        await select.getAttribute('aria-description'),
        await select.getAttribute('title'),
      );
      assert.deepEqual(await select.locator('option').allTextContents(), [
        'Restaurante V1',
        'Restaurante V2',
      ]);
      await select.selectOption('restaurantv2');
      assert.equal(
        await page.locator('.template-miniature').getAttribute('data-template-preview'),
        'restaurantv2',
      );
      await category.selectOption('cafeteria');
      assert.deepEqual(await options(), ['cafe']);
      assert.equal(
        await page.locator('.template-miniature').getAttribute('data-template-preview'),
        'cafe',
      );
      await category.selectOption('restaurante');
      assert.deepEqual(await options(), ['restaurant', 'restaurantv2']);
      await select.selectOption(variant);
      assert.equal(
        await page.locator('.template-miniature').getAttribute('data-template-preview'),
        variant,
      );
      for (const [width, height] of [
        [1280, 720],
        [1024, 540],
        [390, 844],
        [320, 640],
      ]) {
        await page.setViewportSize({ width, height });
        const metrics = await page.locator('#asistente-progresivo').evaluate((el) => ({
          width: document.documentElement.scrollWidth,
          height: document.documentElement.scrollHeight,
          bottom: el.getBoundingClientRect().bottom,
        }));
        assert.ok(metrics.width <= width, JSON.stringify(metrics));
        assert.ok(metrics.bottom <= height + 1, JSON.stringify({ width, height, metrics }));
        if (
          process.env.RESTAURANT_CAPTURE_DIR &&
          variant === 'restaurantv2' &&
          (width === 1280 || width === 320)
        )
          await page.screenshot({
            path: process.env.RESTAURANT_CAPTURE_DIR + '/category-' + width + '.png',
          });
      }
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.getByRole('button', { name: 'Confirmar categoría' }).click();
      await page.getByRole('button', { name: 'Carta y pedidos', exact: true }).click();
      await page.getByRole('textbox', { name: 'Nombre del comercio' }).fill('Prueba alta flexible');
      await page.getByRole('button', { name: 'Guardar y continuar' }).click();
      await page.getByRole('button', { name: 'Configurar más tarde' }).click();
      await page.getByRole('button', { name: 'Configurar más tarde' }).click();
      await page.getByRole('button', { name: 'Añadir producto', exact: true }).click();
      await page.locator('[data-product-field=nombre]').fill('Plato de ejemplo');
      await page.locator('[data-product-field=precio]').fill('4,50');
      await page.getByRole('button', { name: 'Ver mi tienda' }).click();
      const color = variant === 'restaurantv2' ? '#175486' : '#efd1b5';
      const expected = variant === 'restaurantv2' ? 'rgb(23, 84, 134)' : 'rgb(239, 209, 181)';
      await page.getByLabel('Color de fondo').fill(color);
      const preview = page.locator('.vista .commerce-ui');
      assert.ok(await preview.locator('.client-hero').isVisible());
      assert.equal(await page.locator('.vista').getAttribute('data-template-id'), variant);
      assert.equal(
        await page.getByRole('combobox', { name: 'Plantilla visual', exact: true }).inputValue(),
        variant,
      );
      assert.equal(await preview.evaluate((el) => getComputedStyle(el).backgroundColor), expected);
      const photo = await page.evaluate(() => {
        const canvas = document.createElement('canvas');
        canvas.width = 200;
        canvas.height = 80;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#bf6050';
        ctx.fillRect(0, 0, 200, 80);
        ctx.fillStyle = '#186d90';
        ctx.fillRect(100, 0, 100, 80);
        return canvas.toDataURL('image/png').split(',')[1];
      });
      await page.getByLabel('Cabecera', { exact: true }).setInputFiles({
        name: 'cabecera.png',
        mimeType: 'image/png',
        buffer: Buffer.from(photo, 'base64'),
      });
      await page.locator('.vista img.imported-cover').waitFor();
      const previewCover = await page.locator('.vista img.imported-cover').getAttribute('src');
      assert.ok(previewCover.startsWith('data:image/webp;base64,'));
      assert.equal(await preview.evaluate((el) => getComputedStyle(el).backgroundColor), expected);
      await page.locator('#siguiente').click();
      await page.getByRole('heading', { name: 'Confirmación de la tienda' }).waitFor();
      await page
        .getByRole('checkbox', {
          name: 'Confirmo publicar solo los productos válidos y guardar los pendientes.',
        })
        .check();
      await page.getByRole('button', { name: 'Crear tienda con este catálogo' }).click();
      await page.waitForURL(/\/comprar\/prueba-alta-flexible$/);
      const client = page.locator('body.template-' + variant);
      await client.waitFor();
      if (variant === 'restaurantv2')
        assert.match(
          await client
            .locator('.client-shop-name')
            .evaluate((el) => getComputedStyle(el).fontFamily),
          /Georgia/,
        );
      assert.equal(
        raw
          .prepare("SELECT template_id FROM store_designs WHERE store_slug='prueba-alta-flexible'")
          .get().template_id,
        variant,
      );
      assert.equal(await client.evaluate((el) => getComputedStyle(el).backgroundColor), expected);
      if (variant === 'restaurantv2') {
        assert.equal(
          await client
            .locator('.store-identity')
            .evaluate((el) => getComputedStyle(el).backgroundColor),
          'rgb(67, 40, 61)',
        );
        assert.equal(
          await client.locator('.client-shop-name').evaluate((el) => getComputedStyle(el).color),
          'rgb(255, 245, 228)',
        );
        assert.ok(
          await client
            .locator('.client-hero')
            .evaluate((el) => el.getBoundingClientRect().height >= 170),
        );
        raw
          .prepare(
            "UPDATE store_products SET ingredients='Trigo y huevo' WHERE store_slug='prueba-alta-flexible'",
          )
          .run();
        await page.reload();
        await page
          .locator('.client-ingredients')
          .getByText(/Trigo y huevo/)
          .waitFor();
        await page.getByText('Consulta al comercio sobre alérgenos', { exact: true }).waitFor();
        const theme = page.locator('[data-platform-theme-toggle]').first();
        await theme.waitFor();
        for (const mode of ['night', 'day']) {
          if ((await page.locator('html').getAttribute('data-platform-theme')) !== mode)
            await theme.click();
          assert.equal(
            await client.evaluate((el) => getComputedStyle(el).backgroundColor),
            expected,
          );
        }
      }
      const image = page.locator('.imported-cover');
      await image.waitFor();
      assert.equal(await image.getAttribute('src'), '/comprar/prueba-alta-flexible/marca/cabecera');
      await page.waitForFunction(
        () => document.querySelector('.imported-cover').naturalWidth === 200,
      );
      if (process.env.RESTAURANT_CAPTURE_DIR && variant === 'restaurantv2')
        await page.screenshot({
          path: process.env.RESTAURANT_CAPTURE_DIR + '/client.png',
          fullPage: true,
        });
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 800 });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      }
      await page.setViewportSize({ width: 1280, height: 800 });
      const saved = raw
        .prepare(
          "SELECT review_json, cover, cover_type FROM store_menu_imports WHERE slug='prueba-alta-flexible'",
        )
        .get();
      assert.equal(JSON.parse(saved.review_json).backgroundColor, color);
      assert.equal(saved.cover_type, 'image/webp');
      assert.deepEqual(Buffer.from(saved.cover), Buffer.from(previewCover.split(',')[1], 'base64'));
      await page.goto(origin + '/tiendas/prueba-alta-flexible');
      const banner = page.locator('.merchant-template-banner');
      await banner.waitFor();
      assert.match(
        await banner.evaluate((el) => getComputedStyle(el).backgroundImage),
        /prueba-alta-flexible\/marca\/cabecera/,
      );
      const loaded = await banner.evaluate(async (el) => {
        const url = getComputedStyle(el).backgroundImage.slice(5, -2);
        const image = new Image();
        image.src = url;
        await image.decode();
        return image.naturalWidth;
      });
      assert.equal(loaded, 200);
    } finally {
      await browser?.close();
      raw.close();
    }
  });
}
