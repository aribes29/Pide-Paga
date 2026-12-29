import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { once } from 'node:events';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'plantillas: pin, desplazamiento, texto, guardado y copia nueva',
  { timeout: 60000 },
  async () => {
    const { request, raw, env } = setup();
    env.STORE_CREATOR_EMAIL = owner;
    env.CLOUDFLARE_WHISPER_FREE_VERIFIED = '1';
    env.CLOUDFLARE_WHISPER_ACCOUNT_ID = 'a'.repeat(32);
    env.CLOUDFLARE_WHISPER_TOKEN = 'synthetic_whisper_token_123456';
    const originalFetch = globalThis.fetch;
    let providerCalls = 0;
    globalThis.fetch = async (url, options) => {
      if (new URL(url).origin === 'https://api.cloudflare.com') {
        providerCalls++;
        assert.match(String(url), /whisper-large-v3-turbo$/);
        const wav = Buffer.from(JSON.parse(options.body).audio, 'base64');
        assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
        assert.equal(wav.readUInt32LE(24), 16000);
        return Response.json({ success: true, result: { text: 'El importe debe ser positivo.' } });
      }
      return originalFetch(url, options);
    };
    const now = Date.now();
    let browser, server;
    let customerMode = false;
    try {
      const first = await request('/auth/google', {}, now);
      const signed = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(first.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: first.headers.getSetCookie()[0].split(';')[0] } },
        now,
        async () => ({ subject: 'design-admin', email: owner }),
      );
      const cookie = signed.headers
        .getSetCookie()
        .find((c) => c.startsWith('__Host-noctiva-merchant='))
        .split(';')[0];
      const customerStart = await request('/auth/google?modo=cliente', {}, now);
      const customerSigned = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(customerStart.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: customerStart.headers.getSetCookie()[0].split(';')[0] } },
        now,
        async () => ({ subject: 'design-customer', email: 'design-customer@example.com' }),
      );
      const customerCookie = customerSigned.headers.getSetCookie().at(-1).split(';')[0];
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
        args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
      });
      const page = await browser.newPage({
        viewport: { width: 1280, height: 800 },
        locale: 'es-ES',
        reducedMotion: 'reduce',
      });
      const errors = [];
      page.on('pageerror', (err) => errors.push(String(err)));

      server = createServer(async (req, res) => {
        try {
          const url = new URL(req.url, origin),
            chunks = [];
          for await (const c of req) chunks.push(c);
          const headers = new Headers({
            Cookie: customerMode ? customerCookie : cookie,
          });
          for (const name of ['Content-Type', 'Sec-Fetch-Site', 'X-Voice-Consent'])
            if (req.headers[name.toLowerCase()]) headers.set(name, req.headers[name.toLowerCase()]);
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
          console.error('Fixture request failed', error);
          res.writeHead(500).end('Fixture request failed');
        }
      });
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      const base = 'http://127.0.0.1:' + server.address().port;
      await page.context().grantPermissions(['microphone'], { origin: base });
      await page.goto(base + '/mis-tiendas/plantillas');
      const picker = page.locator('header [data-language-picker]').first();
      await picker.selectOption('en');
      await page.getByRole('heading', { name: 'My templates' }).waitFor();
      assert.equal(await page.locator('.ml-brand').count(), 1);
      assert.equal(await page.locator('.ml-template-card:visible').count(), 4);
      assert.match(
        await page.locator('[data-directory-count]').innerText(),
        /Showing 4 of 8 templates/,
      );
      await page.getByRole('button', { name: 'Next' }).click();
      assert.equal(await page.locator('.ml-template-card:visible').count(), 4);
      await page.setViewportSize({ width: 360, height: 800 });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
      await page.locator('[data-directory-query]').fill('NOCTIVA');
      assert.equal(await page.locator('.ml-template-card:visible').count(), 1);
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.getByRole('link', { name: /NOCTIVA.*Ice cream/ }).click();
      await page.getByRole('button', { name: 'Unpin design' }).waitFor();
      await picker.selectOption('es');
      await page.getByRole('button', { name: 'Desanclar diseño' }).waitFor();
      const pin = page.getByRole('button', { name: 'Desanclar diseño' });
      assert.equal(await pin.getAttribute('aria-pressed'), 'true');
      await pin.click();
      await page.locator('[data-toolbox-toggle]').click();
      for (const type of [
        'button',
        'text',
        'input',
        'image',
        'select',
        'checkbox',
        'radio',
        'date',
      ]) {
        await page.locator('[data-add-element=' + type + ']').click();
        await page.locator('[data-design-ghost]').waitFor();
        await page.locator('[data-place-element]').click();
      }
      assert.equal(await page.locator('[data-element-label]').isEnabled(), true);
      await page.locator('[data-add-element=text]').click();
      assert.equal(await page.locator('[data-element-label]').isDisabled(), true);
      // Near the left edge, guides appear and snap is optional.
      await page.locator('[data-design-snap]').check();
      const bounds = await page.locator('.custom-design-layer').boundingBox();
      await page.locator('[data-layout-canvas]').dispatchEvent('pointermove', {
        clientX: bounds.x + bounds.width * 0.11,
        clientY: bounds.y + 279,
      });
      assert.ok(await page.locator('[data-design-guide="x"]').count());
      assert.equal(await page.locator('[data-design-ghost]').evaluate((el) => el.style.left), '0%');
      await page.locator('[data-design-snap]').uncheck();
      await page.locator('[data-design-ghost]').press('Escape');
      assert.equal(await page.locator('[data-design-ghost]').count(), 0);
      assert.equal(await page.locator('[data-element-label]').isEnabled(), true);
      assert.equal(await page.locator('[data-custom-element]').count(), 8);
      const extras = () =>
        page
          .locator('[name=layout]')
          .inputValue()
          .then(JSON.parse)
          .then((l) => l.elements);
      const added = await extras();
      // Real browser capture of a synthetic device, with a simulated provider response.
      await page.locator('[data-element-select]').selectOption(added[7].id);
      await page.locator('[data-element-request="' + added[7].id + '"]').click();
      const dialog = page.locator('[data-improvement-dialog]');
      await dialog.waitFor();
      assert.ok(await dialog.locator('[data-voice-record]').isDisabled());
      await dialog.locator('[data-voice-consent]').check();
      await dialog.locator('[data-voice-record]').click();
      await dialog.getByText('Grabando… Máximo 30 segundos.').waitFor();
      await page.waitForTimeout(700);
      await dialog.locator('[data-voice-stop]').click();
      await dialog.getByText('Grabación preparada. Pulsa Transcribir voz.').waitFor();
      await dialog.locator('[data-voice-transcribe]').click();
      try {
        await dialog
          .getByText('Revisa y corrige la transcripción antes de enviar.')
          .waitFor({ timeout: 5000 });
      } catch (error) {
        console.error(
          'voice status:',
          await dialog.locator('[data-improvement-status]').textContent(),
          'provider calls:',
          providerCalls,
          'page errors:',
          errors,
        );
        throw error;
      }
      assert.equal(providerCalls, 1);
      assert.equal(
        await dialog.locator('[data-improvement-text]').inputValue(),
        'El importe debe ser positivo.',
      );
      await dialog.locator('[data-improvement-text]').fill('La fecha debe ser futura.');
      // Simulate a hung transport, accelerating only the specific 30-second deadline.
      await page.evaluate(() => {
        const originalFetch = window.fetch;
        const originalTimeout = window.setTimeout;
        window.hungRequests = 0;
        window.requestDeadline = 0;
        window.fetch = (input, options) => {
          if (!String(input).endsWith('/solicitud')) return originalFetch(input, options);
          window.hungRequests++;
          return new Promise((resolve, reject) => {
            options.signal?.addEventListener('abort', () => reject(options.signal.reason), {
              once: true,
            });
          });
        };
        window.setTimeout = (callback, delay, ...args) => {
          if (delay === 30000) {
            window.requestDeadline++;
            return originalTimeout(callback, 100, ...args);
          }
          return originalTimeout(callback, delay, ...args);
        };
        window.restoreTransport = () => {
          window.fetch = originalFetch;
          window.setTimeout = originalTimeout;
        };
      });
      // The merchant must be directed to an administrator in every supported language.
      // Start with the transcribed and edited request already open, then reopen
      // the dialog to select the remaining languages through the real UI.
      const failedSendNotices = [
        [
          'es',
          'No se pudo confirmar el envío. Conservamos el texto; consulta con un administrador de Pide-Paga si se registró antes de reintentar.',
        ],
        [
          'en',
          'Sending could not be confirmed. Your text is preserved; ask a Pide-Paga administrator whether the request was recorded before retrying.',
        ],
        [
          'ca',
          'No s’ha pogut confirmar l’enviament. Conservem el text; consulta amb un administrador de Pide-Paga si s’ha registrat abans de tornar-ho a provar.',
        ],
        [
          'fr',
          'L’envoi n’a pas pu être confirmé. Votre texte est conservé ; demandez à un administrateur de Pide-Paga si la demande a été enregistrée avant de réessayer.',
        ],
        [
          'de',
          'Das Senden konnte nicht bestätigt werden. Dein Text bleibt erhalten; frage vor einem erneuten Versuch einen Pide-Paga-Administrator, ob die Anfrage erfasst wurde.',
        ],
        [
          'nl',
          'Verzending kon niet worden bevestigd. Je tekst blijft bewaard; vraag een beheerder van Pide-Paga of het verzoek is geregistreerd voordat je het opnieuw probeert.',
        ],
      ];
      for (const [index, [language, notice]] of failedSendNotices.entries()) {
        if (index) {
          await dialog.locator('[data-improvement-close]').click();
          await picker.selectOption(language);
          await page.locator('[data-element-request="' + added[7].id + '"]').click();
          await dialog.waitFor();
          await dialog.locator('[data-improvement-text]').fill('La fecha debe ser futura.');
        }
        await dialog.locator('[data-improvement-send]').click();
        await dialog.getByText(notice, { exact: true }).waitFor();
        assert.equal(
          await dialog.locator('[data-improvement-text]').inputValue(),
          'La fecha debe ser futura.',
        );
        assert.equal(await dialog.locator('[data-improvement-text]').isEnabled(), true);
        assert.equal(await dialog.locator('[data-improvement-close]').isEnabled(), true);
        assert.equal(await dialog.locator('[data-improvement-send]').isEnabled(), true);
        assert.deepEqual(await page.evaluate(() => [window.hungRequests, window.requestDeadline]), [
          index + 1,
          index + 1,
        ]);
      }
      await page.evaluate(() => window.restoreTransport());
      // A retry is always explicit; no request was stored by the simulated transport.
      assert.equal(
        raw.prepare('SELECT COUNT(*) AS count FROM design_improvement_requests').get().count,
        0,
      );
      await dialog.locator('[data-improvement-send]').click();
      await dialog.waitFor({ state: 'hidden' });
      await page.getByText('Verbeterverzoek verzonden.', { exact: true }).waitFor();
      await picker.selectOption('es');
      await page.getByText('Solicitud de mejora enviada.', { exact: true }).waitFor();
      const sent = raw
        .prepare('SELECT element_id,request_text,status FROM design_improvement_requests')
        .get();
      assert.equal(sent.element_id, added[7].id);
      assert.equal(sent.request_text, 'La fecha debe ser futura.');
      assert.equal(sent.status, 'pending');
      const button = page.locator('[data-custom-element="' + added[0].id + '"]');
      await page.evaluate(() => {
        document.addEventListener('pide-paga:design-element-selected', (event) => {
          window.testSelected = event.detail;
        });
      });
      await page.locator('[data-element-select]').selectOption(added[0].id);
      assert.deepEqual(await page.evaluate(() => window.testSelected), {
        id: added[0].id,
        type: 'button',
        label: added[0].label,
      });
      await page.locator('[data-element-label]').fill('Mi botón');
      await page.locator('[data-element-label]').press('Tab');
      assert.match(await button.textContent(), /Mi botón/);
      await button.scrollIntoViewIfNeeded();
      const box = await button.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 45, box.y + box.height / 2 + 25, { steps: 5 });
      await page.mouse.up();
      const moved = (await extras())[0];
      assert.ok(moved.desktop.x > added[0].desktop.x);
      assert.ok(moved.desktop.y > added[0].desktop.y);
      const handle = button.locator('[data-resize=se]');
      const corner = await handle.boundingBox();
      await page.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2);
      await page.mouse.down();
      await page.mouse.move(corner.x + corner.width / 2 + 40, corner.y + corner.height / 2 + 18, {
        steps: 5,
      });
      await page.mouse.up();
      const resized = (await extras())[0];
      assert.ok(resized.desktop.width > moved.desktop.width);
      assert.ok(resized.desktop.height > moved.desktop.height);
      assert.deepEqual(resized.mobile, added[0].mobile);
      await button.locator('[data-element-trash]').click();
      assert.equal((await extras()).length, 7);
      await page.locator('[data-element-undo]').click();
      assert.equal((await extras()).length, 8);
      await page.locator('[data-element-select]').selectOption(added[0].id);
      await page.locator('[data-element-duplicate]').click();
      const duplicated = await extras();
      assert.equal(duplicated.length, 9);
      assert.notEqual(duplicated[8].id, duplicated[0].id);
      assert.equal(duplicated[8].type, duplicated[0].type);
      assert.match(await page.locator('[data-overlap-status]').textContent(), /superpuestos/);
      await page.locator('[data-element-undo]').click();
      assert.equal((await extras()).length, 8);
      await page.locator('[data-pin]').click();
      assert.ok(await page.locator('[data-toolbox-toggle]').isDisabled());
      assert.equal(await page.locator('[data-resize]').count(), 0);
      assert.ok(await button.locator('button').isDisabled());
      await page.locator('[data-type=input] input').fill('Prueba local');
      assert.equal(await page.locator('[data-type=input] input').inputValue(), 'Prueba local');
      await page.locator('[data-type=select] select').selectOption({ index: 1 });
      await page.locator('[data-type=checkbox] input').check();
      const radio = page.locator('[data-type=radio] input');
      await radio.nth(0).check();
      await radio.nth(1).check();
      assert.equal(await radio.nth(0).isChecked(), false);
      await page.locator('[data-type=date] input').fill('2026-12-24');
      assert.ok(!(await page.locator('[name=layout]').inputValue()).includes('2026-12-24'));
      await page.locator('[data-pin]').click();
      await page.locator('[data-toolbox-toggle]').click();
      if (process.env.EDITOR_SCREENSHOT) {
        await page.locator('[data-element-select]').selectOption(added[0].id);
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: process.env.EDITOR_SCREENSHOT, fullPage: true });
      }
      await page.locator('[data-block]').selectOption('catalog');
      await page.locator('[data-move=left]').click();
      await page.locator('[data-move=up]').click();
      await page.locator('[data-subtitle]').fill('Borrador de ejemplo');
      await page.locator('[data-catalog-title]').fill('Catálogo nuevo');
      for (const [language, label] of [
        ['en', 'Pin design'],
        ['ca', 'Fixar disseny'],
        ['fr', 'Épingler le design'],
        ['de', 'Design fixieren'],
        ['nl', 'Ontwerp vastzetten'],
        ['es', 'Fijar diseño'],
      ]) {
        await picker.selectOption(language);
        await page.getByRole('button', { name: label }).waitFor();
        assert.equal(await page.locator('[data-preview-title]').textContent(), 'Catálogo nuevo');
        assert.equal(await page.locator('[data-subtitle]').inputValue(), 'Borrador de ejemplo');
      }
      await page.setViewportSize({ width: 360, height: 800 });
      await picker.selectOption('en');
      await page.getByRole('button', { name: 'Save draft' }).waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await picker.selectOption('es');
      await page.getByRole('button', { name: 'Guardar borrador' }).waitFor();
      await page.locator('[data-viewport]').selectOption('mobile');
      await page.locator('[data-move=right]').click();
      const value = JSON.parse(await page.locator('[name=layout]').inputValue());
      assert.equal(value.blocks.catalog.desktop.x, -2);
      assert.equal(value.blocks.catalog.mobile.x, 2);
      await page.getByRole('button', { name: 'Guardar borrador' }).click();
      await page.getByText('Borrador guardado.', { exact: true }).waitFor();
      await picker.selectOption('en');
      await page.getByText('Draft saved.', { exact: true }).waitFor();
      await picker.selectOption('es');
      const master = () => raw.prepare("SELECT * FROM design_templates WHERE id='noctiva'").get();
      assert.equal(master().version, 1);
      assert.match(master().draft_json, /Borrador de ejemplo/);
      assert.equal(JSON.parse(master().draft_json).elements.length, 8);
      assert.ok(!JSON.parse(master().published_json).elements);
      assert.doesNotMatch(master().published_json, /Borrador de ejemplo/);
      await page.setViewportSize({ width: 360, height: 800 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.getByRole('button', { name: 'Publicar diseño' }).click();
      assert.equal(master().version, 2);
      raw.exec(
        "INSERT INTO stores(slug,name) VALUES('design-copy','Copia'); INSERT INTO store_operating_settings(store_slug,directory_category) VALUES('design-copy','Heladerías')",
      );
      assert.equal(
        raw.prepare("SELECT published_json FROM store_designs WHERE store_slug='design-copy'").get()
          .published_json,
        master().published_json,
      );
      await picker.selectOption('en');
      await page.goto(base + '/mis-tiendas/pide-paga?solicitudes=1');
      const requestSection = page.locator('#seccion-7');
      await requestSection.getByText('La fecha debe ser futura.').waitFor();
      await requestSection.locator('[name=status]').selectOption('review');
      await requestSection.getByRole('button', { name: 'Guardar estado' }).click();
      await page.waitForURL(/solicitudes=1/);
      assert.equal(
        raw.prepare('SELECT status FROM design_improvement_requests').get().status,
        'review',
      );
      await page.goto(base + '/mis-tiendas');
      await page.locator('.ml-account summary').click();
      await page.getByRole('link', { name: 'Templates', exact: true }).waitFor();
      await page.goto(base + '/tiendas/noctiva');
      await page.getByRole('link', { name: 'Design', exact: true }).waitFor();
      await page.getByRole('link', { name: 'Design', exact: true }).click();
      await page.getByRole('button', { name: 'Unpin design' }).click();
      await page.getByRole('button', { name: 'Tools' }).click();
      await page.locator('[data-add-element=text]').click();
      await page.locator('[data-design-ghost]').press('Enter');
      await page.locator('[data-element-label]').fill('Texto propio');
      await page.locator('[data-element-label]').press('Tab');
      await page.getByRole('button', { name: 'Save draft' }).click();
      await page.getByText('Draft saved.', { exact: true }).waitFor();
      assert.equal(
        JSON.parse(
          raw.prepare("SELECT draft_json FROM store_designs WHERE store_slug='noctiva'").get()
            .draft_json,
        ).elements[0].label,
        'Texto propio',
      );
      assert.equal(JSON.parse(master().published_json).elements.length, 8);
      await page.getByRole('button', { name: 'Publish design' }).click();
      await page.getByText('Design published.', { exact: true }).waitFor();
      await page.setViewportSize({ width: 1280, height: 800 });
      customerMode = true;
      await page.goto(base + '/comprar/design-copy');
      assert.equal(await page.locator('[data-custom-element]').count(), 8);
      for (const type of ['select', 'checkbox', 'radio', 'date'])
        assert.ok(await page.locator('[data-type="' + type + '"]').count());
      await page.goto(base + '/comprar/noctiva');
      const published = page.locator('[data-custom-element]');
      await published.getByText('Texto propio').waitFor();
      assert.equal(await published.evaluate((el) => getComputedStyle(el).top), '255px');
      assert.equal(await published.evaluate((el) => getComputedStyle(el).position), 'absolute');
      assert.equal(await published.locator('[data-resize]').count(), 0);
      assert.deepEqual(errors, []);
    } finally {
      globalThis.fetch = originalFetch;
      await browser?.close();
      server?.close();
      raw.close();
    }
  },
);
