import { test } from 'node:test';
import { createServer } from 'node:http';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin } from '../shop-fixture.mjs';

test(
  'Administración en navegador: confirmar papelera y recuperar tienda',
  { timeout: 45_000 },
  async () => {
    const { request, raw, env } = setup();
    env.STORE_CREATOR_EMAIL = 'admin@example.com';
    raw
      .prepare(
        "INSERT INTO store_creations (slug,name,google_subject) VALUES ('borrar-demo','Comercio ficticio','otro')",
      )
      .run();
    let browser, server;
    try {
      const first = await request('/auth/google');
      const flow = first.headers.getSetCookie().at(0).split(';')[0];
      const state = new URL(first.headers.get('Location')).searchParams.get('state');
      const signed = await request(
        '/auth/google/callback?code=fixture&state=' + state,
        { headers: { Cookie: flow } },
        1_000_000,
        async () => ({ subject: 'browser-admin', email: 'admin@example.com' }),
      );
      const cookie = signed.headers
        .getSetCookie()
        .find((c) => c.startsWith('__Host-noctiva-merchant='))
        .split(';')[0];
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 360, height: 800 },
        reducedMotion: 'reduce',
      });
      server = createServer(async (req, res) => {
        try {
          const url = new URL(req.url, origin),
            method = req.method,
            chunks = [];
          for await (const part of req) chunks.push(part);
          const headers = new Headers();
          headers.set('Cookie', cookie);
          for (const name of ['Content-Type', 'Sec-Fetch-Site'])
            if (req.headers[name.toLowerCase()]) headers.set(name, req.headers[name.toLowerCase()]);
          if (method === 'POST') headers.set('Origin', origin);
          const options = {
            method,
            headers,
            body: chunks.length ? Buffer.concat(chunks) : undefined,
          };
          const response =
            (await request(url.pathname + url.search, options)) ??
            (await worker.fetch(new Request(url, options), env));
          res.writeHead(response.status, Object.fromEntries(response.headers));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (error) {
          res.writeHead(500).end(String(error));
        }
      });
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      await page.goto('http://127.0.0.1:' + server.address().port + '/mis-tiendas');
      for (const width of [360, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        const account = page.locator('.ml-account summary');
        const toggle = page.locator('.ml-user [data-platform-theme-toggle]');
        assert.equal(await page.locator('.ml-admin').count(), 0);
        assert.equal(await page.getByRole('link', { name: 'Panel Admin' }).isVisible(), false);
        const [accountBox, toggleBox] = await Promise.all([
          account.boundingBox(),
          toggle.boundingBox(),
        ]);
        assert.ok(accountBox.x + accountBox.width <= toggleBox.x);
        assert.ok(toggleBox.x + toggleBox.width <= width);
        await account.click();
        assert.equal(await page.getByRole('link', { name: 'Panel Admin' }).isVisible(), true);
        await account.click();
      }
      await page.setViewportSize({ width: 360, height: 800 });
      await page.locator('.ml-account summary').click();
      await page.getByRole('link', { name: 'Panel Admin', exact: true }).click();
      assert.equal(await page.locator('.platform-section[open]').getAttribute('id'), 'seccion-1');
      await page.getByRole('link', { name: 'Papelera de tiendas', exact: true }).click();
      assert.equal(await page.locator('.platform-section[open]').getAttribute('id'), 'seccion-3');
      await page.getByRole('heading', { name: 'Papelera de tiendas' }).waitFor();
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
      const radius = page.getByLabel('Radio máximo de reparto (km)');
      assert.equal(await radius.inputValue(), '500');
      await radius.fill('75');
      await page.getByRole('button', { name: 'Guardar límite', exact: true }).click();
      await page.waitForURL(/guardado=radio/);
      assert.equal(await radius.inputValue(), '75');
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
      assert.equal(raw.prepare('SELECT max_km FROM platform_delivery_policy').get().max_km, 75);
      await page.locator('#seccion-5 summary').focus();
      await page.keyboard.press('Enter');
      assert.equal(await page.locator('.platform-section[open]').getAttribute('id'), 'seccion-5');
      await page.locator('[name=night-background]').evaluate((input) => {
        input.value = '#332245';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      assert.equal(
        await page
          .locator('[data-platform-preview]')
          .first()
          .evaluate((node) => getComputedStyle(node).backgroundColor),
        'rgb(51, 34, 69)',
      );
      assert.equal(
        await page
          .locator('[data-platform-preview]')
          .last()
          .evaluate((node) => getComputedStyle(node).backgroundColor),
        'rgb(245, 235, 221)',
      );
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
      await page.locator('#seccion-2 summary').click();
      await page.getByRole('heading', { name: 'Inventario de dependencias (SBOM)' }).waitFor();
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('link', { name: /Ejecución \(/ }).click(),
      ]);
      assert.match(download.suggestedFilename(), /^pide-paga-.*-runtime\.cdx\.json$/);
      assert.equal(await download.failure(), null);
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.locator('#seccion-3 summary').click();
      await page.locator('#platform-shop').selectOption('borrar-demo');
      await page.waitForURL(/tienda=borrar-demo/);
      await page.getByRole('link', { name: 'Entrar en Comercio ficticio' }).click();
      await page.getByText('Administración de Pide-Paga · Solo consulta').waitFor();
      await page.getByRole('link', { name: 'Volver a Administración' }).click();
      const card = page
        .locator('.platform-shop-actions')
        .filter({ has: page.getByRole('link', { name: 'Borrar tienda', exact: true }) });
      const selectShop = async () => {
        if (
          !(await page
            .locator('#seccion-3')
            .getAttribute('open')
            .then((value) => value !== null))
        )
          await page.locator('#seccion-3 summary').click();
        if (!page.url().includes('tienda=borrar-demo')) {
          await page.locator('#platform-shop').selectOption('borrar-demo');
          await page.waitForURL(/tienda=borrar-demo/);
        }
      };
      await selectShop();
      await card.getByRole('link', { name: 'Borrar tienda', exact: true }).click();
      await page.getByRole('link', { name: 'Cancelar', exact: true }).click();
      await selectShop();
      await card.getByText('Comercio ficticio', { exact: true }).waitFor();
      await card.getByRole('link', { name: 'Borrar tienda', exact: true }).click();
      await page.getByLabel('Escribe «Comercio ficticio» para confirmar').fill('Otra tienda');
      await page.getByRole('button', { name: 'Enviar a la papelera' }).click();
      await page.getByText('El nombre escrito no coincide. No se ha borrado la tienda.').waitFor();
      await page.getByLabel('Escribe «Comercio ficticio» para confirmar').fill('Comercio ficticio');
      await page.getByRole('button', { name: 'Enviar a la papelera' }).click();
      await page
        .locator('#platform-shop option')
        .filter({ hasText: 'NOCTIVA' })
        .waitFor({ state: 'attached', timeout: 8000 })
        .catch(async (cause) => {
          throw new Error(
            JSON.stringify({ url: page.url(), body: await page.locator('main').innerText() }),
            { cause },
          );
        });
      assert.equal(await page.locator('#platform-shop option[value="borrar-demo"]').count(), 0);
      assert.notEqual(
        raw.prepare("SELECT platform_trashed_at FROM stores WHERE slug='borrar-demo'").get()
          .platform_trashed_at,
        null,
      );
      await page.getByRole('button', { name: 'Recuperar Comercio ficticio' }).click();
      await page.waitForURL(/guardado=recuperada/);
      assert.equal(
        raw.prepare("SELECT platform_trashed_at FROM stores WHERE slug='borrar-demo'").get()
          .platform_trashed_at,
        null,
      );
      await page.getByText('No hay tiendas en la papelera.').waitFor();
      assert.equal(await page.locator('#platform-shop option[value="borrar-demo"]').count(), 1);
    } finally {
      await browser?.close();
      server?.closeAllConnections();
      server?.close();
      raw.close();
    }
  },
);
