import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'Alta inicial: escritorio espaciado sin scroll, tooltips, retorno y móvil accesible en seis idiomas',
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
        async () => ({ subject: 'compact-fixture', email: owner }),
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
            json: { ...(await response.json()), web: false },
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
      const select = page.getByRole('combobox', { name: 'Idioma / Language' });
      for (const language of ['es', 'ca', 'en', 'fr', 'de', 'nl']) {
        await select.selectOption(language);
        assert.equal(await first.locator('.asistente-entrada-ayuda').count(), 0);
        for (const [width, height] of [
          [1280, 605],
          [1024, 540],
          [768, 500],
          [360, 640],
        ]) {
          await page.setViewportSize({ width, height });
          for (const mode of ['night', 'day']) {
            const night = await page
              .locator('body')
              .evaluate((el) => el.classList.contains('asistente-noche'));
            if (night !== (mode === 'night')) await page.locator('#theme').click();
            const layout = await first.evaluate((el) => {
              const r = (x) => x.getBoundingClientRect();
              const [a, b] = Array.from(el.querySelectorAll('.asistente-choice')).map(r),
                save = r(el.querySelector('.asistente-entrada-guardar')),
                panel = r(el),
                header = r(document.querySelector('.barra'));
              return {
                scrollW: document.documentElement.scrollWidth,
                scrollH: document.documentElement.scrollHeight,
                viewportW: innerWidth,
                viewportH: innerHeight,
                topGap: panel.top - header.bottom,
                cardBottom: panel.bottom,
                saveBottom: save.bottom,
                sizes: [a.height, b.height, save.height],
                sameRow: Math.abs(a.top - b.top) < 1,
                nonoverlap: a.right <= b.left,
                stacked: a.bottom <= b.top,
              };
            });
            assert.ok(layout.scrollW <= width, JSON.stringify({ language, width, mode, layout }));
            assert.ok(
              layout.sizes.every((h) => h >= 44),
              JSON.stringify(layout),
            );
            if (width >= 700) {
              assert.ok(
                layout.scrollH <= height + 1 &&
                  layout.saveBottom <= height &&
                  layout.cardBottom <= height,
                JSON.stringify({ language, width, height, mode, layout }),
              );
              assert.ok(layout.topGap <= 36, JSON.stringify(layout));
              assert.ok(
                layout.stacked && layout.sizes[0] >= 72 && layout.sizes[1] >= 72,
                JSON.stringify(layout),
              );
            } else assert.ok(layout.stacked);
            if (
              process.env.HEADER_CAPTURE_DIR &&
              language === 'es' &&
              (width === 1280 || width === 360)
            )
              await page.screenshot({
                path: process.env.HEADER_CAPTURE_DIR + '/compact-' + width + '-' + mode + '.png',
              });
          }
        }
      }
      await select.selectOption('es');
      await page.setViewportSize({ width: 1280, height: 605 });
      const yes = first.locator('[data-choice=yes]');
      const no = first.locator('[data-choice=no]');
      await page.mouse.move(0, 0);
      assert.equal(await yes.locator('[role=tooltip]').isVisible(), false);
      await yes.hover();
      assert.equal(await yes.locator('[role=tooltip]').isVisible(), true);
      assert.match(await yes.locator('[role=tooltip]').textContent(), /web o carta online/);
      await no.hover();
      assert.equal(await no.locator('[role=tooltip]').isVisible(), true);
      assert.match(await no.locator('[role=tooltip]').textContent(), /imagen, una foto o un PDF/);
      if (process.env.HEADER_CAPTURE_DIR)
        await page.screenshot({ path: process.env.HEADER_CAPTURE_DIR + '/tooltip-desktop.png' });
      await page.setViewportSize({ width: 360, height: 640 });
      assert.equal(await no.locator('[role=tooltip]').isVisible(), false);
      await page.setViewportSize({ width: 1280, height: 605 });
      await yes.click();
      const urlStep = page.locator('#asistente-progresivo[data-state=url]');
      await urlStep.waitFor();
      for (const language of ['es', 'ca', 'en', 'fr', 'de', 'nl']) {
        await select.selectOption(language);
        assert.equal(await urlStep.locator('.asistente-web-aviso').count(), 0);
        assert.equal(await urlStep.locator('.asistente-entrada-ayuda').count(), 0);
        assert.equal(
          await urlStep.locator('#asistente-web-url').getAttribute('aria-describedby'),
          'asistente-url-help',
        );
        await page.setViewportSize({ width: 1280, height: 605 });
        await page.mouse.move(0, 0);
        const tip = urlStep.locator('#asistente-url-help');
        assert.equal(await tip.isVisible(), false);
        await urlStep.locator('#asistente-web-url').hover();
        assert.equal(await tip.isVisible(), true);
        assert.ok((await tip.textContent()).length > 20);
        await page.mouse.move(0, 0);
        assert.equal(await tip.isVisible(), false);
        for (const [width, height] of [
          [1280, 605],
          [1024, 540],
          [768, 500],
          [360, 640],
        ]) {
          await page.setViewportSize({ width, height });
          for (const mode of ['night', 'day']) {
            const night = await page
              .locator('body')
              .evaluate((el) => el.classList.contains('asistente-noche'));
            if (night !== (mode === 'night')) await page.locator('#theme').click();
            const layout = await urlStep.evaluate((el) => ({
              scrollW: document.documentElement.scrollWidth,
              scrollH: document.documentElement.scrollHeight,
              panelBottom: el.getBoundingClientRect().bottom,
              controls: Array.from(el.querySelectorAll('input[type=url], .acciones button')).map(
                (control) => control.getBoundingClientRect().height,
              ),
            }));
            assert.ok(layout.scrollW <= width, JSON.stringify({ language, width, mode, layout }));
            assert.ok(
              layout.controls.every((h) => h >= 44),
              JSON.stringify(layout),
            );
            if (width >= 700) {
              assert.ok(
                layout.scrollH <= height + 1 && layout.panelBottom <= height,
                JSON.stringify({ language, width, height, mode, layout }),
              );
            }
          }
        }
      }
      await select.selectOption('es');
      await page.setViewportSize({ width: 1280, height: 605 });
      const address = urlStep.locator('#asistente-web-url');
      await address.fill('http://invalida');
      await urlStep.locator('.asistente-web-continuar').click();
      assert.equal(await address.getAttribute('aria-invalid'), 'true');
      await address.fill('https://fixture.example/menu');
      await urlStep.locator('.asistente-web-continuar').click();
      await page.locator('#asistente-progresivo[data-state=source]').waitFor();
      await page.locator('.asistente-entrada-atras').click();
      assert.equal(await address.inputValue(), 'https://fixture.example/menu');
      await address.fill('');
      await page.locator('.asistente-atras').click();
      await first.waitFor();
      await first.locator('[data-choice=no]').click();
      const source = page.locator('#asistente-progresivo[data-state=source]');
      await source.waitFor();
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
            const layout = await source.evaluate((el) => {
              const rects = [...el.querySelectorAll('.asistente-choice')].map((e) =>
                e.getBoundingClientRect(),
              );
              return {
                scrollW: document.documentElement.scrollWidth,
                scrollH: document.documentElement.scrollHeight,
                panelBottom: el.getBoundingClientRect().bottom,
                choices: rects.length,
                stacked: rects.every((r, i) => i === 0 || rects[i - 1].bottom <= r.top),
                sizes: [...el.querySelectorAll('.acciones button')].map(
                  (e) => e.getBoundingClientRect().height,
                ),
              };
            });
            assert.equal(layout.choices, 3);
            assert.ok(layout.stacked && layout.sizes.every((h) => h >= 44), JSON.stringify(layout));
            assert.ok(layout.scrollW <= width, JSON.stringify({ language, width, mode, layout }));
            if (width >= 700) {
              assert.ok(
                layout.scrollH <= height + 1 && layout.panelBottom <= height,
                JSON.stringify({ language, width, height, mode, layout }),
              );
            }
          }
        }
      }
      await select.selectOption('es');
      await page.setViewportSize({ width: 1280, height: 605 });
      await page.locator('.asistente-atras').click();
      await first.waitFor();
      assert.equal(raw.prepare('SELECT count(*) n FROM stores').get().n, storesBefore);
      await page.locator('.asistente-atras').click();
      await page.waitForURL(origin + '/mis-tiendas');
      await page.getByRole('link', { name: /Crear tienda/ }).click();
      await first.waitFor();
      await page.goBack();
      await page.waitForURL(origin + '/mis-tiendas');
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
