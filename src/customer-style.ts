/** Shared commerce styling. Merchant-specific controls extend this in showcase.ts. */
export const customerCss = `
body.commerce-ui{color-scheme:light;--bg:#f7f5ef;--surface:#fffdf8;--ink:#202a24;--muted:#526157;--accent:#245841;--action-text:#fff;--line:#dcded4;--soft:#e6efe6;--hero:#19362a;--shadow:0 12px 30px #23352812;--gap:clamp(14px,4vw,36px);background:var(--bg);color:var(--ink);scroll-padding-bottom:6rem}
body.commerce-ui.brasa-ui{--bg:#f7f5ef;--surface:#fffdf8;--accent:#245841;--soft:#e6efe6;--hero:#19362a}
.brasa-ui.commerce-ui .client-hero{color:#fff4db}
.brasa-ui.commerce-ui .client-hero-art.brasa-art{inset:0 0 0 53%;display:grid;place-items:center;opacity:.76}
.brasa-ui.commerce-ui .brasa-art svg{width:min(95%,370px);height:100%;max-height:210px}
.brasa-ui.commerce-ui .brasa-art::after{background:linear-gradient(90deg,#19362a 0%,transparent 42%)}
.brasa-ui.commerce-ui .catalog-grid .brasa-personalize{display:flex;align-items:center;justify-content:center;min-height:44px;background:var(--soft);border:0;border-radius:11px;box-shadow:none;font-size:.85rem;font-weight:800;transform:none}
.brasa-ui.commerce-ui .catalog-grid img{object-fit:cover}
@media(max-width:480px){.brasa-ui.commerce-ui .client-hero-art.brasa-art{inset-inline-start:63%;opacity:.48}}
body.commerce-ui.noctiva-ui.light{--bg:#fffdf9;--surface:#fff;--ink:#30243c;--muted:#655971;--accent:#614171;--line:#e6d9e3;--soft:#f4ebf6;--hero:#3a2543}
body.commerce-ui.noctiva-ui:not(.light){color-scheme:dark;--bg:#171320;--surface:#251e30;--ink:#fff2fb;--muted:#d0bdcf;--accent:#dcb9ef;--action-text:#30203a;--line:#4a3a55;--soft:#3b2b47;--hero:#3a2543;--shadow:0 12px 30px #07040d35}
html:has(body.commerce-ui){scroll-padding-bottom:calc(6rem + env(safe-area-inset-bottom))}
/* Keep NOCTIVA's daylight palette even when the browser prefers dark. */
html.noctiva-day:has(body.noctiva-ui){color-scheme:only light;background:#fffdf9}
body.commerce-ui.noctiva-ui.light{color-scheme:only light}
@media(max-width:767px){
  html.noctiva-day:has(body.customer-noctiva){background:#fff}
  body.commerce-ui.customer-noctiva.light{--bg:#fff}
}
.commerce-ui :focus-visible{outline:3px solid #d18735;outline-offset:3px}
.commerce-ui a{color:var(--accent)}
.commerce-ui a,.commerce-ui button{touch-action:manipulation}
.commerce-ui button{min-height:44px;background:var(--accent);color:var(--action-text);border-color:transparent;border-radius:12px}
.commerce-ui button:disabled{opacity:.55;cursor:not-allowed}
.commerce-ui small,.commerce-ui .muted{color:var(--muted)}
.commerce-ui .client-top{background:var(--surface);border-bottom:1px solid var(--line)}
.commerce-ui .client-top-inner,.commerce-ui .client-shell,.commerce-ui .client-dock-inner{width:min(1160px,100%);margin:auto}
.commerce-ui .client-top-inner{display:flex;align-items:center;gap:12px;padding:10px var(--gap);min-height:64px}
.commerce-ui .client-brand{display:inline-flex;align-items:center;gap:.3em;min-height:44px;text-decoration:none;color:var(--ink);font-weight:850;font-size:1.16rem;letter-spacing:-.04em;white-space:nowrap}
.commerce-ui .client-brand svg{width:1.5em;height:1.5em;flex:none}.commerce-ui .platform-wordmark{display:inline-flex;align-items:center;gap:.4em;font:850 1.65rem/1.15 system-ui,sans-serif;letter-spacing:-.045em}.commerce-ui .platform-wordmark svg{width:1.38em;height:1.38em;flex:none}.commerce-ui .platform-wordmark .brand-accent{margin:0}.commerce-ui .brand-accent{color:var(--accent);margin-left:-.3em}
.commerce-ui .client-top-inner>.client-brand{margin-inline-end:auto}
.commerce-ui #theme{min-height:44px;min-width:44px;padding:4px 10px;border:1px solid var(--line);border-radius:11px;background:var(--surface);color:var(--ink);white-space:nowrap;font-size:.85rem}
.commerce-ui .client-shell{max-width:none;padding:18px var(--gap) calc(7rem + env(safe-area-inset-bottom))}
.commerce-ui .client-hero{position:relative;isolation:isolate;overflow:hidden;display:flex;align-items:center;min-height:clamp(180px,23vw,255px);padding:clamp(19px,5vw,46px);border-radius:22px;background:var(--hero);color:#fff7fe;box-shadow:var(--shadow);margin-bottom:20px}
.commerce-ui .client-hero.compact-hero{min-height:clamp(115px,16vw,175px)}
.commerce-ui .client-hero>div:first-child{position:relative;z-index:1;max-width:31rem}
.commerce-ui .client-hero h1,.commerce-ui .client-shop-name{display:block;font:700 clamp(2.3rem,5.5vw,4.4rem)/1 Georgia,serif;letter-spacing:-.045em;margin:.22em 0;overflow-wrap:anywhere}
.commerce-ui .client-hero p:last-child{margin:.65rem 0 0}
.commerce-ui .client-eyebrow{font-size:.72rem;letter-spacing:.14em;font-weight:850;margin:0;color:var(--accent)}
.commerce-ui .client-hero .client-eyebrow{color:#edce90}
.commerce-ui .client-hero-art{position:absolute;inset:0 0 0 30%;pointer-events:none}
.commerce-ui .client-hero-art::after{position:absolute;inset:0;content:"";background:linear-gradient(90deg,#3a2543 0%,#3a2543d9 26%,#3a25434a 70%,transparent)}
.commerce-ui .client-hero-art .hero{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:72% 45%;transition:opacity .28s ease}
.commerce-ui .client-hero-art .day,.commerce-ui.light .client-hero-art .night{opacity:0}
.commerce-ui.light .client-hero-art .day{opacity:1}
.customer-noctiva.light .client-hero{background:#fff3e4;color:#30243c}
.customer-noctiva.light .client-hero .client-eyebrow{color:#69456d}
.customer-noctiva.light .client-hero-art::after{background:linear-gradient(90deg,#fff3e4 0%,#fff3e4fa 20%,#fff3e4c9 47%,#fff3e441 72%,transparent 100%)}
.commerce-ui .client-layout{display:grid;gap:18px}
.commerce-ui .client-layout>section,.commerce-ui .client-catalog-sidebar{min-width:0}
.commerce-ui .client-catalog-sidebar .client-section-head{padding-inline:10px;margin-bottom:12px;overflow-wrap:anywhere}
.commerce-ui .client-catalog-sidebar .client-catalog-title{min-width:0}
/* Keep the result count available to assistive technology without taking up catalogue space. */
.commerce-ui .client-catalog-count{position:absolute;width:1px;height:1px;padding:0;margin:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.commerce-ui .client-layout:has(.client-categories){grid-template-columns:clamp(88px,24vw,174px) minmax(0,1fr);align-items:start}
.commerce-ui .client-categories{display:flex;align-self:start;gap:4px;flex-direction:column;padding:5px;background:var(--soft);border-radius:14px}
.commerce-ui .client-categories a{display:flex;align-items:center;min-height:44px;padding:6px 12px;border-radius:10px;color:var(--ink);text-decoration:none;font-size:.88rem;font-weight:750;overflow-wrap:anywhere}
.commerce-ui .client-categories a[aria-current]{background:var(--surface);box-shadow:0 2px 6px #0001}
.commerce-ui .client-section-head{display:flex;align-items:end;justify-content:space-between;gap:12px;margin:0 0 12px}
.commerce-ui .client-section-head h2,.commerce-ui .inventory h2{font-size:clamp(1.35rem,3vw,2rem);line-height:1.1;letter-spacing:-.035em;margin:.15em 0}
.commerce-ui .client-section-head .muted{margin:0;text-align:right;font-size:.85rem}
.commerce-ui .catalog-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(9px,2vw,16px);margin:0;justify-items:stretch}
.commerce-ui .catalog-grid>li{max-width:none;display:flex}
.commerce-ui :is([data-live-product],[data-live-buy],[data-live-stock],.catalog-grid,label[data-live-extra-retired])[hidden]{display:none!important}
.commerce-ui .catalog-grid>li.noctiva-unavailable:not([inert]) img{opacity:.64;filter:saturate(.55)}
.commerce-ui .catalog-grid a{display:flex;flex-direction:column;flex:1;min-width:0;border:1px solid var(--line);border-radius:18px;background:var(--surface);color:var(--ink);box-shadow:var(--shadow);transition:transform .16s ease;overflow:hidden}
.commerce-ui .catalog-grid a:hover{transform:translateY(-2px)}
.commerce-ui .catalog-grid img,.commerce-ui .catalog-no-photo{background:var(--soft);width:100%;height:auto;max-height:225px;aspect-ratio:4/3;object-fit:cover;flex:none}
.commerce-ui .catalog-no-photo svg{width:3.2rem;height:3.2rem;color:var(--muted)}
.commerce-ui .catalog-caption{flex:1;display:grid;grid-template-columns:minmax(0,1fr) max-content;gap:6px;align-items:start;padding:clamp(9px,2vw,15px)}
.commerce-ui .catalog-price{font-size:.9rem;font-weight:850}
.commerce-ui .client-description{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;grid-column:1/-1;color:var(--muted);font-size:.86rem}
.commerce-ui .client-view{display:flex;align-items:center;justify-content:center;min-height:44px;margin:0 clamp(9px,2vw,15px) clamp(9px,2vw,15px);border-radius:11px;background:var(--soft);font-size:.85rem;font-weight:800}
.commerce-ui nav.catalog-pages{margin-top:12px}
.commerce-ui .catalog-pages a{display:inline-flex;align-items:center;min-height:44px}
.commerce-ui .inventory,.commerce-ui .client-detail,.commerce-ui .client-empty{background:var(--surface);border:1px solid var(--line);border-radius:18px;color:var(--ink);padding:clamp(13px,3vw,22px);box-shadow:var(--shadow)}
.commerce-ui .client-empty{margin:0}
.commerce-ui .inventory{margin-top:20px;scroll-margin-block-start:12px}
.commerce-ui .inventory-list li+li{border-color:var(--line)}
.commerce-ui .inventory-list button{margin-top:7px}
.commerce-ui .cart-total{border-top:1px solid var(--line);padding-top:.7rem;font-size:1.1rem}
.commerce-ui .client-order-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.commerce-ui .client-utility{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;margin-top:20px;align-items:center}
.commerce-ui .client-utility button{background:var(--surface);color:var(--accent);border:1px solid var(--line)}
.commerce-ui .client-dock{position:fixed;inset:auto 0 0;z-index:3;background:var(--surface);border-top:1px solid var(--line);box-shadow:0 -4px 22px #0002}
.commerce-ui .client-dock-inner{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:clamp(4px,1vw,12px);padding:8px var(--gap) calc(8px + env(safe-area-inset-bottom))}
.commerce-ui .client-dock-inner>.product-back{grid-area:1/1;justify-self:start}
.commerce-ui .client-dock-inner>[data-cart-count]{grid-area:1/1;justify-self:end}
.commerce-ui .client-dock-inner>.client-order-link{grid-area:1/2}
.commerce-ui .client-dock-inner>.compact-form{grid-area:1/3}
.commerce-ui .client-dock .product-back,.commerce-ui .client-dock .compact-form{margin:0;padding:0;border:0;background:transparent;min-width:0}
.commerce-ui .client-dock .compact-form{justify-self:end}
.commerce-ui .client-dock :is(.back-link,button){min-height:44px;padding:.4rem clamp(.35rem,1vw,.8rem);font:700 .88rem/1.2 system-ui,sans-serif}
.commerce-ui .client-dock button{margin:0;max-width:100%;background:var(--soft);color:var(--accent);border:1px solid var(--line);overflow-wrap:anywhere}
.commerce-ui .client-dock [data-cart-count]{text-align:end;font-size:.85rem;line-height:1.15}
.commerce-ui .client-order-link{display:inline-flex;align-items:center;gap:clamp(4px,1vw,14px);min-height:48px;padding:8px clamp(6px,1.35vw,16px);border-radius:13px;font-weight:800;background:var(--accent);color:var(--action-text);text-decoration:none;white-space:nowrap}
.commerce-ui .client-order-link .client-cart-icon{width:24px;height:24px}
.commerce-ui .client-order-link[aria-disabled=true]{cursor:not-allowed;pointer-events:none}
.commerce-ui:not(.noctiva-ui) .client-order-link[aria-disabled=true]{opacity:.55;background:var(--soft);color:var(--ink)}
@media(max-width:620px){
  .commerce-ui .client-dock-inner{grid-template-columns:44px minmax(0,1fr) auto minmax(0,1fr) 44px;padding-inline:clamp(4px,1.5vw,10px)}
  .commerce-ui .client-dock-inner>[data-cart-count]{grid-area:1/2}
  .commerce-ui .client-dock-inner>.client-order-link{grid-area:1/3}
  .commerce-ui .client-dock-inner>.compact-form{grid-area:1/4/2/6}
  .commerce-ui .client-dock .back-link{position:relative;min-width:44px;justify-content:center}
  .commerce-ui .client-dock .back-link span{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
  .commerce-ui .client-dock [data-cart-count]{font-size:.72rem}
  .commerce-ui .client-order-link,.commerce-ui .client-dock button{font-size:.78rem}
  .commerce-ui .client-order-link .client-cart-icon{width:21px;height:21px}
}
@media(max-width:420px){
  .commerce-ui .client-dock-inner{grid-template-columns:44px minmax(0,1.12fr) auto minmax(0,1fr) 44px}
  .commerce-ui .client-dock [data-cart-count]{min-width:0;overflow-wrap:anywhere}
  .commerce-ui .client-order-link{display:grid;grid-template-columns:max-content auto;gap:0 .4rem;justify-content:center;justify-items:center;padding:.3rem .4rem}
  .commerce-ui .client-order-link>span{grid-column:1/-1}
}
.commerce-ui .client-detail h1{font-size:clamp(1.7rem,5vw,2.9rem);overflow-wrap:anywhere}
.commerce-ui .client-facts{min-width:0}
.commerce-ui .client-detail form{background:var(--soft);border-color:var(--line);padding:clamp(12px,3vw,18px)}
.commerce-ui input{background:var(--surface);border-color:var(--muted);max-width:10rem;min-height:44px}
.commerce-ui .product-photo{width:100%;max-height:min(65vw,330px);margin-block:12px;object-position:center;background:var(--soft)}
/* The platform directory follows the browser, with both palettes authored here. */
html:has(body.customer-directory),body.commerce-ui.customer-directory{color-scheme:only light}
@media (prefers-color-scheme:dark){
  html:not([data-platform-theme="day"]):has(body.customer-directory){color-scheme:only dark;background:#1a201d}
  html:not([data-platform-theme="day"]) body.commerce-ui.customer-directory{
    color-scheme:only dark;--bg:#1a201d;--surface:#242d28;--ink:#f2f5ef;--muted:#b7c8bc;
    --accent:#b1dfc1;--action-text:#1a201d;--line:#48574e;--soft:#303e35;--hero:#19362a;--shadow:0 12px 30px #0005
  }
}

  html[data-platform-theme="night"]:has(body.customer-directory){color-scheme:only dark;background:#1a201d}
  html[data-platform-theme="night"] body.commerce-ui.customer-directory{
    color-scheme:only dark;--bg:#1a201d;--surface:#242d28;--ink:#f2f5ef;--muted:#b7c8bc;
    --accent:#b1dfc1;--action-text:#1a201d;--line:#48574e;--soft:#303e35;--hero:#19362a;--shadow:0 12px 30px #0005
  }


.commerce-ui .customer-stores{list-style:none;padding:0;display:grid;gap:.65rem}
.commerce-ui .customer-stores .action-link{display:flex;align-items:center;min-height:48px;background:var(--surface);color:var(--accent);border-radius:14px;border:1px solid var(--line)}
.commerce-ui .client-skip:not(:focus){position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.commerce-ui .client-skip:focus{position:absolute;top:3px;left:3px;z-index:5;background:var(--surface);padding:10px}
@media(max-width:600px){.commerce-ui .client-layout:has(.client-categories){gap:8px}.commerce-ui .client-layout:has(.client-categories) .catalog-grid{grid-template-columns:minmax(0,1fr)}.commerce-ui .client-categories a{font-size:.77rem;padding:5px;line-height:1.25}.commerce-ui .client-catalog-sidebar .client-section-head{padding-inline:3px;margin-bottom:8px}.commerce-ui .client-catalog-sidebar h2{font-size:clamp(1rem,4vw,1.35rem)}.commerce-ui .client-catalog-sidebar .client-eyebrow{font-size:.6rem;letter-spacing:.07em}}
@media(min-width:810px){.commerce-ui .client-layout:has(.client-categories){grid-template-columns:174px minmax(0,1fr)}.commerce-ui .client-catalog-sidebar{position:sticky;top:16px}.commerce-ui .catalog-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:450px){.commerce-ui .catalog-caption{grid-template-columns:1fr}.commerce-ui .client-description{grid-column:auto}}
/* Desktop catalogue: short, bounded thumbnails, even with one product. */
@media(min-width:810px){
  .customer-ui .catalog-grid{grid-template-columns:repeat(auto-fill,minmax(min(100%,12rem),1fr));justify-items:start}
  .customer-ui .catalog-grid>li{width:100%;max-width:13.5rem;min-width:0}
  .customer-ui .catalog-grid img,.customer-ui .catalog-no-photo{aspect-ratio:3/2;max-height:144px}
}
@media(prefers-reduced-motion:reduce){.commerce-ui .catalog-grid a,.commerce-ui .client-hero-art .hero{transition:none}}

.commerce-ui .catalog-grid>li{flex-direction:column;border:1px solid var(--line);border-radius:18px;background:var(--surface);box-shadow:var(--shadow);overflow:hidden}
.commerce-ui .catalog-grid a{border:0;border-radius:0;background:transparent;box-shadow:none;overflow:visible}
.commerce-ui .catalog-grid a:hover{transform:none}
.commerce-ui .catalog-grid a:focus-visible{outline-offset:-3px}
.commerce-ui .client-quick{padding:0 clamp(9px,2vw,15px) clamp(9px,2vw,15px)}
.commerce-ui .client-quick button,.commerce-ui .client-sold-out{width:100%;display:flex;align-items:center;justify-content:center;min-height:44px;background:var(--soft);color:var(--ink);font:800 .85rem/1.2 system-ui,sans-serif;border:0;border-radius:11px;padding:8px}
.commerce-ui .client-sold-out{color:var(--muted);background:var(--bg)}
.commerce-ui .client-quick[aria-busy=true]{opacity:.64;pointer-events:none}
.commerce-ui .client-cart{width:min(560px,calc(100% - 24px));max-height:calc(100dvh - 24px);background:var(--surface);color:var(--ink);border:1px solid var(--line);border-radius:22px;padding:clamp(15px,4vw,25px);box-shadow:0 20px 70px #0005;overflow:auto;overscroll-behavior:contain}
.commerce-ui .client-cart[open]:not(:modal){position:fixed;inset:auto 0 0;margin:0 auto 12px;z-index:5}
.commerce-ui .client-cart::backdrop{background:#100e16b0}
body.commerce-ui:has(.client-cart:modal){overflow:hidden}
.commerce-ui .client-cart[open]{animation:cart-in .16s ease-out}
@keyframes cart-in{from{transform:translateY(8px);opacity:.5}to{transform:none;opacity:1}}
@media(prefers-reduced-motion:reduce){.commerce-ui .client-cart[open]{animation:none}}
.commerce-ui .client-cart-head,.commerce-ui .client-subtotal{display:flex;justify-content:space-between;align-items:center;gap:12px}
.commerce-ui .client-cart-head h2{margin:0;font-size:clamp(1.45rem,4vw,2.1rem);letter-spacing:-.04em}
.commerce-ui .client-close{display:grid;place-items:center;min-width:44px;min-height:44px;text-decoration:none;background:var(--soft);border:1px solid var(--line);color:var(--ink);border-radius:11px;font-size:1.55rem;font-weight:800}
.commerce-ui [data-cart-message]:empty{display:none}
.commerce-ui [data-cart-message]:not(.platform-toast){position:fixed;z-index:4;bottom:calc(72px + env(safe-area-inset-bottom));right:var(--gap);margin:0;background:var(--surface);color:var(--ink);box-shadow:var(--shadow);border:1px solid var(--line);border-radius:12px;padding:8px 12px;max-width:min(26rem,calc(100% - 28px))}
.commerce-ui .client-detail fieldset{margin:.8rem 0;border:1px solid var(--line);border-radius:12px;padding:8px}
.commerce-ui .client-detail legend{font-weight:750}
.client-order-config{--extra-tile-width:62px;display:grid;grid-template-columns:max-content minmax(0,1fr);grid-template-areas:"qtyLabel ." "qty submit" "subtotal subtotal";align-items:center;gap:3px 8px;min-width:0;margin-bottom:.45rem}
.client-order-config.with-extras{grid-template-columns:max-content minmax(0,1fr) max-content;grid-template-areas:"qtyLabel extrasLabel ." "qty extras submit" ". extrasHint ." "subtotal subtotal subtotal"}
.commerce-ui .client-order-config .client-config-label{align-self:start;margin:0;font:750 .9rem/1.3 system-ui,sans-serif}
.client-config-quantity,.client-config-extras,.client-config-purchase{display:contents}
.client-qty-label{grid-area:qtyLabel}
.client-extras-label{grid-area:extrasLabel;width:var(--extra-tile-width);max-width:100%;text-align:center}
.client-extras-limit{grid-area:extrasHint}
.client-extra-grid{grid-area:extras;display:flex;align-items:flex-start;gap:2px;min-width:0;padding:2px 0 3px;overflow-x:auto;overscroll-behavior-inline:contain;scrollbar-width:thin}
.commerce-ui .client-extra-tile{position:relative;flex:0 0 var(--extra-tile-width);margin:0;cursor:pointer;text-align:center}
.client-cart-icon{width:1.15em;height:1.15em;flex:none}
.commerce-ui .client-add-copy{text-transform:uppercase}
.commerce-ui :is(.client-quick button,.client-add-item) .client-cart-icon{width:1.75em;height:1.75em;flex:none;vertical-align:middle}
/* The cart rim is drawn over the red disc, while the number remains legible above both. */
.client-cart-sprite{position:absolute;overflow:hidden}
.commerce-ui .client-cart-mark{isolation:isolate}
.commerce-ui .client-cart-mark>.client-cart-icon{position:relative;z-index:1}
.commerce-ui .client-cart-badge{position:absolute;top:-.42rem;left:15%;right:0;margin-inline:auto;width:max-content;display:flex;align-items:center;justify-content:center;min-width:1.22rem;height:1.22rem;box-sizing:border-box;padding:0 .2rem;color:#fff;font:750 .72rem/1 system-ui,sans-serif;white-space:nowrap}
.commerce-ui .client-cart-badge[hidden]{display:none}
.commerce-ui .client-cart-badge::before{content:'';position:absolute;inset:0;border-radius:999px;background:#d51127;box-shadow:0 0 0 1px #fff3;z-index:0}
.commerce-ui .client-cart-badge>span{position:relative;z-index:2;text-shadow:0 0 2px #9f0c1b,0 1px 1px #9f0c1b}
.commerce-ui .client-quick button,.commerce-ui .client-order-actions button,.commerce-ui .client-add-item{display:inline-flex;align-items:center;justify-content:center;gap:.4em}
.commerce-ui .client-add-item{grid-area:submit;justify-self:start;min-height:44px;padding:.3rem .6rem;white-space:nowrap;margin:0}
.commerce-ui .client-extra-tile input{position:absolute;width:1px;height:1px;min-height:0;opacity:0}
.client-extra-tile-content{display:grid;justify-items:center;gap:2px;min-width:0;padding:4px 2px;border:1px solid transparent;border-radius:10px;font-size:.81rem;overflow-wrap:anywhere}
.client-extra-tile-content small{font-size:.72rem}
.client-extra-tile .extra-photo{display:inline-grid;place-items:center;width:42px;height:42px;border-radius:50%;object-fit:cover;background:var(--soft,#eee)}
.client-extra-tile input:checked + span{border-color:var(--accent,currentColor);background:var(--soft,#eee);box-shadow:inset 0 0 0 1px var(--accent,currentColor)}
.client-extra-tile input:focus-visible + span{outline:2px solid currentColor;outline-offset:1px}
.commerce-ui .client-extra{display:flex;align-items:center;gap:8px;min-height:44px;margin:0;padding:4px 8px}
.commerce-ui .client-extra input{width:20px;min-height:24px;accent-color:var(--accent)}
.commerce-ui .client-extra strong{margin-left:auto}
.commerce-ui .client-qty{grid-area:qty;display:flex;align-items:center;gap:3px;margin:0}
.commerce-ui .client-qty input{width:3.1rem;min-height:44px;padding:.2rem .25rem;text-align:center;appearance:textfield;font-variant-numeric:tabular-nums}
.commerce-ui .client-qty input::-webkit-inner-spin-button,.commerce-ui .client-qty input::-webkit-outer-spin-button{appearance:none;margin:0}
.client-qty-steps{display:grid;gap:3px}
.commerce-ui .client-qty button{display:grid;place-items:center;min-width:44px;min-height:44px;padding:0;margin:0}
.client-qty-steps svg{width:16px;height:16px}
.client-order-config .client-subtotal{grid-area:subtotal;margin-top:.35rem;white-space:nowrap;gap:.4em}
.customer-ui .client-detail-layout{display:grid;grid-template-areas:"photo" "choose" "measures" "description";gap:12px;min-width:0}
@media(max-width:809px){.customer-ui .client-detail-layout:not(:has(>.product-photo)){grid-template-areas:"choose" "measures" "description"}}
.customer-ui .client-detail-layout>.product-photo{grid-area:photo;margin:0;border-radius:14px;object-fit:contain}
.client-detail-info{grid-area:choose;min-width:0}
.customer-ui .client-detail-info form{margin:0;border-radius:14px}
.client-product-measures{grid-area:measures;display:grid;grid-template-columns:max-content minmax(0,1fr);align-content:start;gap:.4rem .8rem}
.client-product-text{grid-area:description}
.customer-ui .client-detail-layout .client-facts{margin:0;line-height:1.35}
.customer-ui .client-detail-layout .client-facts dd{margin:0}
.customer-ui .client-product-text dd+dt{margin-top:.45rem}
@media(max-width:480px){
  .client-order-config{--extra-tile-width:54px;column-gap:5px}
  .commerce-ui .client-qty{gap:2px}
  .commerce-ui .client-qty input{width:2.35rem}
  .commerce-ui .client-qty button{min-width:34px}
  .commerce-ui .client-add-item{padding-inline:.32rem;font-size:.81rem}
}
.commerce-ui .client-delivery{background:var(--soft);border-color:var(--line);color:var(--ink)}
.commerce-ui .client-delivery-dismissible{display:flex;align-items:center;justify-content:space-between;gap:.65rem}
.commerce-ui .client-delivery-dismissible p{min-width:0;margin:0;overflow-wrap:anywhere}
.commerce-ui .client-delivery-dismissible .client-delivery-close{
  flex:0 0 44px;display:grid;place-items:center;inline-size:44px;block-size:44px;margin:0;padding:0;
  border:0;border-radius:10px;background:#d9bee8;color:#321b49;font:700 1.45rem/1 system-ui,sans-serif;
}
.commerce-ui .client-delivery-close:hover{background:#e8d4f1}
.commerce-ui .client-delivery-close:focus-visible{outline:2px solid currentColor;outline-offset:-4px}
.commerce-ui .client-cart #checkout-point{display:block;width:100%;margin:.3rem 0 .65rem;background:var(--surface);color:var(--ink);border-color:var(--line);min-height:44px}
.commerce-ui .client-cart .cart-line-info{min-width:0;overflow-wrap:anywhere}
.commerce-ui .client-cart .inventory-list>li{align-items:center}
.commerce-ui .client-cart .cart-line-actions{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex:none;text-align:right;white-space:nowrap}
.commerce-ui .client-cart .cart-line-actions .compact-form{margin:0;padding:0;border:0;background:transparent}
.commerce-ui .client-cart .remove-line{display:grid;place-items:center;min-width:44px;min-height:44px;margin:0;padding:0;background:var(--soft);color:var(--accent);border:1px solid var(--line);border-radius:11px}
.commerce-ui .client-cart .remove-line:hover{border-color:currentColor}
.commerce-ui .client-cart .remove-line svg{width:20px;height:20px}
@media(min-width:810px){
  :is(.customer-ui,.merchant-ui.noctiva-ui) .client-hero{min-height:clamp(128px,13vw,164px);padding:16px clamp(22px,4vw,36px);margin-bottom:16px}
  :is(.customer-ui,.merchant-ui.noctiva-ui) .client-hero.compact-hero{min-height:clamp(84px,8vw,104px);padding-block:10px}
  :is(.customer-ui,.merchant-ui.noctiva-ui) .client-hero .client-shop-name{font-size:clamp(2rem,4vw,3rem)}
  :is(.customer-ui,.merchant-ui.noctiva-ui) .compact-hero .client-shop-name{font-size:clamp(1.7rem,3vw,2.4rem)}
  .customer-ui .client-shell:has(>.client-detail){padding-block:12px 20px}
  .customer-ui .client-detail{padding:16px 20px}
  .customer-ui .client-detail h1{font-size:clamp(1.7rem,3vw,2.3rem);margin:.15em 0 .4em}
  .customer-ui .client-detail-layout{grid-template-columns:minmax(0,30%) minmax(0,1fr);grid-template-areas:"choose choose" "measures description";align-items:stretch;gap:10px}
  .customer-ui .client-detail-layout:has(>.product-photo){grid-template-areas:"photo choose" "measures description"}
  .customer-ui .client-detail-info{display:grid;align-content:stretch}
  .customer-ui .client-detail-info form{display:grid;align-content:center}
  .customer-ui .client-detail-info form{min-height:clamp(174px,29vh,214px);padding:clamp(.7rem,2vw,1.35rem)}
  .commerce-ui .client-order-config{grid-template-columns:max-content minmax(0,1fr);grid-template-areas:"quantity purchase";column-gap:clamp(.65rem,2.1vw,2rem);margin:0}
  .commerce-ui .client-order-config.with-extras{grid-template-columns:max-content minmax(0,1fr) max-content;grid-template-areas:"quantity extras purchase"}
  .client-config-quantity,.client-config-extras{display:grid;grid-template-rows:auto minmax(92px,max-content);align-items:center;align-content:start;align-self:stretch;gap:.45rem;min-width:0}
  .client-config-quantity{grid-area:quantity}
  .client-config-extras{grid-area:extras;width:max-content;max-width:100%;justify-self:center}
  .commerce-ui :is(.client-config-quantity,.client-config-extras)>*{grid-area:auto}
  .client-config-purchase{grid-area:purchase;display:grid;gap:.5rem;min-width:0;justify-self:end}
  .client-order-config .client-config-purchase>*{grid-area:auto;margin:0}
  .client-order-config .client-config-purchase .client-subtotal{font-size:.875rem;gap:.85em}
  .commerce-ui .client-order-config .client-qty{gap:clamp(.35rem,1.3vw,1rem)}
  .commerce-ui .client-order-config .client-qty input{width:clamp(3.9rem,5.1vw,5.65rem);min-height:72px;font-size:clamp(1.35rem,2vw,1.85rem)}
  .commerce-ui .client-order-config .client-add-item{min-width:100%;padding-inline:.75rem}
  .customer-ui .client-detail-layout>.client-product-measures,.customer-ui .client-detail-layout>.client-product-text{padding:.2rem .4rem}
  .customer-ui .client-detail-layout>.product-photo{width:100%;height:clamp(174px,29vh,214px);max-height:none;margin:0;object-fit:contain}
  .customer-ui .client-detail-info{min-width:0}
  .customer-ui .client-detail-info label[for="cart-quantity"]{margin-top:0}
  .customer-ui .client-detail-info .actions{margin-top:8px}
  .customer-ui .client-detail-info>.notice{margin:0}
  .customer-ui .client-shell:has(>.client-detail)>.product-back{margin-top:.7rem}
}

/* One storefront header: controls overlay the artwork, without a second bar. */
.commerce-ui .commerce-masthead{position:relative;isolation:isolate;border:0;background:transparent}
.commerce-ui .commerce-masthead .client-hero{margin:0;border-radius:0;min-height:180px;padding:60px var(--gap) 16px}
.commerce-ui .commerce-masthead .client-top-inner{position:absolute;z-index:2;inset:0 0 auto;min-height:0;width:100%;padding:6px clamp(14px,2.4vw,36px);gap:8px;pointer-events:none}
.commerce-ui .commerce-masthead :is(.client-brand,#theme){pointer-events:auto;color:#fff8fc;background:#24192cd9;border:1px solid #ffffff47}
.commerce-ui .commerce-masthead .client-brand{padding:0 .55rem;border-radius:12px;font-size:clamp(.94rem,1.8vw,1.16rem)}
.commerce-ui .commerce-masthead .brand-accent{color:#f3c7ff}
.commerce-ui .commerce-masthead #theme{flex:none}
.commerce-ui.light .commerce-masthead :is(.client-brand,#theme){color:#30243c;background:#fff8eff0;border-color:#80536d50}
.commerce-ui.light .commerce-masthead .brand-accent{color:#684279}
.commerce-ui .commerce-masthead .client-hero>.store-identity{max-width:100%;min-width:0}
.commerce-ui .commerce-masthead .store-subtitle{margin:.28rem 0 0;font-size:clamp(.78rem,1.6vw,1rem);line-height:1.35}
.commerce-ui.noctiva-ui .commerce-masthead .store-subtitle{color:#fff;font-weight:700;letter-spacing:-.012em;text-shadow:0 1px 2px #24152d,0 0 6px #24152dcc}
.commerce-ui.noctiva-ui.light .commerce-masthead .store-subtitle{color:#30243c;text-shadow:0 1px 2px #fff8f0,0 0 5px #fff8f0}
.commerce-ui .commerce-masthead .client-shop-name{margin:.18em 0;line-height:1.05;font-size:clamp(2rem,4vw,3rem)}
.commerce-ui .commerce-masthead .client-hero-art .hero{object-position:72% 54%}
.commerce-ui .commerce-masthead .client-hero-art::after{background:linear-gradient(90deg,#3a2543 0%,#3a2543e0 28%,#3a25436b 66%,transparent)}
.commerce-ui.light .commerce-masthead .client-hero-art::after{background:linear-gradient(90deg,#fff3e4 0%,#fff3e4f0 28%,#fff3e491 66%,transparent)}
.commerce-ui.brasa-ui .commerce-masthead .client-hero-art::after{background:linear-gradient(90deg,#19362a 0%,transparent 55%)}
.commerce-ui .commerce-masthead .client-hero.compact-hero{min-height:152px}
@media(min-width:992px){
  /* The two illustrations frame the face at different heights. Keep the
     artwork from stretching too wide, so the narrow header doesn't crop it. */
  .commerce-ui.noctiva-ui .commerce-masthead .client-hero-art{inset-inline:auto clamp(72px,8.5vw,160px);width:min(68%,880px)}
  .commerce-ui.noctiva-ui .commerce-masthead .compact-hero .client-hero-art{width:min(68%,760px)}
  .commerce-ui.noctiva-ui .commerce-masthead .client-hero-art .night{object-position:72% 53%}
  .commerce-ui.noctiva-ui .commerce-masthead .client-hero-art .day{object-position:72% 38%}
  .commerce-ui.noctiva-ui .commerce-masthead .client-hero-art::after{background:linear-gradient(90deg,#3a2543 0%,#3a2543d9 35%,transparent 73%,transparent 85%,#3a2543 100%)}
  .commerce-ui.noctiva-ui.light .commerce-masthead .client-hero-art::after{background:linear-gradient(90deg,#fff3e4 0%,#fff3e4ee 35%,transparent 73%,transparent 85%,#fff3e4 100%)}
  .commerce-ui .commerce-masthead .client-top-inner{inset:0;align-items:center}
  .commerce-ui .commerce-masthead .client-hero{min-height:118px;padding:12px clamp(172px,14vw,196px);justify-content:center;text-align:center}
  .commerce-ui .commerce-masthead .client-hero.compact-hero{min-height:100px;padding-block:10px}
  .commerce-ui .commerce-masthead .client-hero>.store-identity{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;column-gap:clamp(12px,1.6vw,26px);row-gap:5px}
  .commerce-ui .commerce-masthead .store-identity :is(.client-eyebrow,.client-shop-name,.store-subtitle){margin:0}
  .commerce-ui .commerce-masthead .client-shop-name{font-size:clamp(2rem,3.8vw,3.3rem)}
  .commerce-ui .commerce-masthead .store-subtitle{font-size:clamp(.8rem,1.35vw,1.06rem)}
}
/* Keep the heavier subtitle clear of the mode controls on smaller laptops. */
@media(min-width:992px) and (max-width:1150px){
  .commerce-ui.noctiva-ui .commerce-masthead .store-subtitle{font-size:.77rem}
  .commerce-ui.noctiva-ui .commerce-masthead .client-hero>.store-identity{column-gap:10px}
}
@media(max-width:991px){
  .commerce-ui .commerce-masthead .client-hero-art{inset-inline-start:13%}
  .commerce-ui .commerce-masthead .client-hero-art .hero{object-position:68% 52%}
  .commerce-ui .commerce-masthead .client-hero-art::after{background:linear-gradient(90deg,#3a2543 0%,#3a2543b0 38%,#3a254326 82%,transparent)}
  .commerce-ui.light .commerce-masthead .client-hero-art::after{background:linear-gradient(90deg,#fff3e4 0%,#fff3e4db 38%,#fff3e444 82%,transparent)}
}
.commerce-ui.customer-noctiva .client-hero .client-store-info-trigger{display:inline-grid;justify-items:center;gap:2px;min-height:44px;margin:0;padding:4px 8px;line-height:1.15;border:1px solid #ffffff47;background:#2f2042;color:#fff;cursor:pointer;font:inherit;border-radius:12px}
.commerce-ui.customer-noctiva .client-hero .client-store-info-trigger > strong{display:block;color:#fff;font-size:.86rem;font-weight:850}
.commerce-ui.customer-noctiva .client-hero .client-store-info-trigger .client-eyebrow{color:#edce90}
.commerce-ui.customer-noctiva .client-hero .client-store-info-trigger:hover > strong{text-decoration:underline;text-underline-offset:2px}
.commerce-ui.customer-noctiva .client-store-info{box-sizing:border-box;width:min(34rem,calc(100% - 24px));max-width:100%;max-height:min(85dvh,740px);overflow:auto;background:#f4e3cd;color:#2b1d3a;border:1px solid #d8bfa5;border-radius:18px;padding:clamp(12px,4vw,24px);box-shadow:0 12px 40px #1b122670;overflow-wrap:anywhere}
.client-store-info::backdrop{background:#1b1226aa}
.client-store-info-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px}
.client-store-info-head h2,.client-store-info h3{margin:0}
.commerce-ui .client-store-info-head button{display:grid;place-items:center;min-width:44px;min-height:44px;padding:0;margin:0;font-size:1.4rem}
.client-store-info-cover{position:relative;display:grid;align-content:end;min-height:108px;overflow:hidden;padding:.75rem;border-radius:var(--n-custom-card-radius,14px);background:#2f2042;color:#fff}
.client-store-info-cover img:not([hidden]){position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:var(--n-custom-picture-x,72%) var(--n-custom-picture-y,52%)}
.client-store-info-cover > div{position:relative;padding:.4rem .65rem;background:#1b1226cf;border-radius:8px;color:#fff;width:fit-content}
.commerce-ui.customer-noctiva .client-store-info .client-store-info-cover small{display:block;color:#fff}
.client-store-info-options{display:grid;gap:.45rem;margin:.75rem 0}
.client-store-info-options > div{padding-block-end:.4rem;border-bottom:1px solid var(--n-custom-border,#d8bfa5)}
.client-store-info-options dt{font-weight:700}.client-store-info-options dd{margin:0}
.commerce-ui.customer-noctiva .client-store-info .client-shop-hours{display:grid;gap:3px;margin:0 0 .75rem;padding:0;color:inherit;background:none}
.commerce-ui .client-store-info .shop-public-contact{display:grid;gap:2px;margin:0;padding:0;background:none;color:inherit;border:0;box-shadow:none}
.commerce-ui .client-store-info .shop-public-contact h2{margin:0;font-size:1.15rem}
.client-store-info .settings-payment-preview{width:fit-content;border-radius:8px;padding:.3rem .55rem;margin:.75rem 0 0}

/* NOCTIVA: keep this design scoped away from the rest of the platform. */
@font-face{font-family:Noctiva Inter;src:url('/inter-noctiva-400.woff') format('woff');font-weight:400 549;font-style:normal;font-display:swap}
@font-face{font-family:Noctiva Inter;src:url('/inter-noctiva-700.woff') format('woff');font-weight:550 900;font-style:normal;font-display:swap}
body.commerce-ui.noctiva-ui{font-family:"Noctiva Inter",Inter,system-ui,sans-serif;--noctiva-cream:#fff6e9;--noctiva-ink:#2b1d3a;--noctiva-sage:#5f8f5a;--noctiva-honey:#d9903f}
body.commerce-ui.noctiva-ui:not(.light){--bg:#1b1226;--surface:#2a1b3d;--ink:#fff6e9;--muted:#cbbddd;--accent:#dcb9ef;--line:#4a3566;--soft:#38264d;--hero:#1b1226}
.commerce-ui.noctiva-ui .commerce-masthead .client-shop-name{font-family:Georgia,"Times New Roman",serif;font-weight:700}
.commerce-ui.noctiva-ui:not(.light) .commerce-masthead .client-eyebrow{color:var(--noctiva-honey)}
.commerce-ui.noctiva-ui.light .commerce-masthead .client-eyebrow{color:#865218}
.commerce-ui.noctiva-ui:not(.light) .commerce-masthead .client-hero-art::after{background:linear-gradient(90deg,#1b1226 0%,#1b1226e8 27%,#1b122681 68%,#1b122642 100%)}
@media(min-width:992px){
  .commerce-ui.noctiva-ui .commerce-masthead .client-hero-art{inset-inline:auto 0;width:min(68%,810px)}
  .commerce-ui.noctiva-ui.merchant-ui .commerce-masthead .client-hero-art{width:min(48%,475px)}
  .commerce-ui.customer-noctiva .commerce-masthead .compact-hero .client-hero-art{width:min(68%,690px)}
  .commerce-ui.noctiva-ui .commerce-masthead .client-hero-art .night{object-position:72% 52%}
  .commerce-ui.noctiva-ui.merchant-ui .commerce-masthead .client-hero-art .night{object-position:72% 52.5%}
  .commerce-ui.noctiva-ui .commerce-masthead .client-hero-art .day{object-position:72% 38.4%}
  .commerce-ui.noctiva-ui.merchant-ui .commerce-masthead .client-hero{min-height:66px;padding-block:7px}
  .commerce-ui.noctiva-ui.merchant-ui .commerce-masthead .client-shop-name{font-size:clamp(1.7rem,2.7vw,2.55rem)}
  .commerce-ui.customer-noctiva .commerce-masthead .client-hero{min-height:106px}
  .commerce-ui.customer-noctiva .commerce-masthead .client-hero.compact-hero{min-height:90px}
}
.customer-noctiva .client-section-head h2,.customer-noctiva .client-detail h1{font-weight:700}
.customer-noctiva .catalog-grid{--card-bg:#ece8e2;--card-ink:#2b2530;--card-description:#514759;--card-price:#805018;--card-weight:#625172;--card-unavailable:#e1dbd6;padding-block-start:.7rem;row-gap:clamp(1.3rem,3vw,1.8rem)}
.customer-noctiva:not(.light) .catalog-grid{--card-bg:#29251f;--card-ink:#fff5ee;--card-description:#d4c7d8;--card-price:#f0ad5d;--card-weight:#d5c6e0;--card-unavailable:#312d28}
.customer-noctiva .catalog-grid>li{position:relative;background:var(--card-bg);color:var(--card-ink);border:0;overflow:visible;box-shadow:0 6px 16px #0f091a40}
.customer-noctiva .catalog-caption>.noctiva-culture{position:absolute;inset-block-start:0;inset-inline:0;margin-inline:auto;width:max-content;max-width:calc(100% - .8rem);transform:translateY(-50%);z-index:1;padding:.28rem .65rem;font-weight:700;letter-spacing:.025em;text-transform:uppercase;box-shadow:0 2px 6px #17101b3d}
@media(hover:hover) and (prefers-reduced-motion:no-preference){
  .customer-noctiva .catalog-grid>li{transition:transform .16s ease,box-shadow .16s ease}
  .customer-noctiva .catalog-grid>li:hover{transform:translateY(-2px);box-shadow:0 8px 18px #0f091a65}
}
.customer-noctiva .catalog-grid a{color:var(--card-ink);text-decoration:none}
.customer-noctiva .catalog-grid a:hover{text-decoration:none;box-shadow:none}
.customer-noctiva .catalog-caption{display:flex;flex-direction:column;align-items:flex-start;gap:.32rem}
.customer-noctiva .catalog-caption>strong{font-weight:650;line-height:1.21;overflow-wrap:anywhere}
.customer-noctiva .catalog-price{color:var(--card-price);font-weight:700}
.customer-noctiva .noctiva-pack-size{color:var(--card-weight);font-weight:600;white-space:nowrap}
.customer-noctiva .catalog-grid .client-description{display:block;-webkit-line-clamp:unset;overflow:visible;color:var(--card-description);line-height:1.34;font-weight:450;overflow-wrap:anywhere}
.customer-noctiva .catalog-grid :is(img,.catalog-no-photo){background:#f6ead8;border-radius:18px 18px 0 0}
.noctiva-culture{display:inline-flex;align-self:start;border-radius:20px;padding:.18rem .48rem;font-size:.8125rem;font-weight:600;line-height:1.16;background:var(--culture-badge,#7654ad);color:#fff}
/* La carta, la ficha y la lista de tienda comparten la paleta. */
.noctiva-culture[data-culture=premium]{--culture-badge:#a46a17}
.noctiva-culture[data-culture=helveticus]{--culture-badge:#7654ad}
.noctiva-culture[data-culture=shirota]{--culture-badge:#48749f}
.noctiva-culture[data-culture=gasseri]{--culture-badge:#4d7848}
.noctiva-culture[data-culture=reuteri]{--culture-badge:#a25c29}
.customer-noctiva .noctiva-low-stock{color:#754414;background:#f6e1bf;font-size:.8125rem;font-weight:600;border-radius:8px;padding:.16rem .35rem}
.customer-noctiva .catalog-grid .noctiva-unavailable{background:var(--card-unavailable)}
.customer-noctiva .catalog-grid .noctiva-unavailable img{opacity:.64;filter:saturate(.55)}
.customer-noctiva .catalog-grid .client-sold-out{color:#5d5064;background:#e8dfd9}
.customer-noctiva .noctiva-trust{list-style:none;padding:.75rem .85rem;margin:.9rem 0 0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.45rem;background:var(--surface);color:var(--ink);border:1px solid var(--line);border-radius:14px;font-size:.8125rem;font-weight:600}
.customer-noctiva .noctiva-trust li{display:flex;align-items:center;gap:.45rem}
.customer-noctiva .noctiva-trust li::before{content:"";width:.38rem;height:.38rem;background:#5f8f5a;border-radius:50%;flex:none}
@media(min-width:650px){.customer-noctiva .noctiva-trust{grid-template-columns:repeat(4,minmax(0,1fr))}}
.customer-noctiva .catalog-grid .client-quick button:not(.client-sold-out),.customer-noctiva .client-detail .client-add-item{background:var(--noctiva-sage);color:#0d1a0b;font-weight:700;border:0}
.customer-noctiva .client-quick button{position:relative}
.customer-noctiva .noctiva-quick-feedback{position:absolute;inset:0;display:grid;place-items:center;background:#dcebd7;color:#213b23;border-radius:inherit}
.customer-noctiva .client-extra-tile-content{position:relative}
.customer-noctiva .noctiva-extra-check{display:none;position:absolute;inset:.2rem .15rem auto auto;min-width:1.05rem;min-height:1.05rem;border-radius:50%;background:#325235;color:#fff;font-size:.65rem;line-height:1.05rem}
.customer-noctiva .client-extra-tile input:checked + span{background:#e5efdc;color:#253f28;border-color:#5f8f5a;box-shadow:inset 0 0 0 1px #5f8f5a}
.customer-noctiva .client-extra-tile input:checked + span small{color:#36593b}
.customer-noctiva .client-extra-tile input:checked + span .noctiva-extra-check{display:block}
.customer-noctiva .client-detail.noctiva-product{--detail-cream:#fff6e9;--detail-ink:#2b1d3a;--detail-muted:#584861;--detail-line:#ddccbf;--detail-price:#815018;padding:0;background:transparent;color:var(--detail-ink);border:0;box-shadow:none}
.noctiva-product-main{display:grid;background:var(--detail-cream);border-radius:1.15rem;overflow:hidden;box-shadow:0 10px 24px #100a1a54;color-scheme:only light}
.noctiva-product-overview,.noctiva-product-purchase{min-width:0}
.noctiva-product-media{position:relative;display:flex;align-items:flex-start;justify-content:space-between;gap:.45rem;background:#eadbc9}
.noctiva-product-media .product-photo{display:block;width:100%;height:auto;max-height:300px;aspect-ratio:16/10;object-fit:cover;object-position:left center;margin:0;padding:0;border:0;border-radius:0}
.noctiva-product-media .noctiva-culture,.noctiva-product-stock{border-radius:2rem;padding:.38rem .64rem;font-size:.81rem;font-weight:700;line-height:1.2}
.noctiva-product-media .noctiva-culture{text-transform:uppercase;letter-spacing:.045em}
.noctiva-product-stock{color:#ffe8b7;background:#372540}
.noctiva-product-media:not(.no-photo) .noctiva-culture{position:absolute;inset:.7rem auto auto .7rem}
.noctiva-product-media:not(.no-photo) .noctiva-product-stock{position:absolute;inset:auto auto .7rem .7rem}
.noctiva-product-media.no-photo{padding:.75rem;justify-content:flex-end}
.noctiva-product-media.no-photo .noctiva-culture{margin-inline-end:auto}
.noctiva-product-intro,.noctiva-product-purchase{padding:clamp(.85rem,3vw,1.35rem)}
.noctiva-product-intro .client-eyebrow{color:#6b4987;margin:0}
.commerce-ui .noctiva-product h1{margin:.25rem 0 .45rem;font-size:clamp(1.55rem,4.5vw,2.4rem);line-height:1.1}
.noctiva-product-description{margin:0;color:var(--detail-muted);line-height:1.5}
.noctiva-product-pills{display:flex;flex-wrap:wrap;gap:.35rem;padding:0;margin:.8rem 0 0;list-style:none}
.noctiva-product-pills li{background:#efe2d1;color:#573e31;border-radius:2rem;padding:.3rem .6rem;font-weight:650;font-size:.81rem}
.noctiva-product-pills .noctiva-product-price{background:#f4dfb9;color:var(--detail-price)}
.commerce-ui .noctiva-product .noctiva-product-purchase form{margin:0;padding:0;background:none;border:0;box-shadow:none}
.customer-noctiva .noctiva-product .client-order-config{display:grid;grid-template:none;gap:.8rem;margin:0;align-items:stretch}
.noctiva-product-quantity{display:flex;align-items:center;justify-content:space-between;gap:.5rem}
.commerce-ui .noctiva-product-quantity label,.noctiva-product-extras h2,.noctiva-product-fact h2{margin:0;font:700 1rem/1.3 "Noctiva Inter",system-ui,sans-serif}
.noctiva-product-quantity p,.noctiva-product-extras p{margin:.18rem 0 0;color:var(--detail-muted);font-size:.84rem;line-height:1.35}
.customer-noctiva .noctiva-product .client-order-config .client-qty{grid-area:auto;gap:.2rem;border-radius:2rem;padding:.2rem;background:#efe2d1}
.customer-noctiva .noctiva-product .client-order-config .client-qty button{border:0;border-radius:100%;background:#3c294d;color:#fff6e9}
.customer-noctiva .noctiva-product .client-order-config .client-qty button:disabled{opacity:.42}
.customer-noctiva .noctiva-product .client-order-config .client-qty input{width:2.4rem;border:0;background:transparent;color:var(--detail-ink);margin:0;pointer-events:none;user-select:none}
.noctiva-product .client-extra-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.5rem;overflow:visible;margin-top:.35rem}
.noctiva-product .client-extra-tile-content{height:100%;gap:.28rem;min-height:84px;padding:.52rem .25rem;background:#f8eddf;border:1px solid var(--detail-line);border-radius:.8rem;color:var(--detail-ink);font-weight:650}
.noctiva-product .client-extra-tile-content small{color:var(--detail-price);font-weight:700}
.noctiva-product .client-extra-tile .extra-photo{width:clamp(42px,12vw,55px);height:clamp(42px,12vw,55px)}
.noctiva-product .noctiva-extra-check{inset:.3rem .3rem auto auto}
.noctiva-product-summary{display:grid;gap:.3rem;margin:0;padding-top:.7rem;border-top:1px solid var(--detail-line);font-size:.88rem;color:var(--detail-muted)}
.noctiva-product-summary>div{display:flex;justify-content:space-between;gap:.7rem}
.noctiva-product-summary dd{margin:0;white-space:nowrap;font-variant-numeric:tabular-nums;font-weight:650}
.noctiva-product-total{font-weight:700;color:var(--detail-ink);font-size:1rem}
.customer-noctiva .noctiva-product .client-order-config .client-add-item{grid-area:auto;justify-self:end;inline-size:fit-content;min-inline-size:0;max-inline-size:94%;min-height:48px;padding-inline:clamp(.85rem,3vw,1.65rem);white-space:normal;text-align:center}
.noctiva-product .client-add-item [hidden]{display:none}
.noctiva-product-facts{display:grid;gap:.65rem;margin-top:.75rem}
.noctiva-product-fact{background:var(--surface);color:var(--ink);border:1px solid var(--line);border-radius:1rem;padding:.85rem 1rem}
.noctiva-product-fact p{margin:.3rem 0;color:var(--muted);line-height:1.42}
.noctiva-product-fact strong{display:inline-block;margin-top:.22rem}
.customer-noctiva .client-shell:has(>.noctiva-product){padding-bottom:5.7rem}
@media(min-width:810px){
  .noctiva-product-main{grid-template-columns:minmax(0,40%) minmax(0,1fr)}
  .noctiva-product-overview{border-inline-end:1px solid var(--detail-line)}
  .noctiva-product-media .product-photo{max-height:240px}
  .noctiva-product .client-extra-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,5.5rem),1fr))}
  .noctiva-product .client-extra-tile .extra-photo{width:45px;height:45px}
  .noctiva-product-facts{grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr))}
}
@media(max-width:767px){
  .customer-noctiva .commerce-masthead .client-hero{min-height:152px}
  .customer-noctiva .commerce-masthead .client-hero.compact-hero{min-height:134px}
  .customer-noctiva .catalog-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
  .customer-noctiva .catalog-caption{padding:.52rem .55rem}
  .customer-noctiva .catalog-grid .client-description{font-size:.78rem}
}
`.trim();

/** One dominant action, with the navigation and sign-out still reachable. */
export const customerCartCss = `
.commerce-ui .client-dock{width:min(calc(100% - 1rem),73rem);inset:auto 0 max(.45rem,env(safe-area-inset-bottom)) 0;margin-inline:auto;border:1px solid var(--line);border-radius:1rem;box-shadow:0 12px 35px #0e071db0}
.commerce-ui .client-dock-inner{grid-template-columns:minmax(0,1fr) max-content minmax(0,1fr);padding:.35rem clamp(.35rem,1vw,.8rem);gap:clamp(.15rem,1vw,.6rem)}
.commerce-ui .client-dock-inner>.client-order-link{grid-area:1/2}
.commerce-ui .client-dock-inner>.compact-form{grid-area:1/3}
.commerce-ui .client-dock .back-link,.commerce-ui .client-dock button{background:transparent;border-color:transparent;box-shadow:none;color:var(--ink);font-weight:550}
.commerce-ui .client-dock .client-order-link{display:flex;justify-content:center;flex-wrap:wrap;column-gap:.38rem;row-gap:0;font-weight:700}
.noctiva-ui .client-dock .client-order-link{background:#d9903f;color:#291a15}
.commerce-ui .client-dock .client-order-link>[data-cart-total]{font-size:inherit;white-space:nowrap}
 .commerce-ui .client-order-link [data-cart-total]::before{content:'·';display:inline-block;margin-inline-end:.36rem;font-weight:650}
@media(max-width:620px){
  .commerce-ui .client-dock-inner{grid-template-columns:44px minmax(0,1fr) minmax(48px,72px);gap:.18rem}
  .commerce-ui .client-dock .back-link{width:44px}
  .commerce-ui .client-dock .client-order-link{padding:.35rem .2rem;font-size:clamp(.72rem,3.2vw,.86rem);line-height:1.15;white-space:normal}
  .commerce-ui .client-dock .client-order-link .client-cart-icon{width:18px;height:18px}
  .commerce-ui .client-dock button{font-size:.72rem;padding:.25rem .22rem}
}
@media(max-width:375px){
  .commerce-ui .client-order-link>[data-cart-total]::before{display:none}
}
.commerce-ui .client-order-link .client-cart-mark{display:inline-flex;position:relative;flex:none;align-items:center;margin-inline:.25rem;padding-block-start:.25rem}
.commerce-ui .client-dock .client-order-link .client-cart-icon{width:30px;height:30px}
.commerce-ui .client-dock .client-cart-count-sr{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip-path:inset(50%);white-space:nowrap;border:0}
@media(max-width:620px){.commerce-ui .client-dock .client-order-link .client-cart-icon{width:25px;height:25px}}
.commerce-ui .client-cart .cart-line-info>small{margin:.16rem 0;color:var(--muted)}
.commerce-ui .client-cart .cart-line-quantity{display:inline-grid;grid-template-columns:44px minmax(1.7rem,max-content) 44px;align-items:center;text-align:center;gap:.12rem;margin:.25rem 0 0;padding:0;border:0;background:transparent;font-variant-numeric:tabular-nums}
.commerce-ui .client-cart .cart-line-quantity button{min-width:44px;min-height:44px;margin:0;padding:0;border:1px solid var(--line);border-radius:.55rem;background:var(--soft);color:var(--ink)}
.commerce-ui .client-cart .cart-line-quantity button:disabled{opacity:.5;cursor:default}
.commerce-ui .client-cart .cart-breakdown{margin:.75rem 0 .35rem;font-size:.88rem;color:var(--muted)}
.commerce-ui .client-cart .cart-breakdown>div{display:flex;justify-content:space-between;gap:.5rem}
.commerce-ui .client-cart .cart-breakdown dt,.commerce-ui .client-cart .cart-breakdown dd{font-weight:500;margin:0}
.commerce-ui .client-cart .cart-undo{display:flex;gap:.45rem;justify-content:flex-end;align-items:center;border-bottom:1px solid var(--line);padding:.25rem}
.commerce-ui .client-cart .cart-undo form{margin:0;padding:0;border:0;background:transparent}
.commerce-ui .client-cart .cart-undo button{min-height:44px;margin:0;padding:.3rem .6rem;color:var(--accent);background:var(--soft);border:1px solid var(--line)}
.commerce-ui .client-cart .cart-point-error{color:#ffd2ca;background:#762f39;border-radius:.5rem;padding:.42rem .6rem;margin:.15rem 0 .4rem}
.commerce-ui.light .client-cart .cart-point-error{background:#fff0eb;color:#80291e}
.noctiva-ui .client-order-actions button[type=submit]{background:#5f8f5a;color:#0d1a0b;font-weight:700}
.customer-noctiva .client-cart.noctiva-cart{--cart-panel:#29251f;--cart-line:#544937;--cart-surface:#211f1b;--cart-ink:#fff5ee;--cart-muted:#d8c9dd;--cart-honey:#f0ad5d;--cart-extra:#263b29;--cart-extra-ink:#cbecc5;--cart-delete:#f4a8a4;width:min(100% - 1rem,56rem);max-height:calc(100dvh - 1rem);padding:clamp(.65rem,3vw,1.35rem);background:var(--bg);color:var(--cart-ink)}
.customer-noctiva.light .client-cart.noctiva-cart{--cart-panel:#f4ede2;--cart-line:#d8cbbb;--cart-surface:#fdf7ed;--cart-ink:#2b1d3a;--cart-muted:#594966;--cart-honey:#805018;--cart-extra:#e0edd7;--cart-extra-ink:#29492a;--cart-delete:#9f2825}
.client-cart.noctiva-cart .client-cart-head{align-items:flex-start;margin:0 0 .7rem}
.client-cart.noctiva-cart .client-cart-head h2{font:700 clamp(1.7rem,5vw,2.4rem)/1.1 Georgia,serif;margin:0}
.client-cart.noctiva-cart .client-cart-head p{margin:.28rem 0 0;color:var(--cart-muted);font-size:.86rem}
.noctiva-cart-grid{background:var(--cart-panel);border-radius:1rem;padding:clamp(.6rem,3vw,1rem);display:grid;gap:.85rem}
.noctiva-cart-items,.client-cart.noctiva-cart .client-order-actions{min-width:0}
.client-cart.noctiva-cart .inventory-list{margin:0;padding:0;gap:0}
.client-cart.noctiva-cart .inventory-list .noctiva-cart-line{display:grid;grid-template-columns:clamp(42px,12vw,64px) minmax(0,1fr) max-content;gap:.55rem;padding:.7rem 0;background:none;border:0;border-bottom:1px solid var(--cart-line);border-radius:0;color:var(--cart-ink);align-items:start}
.client-cart.noctiva-cart .inventory-list .noctiva-cart-line:last-child{border-bottom:0}
.noctiva-cart-photo{display:block;width:100%;height:auto;aspect-ratio:1;border-radius:.7rem;object-fit:cover;object-position:center;background:#eaddca}
.noctiva-cart-photo.no-photo{color:#584861;text-align:center;line-height:2.4}
.client-cart.noctiva-cart .cart-line-info strong{display:block;font-size:.95rem;line-height:1.28;overflow-wrap:anywhere}
.client-cart.noctiva-cart .cart-line-info small{color:var(--cart-muted);line-height:1.3}
.client-cart.noctiva-cart .noctiva-cart-line-meta{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.client-cart.noctiva-cart .cart-line-actions{display:grid;justify-items:end;gap:.15rem;min-width:0}
.client-cart.noctiva-cart .cart-line-price{order:-2;color:var(--cart-honey);font-size:1.05rem}
.client-cart.noctiva-cart .cart-line-actions .cart-line-quantity{order:-1;background:var(--cart-surface);border:1px solid var(--cart-line);border-radius:2rem;margin:0;gap:0;grid-template-columns:44px minmax(1.2rem,max-content) 44px}
.client-cart.noctiva-cart .cart-line-quantity button{border:0;border-radius:100%;background:transparent;color:var(--cart-ink);box-shadow:none}
.client-cart.noctiva-cart .noctiva-cart-extra{display:inline-block;margin:.17rem .15rem 0 0;padding:.24rem .42rem;background:var(--cart-extra);color:var(--cart-extra-ink);border-radius:.7rem;font-size:.73rem;line-height:1.3}
.client-cart.noctiva-cart .noctiva-cart-extra small{display:inline;color:inherit}
.client-cart.noctiva-cart .cart-line-actions .remove-line{display:flex;align-items:center;justify-content:center;gap:.3rem;width:auto;min-width:44px;min-height:44px;color:var(--cart-delete);background:none;border-color:transparent;box-shadow:none;padding:.2rem .35rem;font-size:.78rem}
.client-cart.noctiva-cart .client-order-actions,.client-cart.noctiva-cart .client-order-actions>form{display:block;margin:0}
.client-cart.noctiva-cart .client-order-actions>form{background:transparent;border:0;padding:0;box-shadow:none}
.client-cart.noctiva-cart .noctiva-delivery{display:grid;min-width:0;gap:.42rem;padding:0;margin:0;border:0}
.client-cart.noctiva-cart .noctiva-delivery legend{font-weight:750;margin:0 0 .42rem;padding:0}
.client-cart.noctiva-cart .noctiva-delivery-card{display:flex;align-items:center;gap:.6rem;box-sizing:border-box;min-height:54px;margin:0;padding:.55rem .65rem;background:var(--cart-surface);border:1px solid var(--cart-line);border-radius:.8rem;cursor:pointer}
.client-cart.noctiva-cart .noctiva-delivery-card:has(input:checked){background:var(--cart-extra);border-color:#6e9a69;color:var(--cart-extra-ink)}
.client-cart.noctiva-cart .noctiva-delivery-card input{width:1rem;height:1rem;min-height:1rem;flex:none;margin:0;accent-color:#5f8f5a}
.client-cart.noctiva-cart .noctiva-delivery-card span{min-width:0;overflow-wrap:anywhere}
.client-cart.noctiva-cart .noctiva-delivery-card small,.client-cart.noctiva-cart .client-order-actions small{display:block;font-size:.78rem;color:var(--cart-muted);margin:.16rem 0 0}
.client-cart.noctiva-cart .cart-breakdown{padding-top:.6rem;border-top:1px dashed var(--cart-line);color:var(--cart-muted);margin:.7rem 0 .2rem}
.client-cart.noctiva-cart .cart-total{margin:.25rem 0 0;color:var(--cart-ink);font-weight:700}
.client-cart.noctiva-cart .noctiva-cart-test{margin:.6rem 0;padding:.5rem .65rem;border:1px solid var(--cart-line);border-radius:.6rem;color:var(--cart-honey);font-size:.82rem}
.customer-noctiva .client-cart.noctiva-cart .client-order-actions button[type=submit]{width:100%;min-height:46px;margin:0;padding:.5rem .65rem;white-space:normal;background:#5f8f5a;color:#0d1a0b;border:0;border-radius:2rem;font-weight:750}
.client-cart.noctiva-cart .noctiva-cart-trust{display:flex;flex-wrap:wrap;gap:.32rem;list-style:none;padding:0;margin:.7rem 0;color:var(--cart-muted);font-size:.75rem}
.client-cart.noctiva-cart .noctiva-cart-trust li{border:1px solid var(--line);border-radius:2rem;padding:.22rem .5rem}
@media(min-width:740px){
  .noctiva-cart-grid{grid-template-columns:minmax(0,1.22fr) minmax(0,1fr);align-items:start;gap:1.1rem}
  .client-cart.noctiva-cart .client-order-actions{border-inline-start:1px solid var(--cart-line);padding-inline-start:1rem}
}
@media(max-width:415px){
  .client-cart.noctiva-cart .inventory-list .noctiva-cart-line{grid-template-columns:clamp(42px,13vw,56px) minmax(0,1fr) max-content;gap:.4rem}
  .client-cart.noctiva-cart .cart-line-actions .remove-line{font-size:.72rem}
}
`.trim();

/* Availability changes do not replace the card or the purchase form. */
export const customerAvailabilityCss = `
.commerce-ui .catalog-grid .noctiva-unavailable .client-description{opacity:.72}
.commerce-ui :is(.client-extra-tile,.client-extra):has(input:disabled){opacity:.63;cursor:not-allowed}
.commerce-ui :is(.client-extra-tile,.client-extra):has(input:disabled) [data-extra-sold-out]{font-weight:700}
`;
