import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { request } from 'node:https';
import { enlacesRelevantes, enlacesCarta } from './web-table.mjs';
import { menuVariant } from './web-source-url.mjs';

const MAX_BYTES = 1024 * 1024;
const MAX_MS = 8000;
function webError(code, message) {
  return Object.assign(Error(message), { webCode: code });
}
export function webFailureCode(error) {
  const allowed = [
    'web-url',
    'web-dns',
    'web-timeout',
    'web-http',
    'web-format',
    'web-limit',
    'web-redirect',
    'web-network',
  ];
  if (allowed.includes(error?.webCode)) return error.webCode;
  if (error?.name === 'AbortError' || error?.name === 'TimeoutError' || error?.code === 'ETIMEDOUT')
    return 'web-timeout';
  if (['ENOTFOUND', 'EAI_AGAIN', 'ENODATA'].includes(error?.code)) return 'web-dns';
  return 'web-network';
}
const blockedSuffixes = [
  'localhost',
  'local',
  'localdomain',
  'internal',
  'lan',
  'home',
  'corp',
  'test',
  'invalid',
  'example',
  'onion',
  'arpa',
];

/** Limita el primer importador al documento HTTPS público indicado por el comercio. */
export function publicWebUrl(raw) {
  if (typeof raw !== 'string' || raw.length > 2000 || /[\s\u0000-\u001f]/u.test(raw.trim()))
    throw webError('web-url', 'URL no válida.');
  let url;
  try {
    url = new URL(raw.trim());
  } catch {
    throw webError('web-url', 'URL no válida.');
  }
  const host = url.hostname.toLowerCase();
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    (url.port && url.port !== '443') ||
    url.hash ||
    isIP(host) ||
    host.startsWith('[') ||
    host.endsWith('.') ||
    !host.includes('.') ||
    blockedSuffixes.some((suffix) => host === suffix || host.endsWith('.' + suffix)) ||
    host.split('.').some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/u.test(label))
  ) {
    throw webError('web-url', 'Usa una dirección web HTTPS pública sin credenciales.');
  }
  return url;
}

/** Todos los resultados IPv4 deben ser públicos; nunca elegimos una dirección privada de una lista mixta. */
export function isPublicIpv4(address) {
  if (isIP(address) !== 4) return false;
  const [a, b, c] = address.split('.').map(Number);
  return !(
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113)
  );
}

async function resolvePublic(host, resolve, signal) {
  signal.throwIfAborted();
  const addresses = await Promise.race([
    resolve(host, { family: 4, all: true, verbatim: true }),
    new Promise((_, reject) =>
      signal.addEventListener(
        'abort',
        () => reject(webError('web-timeout', 'Tiempo de espera agotado.')),
        {
          once: true,
        },
      ),
    ),
  ]);
  if (
    !Array.isArray(addresses) ||
    !addresses.length ||
    addresses.some((a) => a.family !== 4 || !isPublicIpv4(a.address))
  ) {
    throw webError('web-dns', 'La web no tiene una dirección pública IPv4 verificable.');
  }
  return addresses[0].address;
}

function readHttps({ url, address, signal, maxBytes, image = false, robots = false }) {
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        method: 'GET',
        family: 4,
        autoSelectFamily: false,
        agent: false,
        signal,
        // La resolución queda fijada a la IP validada. TLS sigue verificando el nombre original.
        lookup: (_hostname, options, done) =>
          options?.all ? done(null, [{ address, family: 4 }]) : done(null, address, 4),
        headers: {
          Accept: robots
            ? 'text/plain'
            : image
              ? 'image/jpeg, image/png, image/webp'
              : 'text/html, application/xhtml+xml',
          'Accept-Encoding': 'identity',
          'User-Agent': 'Pide-Paga-WebImport/1.0',
          'Cache-Control': 'no-store',
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (robots && [404, 410].includes(status)) {
          res.destroy();
          resolve({ status, html: '' });
          return;
        }
        if ([301, 302, 303, 307, 308].includes(status)) {
          res.destroy();
          resolve({ status, location: res.headers.location });
          return;
        }
        const media = String(res.headers['content-type'] || '')
          .split(';')[0]
          .trim()
          .toLowerCase();
        const encoding = String(res.headers['content-encoding'] || 'identity').toLowerCase();
        const length = Number(res.headers['content-length'] || 0);
        if (
          status !== 200 ||
          !(
            image
              ? ['image/jpeg', 'image/png', 'image/webp']
              : robots
                ? ['text/plain']
                : ['text/html', 'application/xhtml+xml']
          ).includes(media) ||
          encoding !== 'identity' ||
          length > maxBytes
        ) {
          res.destroy();
          reject(
            webError(
              status !== 200 ? 'web-http' : length > maxBytes ? 'web-limit' : 'web-format',
              'La web no devolvió un documento HTML permitido o supera el límite.',
            ),
          );
          return;
        }
        let size = 0;
        const chunks = [];
        res.on('data', (chunk) => {
          size += chunk.length;
          if (size > maxBytes) {
            res.destroy();
            reject(webError('web-limit', 'Documento demasiado grande.'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('error', reject);
        res.on('end', () => {
          if (image) {
            resolve({ status, media, bytes: Buffer.concat(chunks) });
            return;
          }
          try {
            resolve({
              status,
              html: new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)),
            });
          } catch {
            reject(webError('web-format', 'La codificación de la web no es compatible.'));
          }
        });
      },
    );
    req.on('error', reject);
    req.end();
  });
}

function sameHost(a, b) {
  return a.replace(/^www\./u, '') === b.replace(/^www\./u, '');
}

/**
 * El adaptador solo devuelve texto HTML al extractor de datos. No interpreta scripts,
 * no descarga imágenes, no reenvía cookies/secretos, no sigue enlaces de la página.
 * Resolver y transporte inyectables para pruebas sin red.
 */
export async function readPublicWebsite(
  raw,
  {
    resolve = lookup,
    fetchDocument = readHttps,
    signal = AbortSignal.timeout(MAX_MS),
    maxBytes = MAX_BYTES,
    allowRedirect = () => true,
  } = {},
) {
  let url = publicWebUrl(raw);
  const originalHost = url.hostname;
  for (let hop = 0; hop <= 1; hop++) {
    const address = await resolvePublic(url.hostname, resolve, signal);
    signal.throwIfAborted();
    const response = await fetchDocument({ url, address, signal, maxBytes });
    if (
      response.status === 200 &&
      typeof response.html === 'string' &&
      Buffer.byteLength(response.html, 'utf8') <= maxBytes
    ) {
      return { url: url.href, html: response.html };
    }
    if (
      ![301, 302, 303, 307, 308].includes(response.status) ||
      typeof response.location !== 'string' ||
      hop === 1
    )
      throw webError(
        'web-redirect',
        'No se pudo leer la web. Introduce la URL final del menú o sube la carta.',
      );
    const next = publicWebUrl(new URL(response.location, url).href);
    if (!sameHost(originalHost, next.hostname) || !allowRedirect(next))
      throw webError(
        'web-redirect',
        'La web redirige a otro dominio. Introduce la URL final si pertenece a tu comercio.',
      );
    url = next;
  }
  throw Error('No se pudo leer la web.');
}

// Only explicit public HTML navigation, not arbitrary resources or operational routes.
function crawlUrl(raw, origin) {
  const url = publicWebUrl(raw);
  if (!sameHost(origin.hostname, url.hostname)) return '';
  for (const key of [...url.searchParams.keys()])
    if (/^(?:utm_|mc_)/i.test(key) || /^(?:gclid|fbclid|dclid|msclkid)$/i.test(key))
      url.searchParams.delete(key);
  if (url.search) return '';
  let path;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    return '';
  }
  if (
    /[%\\\u0000-\u0020]/u.test(path) ||
    /(?:^|\/)(?:admin|wp-admin|wp-json|api|login|signin|logout|register|account|cart|checkout|basket|order|orders|pedido|pedidos|reserva|reservas|book|booking|download|uploads)(?:\/|$)/i.test(
      path,
    ) ||
    /\.(?!html?(?:\/|$))[a-z0-9]{2,6}(?:\/|$)/i.test(path)
  )
    return '';
  return url.href;
}
export async function readPublicSite(raw, { resolve = lookup, fetchDocument = readHttps } = {}) {
  const origin = publicWebUrl(raw),
    signal = AbortSignal.timeout(12_000),
    maxPages = 4,
    maxDepth = 2;
  for (const key of [...origin.searchParams.keys()])
    if (/^(?:utm_|mc_)/i.test(key) || /^(?:gclid|fbclid|dclid|msclkid)$/i.test(key))
      origin.searchParams.delete(key);
  if (origin.search) {
    if (!menuVariant(origin))
      throw webError('web-url', 'URL de carta con parametros no admitidos.');
    await checkRobots(origin, resolve, fetchDocument, signal);
    // Explicit branch menu is a different catalogue. Do not mix it with the generic chain.
    const page = await readPublicWebsite(origin.href, {
      resolve,
      fetchDocument,
      signal,
      allowRedirect: () => false,
    });
    if (page.url !== origin.href) throw webError('web-redirect', 'La carta de sucursal redirige.');
    return { ...page, pages: [], warnings: [], limited: false };
  }
  const first = await readPublicWebsite(origin.href, {
    resolve,
    fetchDocument,
    signal,
    allowRedirect: (u) => crawlUrl(u.href, origin) === u.href,
  });
  const visitKey = (raw) => {
    const u = new URL(raw);
    return u.hostname.replace(/^www\./u, '') + (u.pathname.replace(/\/+$/u, '') || '/') + u.search;
  };
  const visited = new Set([visitKey(origin.href), visitKey(first.url)]);
  const pages = [],
    warnings = [];
  let limited = false,
    remaining = MAX_BYTES - Buffer.byteLength(first.html, 'utf8'),
    attempts = 1;
  const queue = [];
  const enqueue = (page, depth) => {
    const links = [
      ...new Set([
        ...enlacesCarta(page.html, page.url, (url) => crawlUrl(url, origin), 32),
        ...enlacesRelevantes(page.html, page.url, (url) => crawlUrl(url, origin)),
      ]),
    ];
    for (const link of links)
      if (!visited.has(visitKey(link)) && !queue.some((q) => visitKey(q.url) === visitKey(link))) {
        if (depth > maxDepth) limited = true;
        else queue.push({ url: link, depth });
      }
  };
  enqueue(first, 1);
  while (queue.length && attempts < maxPages && remaining > 0 && !signal.aborted) {
    const next = queue.shift();
    if (visited.has(visitKey(next.url))) continue;
    visited.add(visitKey(next.url));
    attempts++;
    const allowance = Math.min(remaining, 384 * 1024);
    try {
      const page = await readPublicWebsite(next.url, {
        resolve,
        fetchDocument,
        signal,
        maxBytes: allowance,
        allowRedirect: (u) => crawlUrl(u.href, origin) === u.href,
      });
      remaining -= Buffer.byteLength(page.html, 'utf8');
      if (visited.has(visitKey(page.url)) && visitKey(page.url) !== visitKey(next.url)) continue;
      visited.add(visitKey(page.url));
      pages.push(page);
      enqueue(page, next.depth + 1);
    } catch (error) {
      remaining -= allowance;
      warnings.push({ url: next.url, code: webFailureCode(error) });
    }
  }
  return { ...first, pages, warnings, limited: limited || queue.length > 0 || signal.aborted };
}

/** Imagen candidata expresamente elegida del sitio propio; sin otros dominios o redirecciones. */
export async function readPublicImage(
  raw,
  source,
  kind,
  { resolve = lookup, fetchDocument = readHttps } = {},
) {
  const url = publicWebUrl(raw),
    origin = publicWebUrl(source);
  if (!sameHost(origin.hostname, url.hostname) || !['logo', 'cabecera', 'producto'].includes(kind))
    throw Error('Imagen fuera de la web propia.');
  const signal = AbortSignal.timeout(MAX_MS),
    maxBytes = kind === 'logo' ? 180_000 : kind === 'producto' ? 500_000 : 600_000;
  const address = await resolvePublic(url.hostname, resolve, signal);
  signal.throwIfAborted();
  const result = await fetchDocument({ url, address, signal, maxBytes, image: true });
  if (
    result.status !== 200 ||
    !Buffer.isBuffer(result.bytes) ||
    result.bytes.length > maxBytes ||
    !['image/jpeg', 'image/png', 'image/webp'].includes(result.media)
  )
    throw Error('Imagen no disponible o demasiado grande.');
  const b = result.bytes;
  const valid =
    result.media === 'image/jpeg'
      ? b.length >= 4 && b[0] === 255 && b[1] === 216 && b[2] === 255
      : result.media === 'image/png'
        ? b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
        : b.length >= 12 &&
          b.toString('ascii', 0, 4) === 'RIFF' &&
          b.toString('ascii', 8, 12) === 'WEBP';
  if (!valid) throw Error('El contenido no coincide con el tipo de imagen.');
  return { mime: result.media, base64: b.toString('base64') };
}

// Conservative robots check: apply generic and matching importer/Cloudflare groups, not unrelated bots.
// Browser Run's remote resolver cannot be pinned; only administrator-reviewed hosts may be enabled.
export function robotsAllowsRender(raw, url) {
  if (typeof raw !== 'string' || raw.length > 64 * 1024) return false;
  const path = url.pathname + url.search;
  let agents = [],
    sawRules = false;
  for (const line of raw.split(/\r?\n/)) {
    const parts = line.split('#')[0].trim();
    if (!parts) continue;
    const agent = /^user-agent\s*:\s*(.*?)\s*$/i.exec(parts);
    if (agent) {
      if (sawRules) agents = [];
      agents.push(agent[1].toLowerCase());
      sawRules = false;
      continue;
    }
    sawRules = true;
    const applies =
      !agents.length ||
      agents.some(
        (a) =>
          a === '*' ||
          a === 'pide-paga-webimport' ||
          'pide-paga-webimport'.startsWith(a) ||
          a.startsWith('cloudflare'),
      );
    if (!applies) continue;
    // Reject crawl-delay because Quick Actions can issue concurrent requests.
    if (
      /^crawl-delay\s*:\s*(?:[1-9]|0\.\d*[1-9])/i.test(parts) ||
      /^content-signal\s*:/i.test(parts)
    )
      return false;
    const match = /^disallow\s*:\s*(.*?)\s*$/i.exec(parts);
    if (!match || !match[1]) continue;
    try {
      const pattern = match[1];
      if (!pattern.startsWith('/')) return false;
      const end = pattern.endsWith('$');
      const escaped = (end ? pattern.slice(0, -1) : pattern)
        .split('*')
        .map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('.*');
      if (new RegExp('^' + escaped + (end ? '$' : '')).test(path)) return false;
    } catch {
      return false;
    }
  }
  return true;
}
async function checkRobots(url, resolve, fetchDocument, signal) {
  const robotsUrl = new URL('/robots.txt', url.origin);
  const address = await resolvePublic(robotsUrl.hostname, resolve, signal);
  const rules = await fetchDocument({
    url: robotsUrl,
    address,
    signal,
    maxBytes: 64 * 1024,
    robots: true,
  });
  if (![200, 404, 410].includes(rules.status) || !robotsAllowsRender(rules.html, url))
    throw webError('web-http', 'La web no autoriza esta lectura automatica.');
}
export async function checkPublicRender(raw, { resolve = lookup, fetchDocument = readHttps } = {}) {
  const url = publicWebUrl(raw),
    signal = AbortSignal.timeout(MAX_MS);
  if (url.search) throw webError('web-url', 'URL de render no valida.');
  await checkRobots(url, resolve, fetchDocument, signal);
  const first = await readPublicWebsite(url.href, {
    resolve,
    fetchDocument,
    signal,
    allowRedirect: () => false,
  });
  if (first.url !== url.href || /<meta\b[^>]*http-equiv\s*=\s*["']?refresh/i.test(first.html))
    throw webError('web-redirect', 'La web redirige.');
  return { url: url.href, allowed: true };
}
