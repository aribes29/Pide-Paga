import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'cabecera del alta experimental: marca, atras interno, tema persistente y seis idiomas',
  { timeout: 90000 },
  async () => {
    const { request, raw, env } = setup();
    env.STORE_CREATOR_EMAIL = owner;
    let browser;
    try {
      const first = await request('/auth/google');
      const flow = first.headers.getSetCookie()[0].split(';')[0];
      const state = new URL(first.headers.get('Location')).searchParams.get('state');
      const login = await request(
        '/auth/google/callback?code=fixture&state=' + state,
        { headers: { Cookie: flow } },
        1_000_000,
        async () => ({ subject: 'header-owner', email: owner }),
      );
      let cookie = login.headers
        .getSetCookie()
        .find((c) => c.startsWith('__Host-noctiva-merchant='))
        .split(';')[0];
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage({
        locale: 'en-GB',
        viewport: { width: 1280, height: 900 },
        colorScheme: 'light',
      });
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.route('**/*', async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        const headers = new Headers(await req.allHeaders());
        headers.set('Cookie', cookie);
        if (req.method() === 'POST') headers.set('Origin', origin);
        const options = { method: req.method(), headers, body: req.postDataBuffer() ?? undefined };
        const response =
          (await request(url.pathname + url.search, options)) ??
          (await worker.fetch(new Request(url, options), env));
        return route.fulfill({
          status: response.status,
          headers: Object.fromEntries(response.headers),
          body: Buffer.from(await response.arrayBuffer()),
        });
      });
      await page.goto(origin + '/');
      const homeLogo = await page
        .locator('.entry-logo .platform-wordmark svg')
        .evaluate((svg) => svg.outerHTML);
      const rootTheme = page.locator('[data-platform-theme-toggle]');
      await rootTheme.waitFor();
      await rootTheme.click();
      assert.equal(await rootTheme.getAttribute('aria-pressed'), 'false');
      assert.equal(await page.locator('html').getAttribute('data-platform-theme'), 'night');
      assert.equal(await rootTheme.locator('span').textContent(), '\u{1f319}');
      const bgNight = await page
        .locator('body')
        .evaluate((e) => getComputedStyle(e).backgroundColor);
      await rootTheme.click();
      assert.equal(await rootTheme.getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('html').getAttribute('data-platform-theme'), 'day');
      assert.notEqual(
        await page.locator('body').evaluate((e) => getComputedStyle(e).backgroundColor),
        bgNight,
      );
      await page.goto(origin + '/mis-tiendas');
      await page.locator('[data-platform-theme-toggle][aria-pressed=true]').waitFor();
      await page.getByRole('link', { name: /Crear tienda/ }).click();
      await page.locator('[data-platform-theme-toggle][aria-pressed=true]').waitFor();
      await page.getByRole('link', { name: /Crear tienda paso a paso/ }).click();
      await page.getByRole('heading', { name: 'Do you have a website?' }).waitFor();
      const logo = page.locator('.asistente-marca svg');
      assert.equal(await logo.evaluate((svg) => svg.outerHTML), homeLogo);
      const tema = page.locator('#theme'),
        atras = page.locator('.asistente-atras');
      assert.equal(await tema.getAttribute('aria-pressed'), 'true');
      assert.equal(await tema.locator('span').textContent(), '\u2600\ufe0f');
      assert.ok(await atras.isDisabled());
      const picker = page.getByRole('combobox', { name: 'Idioma / Language' });
      for (const [lang, title, previous] of [
        ['es', 'Alta de comercios', 'Paso anterior'],
        ['ca', 'Alta de comer\u00e7os', 'Pas anterior'],
        ['en', 'Business registration', 'Previous step'],
        ['fr', 'Inscription du commerce', '\u00c9tape pr\u00e9c\u00e9dente'],
        ['de', 'Gesch\u00e4ft registrieren', 'Vorheriger Schritt'],
        ['nl', 'Winkel registreren', 'Vorige stap'],
      ]) {
        await picker.selectOption(lang);
        assert.equal(await page.locator('.barra div > span').textContent(), title);
        assert.equal(await atras.getAttribute('aria-label'), previous);
      }
      await picker.selectOption('en');
      await page.getByRole('button', { name: 'No', exact: true }).click();
      await page.getByRole('button', { name: 'Paste text', exact: true }).click();
      await page
        .getByRole('textbox', { name: 'Paste text' })
        .fill(
          'Nombre: Bar de prueba\nTipo: Bar / cocteleria\n# Bebidas\nAgua - 2,50 \u20ac - Sin gas',
        );
      const pathname = page.url();
      await atras.click();
      await page
        .getByRole('heading', { name: 'How would you like to provide your menu?' })
        .waitFor();
      assert.equal(page.url(), pathname);
      await page.getByRole('button', { name: 'Paste text', exact: true }).click();
      assert.match(await page.getByRole('textbox', { name: 'Paste text' }).inputValue(), /Agua/);
      await tema.click();
      assert.equal(await tema.getAttribute('aria-pressed'), 'false');
      assert.equal(await tema.locator('span').textContent(), '\u{1f319}');
      assert.match(await page.locator('body').getAttribute('class'), /asistente-noche/);
      assert.match(await page.getByRole('textbox', { name: 'Paste text' }).inputValue(), /Agua/);
      await page.setViewportSize({ width: 360, height: 800 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const control = await tema.boundingBox();
      assert.ok(control.width >= 44 && control.height >= 44);
      if (process.env.HEADER_CAPTURE_DIR)
        await page.screenshot({ path: process.env.HEADER_CAPTURE_DIR + '/alta-header-movil.png' });
      await picker.selectOption('es');
      await page.getByRole('button', { name: 'Carta completa' }).click();
      await page.getByRole('heading', { name: 'Hemos encontrado' }).waitFor();
      await page.getByRole('button', { name: 'Revisar datos' }).click();
      await page.getByRole('button', { name: 'Confirmar categor\u00eda' }).click();
      await atras.click();
      await page.getByRole('heading', { name: 'Tipo de comercio propuesto' }).waitFor();
      await atras.click();
      await page.getByRole('heading', { name: 'Hemos encontrado' }).waitFor();
      assert.equal(page.url(), pathname);
      await page.setViewportSize({ width: 1280, height: 900 });
      if (process.env.HEADER_CAPTURE_DIR)
        await page.screenshot({
          path: process.env.HEADER_CAPTURE_DIR + '/alta-header-desktop.png',
        });
      await atras.click();
      assert.match(await page.getByRole('textbox', { name: 'Pegar texto' }).inputValue(), /Agua/);
      await page.goto(origin + '/mis-tiendas/nueva/importar');
      assert.equal(await page.locator('.asistente-atras').count(), 0);
      assert.equal(await page.locator('#theme').count(), 0);
      const clientStart = await request('/auth/google?modo=cliente');
      const clientLogin = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(clientStart.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: clientStart.headers.getSetCookie()[0].split(';')[0] } },
        1_000_000,
        async () => ({ subject: 'header-client', email: 'header-client@example.com' }),
      );
      cookie = clientLogin.headers.getSetCookie().at(-1).split(';')[0];
      await page.setViewportSize({ width: 360, height: 800 });
      await page.goto(origin + '/comprar');
      const directorio = page.locator('[data-platform-theme-toggle]');
      await page.locator('[data-platform-theme-toggle][aria-pressed=false]').waitFor();
      assert.equal(await directorio.getAttribute('aria-pressed'), 'false');
      assert.equal(await page.locator('html').getAttribute('data-platform-theme'), 'night');
      await directorio.click();
      assert.equal(await directorio.getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('html').getAttribute('data-platform-theme'), 'day');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.reload();
      await page.locator('[data-platform-theme-toggle][aria-pressed=true]').waitFor();
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
