export const merchantListingCss = `
html.platform-skin body:has(.merchant-listing){display:block;padding:0}
html.platform-skin:not(.platform-admin) body>main:has(.merchant-listing){width:100%;max-width:none;min-height:100vh;margin:0;padding:0;border:0;border-radius:0;background:transparent;color:var(--platform-page-ink)}
.merchant-listing{--ml-card:color-mix(in srgb,var(--platform-surface) 48%,#fff8e9);--ml-rule:color-mix(in srgb,var(--platform-text) 18%,var(--ml-card));--ml-gold:var(--platform-accent);--ml-dim:color-mix(in srgb,var(--platform-page-ink) 76%,var(--platform-background));--ml-edge:color-mix(in srgb,var(--platform-page-ink) 24%,transparent);--ml-grid:minmax(0,1.9fr) minmax(0,.96fr) minmax(0,1.02fr) minmax(0,1.08fr) minmax(0,1.02fr) minmax(0,1.12fr);min-height:100vh;text-align:left}
@media(prefers-color-scheme:dark){
  html:not([data-platform-theme="day"]) .merchant-listing{--ml-gold:#ffc56a;background:var(--platform-background)}}

  html[data-platform-theme="night"] .merchant-listing{--ml-gold:#ffc56a;background:var(--platform-background)}

.merchant-listing svg{width:24px;height:24px;flex:none;vertical-align:middle}
.merchant-listing a{text-decoration:none}
.ml-top{display:flex;align-items:stretch;min-height:clamp(60px,5.3vw,82px);gap:clamp(12px,2vw,34px);padding-inline:clamp(12px,1.5vw,28px);border-bottom:1px solid var(--ml-edge)}
.ml-top :is(.ml-brand,.ml-tab){display:flex;align-items:center;color:inherit;white-space:nowrap;gap:.55rem}
.ml-brand .platform-wordmark{font-size:clamp(1.34rem,2.4vw,2.8rem);font-style:italic;margin:0}
html.platform-skin .ml-brand .brand-accent{color:var(--ml-gold)}
.ml-brand .platform-wordmark svg{width:1.16em;height:1.16em}
.ml-tab{font-weight:720;font-size:clamp(1rem,1.35vw,1.45rem);border-bottom:3px solid var(--ml-gold);padding-inline:4px}
.ml-tab svg,.ml-stats svg{color:var(--ml-gold)}
.ml-user{margin-inline-start:auto;display:flex;align-items:center;gap:clamp(10px,1.8vw,22px);min-width:0}
.merchant-listing details{position:relative}
.merchant-listing summary{list-style:none;cursor:pointer}
.merchant-listing summary::-webkit-details-marker{display:none}
.ml-account summary{display:flex;align-items:center;gap:9px;min-height:44px}
.ml-avatar{width:clamp(34px,3vw,53px);aspect-ratio:1;display:grid;place-items:center;overflow:hidden;border-radius:50%;background:var(--platform-primary);color:var(--platform-button-ink)}
.ml-avatar svg{width:73%;height:73%;align-self:end}
.ml-account-text{display:grid;font-size:.95rem;line-height:1.28}
.ml-account-text small{color:var(--ml-dim)}
.ml-popover{z-index:5;position:absolute;inset:auto 0 auto auto;min-width:10rem;max-width:min(16rem,75vw);padding:6px;border:1px solid var(--ml-rule);border-radius:11px;background:var(--ml-card);color:var(--platform-text);box-shadow:0 6px 20px #0003}
.ml-popover :is(a,button){display:flex;align-items:center;min-height:44px;width:100%;color:inherit;background:transparent;border:0;border-radius:6px;text-align:left;padding:.45rem .7rem;overflow-wrap:anywhere}
.ml-popover :is(a,button):hover{background:var(--ml-rule)}
.ml-content{width:min(calc(100% - clamp(24px,8vw,120px)),92.4rem);margin-inline:auto;padding-block:clamp(24px,2.25vw,42px) 20px;min-width:0}
.ml-head{display:flex;align-items:center;justify-content:space-between;gap:18px}
.ml-head h1{font:760 clamp(2rem,4vw,3.55rem)/1.04 system-ui,sans-serif;letter-spacing:-.04em;margin:0}
.ml-head p{margin:.48rem 0 0;color:var(--ml-dim);font-size:clamp(.94rem,1.12vw,1.31rem)}
.ml-stats{display:flex;align-items:center;max-width:100%;border:1px solid var(--ml-edge);border-radius:13px;padding:clamp(10px,1.05vw,16px) 0}
.ml-stats>div{display:flex;align-items:flex-start;gap:clamp(6px,1vw,12px);padding-inline:clamp(10px,1.2vw,19px);line-height:1.19}
.ml-stats>div+div{border-inline-start:1px solid var(--ml-edge)}
.ml-stats b,.ml-stats small{display:block}
.ml-stats b{font-size:clamp(1.2rem,1.5vw,1.65rem);font-variant-numeric:tabular-nums}
.ml-stats small{color:var(--ml-dim);font-size:clamp(.71rem,.92vw,1rem);margin-top:3px}
.ml-dot{width:13px;height:13px;margin-top:8px;flex:none;border-radius:50%;background:var(--platform-primary)}
.ml-tools{display:flex;align-items:center;gap:clamp(8px,1vw,16px);margin-block:clamp(18px,2.6vw,46px) clamp(16px,2.15vw,38px)}
.ml-tools label{position:relative;display:flex;align-items:center;color:var(--platform-text);min-width:0}
.ml-tools label>svg{position:absolute;left:13px;pointer-events:none}
.ml-search{flex:0 1 32.5rem}
.ml-filter{flex:0 1 11.25rem}
.ml-hidden-label{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.ml-tools :is(input,select){min-width:0;width:100%;min-height:clamp(44px,3.3vw,60px);padding:0 12px 0 44px;border:1px solid var(--ml-rule);border-radius:12px;background:var(--ml-card);color:var(--platform-text);font:inherit}
.ml-tools input::placeholder{color:color-mix(in srgb,var(--platform-text) 75%,var(--ml-card))}
.ml-tools select{font-weight:680}
html.platform-skin .merchant-listing .ml-create,html.platform-skin .merchant-listing .ml-enter{display:inline-flex;align-items:center;justify-content:center;gap:.55rem;border-radius:10px;min-height:44px;background:var(--platform-primary);color:var(--platform-button-ink);padding:.45rem .85rem;font-weight:650;white-space:nowrap}
html.platform-skin .merchant-listing .ml-create{min-height:clamp(44px,3.3vw,60px);padding-inline:clamp(12px,1.5vw,24px);margin-left:auto;font-size:clamp(.92rem,1.13vw,1.38rem)}
.merchant-listing :is(.ml-enter,.ml-create):hover{filter:brightness(.91)}
.ml-table{border-radius:15px;background:var(--ml-card);color:var(--platform-text)}
.ml-columns,.merchant-listing .ml-list .ml-row{display:grid;grid-template-columns:var(--ml-grid);column-gap:clamp(7px,1vw,16px);align-items:center;padding-inline:clamp(12px,1.55vw,28px)}
.ml-columns{min-height:clamp(44px,3.3vw,61px);text-transform:uppercase;letter-spacing:.025em;font-size:clamp(.73rem,.96vw,1.08rem);font-weight:620;border-radius:15px 15px 0 0;background:color-mix(in srgb,var(--ml-card) 89%,#efd598)}
.ml-columns span:last-child{text-align:center}
.merchant-listing .directory-list.ml-list{display:block;gap:0;margin:0!important}
.merchant-listing .ml-list .ml-row{background:transparent;color:inherit;border:0;border-top:1px solid var(--ml-rule);border-radius:0;min-height:clamp(68px,4.9vw,94px);padding-block:8px;font-size:clamp(.88rem,1.04vw,1.18rem)}
.ml-row>div{min-width:0;overflow-wrap:anywhere}
.ml-name,.ml-city,.ml-row-actions{display:flex;align-items:center;gap:clamp(8px,1.25vw,20px)}
.ml-name strong{display:block;font-size:clamp(1rem,1.28vw,1.44rem);line-height:1.22}
.ml-name small{display:none;color:color-mix(in srgb,var(--platform-text) 85%,var(--ml-card))}
.ml-motif{display:grid;place-items:center;flex:none;width:clamp(40px,3.7vw,70px);aspect-ratio:1;border-radius:50%;background:#81485d;color:#fff4d8}
.ml-motif svg{width:53%;height:53%}
.ml-motif[data-motif="moon"]{background:#562344}.ml-motif[data-motif="burger"]{background:#a1421d}.ml-motif[data-motif="cocktail"]{background:#124E51}.ml-motif[data-motif="cake"]{background:#a34463}.ml-motif[data-motif="coffee"]{background:#8c5711}.ml-motif[data-motif="ice"]{background:#3e6883}
.ml-city{gap:.35rem}
.ml-city svg{width:18px;color:#946e6f}
.ml-pill{display:inline-flex;align-items:center;gap:7px;min-height:32px;padding:4px 9px;border-radius:9px;background:#ffe5a9;color:#563411;font-size:clamp(.77rem,.97vw,1.08rem);line-height:1.17}
.ml-state{display:flex;align-items:center}
.ml-state .ml-pill{box-sizing:border-box;min-height:44px;max-width:100%;font-size:clamp(.78rem,.9vw,1rem);font-weight:680;border:1px solid;line-height:1.15;overflow-wrap:normal}
.ml-state .ml-pill::before{content:"";flex:none;width:9px;height:9px;border-radius:50%;background:#756a63}
.ml-pill[data-state="open"]{background:#dce7c7;color:#23532e;border-color:#a6c49b}.ml-pill[data-state="open"]::before{background:#4f9254}
.ml-pill[data-state="closed"]{background:#e8e1da;color:#4f453e;border-color:#c3b6ac}
.ml-pill[data-state="unknown"]{background:#ecddc8;color:#554139;border-color:#c8b49e}.ml-pill[data-state="unknown"]::before{background:#77635c}
.ml-pill[data-empty="true"]{background:#ecddc8;color:#554139}
.ml-pill svg{width:17px;height:17px}
.ml-row-actions{justify-content:flex-end;gap:clamp(3px,.55vw,9px)}
html.platform-skin .merchant-listing .ml-enter{min-height:clamp(44px,2.8vw,52px);padding-inline:clamp(8px,1vw,18px)}
@media(min-width:1200px){html.platform-skin .merchant-listing .ml-enter{min-width:clamp(112px,7vw,136px)}}
@media(prefers-color-scheme:dark){
  html:not([data-platform-theme="day"]).platform-skin .merchant-listing :is(.ml-create,.ml-enter),html:not([data-platform-theme="day"]) .merchant-listing .ml-avatar{background:var(--platform-primary-white-ink);color:#fff}
}

  html[data-platform-theme="night"].platform-skin .merchant-listing :is(.ml-create,.ml-enter),html[data-platform-theme="night"] .merchant-listing .ml-avatar{background:var(--platform-primary-white-ink);color:#fff}


.ml-enter svg{width:19px}
.ml-more summary{display:grid;place-items:center;width:44px;min-height:44px;border-radius:8px;color:var(--platform-text)}
.ml-more summary:hover,.ml-more[open] summary{background:var(--ml-rule)}
.ml-bottom{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:clamp(12px,1.4vw,24px);color:var(--ml-dim)}
.ml-bottom p{margin:0}
.merchant-listing [data-directory-pages]{margin:0;justify-content:flex-end}
.merchant-listing [data-directory-pages] button{min-width:44px;padding-inline:clamp(7px,.9vw,13px);border:1px solid var(--ml-edge);background:transparent;color:var(--platform-page-ink)}
.merchant-listing [data-directory-pages] button[aria-current="page"]{background:#ffbf59;border-color:#ffbf59;color:#31201b}
.merchant-listing [data-directory-pages] button[data-directory-step="prev"]::before{content:"‹";margin-right:.4em}
.merchant-listing [data-directory-pages] button[data-directory-step="next"]::after{content:"›";margin-left:.4em}
@media(max-width:940px){
  .ml-head{flex-wrap:wrap}
  .ml-content{width:min(calc(100% - 32px),92.4rem)}
  .merchant-listing{--ml-grid:minmax(0,1.5fr) minmax(0,.83fr) minmax(0,1fr) minmax(0,.84fr) minmax(0,1.15fr)}
  .ml-columns>span:nth-child(2),.ml-kind{display:none}
  .ml-name small{display:block;font-size:.82rem;margin-top:3px}
}
@media(max-width:640px){
  .ml-top{gap:9px;flex-wrap:wrap;padding-top:5px}
  .ml-tab{min-height:44px;font-size:.88rem}.ml-tab svg{width:17px}
  .ml-user{gap:8px}.ml-account-text{display:none}.ml-account summary>svg{width:14px}
  .ml-head{gap:13px}.ml-stats{width:100%;justify-content:space-around}
  .ml-stats>div{flex:1;padding-inline:7px}.ml-stats svg{width:18px;height:18px}.ml-dot{width:9px;height:9px}
  .ml-tools{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
  .ml-search{grid-column:1/-1}
  .ml-tools :is(input,select){padding-inline-start:38px}
  .ml-tools label>svg{width:21px;left:10px}
  html.platform-skin .merchant-listing .ml-create{margin:0;padding-inline:6px}
  .ml-columns{display:none}
  .merchant-listing .ml-list .ml-row{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"name actions" "city city" "state orders";gap:5px 8px;padding:10px}
  .merchant-listing .ml-list .ml-row:first-child{border-top:0}
  .ml-name{grid-area:name}.ml-city{grid-area:city}.ml-state{grid-area:state}.ml-orders{grid-area:orders;text-align:right}.ml-row-actions{grid-area:actions}
  .ml-enter svg{display:none}.ml-more summary{width:36px}
  .ml-bottom{align-items:flex-start;flex-direction:column}
  .merchant-listing [data-directory-pages]{justify-content:flex-start;gap:4px}
  .merchant-listing [data-directory-pages] button{padding-inline:5px}
}
@media(min-width:941px) and (max-height:1020px){
  .ml-top{min-height:clamp(60px,7.8vh,80px)}
  .ml-content{padding-top:clamp(21px,3.8vh,38px)}
  .ml-tools{margin-block:clamp(16px,3.1vh,38px) clamp(15px,2.7vh,34px)}
  .merchant-listing .ml-list .ml-row{min-height:clamp(62px,8.35vh,94px)}
  .ml-motif{width:clamp(37px,7vh,67px)}
  .ml-bottom{margin-top:clamp(10px,1.8vh,20px)}
}

/* Alternate listing mode: same merchant shell, only the templates replace the shops. */
.merchant-listing.ml-templates .ml-template-list{display:grid;gap:8px;list-style:none;padding:0;margin:0}
.merchant-listing.ml-templates .ml-template-list li{padding:0;border:0;background:none;margin:0;min-width:0}
html.platform-skin .merchant-listing .ml-template-card{min-height:64px;display:grid;grid-template-columns:auto minmax(0,1fr) auto auto;gap:clamp(8px,2vw,20px);align-items:center;padding:10px 14px;border:1px solid var(--ml-rule);border-radius:13px;background:var(--ml-card);color:var(--platform-text);text-decoration:none}
.merchant-listing .ml-template-card:hover{box-shadow:0 0 0 2px var(--platform-primary)}
.merchant-listing .ml-template-card:focus-visible,.ml-templates .ml-return:focus-visible{outline:2px solid var(--platform-primary);outline-offset:3px}
.ml-template-copy{min-width:0;display:grid;gap:2px;word-break:normal;overflow-wrap:normal}
.ml-template-copy strong{font-size:clamp(1rem,1.35vw,1.4rem);line-height:1.2}
.ml-template-copy small{color:var(--platform-text);font-size:.87rem;font-weight:450}
.ml-template-version{background:#ecddc8;color:#554139;min-height:32px;white-space:nowrap;justify-content:center;min-width:36px}
.ml-templates .ml-return{display:inline-flex;align-items:center;min-height:44px;color:var(--platform-page-ink);padding:8px 14px;border:1px solid var(--ml-edge);border-radius:10px;text-decoration:none}
.ml-templates .ml-tools{margin-block:20px 16px}
.ml-templates .ml-tools .ml-filter{flex:0 1 17rem}
@media(max-width:640px){.ml-templates .ml-top{gap:7px}.ml-templates .ml-user{gap:5px}.ml-templates .language-picker>span{display:none}.ml-templates .language-picker select{width:75px;min-height:44px}.ml-templates .ml-tools .ml-filter{grid-column:1/-1}.ml-templates .ml-template-card{padding:9px 10px;gap:8px}.ml-templates .ml-template-card>svg{width:18px}}
`;
