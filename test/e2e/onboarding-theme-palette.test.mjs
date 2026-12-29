import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'Onboarding keeps its authored day and night palettes under Chromium forced darkening',
  { timeout: 120000 },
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
      const cdp = await page.context().newCDPSession(page);
      await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
      const stage = (name) => page.locator('#asistente-progresivo[data-state="' + name + '"]');
      const modeButton = page.locator('#theme');
      const renderedColors = async (panel) => {
        const sample = await panel.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const heading = el.querySelector('.asistente-progreso strong');

          return {
            points: [
              [2, 10],
              [2, innerHeight - 5],
              [Math.floor(r.x + r.width / 2), Math.floor(r.y + 5)],
            ],
            heading: [
              Math.ceil(r.x + 12),
              Math.ceil(r.y + 12),
              Math.floor(r.width - 24),
              Math.min(140, Math.floor(r.height - 24)),
            ],
            foreground: getComputedStyle(heading).color.match(/\d+/g).map(Number),
          };
        });
        const screenshot = await page.screenshot({ animations: 'disabled', caret: 'hide' });
        return page.evaluate(
          async ({ png, sample }) => {
            const image = await createImageBitmap(
              new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], { type: 'image/png' }),
            );
            const canvas = document.createElement('canvas');
            canvas.width = image.width;
            canvas.height = image.height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(image, 0, 0);
            image.close();
            const pixels = ctx.getImageData(...sample.heading).data;
            let headingInk = 0;
            for (let i = 0; i < pixels.length; i += 4) {
              if (sample.foreground.every((value, j) => Math.abs(pixels[i + j] - value) <= 12))
                headingInk++;
            }
            return {
              backgrounds: sample.points.map(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data]),
              headingInk,
            };
          },
          { png: screenshot.toString('base64'), sample },
        );
      };
      const check = async (panel, name, widths = [1280]) => {
        await panel.waitFor();
        for (const width of widths) {
          await page.setViewportSize({ width, height: 900 });
          await page.evaluate(() => window.scrollTo(0, 0));
          for (const night of [false, true]) {
            if (
              (await page
                .locator('body')
                .evaluate((b) => b.classList.contains('asistente-noche'))) !== night
            )
              await modeButton.click();
            await cdp.send('Emulation.setAutoDarkModeOverride', { enabled: false });
            const normal = await renderedColors(panel);
            assert.deepEqual(
              normal.backgrounds[2],
              night ? [246, 234, 213, 255] : [255, 253, 248, 255],
              name + ' normal panel',
            );
            assert.deepEqual(
              normal.backgrounds[1],
              night ? [33, 20, 38, 255] : [247, 245, 239, 255],
              name + ' normal page',
            );
            assert.ok(normal.headingInk > 20, name + ' heading uses the authored dark ink');
            await cdp.send('Emulation.setAutoDarkModeOverride', { enabled: true });
            const forced = await renderedColors(panel);
            assert.deepEqual(
              forced.backgrounds,
              normal.backgrounds,
              name + ' browser auto-dark must not repaint the palette',
            );
            assert.ok(forced.headingInk > 20, name + ' browser auto-dark must preserve dark text');
            assert.equal(await modeButton.getAttribute('aria-pressed'), String(!night));
          }
        }
        await modeButton.click(); // return to day, even with browser dark preference
        await page.setViewportSize({ width: 1280, height: 900 });
      };
      await page.goto(origin + path);
      await check(stage('web'), 'web', [1280, 390]);
      await page.reload();
      await stage('web').waitFor();
      assert.equal(await modeButton.getAttribute('aria-pressed'), 'true');
      await stage('web').locator('[data-choice=yes]').click();
      await check(stage('url'), 'url');
      await page.locator('.asistente-atras').click();
      await stage('web').locator('[data-choice=no]').click();
      await check(stage('source'), 'source');
      await stage('source').locator('[data-choice=files]').click();
      await check(stage('files'), 'files', [1280, 390]);
      await page.locator('.asistente-atras').click();
      await page.getByRole('button', { name: 'Pegar texto' }).click();
      await check(stage('text'), 'text');
      await page
        .getByRole('textbox', { name: 'Texto de tu carta' })
        .fill('Nombre: Bar de prueba\nTipo: Bar / cocteleria\n# Bebidas\nAgua - 2,50 € - Sin gas');
      await page.getByRole('button', { name: 'Analizar mi carta' }).click();
      await check(stage('summary'), 'summary');
      await page.getByRole('button', { name: 'Revisar datos' }).click();
      await check(stage('category'), 'category');
      await page.getByRole('button', { name: 'Confirmar categoría' }).click();
      await check(stage('orderMode'), 'order mode');
      await page.getByRole('button', { name: 'Carta y pedidos', exact: true }).click();
      await check(stage('nombre'), 'name');
      await page.getByRole('button', { name: 'Sí, es correcto' }).click();
      await check(stage('direccion'), 'address');
      await page.getByRole('button', { name: 'Configurar más tarde' }).click();
      await check(stage('horario'), 'hours');
      await page.getByRole('button', { name: 'Configurar más tarde' }).click();
      await check(stage('productos'), 'products');
      await page.getByRole('button', { name: 'Ver mi tienda' }).click();
      await check(page.locator('#edicion[data-review-step=aspecto]'), 'appearance');
      await page.locator('[data-paso="tienda"]').click();
      await check(page.locator('#edicion[data-review-step=tienda]'), 'store review');
      await page.locator('[data-paso="productos"]').click();
      await check(page.locator('#edicion[data-review-step=productos]'), 'product review');
      await page.locator('[data-paso="aspecto"]').click();
      await page.locator('#siguiente').click();
      await check(
        page.locator('#edicion[data-review-step=confirmacion]'),
        'confirmation',
        [1280, 390],
      );
      await cdp.detach();
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
