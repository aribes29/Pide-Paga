import { combinar } from './catalogo.mjs';
import { extraerCatalogoWeb } from './web-catalog.mjs';
import { enlacesCarta } from './web-table.mjs';
import { menuVariant } from './web-source-url.mjs';
const bytes = (s) => new TextEncoder().encode(s).length;
const key = (raw) => {
  const u = new URL(raw);
  return u.hostname.replace(/^www\./u, '') + (u.pathname.replace(/\/+$/u, '') || '/') + u.search;
};
const clearTracking = (value) => {
  const u = new URL(value);
  for (const k of [...u.searchParams.keys()])
    if (/^(?:utm_|mc_)/i.test(k) || /^(?:gclid|fbclid|dclid|msclkid)$/i.test(k))
      u.searchParams.delete(k);
  let path;
  try {
    path = decodeURIComponent(u.pathname);
  } catch {
    return '';
  }
  if (
    (u.search && !menuVariant(u)) ||
    /[%\\\u0000-\u0020]/u.test(path) ||
    /(?:^|\/)(?:admin|wp-admin|wp-json|api|login|signin|logout|register|account|cart|checkout|basket|order|orders|pedido|pedidos|reserva|reservas|book|booking|download|uploads)(?:\/|$)/i.test(
      path,
    ) ||
    /\.(?!html?(?:\/|$)|pdf$)[a-z0-9]{2,6}(?:\/|$)/i.test(path)
  )
    return '';
  return u.href;
};
function sameSite(value, root, validar) {
  const raw = validar(value),
    url = new URL(raw);
  if (url.hostname.replace(/^www\./u, '') !== root.hostname.replace(/^www\./u, ''))
    throw Error('Origen fuera del sitio autorizado');
  return raw;
}
export function extraerSitioWeb(result, source, validar) {
  const root = new URL(source);
  const entries = [{ url: source, html: result.html }];
  if (
    result.pages !== undefined &&
    (!Array.isArray(result.pages) ||
      result.pages.length > 3 ||
      (menuVariant(root) && result.pages.length > 0))
  )
    throw Error('Respuesta multipagina no valida');
  let total = bytes(result.html);
  const visited = new Set([key(source)]);
  for (const page of result.pages ?? []) {
    if (
      !page ||
      typeof page.url !== 'string' ||
      typeof page.html !== 'string' ||
      page.html.length > 1024 * 1024
    )
      throw Error('Pagina no valida');
    const url = sameSite(page.url, root, validar);
    if (new URL(url).search) throw Error('Url secundaria no valida');
    total += bytes(page.html);
    if (total > 1024 * 1024) throw Error('Tamaño conjunto excedido');
    if (visited.has(key(url))) continue;
    visited.add(key(url));
    entries.push({ url, html: page.html });
  }
  const readings = entries.map((p) => extraerCatalogoWeb(p.html, p.url));
  const draft = combinar(readings);
  // Preserve root branding; do not adopt author/site provider imagery from another page.
  if (readings[0].webIdentity) draft.webIdentity = readings[0].webIdentity;
  else delete draft.webIdentity;
  const webEvidence = {};
  for (let i = 0; i < readings.length; i++) {
    const reading = readings[i],
      url = entries[i].url;
    for (const field of ['nombre', 'direccion', 'telefono', 'email', 'descripcion', 'tipo']) {
      const value = reading.tienda[field];
      if (value && value !== 'otro') (webEvidence[field] ??= []).push({ url, value });
    }
    for (let day = 0; day < 7; day++)
      if (reading.horario[day])
        (webEvidence.horario ??= []).push({ url, day, value: reading.horario[day] });
  }
  for (let i = 0; i < readings.length; i++)
    for (const raw of readings[i].horarioFuente ?? []) {
      const entry = { url: entries[i].url, day: raw.day, value: raw.value };
      const arr = (webEvidence.horario ??= []);
      if (!arr.some((e) => e.url === entry.url && e.day === entry.day && e.value === entry.value))
        arr.push(entry);
    }
  const webWarnings = [];
  if (
    result.warnings !== undefined &&
    (!Array.isArray(result.warnings) || result.warnings.length > 3)
  )
    throw Error('Avisos web no validos');
  for (const w of result.warnings ?? []) {
    if (!w || typeof w.url !== 'string') continue;
    try {
      const url = sameSite(w.url, root, validar);
      webWarnings.push({
        url,
        code: [
          'web-url',
          'web-dns',
          'web-timeout',
          'web-http',
          'web-format',
          'web-limit',
          'web-redirect',
          'web-network',
        ].includes(w.code)
          ? w.code
          : 'web-network',
      });
    } catch {}
  }
  const webLimited = result.limited === true;
  const proposals = new Set(),
    pdfs = new Set();
  for (const entry of entries) {
    for (const candidate of enlacesCarta(
      entry.html,
      entry.url,
      (url) => clearTracking(validar(url)),
      32,
    )) {
      if (!candidate) continue;
      if (menuVariant(root) && new URL(candidate).origin === root.origin) continue;
      if (/\.pdf$/i.test(new URL(candidate).pathname)) {
        if (pdfs.size < 4) pdfs.add(candidate);
      } else if (!visited.has(key(candidate)) && proposals.size < 4) proposals.add(candidate);
    }
  }
  const dynamic = entries.some(
    (p) =>
      /id\s*=\s*["'](?:__next|root|app)["']/i.test(p.html) &&
      /<script\b[^>]*\bsrc\s*=/i.test(p.html),
  );
  const webCatalogStatus = draft.productos.length
    ? 'ready'
    : webWarnings.length || webLimited
      ? 'partial'
      : dynamic
        ? 'dynamic'
        : 'empty';
  if (draft.productos.length)
    draft.dudas = draft.dudas.filter((d) => !d.startsWith('No se encontró una carta estructurada'));
  if (draft.tienda.nombre || draft.tienda.direccion)
    draft.dudas = draft.dudas.filter(
      (d) => !d.startsWith('No se encontraron datos estructurados de comercio'),
    );
  return {
    draft,
    webPages: entries.map((p) => p.url),
    webWarnings,
    webLimited,
    webEvidence,
    webMenuLinks: [...proposals],
    webMenuPdfs: [...pdfs],
    webCatalogStatus,
  };
}
