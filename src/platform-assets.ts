import { customerListingCss } from './customer-listing-css.js';
import { merchantListingCss } from './merchant-listing-css.js';

export const platformPanelScript = `
const less=matchMedia('(prefers-reduced-motion: reduce)');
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
    for(const field of fields)preview.style.setProperty('--example-'+field.dataset.swatch,field.value);
    const c=palette.querySelector('[data-swatch=primary]').value;
    const luminance=c.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);
    preview.style.setProperty('--example-ink',luminance<=.18333?'#fff':'#000');
  };
  palette.addEventListener('input',update);update();
}
document.querySelector('[data-platform-picker] select')?.addEventListener('change',event=>event.target.form.requestSubmit());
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
.platform-table{overflow:auto;max-height:26rem}.platform-table table{border-collapse:collapse;width:100%;font-size:.88rem}.platform-table td,.platform-table th{text-align:left;padding:.55rem;border-bottom:1px solid color-mix(in srgb,currentColor 17%,transparent)}
.platform-dashboard button,.platform-dashboard input,.platform-dashboard select{font:inherit;border:1px solid color-mix(in srgb,var(--platform-text) 28%,transparent);border-radius:10px;padding:.5rem .75rem;min-height:44px;max-width:100%}
.platform-dashboard button{background:var(--platform-primary);color:var(--platform-button-ink);cursor:pointer}
.platform-dashboard input,.platform-dashboard select{background:var(--platform-surface);color:var(--platform-text)}
.platform-dashboard label{font-weight:650}.platform-dashboard a{color:inherit;text-underline-offset:.2em}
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
