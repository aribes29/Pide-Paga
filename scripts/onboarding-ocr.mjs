import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { timingSafeEqual } from 'node:crypto';
import { leerImagenWindows } from '../src/onboarding/ocr-local.mjs';
import {
  readPublicSite,
  readPublicImage,
  webFailureCode,
  checkPublicRender,
} from '../src/onboarding/public-web.mjs';
import { readPdfMenu, pdfToolsAvailable } from '../src/onboarding/pdf-local.mjs';

if (process.platform !== 'win32') throw new Error('El OCR de este conector necesita Windows.');
const key =
  process.env.ONBOARDING_WINDOWS_OCR_KEY ||
  /^ONBOARDING_WINDOWS_OCR_KEY=([a-f0-9]{64})\s*$/m.exec(
    readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8'),
  )?.[1];
if (!/^[a-f0-9]{64}$/.test(key ?? ''))
  throw new Error('Configura ONBOARDING_WINDOWS_OCR_KEY en .dev.vars, solo local.');
const expected = Buffer.from('Bearer ' + key);
let busy = false;
const pdfReady = await pdfToolsAvailable();
createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const token = Buffer.from(req.headers.authorization ?? '');
  if (
    req.headers.host !== '127.0.0.1:4181' ||
    token.length !== expected.length ||
    !timingSafeEqual(token, expected)
  ) {
    res.writeHead(403).end();
    return;
  }
  if (req.method === 'GET' && req.url === '/estado') {
    res.setHeader('X-Onboarding-PDF', pdfReady ? '1' : '0');
    res.setHeader('X-Onboarding-Web-Image', '1');
    res.setHeader('X-Onboarding-Web-Product-Image', '1');
    res.setHeader('X-Onboarding-Web-Render-Check', '1');
    res.writeHead(204).end();
    return;
  }
  // Solo el Worker local autenticado puede iniciar la lectura de la web indicada por el comercio.
  if (req.method === 'POST' && ['/web', '/web-imagen', '/web-render-check'].includes(req.url)) {
    if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      res.writeHead(415).end();
      return;
    }
    if (busy) {
      res.writeHead(429).end();
      return;
    }
    busy = true;
    try {
      const parts = [];
      let size = 0;
      for await (const part of req.iterator({ destroyOnReturn: false })) {
        size += part.length;
        if (size > 4096) {
          res.writeHead(413, { Connection: 'close' }).end();
          return;
        }
        parts.push(part);
      }
      const input = JSON.parse(Buffer.concat(parts).toString('utf8'));
      const isImage = req.url === '/web-imagen';
      if (
        !input ||
        input.confirmed !== true ||
        typeof input.url !== 'string' ||
        (isImage &&
          (typeof input.source !== 'string' ||
            !['logo', 'cabecera', 'producto'].includes(input.kind))) ||
        Object.keys(input).some(
          (k) =>
            !(isImage ? ['confirmed', 'url', 'source', 'kind'] : ['confirmed', 'url']).includes(k),
        )
      ) {
        res.writeHead(422).end();
        return;
      }
      const result = isImage
        ? await readPublicImage(input.url, input.source, input.kind)
        : req.url === '/web-render-check'
          ? await checkPublicRender(input.url)
          : await readPublicSite(input.url);
      res
        .writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
        .end(JSON.stringify(result));
    } catch (error) {
      if (req.url === '/web')
        res
          .writeHead(422, { 'Content-Type': 'application/json; charset=utf-8' })
          .end(JSON.stringify({ errorCode: webFailureCode(error) }));
      else res.writeHead(422).end();
    } finally {
      busy = false;
    }
    return;
  }
  if (req.method !== 'POST' || !['/ocr', '/pdf'].includes(req.url)) {
    res.writeHead(404).end();
    return;
  }
  const type = req.headers['content-type'];
  const pdf = req.url === '/pdf';
  if (pdf && !pdfReady) {
    res.writeHead(503).end();
    return;
  }
  if (
    pdf ? type !== 'application/pdf' : !['image/jpeg', 'image/png', 'image/webp'].includes(type)
  ) {
    res.writeHead(415).end();
    return;
  }
  if (busy) {
    res.writeHead(429).end();
    return;
  }
  busy = true;
  const parts = [];
  let size = 0;
  try {
    for await (const part of req.iterator({ destroyOnReturn: false })) {
      size += part.length;
      if (size > 10 * 1024 * 1024) {
        res.writeHead(413, { Connection: 'close' }).end();
        return;
      }
      parts.push(part);
    }
    const result = pdf
      ? { pages: await readPdfMenu(Buffer.concat(parts)) }
      : await leerImagenWindows(Buffer.concat(parts), type);
    res
      .writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
      .end(JSON.stringify(result));
  } catch {
    res.writeHead(422).end();
  } finally {
    busy = false;
  }
}).listen(4181, '127.0.0.1', () => console.log('OCR local de Pide-Paga listo en 127.0.0.1:4181.'));
