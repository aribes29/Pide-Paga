import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'Name review uses the compact entry shell and preserves correction, save, focus and back',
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
        async () => ({ subject: 'name-review-fixture', email: owner }),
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
      await page.route(origin + '/**', async (route) => {
        const req = route.request(),
          u = new URL(req.url()),
          method = req.method(),
          headers = new Headers(await req.allHeaders());
        headers.set('Cookie', cookie);
        if (method === 'POST') headers.set('Origin', origin);
        const options = { method, headers, body: req.postDataBuffer() ?? undefined };
        const r =
          (await request(u.pathname + u.search, options)) ??
          (await worker.fetch(new Request(u, options), env));
        return route.fulfill({
          status: r.status,
          headers: Object.fromEntries(r.headers),
          body: Buffer.from(await r.arrayBuffer()),
        });
      });
      const path = '/mis-tiendas/nueva/importar';
      await page.goto(origin + path);
      await page.getByRole('button', { name: 'No tengo página web', exact: true }).click();
      await page.getByRole('button', { name: 'Introducir a mano' }).click();
      await page.getByRole('combobox', { name: 'Tipo de comercio' }).selectOption('restaurante');
      await page.getByRole('button', { name: 'Confirmar categoría' }).click();
      await page.getByRole('button', { name: 'Carta y pedidos', exact: true }).click();
      const panel = page.locator('#asistente-progresivo[data-state=nombre]');
      await panel.waitFor();
      const input = panel.locator('input'),
        back = panel.locator('.revision-name-back'),
        save = panel.locator('.revision-name-save'),
        primary = panel.locator('.revision-name-primary');
      assert.equal(await input.evaluate((e) => document.activeElement === e), true);
      const language = page.getByRole('combobox', { name: 'Idioma / Language' }),
        theme = page.locator('#theme');
      const check = async () => {
        for (const [width, height] of [
          [1440, 900],
          [1280, 720],
          [1024, 540],
          [360, 640],
          [320, 640],
        ]) {
          await page.setViewportSize({ width, height });
          for (const mode of ['night', 'day']) {
            if (
              (await page
                .locator('body')
                .evaluate((e) => e.classList.contains('asistente-noche'))) !==
              (mode === 'night')
            )
              await theme.click();
            const layout = await panel.evaluate((el) => ({
              scrollW: document.documentElement.scrollWidth,
              scrollH: document.documentElement.scrollHeight,
              bottom: el.getBoundingClientRect().bottom,
              bg: getComputedStyle(el).backgroundColor,
              controls: [...el.querySelectorAll('.acciones button,input')].map((e) => ({
                h: e.getBoundingClientRect().height,
                scroll: e.scrollWidth,
                width: e.clientWidth,
                decoration: getComputedStyle(e).textDecorationLine,
              })),
              back: el.querySelector('.revision-name-back').getBoundingClientRect().left,
              save: el.querySelector('.revision-name-save').getBoundingClientRect().left,
            }));
            assert.ok(layout.scrollW <= width, JSON.stringify({ width, height, mode, layout }));
            if (width >= 700)
              assert.ok(
                layout.scrollH <= height + 1 && layout.bottom <= height,
                JSON.stringify({ width, height, mode, layout }),
              );
            assert.ok(
              layout.controls.every(
                (c) => c.h >= 44 && c.scroll <= c.width + 1 && c.decoration === 'none',
              ),
              JSON.stringify(layout),
            );
            assert.ok(layout.back < layout.save);
            assert.ok(['rgb(246, 234, 213)', 'rgb(255, 253, 248)'].includes(layout.bg));
          }
        }
      };
      for (const lang of ['es', 'ca', 'en', 'fr', 'de', 'nl']) {
        await language.selectOption(lang);
        await check();
      }
      await language.selectOption('es');
      await page.setViewportSize({ width: 1280, height: 720 });
      if (!(await page.locator('body').evaluate((e) => e.classList.contains('asistente-noche'))))
        await theme.click();
      const before = await panel.boundingBox();
      await primary.click();
      assert.equal(await input.getAttribute('aria-invalid'), 'true');
      assert.equal(await input.evaluate((e) => document.activeElement === e), true);
      assert.equal(await panel.locator('#review-name-error').isVisible(), false);
      assert.deepEqual(await panel.boundingBox(), before);
      await page
        .locator('#mensaje.platform-toast')
        .filter({ hasText: 'Indica el nombre del comercio.' })
        .waitFor();
      await input.fill('Restaurante de prueba');
      await save.click();
      const remote = async () => {
        for (let i = 0; i < 60; i++) {
          const d = await (
            await request(path + '/borrador', { headers: { Cookie: cookie } })
          ).json();
          if (d.value?.draft?.tienda?.nombre === 'Restaurante de prueba') return d;
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        throw Error('name not saved');
      };
      await remote();
      await back.click();
      await page.locator('#asistente-progresivo[data-state=orderMode]').waitFor();
      await page.getByRole('button', { name: 'Carta y pedidos', exact: true }).click();
      await panel.locator('.revision-valor').waitFor();
      assert.equal(await panel.locator('.revision-valor').textContent(), 'Restaurante de prueba');
      for (const lang of ['es', 'ca', 'en', 'fr', 'de', 'nl']) {
        await language.selectOption(lang);
        await check();
      }
      await language.selectOption('es');
      await page.setViewportSize({ width: 1280, height: 720 });
      if (!(await page.locator('body').evaluate((e) => e.classList.contains('asistente-noche'))))
        await theme.click();
      if (process.env.NAME_CAPTURE) await page.screenshot({ path: process.env.NAME_CAPTURE });
      await panel.locator('.revision-name-edit').click();
      assert.equal(await input.inputValue(), 'Restaurante de prueba');
      assert.equal(await input.evaluate((e) => document.activeElement === e), true);
      await input.fill('Restaurante corregido');
      await primary.click();
      await page.locator('#asistente-progresivo[data-state=direccion]').waitFor();
      await page.locator('.asistente-atras').click();
      await panel.waitFor();
      assert.equal(await panel.locator('.revision-valor').textContent(), 'Restaurante corregido');
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
