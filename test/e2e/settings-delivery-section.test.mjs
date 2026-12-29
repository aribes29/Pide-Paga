import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';
import { assertMethodSwitch } from './settings-switch-assertions.mjs';

test(
  'Ajustes NOCTIVA muestra el estado real de entrega, campos condicionales y ficha pública',
  { timeout: 35000 },
  async () => {
    const { request, raw, env } = setup();
    let browser;
    try {
      const start = await request('/auth/google');
      const login = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(start.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
        1000000,
        async () => ({ subject: 'catalog-settings-owner', email: owner }),
      );
      const cookie = login.headers.getSetCookie().at(-1).split(';')[0];
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 360, height: 840 },
        reducedMotion: 'reduce',
      });
      await page.route('**/*', async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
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
      const base = origin + '/tiendas/noctiva?vista=ajustes';
      await page.goto(base);
      const form = page.locator('[data-store-settings]');
      const fold = form.locator('[data-settings-fold="1"]');
      const configuration = fold.locator('[data-delivery-config]');
      const pickup = fold.locator('[data-method-pickup]');
      await pickup.getByText('Falta configurar', { exact: true }).waitFor();
      assert.equal(await pickup.locator('[data-pickup-config] strong').innerText(), '0');
      assert.equal(
        await pickup.getByRole('link', { name: 'Crear punto' }).getAttribute('href'),
        '/tiendas/noctiva/puntos?vista=nuevo',
      );
      assert.equal(
        await pickup.getByRole('link', { name: 'Ver puntos' }).getAttribute('href'),
        '/tiendas/noctiva/puntos',
      );
      assert.equal(await configuration.evaluate((el) => el.open), false);
      assert.equal(await form.locator('[name=address]').isVisible(), false);
      const home = form.locator('[name=home_delivery]');
      const physical = fold.locator('[data-method-disabled] input[type=checkbox]');
      const pointToggle = form.locator('[data-pickup-toggle]');
      await assertMethodSwitch(home, 'off');
      await assertMethodSwitch(physical, 'disabled');
      await assertMethodSwitch(pointToggle, 'on');
      await home.focus();
      await home.press('Space');
      await assertMethodSwitch(home, 'on');
      assert.equal(await home.evaluate((input) => document.activeElement === input), true);
      await form.locator('[name=address]').fill('Dirección ficticia');
      await form.locator('[name=latitude]').fill('41.15');
      await form.locator('[name=longitude]').fill('1.10');
      await form.locator('[name=shipping_cents]').fill('-1');
      await form.locator('[name=home_delivery]').uncheck();
      await assertMethodSwitch(home, 'off');
      assert.equal(await configuration.evaluate((el) => el.open), false);
      await form.locator('.store-settings-save').click();
      await page.waitForFunction(() => document.activeElement?.matches('[name=shipping_cents]'));
      assert.equal(await configuration.evaluate((el) => el.open), true);
      assert.equal(await form.locator('[name=address]').inputValue(), 'Dirección ficticia');
      await form.locator('[name=shipping_cents]').fill('0');
      await form.locator('[data-pickup-toggle]').uncheck();
      await assertMethodSwitch(pointToggle, 'off');
      assert.equal(await pickup.locator('[data-pickup-config]').isVisible(), false);
      await form.locator('[data-pickup-toggle]').check();
      await assertMethodSwitch(pointToggle, 'on');
      assert.equal(await pickup.locator('[data-pickup-config]').isVisible(), true);
      await page.locator('[data-language-picker]').selectOption('en');
      await pickup.getByText('Setup needed', { exact: true }).waitFor();
      await fold.getByText('Orders and delivery', { exact: true }).waitFor();
      await page.locator('[data-language-picker]').selectOption('es');
      for (const width of [320, 360, 1280]) {
        await page.setViewportSize({ width, height: 840 });
        for (const light of [true, false]) {
          if (
            (await page.locator('body').evaluate((el) => el.classList.contains('light'))) !== light
          )
            await page.locator('#theme').click();
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
            false,
          );
          await assertMethodSwitch(home, 'off');
          await assertMethodSwitch(pointToggle, 'on');
          await assertMethodSwitch(physical, 'disabled');
          if (process.env.SETTINGS_CAPTURE_DIR)
            await fold.screenshot({
              path:
                process.env.SETTINGS_CAPTURE_DIR +
                '/delivery-' +
                width +
                '-' +
                (light ? 'light' : 'dark') +
                '.png',
            });
        }
      }
      const appearance = form.locator('[data-settings-fold="5"]');
      await appearance.locator('summary').first().click();
      await appearance.getByText('Ficha pública', { exact: true }).waitFor();
      assert.equal(await appearance.locator('[name=directory_category]').count(), 1);
      assert.equal(await fold.locator('[name=directory_category]').count(), 0);
      assert.equal(
        await appearance.getByRole('link', { name: 'Abrir editor de diseño' }).getAttribute('href'),
        '/tiendas/noctiva/diseno',
      );
      assert.equal(
        raw
          .prepare(
            "SELECT count(*) n FROM delivery_points WHERE store_slug='noctiva' AND kind='pickup' AND active=1",
          )
          .get().n,
        0,
      );
      raw
        .prepare(
          "INSERT INTO delivery_points(id,store_slug,kind,code,name) VALUES (?,'noctiva','pickup','FICTICIO','Punto de prueba')",
        )
        .run(crypto.randomUUID());
      await page.goto(base);
      await pickup.locator('.settings-state').getByText('Activo', { exact: true }).waitFor();
      assert.equal(await pickup.locator('[data-pickup-config] strong').innerText(), '1');
      assert.equal(await pickup.getByText('punto activo', { exact: true }).count(), 1);
      assert.equal(
        raw
          .prepare("SELECT count(*) n FROM store_operating_settings WHERE store_slug='noctiva'")
          .get().n,
        0,
      );
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
