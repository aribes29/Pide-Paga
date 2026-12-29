import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { assertEditorShell } from './onboarding-shell-assertions.mjs';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'Manual entry skips the analysis summary, preserves draft, navigates back, and adds a product without analysis',
  { timeout: 60000 },
  async () => {
    const { request, raw, env } = setup();
    env.STORE_CREATOR_EMAIL = owner;
    let browser;
    try {
      const first = await request('/auth/google');
      const login = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(first.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: first.headers.getSetCookie()[0].split(';')[0] } },
        1000000,
        async () => ({ subject: 'manual-entry-owner', email: owner }),
      );
      const cookie = login.headers
        .getSetCookie()
        .find((c) => c.startsWith('__Host-noctiva-merchant='))
        .split(';')[0];
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
        args: ['--no-sandbox', '--disable-dev-shm-usage'],
      });
      const page = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 1280, height: 720 },
      });
      const calls = [];
      await page.route(origin + '/**', async (route) => {
        const req = route.request(),
          u = new URL(req.url()),
          method = req.method(),
          headers = new Headers(await req.allHeaders());
        headers.set('Cookie', cookie);
        if (method === 'POST') headers.set('Origin', origin);
        if (method === 'POST') calls.push(u.pathname);
        const r = await request(u.pathname + u.search, {
          method,
          headers,
          body: req.postDataBuffer() ?? undefined,
        });
        return route.fulfill({
          status: r.status,
          headers: Object.fromEntries(r.headers),
          body: Buffer.from(await r.arrayBuffer()),
        });
      });
      const path = '/mis-tiendas/nueva/importar';
      const count = raw.prepare('SELECT count(*) n FROM stores').get().n;
      await page.goto(origin + path);
      await page.getByRole('button', { name: 'No tengo página web', exact: true }).click();
      const manual = page.getByRole('button', { name: 'Introducir a mano', exact: true });
      await manual.waitFor();
      assert.match(
        await page.locator('#asistente-source-text').textContent(),
        /Extrae productos y precios/,
      );
      assert.match(await page.locator('#asistente-source-manual').textContent(), /sin análisis/);
      await manual.click();
      const category = page.locator('#asistente-progresivo[data-state=category]');
      await category.getByRole('heading', { name: 'Tipo de comercio', exact: true }).waitFor();
      assert.equal(await page.locator('#asistente-progresivo[data-state=summary]').count(), 0);
      await category.locator('.asistente-category-back').click();
      await manual.waitFor();
      await manual.click();
      await category.waitFor();
      await page.locator('.asistente-atras').click();
      await manual.waitFor();
      await manual.click();
      const saved = async () => {
        for (let i = 0; i < 60; i++) {
          const d = await (
            await request(path + '/borrador', { headers: { Cookie: cookie } })
          ).json();
          if (d.value?.draft?.manualEntry === true && d.value.draft.revisionPaso === 'category')
            return d;
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        throw Error('manual draft not saved');
      };
      await saved();
      await page.reload();
      await page.getByRole('button', { name: 'Continuar borrador guardado' }).click();
      await category.getByRole('heading', { name: 'Tipo de comercio', exact: true }).waitFor();
      await category
        .getByRole('combobox', { name: 'Tipo de comercio' })
        .selectOption('restaurante');
      const visual = category.getByRole('combobox', { name: 'Plantilla visual' });
      await visual.selectOption('restaurant');
      assert.equal(await visual.inputValue(), 'restaurant');
      assert.equal(await category.locator('.asistente-template-choice').count(), 0);
      await category.getByRole('button', { name: 'Confirmar categoría' }).click();
      await page.getByRole('button', { name: 'Carta y pedidos', exact: true }).click();
      await page
        .getByRole('textbox', { name: 'Nombre del comercio' })
        .fill('Restaurante manual de prueba');
      await page.getByRole('button', { name: 'Guardar y continuar' }).click();
      await page.getByRole('button', { name: 'Configurar más tarde' }).click();
      await page.getByRole('button', { name: 'Configurar más tarde' }).click();
      await page.getByRole('heading', { name: 'Añade tus productos' }).waitFor();
      await page.getByRole('button', { name: 'Añadir producto', exact: true }).click();
      const name = page.locator('[data-product-field=nombre]');
      assert.equal(await name.evaluate((e) => document.activeElement === e), true);
      await name.fill('Sopa');
      await page.locator('[data-product-field=precio]').fill('5,50');
      await page.locator('[data-product-field=categoria]').fill('Entrantes');
      await page.locator('[data-product-field=descripcion]').fill('Sopa de prueba');
      await page.getByRole('button', { name: 'Guardar borrador', exact: true }).click();
      await page.getByRole('button', { name: 'Ver mi tienda', exact: true }).click();
      await assertEditorShell(page, 'aspecto');
      await page.locator('[data-paso="tienda"]').click();
      await assertEditorShell(page, 'tienda');
      await page.locator('[data-paso="productos"]').click();
      await assertEditorShell(page, 'productos');
      await page.locator('[data-paso="aspecto"]').click();
      await page.locator('#siguiente').click();
      await assertEditorShell(page, 'confirmacion');
      assert.ok(
        calls.every((p) => p === path + '/borrador'),
        JSON.stringify(calls),
      );
      assert.equal(raw.prepare('SELECT count(*) n FROM stores').get().n, count);
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
