import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'Contacto y equipo: resumen real, número compartido reversible y equipo inmediato en los seis idiomas',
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
        async () => ({ subject: 'contact-settings-owner', email: owner }),
      );
      assert.equal(login.status, 303);
      const cookie = login.headers.getSetCookie().at(-1).split(';')[0];
      const savedContact = () =>
        raw
          .prepare(
            "SELECT contact_phone,contact_email,contact_whatsapp FROM store_operating_settings WHERE store_slug='noctiva'",
          )
          .get();
      const before = savedContact();
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 360, height: 900 },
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
      await page.goto(origin + '/tiendas/noctiva?vista=ajustes');
      const fold = page.locator('[data-settings-fold="2"]');
      await fold.locator('summary').click();
      const phone = fold.locator('[name=contact_phone]');
      const email = fold.locator('[name=contact_email]');
      const whatsapp = fold.locator('[name=contact_whatsapp]');
      const same = fold.locator('[data-same-whatsapp]');
      await phone.fill('+44 7700 900123');
      await email.fill('shop@example.com');
      await whatsapp.fill('+33 612 345 678');
      assert.equal(await same.getAttribute('name'), null, 'the toggle is not a new server field');
      await same.check();
      assert.equal(await whatsapp.inputValue(), '+44 7700 900123');
      assert.equal(await whatsapp.isVisible(), false);
      await phone.fill('+44 7700 900124');
      assert.equal(await whatsapp.inputValue(), '+44 7700 900124');
      assert.equal(
        await whatsapp.isDisabled(),
        false,
        'hidden input retains the existing POST field',
      );
      assert.equal(
        await fold
          .locator('[data-team-contact-summary=contact_whatsapp] [data-team-summary-value]')
          .innerText(),
        '+44 7700 900124',
      );
      assert.equal(
        await fold
          .locator('[data-team-contact-summary=contact_email] [data-team-summary-value]')
          .innerText(),
        'shop@example.com',
      );
      await same.uncheck();
      assert.equal(
        await whatsapp.inputValue(),
        '+33 612 345 678',
        'undo restores the prior independent draft',
      );
      assert.equal(await whatsapp.isVisible(), true);
      await phone.fill('abc');
      assert.equal(await phone.getAttribute('aria-invalid'), 'true');
      assert.equal(
        await fold.locator('[data-team-contact-summary=contact_phone]').isVisible(),
        false,
      );
      await phone.fill('+44 7700 900125');

      // Team actions use the currently authorized endpoint and update immediately,
      // without silently saving the unsaved contact draft.
      const invite = fold.locator('[data-team-invite-email]');
      await invite.fill('worker-contact@example.com');
      await fold.locator('[data-team-action=invite]').click();
      const member = fold.locator('[data-team-email="worker-contact@example.com"]');
      await member.waitFor();
      assert.equal(await fold.locator('[data-team-invite-count]').innerText(), '1');
      assert.equal(await fold.locator('[data-team-active-count]').innerText(), '1');
      assert.equal(await member.locator('.team-status').innerText(), 'Invitación pendiente');
      assert.deepEqual(savedContact(), before);

      for (const [locale, title] of [
        ['ca', 'Contacte i equip'],
        ['en', 'Contact and team'],
        ['fr', 'Contact et équipe'],
        ['de', 'Kontakt und Team'],
        ['nl', 'Contact en team'],
        ['es', 'Contacto y equipo'],
      ]) {
        await page.locator('[data-language-picker]').selectOption(locale);
        await fold.locator('summary').getByText(title, { exact: true }).waitFor();
        if (locale === 'en') {
          await fold.getByText('Use the same number for WhatsApp', { exact: true }).waitFor();
          await member.getByText('Pending invitation', { exact: true }).waitFor();
          assert.equal(await fold.locator('[data-team-invite-label]').innerText(), 'invitation');
        }
        assert.equal(await phone.inputValue(), '+44 7700 900125');
      }
      for (const width of [360, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        for (const mode of ['light', 'dark']) {
          if (
            (await page.locator('body').evaluate((el) => el.classList.contains('light'))) !==
            (mode === 'light')
          ) {
            await page.locator('#theme').click();
          }
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
            false,
          );
          const layout = await phone.evaluate((el) => {
            const row = el.closest('.team-contact-field');
            const value = el.getBoundingClientRect();
            const copy = row.querySelector('.team-contact-copy').getBoundingClientRect();
            return value.width >= row.getBoundingClientRect().width - 3 && value.top >= copy.bottom;
          });
          assert.equal(layout, true, 'input below the label and full width');
          if (process.env.SETTINGS_CAPTURE_DIR) {
            await fold.screenshot({
              path: process.env.SETTINGS_CAPTURE_DIR + '/contact-' + width + '-' + mode + '.png',
            });
          }
        }
      }
      page.on('dialog', (dialog) => void dialog.accept());
      await member.locator('[data-team-action=remove]').click();
      await member.waitFor({ state: 'detached' });
      assert.equal(await fold.locator('[data-team-invites-summary]').isVisible(), false);
      assert.deepEqual(savedContact(), before);
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
