import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'Category step uses shared appearance, compact layout, accessible back and unchanged selection',
  { timeout: 60000 },
  async () => {
    const { request, raw, env } = setup();
    env.STORE_CREATOR_EMAIL = owner;
    let browser;
    try {
      const first = await request('/auth/google'),
        flow = first.headers.getSetCookie()[0].split(';')[0];
      const state = new URL(first.headers.get('Location')).searchParams.get('state');
      const login = await request(
        '/auth/google/callback?code=fixture&state=' + state,
        { headers: { Cookie: flow } },
        1_000_000,
        async () => ({ subject: 'category-look-fixture', email: owner }),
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
          method = req.method();
        const headers = new Headers(await req.allHeaders());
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
      await page.goto(origin + '/mis-tiendas/nueva/importar');
      await page.getByRole('button', { name: 'No tengo página web', exact: true }).click();
      await page.getByRole('button', { name: 'Pegar texto' }).click();
      await page
        .getByRole('textbox', { name: 'Texto de tu carta' })
        .fill('Nombre: Restaurante de prueba\nTipo: Restaurante\n# Entrantes\nEnsalada - 5,00 €');
      await page.getByRole('button', { name: 'Analizar mi carta' }).click();
      await page.getByRole('heading', { name: 'Esto es lo que tenemos' }).waitFor();
      await page.getByRole('button', { name: 'Revisar datos' }).click();
      const panel = page.locator('#asistente-progresivo[data-state=category]');
      await panel.waitFor();
      const category = panel.locator('select').first(),
        visual = panel.locator('.template-choice-select');
      await category.selectOption('restaurante');
      const originalCategory = await category.inputValue(),
        originalTemplate = await visual.inputValue();
      const language = page.getByRole('combobox', { name: 'Idioma / Language' }),
        theme = page.locator('#theme');
      for (const lang of ['es', 'ca', 'en', 'fr', 'de', 'nl']) {
        await language.selectOption(lang);
        for (const [width, height] of [
          [1280, 720],
          [1024, 540],
          [360, 640],
          [320, 640],
        ]) {
          await page.setViewportSize({ width, height });
          for (const mode of ['day', 'night']) {
            if (
              (await page
                .locator('body')
                .evaluate((el) => el.classList.contains('asistente-noche'))) !==
              (mode === 'night')
            )
              await theme.click();
            const layout = await panel.evaluate((el) => ({
              scrollW: document.documentElement.scrollWidth,
              scrollH: document.documentElement.scrollHeight,
              panelBottom: el.getBoundingClientRect().bottom,
              headerTop: document.querySelector('.barra').getBoundingClientRect().top,
              background: getComputedStyle(el).backgroundColor,
              bodyBackground: getComputedStyle(document.body).backgroundColor,
              controls: [...el.querySelectorAll('select,.acciones button')].map((control) => ({
                height: control.getBoundingClientRect().height,
                decoration: getComputedStyle(control).textDecorationLine,
                overflow: control.scrollWidth - control.clientWidth,
              })),
            }));
            assert.ok(
              layout.scrollW <= width,
              JSON.stringify({ lang, width, height, mode, layout }),
            );
            assert.ok(
              layout.controls.every(
                (c) => c.height >= 44 && c.decoration === 'none' && c.overflow <= 1,
              ),
              JSON.stringify({ lang, width, height, mode, layout }),
            );
            if (width >= 700)
              assert.ok(
                layout.scrollH <= height + 1 &&
                  layout.panelBottom <= height &&
                  layout.headerTop >= -1,
                JSON.stringify({ lang, width, height, mode, layout }),
              );
            if (mode === 'night') {
              assert.equal(layout.background, 'rgb(246, 234, 213)');
              assert.equal(layout.bodyBackground, 'rgb(33, 20, 38)');
            }
            assert.equal(await category.inputValue(), originalCategory);
            assert.equal(await visual.inputValue(), originalTemplate);
            if (
              process.env.CATEGORY_CAPTURE_DIR &&
              lang === 'es' &&
              mode === 'night' &&
              (width === 1280 || width === 360)
            )
              await page.screenshot({
                path: process.env.CATEGORY_CAPTURE_DIR + '/category-' + width + '.png',
              });
          }
        }
      }
      await language.selectOption('es');
      await page.setViewportSize({ width: 1280, height: 720 });
      await panel.locator('.asistente-category-back').click();
      await page.getByRole('heading', { name: 'Esto es lo que tenemos' }).waitFor();
      await page.getByRole('button', { name: 'Revisar datos' }).click();
      await panel.waitFor();
      assert.equal(await category.inputValue(), originalCategory);
      await page.getByRole('button', { name: 'Confirmar categoría' }).click();
      const modePanel = page.locator('#asistente-progresivo[data-state=orderMode]');
      await modePanel.waitFor();
      assert.equal(await page.locator('link[rel=icon]').getAttribute('href'), '/favicon.svg');
      assert.equal(await modePanel.locator('.asistente-template-choice').count(), 0);
      const cards = modePanel.locator('.asistente-mode-choice');
      const texts = new Set();
      for (const lang of ['es', 'ca', 'en', 'fr', 'de', 'nl']) {
        await language.selectOption(lang);
        assert.equal(await cards.count(), 3);
        await page.setViewportSize({ width: 1280, height: 720 });
        for (const mode of ['catalog', 'full', 'partial']) {
          const btn = modePanel.locator('[data-mode=' + mode + ']');
          const tip = modePanel.locator('#asistente-mode-help-' + mode);
          assert.equal(await btn.getAttribute('aria-describedby'), 'asistente-mode-help-' + mode);
          await page.mouse.move(5, 5);
          assert.equal(await tip.isVisible(), false);
          const metrics = await btn.boundingBox();
          await btn.hover();
          assert.equal(await tip.isVisible(), true);
          assert.deepEqual(await btn.boundingBox(), metrics);
          texts.add(await tip.textContent());
          await page.mouse.move(5, 5);
          assert.equal(await tip.isVisible(), false);
        }
        await modePanel.getByRole('heading').focus();
        await page.keyboard.press('Tab');
        assert.equal(await modePanel.locator('#asistente-mode-help-catalog').isVisible(), true);
        await modePanel.getByRole('heading').focus();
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
            const layout = await modePanel.evaluate((el) => ({
              scrollW: document.documentElement.scrollWidth,
              scrollH: document.documentElement.scrollHeight,
              bottom: el.getBoundingClientRect().bottom,
              bg: getComputedStyle(el).backgroundColor,
              cards: [...el.querySelectorAll('.asistente-mode-choice')].map((e) => ({
                h: e.getBoundingClientRect().height,
                top: e.getBoundingClientRect().top,
                bottom: e.getBoundingClientRect().bottom,
              })),
              back: el.querySelector('.asistente-mode-back').getBoundingClientRect().x,
              left: el.querySelector('.asistente-mode-choice').getBoundingClientRect().x,
              decoration: getComputedStyle(el.querySelector('.asistente-mode-back'))
                .textDecorationLine,
            }));
            assert.ok(
              layout.scrollW <= width,
              JSON.stringify({ lang, width, height, mode, layout }),
            );
            if (width >= 700)
              assert.ok(
                layout.scrollH <= height + 1 && layout.bottom <= height,
                JSON.stringify({ lang, width, height, mode, layout }),
              );
            assert.ok(
              layout.cards.every(
                (c, i) => c.h >= 44 && (!i || c.top >= layout.cards[i - 1].bottom),
              ),
            );
            assert.equal(layout.back, layout.left);
            assert.equal(layout.decoration, 'none');
            assert.ok(
              layout.bg === 'rgb(246, 234, 213)' || layout.bg === 'rgb(255, 253, 248)',
              JSON.stringify(layout),
            );
          }
        }
      }
      assert.equal(texts.size, 18);
      await page.setViewportSize({ width: 1280, height: 720 });
      await language.selectOption('es');
      if (process.env.ORDER_MODE_CAPTURE)
        await page.screenshot({ path: process.env.ORDER_MODE_CAPTURE });
      for (const mode of ['catalog', 'partial', 'full']) {
        await modePanel.locator('[data-mode=' + mode + ']').click();
        await page.locator('#asistente-progresivo[data-state=nombre]').waitFor();
        await page.locator('.asistente-atras').click();
        await modePanel.waitFor();
        assert.equal(
          await modePanel.locator('[data-mode=' + mode + ']').getAttribute('aria-current'),
          'true',
        );
      }
      await modePanel.locator('.asistente-mode-back').click();
      await panel.waitFor();
      assert.equal(await category.inputValue(), originalCategory);
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
