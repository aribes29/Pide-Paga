import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

for (const menuStyle of [false, true]) {
  test(
    'Color y cabecera de la tienda: ' + (menuStyle ? 'plantilla visual' : 'plantilla anterior'),
    { timeout: 30000 },
    async () => {
      const { request, raw, env } = setup();
      env.STORE_CREATOR_EMAIL = owner;
      if (menuStyle)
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
        await page.getByRole('button', { name: 'Confirmar categoría' }).click();
        await page.getByRole('button', { name: 'Carta y pedidos', exact: true }).click();
        await page
          .getByRole('textbox', { name: 'Nombre del comercio' })
          .fill('Prueba alta flexible');
        await page.getByRole('button', { name: 'Guardar y continuar' }).click();
        await page.getByRole('button', { name: 'Configurar más tarde' }).click();
        await page.getByRole('button', { name: 'Configurar más tarde' }).click();
        await page.getByRole('button', { name: 'Añadir producto', exact: true }).click();
        await page.locator('[data-product-field=nombre]').fill('Plato de ejemplo');
        await page.locator('[data-product-field=precio]').fill('4,50');
        await page.getByRole('button', { name: 'Ver mi tienda' }).click();
        const color = menuStyle ? '#175486' : '#efd1b5';
        const expected = menuStyle ? 'rgb(23, 84, 134)' : 'rgb(239, 209, 181)';
        await page.getByLabel('Color de fondo').fill(color);
        const preview = page.locator('.vista .commerce-ui');
        assert.equal(
          await preview.evaluate((el) => getComputedStyle(el).backgroundColor),
          expected,
        );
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
        assert.equal(
          await preview.evaluate((el) => getComputedStyle(el).backgroundColor),
          expected,
        );
        await page.locator('#siguiente').click();
        await page.getByRole('heading', { name: 'Confirmación de la tienda' }).waitFor();
        await page
          .getByRole('checkbox', {
            name: 'Confirmo publicar solo los productos válidos y guardar los pendientes.',
          })
          .check();
        await page.getByRole('button', { name: 'Crear tienda con este catálogo' }).click();
        await page.waitForURL(/\/comprar\/prueba-alta-flexible$/);
        const client = page.locator('body.template-restaurant');
        await client.waitFor();
        assert.equal(await client.evaluate((el) => getComputedStyle(el).backgroundColor), expected);
        const image = page.locator('.imported-cover');
        await image.waitFor();
        assert.equal(
          await image.getAttribute('src'),
          '/comprar/prueba-alta-flexible/marca/cabecera',
        );
        await page.waitForFunction(
          () => document.querySelector('.imported-cover').naturalWidth === 200,
        );
        const saved = raw
          .prepare(
            "SELECT review_json, cover, cover_type FROM store_menu_imports WHERE slug='prueba-alta-flexible'",
          )
          .get();
        assert.equal(JSON.parse(saved.review_json).backgroundColor, color);
        assert.equal(saved.cover_type, 'image/webp');
        assert.deepEqual(
          Buffer.from(saved.cover),
          Buffer.from(previewCover.split(',')[1], 'base64'),
        );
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
    },
  );
}
