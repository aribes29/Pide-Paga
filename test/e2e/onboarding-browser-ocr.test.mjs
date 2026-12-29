import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { assertEditorShell } from './onboarding-shell-assertions.mjs';
import worker from '../../dist/server/index.js';
import { setup, origin as cloudOrigin, owner } from '../shop-fixture.mjs';

const route = '/mis-tiendas/nueva/importar';
// Generate minimal, synthetic test PDFs; no external documents or user data.
function pdf(objects) {
  const buffers = [Buffer.from('%PDF-1.4\n')],
    offsets = [0];
  let length = buffers[0].length;
  for (let i = 0; i < objects.length; i++) {
    offsets.push(length);
    const object = Buffer.concat([
      Buffer.from(i + 1 + ' 0 obj\n'),
      Buffer.from(objects[i]),
      Buffer.from('\nendobj\n'),
    ]);
    buffers.push(object);
    length += object.length;
  }
  buffers.push(
    Buffer.from(
      'xref\n0 ' +
        offsets.length +
        '\n0000000000 65535 f \n' +
        offsets
          .slice(1)
          .map((offset) => String(offset).padStart(10, '0') + ' 00000 n \n')
          .join('') +
        'trailer\n<< /Size ' +
        offsets.length +
        ' /Root 1 0 R >>\nstartxref\n' +
        length +
        '\n%%EOF\n',
    ),
  );
  return Buffer.concat(buffers);
}
function nativePDF() {
  const text = 'BT /F1 28 Tf 40 270 Td (Bebidas) Tj 0 -60 Td (Agua mineral 2,50 EUR) Tj ET';
  return pdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 500 320] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + Buffer.byteLength(text) + ' >>\nstream\n' + text + '\nendstream',
  ]);
}
function scannedPDF(jpeg) {
  const cmd = 'q 900 0 0 450 0 0 cm /Im0 Do Q';
  return pdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 900 450] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>',
    Buffer.concat([
      Buffer.from(
        '<< /Type /XObject /Subtype /Image /Width 900 /Height 450 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' +
          jpeg.length +
          ' >>\nstream\n',
      ),
      jpeg,
      Buffer.from('\nendstream'),
    ]),
    '<< /Length ' + Buffer.byteLength(cmd) + ' >>\nstream\n' + cmd + '\nendstream',
  ]);
}
for (const origin of [cloudOrigin, 'https://localhost:8787']) {
  test(
  'OCR real de fotos, PDF nativo y PDF escaneado sin subir originales: ' + origin,
  { timeout: 140000 },
  async () => {
    const { request, raw, env } = setup(true, true, origin);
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
        async () => ({ subject: 'browser-ocr-owner', email: owner }),
      );
      const cookie = login.headers
        .getSetCookie()
        .find((c) => c.startsWith('__Host-noctiva-merchant='))
        .split(';')[0];
      const config = await (await request(route + '/modo', { headers: { Cookie: cookie } })).json();
      assert.equal(config.browserOCR, true);
      assert.equal(config.pdf, true);
      assert.equal((await request(route + '/ocr-assets/v1/worker.min.js')).status, 401);
      const header = await request(route, { headers: { Cookie: cookie } });
      assert.match(header.headers.get('Content-Security-Policy'), /wasm-unsafe-eval/);
      assert.doesNotMatch(
        header.headers.get('Content-Security-Policy'),
        /'unsafe-eval'|https:\/\//,
      );
      const asset = await request(route + '/ocr-assets/v1/tesseract-core-lstm.wasm', {
        headers: { Cookie: cookie },
      });
      assert.equal(asset.headers.get('Content-Type'), 'application/wasm');
      assert.equal(
        (await request(route + '/ocr-assets/v1/absent', { headers: { Cookie: cookie } })).status,
        404,
      );
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const context = await browser.newContext({
        locale: 'es-ES',
        viewport: { width: 390, height: 844 },
      });
      const page = await context.newPage();
      // Use the checked-in font so the synthetic pixels do not depend on Windows/Linux
      // fallback Arial fonts. Keep exact price assertions, with a legible scanned image.
      const font = readFileSync(
        new URL('../../assets/fonts/inter-700.woff', import.meta.url),
      ).toString('base64');
      const images = await page.evaluate(async (data) => {
        const face = new FontFace('FixtureInter', 'url(data:font/woff;base64,' + data + ')');
        await face.load();
        document.fonts.add(face);
        const draw = (category, name, price, mime) => {
          const c = document.createElement('canvas');
          c.width = 900;
          c.height = 450;
          const x = c.getContext('2d');
          x.fillStyle = 'white';
          x.fillRect(0, 0, 900, 450);
          x.fillStyle = 'black';
          x.font = '54px FixtureInter';
          x.fillText(category, 60, 85);
          x.font = '55px FixtureInter';
          x.fillText(name + '  ' + price, 60, 190);
          x.font = '30px FixtureInter';
          x.fillText('Descripción de prueba', 60, 245);
          return c.toDataURL(mime, 0.95).split(',')[1];
        };
        // Graphic menu: two distinct blocks with illustrations, columns of
        // prices and small grey descriptions, generated here from fictitious data.
        const graphic = document.createElement('canvas');
        graphic.width = 784;
        graphic.height = 1600;
        const g = graphic.getContext('2d');
        g.fillStyle = '#d8d8d8';
        g.fillRect(0, 0, 784, 1600);
        const panel = (y, heading, name, amount, description) => {
          g.fillStyle = '#f9f4e8';
          g.fillRect(90, y, 600, 680);
          g.fillStyle = '#153c29';
          g.fillRect(90, y, 70, 680);
          g.fillStyle = '#bb8e58';
          g.beginPath();
          g.arc(570, y + 350, 94, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = '#382d26';
          g.beginPath();
          g.arc(570, y + 350, 64, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = '#142a20';
          g.font = 'bold 30px Arial';
          heading.split('|').forEach((part, i) => g.fillText(part, 185, y + 110 + i * 34));
          g.font = 'bold 20px Arial';
          g.fillText(name, 185, y + 220);
          g.fillText(amount, 455, y + 220);
          g.font = '15px Arial';
          g.fillStyle = '#787878';
          description.split('|').forEach((part, i) => g.fillText(part, 185, y + 247 + i * 19));
        };
        panel(90, "CHEF'S|Special", 'CITRUS SOUP', '$7', 'Warm citrus broth|with fresh herbs.');
        panel(810, 'BEVERAGES', 'MINT WATER', '$4', 'Sparkling water and mint|served over ice.');
        return {
          photo: draw('Postres', 'Flan de vainilla', '4,50 €', 'image/png'),
          scan: draw('Entrantes', 'Ensalada verde', '6,50 €', 'image/jpeg'),
          graphic: graphic.toDataURL('image/jpeg', 0.94).split(',')[1],
        };
      }, font);
      const externals = [],
        requests = [],
        errors = [];
      page.on('pageerror', (err) => errors.push(err.message));
      page.on('console', (msg) => {
        if (msg.type() === 'error' || msg.type() === 'warning')
          errors.push(msg.text().slice(0, 500));
      });
      await context.route('**/*', async (r) => {
        const req = r.request(),
          url = new URL(req.url());
        if (url.origin !== origin) {
          externals.push(url.origin);
          return r.abort();
        }
        requests.push([req.method(), url.pathname]);
        const headers = new Headers(await req.allHeaders());
        headers.set('Cookie', cookie);
        if (req.method() === 'POST') headers.set('Origin', origin);
        const opts = { method: req.method(), headers, body: req.postDataBuffer() ?? undefined };
        const response =
          (await request(url.pathname + url.search, opts)) ??
          (await worker.fetch(new Request(url, opts), env));
        let body = Buffer.from(await response.arrayBuffer());
        const responseHeaders = Object.fromEntries(response.headers);
        if (url.pathname.endsWith('/worker.min.js')) {
          // Simulate a segmentation omission reported by a real browser: drop
          // only the first printed heading in the generated graphic menu.
          // All names/prices and the focused heading reread still use real OCR.
          const prefix = String.raw`
          let omitted = false;
          const originalPost = self.postMessage.bind(self);
          const isHeading = /^\s*(?:chef['’]?s(?:\s+special)?|special)\s*$/i;
          self.postMessage = (message,...args) => {
            if (!omitted && message.action==='recognize' && message.status==='resolve' &&
              /CITRUS SOUP/i.test(message.data?.text ?? '') && /MINT WATER/i.test(message.data?.text ?? '') &&
              message.data?.blocks) {
              omitted=true;
              let dropped=0;
              for (const b of message.data.blocks) for (const p of b.paragraphs??[]) {
                const before=p.lines?.length??0;
                p.lines=(p.lines??[]).filter(l=>!isHeading.test(l.text??''));
                dropped+=before-p.lines.length;
              }
              message.data.text=message.data.text.split('\n').filter(l=>!isHeading.test(l)).join('\n');
              console.warn('TEST graphic heading omitted: '+dropped);
            }
            return originalPost(message,...args);
          };
          `;
          body = Buffer.concat([Buffer.from(prefix), body]);
          delete responseHeaders['content-length'];
        }
        return r.fulfill({
          status: response.status,
          headers: responseHeaders,
          body,
        });
      });
      await page.goto(origin + route);
      await page.getByRole('button', { name: 'No tengo página web', exact: true }).click();
      await page.locator('[data-choice=files]').click();
      await page
        .getByText('OCR en tu navegador · hasta 5 páginas por PDF y 12 por lote.', { exact: true })
        .waitFor({ state: 'attached' });
      await page.locator('#asistente-progresivo input[type=file]').setInputFiles([
        { name: 'postres.png', mimeType: 'image/png', buffer: Buffer.from(images.photo, 'base64') },
        { name: 'bebidas.pdf', mimeType: 'application/pdf', buffer: nativePDF() },
        {
          name: 'entrantes.pdf',
          mimeType: 'application/pdf',
          buffer: scannedPDF(Buffer.from(images.scan, 'base64')),
        },
        {
          name: 'graphic.jpg',
          mimeType: 'image/jpeg',
          buffer: Buffer.from(images.graphic, 'base64'),
        },
      ]);
      await page.getByRole('button', { name: 'Analizar y continuar' }).click();
      await page
        .getByRole('heading', { name: 'Esto es lo que tenemos' })
        .waitFor({ timeout: 110000 });
      let stored;
      for (let i = 0; i < 40; i++) {
        const draft = await request(route + '/borrador', { headers: { Cookie: cookie } });
        stored = await draft.json();
        if (stored?.value?.draft?.productos?.length) break;
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
      const items = stored?.value?.draft?.productos ?? [];
      const diagnostic = JSON.stringify({
        items,
        stored: stored?.value?.draft?.dudas,
        errors,
        requests: requests.filter((x) => x[1].includes('ocr-assets')),
        externals,
      });
      assert.ok(
        items.some((x) => /Flan de vainilla/i.test(x.nombre) && /4[,.]50/.test(x.precio)),
        diagnostic,
      );
      assert.ok(
        items.some((x) => /Agua mineral/i.test(x.nombre) && /2[,.]50/.test(x.precio)),
        diagnostic,
      );
      assert.ok(
        items.some((x) => /Ensalada verde/i.test(x.nombre) && /6[,.]50/.test(x.precio)),
        diagnostic,
      );
      assert.ok(
        errors.some((e) => /TEST graphic heading omitted: [1-9]/.test(e)),
        diagnostic,
      );
      const graphicDish = items.find((x) => /CITRUS SOUP/i.test(x.nombre));
      assert.ok(graphicDish, diagnostic);
      assert.equal(graphicDish.precioOriginal, '$7', diagnostic);
      assert.equal(graphicDish.categoria, "Chef's Special", diagnostic);
      assert.match(graphicDish.descripcion, /citrus broth/i, diagnostic);
      const graphicDrink = items.find((x) => /MINT WATER/i.test(x.nombre));
      assert.ok(graphicDrink, diagnostic);
      assert.equal(graphicDrink.precioOriginal, '$4', diagnostic);
      assert.equal(graphicDrink.categoria, 'Beverages', diagnostic);
      assert.match(graphicDrink.descripcion, /sparkling water/i, diagnostic);
      assert.ok(
        items.every((x) => x.verificar),
        diagnostic,
      );
      assert.equal(
        requests.some(([method, path]) => method === 'POST' && path === route + '/analizar'),
        false,
        diagnostic,
      );
      await page.getByRole('button', { name: 'Ver mi tienda' }).click();
      await page
        .getByRole('combobox', { name: 'Tipo de comercio propuesto' })
        .selectOption('restaurante');
      await page.getByRole('button', { name: 'Confirmar categoría' }).click();
      await page.getByRole('button', { name: 'Carta y pedidos', exact: true }).click();
      await assertEditorShell(page, 'aspecto');
      await page.locator('[data-paso="tienda"]').click();
      await assertEditorShell(page, 'tienda');
      await page.locator('[data-paso="productos"]').click();
      await assertEditorShell(page, 'productos');
      await page.locator('[data-paso="aspecto"]').click();
      await page.locator('#siguiente').click();
      await assertEditorShell(page, 'confirmacion');
      assert.equal(externals.length, 0, diagnostic);
      assert.equal(
        raw
          .prepare("SELECT count(*) n FROM stores WHERE slug NOT IN ('noctiva','brasa-y-barrio')")
          .get().n,
        0,
      );
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);

}
