import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'cabecera del alta progresiva: marca, atras interno, tema persistente y seis idiomas',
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
        if (url.pathname === '/mis-tiendas/nueva/importar/modo') {
          return route.fulfill({
            status: response.status,
            json: { ...(await response.json()), web: false },
          });
        }
        assert.notEqual(
          url.pathname,
          '/mis-tiendas/nueva/importar/web',
          'The disabled importer must not be called',
        );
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
      await page.getByRole('heading', { name: 'Do you have a website?' }).waitFor();
      const logo = page.locator('.asistente-marca svg');
      assert.equal(await logo.evaluate((svg) => svg.outerHTML), homeLogo);
      const tema = page.locator('#theme'),
        atras = page.locator('.asistente-atras');
      assert.equal(await tema.getAttribute('aria-pressed'), 'true');
      assert.equal(await tema.locator('span').textContent(), '\u2600\ufe0f');
      assert.ok(await atras.isEnabled());
      const picker = page.getByRole('combobox', { name: 'Idioma / Language' });
      for (const [lang, title, previous] of [
        ['es', 'Alta de comercios', 'Volver a Mis tiendas'],
        ['ca', 'Alta de comer\u00e7os', 'Tornar a Les meves botigues'],
        ['en', 'Business registration', 'Return to My stores'],
        ['fr', 'Inscription du commerce', 'Retour à Mes commerces'],
        ['de', 'Gesch\u00e4ft registrieren', 'Zurück zu Meine Geschäfte'],
        ['nl', 'Winkel registreren', 'Terug naar Mijn winkels'],
      ]) {
        await picker.selectOption(lang);
        assert.equal(await page.locator('.barra div > span').textContent(), title);
        assert.equal(await atras.getAttribute('aria-label'), previous);
        for (const width of [320, 360, 1280]) {
          await page.setViewportSize({ width, height: 900 });
          const input = page.locator('#asistente-progresivo[data-state="web"]');
          assert.equal(await input.locator('.asistente-choice').count(), 2);
          assert.equal(
            await input.locator('[aria-pressed="true"], [aria-selected="true"]').count(),
            0,
          );
          assert.equal(await input.locator('.asistente-etapas li[aria-current="step"]').count(), 1);
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          const stages = await input.locator('.asistente-etapas li').evaluateAll((nodes) =>
            nodes.map((el) => ({
              width: el.getBoundingClientRect().width,
              scroll: el.scrollWidth,
              top: el.getBoundingClientRect().top,
            })),
          );
          assert.ok(
            stages.every((item) => item.scroll <= item.width + 1 && item.top === stages[0].top),
            JSON.stringify({ lang, width, stages }),
          );
          const save = input.locator('.asistente-entrada-guardar');
          assert.equal(
            await save.evaluate((el) => getComputedStyle(el).textDecorationLine),
            'none',
          );
          assert.ok((await save.boundingBox()).height >= 44);
          for (const card of await input.locator('.asistente-choice').all())
            assert.ok((await card.boundingBox()).height >= 44);
          const light = await input.evaluate((el) => getComputedStyle(el).backgroundColor);
          await tema.click();
          const dark = await input.evaluate((el) => getComputedStyle(el).backgroundColor);
          assert.notEqual(light, dark);
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          if (process.env.HEADER_CAPTURE_DIR && lang === 'es' && width === 360)
            await page.screenshot({
              path: process.env.HEADER_CAPTURE_DIR + '/alta-primera-noche.png',
            });
          await tema.click();
          if (process.env.HEADER_CAPTURE_DIR && lang === 'es' && width === 360)
            await page.screenshot({
              path: process.env.HEADER_CAPTURE_DIR + '/alta-primera-dia.png',
            });
          await input.locator('[data-choice="no"]').click();
          const source = page.locator('#asistente-progresivo[data-state="source"]');
          await source.waitFor();
          assert.equal(await source.locator('.asistente-choice').count(), 3);
          assert.equal(
            await source
              .locator(
                '.asistente-choice[aria-pressed="true"], .asistente-choice[aria-selected="true"]',
              )
              .count(),
            0,
          );
          for (const theme of ['day', 'night']) {
            if ((await page.locator('html').getAttribute('data-platform-theme')) !== theme)
              await tema.click();
            assert.ok(
              await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            );
            const rects = await source.locator('.asistente-etapas li').evaluateAll((nodes) =>
              nodes.map((el) => ({
                width: el.getBoundingClientRect().width,
                scroll: el.scrollWidth,
                top: el.getBoundingClientRect().top,
              })),
            );
            assert.ok(
              rects.every((r) => r.scroll <= r.width + 1 && r.top === rects[0].top),
              JSON.stringify({ lang, width, theme, rects }),
            );
            const cards = await source.locator('.asistente-choice').evaluateAll((nodes) =>
              nodes.map((el) => ({
                bg: getComputedStyle(el).backgroundColor,
                height: el.getBoundingClientRect().height,
                width: el.getBoundingClientRect().width,
                scroll: el.scrollWidth,
                deco: getComputedStyle(el).textDecorationLine,
              })),
            );
            assert.ok(
              cards.every(
                (c) =>
                  c.bg === cards[0].bg &&
                  c.height >= 44 &&
                  c.scroll <= c.width + 1 &&
                  c.deco === 'none',
              ),
              JSON.stringify(cards),
            );
            for (const button of await source
              .locator('.asistente-entrada-atras,.asistente-entrada-guardar')
              .all()) {
              assert.equal(
                await button.evaluate((el) => getComputedStyle(el).textDecorationLine),
                'none',
              );
              assert.ok((await button.boundingBox()).height >= 44);
            }
            const backBox = await source.locator('.asistente-entrada-atras').boundingBox();
            const saveBox = await source.locator('.asistente-entrada-guardar').boundingBox();
            assert.ok(Math.abs(backBox.y - saveBox.y) < 1);
            if (process.env.HEADER_CAPTURE_DIR && lang === 'es' && width === 360)
              await page.screenshot({
                path: process.env.HEADER_CAPTURE_DIR + '/alta-fuente-' + theme + '.png',
              });
          }
          await source.locator('[data-choice="files"]').click();
          const upload = page.locator('#asistente-progresivo[data-state="files"]');
          await upload.locator('.asistente-upload-select').waitFor();
          assert.ok(await upload.locator('.asistente-web-continuar').isDisabled());
          assert.match(await upload.locator('.asistente-file-limits').textContent(), /PDF, TXT/);
          assert.match(await upload.locator('.asistente-file-limits').textContent(), /10 M[BboO]/i);
          for (const theme of ['day', 'night']) {
            if ((await page.locator('html').getAttribute('data-platform-theme')) !== theme)
              await tema.click();
            assert.ok(
              await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            );
            const dropdown = upload.locator('.asistente-upload-zone');
            assert.equal(
              await dropdown.evaluate((el) => getComputedStyle(el).borderTopStyle),
              'dashed',
            );
            for (const action of await upload.locator('button').all()) {
              assert.equal(
                await action.evaluate((el) => getComputedStyle(el).textDecorationLine),
                'none',
              );
              assert.ok((await action.boundingBox()).height >= 44);
            }
            if (process.env.HEADER_CAPTURE_DIR && lang === 'es' && width === 360)
              await page.screenshot({
                path: process.env.HEADER_CAPTURE_DIR + '/alta-archivos-' + theme + '.png',
                fullPage: true,
              });
          }
          await upload.locator('.asistente-entrada-atras').click();
          await source.locator('[data-choice="text"]').click();
          const textEntry = page.locator('#asistente-progresivo[data-state="text"]');
          await textEntry.waitFor();
          const menuText = textEntry.locator('#asistente-menu-text');
          const analyze = textEntry.locator('.asistente-web-continuar');
          assert.ok(await textEntry.locator('label[for="asistente-menu-text"]').isVisible());
          assert.equal((await menuText.getAttribute('placeholder')).split('\n').length, 3);
          assert.ok(await analyze.isDisabled());
          assert.match(await textEntry.locator('.asistente-text-count').textContent(), /^0 /);
          await menuText.fill('   ');
          assert.ok(await analyze.isDisabled());
          await menuText.fill('Menu');
          assert.ok(await analyze.isEnabled());
          assert.match(await textEntry.locator('.asistente-text-count').textContent(), /^4 /);
          for (const theme of ['day', 'night']) {
            if ((await page.locator('html').getAttribute('data-platform-theme')) !== theme)
              await tema.click();
            assert.ok(
              await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            );
            const rects = await textEntry.locator('.asistente-etapas li').evaluateAll((nodes) =>
              nodes.map((el) => ({
                width: el.getBoundingClientRect().width,
                scroll: el.scrollWidth,
                top: el.getBoundingClientRect().top,
              })),
            );
            assert.ok(rects.every((r) => r.scroll <= r.width + 1 && r.top === rects[0].top));
            const backBox = await textEntry.locator('.asistente-entrada-atras').boundingBox();
            const saveBox = await textEntry.locator('.asistente-entrada-guardar').boundingBox();
            assert.ok(Math.abs(backBox.y - saveBox.y) < 1);
            for (const action of await textEntry.locator('.acciones button').all()) {
              assert.equal(
                await action.evaluate((el) => getComputedStyle(el).textDecorationLine),
                'none',
              );
              assert.ok((await action.boundingBox()).height >= 44);
            }
            if (process.env.HEADER_CAPTURE_DIR && lang === 'es' && width === 360) {
              await menuText.fill('');
              await page.screenshot({
                path: process.env.HEADER_CAPTURE_DIR + '/alta-texto-' + theme + '.png',
                fullPage: true,
              });
              await menuText.fill('Menu');
            }
          }
          await textEntry.locator('.asistente-entrada-atras').click();
          await source.locator('[data-choice="text"]').click();
          assert.equal(await menuText.inputValue(), 'Menu');
          await menuText.fill('');
          await textEntry.locator('.asistente-entrada-atras').click();
          await source.locator('.asistente-entrada-atras').click();
          await input.waitFor();
          if ((await page.locator('html').getAttribute('data-platform-theme')) !== 'day')
            await tema.click();
          await input.locator('[data-choice="yes"]').click();
          const webEntry = page.locator('#asistente-progresivo[data-state="url"]');
          await webEntry.waitFor();
          const website = webEntry.locator('input[type="url"]');
          const label = webEntry.locator('label[for="asistente-web-url"]');
          assert.equal(await label.count(), 0);
          assert.ok((await website.getAttribute('aria-label')).length > 2);
          assert.match(await website.getAttribute('placeholder'), /^https:\/\/www\./);
          assert.equal(await webEntry.locator('.asistente-web-aviso').count(), 0);
          assert.equal(await webEntry.locator('input[type="checkbox"]').count(), 0);
          for (const theme of ['day', 'night']) {
            if ((await page.locator('html').getAttribute('data-platform-theme')) !== theme)
              await tema.click();
            assert.ok(
              await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            );
            const rects = await webEntry.locator('.asistente-etapas li').evaluateAll((nodes) =>
              nodes.map((el) => ({
                width: el.getBoundingClientRect().width,
                scroll: el.scrollWidth,
                top: el.getBoundingClientRect().top,
              })),
            );
            assert.ok(
              rects.every((r) => r.scroll <= r.width + 1 && r.top === rects[0].top),
              JSON.stringify({ lang, width, theme, rects }),
            );
            const cb = await webEntry.locator('.asistente-web-continuar').boundingBox();
            const bb = await webEntry.locator('.asistente-entrada-atras').boundingBox();
            const sb = await webEntry.locator('.asistente-entrada-guardar').boundingBox();
            assert.ok(
              Math.abs(bb.y - sb.y) < 1 &&
                cb.width >= bb.width + sb.width &&
                cb.height >= 44 &&
                sb.height >= 44,
            );
            for (const action of await webEntry.locator('.acciones button').all()) {
              assert.equal(
                await action.evaluate((el) => getComputedStyle(el).textDecorationLine),
                'none',
              );
              assert.ok((await action.boundingBox()).height >= 44);
            }
            if (process.env.HEADER_CAPTURE_DIR && lang === 'es' && width === 360)
              await page.screenshot({
                path: process.env.HEADER_CAPTURE_DIR + '/alta-web-' + theme + '.png',
              });
          }
          await webEntry.locator('.asistente-entrada-atras').click();
          await input.waitFor();
          if ((await page.locator('html').getAttribute('data-platform-theme')) !== 'day')
            await tema.click();
        }
      }
      await picker.selectOption('en');
      const noWeb = page.getByRole('button', { name: 'I do not have a website', exact: true });
      const yesWeb = page.getByRole('button', { name: 'Yes, I have a website', exact: true });
      await picker.selectOption('es');
      await page.locator('[data-choice="yes"]').click();
      const entry = page.locator('#asistente-progresivo[data-state="url"]');
      const address = entry.getByRole('textbox', { name: 'Dirección web' });
      await address.fill('http://invalida');
      await entry.getByRole('button', { name: 'Continuar', exact: true }).click();
      assert.equal(await address.getAttribute('aria-invalid'), 'true');
      assert.ok(await address.evaluate((el) => document.activeElement === el));
      await entry.locator('#campo-error').waitFor({ state: 'attached' });
      assert.equal(await entry.locator('#campo-error').isVisible(), false);
      assert.equal(
        await page.locator('#mensaje[data-platform-toast-tone=error]').isVisible(),
        true,
      );
      await address.fill('https://fixture.example/menu');
      assert.equal(await entry.locator('#campo-error').count(), 0);
      await entry.locator('.asistente-entrada-guardar').click();
      await entry.locator('#draft-save-status').filter({ hasText: 'Sincronizado' }).waitFor();
      await tema.click();
      assert.equal(await entry.locator('#draft-save-status').textContent(), 'Sincronizado');
      assert.equal(await address.inputValue(), 'https://fixture.example/menu');
      await entry.getByRole('button', { name: 'Continuar', exact: true }).click();
      await page.locator('#asistente-progresivo[data-state="source"]').waitFor();
      await page
        .locator('#asistente-progresivo[data-state="source"] .asistente-entrada-atras')
        .click();
      assert.equal(await address.inputValue(), 'https://fixture.example/menu');
      await address.fill('');
      await entry.locator('.asistente-entrada-atras').click();
      await tema.click();
      await picker.selectOption('en');
      const neutral = await noWeb.evaluate((el) => getComputedStyle(el).backgroundColor);
      assert.equal(await yesWeb.evaluate((el) => getComputedStyle(el).backgroundColor), neutral);
      const touch = await noWeb.boundingBox();
      await page.mouse.move(touch.x + touch.width / 2, touch.y + touch.height / 2);
      await page.mouse.down();
      assert.equal(
        await noWeb.evaluate((el) => getComputedStyle(el).backgroundColor),
        'rgb(220, 231, 207)',
      );
      assert.equal(await yesWeb.evaluate((el) => getComputedStyle(el).backgroundColor), neutral);
      await page.mouse.up();
      const sourceCards = page.locator(
        '#asistente-progresivo[data-state="source"] .asistente-choice',
      );
      const filesCard = sourceCards.filter({ hasText: 'Add files' });
      const filesBox = await filesCard.boundingBox();
      const sourceNeutral = await filesCard.evaluate((el) => getComputedStyle(el).backgroundColor);
      await page.mouse.move(filesBox.x + filesBox.width / 2, filesBox.y + filesBox.height / 2);
      await page.mouse.down();
      assert.equal(
        await filesCard.evaluate((el) => getComputedStyle(el).backgroundColor),
        'rgb(220, 231, 207)',
      );
      assert.equal(
        await sourceCards
          .filter({ hasText: 'Paste text' })
          .evaluate((el) => getComputedStyle(el).backgroundColor),
        sourceNeutral,
      );
      await page.mouse.up();
      const filesEntry = page.locator('#asistente-progresivo[data-state="files"]');
      const pickerButton = filesEntry.locator('.asistente-upload-select');
      const fileInput = filesEntry.locator('input[type=file]');
      const analyzeFiles = filesEntry.locator('.asistente-web-continuar');
      await pickerButton.waitFor();
      await fileInput.setInputFiles({
        name: 'invalid.exe',
        mimeType: 'application/octet-stream',
        buffer: Buffer.from('test'),
      });
      assert.equal(await pickerButton.getAttribute('aria-invalid'), 'true');
      assert.ok(await pickerButton.evaluate((el) => el === document.activeElement));
      assert.ok(await analyzeFiles.isDisabled());
      await fileInput.setInputFiles(
        Array.from({ length: 6 }, (_, i) => ({
          name: 'f' + i + '.txt',
          mimeType: 'text/plain',
          buffer: Buffer.from('test'),
        })),
      );
      assert.ok(await analyzeFiles.isDisabled());
      await fileInput.setInputFiles({
        name: 'oversize.txt',
        mimeType: 'text/plain',
        buffer: Buffer.alloc(10 * 1024 * 1024 + 1),
      });
      assert.ok(await analyzeFiles.isDisabled());
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), pickerButton.click()]);
      await chooser.setFiles({
        name: 'menu.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Agua - 2,50 €'),
      });
      await filesEntry.getByText('menu.txt', { exact: true }).waitFor();
      assert.ok(await analyzeFiles.isEnabled());
      await atras.click();
      await page.locator('[data-choice="files"]').click();
      assert.ok(await analyzeFiles.isEnabled());
      await filesEntry.getByRole('button', { name: '× menu.txt' }).click();
      assert.ok(await analyzeFiles.isDisabled());
      const data = await page.evaluateHandle(() => {
        const transfer = new DataTransfer();
        transfer.items.add(new File(['Té - 3,00 €'], 'menu-drop.txt', { type: 'text/plain' }));
        return transfer;
      });
      await filesEntry
        .locator('.asistente-upload-zone')
        .dispatchEvent('drop', { dataTransfer: data });
      await filesEntry.getByText('menu-drop.txt', { exact: true }).waitFor();
      assert.ok(await analyzeFiles.isEnabled());
      await filesEntry.getByRole('button', { name: '× menu-drop.txt' }).click();
      assert.ok(await analyzeFiles.isDisabled());
      await atras.click();
      await page.getByRole('button', { name: 'Paste text', exact: true }).click();
      await page
        .getByRole('textbox', { name: 'Your menu text' })
        .fill(
          'Nombre: Bar de prueba\nTipo: Bar / cocteleria\n# Bebidas\nAgua - 2,50 \u20ac - Sin gas',
        );
      await page
        .locator('#asistente-progresivo[data-state="text"] .asistente-entrada-guardar')
        .click();
      await page
        .locator('#asistente-progresivo[data-state="text"] #draft-save-status')
        .filter({ hasText: 'Synced' })
        .waitFor();
      const pathname = page.url();
      await atras.click();
      await page
        .getByRole('heading', { name: 'How would you like to provide your menu?' })
        .waitFor();
      assert.equal(page.url(), pathname);
      await page.getByRole('button', { name: 'Paste text', exact: true }).click();
      assert.match(
        await page.getByRole('textbox', { name: 'Your menu text' }).inputValue(),
        /Agua/,
      );
      await tema.click();
      assert.equal(await tema.getAttribute('aria-pressed'), 'false');
      assert.equal(await tema.locator('span').textContent(), '\u{1f319}');
      assert.match(await page.locator('body').getAttribute('class'), /asistente-noche/);
      assert.match(
        await page.getByRole('textbox', { name: 'Your menu text' }).inputValue(),
        /Agua/,
      );
      await page.setViewportSize({ width: 360, height: 800 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const control = await tema.boundingBox();
      assert.ok(control.width >= 44 && control.height >= 44);
      if (process.env.HEADER_CAPTURE_DIR)
        await page.screenshot({ path: process.env.HEADER_CAPTURE_DIR + '/alta-header-movil.png' });
      await picker.selectOption('es');
      await page.getByRole('button', { name: 'Analizar mi carta' }).click();
      await page.getByRole('heading', { name: 'Esto es lo que tenemos' }).waitFor();
      const summary = page.locator('#asistente-progresivo[data-state="summary"]');
      const stats = summary.locator('.asistente-summary-stat');
      assert.equal(await stats.count(), 6);
      assert.equal(
        await summary.locator('[data-stat=products] .asistente-summary-value').textContent(),
        '1',
      );
      assert.equal(
        await summary.locator('[data-stat=prices] .asistente-summary-value').textContent(),
        '1 de 1',
      );
      assert.equal(
        await summary.locator('[data-stat=shop] .asistente-summary-value').textContent(),
        'Bar de prueba',
      );
      assert.ok(
        await summary
          .locator('[data-stat=address]')
          .evaluate((el) => el.classList.contains('asistente-summary-pending')),
      );
      assert.equal(
        await summary.locator('.asistente-summary-unpublished').textContent(),
        'Sin publicar',
      );
      await summary.locator('.asistente-entrada-guardar').click();
      await summary.locator('#draft-save-status').filter({ hasText: 'Sincronizado' }).waitFor();
      for (const [lang, heading] of [
        ['es', 'Esto es lo que tenemos'],
        ['ca', 'Això és el que tenim'],
        ['en', 'Here is what we have'],
        ['fr', 'Voici ce que nous avons'],
        ['de', 'Das haben wir erfasst'],
        ['nl', 'Dit hebben we gevonden'],
      ]) {
        await picker.selectOption(lang);
        assert.equal(await summary.locator('h1').textContent(), heading);
        const review = summary.locator('.asistente-web-continuar');
        const reviewHelp = summary.locator('#asistente-summary-review-help');
        assert.equal(
          await review.getAttribute('aria-describedby'),
          'asistente-summary-review-help',
        );
        assert.equal(await reviewHelp.getAttribute('role'), 'tooltip');
        assert.equal(await summary.locator('.asistente-entrada-ayuda').count(), 0);
        await page.setViewportSize({ width: 1280, height: 720 });
        await page.mouse.move(5, 5);
        assert.equal(await reviewHelp.isVisible(), false);
        await review.hover();
        assert.equal(await reviewHelp.isVisible(), true);
        assert.ok((await reviewHelp.textContent()).trim().length > 20);
        await page.mouse.move(5, 5);
        assert.equal(await reviewHelp.isVisible(), false);
        await review.focus();
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Tab');
        assert.equal(await reviewHelp.isVisible(), true);
        await review.blur();

        for (const width of [320, 360, 1280]) {
          await page.setViewportSize({ width, height: 900 });
          for (const theme of ['day', 'night']) {
            if ((await page.locator('html').getAttribute('data-platform-theme')) !== theme)
              await tema.click();
            assert.ok(
              await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            );
            const positions = await stats.evaluateAll((nodes) =>
              nodes.map((n) => ({
                left: n.getBoundingClientRect().left,
                top: n.getBoundingClientRect().top,
                width: n.getBoundingClientRect().width,
                scroll: n.scrollWidth,
              })),
            );
            assert.ok(
              positions.every((r) => r.scroll <= r.width + 1),
              JSON.stringify({ lang, width, theme, positions }),
            );
            assert.equal(positions[0].top, positions[1].top);
            assert.ok(positions[0].left < positions[1].left);
            for (const action of await summary.locator('.acciones button').all()) {
              assert.equal(
                await action.evaluate((el) => getComputedStyle(el).textDecorationLine),
                'none',
              );
              assert.ok((await action.boundingBox()).height >= 44);
            }
            if (process.env.HEADER_CAPTURE_DIR && lang === 'es' && width === 360)
              await page.screenshot({
                path: process.env.HEADER_CAPTURE_DIR + '/alta-resumen-' + theme + '.png',
                fullPage: true,
              });
          }
        }
      }
      await picker.selectOption('es');
      if ((await page.locator('body').getAttribute('class')).includes('asistente-noche') === false)
        await tema.click();
      await page.getByRole('button', { name: 'Revisar datos' }).click();
      await page.getByRole('button', { name: 'Confirmar categor\u00eda' }).click();
      await atras.click();
      await page.getByRole('heading', { name: 'Tipo de comercio propuesto' }).waitFor();
      await atras.click();
      await page.getByRole('heading', { name: 'Esto es lo que tenemos' }).waitFor();
      assert.equal(page.url(), pathname);
      await page.setViewportSize({ width: 1280, height: 900 });
      if (process.env.HEADER_CAPTURE_DIR)
        await page.screenshot({
          path: process.env.HEADER_CAPTURE_DIR + '/alta-header-desktop.png',
        });
      await atras.click();
      assert.match(
        await page.getByRole('textbox', { name: 'Texto de tu carta' }).inputValue(),
        /Agua/,
      );
      await atras.click();
      await page.getByRole('button', { name: 'Introducir a mano', exact: true }).click();
      await page.getByRole('heading', { name: 'Tipo de comercio', exact: true }).waitFor();
      assert.equal(await summary.count(), 0);
      await page.locator('.asistente-category-back').click();
      await page.locator('#asistente-progresivo[data-state=source]').waitFor();
      await page.locator('[data-choice="text"]').click();
      await page.locator('#asistente-menu-text').fill('');
      await page
        .locator('#asistente-progresivo[data-state="text"] .asistente-web-alternativa')
        .click();
      await filesEntry.locator('input[type=file]').setInputFiles({
        name: 'carta-prueba.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Nombre: Cafetería de prueba\n# Bebidas\nTé - 3,00 €'),
      });
      await analyzeFiles.click();
      await summary.waitFor();
      assert.equal(
        await summary.locator('[data-stat=products] .asistente-summary-value').textContent(),
        '1',
      );
      assert.equal(
        await summary.locator('[data-stat=prices] .asistente-summary-value').textContent(),
        '1 de 1',
      );
      await page.goto(origin + '/mis-tiendas/nueva/importar');
      await page.locator('.asistente-atras').waitFor();
      assert.equal(await page.locator('#theme').count(), 1);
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
