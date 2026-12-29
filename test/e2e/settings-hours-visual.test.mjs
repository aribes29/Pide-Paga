import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'NOCTIVA renders and edits a real 24-hour overview, safely copies schedules and localizes the exception cards',
  { timeout: 60000 },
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
        async () => ({ subject: 'settings-hours-visual-owner', email: owner }),
      );
      const cookie = login.headers.getSetCookie().at(-1).split(';')[0];
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 360, height: 860 },
        reducedMotion: 'reduce',
      });
      let saves = 0;
      await page.route('**/*', async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        if (req.method() === 'POST' && url.pathname === '/tiendas/noctiva/ajustes') saves++;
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
      // The product view must keep the original unified header. Settings
      // adds the translated picker without replacing the document or theme.
      await page.goto(origin + '/tiendas/noctiva');
      assert.equal(await page.locator('[data-language-picker]').count(), 0);
      await page.evaluate(() => {
        window.__settingsNavigationFixture = true;
      });
      await page.locator('.merchant-nav-settings').click();
      await page.locator('[data-store-settings]').waitFor();
      assert.equal(await page.locator('header [data-language-picker]').count(), 1);
      assert.equal(await page.evaluate(() => window.__settingsNavigationFixture), true);
      await page.locator('[data-language-picker]').selectOption('en');
      await page.waitForFunction(() => document.documentElement.lang === 'en');
      await page.locator('[data-language-picker]').selectOption('es');
      await page.locator('.merchant-nav-link[href="/tiendas/noctiva"]').first().click();
      await page.waitForFunction(() => !document.querySelector('[data-store-settings]'));
      assert.equal(await page.locator('[data-language-picker]').count(), 0);
      assert.equal(await page.evaluate(() => window.__settingsNavigationFixture), true);
      await page.locator('.merchant-nav-settings').click();
      await page.locator('[data-store-settings]').waitFor();
      assert.equal(await page.locator('[data-language-picker]').count(), 1);
      assert.equal(await page.evaluate(() => window.__settingsNavigationFixture), true);
      await page.goto(origin + '/tiendas/noctiva?vista=ajustes');
      assert.equal(await page.locator('[data-language-picker]').count(), 1);
      const form = page.locator('[data-store-settings]');
      const fold = form.locator('[data-settings-fold="4"]');
      await fold.locator('summary').click();
      const timeline = fold.locator('.settings-week-lines');
      const day = (name) => fold.locator('[data-hour-day="' + name + '"]');
      const monday = day('mon');
      assert.equal(await timeline.locator('[data-week-line]').count(), 7);
      assert.equal(await timeline.locator('.settings-week-track span').count(), 0);
      await monday.getByRole('switch').check();
      await monday.getByLabel('Apertura 1').fill('09:00');
      await monday.getByLabel('Cierre 1').fill('13:00');
      await monday.locator('[data-hour-second]').click();
      await monday.getByLabel('Apertura 2').fill('16:00');
      await monday.getByLabel('Cierre 2').fill('20:00');
      assert.equal(
        await timeline.locator('[data-week-line="0"] .settings-week-track span').count(),
        2,
      );

      page.once('dialog', (dialog) => dialog.dismiss());
      await fold.locator('[data-copy-all]').click();
      assert.equal(await day('sun').getByRole('switch').isChecked(), false);
      page.once('dialog', (dialog) => dialog.accept());
      await fold.locator('[data-copy-monday]').click();
      assert.equal(await day('fri').getByLabel('Cierre 2').inputValue(), '20:00');
      assert.equal(await day('sat').getByRole('switch').isChecked(), false);
      assert.match(
        await form.locator('[data-preview-hours]').innerText(),
        /Lun.–Vie.*fin de semana cerrado/,
      );
      page.once('dialog', (dialog) => dialog.accept());
      await fold.locator('[data-copy-all]').click();
      assert.equal(await day('sun').getByLabel('Apertura 1').inputValue(), '09:00');
      assert.equal(await day('sun').getByLabel('Cierre 2').inputValue(), '20:00');
      assert.equal(await timeline.locator('.settings-week-track span').count(), 14);

      assert.equal(await fold.locator('[data-exception-empty]').isVisible(), true);
      await fold.locator('[data-add-exception]').click();
      const exception = fold.locator('[data-exception-row]');
      await exception.getByLabel('Desde').fill('2027-01-03');
      await exception.getByLabel('Motivo visible (opcional)').fill('Vacaciones ficticias');
      assert.match(await exception.locator('[data-exception-date]').innerText(), /2027/);
      assert.match(
        await exception.locator('[data-exception-state]').innerText(),
        /Cerrado todo el día/,
      );

      for (const [language, heading, closed] of [
        ['en', 'Weekly overview', 'Closed all day'],
        ['ca', 'Vista setmanal', 'Tancat tot el dia'],
        ['fr', 'Vue hebdomadaire', 'Fermé toute la journée'],
        ['de', 'Wochenübersicht', 'Ganztägig geschlossen'],
        ['nl', 'Weekoverzicht', 'Hele dag gesloten'],
        ['es', 'Vista semanal', 'Cerrado todo el día'],
      ]) {
        await page.locator('[data-language-picker]').selectOption(language);
        await fold.getByRole('heading', { name: heading }).waitFor();
        assert.equal(await exception.locator('[data-exception-state]').innerText(), closed);
        assert.equal(
          await exception.locator('[name=exception_note]').inputValue(),
          'Vacaciones ficticias',
        );
        assert.equal(await day('sun').locator('[name=hours_sun_second_end]').inputValue(), '20:00');
      }
      for (const width of [360, 1280]) {
        await page.setViewportSize({ width, height: 860 });
        for (const mode of ['light', 'dark']) {
          const light = await page
            .locator('body')
            .evaluate((body) => body.classList.contains('light'));
          if (light !== (mode === 'light')) await page.locator('#theme').click();
          await page.waitForFunction(
            (wanted) => document.body.classList.contains('light') === (wanted === 'light'),
            mode,
          );
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
            false,
          );
          if (process.env.SETTINGS_CAPTURE_DIR)
            await fold.locator('.settings-week-visual').screenshot({
              path: process.env.SETTINGS_CAPTURE_DIR + '/hours-' + width + '-' + mode + '.png',
            });
        }
      }
      await exception.locator('[data-remove-exception]').click();
      assert.equal(await fold.locator('[data-exception-empty]').isVisible(), true);
      await monday.getByLabel('Cierre 2').fill('02:00');
      assert.match(
        await timeline.locator('[data-week-line="0"]').innerText(),
        /16:00–02:00 \(\+1\)/,
      );
      assert.match(
        await timeline.locator('[data-week-line="1"]').innerText(),
        /00:00–02:00.*Desde el día anterior/,
      );
      assert.equal(
        await timeline.locator('[data-week-line="1"] .settings-week-track span').count(),
        3,
      );
      await day('tue').getByLabel('Apertura 1').fill('01:00');
      assert.equal(await day('tue').getByLabel('Apertura 1').getAttribute('aria-invalid'), 'true');
      await day('tue').getByLabel('Apertura 1').fill('09:00');
      assert.equal(await day('tue').getByLabel('Apertura 1').getAttribute('aria-invalid'), null);
      await monday.getByLabel('Cierre 2').fill('20:00');
      await monday.getByLabel('Cierre 1').fill('02:00');
      assert.equal(
        await timeline.locator('[data-week-line="0"] .settings-week-track span').count(),
        0,
      );
      assert.match(await timeline.locator('[data-week-line="0"]').innerText(), /Por completar/);
      assert.equal(saves, 0);
      assert.equal(
        raw
          .prepare("SELECT hours_json FROM store_operating_settings WHERE store_slug='noctiva'")
          .get(),
        undefined,
      );
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
