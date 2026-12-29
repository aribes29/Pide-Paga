import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin, owner } from '../shop-fixture.mjs';

test(
  'capture edits survive a prior response and failed send, with localized recovery until synced',
  { timeout: 60_000 },
  async () => {
    const { request, raw, env } = setup();
    env.STORE_CREATOR_EMAIL = owner;
    let browser;
    try {
      const started = await request('/auth/google');
      const state = new URL(started.headers.get('Location')).searchParams.get('state');
      const login = await request(
        '/auth/google/callback?code=fixture&state=' + state,
        { headers: { Cookie: started.headers.getSetCookie()[0].split(';')[0] } },
        1_000_000,
        async () => ({ subject: 'capture-recovery-merchant', email: owner }),
      );
      const cookie = login.headers
        .getSetCookie()
        .find((c) => c.startsWith('__Host-noctiva-merchant='))
        .split(';')[0];
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const context = await browser.newContext({
        locale: 'es-ES',
        viewport: { width: 390, height: 844 },
      });
      const page = await context.newPage();
      let signalB, releaseB;
      const arrived = new Promise((resolve) => {
        signalB = resolve;
      });
      const waitB = new Promise((resolve) => {
        releaseB = resolve;
      });
      let rejectC = true;
      let firstA, releaseA;
      let aCount = 0;
      let rejectLaterA = true;
      const arrivedA = new Promise((resolve) => {
        firstA = resolve;
      });
      const waitA = new Promise((resolve) => {
        releaseA = resolve;
      });
      let signalCrossTab, releaseCrossTab;
      const arrivedCrossTab = new Promise((resolve) => {
        signalCrossTab = resolve;
      });
      const waitCrossTab = new Promise((resolve) => {
        releaseCrossTab = resolve;
      });
      let rejectCrossTabReturn = false;
      await context.route(origin + '/**', async (route) => {
        const req = route.request(),
          url = new URL(req.url()),
          method = req.method();
        const headers = new Headers(await req.allHeaders());
        headers.set('Cookie', cookie);
        if (method === 'POST') headers.set('Origin', origin);
        if (method === 'POST' && url.pathname.endsWith('/importar/borrador')) {
          const capture = req.postDataJSON()?.value?.capture;
          if (capture?.texto === 'Captura B') {
            signalB();
            await waitB;
          }
          if (capture?.texto === 'Captura A') {
            aCount++;
            if (aCount === 1) {
              firstA();
              await waitA;
            } else if (rejectLaterA) {
              return route.fulfill({
                status: 503,
                json: { error: 'Última captura no sincronizada' },
              });
            }
          }
          if (capture?.texto === 'Captura entre pestanas') {
            signalCrossTab();
            await waitCrossTab;
          }
          if (capture?.texto === 'Captura intermedia' && rejectCrossTabReturn)
            return route.fulfill({
              status: 503,
              json: { error: 'Captura entre pestanas no sincronizada' },
            });
          if (capture?.texto === 'Captura C' && rejectC)
            return route.fulfill({
              status: 503,
              json: { error: 'No se pudo guardar en tu cuenta.' },
            });
        }
        const options = { method, headers, body: req.postDataBuffer() ?? undefined };
        const res =
          (await request(url.pathname + url.search, options)) ??
          (await worker.fetch(new Request(url, options), env));
        return route.fulfill({
          status: res.status,
          headers: Object.fromEntries(res.headers),
          body: Buffer.from(await res.arrayBuffer()),
        });
      });
      await page.goto(origin + '/mis-tiendas/nueva/importar');
      await page.getByRole('button', { name: 'No tengo página web', exact: true }).click();
      await page.getByRole('button', { name: 'Pegar texto' }).click();
      const input = page.getByRole('textbox', { name: 'Texto de tu carta' });
      await input.fill('Captura B');
      await arrived;
      await input.fill('Captura C');
      releaseB();
      await page.getByText('No se pudo guardar en tu cuenta.', { exact: true }).first().waitFor();
      await page.reload();
      const download = page.getByRole('button', { name: 'Descargar copia de recuperación' });
      await download.waitFor();
      await page.getByRole('combobox', { name: 'Idioma / Language' }).selectOption('en');
      await page.getByRole('button', { name: 'Download recovery copy' }).waitFor();
      const downloaded = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Download recovery copy' }).click();
      assert.equal(
        JSON.parse(readFileSync(await (await downloaded).path(), 'utf8')).capture.texto,
        'Captura C',
      );
      const saved = await request('/mis-tiendas/nueva/importar/borrador', {
        headers: { Cookie: cookie },
      });
      assert.equal((await saved.json()).value.capture.texto, 'Captura B');
      await page.getByRole('combobox', { name: 'Idioma / Language' }).selectOption('es');
      rejectC = false;
      await input.fill('Captura C');
      await page.getByRole('button', { name: 'Guardar y continuar después' }).click();
      await page.locator('#draft-recovery').waitFor({ state: 'detached' });
      await page.reload();
      await page.getByRole('textbox', { name: 'Texto de tu carta' }).waitFor();
      assert.equal(await input.inputValue(), 'Captura C');
      assert.equal(await page.locator('#draft-recovery').count(), 0);

      // Reverting to the text of the first in-flight capture still creates a
      // new generation. Its first acknowledgement must not erase the last A.
      const save = page.getByRole('button', { name: 'Guardar y continuar después' });
      await input.fill('Captura A');
      await save.click();
      await arrivedA;
      await input.fill('Captura intermedia');
      await save.click();
      await input.fill('Captura A');
      await save.click();
      releaseA();
      await page.getByText('Última captura no sincronizada', { exact: true }).first().waitFor();
      await page.reload();
      await download.waitFor();
      const last = page.waitForEvent('download');
      await download.click();
      assert.equal(
        JSON.parse(readFileSync(await (await last).path(), 'utf8')).capture.texto,
        'Captura A',
      );
      const intermediate = await request('/mis-tiendas/nueva/importar/borrador', {
        headers: { Cookie: cookie },
      });
      const remoteCapture = (await intermediate.json()).value.capture;
      assert.equal(remoteCapture.texto, 'Captura intermedia');

      // Another tab reads the same content as the last queued generation
      // before the intervening edit is accepted. Equality is not an ACK.
      await input.fill('Captura entre pestanas');
      await save.click();
      await arrivedCrossTab;
      await input.fill('Captura intermedia');
      rejectCrossTabReturn = true;
      await save.click();
      const pendingCapture = (target, text) =>
        target.evaluate((text) => {
          const entries = Object.keys(localStorage)
            .filter((key) => key.startsWith('pide-paga:alta-captura-pending:'))
            .map((key) => JSON.parse(localStorage.getItem(key)));
          return entries.find((entry) => entry?.value?.texto === text) ?? null;
        }, text);
      const pending = await pendingCapture(page, 'Captura intermedia');
      assert.ok(pending.generation);
      assert.deepEqual(pending.value, remoteCapture);
      const secondTab = await context.newPage();
      try {
        await secondTab.goto(origin + '/mis-tiendas/nueva/importar');
        assert.equal(
          await secondTab.getByRole('textbox', { name: 'Texto de tu carta' }).inputValue(),
          'Captura intermedia',
        );
        await secondTab.locator('#draft-recovery').waitFor({ timeout: 5000 });
        assert.deepEqual(await pendingCapture(secondTab, 'Captura intermedia'), pending);
      } finally {
        releaseCrossTab();
        await secondTab.close();
      }
      await page
        .getByText('Captura entre pestanas no sincronizada', { exact: true })
        .first()
        .waitFor();
      await page.reload();
      await download.waitFor();
      const crossTabDownload = page.waitForEvent('download');
      await download.click();
      assert.deepEqual(
        JSON.parse(readFileSync(await (await crossTabDownload).path(), 'utf8')).capture,
        remoteCapture,
      );
      const crossTabRemote = await request('/mis-tiendas/nueva/importar/borrador', {
        headers: { Cookie: cookie },
      });
      assert.equal((await crossTabRemote.json()).value.capture.texto, 'Captura entre pestanas');

      // The exact generation is acknowledged by a successful retry.
      rejectCrossTabReturn = false;
      await input.fill('Captura intermedia');
      await save.click();
      await page.getByText('Sincronizado', { exact: true }).first().waitFor();
      await page.reload();
      assert.equal(await input.inputValue(), 'Captura intermedia');
      assert.equal(await pendingCapture(page, 'Captura intermedia'), null);
      // The earlier A from before the reload remains independent; a user must
      // explicitly retry it to retire it instead of discarding it on edit.
      const previous = page.waitForEvent('download');
      await download.click();
      assert.equal(
        JSON.parse(readFileSync(await (await previous).path(), 'utf8')).capture.texto,
        'Captura A',
      );
      rejectLaterA = false;
      await input.fill('Captura A');
      await save.click();
      await page.locator('#draft-recovery').waitFor({ state: 'detached' });
      assert.equal(await pendingCapture(page, 'Captura A'), null);
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
