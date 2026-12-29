export const customerListingCss = `
html.platform-skin body.customer-directory{--cd-bg:var(--platform-background);--cd-card:color-mix(in srgb,var(--platform-surface) 45%,#fff8e6);--cd-text:var(--platform-text);--cd-gold:#f6bf55;--cd-line:color-mix(in srgb,var(--platform-page-ink) 26%,transparent);--cd-muted:color-mix(in srgb,var(--platform-page-ink) 75%,var(--platform-background));--cd-green:var(--platform-primary-white-ink);--cd-panel:color-mix(in srgb,var(--platform-background) 85%,var(--platform-page-ink));--cd-fade:color-mix(in srgb,var(--platform-text) 73%,var(--cd-card));--cd-edge:color-mix(in srgb,var(--cd-text) 17%,transparent);--cd-space:clamp(9px,2.4vw,16px);min-height:100vh}
.customer-directory svg{width:24px;height:24px;flex:none;vertical-align:middle}
html.platform-skin body.customer-directory .client-shell{width:min(100%,1080px);padding:0 var(--cd-space) calc(76px + env(safe-area-inset-bottom))!important}
.cd-header-actions{display:flex;align-items:center;gap:7px}
.customer-directory .cd-desktop-account{display:none}
.customer-directory .cd-header{width:min(100%,1080px);padding:clamp(12px,3vw,23px) var(--cd-space) 8px;margin:auto;display:flex;align-items:center;justify-content:space-between;gap:12px}
.customer-directory .cd-brand{display:inline-flex;align-items:center;gap:11px;white-space:nowrap;color:var(--platform-page-ink);font:800 clamp(1.7rem,6.9vw,2.55rem)/1.07 system-ui,sans-serif;letter-spacing:-.04em;text-decoration:none}
.cd-brand svg{width:clamp(31px,9vw,46px);height:clamp(31px,9vw,46px)}
.cd-brand svg,.cd-brand b{color:#7b4511}
.customer-directory .cd-head{margin:8px 0 14px}
.customer-directory .cd-head h1{margin:0;color:var(--platform-page-ink);font:780 clamp(1.68rem,7.3vw,2.8rem)/1.08 system-ui,sans-serif;letter-spacing:-.038em}
.cd-head h1::after{content:"";display:block;width:46px;height:3px;margin-top:6px;border-radius:4px;background:var(--cd-gold)}
.cd-head p{margin:7px 0 0;font-size:clamp(.81rem,3.2vw,1.08rem);color:var(--cd-muted)}
.customer-directory details{position:relative}
.customer-directory summary{list-style:none;cursor:pointer}
.customer-directory summary::-webkit-details-marker{display:none}
.cd-bell summary{display:grid;place-items:center;min-width:44px;min-height:44px;border:1px solid var(--cd-line);border-radius:50%;color:var(--platform-page-ink);position:relative}
.cd-bell[data-has-notice] summary::after{position:absolute;content:"";width:8px;height:8px;background:var(--cd-gold);border-radius:50%;top:10px;right:9px}
.cd-popover{z-index:8;position:absolute;right:0;top:calc(100% + 5px);width:min(16rem,76vw);padding:12px;border:1px solid var(--cd-edge);border-radius:13px;box-shadow:0 6px 25px #0003;background:var(--cd-card);color:var(--cd-text);font-size:.875rem}
.cd-popover p{margin:5px 0 0}.cd-popover label{display:block;font-weight:650}
.customer-directory .cd-popover input{width:100%;max-width:none;margin-top:5px;min-height:44px;border-radius:8px}
.cd-directory,.cd-intro,.cd-controls,.cd-range{min-width:0}
.cd-pagination{display:none}
.cd-controls{display:grid;gap:9px;margin-bottom:9px}
.cd-search{display:grid;grid-template-columns:24px minmax(0,1fr) 44px;align-items:center;gap:7px;padding-left:10px;min-width:0;border-radius:12px;background:var(--cd-card);color:var(--cd-text);border:1px solid var(--cd-edge)}
.cd-hidden-label{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.customer-directory .cd-search input{appearance:none;min-width:0;width:100%;max-width:none;padding:0;min-height:44px;margin:0;border:0;background:transparent;color:inherit;font:inherit;border-radius:0}
.cd-search input::-webkit-search-cancel-button{appearance:none}
.cd-search input::placeholder{color:var(--cd-fade)}
.customer-directory .cd-search button{display:grid;place-items:center;width:44px;height:44px;padding:0;margin:0;border:0;background:transparent;color:inherit}
.cd-search button svg{width:19px;height:19px;border-radius:50%;padding:3px;background:var(--cd-text);color:var(--cd-card)}
.cd-search button:disabled{opacity:.55}
.customer-directory .cd-geo,.customer-directory .cd-enter{border:0;border-radius:12px;background:var(--cd-green);color:#fff;font-weight:680;min-height:44px;display:inline-flex;align-items:center;justify-content:center;gap:7px;text-decoration:none;margin:0}
.customer-directory .cd-geo{position:relative;width:100%;padding:5px 38px}
.cd-geo svg{position:absolute;left:12px}
.customer-directory :is(.cd-geo,.cd-enter):hover{filter:brightness(.93)}
.cd-radius{border-radius:13px;padding:9px 10px 6px;background:var(--cd-panel);color:var(--platform-page-ink)}
.cd-radius-head{display:flex;align-items:center;gap:7px;min-width:0}
.cd-radius-pin{display:grid;place-items:center;width:25px;height:25px;border-radius:50%;background:var(--cd-gold);color:#442415;--cd-pin-hole:#ffd881}
.cd-radius-pin svg{width:16px;height:16px}
.cd-radius-head label{font-size:.97rem;font-weight:730;margin:0}
.cd-radius-head output{color:#7b4511;margin-left:4px}
.cd-locality{margin-inline-start:auto;min-width:0}
.cd-locality summary>span{display:block;max-width:14ch;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.customer-directory .cd-locality .cd-popover input{background:#fffbf3;color:#251a35;border:1px solid #897a92;color-scheme:light;min-width:0}
.customer-directory .cd-locality .cd-popover input::placeholder{color:#655c6e}
.customer-directory .cd-locality .cd-popover{width:min(21rem,82vw);text-align:left}
.customer-directory .cd-place-form{margin:0;padding:0;border:0;background:transparent;box-shadow:none}
.cd-place-search{display:grid;grid-template-columns:minmax(0,1fr) max-content;gap:6px;align-items:end}
.customer-directory .cd-place-form button{min-height:44px;background:var(--cd-green);color:#fff;border:0;border-radius:8px;font:inherit;font-weight:650;padding:6px 9px;margin:0}
.cd-place-form [data-directory-place-status]:empty,.cd-place-form [data-directory-place-options]:empty{display:none}
.cd-place-form [data-directory-place-options]{display:grid;gap:4px;margin-top:8px;max-height:12rem;overflow:auto}
.customer-directory .cd-place-form [data-directory-place-options] button{background:#f7ecd9;color:#251a35;text-align:start;overflow-wrap:anywhere}
.cd-place-form small{display:block;margin-top:7px;color:var(--cd-text);font-size:.72rem}
.cd-locality summary{color:var(--cd-muted);font-size:.78rem;min-height:44px;display:grid;align-items:center;text-align:right}
.customer-directory .cd-radius input[type="range"]{display:block;appearance:none;width:100%;max-width:none;height:28px;min-height:0;margin:1px 0 0;padding:0;border:0;background:transparent;accent-color:var(--cd-gold)}
.cd-radius input[type="range"]::-webkit-slider-runnable-track{height:6px;border-radius:8px;background:var(--cd-line)}
.cd-radius input[type="range"]::-webkit-slider-thumb{appearance:none;width:24px;height:24px;margin-top:-9px;border:5px solid #fff3da;border-radius:50%;background:#492039;box-shadow:0 0 0 2px var(--cd-gold)}
.cd-radius input[type="range"]::-moz-range-track{height:6px;border-radius:8px;background:var(--cd-line)}
.cd-radius input[type="range"]::-moz-range-thumb{width:15px;height:15px;border:5px solid #fff3da;border-radius:50%;background:#492039;box-shadow:0 0 0 2px var(--cd-gold)}
.cd-range{min-width:0;container-type:inline-size}
.cd-ticks{display:grid;grid-template-columns:repeat(14,minmax(0,1fr));text-align:center;margin:0;padding:0 5px;font-size:.68rem;color:var(--cd-muted)}
.cd-ticks span:not([data-major]){visibility:hidden}
@container(max-width:225px){.cd-ticks span:not([data-endpoint]){visibility:hidden}}
.cd-ticks span[data-current]{font-weight:750;color:#7b4511}
.cd-radius [data-directory-geo-status]{font-size:.76rem;color:var(--cd-muted);margin:5px 0 0}
.cd-radius [data-directory-geo-status]:empty{display:none}
.cd-select{display:block;margin:8px 0;color:var(--platform-page-ink)}
.cd-select>svg{display:none}
.cd-directory[data-directory-ready] .cd-select{display:none}
.cd-chips{display:flex;gap:5px;overflow-x:auto;max-width:100%;margin:0 0 8px;padding:2px 2px 4px;scrollbar-width:thin}
.customer-directory .cd-chips button{display:inline-flex;align-items:center;gap:4px;flex:none;white-space:nowrap;margin:0;min-height:40px;padding:4px 8px;border:1px solid var(--cd-line);background:transparent;color:var(--platform-page-ink);border-radius:10px;font-size:.77rem}
.cd-chips svg{width:15px;height:15px}
.customer-directory .cd-chips button[aria-pressed=true]{background:var(--cd-green);color:#fff;border-color:transparent}
.cd-notice{display:flex;align-items:center;gap:9px;background:var(--cd-gold);color:#3e2032;border-radius:11px;padding:8px 10px;margin-bottom:9px;min-height:42px}
.customer-directory .cd-notice:not(:has(p:not(:empty))){display:none}
.customer-directory .cd-notice [data-directory-notice]{border:0;margin:0;padding:0;font-size:.87rem;line-height:1.2;color:inherit}
.cd-notice strong{display:block;font-weight:760}
.cd-notice span{display:block}
html.platform-skin body.customer-directory :is(.customer-stores,.directory-list.customer-stores){background:transparent;padding:0;border:0;gap:8px;margin:0!important;grid-template-columns:minmax(0,1fr)}
html.platform-skin body.customer-directory .directory-list .cd-card{display:grid;grid-template-columns:clamp(64px,21.8vw,95px) minmax(0,1fr) auto;grid-template-areas:"photo copy heart" "photo status distance" "photo delivery delivery" "photo enter enter";gap:2px 8px;align-items:center;padding:7px;border:0;border-radius:13px;background:var(--cd-card);color:var(--cd-text);min-width:0}
.cd-photo{position:relative;grid-area:photo;align-self:start;aspect-ratio:1;overflow:hidden;border-radius:10px;background:#57283e;color:#ffe4a8}
.cd-photo span{position:absolute;inset:0;display:grid;place-items:center}
.cd-photo span[data-motif="burger"]{background:#713517}
.cd-photo span[data-motif="cocktail"]{background:#124E51}
.cd-photo span[data-motif="cake"]{background:#a05270}
.cd-photo span[data-motif="cup"]{background:#84551a}
.cd-photo span[data-motif="ice"]{background:#416785}
.cd-photo span svg{width:45%;height:45%}
.customer-directory .cd-photo .directory-cover{position:absolute;inset:0;width:100%;height:100%;border-radius:0;object-fit:cover}
.cd-copy{grid-area:copy;min-width:0;align-self:center}
.customer-directory .cd-copy h2{color:var(--cd-text);font-size:clamp(.96rem,4vw,1.25rem);line-height:1.08;overflow-wrap:anywhere;margin:0;font-weight:780}
.cd-copy p{color:var(--cd-fade);font-size:.78rem;line-height:1.2;overflow-wrap:anywhere;margin:3px 0 0}
.customer-directory .cd-heart{grid-area:heart;justify-self:end;width:44px;height:44px;display:grid;place-items:center;border:0;background:transparent;color:var(--cd-text);padding:0;margin:0}
.cd-heart svg{width:19px;height:19px}
.cd-heart[aria-pressed=true] svg{fill:currentColor}
.cd-status{grid-area:status;display:flex;align-items:center;gap:6px;min-width:0;font-size:.78rem;font-weight:720;color:#6b545c}
.cd-status::before{content:"";width:8px;height:8px;flex:none;border-radius:50%;background:currentColor}
.cd-status[data-status="open"]{color:#376640}
.cd-status[data-status="closed"]{color:#854c10}
.cd-distance{grid-area:distance;justify-self:end;display:inline-flex;align-items:center;gap:4px;border-radius:99px;background:#f1e4c6;padding:3px 6px;white-space:nowrap;font-size:.76rem;font-weight:730}
.cd-distance svg{width:14px;height:14px}
.cd-delivery{grid-area:delivery;display:flex;flex-wrap:wrap;gap:2px 6px;font-size:.73rem;color:var(--cd-text)}
.cd-delivery span{display:inline-flex;align-items:center;gap:3px;white-space:nowrap}
.cd-delivery span+span{border-inline-start:1px solid var(--cd-edge);padding-inline-start:6px}
.cd-delivery svg{width:15px;height:15px}
.customer-directory .cd-enter{grid-area:enter;justify-self:end;min-height:40px;padding:3px 9px;font-size:.87rem;white-space:nowrap;margin-top:2px}
.cd-enter svg{width:16px;height:16px}
.cd-dock{position:fixed;z-index:10;bottom:0;inset-inline:0;margin:auto;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));min-height:56px;padding:4px 5px calc(5px + env(safe-area-inset-bottom));background:var(--cd-card);color:var(--cd-text);border:1px solid var(--cd-edge);border-radius:15px 15px 0 0;box-shadow:0 -4px 14px #0002}
.customer-directory .cd-dock :is(a,summary){position:relative;display:grid;justify-items:center;align-content:center;gap:1px;min-height:44px;color:var(--cd-fade);text-decoration:none;font-size:.75rem}
.cd-dock svg{width:21px;height:21px}
.customer-directory .cd-dock [aria-current=page]{color:var(--cd-text);font-weight:740}
.cd-dock [aria-current=page]::after{content:"";width:22px;height:2px;position:absolute;bottom:0;background:var(--cd-gold);border-radius:4px}
.cd-dock .cd-popover{top:auto;bottom:calc(100% + 5px)}
.customer-directory .cd-account button{width:100%;min-height:44px;margin:4px 0 0;color:var(--cd-text);background:transparent}
.cd-order-history{color:var(--platform-page-ink);min-width:0}
.cd-order-history ul{list-style:none;padding:0;display:grid;gap:6px;margin:10px 0}
.cd-order-history li{display:flex;justify-content:space-between;align-items:center;gap:10px;background:var(--cd-card);color:var(--cd-text);padding:10px;border-radius:10px}
.cd-order-history small{display:block}
@media(prefers-color-scheme:dark){
  html:not([data-platform-theme="day"]).platform-skin body.customer-directory{--cd-panel:color-mix(in srgb,var(--platform-background) 61%,#672048)}
  html:not([data-platform-theme="day"]) .cd-brand svg,html:not([data-platform-theme="day"]) .cd-brand b,html:not([data-platform-theme="day"]) .cd-radius-head output,html:not([data-platform-theme="day"]) .cd-ticks span[data-current]{color:var(--cd-gold)}
  html:not([data-platform-theme="day"]).platform-skin body.customer-directory .client-shell,html:not([data-platform-theme="day"]) .customer-directory .cd-header{background:radial-gradient(ellipse at 45% 20%,#79134452,transparent 95%)}
}

  html[data-platform-theme="night"].platform-skin body.customer-directory{--cd-panel:color-mix(in srgb,var(--platform-background) 61%,#672048)}
  html[data-platform-theme="night"] .cd-brand svg,html[data-platform-theme="night"] .cd-brand b,html[data-platform-theme="night"] .cd-radius-head output,html[data-platform-theme="night"] .cd-ticks span[data-current]{color:var(--cd-gold)}
  html[data-platform-theme="night"].platform-skin body.customer-directory .client-shell,html[data-platform-theme="night"] .customer-directory .cd-header{background:radial-gradient(ellipse at 45% 20%,#79134452,transparent 95%)}


@media(min-width:740px){
  .customer-directory .cd-header{padding-block:22px 9px}
  .cd-intro{display:grid;grid-template-columns:minmax(0, .9fr) minmax(0,1.4fr);gap:clamp(16px,2.2vw,28px);align-items:center;margin:10px 0 14px}
  .customer-directory .cd-head{margin:0}
  .customer-directory .cd-head h1{font-size:clamp(1.7rem,3.2vw,2.65rem)}
  .cd-head p{font-size:clamp(.88rem,1.3vw,1.04rem)}
  .cd-controls{grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);align-items:start;gap:8px;margin:0}
  .cd-search{grid-column:1;grid-row:1}
  .customer-directory .cd-geo{grid-column:2;grid-row:1;padding-inline:8px;min-height:46px;font-size:.88rem}
  .cd-geo svg{position:static;width:18px;height:18px}
  .cd-radius{grid-column:1;grid-row:2;padding:5px 10px 6px}
  .cd-radius-head label{font-size:.87rem}
  .cd-locality summary{min-height:28px}
  .customer-directory .cd-select,.customer-directory .cd-directory[data-directory-ready] .cd-select{grid-column:2;grid-row:2;display:flex;align-items:center;position:relative;margin:0;min-width:0;color:var(--cd-text)}
  .cd-select>svg{display:block;position:absolute;left:11px;width:18px;height:18px;pointer-events:none}
  .cd-select>label{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
  .customer-directory .cd-select select{min-width:0;width:100%;margin:0;min-height:44px;padding:0 8px 0 37px;border:1px solid var(--cd-edge);border-radius:12px;background:var(--cd-card);color:var(--cd-text);font:inherit;font-weight:680}
  .customer-directory .cd-chips{display:none}
  .cd-notice{background:transparent;color:var(--cd-muted);padding:0;min-height:0}
  .cd-notice svg{color:var(--cd-gold);width:18px;height:18px}
  .cd-notice svg path{stroke:var(--cd-bg)}
  .cd-notice :is(strong,span){display:inline}
  .cd-notice strong+span::before{content:" · ";}
  html.platform-skin body.customer-directory .directory-list.customer-stores{grid-template-columns:repeat(2,minmax(0,1fr));gap:11px}
  html.platform-skin body.customer-directory .directory-list .cd-card{grid-template-columns:clamp(86px,11vw,120px) minmax(0,1fr) auto;padding:10px;gap:3px 10px}
  .customer-directory .cd-copy h2{font-size:1.17rem}
  .customer-directory .cd-heart{height:44px}
  .customer-directory .cd-enter{min-height:44px;font-size:.92rem;padding-inline:12px}
  .cd-pagination{display:flex;align-items:center;justify-content:space-between;gap:12px;min-width:0;margin:12px 0;color:var(--platform-page-ink)}
  .cd-pagination p{margin:0;font-size:.88rem;font-weight:650}
  .cd-pagination p:empty,.cd-pagination nav:empty,.cd-pagination:not(:has(p:not(:empty))){display:none}
  .customer-directory .cd-pagination nav{display:flex;flex-wrap:wrap;justify-content:end;gap:5px;margin:0}
  .customer-directory .cd-pagination button{min-width:40px;min-height:44px;margin:0;padding:4px 10px;border:1px solid var(--cd-line);border-radius:8px;background:transparent;color:inherit;font:inherit}
  .customer-directory .cd-pagination button[aria-current=page]{background:var(--cd-gold);color:#3e2032;border-color:transparent;font-weight:740}
  .customer-directory .cd-pagination button:disabled{opacity:.55}
}
@media(min-width:740px){
  html.platform-skin body.customer-directory .client-shell{padding-bottom:calc(16px + env(safe-area-inset-bottom))!important}
  .customer-directory .cd-dock{display:none}
  .customer-directory .cd-desktop-account{display:block}
  .cd-desktop-account summary{display:grid;place-items:center;min-width:44px;min-height:44px;border:1px solid var(--cd-line);border-radius:50%;color:var(--platform-page-ink)}
  .cd-desktop-account .cd-popover a{display:flex;align-items:center;min-height:44px;color:var(--cd-text)}
}
@media(min-width:1000px){
  html.platform-skin body.customer-directory main.client-shell{width:88vw;max-width:1680px;max-inline-size:1680px;padding-inline:0!important;background:none}
  .customer-directory .cd-header{width:100%;padding:clamp(10px,1.3vw,24px) 4.7vw 15px;border-bottom:1px solid var(--cd-line);background:none}
  .customer-directory .cd-brand{font-size:clamp(2rem,3vw,3.55rem)}
  .cd-brand svg{width:clamp(36px,3.6vw,65px);height:clamp(36px,3.6vw,65px)}
  .cd-intro{grid-template-columns:minmax(0, .8fr) minmax(0,1.4fr);gap:clamp(20px,2.6vw,46px);margin:clamp(20px,3.5vw,65px) 0 clamp(16px,1.6vw,28px);align-items:start}
  .customer-directory .cd-head h1{font-size:clamp(1.95rem,3vw,3.55rem)}
  .cd-head p{font-size:clamp(.89rem,1.24vw,1.4rem);margin-top:12px}
  .cd-controls{grid-template-columns:minmax(0,1.55fr) minmax(0, .94fr) minmax(0,1.23fr);gap:clamp(9px,1vw,18px)}
  .customer-directory .cd-geo{grid-column:3;min-height:clamp(46px,3.55vw,66px);font-size:clamp(.84rem,1.1vw,1.2rem)}
  .customer-directory .cd-search input,.customer-directory .cd-select select{min-height:clamp(44px,3.45vw,64px);font-size:clamp(.87rem,1.1vw,1.23rem)}
  .customer-directory .cd-directory[data-directory-ready] .cd-select,.customer-directory .cd-select{grid-column:2;grid-row:1}
  .cd-radius{grid-column:1/-1;display:grid;grid-template-columns:auto minmax(0,1fr);align-items:start;gap:4px 10px;padding:0;background:transparent}
  .cd-radius-head,.cd-range{padding:5px 10px;background:var(--cd-panel);border-radius:12px}
  .cd-radius-head{position:relative;min-height:44px}
  .cd-radius-head label{white-space:nowrap;font-size:clamp(.84rem,1.05vw,1.12rem)}
  .cd-locality summary{min-height:34px;padding-inline-start:5px}
  .cd-range{padding:2px 12px 4px}
  .cd-radius [data-directory-geo-status]{grid-column:1/-1;margin:0}
}
@media(min-width:1100px){
  html.platform-skin body.customer-directory .directory-list.customer-stores{grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(11px,1.25vw,23px)}
  html.platform-skin body.customer-directory .directory-list .cd-card{grid-template-columns:minmax(78px,35%) minmax(0,1fr) auto;grid-template-areas:"photo copy heart" "photo status status" "photo delivery distance" "photo enter enter";padding:clamp(9px,.8vw,15px);gap:3px clamp(6px,.8vw,15px);border-radius:clamp(13px,1.1vw,22px)}
  .customer-directory .cd-copy h2{font-size:clamp(1rem,1.45vw,1.65rem)}
  .cd-copy p,.cd-status{font-size:clamp(.75rem,.96vw,1.05rem)}
  .cd-delivery,.cd-distance{font-size:clamp(.67rem,.9vw,1rem)}
  .customer-directory .cd-enter{min-height:clamp(42px,3.3vw,61px);font-size:clamp(.9rem,1.12vw,1.22rem);padding-inline:clamp(12px,1vw,19px)}
}
@media(max-width:350px){
  .cd-radius-head label{font-size:.83rem}.cd-locality summary{font-size:.71rem}
  .customer-directory .cd-heart{width:37px}.cd-copy p{font-size:.72rem}
}
`;
