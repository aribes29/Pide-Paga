import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'Subida de archivos: escritorio compacto, móvil, selección y retirada',
  { timeout: 45000 },
  async () => {
    const { request, raw, env } = setup();
    env.STORE_CREATOR_EMAIL = owner;
    const storesBefore = raw.prepare('SELECT count(*) n FROM stores').get().n;
    let browser;
    try {
      const start = await request('/auth/google');
      const login = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(start.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
        1000000,
        async () => ({ subject: 'files-compact-fixture', email: owner }),
      );
      const cookie = login.headers
        .getSetCookie()
        .find((c) => c.startsWith('__Host-noctiva-merchant='))
        .split(';')[0];
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 1280, height: 605 },
        colorScheme: 'dark',
        reducedMotion: 'reduce',
      });
      await page.route('**/*', async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        const headers = new Headers(await req.allHeaders());
        headers.set('Cookie', cookie);
        if (req.method() === 'POST') headers.set('Origin', origin);
        const opts = { method: req.method(), headers, body: req.postDataBuffer() ?? undefined };
        const response =
          (await request(url.pathname + url.search, opts)) ??
          (await worker.fetch(new Request(url, opts), env));
        if (url.pathname === '/mis-tiendas/nueva/importar/modo')
          return route.fulfill({
            status: response.status,
            json: { ...(await response.json()), web: false, browserOCR: true },
          });
        assert.notEqual(url.pathname, '/mis-tiendas/nueva/importar/web');
        return route.fulfill({
          status: response.status,
          headers: Object.fromEntries(response.headers),
          body: Buffer.from(await response.arrayBuffer()),
        });
      });
      await page.goto(origin + '/mis-tiendas');
      await page.getByRole('link', { name: /Crear tienda/ }).click();
      const first = page.locator('#asistente-progresivo[data-state=web]');
      await first.getByRole('heading', { name: '¿Tienes página web?' }).waitFor();
      await first.locator('[data-choice=no]').click();
      await page.locator('#asistente-progresivo[data-state=source] [data-choice=files]').click();
      const upload = page.locator('#asistente-progresivo[data-state=files]');
      await upload.waitFor();
      const select = page.getByRole('combobox', { name: 'Idioma / Language' });
      const info = upload.locator('.asistente-files-info');
      const tooltip = upload.getByRole('tooltip', { includeHidden: true });
      // A pointer from the previous screen can land over the tooltip after navigation.
      await upload.locator('.asistente-web-alternativa').hover();
      assert.equal(await tooltip.isVisible(), false);
      assert.equal(await upload.locator('.asistente-entrada-ayuda').count(), 0);
      await info.hover();
      assert.equal(await tooltip.isVisible(), true);
      assert.match(await tooltip.innerText(), /Puedes añadir varios a la vez/);
      assert.match(await tooltip.innerText(), /hasta 5 páginas por PDF y 12 por lote/);
      await upload.locator('.asistente-upload-select').hover();
      assert.equal(await tooltip.isVisible(), true);
      await upload.locator('.asistente-web-alternativa').hover();
      assert.equal(await tooltip.isVisible(), false);
      await upload.getByRole('heading').focus();
      await page.keyboard.press('Tab');
      assert.equal(await info.evaluate((e) => e === document.activeElement), true);
      assert.equal(await tooltip.isVisible(), true);
      await page.keyboard.press('Escape');
      assert.equal(await tooltip.isVisible(), false);
      for (const language of ['es', 'ca', 'en', 'fr', 'de', 'nl']) {
        await select.selectOption(language);
        for (const [width, height] of [
          [1440, 900],
          [1280, 605],
          [1024, 540],
          [360, 640],
        ]) {
          await page.setViewportSize({ width, height });
          for (const mode of ['night', 'day']) {
            const night = await page
              .locator('body')
              .evaluate((el) => el.classList.contains('asistente-noche'));
            if (night !== (mode === 'night')) await page.locator('#theme').click();
            const layout = await upload.evaluate((el) => ({
              scrollW: document.documentElement.scrollWidth,
              scrollH: document.documentElement.scrollHeight,
              panelBottom: el.getBoundingClientRect().bottom,
              controls: [...el.querySelectorAll('button')].map((e) => ({
                height: e.getBoundingClientRect().height,
                bottom: e.getBoundingClientRect().bottom,
                scrollWidth: e.scrollWidth,
                clientWidth: e.clientWidth,
              })),
            }));
            assert.ok(await upload.locator('.asistente-web-continuar').isDisabled());
            assert.ok(await upload.locator('.asistente-file-limits').isVisible());
            assert.ok(layout.scrollW <= width, JSON.stringify({ language, width, mode, layout }));
            assert.ok(
              layout.controls.every((c) => c.height >= 44 && c.scrollWidth <= c.clientWidth + 1),
              JSON.stringify({ language, width, mode, layout }),
            );
            if (width >= 700) {
              assert.ok(
                layout.scrollH <= height + 1 &&
                  layout.panelBottom <= height &&
                  layout.controls.every((c) => c.bottom <= height),
                JSON.stringify({ language, width, height, mode, layout }),
              );
            }
          }
        }
      }
      await select.selectOption('es');
      await page.setViewportSize({ width: 1280, height: 605 });
      const analyze = upload.locator('.asistente-web-continuar');
      await upload.locator('input[type=file]').setInputFiles({
        name: 'menu-prueba.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Agua - 2,50 €'),
      });
      await upload.getByText('menu-prueba.txt', { exact: true }).waitFor();
      assert.ok(await analyze.isEnabled());
      await upload.getByRole('button', { name: '× menu-prueba.txt' }).click();
      assert.ok(await analyze.isDisabled());
      assert.equal(raw.prepare('SELECT count(*) n FROM stores').get().n, storesBefore);
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
