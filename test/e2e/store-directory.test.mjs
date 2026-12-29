import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';
test(
  'entrada y listados: 360px, filtros, geolocalización, paginación y dos modos',
  { timeout: 90_000 },
  async () => {
    const { request, raw, env } = setup();
    env.STORE_CREATOR_EMAIL = 'admin@example.com';
    let browser;
    try {
      for (let i = 0; i < 12; i++) {
        raw
          .prepare('INSERT INTO stores(slug,name) VALUES (?,?)')
          .run('demo-' + i, 'Tienda ' + String(i).padStart(2, '0'));
        raw
          .prepare(
            'INSERT INTO store_operating_settings(store_slug,address,latitude,longitude,home_delivery,radius_km,directory_category,directory_locality) VALUES (?,?,?,?,?,?,?,?)',
          )
          .run(
            'demo-' + i,
            'Centro privado',
            i === 10 ? 41.57 : 41.16 + i * 0.009,
            1.11,
            i === 10 ? 1 : 0,
            i === 10 ? 60 : 3,
            i % 2 ? 'Ropa' : 'Cafeterías',
            'Reus 43201',
          );
      }
      raw
        .prepare(
          'INSERT INTO customer_orders(id,store_slug,customer_subject,created_at,total_cents) VALUES (?,?,?,?,?)',
        )
        .run('test-directory-order', 'noctiva', 'fixture', 900_000, 450);
      const login = async (subject, email, customer = false) => {
        const start = await request('/auth/google' + (customer ? '?modo=cliente' : ''));
        const response = await request(
          '/auth/google/callback?code=fixture&state=' +
            new URL(start.headers.get('Location')).searchParams.get('state'),
          { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
          1_000_000,
          async () => ({ subject, email }),
        );
        return response.headers.getSetCookie().at(-1).split(';')[0];
      };
      const customer = await login('directory-customer', 'client@example.com', true),
        admin = await login('directory-admin', 'admin@example.com'),
        merchant = await login('directory-owner', owner);
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const context = await browser.newContext({
        locale: 'es-ES',
        viewport: { width: 360, height: 800 },
        colorScheme: 'dark',
        reducedMotion: 'reduce',
        geolocation: { latitude: 41.1489, longitude: 1.1117 },
        permissions: ['geolocation'],
      });
      const page = await context.newPage();
      page.setDefaultTimeout(12_000);
      let cookie = '';
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.route('**/*', async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        const headers = { ...req.headers(), cookie };
        if (req.method() === 'POST') headers.origin = origin;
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
      const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
      await page.goto(origin + '/');
      await page.getByText('Soy cliente', { exact: true }).waitFor();
      assert.ok(await fits());
      await page.getByText('Soy una tienda', { exact: true }).waitFor();
      await page
        .getByRole('heading', { name: 'Pedir en tus tiendas favoritas', exact: true })
        .waitFor();
      assert.equal(await page.locator('.entry-logo svg rect').getAttribute('fill'), '#C7B4F1');
      assert.equal(
        await page.getByRole('link', { name: /Alta de tienda con IA/ }).getAttribute('href'),
        '/mis-tiendas/nueva/importar',
      );
      const boxes = async () =>
        Promise.all((await page.locator('.entry-card').all()).map((card) => card.boundingBox()));
      let [left, right] = await boxes();
      assert.ok(left && right && left.y < right.y);
      if (process.env.ENTRY_CAPTURE_DIR)
        await page.screenshot({
          path: process.env.ENTRY_CAPTURE_DIR + '/portada-movil.png',
          fullPage: true,
        });
      await page.setViewportSize({ width: 1920, height: 1072 });
      [left, right] = await boxes();
      assert.ok(left && right && Math.abs(left.y - right.y) < 2 && left.x + left.width < right.x);
      assert.ok(Math.abs(left.height - right.height) < 2 && (await fits()));
      const top = await page.getByRole('banner').boundingBox();
      assert.ok(top && top.y + top.height < left.y);
      if (process.env.ENTRY_CAPTURE_DIR)
        await page.screenshot({
          path: process.env.ENTRY_CAPTURE_DIR + '/portada-escritorio.png',
          fullPage: true,
        });
      await page.emulateMedia({ colorScheme: 'light' });
      assert.ok(await fits());
      if (process.env.ENTRY_CAPTURE_DIR)
        await page.screenshot({
          path: process.env.ENTRY_CAPTURE_DIR + '/portada-clara.png',
          fullPage: true,
        });
      await page.emulateMedia({ colorScheme: 'dark' });
      await page.goto(origin + '/?sesion=finalizada');
      for (const viewport of [
        { width: 1900, height: 905 },
        { width: 1728, height: 810 },
        { width: 1366, height: 650 },
      ]) {
        await page.setViewportSize(viewport);
        const intro = await page.locator('.entry-intro').evaluate((el) => {
          const title = el.querySelector('h1'),
            lead = document.createRange(),
            first = title.firstChild;
          lead.setStart(first, 0);
          lead.setEnd(first, 1);
          return {
            start: lead.getBoundingClientRect().top,
            last: title.querySelector('em').getBoundingClientRect().top,
            label: el.querySelector('.entry-eyebrow').getBoundingClientRect().right,
            subtitle: el.querySelector('p').getBoundingClientRect().left,
            subtitleCenter:
              el.querySelector('p').getBoundingClientRect().width / 2 +
              el.querySelector('p').getBoundingClientRect().left,
          };
        });
        assert.ok(
          Math.abs(intro.start - intro.last) < 12,
          'El título va en una línea: ' + JSON.stringify(intro),
        );
        assert.ok(intro.label < intro.subtitleCenter);
        const signup = await page.locator('.entry-onboarding').boundingBox();
        assert.ok(
          signup && signup.y + signup.height <= viewport.height,
          'Alta con IA visible sin bajar: ' + JSON.stringify({ signup, viewport }),
        );
        assert.ok(await fits());
        if (process.env.ENTRY_CAPTURE_DIR && viewport.height === 905)
          await page.screenshot({ path: process.env.ENTRY_CAPTURE_DIR + '/portada-compacta.png' });
      }
      await page.setViewportSize({ width: 360, height: 800 });
      cookie = customer;
      await page.goto(origin + '/comprar');
      await page.locator('[data-directory-ready]').waitFor();
      assert.ok(await fits());
      await page.getByRole('heading', { name: 'Tiendas cerca de ti', exact: true }).waitFor();
      assert.equal(await page.locator('[data-directory-category]').inputValue(), '@favoritas');
      assert.equal(await page.locator('[data-directory-store]:visible').count(), 0);
      await page.getByText('Todavía no tienes favoritas.', { exact: false }).waitFor();
      assert.equal(await page.getByRole('slider').getAttribute('aria-valuetext'), '0,5 km');
      const [rangeBox, panelBox] = await Promise.all([
        page.getByRole('slider').boundingBox(),
        page.locator('.cd-radius').boundingBox(),
      ]);
      assert.ok(rangeBox && panelBox && rangeBox.width >= panelBox.width - 24);
      const searchClient = page.getByLabel('Buscar por nombre'),
        customerStores = page.locator('[data-directory-store]:visible');
      if (process.env.CUSTOMER_DIRECTORY_CAPTURE) {
        await page
          .locator('.cd-photo img:visible')
          .evaluateAll((imgs) => Promise.all(imgs.map((img) => img.decode().catch(() => {}))));
        await page.screenshot({
          path: process.env.CUSTOMER_DIRECTORY_CAPTURE + '-360.png',
          fullPage: false,
        });
      }
      await page.getByRole('button', { name: 'Cafeter\u00edas', exact: true }).click();
      assert.equal(await customerStores.count(), 6);
      await searchClient.fill('Tienda 00');
      assert.equal(await customerStores.count(), 1);
      await page.getByRole('button', { name: 'Borrar b\u00fasqueda' }).click();
      assert.equal(await customerStores.count(), 6);
      await page.getByRole('button', { name: 'Favorita: Tienda 00', exact: true }).click();
      await page.getByRole('button', { name: 'Favoritas', exact: true }).click();
      assert.equal(await customerStores.count(), 1);
      assert.equal(
        await page
          .getByRole('button', { name: 'Favorita: Tienda 00', exact: true })
          .getAttribute('aria-pressed'),
        'true',
      );
      await page.reload();
      await page.locator('[data-directory-ready]').waitFor();
      assert.equal(await page.locator('[data-directory-category]').inputValue(), '@favoritas');
      assert.equal(await customerStores.count(), 1);
      await page.getByRole('button', { name: 'Cafeter\u00edas', exact: true }).click();
      await page.getByRole('slider').press('ArrowLeft');
      await page
        .locator('.cd-notice')
        .getByText(/No hay tiendas a 0 km/)
        .waitFor();
      assert.equal(await customerStores.count(), 0);
      assert.equal(await page.locator('[data-directory-geo-status]').textContent(), '');
      await page.locator('[data-directory-radius]').evaluate((e) => {
        e.value = '5';
        e.dispatchEvent(new Event('input', { bubbles: true }));
      });
      assert.ok((await customerStores.count()) > 1);
      assert.equal(await page.locator('[data-directory-store="demo-10"]').isVisible(), false);
      await page.getByRole('slider').press('End');
      assert.equal(await page.getByRole('slider').getAttribute('aria-valuetext'), '50 km');
      assert.equal(await page.locator('[data-directory-store="demo-10"]').isVisible(), true);
      await page.locator('.cd-locality summary').click();
      const cityField = page.getByLabel('Ciudad o código postal');
      assert.equal(await cityField.evaluate((e) => document.activeElement === e), true);
      const cityColors = await cityField.evaluate((e) => {
        const css = getComputedStyle(e);
        return [css.color, css.backgroundColor];
      });
      assert.deepEqual(cityColors, ['rgb(37, 26, 53)', 'rgb(255, 251, 243)']);
      await cityField.fill('Tarragona');
      await cityField.press('Enter');
      await page.waitForFunction(
        () => document.querySelector('[data-directory-location-label]').textContent === 'Tarragona',
      );
      const distanceFromTarragona = await page
        .locator('[data-directory-store="demo-0"] [data-distance]')
        .textContent();
      assert.ok(parseFloat(distanceFromTarragona.replace(',', '.')) > 10);
      await page.locator('[data-directory-radius]').evaluate((e) => {
        e.value = '3';
        e.dispatchEvent(new Event('input', { bubbles: true }));
      });
      assert.equal(await customerStores.count(), 0);
      await page.locator('[data-directory-radius]').evaluate((e) => {
        e.value = '7';
        e.dispatchEvent(new Event('input', { bubbles: true }));
      });
      assert.equal(await page.locator('[data-directory-store="demo-0"]').isVisible(), true);
      assert.ok(await fits());
      assert.ok(await page.locator('.cd-dock').isVisible());
      assert.equal(await page.locator('.cd-desktop-account').isVisible(), false);
      await page.setViewportSize({ width: 1366, height: 900 });
      assert.ok(await fits());
      assert.deepEqual(await page.locator('[data-radius-tick]:visible').allTextContents(), [
        '0',
        '1',
        '5',
        '15',
        '25',
        '35',
        '50',
      ]);
      assert.equal(await page.locator('.cd-dock').isVisible(), false);
      assert.ok(await page.locator('.cd-desktop-account').isVisible());
      assert.equal(await page.locator('.cd-chips').isVisible(), false);
      assert.equal(await page.locator('.cd-notice').isVisible(), false);
      const locationSummary = page.locator('.cd-locality summary');
      await locationSummary.click();
      assert.equal(await cityField.evaluate((e) => document.activeElement === e), true);
      await locationSummary.click();
      assert.equal(await cityField.isVisible(), false);
      await locationSummary.press('Enter');
      assert.equal(await cityField.evaluate((e) => document.activeElement === e), true);
      await locationSummary.click();
      const categoryDesktop = page.getByRole('combobox', { name: 'Categoría', exact: true });
      assert.deepEqual(
        await categoryDesktop
          .locator('option')
          .evaluateAll((options) => options.slice(0, 2).map((o) => o.textContent)),
        ['Todas', 'Favoritas'],
      );
      assert.equal(await categoryDesktop.inputValue(), 'Cafeterías');
      for (const viewport of [
        { width: 740, height: 800 },
        { width: 1366, height: 900 },
        { width: 1920, height: 1010 },
      ]) {
        await page.setViewportSize(viewport);
        assert.ok(await fits());
        const title = await page.locator('.cd-head').boundingBox();
        for (const field of [
          searchClient,
          page.locator('.cd-geo'),
          page.locator('.cd-radius'),
          categoryDesktop,
        ]) {
          const position = await field.boundingBox();
          assert.ok(
            title && position && title.x + title.width < position.x,
            'Filtros a la derecha del título',
          );
        }
      }
      assert.equal(await categoryDesktop.locator('option[value="Ropa"]').count(), 0);
      await categoryDesktop.selectOption('');
      assert.ok(
        (
          await customerStores.evaluateAll((nodes) => nodes.map((node) => node.dataset.category))
        ).includes('Ropa'),
      );
      await categoryDesktop.selectOption('@favoritas');
      assert.equal(await customerStores.count(), 1);
      await categoryDesktop.selectOption('Cafeterías');
      await page.setViewportSize({ width: 1366, height: 900 });
      const [leftCard, rightCard] = await customerStores.evaluateAll((nodes) =>
        nodes.slice(0, 2).map((node) => {
          const r = node.getBoundingClientRect();
          return [r.x, r.y];
        }),
      );
      assert.ok(rightCard[0] > leftCard[0] && Math.abs(rightCard[1] - leftCard[1]) < 2);
      await page.reload();
      await page.locator('[data-directory-ready]').waitFor();
      await categoryDesktop.selectOption('');
      const pager = page.getByRole('navigation', { name: 'Páginas de tiendas' });
      assert.equal(await customerStores.count(), 6);
      assert.match(
        await page.locator('.cd-pagination [data-directory-count]').innerText(),
        /Mostrando 6 de 13 tiendas/,
      );
      const customerGrid = async () =>
        customerStores.evaluateAll((nodes) =>
          nodes.map((node) => {
            const r = node.getBoundingClientRect();
            return [Math.round(r.x), Math.round(r.y)];
          }),
        );
      for (const viewport of [
        { width: 1366, height: 900 },
        { width: 1897, height: 950 },
      ]) {
        await page.setViewportSize(viewport);
        assert.ok(await fits());
        const shell = await page.locator('main.client-shell').boundingBox();
        assert.ok(
          shell && shell.width >= viewport.width * 0.85,
          'El listado aprovecha el ancho de escritorio: ' + JSON.stringify(shell),
        );
        assert.equal(
          await page.locator('.cd-pagination [data-directory-count].platform-toast').count(),
          0,
        );
        const cells = await customerGrid();
        assert.equal(new Set(cells.map(([x]) => x)).size, 3);
        assert.equal(new Set(cells.map(([, y]) => y)).size, 2);
        assert.ok(cells.slice(0, 3).every(([, y]) => y === cells[0][1]));
        const controls = await Promise.all(
          [searchClient, categoryDesktop, page.locator('.cd-geo'), page.getByRole('slider')].map(
            (el) => el.boundingBox(),
          ),
        );
        assert.ok(controls[0].x < controls[1].x && controls[1].x < controls[2].x);
        assert.ok(
          Math.abs(controls[0].y - controls[2].y) < 4 &&
            controls[3].y > controls[2].y + controls[2].height,
        );
        if (process.env.CUSTOMER_DIRECTORY_CAPTURE) {
          await page
            .locator('.cd-photo img:visible')
            .evaluateAll((imgs) => Promise.all(imgs.map((img) => img.decode().catch(() => {}))));
          await page.screenshot({
            path: process.env.CUSTOMER_DIRECTORY_CAPTURE + '-' + viewport.width + '.png',
          });
        }
      }
      const ids = () =>
        customerStores.evaluateAll((nodes) => nodes.map((el) => el.dataset.directoryStore));
      const firstPage = await ids();
      await pager.getByRole('button', { name: 'Siguiente' }).click();
      assert.equal(await customerStores.count(), 6);
      assert.ok((await ids()).every((id) => !firstPage.includes(id)));
      await pager.getByRole('button', { name: 'Siguiente' }).click();
      assert.equal(await customerStores.count(), 1);
      assert.ok(await pager.getByRole('button', { name: 'Siguiente' }).isDisabled());
      await searchClient.fill('Tienda 00');
      assert.deepEqual(await ids(), ['demo-0']);
      assert.equal(await pager.isVisible(), false);
      await searchClient.fill('');
      assert.deepEqual(await ids(), firstPage);
      await page.setViewportSize({ width: 360, height: 800 });
      await customerStores.nth(12).waitFor();
      assert.equal(await customerStores.count(), 13);
      assert.equal(await pager.isVisible(), false);
      await page.setViewportSize({ width: 1366, height: 900 });
      await customerStores.nth(6).waitFor({ state: 'hidden' });
      assert.equal(await customerStores.count(), 6);
      await page.locator('.cd-desktop-account summary').click();
      assert.ok(await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).isVisible());
      await page.getByRole('link', { name: 'Mis pedidos', exact: true }).click();
      await page.getByRole('heading', { name: 'Mis pedidos', exact: true }).waitFor();
      await page.getByText('Todav\u00eda no has hecho ning\u00fan pedido.').waitFor();
      await page.setViewportSize({ width: 360, height: 800 });
      cookie = admin;
      await page.goto(origin + '/');
      const entry = page.getByRole('link', { name: /Entrar a mis tiendas/ });
      await entry.click();
      await page.waitForURL(origin + '/mis-tiendas');
      await page.goBack();
      await page.waitForURL(origin + '/');
      await entry.waitFor();
      await entry.click();
      await page.waitForURL(origin + '/mis-tiendas');
      await page.getByRole('link', { name: 'Pide-Paga, inicio' }).click();
      await page.waitForURL(origin + '/');
      await entry.waitFor();
      await entry.click();
      await page.waitForURL(origin + '/mis-tiendas');
      await page.locator('[data-directory-ready]').waitFor();
      const visible = page.locator('[data-directory-store]:visible');
      assert.equal(await visible.count(), 4);
      assert.ok(await fits());
      assert.match(
        await page.locator('[data-directory-count]').innerText(),
        /Mostrando 4 de 13 tiendas/,
      );
      const noctiva = page.locator('[data-directory-store="noctiva"]');
      assert.match(await noctiva.locator('.ml-orders').innerText(), /1 pedido/);
      await page.getByRole('button', { name: 'Siguiente' }).click();
      assert.equal(await visible.count(), 4);
      const search = page.getByLabel('Buscar por nombre');
      await search.pressSequentially('NOCT');
      assert.equal(await visible.count(), 1);
      assert.equal(await visible.first().getAttribute('data-directory-store'), 'noctiva');
      assert.equal(
        await page.getByRole('button', { name: '1', exact: true }).getAttribute('aria-current'),
        'page',
      );
      await search.fill('12 quimeras');
      await page.getByText('No hay tiendas que coincidan.').waitFor();
      assert.equal(await visible.count(), 0);
      await search.fill('11 TIENDA');
      assert.equal(await visible.first().getAttribute('data-directory-store'), 'demo-11');
      await search.fill('');
      assert.equal(await visible.count(), 4);
      await page.getByRole('button', { name: 'Siguiente' }).click();
      await page.getByRole('button', { name: 'Siguiente' }).click();
      await page.getByRole('button', { name: 'Siguiente' }).click();
      assert.equal(await visible.count(), 1);
      await page.getByRole('button', { name: 'Anterior' }).click();
      await page.getByRole('button', { name: '1', exact: true }).click();
      await page.setViewportSize({ width: 1920, height: 1010 });
      assert.ok(await fits());
      assert.ok(await page.locator('.ml-columns').isVisible());
      const [cityA, cityB] = await page
        .locator('.ml-row:visible .ml-city')
        .evaluateAll((nodes) => nodes.slice(0, 2).map((node) => node.getBoundingClientRect().x));
      assert.equal(cityA, cityB);
      if (process.env.MERCHANT_DIRECTORY_CAPTURE)
        await page.screenshot({ path: process.env.MERCHANT_DIRECTORY_CAPTURE });
      await noctiva.locator('.ml-more summary').click();
      assert.equal(
        await noctiva.getByRole('link', { name: 'Ver carta de NOCTIVA' }).getAttribute('href'),
        '/comprar/noctiva',
      );
      assert.equal(
        await noctiva.getByRole('link', { name: 'Entrar en NOCTIVA' }).getAttribute('href'),
        '/tiendas/noctiva',
      );
      assert.equal(
        await page.getByLabel('Categor\u00eda').locator('option[value="Ropa"]').count(),
        0,
      );
      await page.getByLabel('Categor\u00eda').selectOption('Cafeter\u00edas');
      assert.equal(await page.locator('[data-directory-store]:visible').count(), 4);
      await page.emulateMedia({ colorScheme: 'light' });
      await page.setViewportSize({ width: 1280, height: 800 });
      assert.ok(await fits());
      cookie = merchant;
      await page.goto(origin + '/mis-tiendas');
      assert.equal(await page.locator('[data-directory-query]').count(), 1);
      assert.equal(await page.locator('[data-directory-store]').count(), 1);
      await page.setViewportSize({ width: 360, height: 800 });
      await page.goto(origin + '/tiendas/noctiva?vista=ajustes');
      await page.locator('[data-settings-fold="4"] summary').click();
      assert.ok(await fits());
      assert.match(
        await page.locator('[data-time-24h]').first().getAttribute('placeholder'),
        /HH:MM/,
      );
      await page.locator('[data-settings-fold="5"] > summary').click();
      const editor = page.locator('[data-appearance-editor]');
      await editor.getByRole('heading', { name: 'Colores', exact: true }).waitFor();
      assert.equal(await editor.locator('[data-palette-text]:visible').count(), 20);
      const background = editor.locator('[data-palette-text=bg]');
      assert.equal(await background.inputValue(), '#1B1226');
      await editor.getByRole('button', { name: 'Modo claro' }).click();
      assert.equal(await background.inputValue(), '#FFFDF9');
      await page.locator('.appearance-identity').waitFor({ state: 'visible' });
      assert.ok(await fits());
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
