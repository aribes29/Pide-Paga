import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { once } from 'node:events';
import worker from '../../dist/server/index.js';
import { setup, origin, owner, photo } from '../shop-fixture.mjs';

test(
  'new hospitality merchant management keeps compact controls and the old shop unchanged',
  { timeout: 60000 },
  async () => {
    const { raw, request, env } = setup();
    env.STORE_CREATOR_EMAIL = owner;
    let browser, server;
    try {
      const start = await request('/auth/google');
      const login = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(start.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
        1000000,
        async () => ({ subject: 'menu-owner', email: owner }),
      );
      const cookie = login.headers.getSetCookie().at(-1).split(';')[0];
      const shop = (slug, id) => {
        raw.prepare('INSERT INTO stores(slug,name) VALUES (?,?)').run(slug, slug);
        raw
          .prepare(
            "INSERT INTO store_operating_settings(store_slug,directory_category) VALUES (?,'Hamburgueserías')",
          )
          .run(slug);
        raw.prepare("INSERT INTO store_memberships VALUES (?,'menu-owner','owner')").run(slug);
        raw
          .prepare(
            "INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units,catalog_visible,digital_orderable,catalog_category) VALUES (?,?,'Producto de prueba','Descripción ficticia',350,1,6,3,1,1,'Comidas')",
          )
          .run(id, slug);
      };
      shop('old-burger', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
      raw.exec(
        readFileSync(
          new URL('../../drizzle/0061_menu_template_visual.sql', import.meta.url),
          'utf8',
        ),
      );
      shop('new-burger', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
      raw
        .prepare(
          "INSERT INTO store_menu_imports(id,attempt,slug,creator,template,color,logo,logo_type,cover,cover_type,review_json) VALUES ('menu-identity','fixture','new-burger','menu-owner','brasa','#764c34',?,'image/png',?,'image/png','{}')",
        )
        .run(photo, photo);

      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 360, height: 800 },
        colorScheme: 'dark',
      });
      server = createServer(async (req, res) => {
        try {
          const url = new URL(req.url, origin),
            chunks = [];
          for await (const chunk of req) chunks.push(chunk);
          const headers = new Headers({ Cookie: cookie });
          for (const name of ['Content-Type', 'Sec-Fetch-Site'])
            if (req.headers[name.toLowerCase()]) headers.set(name, req.headers[name.toLowerCase()]);
          if (req.method === 'POST') headers.set('Origin', origin);
          const opts = {
            method: req.method,
            headers,
            body: chunks.length ? Buffer.concat(chunks) : undefined,
          };
          const response =
            (await request(url.pathname + url.search, opts)) ??
            (await worker.fetch(new Request(url, opts), env));
          res.writeHead(response.status, Object.fromEntries(response.headers));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (error) {
          res.writeHead(500).end(String(error));
        }
      });
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      const base = 'http://127.0.0.1:' + server.address().port;
      await page.goto(base + '/tiendas/old-burger');
      assert.ok(await page.locator('.merchant-menu-toolbar').isHidden());
      assert.equal(await page.locator('[data-card-step]').count(), 0);
      await page.goto(base + '/tiendas/new-burger');
      await page.locator('.merchant-menu-toolbar').waitFor();
      assert.match(
        await page
          .locator('.merchant-template-banner')
          .evaluate((el) => getComputedStyle(el).backgroundImage),
        /new-burger\/marca\/cabecera/,
      );
      assert.match(
        await page
          .locator('.merchant-template-banner h1')
          .evaluate((el) => getComputedStyle(el, '::before').backgroundImage),
        /new-burger\/marca\/logo/,
      );
      await page.locator('[data-card-step]').first().waitFor();
      const theme = page.locator('.merchant-menu-toolbar [data-platform-theme-toggle]');
      await theme.waitFor();
      await page.waitForFunction(
        () =>
          document.querySelector('.merchant-menu-toolbar [data-platform-theme-toggle]').title
            .length > 0,
      );
      for (const width of [320, 360, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        if ((await theme.getAttribute('aria-pressed')) === 'true') await theme.click();
        assert.equal(
          await page.locator('body').evaluate((el) => getComputedStyle(el).backgroundColor),
          'rgb(33, 20, 38)',
        );
        {
          const overflow = await page.evaluate(() => ({
            width: innerWidth,
            scroll: document.documentElement.scrollWidth,
            offenders: [...document.querySelectorAll('body *')]
              .map((e) => ({
                tag: e.tagName,
                cls: typeof e.className === 'string' ? e.className : 'svg',
                right: e.getBoundingClientRect().right,
                left: e.getBoundingClientRect().left,
                width: e.getBoundingClientRect().width,
              }))
              .filter((x) => x.width > 0 && (x.right > innerWidth + 1 || x.left < -1))
              .slice(0, 20),
          }));
          if (overflow.scroll > overflow.width)
            await page.screenshot({
              path: '/workspace/scratch/4f039b1a57ff/merchant-menu-overflow.png',
              fullPage: true,
            });
          assert.ok(overflow.scroll <= overflow.width, JSON.stringify(overflow));
        }
        await theme.click();
        assert.equal(
          await page.locator('body').evaluate((el) => getComputedStyle(el).backgroundColor),
          'rgb(245, 240, 232)',
        );
        {
          const overflow = await page.evaluate(() => ({
            width: innerWidth,
            scroll: document.documentElement.scrollWidth,
            offenders: [...document.querySelectorAll('body *')]
              .map((e) => ({
                tag: e.tagName,
                cls: typeof e.className === 'string' ? e.className : 'svg',
                right: e.getBoundingClientRect().right,
                left: e.getBoundingClientRect().left,
                width: e.getBoundingClientRect().width,
              }))
              .filter((x) => x.width > 0 && (x.right > innerWidth + 1 || x.left < -1))
              .slice(0, 20),
          }));
          if (overflow.scroll > overflow.width)
            await page.screenshot({
              path: '/workspace/scratch/4f039b1a57ff/merchant-menu-overflow.png',
              fullPage: true,
            });
          assert.ok(overflow.scroll <= overflow.width, JSON.stringify(overflow));
        }
      }
      await page.locator('[data-card-field=stock] [data-card-step="1"]').click();
      assert.equal(await page.locator('form.card-stock input[name=stockUnits]').inputValue(), '7');
      assert.equal(await page.locator('[data-card-field=price] [data-card-step]').count(), 0);
      assert.ok(await page.locator('.card-stock-save').isEnabled());
      await page.locator('.card-stock-save').click();
      await page.waitForFunction(
        () => document.querySelector('form.card-stock input[name=previousStock]')?.value === '7',
      );
      assert.equal(
        raw.prepare("SELECT stock_units FROM store_products WHERE store_slug='new-burger'").get()
          .stock_units,
        7,
      );
      assert.equal(
        raw.prepare("SELECT stock_units FROM store_products WHERE store_slug='old-burger'").get()
          .stock_units,
        6,
      );
    } finally {
      await browser?.close();
      server?.close();
      raw.close();
    }
  },
);
