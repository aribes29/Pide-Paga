import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'Ajustes: enfoca cada campo al guardar, abre acordeones y no pierde el borrador',
  { timeout: 120000 },
  async () => {
    const { raw, request, env } = setup();
    let browser;
    try {
      const start = await request('/auth/google');
      const login = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(start.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
        1_000_000,
        async () => ({ subject: 'settings-focus-owner', email: owner }),
      );
      const cookie = login.headers.getSetCookie().at(-1).split(';')[0];
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 1280, height: 840 },
        reducedMotion: 'reduce',
      });
      let posts = 0;
      await page.route('**/*', async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        if (req.method() === 'POST' && url.pathname === '/tiendas/noctiva/ajustes') posts++;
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
      const form = page.locator('[data-store-settings]');
      const open = async (n) => {
        await form.locator('[data-settings-fold="' + n + '"]').evaluate((el) => {
          el.open = true;
        });
      };
      const field = (name) => form.locator('[name="' + name + '"]');
      const save = form.locator('.store-settings-save');
      const focus = async (target) => {
        await save.click();
        await target.waitFor({ state: 'visible' });
        await page.waitForFunction(
          (selector) => document.activeElement?.matches(selector),
          await target.evaluate((el) =>
            el.hasAttribute('name')
              ? '[name="' + el.getAttribute('name') + '"]'
              : '[data-radius-number]',
          ),
        );
        assert.equal(await target.evaluate((el) => document.activeElement === el), true);
      };
      await field('home_delivery').check();
      await field('address').fill('Reus');
      await field('latitude').fill('41.15');
      await field('longitude').fill('1.10');
      for (const name of ['shipping_cents', 'free_shipping_cents', 'minimum_order_cents']) {
        await field(name).fill('-1');
        await open(4);
        await focus(field(name));
        await field(name).fill('0');
      }
      await form.locator('[data-radius-number]').fill('501');
      await open(2);
      await focus(form.locator('[data-radius-number]'));
      await form.locator('[data-radius-number]').fill('3');
      await open(2);
      for (const [name, value] of [
        ['contact_phone', 'abc'],
        ['contact_email', 'abc'],
        ['contact_whatsapp', '123'],
      ]) {
        await field(name).fill(value);
        await open(1);
        await focus(field(name));
        await field(name).fill('');
      }
      await open(3);
      await form.locator('[name=payment_method][value=bizum]').check();
      await open(1);
      await focus(field('payment_phone'));
      await field('payment_phone').fill('612345678');
      await form.locator('[name=payment_method][value=transfer]').check();
      await focus(field('payment_iban'));
      await field('payment_iban').fill('ES7620770024003102575766');
      await form.locator('[name=payment_method][value=cash]').check();
      await focus(field('payment_cash'));
      await field('payment_cash').check();
      await open(4);
      const monday = form.locator('[data-hour-day=mon]');
      await monday.locator('[data-hour-switch]').check();
      await open(1);
      await focus(field('hours_mon_first_start'));
      await field('hours_mon_first_start').fill('09:00');
      await focus(field('hours_mon_first_end'));
      await field('hours_mon_first_end').fill('13:00');
      await monday.locator('[data-hour-second]').click();
      await field('hours_mon_second_start').fill('12:00');
      await field('hours_mon_second_end').fill('16:00');
      await focus(field('hours_mon_second_start'));
      await field('hours_mon_second_start').fill('14:00');
      await form.locator('[data-add-exception]').click();
      await focus(field('exception_from'));
      await field('exception_from').fill('2027-01-01');
      await field('exception_to').fill('2026-12-31');
      await focus(field('exception_to'));
      await field('exception_to').fill('2027-01-02');
      await field('exception_mode').selectOption('open');
      await focus(field('exception_start'));
      await field('exception_start').fill('10:00');
      await focus(field('exception_end'));
      await field('exception_end').fill('12:00');
      assert.equal(posts, 0);
      // An invalid field in another appearance mode is revealed at the failed save.
      await open(5);
      const appearance = form.locator('[data-appearance-editor]');
      const color = appearance.locator('[data-palette-text=bg]');
      await appearance.locator('[data-appearance-mode=day]').click();
      await color.fill('bad');
      await appearance.locator('[data-appearance-mode=night]').click();
      await open(1);
      await save.click();
      await page.waitForFunction(() => document.activeElement?.matches('[data-palette-text=bg]'));
      assert.equal(
        await appearance.locator('[data-appearance-mode=day]').getAttribute('aria-pressed'),
        'true',
      );
      await appearance.locator('[data-appearance-discard]').click();
      const name = appearance.locator('[data-appearance-identity=name]');
      await name.fill(' ');
      await save.click();
      await page.waitForFunction(() =>
        document.activeElement?.matches('[data-appearance-identity=name]'),
      );
      await appearance.locator('[data-appearance-discard]').click();
      // Validation while typing into an unrelated control must not change its focus.
      await open(1);
      await field('shipping_cents').fill('-1');
      await open(2);
      await field('contact_phone').fill('abc');
      assert.equal(
        await field('contact_phone').evaluate((el) => document.activeElement === el),
        true,
      );
      await focus(field('shipping_cents'));
      await field('shipping_cents').fill('0');
      await focus(field('contact_phone'));
      await field('contact_phone').fill('');
      // Server-only address rule returns 422 and restores field focus in the replacement workspace.
      await open(1);
      await field('address').fill('');
      await open(4);
      await focus(field('address'));
      assert.equal(posts, 1);
      assert.equal(await field('latitude').inputValue(), '41.15');
      assert.equal(await field('hours_mon_second_start').inputValue(), '14:00');
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
