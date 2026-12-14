import { faviconLink } from './brand.js';
import { backLink } from './back-link.js';
import { commerceCover, commerceHeader } from './commerce-frame.js';

const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]??c);
const base='/tiendas/noctiva';
type Options={dashboard?:boolean;productScript?:boolean;actions?:string};
function merchantBrandedPage(brasa:boolean,title:string,body:string,{dashboard=false,productScript=false,actions=''}:Options={}) {
  const name=brasa?'Brasa & Barrio':'NOCTIVA';
  const themeCss=brasa?'/panel-tienda.css':base+'/portada.css';
  const themeScript=brasa?'':`<script type="module" src="${base}/portada.js"></script>`;
  const cover=brasa?commerceCover(name,'RESTAURANTE DE PRUEBA',dashboard,undefined,dashboard?'Gestiona la carta y los pedidos.':undefined,'brasa')
    :commerceCover(name,'GESTIÓN · REUS',dashboard,base,dashboard?'Yocool · Fermentos lácteos artesanos':undefined);
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${escape(title)} · Pide-Paga</title>${faviconLink}
  <link rel="stylesheet" href="/comercio-productos.css"><link rel="stylesheet" href="${themeCss}">${themeScript}
  ${productScript?'<script type="module" src="/comercio-productos.js"></script>':''}</head>
  <body class="commerce-ui ${brasa?'brasa-ui':'noctiva-ui'} merchant-ui${dashboard?' merchant-home':''}"><a class="client-skip" href="#merchant-main">Saltar al contenido</a>
  ${commerceHeader('tienda','/mis-tiendas',!brasa)}<main class="client-shell${actions?' has-shop-actions':''}" id="merchant-main" tabindex="-1">${cover}
  ${dashboard?'':`<h1 class="merchant-title">${escape(title)}</h1>`}${body}</main>${actions}</body></html>`;
}
export const merchantNoctivaPage=(title:string,body:string,opts:Options={})=>merchantBrandedPage(false,title,body,opts);
export const merchantBrasaPage=(title:string,body:string,opts:Options={})=>merchantBrandedPage(true,title,body,opts);
const dashboardBack=backLink('/mis-tiendas','Volver a Mis tiendas');
export const showcase = (products:string,actions:string)=>merchantNoctivaPage('NOCTIVA',products+dashboardBack,{dashboard:true,actions});
export const brasaShowcase = (products:string,actions:string)=>merchantBrasaPage('Brasa & Barrio',products+dashboardBack,{dashboard:true,actions});

export const merchantCss=`
.merchant-ui:not(.merchant-home) .client-shell{width:min(860px,100%);padding-bottom:2rem}
.merchant-ui .merchant-title{font-size:clamp(1.7rem,5vw,2.9rem);line-height:1.13;letter-spacing:-.04em;overflow-wrap:anywhere;margin:.85rem 0 1rem}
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
.merchant-ui .merchant-ops{display:grid;grid-template-columns:minmax(0,1fr);align-items:start;margin-bottom:1rem}
.merchant-ui .merchant-ops .orders-live-compact{grid-area:1/1;min-width:0;margin:0;padding:0;border:0;border-radius:0;background:transparent}
.merchant-ui .order-audio-row{display:flex;align-items:center;gap:clamp(.65rem,3vw,1.15rem);min-height:44px}
.merchant-ui .order-audio-toggle{display:inline-flex;align-items:center;gap:.45rem;min-height:44px;padding:.55rem .8rem;border:1px solid var(--line);border-radius:12px;background:var(--surface);color:var(--ink);line-height:1.25;flex:none}
.merchant-ui .order-inline-volume{flex:1;min-width:0}
.merchant-ui .order-inline-volume input[type=range]{display:block;width:100%;max-width:none;min-height:30px;margin:0;accent-color:var(--accent)}
.merchant-ui .order-bell{position:relative;display:inline-grid;place-items:center;inline-size:1.35rem;block-size:1.35rem;flex:none}
.merchant-ui .order-bell-emoji{font:1.16rem/1 "Apple Color Emoji","Noto Color Emoji","Segoe UI Emoji",sans-serif}
.merchant-ui .order-bell-slash{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.merchant-ui .order-bell-red-line{stroke:#bc2639;stroke-width:2.4}
.merchant-ui.noctiva-ui:not(.light) .order-bell-red-line{stroke:#fc6575}
.merchant-ui .order-bell-knockout{stroke:var(--surface);stroke-width:4.7}
.merchant-ui [data-bell-state=on] .order-bell-slash{visibility:hidden}
.merchant-ui .orders-live-compact [data-order-notice]{margin:.55rem 0 0;overflow-wrap:anywhere}
.merchant-ui .merchant-shortcuts{display:grid;gap:.45rem;margin-bottom:.75rem;padding:.65rem;background:var(--surface);border:1px solid var(--line);border-radius:16px}
.merchant-ui .merchant-shortcut-row{display:grid;grid-template-columns:clamp(3.55rem,16vw,5.25rem) repeat(2,minmax(0,1fr));align-items:stretch;gap:clamp(.3rem,1.4vw,.65rem)}
.merchant-ui .merchant-shortcut-row h2{align-self:center;margin:0;font-size:clamp(.78rem,3.55vw,.97rem);line-height:1.2}
.merchant-ui .merchant-shortcut{display:flex;align-items:center;justify-content:center;gap:.34rem;min-height:44px;padding:.35rem .25rem;border-radius:11px;background:var(--accent);color:var(--action-text);font-weight:760;font-size:clamp(.76rem,3.2vw,.93rem);line-height:1.17;text-align:center;text-decoration:none}
.merchant-ui .merchant-shortcut [data-live-count]{flex:none;min-width:1.3rem;padding:2px 4px;border-radius:20px;background:var(--surface);color:var(--accent);font-size:.76rem;font-variant-numeric:tabular-nums}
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
.merchant-ui .shop-actions .shop-trash,.merchant-ui .shop-actions .shop-logout button{
 min-height:44px;background:var(--soft);color:var(--ink)!important;border:1px solid var(--line);box-shadow:none;border-radius:12px
}
.merchant-ui main.has-shop-actions{padding-bottom:calc(6rem + env(safe-area-inset-bottom))!important}
/* Keep desktop merchant actions grouped instead of spreading them across the dashboard. */
@media(min-width: 760px){
  .merchant-ui .merchant-shortcuts{width:fit-content;max-width:100%}
  .merchant-ui .merchant-shortcut-row{grid-template-columns:5.25rem repeat(2, 11rem)}
  .merchant-ui .merchant-shortcut{padding-inline:.85rem}
}
@media(max-width:375px){.merchant-ui .stock-grid{grid-template-columns:4.7rem minmax(2.6rem,1fr) max-content max-content}}
`;
