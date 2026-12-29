import { customerListingCss } from './customer-listing-css.js';
import { merchantListingCss } from './merchant-listing-css.js';

export const platformPanelScript = `
const less=matchMedia('(prefers-reduced-motion: reduce)');
function focusField(field){
  if(!field||field.matches(':disabled,[type=hidden]'))return;
  const section=field.closest('details');
  if(section)section.open=true;
  const previous=document.activeElement;
  field.focus();
  requestAnimationFrame(()=>{
    if(document.activeElement===previous)field.focus();
    if(document.activeElement===field)field.scrollIntoView({block:'nearest'});
  });
}
let firstInvalid=null;
document.addEventListener('invalid',event=>{
  if(!(event.target instanceof HTMLElement))return;
  if(firstInvalid){event.preventDefault();return;}
  firstInvalid=event.target;
  focusField(firstInvalid);
  queueMicrotask(()=>{firstInvalid=null;});
},true);
const failedField=document.querySelector('[data-admin-error-focus]');
if(failedField){
  // Fragment navigation (e.g. #usuarios-plataforma) can claim focus after
  // modules start. Restore the exact field after the page is displayed,
  // unless the user has already started another interaction.
  let interacted=false;
  for(const name of ['pointerdown','keydown','input'])document.addEventListener(name,()=>{interacted=true;},{capture:true,once:true});
  const restore=()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(!interacted&&failedField.isConnected)focusField(failedField);
  }));
  focusField(failedField);
  if(document.readyState==='complete')restore();
  else window.addEventListener('pageshow',restore,{once:true});
}
for(const details of document.querySelectorAll('.platform-section')){
  const body=details.querySelector('.platform-section-body');
  details.addEventListener('toggle',()=>{
    if(!details.open||less.matches||CSS.supports('selector(::details-content)'))return;
    for(const animation of body.getAnimations())animation.cancel();
    body.animate([{clipPath:'inset(0 0 100% 0)',opacity:.5},{clipPath:'inset(0 0 0 0)',opacity:1}],{duration:1000,easing:'ease-in-out'});
  });
}
for(const palette of document.querySelectorAll('[data-palette]')){
  const preview=palette.querySelector('[data-platform-preview]'),fields=palette.querySelectorAll('[data-swatch]');
  const update=()=>{
    for(const field of fields)if(['background','surface','text','primary','accent'].includes(field.dataset.swatch)&&/^#[0-9a-f]{6}$/i.test(field.value))preview.style.setProperty('--example-'+field.dataset.swatch,field.value);
    const c=palette.querySelector('[data-swatch=primary]').value;
    if(!/^#[0-9a-f]{6}$/i.test(c))return;
    const luminance=c.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);
    preview.style.setProperty('--example-ink',luminance<=.18333?'#fff':'#000');
  };
  palette.addEventListener('input',update);update();
}
document.querySelector('[data-platform-picker] select')?.addEventListener('change',event=>event.target.form.requestSubmit());
// Session guidance floats above the table; keyboard, touch and pointer all work.
let activeSessionTip=null, sessionTipTimer, sessionTipPinned=false;
function closeSessionTip(){
  clearTimeout(sessionTipTimer);
  if(!activeSessionTip)return;
  const {trigger,tip}=activeSessionTip;
  if(typeof tip.hidePopover==='function'&&tip.matches(':popover-open'))tip.hidePopover();
  tip.hidden=true;
  trigger.setAttribute('aria-expanded','false');
  activeSessionTip=null;sessionTipPinned=false;
}
function positionSessionTip(){
  if(!activeSessionTip)return;
  const {trigger,tip}=activeSessionTip;
  const anchor=trigger.getBoundingClientRect(),box=tip.getBoundingClientRect();
  const left=Math.max(12,Math.min(innerWidth-box.width-12,anchor.left+anchor.width/2-box.width/2));
  const below=anchor.bottom+7;
  const top=below+box.height<=innerHeight-12?below:Math.max(12,anchor.top-box.height-7);
  tip.style.left=left+'px';tip.style.top=top+'px';
}
function openSessionTip(trigger,pin=false){
  clearTimeout(sessionTipTimer);
  if(activeSessionTip?.trigger===trigger){if(pin)sessionTipPinned=true;return;}
  closeSessionTip();
  const tip=document.getElementById(trigger.dataset.sessionTip);
  if(!tip)return;
  activeSessionTip={trigger,tip};sessionTipPinned=pin;
  tip.hidden=false;
  if(typeof tip.showPopover==='function')tip.showPopover();
  trigger.setAttribute('aria-expanded','true');
  positionSessionTip();
}
function delayCloseSessionTip(){
  clearTimeout(sessionTipTimer);
  sessionTipTimer=setTimeout(()=>{
    if(activeSessionTip&&!sessionTipPinned&&document.activeElement!==activeSessionTip.trigger&&
      !activeSessionTip.trigger.matches(':hover')&&!activeSessionTip.tip.matches(':hover'))closeSessionTip();
  },160);
}
for(const trigger of document.querySelectorAll('[data-session-tip]')){
  const tip=document.getElementById(trigger.dataset.sessionTip);
  trigger.addEventListener('pointerenter',()=>openSessionTip(trigger));
  trigger.addEventListener('pointerleave',delayCloseSessionTip);
  trigger.addEventListener('focus',()=>openSessionTip(trigger));
  trigger.addEventListener('blur',delayCloseSessionTip);
  trigger.addEventListener('click',()=>{if(activeSessionTip?.trigger===trigger&&sessionTipPinned)closeSessionTip();else openSessionTip(trigger,true);});
  tip?.addEventListener('pointerenter',()=>clearTimeout(sessionTipTimer));
  tip?.addEventListener('pointerleave',delayCloseSessionTip);
}
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&activeSessionTip){closeSessionTip();event.preventDefault();}});
document.addEventListener('pointerdown',event=>{if(activeSessionTip&&!activeSessionTip.trigger.contains(event.target)&&!activeSessionTip.tip.contains(event.target))closeSessionTip();});
addEventListener('resize',positionSessionTip);
addEventListener('scroll',positionSessionTip,true);
document.getElementById('seccion-8')?.addEventListener('toggle',event=>{if(!event.target.open)closeSessionTip();});
const apiSection=document.getElementById('seccion-6');
const updated=apiSection?.querySelector('[data-api-updated]');
let refreshing=false;
async function refreshApi(){
  if(!apiSection?.open||document.hidden||refreshing||!updated)return;
  refreshing=true;
  try{
    const response=await fetch('/mis-tiendas/pide-paga?api-consumo=1',{cache:'no-store',credentials:'same-origin'});
    if(!response.ok)throw Error('unavailable');
    const value=await response.json();
    if(!Array.isArray(value.rows)||typeof value.updatedAt!=='string')throw Error('invalid');
    for(const row of apiSection.querySelectorAll('[data-api-usage]')){
      const item=value.rows.find(r=>r.id===row.dataset.apiUsage),cells=row.querySelectorAll('td');
      if(!item||!Array.isArray(item.cells)||item.cells.length!==cells.length||item.cells.some(c=>typeof c!=='string'))throw Error('invalid');
      for(let i=0;i<cells.length;i++)cells[i].textContent=item.cells[i];
    }
    const spend=apiSection.querySelector('[data-api-spend-summary]');
    if(spend&&typeof value.spendSummary==='string')spend.textContent=value.spendSummary;
    updated.textContent='Última lectura: '+value.updatedAt+' · se actualiza cada 15 s mientras esta sección esté abierta.';
  }catch{updated.textContent='No se ha podido actualizar. Se mantiene la última lectura; comprueba la conexión o sesión.';}
  finally{refreshing=false;}
}
apiSection?.addEventListener('toggle',refreshApi);
apiSection?.querySelector('[data-api-refresh]')?.addEventListener('click',refreshApi);
document.addEventListener('visibilitychange',refreshApi);
if(apiSection){setInterval(refreshApi,15000);refreshApi();}
`;
export const platformPanelCss =
  `
html.platform-skin body:has(.directory):not(.commerce-ui){display:block;padding:clamp(12px,4vw,36px)}
html.platform-skin:not(.platform-admin) body>main:has(.directory),html.platform-skin:not(.platform-admin) body>main.platform-entry{width:min(100%,70rem);margin:auto;background:transparent;color:var(--platform-page-ink);padding:0;border:0}
html.platform-skin :is(.directory-action,.create-store-link,.admin-shortcut .google-link){display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:9px 14px;border:0;border-radius:10px;background:var(--platform-primary);color:var(--platform-button-ink);font-weight:750;text-decoration:none;margin:0;text-align:center}
html.platform-skin .create-store-glyph{height:28px;width:28px;background:transparent;color:inherit}
html.platform-skin .create-store-link:hover .create-store-label{text-decoration:none}
.store-list-heading h1{font-size:clamp(1.6rem,5vw,2.4rem)}
.store-list-heading .create-store-link{margin-inline-start:auto}
.directory{min-width:0}.directory-filters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:end;gap:10px;padding:14px;background:var(--platform-surface);color:var(--platform-text);border-radius:14px}
.directory-filters label{display:grid;gap:4px;min-width:0;font-weight:650;font-size:.86rem}
.directory-filters :is(input,select){min-width:0;width:100%;height:44px;padding:8px;font:inherit;border:1px solid color-mix(in srgb,var(--platform-text) 30%,transparent);border-radius:8px;background:var(--platform-surface);color:var(--platform-text)}
.directory-filters input[type=range]{accent-color:var(--platform-primary);padding:0;height:28px}
.directory-filters [data-directory-geo-status],.directory-radius{grid-column:1/-1;margin:0}
.directory-list{list-style:none;padding:0!important;margin:10px 0!important;display:grid;gap:8px;background:transparent!important}
.directory-list .directory-card{display:flex;align-items:center;gap:12px;min-width:0;padding:12px;background:var(--platform-surface);color:var(--platform-text);border:1px solid color-mix(in srgb,var(--platform-honey) 30%,transparent);border-radius:12px}
.directory-card[hidden]{display:none!important}.directory-info{flex:1;min-width:0;display:grid;gap:3px;overflow-wrap:anywhere}
.directory-info strong{font-size:1.08rem}.directory-cover{width:88px;height:72px;object-fit:cover;border-radius:9px;flex:none}
.directory-card .directory-action{flex:none}
[data-directory-pages]{display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin:14px 0}
[data-directory-pages] button{min-height:44px;background:var(--platform-surface);color:var(--platform-text);border:0;border-radius:8px}
[data-directory-pages] button[aria-current=page]{background:var(--platform-primary);color:var(--platform-button-ink)}
[data-directory-notice]:empty{display:none}[data-directory-notice]{border-inline-start:4px solid var(--platform-honey);padding-inline-start:10px}
@media(max-width:420px){.directory-list .directory-card{gap:7px;padding:8px}.directory-cover{width:65px;height:65px}.directory-card .directory-action{padding:7px;font-size:.82rem}.directory-filters{grid-template-columns:1fr}}

html.platform-skin,html.platform-skin body{background:var(--platform-background);color:var(--platform-page-ink)}
html.platform-skin:not(.platform-admin) body:not(.customer-directory)>main,html.platform-skin .customer-stores{background:var(--platform-surface);color:var(--platform-text);border-color:transparent}
/* Paint the authored palette as a regular layer instead of relying on the browser canvas background in Auto Dark. */
html.platform-skin body.customer-directory{isolation:isolate}
html.platform-skin body.customer-directory::before{content:"";position:fixed;inset:0;z-index:-1;pointer-events:none;color-scheme:inherit;background-image:var(--platform-background-paint);background-size:100% 100%}
html.platform-skin body.customer-directory .client-shell{background:transparent;color:var(--platform-page-ink);padding-inline:clamp(12px,4vw,36px)!important}
html.platform-skin body.customer-directory{background:var(--platform-background)!important}
html.platform-skin body.customer-directory .client-shell h1{color:var(--platform-page-ink)}
html.platform-skin .customer-stores{padding:10px;border-radius:16px}
html.platform-skin .platform-wordmark .brand-accent{color:inherit}
html.platform-skin .eyebrow,html.platform-skin #remember-note{color:var(--platform-accent)}
html.platform-skin .google-link,html.platform-skin .create-store-glyph,html.platform-skin .customer-stores .action-link{background:var(--platform-primary);color:var(--platform-button-ink);border-color:transparent}
html.platform-skin .client-top{background:var(--platform-background);color:var(--platform-page-ink)}
html.platform-skin body.customer-directory{--bg:var(--platform-background);--surface:var(--platform-surface);--ink:var(--platform-text);--muted:var(--platform-text);--accent:var(--platform-accent);--action-text:var(--platform-button-ink)}
html.platform-skin body.customer-directory .client-top a,html.platform-skin .create-store-link{color:inherit}
html.platform-skin :focus-visible{outline:2px solid currentColor;outline-offset:3px}
.platform-admin *{box-sizing:border-box}
.platform-admin body{margin:0;font:15px/1.5 system-ui,sans-serif}
.platform-dashboard{width:min(70rem,100%);margin:auto;padding:clamp(14px,4vw,48px)}
.platform-dashboard .platform-wordmark{display:flex;align-items:center;gap:8px;font-size:1.35rem;font-weight:800}.platform-dashboard .platform-wordmark svg{width:26px;height:26px}
.platform-dashboard h1{font:clamp(1.7rem,5vw,3rem)/1.1 Georgia,serif;margin:0 0 1.1rem}
.platform-dashboard-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px}
.platform-dashboard-head h1{margin-bottom:0}
.platform-trash-shortcut{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:8px 12px;border:1px solid currentColor;border-radius:12px;text-decoration:none;font-weight:650}
.platform-trash-shortcut svg{width:20px;height:20px;flex:none}
.platform-kicker{font-size:.76rem;letter-spacing:.14em;font-weight:700;margin:0}
.platform-section{background:var(--platform-surface);color:var(--platform-text);border-radius:18px;margin:0 0 12px;min-width:0}
.platform-section summary{min-height:60px;cursor:pointer;list-style:none;padding:12px 16px;display:grid;grid-template-columns:42px minmax(0,1fr) 32px;gap:12px;align-items:center}
.platform-section summary::-webkit-details-marker{display:none}
.platform-section small{display:block;font-size:.81rem}
.platform-number,.platform-section summary i{display:grid;place-items:center;border-radius:100%;width:36px;height:36px;background:color-mix(in srgb,var(--platform-accent) 15%,transparent);font-weight:750}
.platform-section summary i{width:32px;height:32px}
.platform-section summary i::after{content:'';border:solid currentColor;border-width:0 2px 2px 0;width:10px;height:10px;transform:translateY(-2px) rotate(45deg);transition:transform 1s}
.platform-section[open] summary i::after{transform:translateY(3px) rotate(225deg)}
.platform-section-body{padding:0 16px 18px;overflow-wrap:anywhere}
.platform-section-body p:first-child{margin-top:0}
/* One compact table; mobile keeps a single three-column value heading. */
#seccion-8 .platform-section-body{padding:10px 26px 28px}
#seccion-8>summary{border-bottom:1px solid color-mix(in srgb,currentColor 17%,transparent)}
.session-policy-table{width:100%;table-layout:fixed;border-collapse:separate;border-spacing:8px 16px;color:inherit}
.session-policy-table :is(th,td){min-width:0;padding:0;vertical-align:middle;border:0}
.session-policy-table thead th{text-align:center;font-size:.88rem;line-height:1.2;font-weight:750}
.session-policy-table thead th:first-child{width:32%}
.session-policy-table thead th:last-child{width:14%}
.session-policy-mode{text-align:left;line-height:1.25;font-size:.92rem;font-weight:750}
.session-mode-content{display:flex;align-items:center;gap:7px;min-width:0}
.session-mode-label{min-width:0;overflow-wrap:anywhere}
.session-mode-label .session-tip{margin-inline-start:2px}
@media(min-width:741px){.session-mode-tail{white-space:nowrap}}
.session-mode-icon{flex:0 0 auto;display:grid;place-items:center;width:36px;height:36px;border-radius:50%;color:#fff7e9}
.session-mode-icon svg{width:23px;height:23px}
.session-mode-customer{background:#819b71}.session-mode-remembered{background:#718c99}.session-mode-merchant{background:#a67d43}
#seccion-8 .session-policy-value input{display:block;width:100%;min-width:0;box-sizing:border-box;min-height:44px;background:color-mix(in srgb,var(--platform-surface) 78%,white);color:var(--platform-text);border:1px solid color-mix(in srgb,var(--platform-text) 28%,transparent);font-weight:700;font-variant-numeric:tabular-nums;text-align:right;border-radius:10px;padding:.5rem .65rem}
/* Desktop keeps the approved 110 × 38 px dimensions. The right padding
   relaxes only when a narrow cell or larger text would clip five digits. */
@media(min-width:741px){
  #seccion-8 .session-policy-value input{width:min(100%,max(110px,calc(5ch + 18px)));max-width:100%;height:38px;min-height:38px;margin-inline:auto;padding:0 8px;padding-inline-end:clamp(8px,calc(min(110px,100%) - 5ch - 12px),41px);appearance:textfield}
  #seccion-8 .session-policy-value input::-webkit-inner-spin-button,#seccion-8 .session-policy-value input::-webkit-outer-spin-button{appearance:none;margin:0}
}
.session-policy-value .platform-field-error{display:block;margin-top:4px;overflow-wrap:anywhere}
.session-policy-save form{display:flex;justify-content:center;margin:0}
#seccion-8 .session-save-button{width:100%;min-width:0;padding:.5rem .4rem;background:#3f704b;color:#fff;border:1px solid #3f704b;border-radius:10px}
#seccion-8 :is(.session-save-button,.session-tip-trigger):focus-visible{outline:2px solid #593c70;outline-offset:3px}
#seccion-8 .session-save-button:hover{background:#315c3c}
.session-sr-only{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.session-tip{display:inline-flex;vertical-align:middle;flex:0 0 auto;align-items:center;justify-content:center}
#seccion-8 .session-tip-trigger{display:inline-grid;place-items:center;min-height:28px;min-width:28px;padding:0;background:transparent;color:#70552f;border:0;border-radius:50%;font-size:1.1rem;cursor:help;line-height:1}
#seccion-8 .session-tip-trigger:hover{background:#eedec4}
.session-tooltip{position:fixed;inset:auto;z-index:90;margin:0;box-sizing:border-box;width:max-content;max-width:min(275px,calc(100vw - 24px));padding:10px 12px;border:1px solid #cdbb9a;border-radius:9px;background:#fffaf0;color:#24162f;font-size:.84rem;line-height:1.45;box-shadow:0 5px 16px #24162f26;text-align:left;white-space:normal;overflow-wrap:anywhere}
.session-tooltip[hidden]{display:none}
.session-tooltip strong{display:block}
@media(max-width:740px){
  #seccion-8 .platform-section-body{padding:10px 12px 20px}
  .session-policy-table{display:block;border-spacing:0}
  .session-policy-table :is(thead,tbody){display:block}
  .session-policy-table tr{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}
  .session-policy-table thead .session-mode-heading{grid-column:1/-1;width:auto;text-align:left}
  .session-policy-table thead .session-save-heading{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
  .session-policy-table thead th{font-size:.77rem;min-width:0;align-self:center}
  .session-policy-table .session-policy-row{padding:10px 0 8px;grid-template-areas:"mode mode save" "idle max poll"}
  .session-policy-mode{grid-area:mode;font-size:.82rem}.session-mode-content{gap:5px}
  .session-policy-value:nth-child(2){grid-area:idle}.session-policy-value:nth-child(3){grid-area:max}.session-policy-value:nth-child(4){grid-area:poll}
  .session-policy-save{grid-area:save;align-self:center}
  .session-mode-icon{width:28px;height:28px}.session-mode-icon svg{width:18px;height:18px}
  #seccion-8 .session-policy-value input{padding:.35rem 6px;padding-inline-end:clamp(6px,calc(100% - 5ch - 10px),24px);font-size:.86rem}
  #seccion-8 .session-save-button{font-size:.83rem;padding:.4rem .2rem}
}
.platform-table{overflow:auto;max-height:26rem}.platform-table table{border-collapse:collapse;width:100%;font-size:.88rem}.platform-table td,.platform-table th{text-align:left;padding:.55rem;border-bottom:1px solid color-mix(in srgb,currentColor 17%,transparent)}
.platform-dashboard button,.platform-dashboard input,.platform-dashboard select{font:inherit;border:1px solid color-mix(in srgb,var(--platform-text) 28%,transparent);border-radius:10px;padding:.5rem .75rem;min-height:44px;max-width:100%}
.platform-dashboard button{background:var(--platform-primary);color:var(--platform-button-ink);cursor:pointer}
.platform-dashboard input,.platform-dashboard select{background:var(--platform-surface);color:var(--platform-text)}
.platform-field-error{color:#8e2239;background:#fff0ee;border-radius:6px;padding:.3rem .5rem}.platform-dashboard label{font-weight:650}.platform-dashboard a{color:inherit;text-underline-offset:.2em}
.platform-section .platform-danger{display:inline-flex;align-items:center;min-height:44px;border-radius:8px;padding:.35rem .7rem;background:#F7D8D6;color:#731F29}
.platform-form-row,.platform-dashboard footer{display:flex;align-items:center;flex-wrap:wrap;gap:8px 14px}
.platform-dashboard footer{justify-content:space-between;margin-top:1.2rem}
.platform-shop-actions{border-top:1px solid color-mix(in srgb,currentColor 20%,transparent);margin:1rem 0 0;padding-top:1rem}
.platform-shop-actions form{margin:.65rem 0}.platform-shop-actions small{margin-top:.4rem}
.platform-palettes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:0 0 14px;min-width:0}
.platform-palettes fieldset{min-width:0;border:1px solid color-mix(in srgb,currentColor 22%,transparent);border-radius:12px}
.platform-swatches{display:flex;gap:8px 12px;flex-wrap:wrap}
.platform-swatches label{display:grid;align-content:space-between;gap:4px;font-size:.8rem}
.platform-swatches input{width:60px;padding:4px}
.platform-preview{border-radius:12px;margin-top:10px;padding:.7rem;background:var(--example-background,var(--platform-background))}
.platform-preview div{border-radius:9px;padding:.6rem;background:var(--example-surface,var(--platform-surface));color:var(--example-text,var(--platform-text))}
.platform-preview small{color:var(--example-accent,var(--platform-accent))}
.platform-preview span{display:inline-block;background:var(--example-primary,var(--platform-primary));color:var(--example-ink,#000);padding:.25rem .55rem;border-radius:8px}
@media(max-width:600px){.platform-palettes{grid-template-columns:1fr}.platform-table td,.platform-table th{padding:.35rem}.platform-dashboard footer a{font-size:.9rem}}
@supports selector(::details-content){
  .platform-section{interpolate-size:allow-keywords}
  .platform-section::details-content{block-size:0;overflow:clip;transition:block-size 1s ease-in-out,content-visibility 1s allow-discrete}
  .platform-section[open]::details-content{block-size:auto}
}
@media(prefers-reduced-motion:reduce){.platform-section summary i::after,.platform-section::details-content{transition:none}}
` +
  merchantListingCss +
  customerListingCss;
