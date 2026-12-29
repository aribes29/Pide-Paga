import { browserOcrAssets } from './ocr-browser-assets-generated.js';

type Reply = (body: BodyInit | null, status?: number, headers?: Record<string, string>) => Response;
export const browserOcrPrefix = '/ocr-assets/v1/';

// WebAssembly is allowed only on the OCR onboarding page and OCR worker scripts.
// External scripts, connections, blob workers and unsafe-eval remain forbidden.
export const browserOcrWorkerPolicy =
  "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'self'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'";

export function serveBrowserOcrAsset(path: string, reply: Reply) {
  const key = path.slice(browserOcrPrefix.length);
  if (!Object.hasOwn(browserOcrAssets, key)) return reply(null, 404);
  const bytes = Uint8Array.from(atob(browserOcrAssets[key]), (c) => c.charCodeAt(0));
  const contentType = /\.(?:mjs|js)$/.test(key)
    ? 'text/javascript; charset=utf-8'
    : key.endsWith('.wasm')
      ? 'application/wasm'
      : key.endsWith('.ttf')
        ? 'font/ttf'
        : key.includes('LICENSE') || key.endsWith('.txt')
          ? 'text/plain; charset=utf-8'
          : 'application/octet-stream';
  return reply(bytes, 200, {
    'Content-Type': contentType,
    'Content-Security-Policy': browserOcrWorkerPolicy,
    'Cache-Control': 'private, max-age=86400',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-Content-Type-Options': 'nosniff',
  });
}
