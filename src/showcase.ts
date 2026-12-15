import { noticeAssets } from './platform-notices.js';
import { shopActions } from './merchant-footer.js';
import { faviconLink } from './brand.js';
import { brasaSlug } from './brasa.js';
import { merchantNav } from './merchant-nav.js';
import type { MerchantNavigation } from './merchant-nav.js';
import { commerceCover, commerceHeader } from './commerce-frame.js';

const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]??c);
const base='/tiendas/noctiva';
type Options={dashboard?:boolean;quietHeading?:boolean;nav:MerchantNavigation};
const merchantAssets='<link rel="stylesheet" href="/puntos-entrega.css">'+
  ['/comercio-productos.js','/puntos-entrega.js','/pedidos-en-directo.js','/espacio-dinamico.js','/ajustes-tienda.js'].map(src=>`<script type="module" src="${src}"></script>`).join('');
function merchantBrandedPage(brasa:boolean,title:string,body:string,{dashboard=false,quietHeading=false,nav}:Options) {
  const name=brasa?'Brasa & Barrio':'NOCTIVA';
  const themeCss=brasa?'/panel-tienda.css':base+'/portada.css';
  const themeScript=brasa?'':`<script type="module" src="${base}/portada.js"></script>`;
  const lead=true;
  const scope='/tiendas/'+encodeURIComponent(nav.slug);
  const cover=brasa?commerceCover(name,'RESTAURANTE DE PRUEBA',lead,undefined,lead?'Gestiona la carta y los pedidos.':undefined,'brasa')
    :commerceCover(name,'GESTIÓN · REUS',lead,base,lead?'Yocool · Fermentos lácteos artesanos':undefined);
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${escape(title)} · Pide-Paga</title>${faviconLink}${noticeAssets}
  <link rel="stylesheet" href="/comercio-productos.css"><link rel="stylesheet" href="${themeCss}">${themeScript}${merchantAssets}</head>
  <body class="commerce-ui ${brasa?'brasa-ui':'noctiva-ui'} merchant-ui${lead?' merchant-home':''}${nav?' merchant-workspace':''}"><a class="client-skip" href="#merchant-main">Saltar al contenido</a>
  ${commerceHeader('tienda','/mis-tiendas',!brasa,cover)}<main class="client-shell has-shop-actions" id="merchant-main" data-workspace="${scope}" tabindex="-1">
  ${merchantNav(nav)}${dashboard?'':`<h2 class="merchant-title${quietHeading?' sr-only':''}">${escape(title)}</h2>`}${body}</main>${shopActions()}</body></html>`;
}
export function merchantPage(name:string,title:string,body:string,options:Options):string {
  const {slug}=options.nav;
  if(slug==='noctiva'||slug===brasaSlug)return merchantBrandedPage(slug===brasaSlug,title,body,options);
  const scope='/tiendas/'+encodeURIComponent(slug);
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)} · Pide-Paga</title>${faviconLink}${noticeAssets}<link rel="stylesheet" href="/comercio-productos.css">${merchantAssets}</head>
  <body class="merchant-workspace"><main class="has-shop-actions" data-workspace="${scope}" tabindex="-1"><header><h1>${escape(name)}</h1></header>
  ${merchantNav(options.nav)}${options.dashboard?'':`<h2${options.quietHeading?' class="sr-only"':''}>${escape(title)}</h2>`}${body}</main>${shopActions()}</body></html>`;
}

export const merchantCss=`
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
html.noctiva-day:has(.merchant-ui){color-scheme:only light}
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
`;
