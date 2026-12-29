import type { Database } from './d1.js';
import { publishedStoreDesign } from './adapters/d1-store-design.js';

// Only a published, per-store snapshot may enable the new management layout.
// Older stores keep their original UI even when a master is updated.
export async function merchantMenuStyleEnabled(db: Database, slug: string): Promise<boolean> {
  const layout = await publishedStoreDesign(db, slug);
  return !!layout && 'menuStyle' in layout && !!layout.menuStyle;
}

export const merchantMenuStyleCss = `
/* This stylesheet is served only for a store with a published menuStyle snapshot. */
body.merchant-category-shop{
  --merchant-paper:#fffdf8;--merchant-bg:#f5f0e8;--merchant-ink:#321e38;--merchant-muted:#5b5148;
  --merchant-outline:#d8cbb7;--merchant-sage:#54764a;
  --surface:var(--merchant-paper);--bg:var(--merchant-bg);--soft:#f4ead8;--ink:var(--merchant-ink);
  --line:var(--merchant-outline);--accent:var(--merchant-sage);--action-text:#fff;
  background:var(--merchant-bg);color:var(--merchant-ink);min-height:100vh
}
@media(prefers-color-scheme:dark){
  html:not([data-platform-theme="day"]) body.merchant-category-shop{--merchant-bg:#211426;--merchant-paper:#f6ead5;--soft:#fff5e4}
  html:not([data-platform-theme="day"]) body.merchant-category-shop :is(.catalog,.inventory,.merchant-settings,.point-panel,.product-editor,.extras-list-layout)>h2{color:#fff3dc}
}
html[data-platform-theme="night"] body.merchant-category-shop{--merchant-bg:#211426;--merchant-paper:#f6ead5;--soft:#fff5e4}
body.merchant-category-shop>main{width:min(100%,1180px);padding:clamp(10px,2.5vw,26px)}
body.merchant-category-shop .merchant-menu-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin:0 0 12px;color:var(--merchant-ink);background:var(--merchant-paper);padding:8px 12px;border:1px solid var(--merchant-outline);border-radius:14px}
body.merchant-category-shop .merchant-menu-toolbar .merchant-menu-brand{color:inherit;text-decoration:none;display:inline-flex;align-items:center}
body.merchant-category-shop .merchant-menu-toolbar .platform-wordmark{display:flex;align-items:center;gap:6px;font-weight:750;white-space:nowrap;font-size:clamp(1rem,3vw,1.3rem)}
body.merchant-category-shop .merchant-menu-toolbar .platform-wordmark svg{width:26px;height:26px}
body.merchant-category-shop .merchant-menu-toolbar .merchant-menu-tools{display:flex;align-items:center;gap:6px}
body.merchant-category-shop .merchant-menu-toolbar .platform-theme-toggle{min-width:44px;min-height:44px}
body.merchant-category-shop .merchant-template-banner{background:var(--merchant-paper);color:var(--merchant-ink);border:1px solid var(--merchant-outline);border-radius:16px;padding:clamp(14px,3vw,24px);margin-bottom:0}
body.merchant-category-shop .merchant-template-banner h1{color:inherit;overflow-wrap:anywhere}
body.merchant-category-shop .merchant-nav{margin-top:0;margin-inline:0;max-width:100%;min-width:0;border-top-left-radius:0;border-top-right-radius:0;background:var(--merchant-paper);color:var(--merchant-ink)}
body.merchant-category-shop :is(.catalog,.inventory,.merchant-settings,.point-panel,.product-editor,.extras-list-layout){color:var(--merchant-ink)}
html[data-platform-theme="night"] body.merchant-category-shop :is(.catalog,.inventory,.merchant-settings,.point-panel,.product-editor,.extras-list-layout)>h2{color:#fff3dc}
body.merchant-category-shop .catalog-grid>li{background:var(--merchant-paper);border:1px solid var(--merchant-outline);border-radius:14px;max-width:none;overflow:hidden}
body.merchant-category-shop .catalog-grid>li>a{background:var(--merchant-paper);color:var(--merchant-ink);border:0;border-bottom:1px solid var(--merchant-outline);border-radius:0;text-decoration:none}
body.merchant-category-shop .catalog-with-stock .card-stock{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;align-items:start;padding:10px;background:var(--merchant-paper);border:0;border-radius:0;color:var(--merchant-ink)}
body.merchant-category-shop .catalog-with-stock .card-stock :is(label,.card-stock-field){display:grid;grid-template-columns:minmax(0,1fr);gap:4px;line-height:1.25;font-size:.81rem;margin:0;color:var(--merchant-ink)}
body.merchant-category-shop .catalog-with-stock .card-stock input{width:100%;min-width:0;min-height:56px;padding:4px;font-size:1rem;text-align:center;background:#fffaf0;color:var(--merchant-ink);border:1px solid var(--merchant-outline);appearance:textfield}
body.merchant-category-shop .catalog-with-stock .card-stock input::-webkit-inner-spin-button,body.merchant-category-shop .catalog-with-stock .card-stock input::-webkit-outer-spin-button{appearance:none;margin:0}
body.merchant-category-shop .card-stock-stepper{display:flex;min-width:0;align-items:stretch}
body.merchant-category-shop .card-stock-stepper:has(.card-stock-arrows:not([hidden])) input{border-start-end-radius:0;border-end-end-radius:0}
body.merchant-category-shop .card-stock-arrows:not([hidden]){display:grid;flex:0 0 28px;grid-template-rows:1fr 1fr;border:1px solid var(--merchant-outline);border-inline-start:0;border-radius:0 8px 8px 0}
body.merchant-category-shop .card-stock-arrows button{display:grid;place-items:center;min-height:27px;min-width:0;padding:0;border:0;border-radius:0;background:#eadbc4;color:#604831;font-size:.78rem}
body.merchant-category-shop .card-stock-arrows button+button{border-top:1px solid var(--merchant-outline)}
body.merchant-category-shop .card-stock-arrows button[aria-disabled=true]{opacity:.5;cursor:default}
body.merchant-category-shop .card-price-control{display:block;min-width:0}
body.merchant-category-shop .catalog-with-stock .card-stock-save{grid-column:1/-1;grid-row:auto;justify-self:end;min-height:44px;padding:5px 16px;border:0;border-radius:10px;background:var(--merchant-sage);color:#fff;font-weight:700}
body.merchant-category-shop .catalog-with-stock .card-stock-save:disabled{opacity:.55;cursor:default}
body.merchant-category-shop .card-stock-note{grid-column:1/-1;overflow-wrap:anywhere;margin:0}
body.merchant-category-shop .catalog-with-stock{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}
body.merchant-category-shop .catalog-with-stock>li{display:grid;grid-template-columns:minmax(0,1fr);margin:0;width:100%}
body.merchant-category-shop .catalog-with-stock>li>a{display:flex;align-items:center;padding:8px;gap:10px;min-width:0}
body.merchant-category-shop .catalog-with-stock>li>a>:is(img,.catalog-no-photo){width:72px;height:62px;flex:none;object-fit:cover;border-radius:8px}
body.merchant-category-shop .catalog-with-stock>li .catalog-caption{flex:1;min-width:0;display:grid;grid-template-columns:minmax(0,1fr);padding:0}
body.merchant-category-shop .table-layout-panel,html[data-platform-theme] body.merchant-category-shop .table-layout-panel{--surface:var(--merchant-paper);--soft:#eadbc4;--ink:var(--merchant-ink);--line:var(--merchant-outline);color:var(--merchant-ink);background:var(--merchant-paper)}
body.merchant-category-shop .table-layout-panel :is(button[data-mesas-add],button[data-mesas-save],button[data-table-id][aria-pressed=true]){background:var(--merchant-sage);border-color:var(--merchant-sage);color:#fff}
@media(min-width:1000px){
  body.merchant-category-shop .catalog-with-stock>li{grid-template-columns:minmax(12rem,.85fr) minmax(0,1.7fr);align-items:center}
  body.merchant-category-shop .catalog-with-stock>li>a{border-bottom:0}
  body.merchant-category-shop .catalog-with-stock .card-stock{grid-template-columns:repeat(3,minmax(0,1fr)) auto;align-items:end}
  body.merchant-category-shop .catalog-with-stock .card-stock-save{grid-column:4;grid-row:1;min-height:44px}
}
`;
