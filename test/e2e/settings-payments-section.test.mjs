import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';
import { assertMethodSwitch } from './settings-switch-assertions.mjs';

test(
  'Ajustes NOCTIVA: grupos reales de pago, Bizum visible y vista previa sin cobro',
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
        async () => ({ subject: 'payments-settings-owner', email: owner }),
      );
      const cookie = login.headers.getSetCookie().at(-1).split(';')[0];
      const before = raw
        .prepare("SELECT payment_json FROM store_operating_settings WHERE store_slug='noctiva'")
        .get();
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 360, height: 840 },
        reducedMotion: 'reduce',
      });
      let posts = 0;
      await page.route('**/*', async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        if (req.method() === 'POST') posts++;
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
      await page.goto(origin + '/tiendas/noctiva?vista=ajustes');
      const pay = page.locator('[data-settings-fold="3"]');
      await pay.locator('summary').click();
      assert.equal(await pay.locator('.payment-method-group').count(), 3);
      const card = pay.locator('[name=payment_method][value=card]');
      await assertMethodSwitch(card, 'disabled');
      const bizum = pay.locator('[name=payment_method][value=bizum]');
      const phone = pay.locator('[name=payment_phone]');
      const preview = pay.locator('.payment-checkout-preview');
      await bizum.uncheck();
      await assertMethodSwitch(bizum, 'off');
      assert.equal(await phone.isVisible(), false);
      await bizum.focus();
      await bizum.press('Space');
      await assertMethodSwitch(bizum, 'on');
      assert.equal(await bizum.evaluate((input) => document.activeElement === input), true);
      // Reproduce the accessible association added when a server-side validation error
      // restores focus: the field has two independent descriptive IDs, not a CSS selector.
      const errors = [];
      page.on('pageerror', (error) => errors.push(String(error)));
      await page.evaluate(() => {
        const message = document.createElement('p');
        message.id = 'settings-server-error';
        message.textContent = 'Comprueba los datos del método de pago.';
        document.querySelector('[data-store-settings]').prepend(message);
        for (const field of document.querySelectorAll('[name=payment_phone],[name=payment_iban]'))
          field.setAttribute(
            'aria-describedby',
            field.getAttribute('aria-describedby') + ' settings-server-error',
          );
      });
      await phone.fill('123');
      assert.equal(await phone.isVisible(), true);
      assert.equal(await phone.getAttribute('aria-invalid'), 'true');
      assert.equal(await preview.locator('[data-payment-preview-method=bizum]').isVisible(), false);
      await phone.fill('+34 612 345 678');
      assert.equal(await phone.getAttribute('aria-invalid'), null);
      assert.equal(await preview.locator('[data-payment-preview-method=bizum]').isVisible(), true);
      assert.equal(await pay.locator('#payment-phone-error').isVisible(), false);
      assert.match(
        await phone.getAttribute('aria-describedby'),
        /payment-phone-error settings-server-error/,
      );
      const transfer = pay.locator('[name=payment_method][value=transfer]');
      const iban = pay.locator('[name=payment_iban]');
      await transfer.check();
      await iban.fill('INVALID');
      assert.equal(await pay.locator('#payment-iban-error').isVisible(), true);
      await iban.fill('ES7620770024003102575766');
      assert.equal(await pay.locator('#payment-iban-error').isVisible(), false);
      assert.equal(
        await preview.locator('[data-payment-preview-method=transfer]').isVisible(),
        true,
      );
      await transfer.uncheck();
      assert.deepEqual(errors, []);
      await page.locator('#settings-server-error').evaluate((node) => node.remove());
      assert.match(
        await pay.locator('[data-payment-group-count="bizum transfer"]').innerText(),
        /1 activo/,
      );
      const cash = pay.locator('[name=payment_method][value=cash]');
      await cash.check();
      await pay.locator('[name=payment_cash]').uncheck();
      assert.equal(await preview.locator('[data-payment-preview-method=cash]').isVisible(), false);
      await pay.locator('[name=payment_cash]').check();
      assert.equal(await preview.locator('[data-payment-preview-method=cash]').isVisible(), true);
      assert.match(await page.locator('[data-payment-heading]').innerText(), /Bizum.*Efectivo/);
      assert.doesNotMatch(await preview.innerText(), /612 345 678/);
      for (const [language, heading, cashName] of [
        ['ca', 'Vista prèvia del pagament', 'Efectiu en lliurar'],
        ['en', 'Checkout payment preview', 'Cash on delivery'],
        ['fr', 'Aperçu du paiement', 'Espèces à la livraison'],
        ['de', 'Vorschau der Zahlung', 'Barzahlung bei Lieferung'],
        ['nl', 'Betaalvoorbeeld', 'Contant bij levering'],
        ['es', 'Vista previa del pago', 'Efectivo al entregar'],
      ]) {
        await page.locator('[data-language-picker]').selectOption(language);
        await preview.getByText(heading, { exact: true }).waitFor();
        assert.match(
          await page.locator('[data-payment-heading]').innerText(),
          new RegExp(cashName),
        );
        assert.equal(await phone.inputValue(), '+34 612 345 678');
      }
      for (const width of [320, 360, 1280]) {
        await page.setViewportSize({ width, height: 840 });
        for (const light of [false, true]) {
          if (
            (await page.locator('body').evaluate((el) => el.classList.contains('light'))) !== light
          )
            await page.locator('#theme').click();
          await page.waitForFunction(
            (value) => document.body.classList.contains('light') === value,
            light,
          );
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
            false,
          );
          await assertMethodSwitch(bizum, 'on');
          await assertMethodSwitch(cash, 'on');
          await assertMethodSwitch(pay.locator('[name=payment_method][value=transfer]'), 'off');
          await assertMethodSwitch(card, 'disabled');
          if (process.env.SETTINGS_CAPTURE_DIR)
            await pay.screenshot({
              path: `${process.env.SETTINGS_CAPTURE_DIR}/payments-${width}-${light ? 'light' : 'dark'}.png`,
            });
        }
      }
      assert.equal(posts, 0);
      assert.deepEqual(
        raw
          .prepare("SELECT payment_json FROM store_operating_settings WHERE store_slug='noctiva'")
          .get(),
        before,
      );
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
