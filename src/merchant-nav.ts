import { merchantNewPointUrl, merchantPointsUrl, merchantTrashUrl } from './delivery-paths.js';

export type MerchantSection =
  | 'products'
  | 'new-product'
  | 'orders'
  | 'points'
  | 'new-point'
  | 'trash'
  | 'settings'
  | 'extras'
  | 'design'
  | 'tables';
export type MerchantNavigation = Readonly<{
  slug: string;
  active: MerchantSection;
  canManage: boolean;
  count?: number;
  canManageTables?: boolean;
}>;
const icons: Record<MerchantSection, string> = {
  tables: 'M4 5h16v14H4z M8 2v3 M16 2v3 M8 19v3 M16 19v3',
  design: 'M3 4h18v16H3z M3 9h18 M9 9v11',
  products: 'M3 7l9-4 9 4v10l-9 4-9-4z M3 7l9 4 9-4 M12 11v10',
  'new-product': 'M3 7l7-4 7 4v5 M3 7v10l7 4 3-2 M3 7l7 4 7-4 M10 11v10 M18 14v8 M14 18h8',
  orders: 'M7 4h10 M7 4v3h10V4 M7 5H5v16h14V5h-2 M8 11h8 M8 15h8',
  points: 'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0z M12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  'new-point':
    'M13 18l-3 3s-7-6-7-11a7 7 0 0 1 14 0 M10 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M18 14v8 M14 18h8',
  trash: 'M3 6h18M9 6V3h6v3m4 0-1 14H6L5 6m5 4v6m4-6v6',
  extras: 'M12 3v18 M3 12h18 M5.6 5.6l12.8 12.8 M18.4 5.6 5.6 18.4',
  settings:
    'm10 3-.6 2.4-2 .9-2.2-1.1-2 2 1.1 2.2-.9 2L1 12v2.8l2.4.6.9 2-1.1 2.2 2 2 2.2-1.1 2 .9.6 2.4h2.8l.6-2.4 2-.9 2.2 1.1 2-2-1.1-2.2.9-2 2.4-.6V12l-2.4-.6-.9-2 1.1-2.2-2-2-2.2 1.1-2-.9L12.8 3z M11.4 10.1a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6z',
};
const mobileLabels: Record<MerchantSection, string> = {
  tables: 'Mesas',
  design: 'Diseño',
  products: 'Productos',
  'new-product': 'Nuevo',
  orders: 'Pedidos',
  points: 'Entrega',
  'new-point': 'Nuevo punto',
  extras: 'Extras',
  trash: 'Papelera',
  settings: 'Ajustes',
};
export function merchantNav({
  slug,
  active,
  canManage,
  count,
  canManageTables,
}: MerchantNavigation): string {
  const base = '/tiendas/' + encodeURIComponent(slug);
  const items: Array<[MerchantSection, string, string]> = [['products', 'Productos', base]];
  if (canManage)
    items.push(
      ['new-product', 'Nuevo producto', base + '/productos/nuevo'],
      ['orders', 'Pedidos', base + '/pedidos'],
      ['points', 'Puntos de entrega', merchantPointsUrl(slug)],
      ['new-point', 'Nuevo punto', merchantNewPointUrl(slug)],
      ['extras', 'Extras', base + '/extras'],
      ['trash', 'Papelera', merchantTrashUrl(slug)],
      ['settings', 'Ajustes', base + '?vista=ajustes'],
      ['design', 'Diseño', base + '/diseno'],
    );
  if (canManage && canManageTables !== false) items.push(['tables', 'Mesas', base + '/mesas']);
  const noctiva = slug === 'noctiva';
  const utility =
    noctiva &&
    (['points', 'new-point', 'extras', 'trash', 'orders'] as MerchantSection[]).includes(active);
  return `<script type="module" src="/editor-plantillas.js"></script>${canManage ? '<script type="module" src="/mesas.js"></script>' : ''}<nav class="merchant-nav" aria-label="Opciones de tienda"${utility ? ' data-utility-nav aria-describedby="merchant-scroll-hint"' : ''}>${items
    .map(([id, label, href]) => {
      const icon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${icons[id]}"/></svg>`;
      const pill =
        id === 'orders' && (count !== undefined || noctiva)
          ? `<strong data-live-count>${count ?? '…'}</strong>`
          : '';
      const name = `<span class="merchant-nav-label"${id === 'trash' ? ' data-points-width-anchor' : ''}${id === 'design' ? ' data-design-copy="Diseño"' : ''}${id === 'tables' ? ' data-mesas="nav"' : ''}>${label}</span>`;
      const link = `<a class="merchant-nav-link${id === 'settings' ? ' merchant-nav-settings' : ''}${noctiva && id === 'orders' ? ' merchant-nav-orders' : ''}" href="${href}" title="${label}" aria-label="${label}"${id === 'tables' ? ' data-mesas-nav' : ''}${id === 'design' ? ' data-design-title="Diseño" data-design-aria="Diseño"' : ''}${active === id ? ' aria-current="page"' : ''}>
    ${noctiva ? `<span class="merchant-nav-icon">${icon}${pill}</span>${name}<span class="merchant-nav-short" aria-hidden="true"${id === 'design' ? ' data-design-copy="Diseño"' : ''}${id === 'tables' ? ' data-mesas="nav"' : ''}>${mobileLabels[id]}</span>` : `${icon}${name}${pill}`}</a>`;
      return id === 'tables' && !canManageTables
        ? `<template data-mesas-template>${link}</template>`
        : link;
    })
    .join(
      '',
    )}</nav>${utility ? '<p class="merchant-scroll-hint" id="merchant-scroll-hint" hidden>Desliza para ver más opciones <span aria-hidden="true">↔</span></p>' : ''}`;
}

export const merchantNavCss = `
.merchant-nav{display:flex;align-items:stretch;gap:4px;padding:4px;margin:.8rem 0 1rem;border:1px solid var(--line,#d5ddd6);border-radius:14px;background:var(--surface,#fff);max-width:100%;overflow-x:auto}
.merchant-nav .merchant-nav-link{position:relative;display:inline-flex;flex:none;align-items:center;justify-content:center;gap:.45rem;min-height:44px;min-width:44px;padding:0 .7rem;border:1px solid transparent;border-radius:10px;color:var(--ink,#172321);text-decoration:none;font-size:.88rem;font-weight:720;white-space:nowrap}
.merchant-nav .merchant-nav-settings{margin-inline-start:auto}
.merchant-nav-icon{display:inline-flex;align-items:center;justify-content:center;gap:3px}
.merchant-nav-short{display:none}
.merchant-nav-link svg{width:20px;height:20px;flex:none}
.merchant-nav .merchant-nav-link:hover{background:var(--soft,#edf3ef)}
.merchant-nav .merchant-nav-link[aria-current="page"]{background:var(--accent,#155a48);color:var(--action-text,#fff);border-color:currentColor;box-shadow:inset 0 2px 4px #0005}
.merchant-nav .merchant-nav-link:focus-visible{outline:2px solid currentColor;outline-offset:-4px}
.merchant-nav-link [data-live-count]{min-width:1.1rem;border-radius:99px;background:var(--soft,#edf3ef);color:var(--ink,#172321);text-align:center;padding:0 .22rem;font-size:.72rem}
@media(max-width:720px){
  .merchant-nav{gap:1px}
  .merchant-nav .merchant-nav-link{padding:0 .25rem}
  .merchant-nav-label{display:none}
  .merchant-nav-link [data-live-count]{position:absolute;inset:auto 0 1px auto;font-size:.62rem}
}
@media(max-width:420px){
  .merchant-workspace .merchant-nav{margin-inline:-6px;max-width:none;gap:0}
}
/* Preserve 44px targets; the bar scrolls horizontally on narrow phones. */
@media(max-width:350px){
  .merchant-workspace .merchant-nav{max-width:none;margin-inline:-12px;padding-inline:3px;gap:0}
}
.merchant-workspace .merchant-nav + .catalog{margin-top:0}
.merchant-settings .order-audio-row{display:flex;align-items:center;gap:clamp(.65rem,3vw,1.15rem);min-height:44px}
.merchant-settings .order-audio-toggle{display:inline-flex;align-items:center;gap:.45rem;min-height:44px;padding:.55rem .8rem;border:1px solid var(--line,#d5ddd6);border-radius:12px;background:var(--surface,#fff);color:var(--ink,#172321);line-height:1.25;flex:none}
.merchant-settings .order-inline-volume{flex:1;min-width:0}
.merchant-settings .order-inline-volume input[type=range]{display:block;width:100%;max-width:none;min-height:30px;margin:0;accent-color:var(--accent,#155a48)}
.merchant-settings .order-bell{position:relative;display:inline-grid;place-items:center;inline-size:1.35rem;block-size:1.35rem;flex:none}
.merchant-settings .order-bell-emoji{font:1.16rem/1 "Apple Color Emoji","Noto Color Emoji","Segoe UI Emoji",sans-serif}
.merchant-settings .order-bell-slash{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.merchant-settings .order-bell-red-line{stroke:#bc2639;stroke-width:2.4}
.noctiva-ui:not(.light) .merchant-settings .order-bell-red-line{stroke:#fc6575}
.merchant-settings .order-bell-knockout{stroke:var(--surface,#fff);stroke-width:4.7}
.merchant-settings [data-bell-state=on] .order-bell-slash{visibility:hidden}
.merchant-settings .orders-live-compact [data-order-notice]{margin:.55rem 0 0;overflow-wrap:anywhere}
.merchant-settings .orders-live-compact{max-width:42rem;margin-top:.75rem}
`;
