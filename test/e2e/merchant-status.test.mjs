import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin } from '../shop-fixture.mjs';

test(
  'Estado visible en móvil y escritorio, modos claro y oscuro, sin ocultar acciones',
  { timeout: 60_000 },
  async () => {
    const { request, raw, env } = setup();
    env.STORE_CREATOR_EMAIL = 'admin@example.com';
    let browser;
    try {
      raw.exec(
        "INSERT INTO stores(slug,name) VALUES ('open-demo','A Abierta demo'),('closed-demo','B Cerrada demo'),('unknown-demo','C Sin horario demo'),('last-demo','Z Última demo')",
      );
      const add = raw.prepare(
        'INSERT INTO store_operating_settings(store_slug,hours_json) VALUES (?,?)',
      );
      const days = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
      const schedule = (closed) =>
        JSON.stringify(
          Object.fromEntries(
            days.map((day) => [
              day,
              { closed, first: closed ? null : { start: '00:00', end: '23:59' }, second: null },
            ]),
          ),
        );
      add.run('open-demo', schedule(false));
      add.run('closed-demo', schedule(true));
      add.run('unknown-demo', '{}');
      raw.exec(
        "UPDATE store_operating_settings SET directory_category='Cafeterías' WHERE store_slug='open-demo'",
      );
      const start = await request('/auth/google');
      const state = new URL(start.headers.get('Location')).searchParams.get('state');
      const signed = await request(
        '/auth/google/callback?code=fixture&state=' + state,
        { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
        1_000_000,
        async () => ({ subject: 'status-browser-admin', email: 'admin@example.com' }),
      );
      const cookie = signed.headers.getSetCookie().at(-1).split(';')[0];
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 360, height: 800 },
        reducedMotion: 'reduce',
      });
      await page.route('**/*', async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        const options = {
          method: req.method(),
          headers: { ...req.headers(), cookie },
          body: req.postDataBuffer() ?? undefined,
        };
        const response =
          (await request(url.pathname + url.search, options)) ??
          (await worker.fetch(new Request(url, options), env));
        await route.fulfill({
          status: response.status,
          headers: Object.fromEntries(response.headers),
          body: Buffer.from(await response.arrayBuffer()),
        });
      });
      await page.goto(origin + '/mis-tiendas');
      await page.locator('[data-directory-ready]').waitFor();
      await page.locator('.ml-account summary').click();
      await page.locator('.ml-popover a[href="/mis-tiendas?vista=plantillas"]').click();
      await page.locator('.ml-templates [data-directory-ready]').waitFor();
      const picker = page.locator('[data-language-picker]');
      for (const [lang, heading] of [
        ['es', 'Mis plantillas'],
        ['ca', 'Les meves plantilles'],
        ['en', 'My templates'],
        ['fr', 'Mes modèles'],
        ['de', 'Meine Vorlagen'],
        ['nl', 'Mijn sjablonen'],
      ]) {
        await picker.selectOption(lang);
        await page.getByRole('heading', { name: heading, exact: true }).waitFor();
        for (const width of [320, 360, 1280]) {
          await page.setViewportSize({ width, height: 900 });
          for (const colorScheme of ['light', 'dark']) {
            await page.emulateMedia({ colorScheme });
            assert.ok(
              await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            );
            const cards = await page.locator('.ml-template-card:visible').evaluateAll((nodes) =>
              nodes.map((el) => ({
                width: el.getBoundingClientRect().width,
                scroll: el.scrollWidth,
                height: el.getBoundingClientRect().height,
                deco: getComputedStyle(el).textDecorationLine,
              })),
            );
            assert.equal(cards.length, 4);
            assert.ok(
              cards.every((c) => c.height >= 44 && c.scroll <= c.width + 1 && c.deco === 'none'),
            );
            assert.equal(await page.locator('.ml-row').count(), 0);
            assert.equal(await page.locator('.ml-template-card').count(), 8);
            if (process.env.HEADER_CAPTURE_DIR && lang === 'es' && width === 360)
              await page.screenshot({
                path: process.env.HEADER_CAPTURE_DIR + '/plantillas-' + colorScheme + '.png',
              });
          }
        }
      }
      await picker.selectOption('es');
      await page.locator('[data-directory-pages] button[data-directory-step="next"]').click();
      assert.equal(await page.locator('.ml-template-card:visible').count(), 4);
      await page.locator('[data-directory-query]').fill('NOCTIVA');
      assert.equal(await page.locator('.ml-template-card:visible').count(), 1);
      await page.locator('[data-directory-query]').fill('');
      await page.locator('[data-directory-category]').selectOption('Restaurantes');
      assert.equal(await page.locator('.ml-template-card:visible').count(), 2);
      await page.locator('[data-directory-category]').selectOption('Bar / coctelería');
      assert.equal(await page.locator('.ml-template-card:visible').count(), 1);
      await page.locator('.ml-template-card:visible').click();
      await page.locator('[data-design-form]').waitFor();
      await page.goto(origin + '/mis-tiendas?vista=plantillas');
      await page.locator('.ml-return').click();
      await page.locator('.ml-row:visible').first().waitFor();
      assert.equal(await page.locator('.ml-templates').count(), 0);
      for (const width of [320, 360, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const colorScheme of ['light', 'dark']) {
          await page.emulateMedia({ colorScheme });
          await page.goto(origin + '/mis-tiendas');
          await page.locator('[data-directory-ready]').waitFor();
          const results = await page.locator('.ml-row:visible').evaluateAll((rows) =>
            rows.map((row) => {
              const pill = row.querySelector('.ml-state .ml-pill'),
                enter = row.querySelector('.ml-enter'),
                more = row.querySelector('.ml-more summary');
              const a = pill.getBoundingClientRect(),
                b = enter.getBoundingClientRect(),
                c = more.getBoundingClientRect(),
                r = row.getBoundingClientRect();
              const overlaps = (x, y) =>
                x.left < y.right && x.right > y.left && x.top < y.bottom && x.bottom > y.top;
              return {
                state: pill.dataset.state,
                label: pill.textContent,
                fg: getComputedStyle(pill).color,
                bg: getComputedStyle(pill).backgroundColor,
                visible: a.width > 0 && a.height > 0,
                overlap: overlaps(a, b) || overlaps(a, c),
                inside: a.left >= r.left - 1 && a.right <= r.right + 1,
                height: r.height,
                pillHeight: a.height,
                action: b.width > 0 && c.width > 0,
              };
            }),
          );
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            true,
          );
          assert.equal(results.length, 4);
          assert.ok(
            Math.max(...results.map((r) => r.pillHeight)) -
              Math.min(...results.map((r) => r.pillHeight)) <
              1,
          );
          if (colorScheme === 'dark')
            assert.equal(
              await page
                .locator('.merchant-listing')
                .evaluate((el) => getComputedStyle(el).backgroundImage),
              'none',
            );
          for (const [state, label] of [
            ['open', 'Abierta ahora'],
            ['closed', 'Cerrada'],
            ['unknown', 'Sin horario'],
          ]) {
            const match = results.find((r) => r.state === state);
            assert.equal(match.label, label);
            assert.ok(
              match.visible && match.inside && match.action && !match.overlap,
              JSON.stringify({ width, colorScheme, match }),
            );
          }
          const contrast = (a, b) => {
            const lum = (s) => {
              const [r, g, b] = s
                .match(/\d+/g)
                .slice(0, 3)
                .map((v) => {
                  const x = Number(v) / 255;
                  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
                });
              return 0.2126 * r + 0.7152 * g + 0.0722 * b;
            };
            const x = lum(a),
              y = lum(b);
            return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
          };
          for (const result of results) assert.ok(contrast(result.fg, result.bg) >= 4.5);
          assert.notEqual(
            results.find((r) => r.state === 'open').bg,
            results.find((r) => r.state === 'unknown').bg,
          );
          assert.notEqual(
            results.find((r) => r.state === 'open').bg,
            results.find((r) => r.state === 'closed').bg,
          );
          if (process.env.MERCHANT_STATUS_CAPTURE && [360, 1440].includes(width))
            await page.screenshot({
              path: process.env.MERCHANT_STATUS_CAPTURE + '-' + width + '-' + colorScheme + '.png',
            });
        }
      }
      await page.getByLabel('Buscar por nombre').fill('Sin horario demo');
      assert.equal(await page.locator('.ml-row:visible').count(), 1);
      assert.equal(await page.locator('.ml-row:visible .ml-state').innerText(), 'Sin horario');
      await page.getByLabel('Buscar por nombre').fill('');
      assert.equal(await page.locator('.ml-row:visible').count(), 4);
      await page.getByRole('button', { name: 'Siguiente' }).click();
      assert.equal(await page.locator('.ml-row:visible').count(), 1);
      assert.equal(
        await page.locator('.ml-row:visible').getAttribute('data-directory-store'),
        'last-demo',
      );
      await page.getByRole('button', { name: 'Anterior' }).click();
      assert.equal(await page.locator('.ml-row:visible').count(), 4);
      await page.getByLabel('Categoría').selectOption('Cafeterías');
      assert.equal(await page.locator('.ml-row:visible').count(), 1);
      assert.equal(await page.locator('.ml-row:visible .ml-state').innerText(), 'Abierta ahora');
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
