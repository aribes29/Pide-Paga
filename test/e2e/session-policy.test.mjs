import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import worker from '../../dist/server/index.js';
import { setup, origin } from '../shop-fixture.mjs';

test(
  'admin session settings fit mobile; client checks ten minutes and immediately on return',
  { timeout: 30000 },
  async () => {
    const { request, raw, env } = setup();
    env.STORE_CREATOR_EMAIL = 'session-admin@example.com';
    env.PLATFORM_SESSION_SSE = '1';
    let browser, server;
    try {
      async function login(subject, email, mode = '') {
        const first = await request('/auth/google' + mode, {}, Date.now());
        const state = new URL(first.headers.get('Location')).searchParams.get('state');
        const session = await request(
          '/auth/google/callback?code=fixture&state=' + state,
          {
            headers: { Cookie: first.headers.getSetCookie()[0].split(';')[0] },
          },
          Date.now(),
          async () => ({ subject, email }),
        );
        assert.equal(session.status, 303);
        return session.headers.getSetCookie().at(-1).split(';')[0];
      }
      const admin = await login('policy-admin', env.STORE_CREATOR_EMAIL);
      const customer = await login('policy-customer', 'customer@example.com', '?modo=cliente');
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      let checks = 0,
        events = 0;
      async function pageFor(cookie) {
        const page = await browser.newPage({
          locale: 'es-ES',
          viewport: { width: 320, height: 800 },
          reducedMotion: 'reduce',
        });
        await page.route('**/*', async (route) => {
          const req = route.request(),
            url = new URL(req.url());
          if (url.origin !== origin) return route.abort();
          if (cookie === customer && url.pathname === '/sesion/estado') checks++;
          if (cookie === customer && url.pathname === '/sesion/eventos') events++;
          const headers = { ...req.headers(), cookie };
          const response =
            (await request(
              url.pathname + url.search,
              { method: req.method(), headers, body: req.postDataBuffer() ?? undefined },
              Date.now(),
            )) ?? (await worker.fetch(new Request(url, { method: req.method(), headers }), env));
          const body = Buffer.from(await response.arrayBuffer());
          // Instrument only the session watch module, after Playwright's clock is installed.
          // Count registered polls so the test observes check() completing its finally block.
          const pollProbe = `
window.__sessionPollRegistrations = 0;
const setTimeout = (callback, delay, ...args) => {
  const timer = window.setTimeout(callback, delay, ...args);
  if (delay === 600000) window.__sessionPollRegistrations++;
  return timer;
};
`;
          return route.fulfill({
            status: response.status,
            headers: Object.fromEntries(response.headers),
            body:
              cookie === customer && url.pathname === '/vigilancia-sesion.js'
                ? Buffer.concat([Buffer.from(pollProbe), body])
                : body,
          });
        });
        return page;
      }
      let localOrigin;
      server = createServer(async (req, res) => {
        try {
          const chunks = [];
          for await (const chunk of req) chunks.push(chunk);
          const headers = { ...req.headers, cookie: admin };
          if (headers.origin === localOrigin) headers.origin = origin;
          const options = {
            method: req.method,
            headers,
            body: chunks.length ? Buffer.concat(chunks) : undefined,
          };
          const response =
            (await request(req.url, options, Date.now())) ??
            (await worker.fetch(new Request(origin + req.url, options), env));
          res.writeHead(response.status, Object.fromEntries(response.headers));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (error) {
          res.writeHead(500);
          console.error('Fixture request failed', error);
          res.end('Fixture request failed');
        }
      });
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      localOrigin = 'http://127.0.0.1:' + server.address().port;
      const manager = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 320, height: 800 },
        reducedMotion: 'reduce',
      });
      await manager.goto(localOrigin + '/mis-tiendas/pide-paga');
      const section = manager.locator('#seccion-8');
      await section.locator('summary').click();
      assert.equal(await section.locator('[data-session-policy]').count(), 3);
      assert.equal(await section.locator('.session-policy-table thead tr').count(), 1);
      assert.equal(await section.locator('.session-policy-table thead th').count(), 5);
      assert.equal(
        await section.locator('.session-policy-table thead .session-save-heading').textContent(),
        '',
      );
      assert.equal(await section.getByRole('columnheader', { name: 'Acciones' }).count(), 1);
      assert.equal(await section.getByRole('button', { name: 'Guardar', exact: true }).count(), 3);
      assert.equal(
        await section.locator('.session-policy-table .session-mode-heading').textContent(),
        'Modo',
      );
      assert.equal(await section.locator('#session-tip-types').count(), 0);
      assert.equal(
        await section
          .locator(
            '[data-session-policy=merchant] .session-mode-tail [data-session-tip=session-tip-merchant]',
          )
          .count(),
        1,
      );
      for (const colorScheme of ['light', 'dark']) {
        await manager.emulateMedia({ colorScheme });
        assert.equal(
          await section.evaluate(
            (el) =>
              getComputedStyle(el).backgroundColor ===
              getComputedStyle(document.getElementById('seccion-7')).backgroundColor,
          ),
          true,
        );
      }
      assert.equal(await section.locator('.session-policy-table tbody tr').count(), 3);
      assert.equal(
        await section.locator('.session-policy-table tbody .session-mode-icon').count(),
        3,
      );
      assert.equal(await section.locator('.platform-section-body > p').count(), 0);
      assert.deepEqual(
        await section
          .locator('.session-policy-table tbody input[type=number]')
          .evaluateAll((inputs) => inputs.map((input) => input.value)),
        ['120', '1440', '600', '11520', '43200', '600', '30', '480', '5'],
      );
      for (const width of [320, 390, 741, 800, 1280]) {
        await manager.setViewportSize({ width, height: 800 });
        assert.equal(
          await manager.evaluate(() => document.documentElement.scrollWidth > innerWidth),
          false,
        );
        assert.equal(
          await section.locator('.session-policy-table').evaluate((table) => {
            const rect = table.getBoundingClientRect();
            return [...table.querySelectorAll('input[type=number],.session-save-button')].every(
              (el) => {
                const r = el.getBoundingClientRect();
                return r.left >= rect.left - 1 && r.right <= rect.right + 1 && r.width > 0;
              },
            );
          }),
          true,
        );
        assert.equal(
          await section.locator('.session-policy-table').evaluate((table) => {
            const canvas = document.createElement('canvas'),
              ctx = canvas.getContext('2d');
            const fields = [...table.querySelectorAll('input[type=number]')];
            const valid = fields.every((input) => {
              const css = getComputedStyle(input),
                rect = input.getBoundingClientRect();
              ctx.font = css.fontWeight + ' ' + css.fontSize + ' ' + css.fontFamily;
              const contentWidth =
                rect.width -
                parseFloat(css.paddingLeft) -
                parseFloat(css.paddingRight) -
                parseFloat(css.borderLeftWidth) -
                parseFloat(css.borderRightWidth);
              const maxDigits = Math.max(
                ...['11520', '43200', input.value].map((n) => ctx.measureText(n).width),
              );
              return (
                css.textAlign === 'right' &&
                css.fontVariantNumeric === 'tabular-nums' &&
                contentWidth + 1 >= maxDigits
              );
            });
            return (
              valid &&
              (innerWidth !== 1280 ||
                fields.every((input) => {
                  const css = getComputedStyle(input),
                    rect = input.getBoundingClientRect();
                  return (
                    Math.abs(rect.width - 110) < 1 &&
                    Math.abs(rect.height - 38) < 1 &&
                    css.paddingRight === '41px' &&
                    css.paddingLeft === '8px' &&
                    css.appearance === 'textfield'
                  );
                }))
            );
          }),
          true,
        );
        if (width === 1280) {
          assert.equal(
            await section.locator('.session-policy-table').evaluate((table) => {
              const rows = [...table.querySelectorAll('tbody tr')];
              const gap =
                rows[1].getBoundingClientRect().top - rows[0].getBoundingClientRect().bottom;
              const tail = table.querySelector('.session-mode-tail');
              const trigger = tail.querySelector('.session-tip-trigger');
              const range = document.createRange();
              range.setStart(tail.firstChild, 0);
              range.setEnd(tail.firstChild, tail.firstChild.textContent.length);
              const text = range.getBoundingClientRect(),
                icon = trigger.getBoundingClientRect();
              return (
                Math.abs(gap - 16) < 1 &&
                icon.left - text.right >= 0 &&
                icon.left - text.right < 8 &&
                Math.abs((icon.top + icon.bottom) / 2 - (text.top + text.bottom) / 2) < 6
              );
            }),
            true,
          );
          assert.equal(
            await section.locator('.session-policy-table').evaluate((table) => {
              const center = (el) => {
                const r = el.getBoundingClientRect();
                return (r.left + r.right) / 2;
              };
              const headers = [...table.querySelectorAll('thead th')];
              return [...table.querySelectorAll('tbody tr')].every((row) => {
                const controls = [
                  ...row.querySelectorAll('input[type=number],.session-save-button'),
                ];
                return controls.every((el, i) => Math.abs(center(headers[i + 1]) - center(el)) < 2);
              });
            }),
            true,
          );
        }
        const tooltip = section.locator('#session-tip-duration');
        const trigger = section.locator('[data-session-tip=session-tip-duration]');
        await trigger.focus();
        await tooltip.waitFor({ state: 'visible' });
        assert.match(await tooltip.textContent(), /solo a nuevos inicios de sesión/);
        assert.equal(
          await tooltip.evaluate((el) => {
            const r = el.getBoundingClientRect();
            return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
          }),
          true,
        );
        await manager.keyboard.press('Escape');
        await tooltip.waitFor({ state: 'hidden' });
        await trigger.click();
        await tooltip.waitFor({ state: 'visible' });
        await trigger.click();
        await tooltip.waitFor({ state: 'hidden' });
        await section.locator('summary').focus();
      }
      const form = section.locator('[data-session-policy=merchant]');
      await form.locator('[name=poll_seconds]').fill('15');
      await form.locator('[name=poll_seconds]').press('ArrowUp');
      assert.equal(await form.locator('[name=poll_seconds]').inputValue(), '16');
      await form.locator('[name=poll_seconds]').press('ArrowDown');
      assert.equal(await form.locator('[name=poll_seconds]').inputValue(), '15');
      await Promise.all([
        manager.waitForURL(/guardado=sesion/),
        form.getByRole('button', { name: 'Guardar' }).click(),
      ]);
      assert.equal(await section.evaluate((el) => el.open), true);
      assert.equal(
        raw
          .prepare("SELECT poll_seconds FROM platform_session_policies WHERE kind='merchant'")
          .get().poll_seconds,
        15,
      );

      const client = await pageFor(customer);
      await client.clock.install();
      const first = client.waitForResponse(
        (r) => r.url().includes('/sesion/estado') && r.status() === 204,
      );
      await client.goto(origin + '/comprar');
      assert.equal((await first).headers()['x-session-poll-seconds'], '600');
      const waitForPoll = (count) =>
        client.waitForFunction((expected) => window.__sessionPollRegistrations === expected, count);
      await waitForPoll(1);
      const initial = checks;
      await client.clock.fastForward(599000);
      assert.equal(checks, initial);
      const next = client.waitForResponse(
        (r) => r.url().includes('/sesion/estado') && r.status() === 204,
      );
      await client.clock.fastForward(1000);
      await next;
      assert.equal(checks, initial + 1);
      assert.equal(events, 0);
      await waitForPoll(2);
      const resume = client.waitForResponse(
        (r) => r.url().includes('/sesion/estado') && r.status() === 204,
      );
      await client.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await resume;
      assert.equal(checks, initial + 2);
      raw.exec("DELETE FROM customer_sessions WHERE google_subject='policy-customer'");
      await waitForPoll(3);
      const expired = client.waitForURL(/sesion=finalizada/);
      await client.evaluate(() => window.dispatchEvent(new Event('focus')));
      await expired;
      assert.equal(events, 0);
    } finally {
      await browser?.close();
      if (server) await new Promise((resolve) => server.close(resolve));
      raw.close();
    }
  },
);
