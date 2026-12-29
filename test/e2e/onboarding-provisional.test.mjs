import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

for (const withProduct of [false, true]) {
  test(
    'Alta manual ' +
      (withProduct ? 'con solo el nombre del plato y 0 provisional' : 'sin productos'),
    { timeout: 30000 },
    async () => {
      const { request, raw, env } = setup();
      env.STORE_CREATOR_EMAIL = owner;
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
        if (withProduct) {
          await page.getByRole('button', { name: 'Añadir producto', exact: true }).click();
          await page.locator('[data-product-field=nombre]').fill('Plato sin precio');
          assert.equal(await page.locator('[data-product-field=precio]').inputValue(), '0');
          await page.getByText('Precio pendiente (0 €)', { exact: true }).waitFor();
        }
        assert.equal(await page.getByRole('button', { name: /Confirmar precio/i }).count(), 0);
        await page.getByRole('button', { name: 'Ver mi tienda' }).click();
        await page
          .locator('.vista')
          .getByRole('heading', { name: 'Prueba alta flexible' })
          .waitFor();
        if (withProduct)
          await page.locator('.vista').getByText('Plato sin precio', { exact: true }).waitFor();
        await page.locator('#siguiente').click();
        await page.getByRole('heading', { name: 'Confirmación de la tienda' }).waitFor();
        assert.equal(
          await page.getByRole('button', { name: /Confirmar fichas y precios/ }).count(),
          0,
        );
        await page
          .getByRole('checkbox', {
            name: 'Confirmo publicar solo los productos válidos y guardar los pendientes.',
          })
          .check();
        await page.getByRole('button', { name: 'Crear tienda con este catálogo' }).click();
        await page.waitForURL(/\/comprar\/prueba-alta-flexible$/);
        await page.locator('body.template-restaurant').waitFor();
        const rows = raw
          .prepare(
            "SELECT name,price_cents,stock_units,sale_units,catalog_category,description FROM store_products WHERE store_slug='prueba-alta-flexible'",
          )
          .all();
        assert.equal(rows.length, Number(withProduct));
        if (withProduct) {
          assert.deepEqual(
            { ...rows[0] },
            {
              name: 'Plato sin precio',
              price_cents: 0,
              stock_units: 0,
              sale_units: 0,
              catalog_category: 'Sin categoría',
              description: '',
            },
          );
          await page.getByText('Precio pendiente', { exact: true }).waitFor();
          assert.equal(await page.locator('[data-quick-add]').count(), 0);
        }
      } finally {
        await browser?.close();
        raw.close();
      }
    },
  );
}
