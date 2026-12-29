import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'seven sample menus at mobile/desktop; six languages, themes, pin, filtering and saved palette',
  { timeout: 60000 },
  async () => {
    const { request, raw, env } = setup();
    env.STORE_CREATOR_EMAIL = owner;
    raw.exec(
      readFileSync(new URL('../../drizzle/0061_menu_template_visual.sql', import.meta.url), 'utf8'),
    );
    raw.exec(
      readFileSync(
        new URL('../../drizzle/0062_menu_template_visual_remaining.sql', import.meta.url),
        'utf8',
      ),
    );
    let browser, server;
    try {
      const now = Date.now();
      const first = await request('/auth/google', {}, now);
      const signed = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(first.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: first.headers.getSetCookie()[0].split(';')[0] } },
        now,
        async () => ({ subject: 'menu-visual-admin', email: owner }),
      );
      const cookie = signed.headers
        .getSetCookie()
        .find((c) => c.startsWith('__Host-noctiva-merchant='))
        .split(';')[0];
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        viewport: { width: 1280, height: 800 },
        locale: 'es-ES',
        colorScheme: 'light',
      });
      const errors = [];
      page.on('pageerror', (err) => errors.push(String(err)));
      server = createServer(async (req, res) => {
        try {
          const url = new URL(req.url, origin),
            chunks = [];
          for await (const c of req) chunks.push(c);
          const headers = new Headers({ Cookie: cookie });
          if (req.headers['content-type']) headers.set('Content-Type', req.headers['content-type']);
          if (req.method === 'POST') headers.set('Origin', origin);
          const options = {
            method: req.method,
            headers,
            body: chunks.length ? Buffer.concat(chunks) : undefined,
          };
          const r =
            (await request(url.pathname + url.search, options, now)) ??
            (await worker.fetch(new Request(url, options), env));
          res.writeHead(r.status, Object.fromEntries(r.headers));
          res.end(Buffer.from(await r.arrayBuffer()));
        } catch (error) {
          res.writeHead(500).end(String(error));
        }
      });
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      const base = 'http://127.0.0.1:' + server.address().port;
      for (const id of [
        'brasa',
        'cafe',
        'cocktail',
        'general',
        'noctiva',
        'pastry',
        'restaurant',
      ]) {
        await page.goto(base + '/mis-tiendas/plantillas/' + id);
        await page.locator('[data-demo-product]').first().waitFor();
        const canvas = page.locator('[data-layout-canvas]');
        const nav = page.locator('[data-demo-categories]');
        const sidebar = page.locator('.client-catalog-sidebar');
        const list = page.locator('.client-layout>section');
        const desktopSidebar = await sidebar.boundingBox(),
          desktopList = await list.boundingBox();
        assert.ok(desktopSidebar.x < desktopList.x);
        assert.ok(await canvas.locator('.demo-order-action').first().isDisabled());
        await nav.locator('button').nth(1).click();
        assert.ok((await canvas.locator('[data-demo-product][hidden]').count()) > 0);
        await nav.locator('button').first().click();
        assert.equal(await canvas.locator('[data-demo-product][hidden]').count(), 0);
        await canvas.locator('[data-demo-search]').fill('qwerty-no-product');
        assert.equal(await canvas.locator('[data-demo-empty]').isVisible(), true);
        await canvas.locator('[data-demo-search]').fill('');
        await page.locator('[data-viewport]').selectOption('mobile');
        const mobileSidebar = await sidebar.boundingBox(),
          mobileList = await list.boundingBox();
        assert.ok(mobileSidebar.y < mobileList.y);
        assert.equal(await nav.evaluate((el) => getComputedStyle(el).flexDirection), 'row');
        const cols = await canvas
          .locator('.catalog-grid')
          .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
        assert.equal(cols, id === 'general' ? 2 : 1);
        assert.ok(await canvas.evaluate((el) => el.scrollWidth <= el.clientWidth + 4));
        for (const lang of ['ca', 'en', 'fr', 'de', 'nl', 'es']) {
          await page.locator('header [data-language-picker]').first().selectOption(lang);
          assert.equal(await page.locator('html').getAttribute('lang'), lang);
          assert.ok(await nav.locator('button').first().textContent());
        }
        for (const theme of ['night', 'day']) {
          await page.evaluate((t) => {
            document.documentElement.dataset.platformTheme = t;
          }, theme);
          const bg = await canvas.evaluate((el) => getComputedStyle(el).backgroundColor);
          assert.equal(bg, theme === 'night' ? 'rgb(33, 20, 38)' : 'rgb(245, 238, 228)');
        }
        await page.locator('[data-viewport]').selectOption('desktop');
        assert.ok(await page.locator('[data-toolbox-toggle]').isDisabled());
        await page.locator('[data-pin]').click();
        assert.equal(await page.locator('[data-toolbox-toggle]').isDisabled(), false);
        await page.locator('[data-menu-palette-control]').selectOption('olive');
        assert.equal(await canvas.getAttribute('data-menu-palette'), 'olive');
        await page.locator('[data-menu-categories]').fill('Nueva\nOtra');
        assert.equal(await nav.locator('button').count(), 3);
        await page.locator('[data-pin]').click();
        await page.locator('button[name=action][value=draft]').click();
        await page.waitForLoadState('domcontentloaded');
        assert.equal(
          await page.locator('[data-layout-canvas]').getAttribute('data-menu-palette'),
          'olive',
        );
        assert.equal(await page.locator('[data-menu-categories]').inputValue(), 'Nueva\nOtra');
        assert.equal(
          JSON.parse(
            raw.prepare('SELECT published_json FROM design_templates WHERE id=?').get(id)
              .published_json,
          ).menuStyle.palette,
          'sage',
        );
      }
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      server?.close();
      raw.close();
    }
  },
);
