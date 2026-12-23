import {
  readTrashConfirmation,
  trashConfirmDialog,
  trashConfirmPage,
  trashConfirmTrigger,
} from './trash-confirm.js';
import { backLink } from './back-link.js';
import { orderIdPattern } from './adapters/d1-orders.js';
import { d1DeliveryPoints } from './adapters/d1-delivery-points.js';
import type { DeliveryPoint } from './adapters/d1-delivery-points.js';
import { brasaSlug } from './brasa.js';
import type { Database } from './d1.js';
import {
  labelPoint,
  merchantNewPointUrl,
  merchantPointsUrl,
  merchantTrashUrl,
  pointCartPath,
} from './delivery-paths.js';
import { readBody } from './read-body.js';
import { qrPng, qrSvg } from './qr.js';
import { merchantPage } from './showcase.js';

const html = { 'Content-Type': 'text/html; charset=utf-8', 'Referrer-Policy': 'same-origin' };
const panelHeader = 'X-Pide-Paga-Panel';
const panelKind = 'delivery-points';
type Reply = (body: BodyInit | null, status?: number, headers?: Record<string, string>) => Response;
type Merchant = Readonly<{ slug: string; name: string; accessRole?: 'owner' | 'staff' }>;
type Draft = { kind: 'table' | 'pickup'; code: string; name: string; address: string };
const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );
const validPointId = new RegExp('^' + orderIdPattern + '$');
const typeFor = (slug: string) =>
  slug === brasaSlug ? 'table' : slug === 'noctiva' ? 'pickup' : null;
// The same PNG bytes serve the thumbnail, the poster and the download.
const qrDownloadName = (code: string) =>
  'pide-paga-' + (code.toLowerCase().replace(/[^a-z0-9_-]+/g, '-') || 'qr') + '.png';
const qrDownloadUrl = (qrPath: string) => qrPath + '?descargar=1';
const pointIcons = {
  print:
    '<path d="M6 9V3h12v6M6 17H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v7H6z"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  link: '<path d="M13 5h6v6m0-6-9 9"/><path d="M19 13v6H5V5h6"/>',
} as const;
const actionIcon = (kind: keyof typeof pointIcons, label: string) =>
  `<svg class="point-action-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${pointIcons[kind]}</svg><span class="point-action-label">${label}</span>`;
export const deliveryCss = `
.point-panel:focus{outline:none}.point-intro{max-width:62ch}.point-fields{max-width:38rem}
.point-list{list-style:none;padding:0;display:grid;gap:10px}
.point-item{padding:14px;border:1px solid var(--line,#d5ddd6);border-radius:14px;background:var(--surface,#fff);overflow-wrap:anywhere;display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"info qr" "actions actions";align-items:center;gap:12px}
.point-info{grid-area:info}.point-info p{margin:0 0 .35rem}.point-info .point-name{font-size:1.17em;margin:0 0 .35rem}
.point-thumb{grid-area:qr;display:block;justify-self:start;inline-size:max-content;padding:4px;background:#fff;border:1px solid #d5ddd6;border-radius:8px;line-height:0}
.point-qr-image{display:block;color-scheme:only light;background:white;image-rendering:pixelated}
.point-actions{grid-area:actions;display:flex;justify-content:flex-end;align-items:center;flex-wrap:nowrap;gap:6px}
.point-item .point-actions a,.point-item .point-actions button,.point-dialog button{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:.4rem .65rem;font-size:.88rem;text-decoration:none}
.point-item .point-actions a{border:1px solid var(--line,#d5ddd6);border-radius:10px;color:inherit;background:var(--bg,#f4f4f4)}
.point-item .point-actions .point-delete{min-width:44px}
.point-actions .point-action-icon,.point-delete svg{width:20px;height:20px;flex:none}
.point-actions .point-action-icon{display:none}
.point-actions>form{min-inline-size:0;margin:0}
.point-actions>a{white-space:nowrap}
@media(min-width:1050px){.point-item{grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);grid-template-areas:"info qr actions"}}
.point-item-pickup{justify-self:start;inline-size:fit-content;max-inline-size:100%;padding:10px;gap:8px 12px;grid-template-columns:82px minmax(0,1fr);grid-template-areas:"qr info" "actions actions"}
.point-item-pickup .point-info{min-inline-size:0;max-inline-size:26ch}
.point-item-pickup .point-info p:last-child{margin-bottom:0}
@media(max-width:739px){
  .point-item .point-actions{display:grid;grid-template-columns:repeat(4,minmax(44px,1fr));align-items:stretch}
  .point-item .point-actions :is(a,button){min-width:44px;width:100%;padding:.3rem}
  .point-actions .point-action-icon{display:block}
  .point-actions .point-action-label{display:none}
}
@media(min-width:740px){
  .point-list .point-item-pickup{padding-inline-end:1.5rem}
  .point-list .point-item:not(.point-item-pickup) .point-actions{padding-inline-end:10px}
  .point-item-pickup{grid-template-columns:82px minmax(0,max-content) max-content;grid-template-areas:"qr info actions"}
}
@media(min-width:1024px){
  .point-panel[data-merchant-width-aligned] .point-item-pickup{box-sizing:border-box;inline-size:var(--merchant-aligned-width);grid-template-columns:82px minmax(0,1fr) max-content}
  .point-panel[data-merchant-width-aligned] .point-item-pickup .point-info{max-inline-size:none}
}
.point-dialog{box-sizing:border-box;width:min(30rem,calc(100% - 24px));max-height:calc(100% - 24px);margin:auto;padding:20px;text-align:center;border:1px solid var(--line,#d5ddd6);border-radius:18px;background:var(--surface,#fff);color:inherit;overflow:auto}
.trash-list .trash-actions{display:flex;align-items:center;gap:.45rem}
.trash-list .trash-purge{display:grid;place-items:center;box-sizing:border-box;width:44px;height:44px;border:1px solid currentColor;border-radius:10px;text-decoration:none}
.trash-purge svg{width:20px;height:20px}
.trash-purge-buttons{display:flex;flex-wrap:wrap;justify-content:center;gap:.55rem}
.point-dialog::backdrop{background:#121019b8}.point-dialog h2{margin:0 0 12px;font-size:1.3rem;overflow-wrap:anywhere}
.point-dialog .point-qr-image{margin:0 auto 16px;width:min(100%,320px);height:auto;border-radius:4px}
.point-fields input,.point-fields select{max-width:none!important}.point-fields input[name=code]{text-transform:uppercase}
.point-fields.point-fields-pickup{display:grid;max-width:55.5rem;gap:.8rem;padding:clamp(.8rem,2.1vw,1.5rem)}
.point-pickup-field{display:flex;flex-direction:column;min-width:0;gap:.25rem}
.point-pickup-field label{margin:0}
.point-pickup-field input{width:100%;min-width:0;min-height:44px}
.point-pickup-field small{margin-top:.4rem}
.point-fields-pickup .point-pickup-submit{align-self:end;margin:0}
.point-pickup-submit button{min-height:44px}
@media(min-width:800px){
  .point-fields.point-fields-pickup{grid-template-columns:minmax(0,2.5fr) minmax(12rem,1fr);column-gap:clamp(1.25rem,3vw,3rem)}
  .point-pickup-name{grid-area:1/1}
  .point-pickup-code{grid-area:1/2}
  .point-pickup-address{grid-area:2/1}
  .point-pickup-submit{grid-area:2/2;justify-self:start}
}

html.point-poster{color-scheme:only light}
.point-card-page{background:#fffcf8;color:#242422;margin:0}
.point-paper{max-width:560px;margin:12px auto;padding:24px;text-align:center;border:1px solid #d5ddd6;border-radius:20px;background:#fff;color:#161616}
.point-paper img{display:block;width:min(100%,300px);height:auto;margin:14px auto;background:#fff;color-scheme:only light;forced-color-adjust:none;image-rendering:pixelated;print-color-adjust:exact;-webkit-print-color-adjust:exact}
.point-paper p{margin:.45rem 0}.point-paper .actions{justify-content:center}.point-paper h1{overflow-wrap:anywhere}
.point-paper .point-short-url{overflow-wrap:anywhere;font-size:.78rem;color:#414141}.point-paper .point-kicker{font-weight:700}
@media print{
  .point-card-page{background:#fff!important;color:#000!important;margin:0}
  .point-paper{break-inside:avoid;width:95mm;max-width:95mm;margin:0 auto;border:1px solid #444;border-radius:0;padding:6mm}
  .point-paper img{width:63mm}
  .point-paper .no-print{display:none!important}
  .point-paper a{color:inherit;text-decoration:none}
}
`;

function pointForm(
  shop: Merchant,
  draft: Draft,
  fragment: boolean,
  error?: string,
  created = false,
) {
  const fixed = typeFor(shop.slug);
  const title =
    fixed === 'table'
      ? 'Añadir mesa'
      : fixed === 'pickup'
        ? 'Añadir punto de recogida'
        : 'Añadir punto de entrega';
  const notice = error
    ? `<p class="notice error" role="alert">${esc(error)}</p>`
    : created
      ? `<p class="point-toast" role="status" data-point-toast data-notice-query="creado">Punto guardado.</p>`
      : '';
  const inlineError =
    fixed === 'pickup' && error
      ? '<p id="point-field-notice" class="point-field-notice" role="alert">' + esc(error) + '</p>'
      : '';
  const code = `<label for="point-code">${fixed === 'table' ? 'Número o código de mesa' : 'Código del punto'}</label><input id="point-code" name="code" maxlength="32" required aria-describedby="point-code-hint${inlineError ? ' point-field-notice' : ''}" value="${esc(draft.code)}" placeholder="${fixed === 'table' ? '07' : 'CENTRO'}"><small id="point-code-hint">Letras, números, guion o guion bajo.</small>`;
  const name = `<label for="point-name">Nombre del comercio colaborador${fixed ? '' : ' (para recogida)'}</label><input id="point-name" name="name" maxlength="120"${fixed ? ' required' : ''} value="${esc(draft.name)}">`;
  const address = `<label for="point-address">Dirección (opcional)</label><input id="point-address" name="address" maxlength="240" value="${esc(draft.address)}">`;
  const submit = '<button type="submit">Guardar y generar QR</button>';
  const fields =
    fixed === 'pickup'
      ? `<div class="point-pickup-field point-pickup-name">${name}</div>
    <div class="point-pickup-field point-pickup-code">${code}${inlineError}</div>
    <div class="point-pickup-field point-pickup-address">${address}</div>
    <div class="actions point-pickup-submit">${submit}</div>`
      : code + (fixed === 'table' ? '' : name + address) + `<div class="actions">${submit}</div>`;
  return pointScreen(
    shop,
    title,
    `${fixed === 'pickup' ? '' : `<p class="point-intro">${fixed === 'table' ? 'Registra el código de cada mesa y coloca su QR impreso en la mesa correspondiente.' : 'Registra una mesa o un punto de recogida. Cada punto tendrá su propio QR.'}</p>`}${inlineError ? '' : notice}
  <form class="point-fields${fixed === 'pickup' ? ' point-fields-pickup' : ''}" data-point-async action="${merchantNewPointUrl(shop.slug)}" method="post">
    ${fixed ? `<input type="hidden" name="kind" value="${fixed}">` : `<label for="point-kind">Tipo de punto</label><select name="kind" id="point-kind"><option value="table"${draft.kind === 'table' ? ' selected' : ''}>Mesa</option><option value="pickup"${draft.kind === 'pickup' ? ' selected' : ''}>Recogida</option></select>`}
    ${fields}
  </form>`,
    fragment,
    true,
  );
}

function pointList(shop: Merchant, points: DeliveryPoint[], removed: boolean, fragment: boolean) {
  const base = merchantPointsUrl(shop.slug),
    fixed = typeFor(shop.slug);
  const title =
    fixed === 'table'
      ? 'Mesas y sus QR'
      : fixed === 'pickup'
        ? 'Puntos de recogida'
        : 'Puntos de entrega';
  const notice = removed
    ? '<p class="notice success" role="status" data-notice-query="borrado">Punto enviado a la papelera. Su QR ya no está disponible.</p>'
    : '';
  const itemHeading = fixed === 'table' ? 'h3' : 'h2';
  const list = points.length
    ? `<ul class="point-list">${points
        .map((p) => {
          const route = base + '/' + p.id,
            label = esc(labelPoint(p)),
            qr = route + '/qr-png',
            posterLink = route + '/cartel';
          const pickup = p.kind === 'pickup';
          const info = `<div class="point-info"><${itemHeading} class="point-name">${label}</${itemHeading}>
        ${pickup ? `<p>Código: ${esc(p.code)}</p>` : ''}${p.address ? `<p>${esc(p.address)}</p>` : ''}</div>`;
          const thumb = `<a class="point-thumb" href="${posterLink}" data-point-preview data-point-label="${label}" data-point-image="${qr}" aria-label="Ampliar QR de ${label}"><img class="point-qr-image" src="${qr}" width="72" height="72" loading="lazy" decoding="async" alt=""></a>`;
          return `<li class="point-item${pickup ? ' point-item-pickup' : ''}">
      ${pickup ? thumb + info : info + thumb}
      <div class="point-actions">
        <a href="${posterLink}?imprimir=1" target="_blank" rel="noopener" aria-label="Imprimir${pickup ? ' QR' : ''}" title="Imprimir QR">${actionIcon('print', shop.slug === 'noctiva' ? 'Imprimir' : pickup ? 'Imprimir QR' : 'Imprimir')}</a>
        <a href="${qrDownloadUrl(qr)}" download="${qrDownloadName(p.code)}" aria-label="Descargar${pickup ? ' QR' : ''}" title="Descargar QR">${actionIcon('download', shop.slug === 'noctiva' ? 'Descargar' : pickup ? 'Descargar QR' : 'Descargar')}</a>
        <a href="${esc(pointCartPath(shop.slug, p.id))}" target="_blank" rel="noopener" aria-label="Abrir enlace" title="Abrir enlace">${actionIcon('link', shop.slug === 'noctiva' ? 'Abrir' : 'Abrir enlace')}</a>
        <form class="compact-form" data-point-async action="${route}/borrar" method="post"><button type="submit" class="danger-button point-delete" aria-label="Borrar ${label}" title="Borrar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3m4 0-1 15H6L5 6m5 4v7m4-7v7"/></svg>${shop.slug === 'noctiva' ? '<span class="point-delete-label">Borrar</span>' : ''}</button></form>
      </div>
    </li>`;
        })
        .join(
          '',
        )}</ul><dialog class="point-dialog" data-point-dialog aria-labelledby="point-dialog-title">
    <h2 id="point-dialog-title"></h2><img class="point-qr-image" width="320" height="320" alt="Código QR">
    <form method="dialog"><button type="submit" autofocus>Cerrar</button></form>
  </dialog>`
    : '<p>Todavía no hay puntos registrados.</p>';
  const content =
    fixed === 'table'
      ? `<section aria-labelledby="point-list-title"><h2 id="point-list-title">Mesas registradas</h2>${list}</section>`
      : list;
  return pointScreen(shop, title, notice + content, fragment);
}

function pointScreen(
  shop: Merchant,
  title: string,
  content: string,
  fragment: boolean,
  creating = false,
) {
  const panel = `<div class="point-panel" data-point-panel tabindex="-1">${content}</div>`;
  if (fragment) return panel;
  return merchantPage(shop.name, title, panel, {
    quietHeading: shop.slug === 'noctiva',
    nav: { slug: shop.slug, active: creating ? 'new-point' : 'points', canManage: true },
  });
}

const pointPurgeTitle = '¿Eliminar el punto definitivamente?';
const pointPurgeWarning = (label: string) =>
  `Vas a eliminar «${label}» y su QR. No podrás recuperarlo. Los pedidos anteriores conservarán los datos del punto.`;

export function pointTrashSection(
  slug: string,
  points: readonly DeliveryPoint[],
  status: string | null,
  page: number,
  hasNext: boolean,
) {
  const base = merchantTrashUrl(slug);
  const notices: Readonly<Record<string, string>> = {
    recuperado: 'Punto recuperado. Su QR original vuelve a funcionar.',
    duplicado: 'No se pudo recuperar el punto: ya hay otro activo con ese código.',
  };
  const notice =
    status && Object.hasOwn(notices, status)
      ? `<p class="notice ${status === 'duplicado' ? 'error' : 'success'}" role="${status === 'duplicado' ? 'alert' : 'status'}" data-notice-query="punto">${notices[status]}</p>`
      : '';
  const rows = points
    .map((point) => {
      const route = merchantPointsUrl(slug) + '/' + point.id,
        label = labelPoint(point);
      const purge = {
        action: route + '/eliminar',
        dialogId: 'point-purge-' + point.id,
        label,
        title: pointPurgeTitle,
        warning: pointPurgeWarning(label),
      };
      return `<li><div><strong>${esc(label)}</strong>${point.kind === 'pickup' ? `<span class="trash-price">Código: ${esc(point.code)}</span>` : ''}</div>
      <div class="trash-actions">
        <form class="compact-form" action="${route}/recuperar" method="post"><button type="submit">Recuperar<span class="sr-only"> ${esc(label)}</span></button></form>
        ${trashConfirmTrigger(purge)}
      </div>${trashConfirmDialog(purge)}</li>`;
    })
    .join('');
  return `<section class="inventory${slug === 'noctiva' ? ' utility-trash' : ''}" aria-labelledby="point-trash-title"><div class="trash-heading"><h2 id="point-trash-title">Puntos de entrega borrados</h2>${slug === 'noctiva' && points.length ? `<span class="trash-count" aria-label="${points.length} ${points.length === 1 ? 'elemento' : 'elementos'}${page > 1 || hasNext ? ' en esta página' : ''}">${points.length}</span>` : ''}</div>${notice}
    ${rows ? `<ul class="trash-list">${rows}</ul>` : '<p>No hay puntos de entrega borrados.</p>'}
    ${page > 1 || hasNext ? `<nav class="catalog-pages" aria-label="Páginas de puntos borrados">${page > 1 ? `<a href="${base}?pagina-puntos=${page - 1}">Anteriores</a>` : ''}${hasNext ? `<a href="${base}?pagina-puntos=${page + 1}">Siguientes</a>` : ''}</nav>` : ''}
  </section>`;
}

function poster(shop: Merchant, point: DeliveryPoint, publicLink: string) {
  const base = merchantPointsUrl(shop.slug),
    png = base + '/' + point.id + '/qr-png',
    label = esc(labelPoint(point));
  // Auto-darkening can invert or dim the QR finder patterns. Opt out on the printable poster only.
  return `<!doctype html><html lang="es" class="point-poster"><head><meta charset="utf-8"><meta name="color-scheme" content="only light"><meta name="viewport" content="width=device-width,initial-scale=1"><title>QR · ${label}</title><link rel="stylesheet" href="/comercio-productos.css"><link rel="stylesheet" href="/puntos-entrega.css"><script type="module" src="/puntos-entrega.js"></script></head>
  <body class="point-card-page"><main class="point-paper"><p class="point-kicker">${esc(shop.name)}</p><h1>${label}</h1>
    ${point.address ? `<p>${esc(point.address)}</p>` : ''}<img src="${png}" width="300" height="300" alt="Código QR de ${label}">
    <p>Escanea para abrir la carta en Pide-Paga.</p>
    <div class="no-print"><p><a class="point-short-url" href="${esc(publicLink)}">Abrir el enlace del QR</a></p>
    <div class="actions"><button type="button" data-print-point>Imprimir cartel</button><a href="${qrDownloadUrl(png)}" download="${qrDownloadName(point.code)}">Descargar QR</a></div>
    ${backLink(base, 'Volver a puntos de entrega')}</div>
  </main></body></html>`;
}

export async function merchantPoints(
  req: Request,
  db: Database,
  shop: Merchant,
  tokenHash: string,
  now: number,
  match: RegExpExecArray,
  reply: Reply,
) {
  if (shop.accessRole !== 'owner') return reply(null, 403);
  const base = merchantPointsUrl(shop.slug),
    scope = { slug: shop.slug, tokenHash, now },
    repo = d1DeliveryPoints(db);
  const [, , id, action] = match;
  const allowed =
    !id || action === 'eliminar'
      ? ['GET', 'POST']
      : action === 'borrar' || action === 'recuperar'
        ? ['POST']
        : ['GET'];
  if (!allowed.includes(req.method)) return reply(null, 405, { Allow: allowed.join(', ') });
  const post = req.method === 'POST';
  const requestUrl = new URL(req.url);
  if (
    post &&
    (req.headers.get('Origin') !== requestUrl.origin ||
      !['same-origin', null].includes(req.headers.get('Sec-Fetch-Site')))
  )
    return reply(null, 403);
  const fragment = req.headers.get(panelHeader) === panelKind;
  const panelHeaders = {
    ...html,
    Vary: panelHeader,
    'Cache-Control': 'private, no-store',
    ...(fragment ? { [panelHeader]: panelKind } : {}),
  };
  const fixed = typeFor(shop.slug);
  let draft: Draft = { kind: fixed ?? 'table', code: '', name: '', address: '' };
  if (id) {
    if (action === 'borrar') {
      if (!(await repo.archive(scope, id))) return reply(null, 404);
      return reply(null, 303, { Location: base + '?borrado=1' });
    }
    const p = await repo.get(scope, id);
    if (action === 'recuperar' || action === 'eliminar') {
      if (!p || p.active) return reply(null, 404);
      const trash = merchantTrashUrl(shop.slug);
      if (action === 'recuperar') {
        const restored = await repo.restore(scope, id);
        const conflict = !restored && (await repo.get(scope, id))?.active === 0;
        return restored || conflict
          ? reply(null, 303, {
              Location: trash + '?punto=' + (restored ? 'recuperado' : 'duplicado'),
            })
          : reply(null, 404);
      }
      if (!post) {
        const body = trashConfirmPage(requestUrl.pathname, trash, pointPurgeWarning(labelPoint(p)));
        return reply(
          merchantPage(shop.name, pointPurgeTitle, body, {
            nav: { slug: shop.slug, active: 'trash', canManage: true },
          }),
          200,
          panelHeaders,
        );
      }
      const invalid = await readTrashConfirmation(req);
      if (invalid) return reply(null, invalid);
      return (await repo.purge(scope, id))
        ? reply(null, 303, { Location: trash })
        : reply(null, 404);
    }
    if (!p?.active) return reply(null, 404);
    const link = new URL(pointCartPath(shop.slug, p.id), requestUrl.origin).href;
    if (action === 'qr-png')
      return reply(await qrPng(link), 200, {
        'Content-Type': 'image/png',
        'Cross-Origin-Resource-Policy': 'same-origin',
        ...(requestUrl.searchParams.get('descargar') === '1'
          ? { 'Content-Disposition': 'attachment; filename="' + qrDownloadName(p.code) + '"' }
          : {}),
      });
    if (action === 'qr')
      return reply(qrSvg(link), 200, {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Cross-Origin-Resource-Policy': 'same-origin',
      });
    return reply(poster(shop, p, link), 200, html);
  }
  if (!post) {
    const params = requestUrl.searchParams;
    if (params.get('vista') === 'nuevo') {
      const id = params.get('creado');
      const created = id && validPointId.test(id) ? await repo.get(scope, id) : null;
      return reply(
        pointForm(shop, draft, fragment, undefined, Boolean(created?.active)),
        200,
        panelHeaders,
      );
    }
    const points = await repo.list(scope);
    return reply(
      pointList(shop, points, params.get('borrado') === '1', fragment),
      200,
      panelHeaders,
    );
  }
  if (
    req.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !==
    'application/x-www-form-urlencoded'
  )
    return reply(null, 415);
  const body = await readBody(req, 2048);
  if (typeof body === 'number') return reply(null, body);
  const fields = new URLSearchParams(await body.text()),
    kind = fields.get('kind');
  const code = (fields.get('code') ?? '').trim().toUpperCase(),
    name = (fields.get('name') ?? '').trim(),
    address = (fields.get('address') ?? '').trim();
  draft = {
    kind: fixed ?? (kind === 'pickup' ? 'pickup' : 'table'),
    code: code.slice(0, 32),
    name: name.slice(0, 120),
    address: address.slice(0, 240),
  };
  if (
    (kind !== 'table' && kind !== 'pickup') ||
    (fixed && fixed !== kind) ||
    ['kind', 'code', 'name', 'address'].some((key) => fields.getAll(key).length > 1) ||
    !/^[A-Z0-9][A-Z0-9_-]{0,31}$/.test(code) ||
    name.length > 120 ||
    address.length > 240 ||
    /[\x00-\x1f\x7f]/.test(name + address) ||
    (kind === 'pickup' && !name)
  ) {
    return reply(
      pointForm(
        shop,
        draft,
        fragment,
        'Revisa el código y, para recogida, indica el nombre del comercio.',
      ),
      422,
      panelHeaders,
    );
  }
  const created = await repo.add(scope, {
    id: crypto.randomUUID(),
    kind,
    code,
    name: kind === 'pickup' ? name : null,
    address: kind === 'pickup' && address ? address : null,
  });
  return created
    ? reply(null, 303, { Location: merchantNewPointUrl(shop.slug) + '&creado=' + created.id })
    : reply(
        pointForm(
          shop,
          draft,
          fragment,
          'Ese código ya está registrado en esta tienda, o la sesión ya no permite guardarlo. Usa otro código.',
        ),
        409,
        panelHeaders,
      );
}
