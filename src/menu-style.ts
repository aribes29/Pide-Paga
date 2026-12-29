/** Versioned visual opt-in. Nothing in this layer changes stock or order operations. */
export const menuStyleCss = `
.menu-style-v1{color-scheme:light;--menu-bg:#f5eee4;--menu-ink:#321e38;--menu-muted:#665850;--menu-card:#fffaf0;--menu-card-ink:#321e38;--menu-card-muted:#665850;--menu-soft:#eadbc4;--menu-line:#cdbfae;--menu-action:#54764a;--menu-action-ink:#fff;--bg:var(--menu-bg);--surface:var(--menu-card);--ink:var(--menu-card-ink);--muted:var(--menu-card-muted);--line:var(--menu-line);--accent:var(--menu-action);--soft:var(--menu-soft);--action-text:var(--menu-action-ink);--shadow:none;background:var(--menu-bg);color:var(--menu-ink)}
.menu-style-v1[data-menu-palette="olive"]{--menu-action:#55633a}
.menu-style-v1[data-menu-palette="woodland"]{--menu-action:#335f49}
@media(prefers-color-scheme:dark){html:not([data-platform-theme="day"]) .menu-style-v1{color-scheme:dark;--menu-bg:#211426;--menu-ink:#fff7eb;--menu-muted:#d8c6ba;--menu-card:#f6ead5;--menu-soft:#f0dfc3;--menu-line:#806977}}
html[data-platform-theme="night"] .menu-style-v1,.asistente-noche .menu-style-v1{color-scheme:dark;--menu-bg:#211426;--menu-ink:#fff7eb;--menu-muted:#d8c6ba;--menu-card:#f6ead5;--menu-soft:#f0dfc3;--menu-line:#806977}
body.commerce-ui.menu-style-v1{background:var(--menu-bg);--bg:var(--menu-bg);--surface:var(--menu-card);--ink:var(--menu-card-ink);--muted:var(--menu-card-muted);--line:var(--menu-line);--soft:var(--menu-soft);--accent:var(--menu-action);--action-text:var(--menu-action-ink);--shadow:none;color:var(--menu-ink)}
html:has(body.menu-style-v1){background:#f5eee4}
html[data-platform-theme="night"]:has(body.menu-style-v1){background:#211426}
@media(prefers-color-scheme:dark){html:not([data-platform-theme="day"]):has(body.menu-style-v1){background:#211426}}
.menu-style-v1.commerce-ui .client-top{display:flex;flex-direction:column;background:var(--menu-bg);border-color:var(--menu-line)}
.menu-style-v1.commerce-ui .client-top-inner,.menu-style-v1.commerce-ui .commerce-masthead .client-top-inner{order:-1;display:flex;position:relative;inset:auto;pointer-events:auto;min-height:56px;gap:8px;align-items:center;padding:8px var(--gap);background:var(--menu-bg);color:var(--menu-ink)}
.menu-style-v1.commerce-ui .client-brand,.menu-style-v1.commerce-ui .client-top-inner .language-picker{color:var(--menu-ink);background:transparent}
.menu-style-v1.commerce-ui .brand-accent{color:#8eaa7a}
.menu-style-v1.commerce-ui .client-hero,.menu-style-v1.commerce-ui .commerce-masthead .client-hero{background:var(--menu-bg);color:var(--menu-ink);border-radius:0;box-shadow:none;padding:18px var(--gap);min-height:116px;margin:0}
.menu-style-v1.commerce-ui .client-hero .store-subtitle,.menu-style-v1.commerce-ui .client-hero .client-eyebrow{color:var(--menu-muted)}
.menu-style-v1.commerce-ui .client-hero-art::after{display:none}
.menu-style-v1.commerce-ui .client-hero-art:not(:has(.imported-cover)){opacity:.22}
.menu-style-v1.commerce-ui .client-top .platform-theme-toggle{pointer-events:auto;flex:none}
.menu-style-v1.commerce-ui .client-hero:has(.imported-cover) .store-identity{background:var(--menu-card);color:var(--menu-card-ink);padding:.5rem 1rem;border-radius:12px}
.menu-style-v1.commerce-ui .client-hero:has(.imported-cover) .store-identity :is(.store-subtitle,.client-eyebrow){color:var(--menu-card-muted)}
.menu-style-v1.commerce-ui .client-shell{padding-bottom:calc(8rem + env(safe-area-inset-bottom));background:transparent;color:var(--menu-ink)}
html.platform-skin body.commerce-ui.menu-style-v1>main.client-shell{background:transparent;color:var(--menu-ink)}
.menu-style-v1.commerce-ui .client-shell>.notice{background:var(--menu-card);color:var(--menu-card-ink);border-color:var(--menu-line)}
.menu-style-v1.commerce-ui .client-section-head h2,.menu-style-v1.commerce-ui .client-section-head .client-eyebrow{color:var(--menu-ink)}
.menu-style-v1.commerce-ui .client-layout:has(.client-categories){grid-template-columns:minmax(160px,200px) minmax(0,1fr);gap:18px;align-items:start}
.menu-style-v1.commerce-ui .client-categories{background:transparent;padding:0;gap:7px;min-width:0}
.menu-style-v1.commerce-ui .client-categories :is(a,button){border:1px solid var(--menu-line);background:transparent;color:var(--menu-ink);border-radius:999px;font-weight:650;font-size:.95rem;min-height:44px;padding:8px 14px;white-space:normal;overflow-wrap:normal;word-break:normal;text-decoration:none}
.menu-style-v1.commerce-ui .client-categories :is(a,button)[aria-current]{background:var(--menu-action);color:var(--menu-action-ink);border-color:var(--menu-action)}
.menu-style-v1.commerce-ui .client-categories a:focus-visible{outline-offset:2px}
.menu-style-v1.commerce-ui .catalog-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:12px;list-style:none;padding:0;justify-items:stretch}
.menu-style-v1.commerce-ui .catalog-grid>li{display:flex;flex-direction:column;min-width:0;max-width:none;width:100%;margin:0;padding:10px;border:1px solid #e4d7bf;background:var(--menu-card);border-radius:18px;color:var(--menu-card-ink);box-shadow:none}
.menu-style-v1.commerce-ui .catalog-grid>li>a,.menu-style-v1.commerce-ui .catalog-grid>li>.demo-card-main{display:grid;grid-template-columns:minmax(0,30%) minmax(0,1fr);gap:12px;align-items:start;text-decoration:none;color:var(--menu-card-ink);min-width:0;flex:1}
.menu-style-v1.commerce-ui .catalog-grid :is(img,.catalog-no-photo,.demo-menu-art){display:block;width:100%;aspect-ratio:1;max-height:160px;height:auto;object-fit:cover;border-radius:12px;background:#ead9c5}
.menu-style-v1.commerce-ui .catalog-caption{padding:0;display:grid;grid-template-columns:minmax(0,1fr);gap:6px;min-width:0;color:var(--menu-card-ink)}
.menu-style-v1.commerce-ui .catalog-caption strong{font-size:clamp(1rem,2.1vw,1.3rem);line-height:1.2;overflow-wrap:anywhere}
.menu-style-v1.commerce-ui .catalog-price{grid-row:3;color:var(--menu-card-ink);font-size:1.04rem;font-weight:800}
.menu-style-v1.commerce-ui .client-description{grid-row:2;display:block;font-weight:450;color:var(--menu-card-muted);overflow-wrap:anywhere;line-height:1.35;overflow:visible}
.menu-style-v1.commerce-ui .client-quick{padding:6px 0 0;margin-inline-start:calc(30% + 12px);min-width:0;display:flex;justify-content:flex-end}
.menu-style-v1.commerce-ui .client-quick .compact-form{padding:0;min-width:0;margin:0}
.menu-style-v1.commerce-ui .client-quick :is(button,.brasa-personalize),.menu-style-v1.commerce-ui.imported-shop .client-quick button:not([disabled]),.menu-style-v1.commerce-ui.imported-shop.template-noctiva .client-quick button:not([disabled]),.menu-style-v1.commerce-ui.imported-shop.template-noctiva .client-add-item,.menu-style-v1.commerce-ui .client-order-link{border-radius:999px;background:var(--menu-action);color:var(--menu-action-ink);border-color:var(--menu-action);min-height:44px;min-width:94px;font-weight:750}
.menu-style-v1.commerce-ui .catalog-grid>li.noctiva-unavailable{opacity:.63}
.menu-style-v1.commerce-ui .client-sold-out{background:#e5d7c3;border-radius:999px;color:#604831;padding:8px 16px}
.menu-style-v1.commerce-ui .client-dock{background:var(--menu-bg);color:var(--menu-ink);border-color:var(--menu-line);box-shadow:none}
.menu-style-v1.commerce-ui .client-dock button{background:var(--menu-card);color:var(--menu-card-ink)}
/* No fixed cart bar in consultation-only mode: the navigation follows the last card. */
.menu-style-v1.commerce-ui:has(.client-dock-consultation) .client-shell{padding-bottom:1.25rem}
.menu-style-v1.commerce-ui .client-dock.client-dock-consultation{position:static;inset:auto;margin:0 auto max(.75rem,env(safe-area-inset-bottom));width:min(calc(100% - var(--gap) - var(--gap)),73rem)}
.menu-style-v1.commerce-ui .client-dock-consultation .client-dock-inner{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding:8px}
.menu-style-v1.commerce-ui .client-dock-consultation .compact-form{grid-area:1/2;justify-self:end;width:auto;max-width:100%}
.menu-style-v1.commerce-ui .client-dock-consultation .product-back{justify-self:start;max-width:100%}
.menu-style-v1.commerce-ui .client-dock-consultation :is(.back-link,button){min-height:44px;width:auto;max-width:100%;font-size:.82rem;padding:.4rem .6rem;color:var(--menu-card-ink);background:var(--menu-card);border:1px solid var(--menu-line);white-space:normal;overflow-wrap:normal}
.menu-style-v1.commerce-ui .client-dock-consultation .back-link span{position:static;clip-path:none;width:auto;height:auto;white-space:normal;overflow:visible}
/* Native dropdown must have enough room for every full language name. */
.menu-style-v1.commerce-ui .client-top-inner .language-picker{flex:0 0 auto;padding:0}
.menu-style-v1.commerce-ui .client-top-inner .language-picker select{box-sizing:border-box;width:7.3rem;max-width:none;min-height:40px;padding-inline:7px;font-size:.8rem}
@media(max-width:360px){.menu-style-v1.commerce-ui .client-top-inner,.menu-style-v1.commerce-ui .commerce-masthead .client-top-inner{gap:6px;padding-inline:10px}.menu-style-v1.commerce-ui .client-top-inner .client-brand{font-size:.76rem;padding-inline:.3rem}.menu-style-v1.commerce-ui .client-top-inner .language-picker select{font-size:.77rem;width:7rem}}

.menu-style-v1.commerce-ui .menu-search{display:flex;align-items:center;gap:8px;margin:0 0 16px;flex-wrap:wrap;background:var(--menu-card);color:var(--menu-card-ink)}
.menu-style-v1 .menu-search label{flex:1;min-width:120px;color:var(--menu-card-ink)}
.menu-style-v1 .menu-search input[type=search]{color:var(--menu-card-ink);background:var(--menu-card);border:1px solid var(--menu-line);border-radius:999px;max-width:none;width:100%;padding:10px 14px;font:inherit;min-height:44px}
.menu-style-v1.commerce-ui .menu-search button{padding:8px 16px;min-height:44px;border-radius:999px;background:var(--menu-action);color:var(--menu-action-ink)}
.menu-style-v1 .demo-order-action{text-transform:uppercase}
.menu-style-v1 .demo-order-bar{display:flex;align-items:center;justify-content:center;gap:.45rem}
.menu-style-v1 .demo-order-bar .client-cart-mark{position:relative;display:inline-flex;padding-top:.25rem}
.menu-style-v1 .demo-order-bar .client-cart-icon{width:26px;height:26px}
.menu-style-v1 .demo-menu-note{font-size:.84rem;margin:10px 0;color:var(--menu-muted)}
.menu-style-v1 .demo-order-bar{position:relative;margin:12px auto;width:calc(100% - 24px);padding:12px;border-radius:999px;background:var(--menu-action);color:var(--menu-action-ink);text-align:center;font-weight:750}
.menu-style-v1 .demo-badge{display:inline-flex;font-size:.78rem;color:#664527;background:#f0dfc3;border-radius:10px;padding:3px 8px;justify-self:start;grid-row:auto}
.menu-style-v1 .demo-card-main .catalog-price{grid-row:auto}.menu-style-v1 .demo-card-main .client-description{grid-row:auto}
.menu-style-v1 .demo-card-main .demo-menu-art{display:block}
.menu-style-v1 .demo-card-main .demo-menu-art svg{width:100%;height:100%}
.menu-style-v1 .catalog-grid li[hidden]{display:none!important}
.menu-style-v1 .demo-order-action:disabled{opacity:1;cursor:default}
@media(max-width:600px){
 .menu-style-v1.commerce-ui .client-layout:has(.client-categories){grid-template-columns:minmax(0,1fr);gap:12px}
 .menu-style-v1.commerce-ui .client-catalog-sidebar{position:relative;top:auto;width:100%}
 .menu-style-v1.commerce-ui .client-categories{flex-direction:row;overflow-x:auto;max-width:100%;padding-bottom:4px;scrollbar-width:thin}
 .menu-style-v1.commerce-ui .client-categories :is(a,button){white-space:nowrap;flex:none;min-height:44px}
 .menu-style-v1.commerce-ui .client-layout:has(.client-categories) .catalog-grid{grid-template-columns:minmax(0,1fr)}
 .menu-style-v1.commerce-ui .catalog-grid>li{padding:8px;gap:6px}
 .menu-style-v1.commerce-ui .catalog-grid>li>a,.menu-style-v1.commerce-ui .catalog-grid>li>.demo-card-main{gap:9px}
 .menu-style-v1.commerce-ui .client-quick{margin-inline-start:calc(30% + 9px)}
}
.editor-preview.menu-style-v1.mobile .client-layout:has(.client-categories){grid-template-columns:minmax(0,1fr);gap:12px}
.editor-preview.menu-style-v1.mobile .client-catalog-sidebar{position:relative;top:auto}
.editor-preview.menu-style-v1.mobile .client-categories{flex-direction:row;overflow-x:auto;max-width:100%;padding-bottom:4px;scrollbar-width:thin}
.editor-preview.menu-style-v1.mobile .client-categories :is(a,button){white-space:nowrap;flex:none;min-height:44px}
.editor-preview.menu-style-v1.mobile .catalog-grid{grid-template-columns:minmax(0,1fr)}
.editor-preview.menu-style-v1 .client-shell{padding-bottom:0}

/* General and pastry motifs: presentation only, applied to opted-in snapshots. */
.menu-style-v1.commerce-ui:is(.template-general,.template-pastry) .catalog-grid>li>a,
.menu-style-v1.commerce-ui:is(.template-general,.template-pastry) .catalog-grid>li>.demo-card-main{display:flex;flex-direction:column;gap:8px;align-items:stretch}
.menu-style-v1.commerce-ui:is(.template-general,.template-pastry) .catalog-grid :is(img,.catalog-no-photo,.demo-menu-art){width:100%;aspect-ratio:16/9;object-fit:cover;max-height:160px}
.menu-style-v1.commerce-ui:is(.template-general,.template-pastry) .client-quick{margin-inline:0;justify-content:stretch}
.menu-style-v1.commerce-ui:is(.template-general,.template-pastry) .client-quick :is(form,button){width:100%}
.menu-style-v1.commerce-ui.template-pastry .catalog-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,330px),1fr))}
@media(max-width:600px){
 .menu-style-v1.commerce-ui.template-general .client-layout:has(.client-categories) .catalog-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
 .menu-style-v1.commerce-ui.template-general .catalog-caption strong{font-size:.95rem}
 .menu-style-v1.commerce-ui.template-general .catalog-price{font-size:.98rem}
 .menu-style-v1.commerce-ui.template-general .client-description{font-size:.78rem}
 .menu-style-v1.commerce-ui.template-general .client-quick button{min-width:0;padding:5px}
 .menu-style-v1.commerce-ui.template-pastry .catalog-grid{grid-template-columns:minmax(0,1fr)}
}
.editor-preview.menu-style-v1.template-general.mobile .client-layout:has(.client-categories) .catalog-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
.editor-preview.menu-style-v1.template-general.mobile .catalog-caption strong{font-size:.95rem}
.editor-preview.menu-style-v1.template-general.mobile .client-description{font-size:.78rem}
.editor-preview.menu-style-v1.template-general.mobile .client-quick button{min-width:0;padding:5px}
.editor-preview.menu-style-v1.template-pastry.mobile .catalog-grid{grid-template-columns:minmax(0,1fr)}
`;
