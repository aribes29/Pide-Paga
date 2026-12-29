import { noticeAssets } from './platform-notices.js';
import { appearanceLink } from './noctiva-appearance.js';
import { noctivaUtilitiesCss } from './noctiva-utilities-style.js';
import { shopActions } from './merchant-footer.js';
import { faviconLink, brandWordmark } from './brand.js';
import { languageAssets, languageSelector } from './language.js';
import { platformThemeButton } from './platform-theme.js';
import { brasaSlug } from './brasa.js';
import { merchantNav } from './merchant-nav.js';
import type { MerchantNavigation } from './merchant-nav.js';
import { commerceCover, commerceHeader } from './commerce-frame.js';

const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );
const base = '/tiendas/noctiva';
type Options = { dashboard?: boolean; quietHeading?: boolean; nav: MerchantNavigation };
const merchantAssets =
  '<link rel="stylesheet" href="/puntos-entrega.css">' +
  [
    '/comercio-productos.js',
    '/puntos-entrega.js',
    '/pedidos-en-directo.js',
    '/espacio-dinamico.js',
    '/ajustes-tienda.js',
  ]
    .map((src) => `<script type="module" src="${src}"></script>`)
    .join('');
function merchantBrandedPage(
  brasa: boolean,
  title: string,
  body: string,
  { dashboard = false, quietHeading = false, nav }: Options,
) {
  const name = brasa ? 'Brasa & Barrio' : 'NOCTIVA';
  const themeCss = brasa ? '/panel-tienda.css' : base + '/portada.css';
  const themeScript = brasa ? '' : `<script type="module" src="${base}/portada.js"></script>`;
  const lead = true;
  const settingsLanguage = !brasa && nav.active === 'settings';
  const scope = '/tiendas/' + encodeURIComponent(nav.slug);
  const cover = brasa
    ? commerceCover(
        name,
        'RESTAURANTE DE PRUEBA',
        lead,
        undefined,
        lead ? 'Gestiona la carta y los pedidos.' : undefined,
        'brasa',
      )
    : commerceCover(
        name,
        'GESTIÓN · REUS',
        lead,
        base,
        lead ? 'Yocool · Fermentos lácteos artesanos' : undefined,
      );
  return `<!doctype html><html lang="es"><head><meta charset="utf-8">${brasa ? '' : '<meta name="color-scheme" content="dark" data-preserve-palette>'}<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${escape(title)} · Pide-Paga</title>${faviconLink}${noticeAssets}
  <link rel="stylesheet" href="/comercio-productos.css"><link rel="stylesheet" href="${themeCss}">${themeScript}${merchantAssets}${settingsLanguage ? languageAssets : ''}${brasa ? '' : appearanceLink}</head>
  <body class="commerce-ui ${brasa ? 'brasa-ui' : 'noctiva-ui'} merchant-ui${lead ? ' merchant-home' : ''}${nav ? ' merchant-workspace' : ''}"><a class="client-skip" href="#merchant-main">Saltar al contenido</a>
  ${commerceHeader('tienda', '/mis-tiendas', !brasa, cover, settingsLanguage)}<main class="client-shell has-shop-actions" id="merchant-main" data-workspace="${scope}" tabindex="-1">
  ${merchantNav(nav)}${dashboard ? '' : `<h2 class="merchant-title${quietHeading ? ' sr-only' : ''}">${escape(title)}</h2>`}${body}</main>${shopActions(!brasa)}</body></html>`;
}
export function merchantPage(name: string, title: string, body: string, options: Options): string {
  const { slug } = options.nav;
  if (slug === 'noctiva' || slug === brasaSlug)
    return merchantBrandedPage(slug === brasaSlug, title, body, options);
  const scope = '/tiendas/' + encodeURIComponent(slug);
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)} · Pide-Paga</title>${faviconLink}${noticeAssets}<link rel="stylesheet" href="/comercio-productos.css"><link rel="stylesheet" href="${scope}/tema.css">${merchantAssets}</head>
  <body class="merchant-workspace merchant-category-shop"><main class="has-shop-actions" data-workspace="${scope}" tabindex="-1"><div class="merchant-menu-toolbar"><a class="merchant-menu-brand" href="/mis-tiendas">${brandWordmark}</a>${body.includes('<select data-language-picker') ? '' : `<div class="merchant-menu-tools">${languageSelector}${platformThemeButton}</div>`}</div><header class="merchant-template-banner"><h1>${escape(name)}</h1></header>
  ${merchantNav(options.nav)}${options.dashboard ? '' : `<h2${options.quietHeading ? ' class="sr-only"' : ''}>${escape(title)}</h2>`}${body}</main>${shopActions()}</body></html>`;
}

export const merchantCss =
  `
.merchant-ui:not(.merchant-home):not(.merchant-workspace) .client-shell{width:min(860px,100%);padding-bottom:2rem}
.merchant-ui.merchant-workspace .client-shell{padding-top:0}
.merchant-ui.merchant-workspace .merchant-nav{margin-top:0;border-start-start-radius:0;border-start-end-radius:0}
.merchant-ui .merchant-title:not(.sr-only){font-size:clamp(1.7rem,5vw,2.9rem);line-height:1.13;letter-spacing:-.04em;overflow-wrap:anywhere;margin:.85rem 0 1rem}
.merchant-ui #theme{font-size:1.1rem}
/* Identical cover geometry in both themes; no theme-dependent border or crop. */
.merchant-ui .client-hero{border:1px solid transparent}
.merchant-ui .client-hero-art{inset-inline-start:24%}
.merchant-home .client-hero>div:first-child{max-width:100%}
.merchant-home .client-hero p:last-child{font-size:clamp(.8rem,4vw,1rem)}
/* The merchant palette is explicit in both modes; do not auto-darken it again. */
html:has(body.noctiva-ui.merchant-ui){color-scheme:dark}
html.noctiva-day:has(body.noctiva-ui.merchant-ui){color-scheme:only light}
/* Daytime uses its own light cover instead of the dark overlay from night mode. */
.merchant-ui.light{--bg:#fffdf9;--surface:#fff;--line:#eadfed;--soft:#f7eff8}
.merchant-ui.light .client-hero{background:#fff3e4;color:#30243c;border-color:#f1e2d4}
.merchant-ui.light .client-hero .client-eyebrow{color:#69456d}
.merchant-ui.light .client-hero-art::after{
  background:linear-gradient(90deg,#fff3e4 0%,#fff3e4fa 20%,#fff3e4c9 47%,#fff3e441 72%,transparent 100%)
}
.merchant-ui.light .client-hero-art .day{filter:brightness(1.12)}

.merchant-ui .catalog-grid{grid-template-columns:repeat(auto-fill,minmax(min(100%,8rem),1fr));justify-items:start}
.merchant-ui .catalog-grid>li{align-items:stretch;max-width:10rem}
.merchant-ui .catalog-grid .catalog-caption{grid-template-columns:minmax(0,1fr) max-content}
.merchant-ui .catalog-grid li>a{min-height:44px}
.merchant-ui .catalog-with-stock .catalog-caption{grid-template-columns:minmax(0,1fr)}
.merchant-ui .catalog-with-stock>li>a{flex:none}
@media(min-width:900px){
  .merchant-ui .catalog-grid{grid-template-columns:repeat(auto-fill,minmax(12rem,1fr))}
  .merchant-ui .catalog-grid>li{max-width:14rem}
}
.merchant-ui .catalog-grid .catalog-price{font-size:clamp(.78rem,2.5vw,.95rem)}
.merchant-ui .catalog h2,.merchant-ui .inventory h2{font-size:clamp(1.4rem,3vw,2.05rem);letter-spacing:-.04em;margin:.2rem 0 .65rem}
.merchant-ui .orders-live,.merchant-ui .stock-panel,.merchant-ui form:not(.compact-form):not(.shop-logout),.merchant-ui .trash-list>li,.merchant-ui main>dl{
  background:var(--surface);color:var(--ink);border:1px solid var(--line);border-radius:16px
}
.merchant-ui main>dl{padding:clamp(12px,3vw,20px)}
.merchant-ui .orders-live{margin:0 0 1.25rem;padding:.8rem 1rem}
.merchant-ui .orders-live.orders-live-passive:has([data-order-notice]:empty){margin:0;padding:0;border:0;background:transparent}
.merchant-ui .orders-live summary{min-height:32px}
.merchant-ui .orders-live small{color:var(--muted)}
.merchant-ui .orders-live [data-order-notice] a,.merchant-ui .inventory-list a{color:var(--accent)}
.merchant-ui .orders-live input[type=range]{accent-color:var(--accent)}
.merchant-ui .new-product,.merchant-ui .action-link{display:inline-flex;align-items:center;min-height:44px;background:var(--accent);color:var(--action-text);border-radius:12px;padding:.55rem .9rem}
.merchant-ui .new-product:has([data-live-count]){gap:.3em}
.merchant-ui .new-product:focus-visible{outline:3px solid #d18735}
.merchant-ui .catalog-notice{background:var(--soft);color:var(--ink)}
.merchant-ui .inventory,.merchant-ui .stock-panel{margin-top:20px}
.merchant-ui input:not([type=checkbox]):not([type=range]),.merchant-ui textarea,.merchant-ui select{max-width:none;background:var(--surface);color:var(--ink);border-color:var(--muted)}
.merchant-ui .stock-grid{grid-template-columns:5.4rem minmax(2.6rem,6rem) max-content max-content}
.merchant-ui .stock-grid button{padding-inline:clamp(.4rem,2vw,.85rem)}
.merchant-ui .danger-button{color:#8e3434;background:#fff2ee;border-color:#c98079}
.merchant-ui .trash-price{color:var(--muted)}
.merchant-ui .product-photo:not(.edit-photo){height:min(65vw,330px);object-fit:contain}
.merchant-ui .edit-photo{width:8rem;margin-block:0;max-height:6rem}
.merchant-ui .shop-actions{inset:auto 0 0;gap:8px;pointer-events:auto;background:var(--surface);border-top:1px solid var(--line);box-shadow:0 -4px 22px #0002;
 padding:8px max(14px,calc((100vw - 1088px)/2)) calc(8px + env(safe-area-inset-bottom))}
.merchant-ui .shop-actions .shop-return,.merchant-ui .shop-actions .shop-logout button{
 min-height:44px;background:var(--soft);color:var(--ink)!important;border:1px solid var(--line);box-shadow:none;border-radius:12px
}
.merchant-ui main.has-shop-actions{padding-bottom:calc(6rem + env(safe-area-inset-bottom))!important}

@media(max-width:375px){.merchant-ui .stock-grid{grid-template-columns:4.7rem minmax(2.6rem,1fr) max-content max-content}}

/* NOCTIVA merchant: warm content islands against the night palette. */
body.noctiva-ui.merchant-ui{
  --merchant-cream:#fff6e9;--merchant-ink:#2b1d3a;--merchant-muted:#65526f;
  --merchant-edge:#e6d6c3;--merchant-soft:#f7ecde;--merchant-sage:#5f8f5a;
  --merchant-gold:#e8a15c;--merchant-dock-height:66px;
  --merchant-dock-space:calc(var(--merchant-dock-height) + env(safe-area-inset-bottom,0px));
}
body.noctiva-ui.merchant-ui:not(.light){color-scheme:dark;--muted:#cbbddd}
.noctiva-ui.merchant-ui :is(.inventory:not(.point-list-container),.orders-live,.trash-list>li,.point-list>li,.extras-manager li,.store-operating){
  --surface:var(--merchant-cream);--ink:var(--merchant-ink);--muted:var(--merchant-muted);
  --line:var(--merchant-edge);--soft:var(--merchant-soft);--accent:#604187;--action-text:#fff;
  color-scheme:light;
}
.noctiva-ui.merchant-ui :is(.trash-list>li,.point-list>li,.extras-manager li){background:var(--merchant-cream);color:var(--merchant-ink);border-color:var(--merchant-edge);border-radius:16px}
.noctiva-ui.merchant-ui .store-operating .store-settings-save{background:var(--merchant-sage);color:#142010;border-color:transparent;font-weight:700}
.noctiva-ui.merchant-ui .commerce-masthead #theme{min-height:48px;min-width:48px}
.noctiva-ui.merchant-ui .merchant-nav{
  position:relative;max-width:100%;margin-inline:0;padding:4px;
  scrollbar-width:thin;scrollbar-color:#a689b6 transparent;overscroll-behavior-inline:contain;gap:4px;
}
.noctiva-ui.merchant-ui .merchant-nav .merchant-nav-link{min-height:48px;min-width:48px;font-weight:600}
.noctiva-ui.merchant-ui .merchant-nav .merchant-nav-link[aria-current=page]{
  background:#e9dcf4;color:#39224f;border-color:#9673b1;
  box-shadow:inset 0 2px 3px #4c326b36,inset 0 -3px #79579d;font-weight:700;
}
.noctiva-ui.merchant-ui .merchant-nav-link [data-live-count]{
  position:static;display:inline-grid;place-items:center;min-width:1.28rem;min-height:1.2rem;
  padding:0 .24rem;background:var(--merchant-gold);color:#341d11;font-weight:700;
}
.noctiva-ui.merchant-ui .merchant-nav-short,.shop-actions-compact .shop-action-short{display:none}
.noctiva-ui.merchant-ui .shop-actions-compact{display:flex;justify-content:space-between;align-items:center;
  padding-inline:max(14px,env(safe-area-inset-left,0px),calc((100vw - 1088px)/2)) max(14px,env(safe-area-inset-right,0px),calc((100vw - 1088px)/2))}
.noctiva-ui.merchant-ui .shop-actions-compact :is(.shop-return,button){min-height:48px;padding:.45rem .7rem;white-space:nowrap;font-weight:600}
.noctiva-ui.merchant-ui main.has-shop-actions{padding-bottom:calc(var(--merchant-dock-space) + 1rem)!important}
html:has(body.noctiva-ui.merchant-ui){scroll-padding-bottom:calc(84px + env(safe-area-inset-bottom,0px))}
@media(max-width:720px){
  .noctiva-ui.merchant-ui .commerce-masthead .client-hero{
    min-height:116px;padding:51px var(--gap) 5px;align-items:flex-end;
  }
  .noctiva-ui.merchant-ui .commerce-masthead .client-hero .client-shop-name{font-size:clamp(1.63rem,7vw,1.7rem);margin:.03rem 0}
  .noctiva-ui.merchant-ui .commerce-masthead .client-hero .client-eyebrow{font-size:.64rem;line-height:1.18}
  .noctiva-ui.merchant-ui .commerce-masthead .client-top-inner{padding:3px var(--gap);align-items:center;gap:6px}
  .noctiva-ui.merchant-ui .commerce-masthead .client-brand{min-height:48px;padding-inline:.38rem}
  .noctiva-ui.merchant-ui .commerce-masthead .store-subtitle{font-size:clamp(.72rem,3.35vw,.83rem);line-height:1.22;margin:.16rem 0 0}
  .noctiva-ui.merchant-ui .commerce-masthead .client-hero-art{inset-inline-start:42%}
  .noctiva-ui.merchant-ui:not(.light) .commerce-masthead .client-hero-art::after{
    background:linear-gradient(90deg,#1b1226 0%,#1b1226df 30%,#1b122621 63%,transparent 100%)
  }
  .noctiva-ui.merchant-ui.light .commerce-masthead .client-hero-art::after{
    background:linear-gradient(90deg,#fff3e4 0%,#fff3e4dd 29%,#fff3e423 63%,transparent 100%)
  }
  .noctiva-ui.merchant-ui .merchant-nav .merchant-nav-link{min-width:3.85rem;padding:3px 6px;gap:2px;flex-direction:column}
  .noctiva-ui.merchant-ui .merchant-nav .merchant-nav-label{display:none}
  .noctiva-ui.merchant-ui .merchant-nav .merchant-nav-short{display:block;font-size:.715rem;line-height:1.15}
  .noctiva-ui.merchant-ui .merchant-nav-icon svg{width:18px;height:18px}
  .noctiva-ui.merchant-ui .merchant-nav-link [data-live-count]{min-width:1rem;min-height:1rem;font-size:.65rem}
  .noctiva-ui.merchant-ui .shop-actions-compact .shop-action-wide{display:none}
  .noctiva-ui.merchant-ui .shop-actions-compact .shop-action-short{display:inline}
  .noctiva-ui.merchant-ui .shop-actions-compact :is(.shop-return,button){font-size:.86rem}
}

.noctiva-ui.merchant-ui .catalog .catalog-with-stock{
  display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,21rem),1fr));
  gap:.65rem;justify-items:stretch;
}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock>li{
  width:100%;max-width:none;min-width:0;display:grid;grid-template-columns:minmax(0,1fr);
  margin:0;border:1px solid var(--merchant-edge);border-radius:18px;background:var(--merchant-cream);
  color:var(--merchant-ink);color-scheme:only light;box-shadow:0 6px 16px #10071924;overflow:hidden;
}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock>li>a{
  display:flex;flex-direction:row;align-items:center;gap:.65rem;min-width:0;min-height:56px;
  padding:.42rem .6rem;border:0;border-radius:0;background:transparent;color:inherit;text-decoration:none;
}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock>li>a:hover{background:#f5e8dc}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock>li>a:hover strong{text-decoration:none}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock>li>a:focus-visible{outline:2px solid #694682;outline-offset:-3px}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock>li>a>:is(img,.catalog-no-photo){
  width:54px;height:50px;flex:none;object-fit:cover;border-radius:10px;background:#efe2db;font-size:.7rem;text-align:center;
}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock>li>a::after{
  content:'';width:8px;height:8px;flex:none;border:solid #695475;border-width:2px 2px 0 0;
  transform:rotate(45deg);margin-right:.35rem;
}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock .catalog-caption{
  flex:1;min-width:0;display:grid;grid-template-columns:minmax(0,1fr);gap:.18rem;padding:0;align-items:start;
}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock .catalog-caption strong{font-weight:700;font-size:1rem;text-decoration:none}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-product-badges{display:flex;flex-wrap:wrap;gap:.22rem .35rem;align-items:center}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-product-badges .noctiva-culture{font-size:.72rem;line-height:1.15;padding:.22rem .48rem;font-weight:700}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-edit-copy{margin:0;color:var(--merchant-muted);font-size:.8rem}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-stock{
  --step-height:40px;--stock-control-width:4.75rem;
  display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.35rem .45rem;align-items:start;
  margin:0;padding:.48rem .6rem .58rem;background:transparent;border:0;border-top:1px solid #eee1d7;border-radius:0;
}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-stock :is(label,.card-stock>span,.card-stock-field){
  display:grid;grid-column:auto;grid-row:auto;grid-template-columns:minmax(0,1fr);align-content:start;gap:.2rem;
  margin:0;font-size:.76rem;font-weight:600;line-height:1.15;letter-spacing:normal;color:inherit;
}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-stock input{
  min-height:calc(var(--step-height)*2);min-width:0;border:1px solid #baa9b3;border-radius:12px;background:#fffaf4;color:var(--merchant-ink);
  padding:.25rem .26rem;font-size:16px;
}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-stock :is(input,button):focus-visible{outline:2px solid #694682;outline-offset:2px}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-stock input[aria-invalid=true]{border-color:#a34749;background:#fff1ef}
/* Keep the inputs compact even when their grid columns have more room. */
.noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-stock :is(.card-stock-stepper,.card-price-control){
  inline-size:min(100%,var(--stock-control-width));justify-self:start;
}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-price-control{display:block;min-width:0}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-price-control input{color:#704207}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-stock-stepper{display:flex;position:relative;min-width:0}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-stock-stepper:has(.card-stock-arrows:not([hidden])) input{border-start-end-radius:0;border-end-end-radius:0}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-stock-arrows{
  display:grid;flex:0 0 clamp(28px,9vw,38px);grid-template-rows:repeat(2,minmax(var(--step-height),1fr));
  border:1px solid #baa9b3;border-inline-start:0;border-start-end-radius:12px;border-end-end-radius:12px;min-width:0;
}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-stock-arrows button{
  display:grid;place-items:center;min-height:0;min-width:0;padding:0;border:0;border-radius:0;
  background:#f0e2d7;color:#553667;font-size:.78rem;
}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-stock-arrows button:first-child{border-start-end-radius:11px}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-stock-arrows button:last-child{border-top:1px solid #baa9b3;border-end-end-radius:11px}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-stock-arrows button:hover:not([aria-disabled=true]){background:#e8d9ef}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-stock-arrows button[aria-disabled=true]{color:#938496;cursor:default}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-stock .card-stock-save{
  grid-column:1/-1;grid-row:auto;justify-self:end;width:auto;min-width:5.5rem;padding:.24rem .7rem;
  min-height:44px;background:var(--merchant-sage);color:#142711;border:0;border-radius:10px;font-size:.86rem;font-weight:700;
}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-stock .card-stock-save:disabled:not([data-card-saved]){opacity:1;cursor:not-allowed}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-stock .card-stock-save[data-card-saved]{opacity:1}
.noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-stock [data-level-error]{grid-row:2;grid-column:1/-1;color:#862d34;border-color:#dbb4ae;background:#ffede8}
@media(min-width:1020px){
  .noctiva-ui.merchant-ui .catalog .catalog-with-stock{grid-template-columns:minmax(0,1fr)}
  .noctiva-ui.merchant-ui .catalog .catalog-with-stock>li{grid-template-columns:minmax(12rem,.9fr) minmax(0,1.7fr);align-items:center}
  .noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-stock{
    --stock-control-width:7rem;
    --stock-control-height:calc(var(--step-height)*2);
    grid-template-columns:repeat(2,minmax(0,1fr)) minmax(0,var(--stock-control-width)) minmax(6rem,1fr);
    align-items:end;border-top:0;border-left:1px solid #eee1d7;
  }
  .noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-stock :is(.card-price-control input,.card-stock-save){
    box-sizing:border-box;block-size:var(--stock-control-height);min-block-size:var(--stock-control-height)
  }
  .noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-stock .card-price-control input{display:block}
  .noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-stock .card-stock-save{grid-column:4;grid-row:1;align-self:end;justify-self:center}
}
@media(min-width:1020px) and (pointer:fine){
  .noctiva-ui.merchant-ui .catalog .catalog-with-stock .card-stock{--step-height:24px}
}
` + noctivaUtilitiesCss;
