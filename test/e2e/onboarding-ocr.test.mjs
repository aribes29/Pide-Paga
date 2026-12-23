import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { chromium } from 'playwright-core';
import { merchantRoute } from '../../dist/server/index.js';
import { setup, owner } from '../shop-fixture.mjs';

test(
  'OCR de Windows por loopback: lee dos fotos sintéticas y no duplica el plato',
  {
    skip: process.platform !== 'win32' || process.env.RUN_WINDOWS_OCR !== '1',
    timeout: 50_000,
  },
  async () => {
    const key = randomBytes(32).toString('hex');
    const relay = spawn(process.execPath, ['scripts/onboarding-ocr.mjs'], {
      windowsHide: true,
      env: { ...process.env, ONBOARDING_WINDOWS_OCR_KEY: key },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let browser;
    const { env, raw } = setup();
    Object.assign(env, {
      APP_ORIGIN: 'https://localhost:8787',
      STORE_CREATOR_EMAIL: owner,
      ONBOARDING_WINDOWS_OCR_KEY: key,
    });
    try {
      await new Promise((resolve, reject) => {
        relay.stdout.once('data', resolve);
        relay.once('error', reject);
        relay.once('exit', (code) =>
          reject(new Error('El puerto del conector no se pudo abrir (' + code + ').')),
        );
      });
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const page = await browser.newPage();
      const images = await page.evaluate(() => {
        return ['Vainilla de prueba', 'Vainilla de prueba'].map((description) => {
          const c = document.createElement('canvas');
          c.width = 1030;
          c.height = 450;
          const x = c.getContext('2d');
          x.fillStyle = 'white';
          x.fillRect(0, 0, c.width, c.height);
          x.fillStyle = 'black';
          x.font = '56px Arial';
          x.fillText('Postres', 60, 90);
          x.font = '46px Arial';
          x.fillText('Flan de vainilla', 60, 190);
          x.fillText('4,50 €', 725, 190);
          x.font = '32px Arial';
          x.fillText(description, 60, 240);
          return c.toDataURL('image/png').split(',')[1];
        });
      });
      const app = async (path, options = {}, exchange) =>
        merchantRoute(new Request(env.APP_ORIGIN + path, options), env, 1_000_000, exchange);
      const start = await app('/auth/google');
      const flow = start.headers.getSetCookie()[0].split(';')[0];
      const state = new URL(start.headers.get('Location')).searchParams.get('state');
      const login = await app(
        '/auth/google/callback?code=fixture&state=' + state,
        { headers: { Cookie: flow } },
        async () => ({ subject: 'local-ocr-fixture', email: owner }),
      );
      const cookie = login.headers.getSetCookie().at(-1).split(';')[0];
      const sample = Buffer.from(images[0], 'base64');
      assert.equal(
        (
          await fetch('http://127.0.0.1:4181/ocr', {
            method: 'POST',
            headers: { 'Content-Type': 'image/png' },
            body: sample,
          })
        ).status,
        403,
      );
      const form = new FormData();
      for (const [i, v] of images.entries())
        form.append(
          'cartas',
          new File([Buffer.from(v, 'base64')], 'sintetica-' + i + '.png', { type: 'image/png' }),
        );
      const reply = await app('/mis-tiendas/nueva/importar/analizar', {
        method: 'POST',
        headers: { Cookie: cookie, Origin: env.APP_ORIGIN },
        body: form,
      });
      assert.equal(reply.status, 200, await reply.clone().text());
      const result = await reply.json();
      assert.equal(result.productos.length, 1, JSON.stringify(result.dudas));
      assert.match(result.productos[0].nombre, /Flan de vainilla/i);
      assert.equal(result.productos[0].precio, '4,50');
    } finally {
      raw.close();
      await browser?.close();
      if (relay.exitCode === null) {
        const exited = once(relay, 'exit');
        relay.kill();
        await exited;
      }
    }
  },
);
