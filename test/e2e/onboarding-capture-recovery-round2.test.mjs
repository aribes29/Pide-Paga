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
      const page = await browser.newPage({
        locale: 'es-ES',
        viewport: { width: 390, height: 844 },
      });
      let signalB, releaseB;
      const arrived = new Promise((resolve) => {
        signalB = resolve;
      });
      const waitB = new Promise((resolve) => {
        releaseB = resolve;
      });
      let rejectC = true;
      await page.route(origin + '/**', async (route) => {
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
      await page.getByRole('button', { name: 'Guardar borrador' }).click();
      await page.locator('#draft-recovery').waitFor({ state: 'detached' });
      await page.reload();
      await page.getByRole('textbox', { name: 'Texto de tu carta' }).waitFor();
      assert.equal(await input.inputValue(), 'Captura C');
      assert.equal(await page.locator('#draft-recovery').count(), 0);
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
