import { translations } from './language-dictionary.js';
import { extraTranslations } from './language-extra-dictionary.js';
import { settingsContactTranslations } from './settings-contact-language.js';
import { teamInvitationTranslations } from './team-invitation-language.js';
const primaryCopies: Record<string, Partial<Record<string, string>>> = {
  ...teamInvitationTranslations,
  ...translations,
  ...settingsContactTranslations,
};
const additionalCopies: Record<string, Partial<Record<string, string>>> = extraTranslations;
const dictionary = Object.fromEntries(
  Object.entries(primaryCopies).map(([text, variants]) => [
    text,
    { ...variants, ...additionalCopies[text] },
  ]),
);

export type Language = 'es' | 'ca' | 'en' | 'fr' | 'de' | 'nl';

export function chooseLanguage(preferred: readonly string[], manual?: string | null): Language {
  const supported = ['es', 'ca', 'en', 'fr', 'de', 'nl'];
  if (manual && supported.includes(manual)) return manual as Language;
  for (const locale of preferred) {
    const base = locale.toLowerCase().split('-')[0];
    if (supported.includes(base)) return base as Language;
  }
  return 'es';
}

export const languageAssets =
  '<link rel="stylesheet" href="/idiomas.css"><script type="module" src="/idiomas.js"></script>';
export const languageSelector =
  '<label class="language-picker"><span aria-hidden="true">🌐</span><select data-language-picker aria-label="Idioma / Language"><option value="es">Español</option><option value="ca">Català</option><option value="en">English</option><option value="fr">Français</option><option value="de">Deutsch</option><option value="nl">Nederlands</option></select></label>';
export const languageCss = `
.language-picker{display:inline-flex;align-items:center;margin:0;gap:3px;white-space:nowrap;flex:none;color:inherit;pointer-events:auto;font:600 .8rem/1.1 system-ui,sans-serif}
.language-picker select{font:inherit;color:inherit;background:transparent;border:1px solid currentColor;border-radius:8px;min-height:36px;padding:4px;max-width:100%;margin:0;cursor:pointer}
.language-picker option{color:#241833;background:#fff}
.language-picker select:focus-visible{outline:2px solid currentColor;outline-offset:3px}
.commerce-masthead .language-picker{color:#fff8fc;background:#24192cd9;border-radius:8px;padding:3px}
.commerce-ui.light .commerce-masthead .language-picker{color:#30243c;background:#fff8eff0}\n@media(min-width:992px){.commerce-ui.customer-ui .commerce-masthead .client-hero{padding-inline-end:clamp(150px,14vw,172px)}.commerce-ui.customer-ui .commerce-masthead .language-picker>span{display:none}.commerce-ui.customer-ui .commerce-masthead .language-picker select{max-width:78px}}
@media(max-width:680px){
  .entry-page .entry-header nav{gap:4px;min-width:0}
  .entry-page .entry-header .language-picker>span{display:none}
  .entry-page .entry-header .language-picker select{width:63px;font-size:.68rem}
}
@media(max-width:450px){
  .language-picker{font-size:.68rem;gap:2px}
  .language-picker select{min-height:32px}
  .commerce-ui.customer-ui .client-top-inner{gap:5px;padding-inline:8px}
  .commerce-ui.customer-ui .client-top-inner .language-picker{padding:1px}
  .commerce-ui.customer-ui .client-top-inner .language-picker>span{display:none}
  .commerce-ui.customer-ui .client-top-inner .language-picker select{width:58px}
  .commerce-ui.customer-ui .client-top-inner .client-brand{font-size:.84rem;padding-inline:.35rem}
  .commerce-ui.customer-ui .client-top-inner #theme{flex:none}
  .customer-directory .cd-header{gap:4px}
  .customer-directory .cd-header-actions{gap:4px}
  .customer-directory .cd-header .language-picker>span{display:none}
  .customer-directory .cd-header .language-picker select{width:64px}
  .customer-directory .cd-header .cd-brand{font-size:clamp(1.35rem,5.5vw,2rem);gap:4px}
}
@media(max-width:340px){
  .commerce-ui.customer-ui .client-top-inner{gap:3px;padding-inline:5px}
  .commerce-ui.customer-ui .client-top-inner .client-brand{font-size:.76rem;padding-inline:.25rem}
  .commerce-ui.customer-ui .client-top-inner .language-picker select{width:49px;padding-inline:2px}
}
`;
/** Browser-local selection; only app-owned markers and specific dynamic UI nodes are translated. */
export const languageScript = `
const dictionary = ${JSON.stringify(dictionary)};
const selectLanguage = ${chooseLanguage.toString()};
const key = 'pide-paga:idioma';
let chosen;
try { chosen = localStorage.getItem(key); } catch {}
let language = selectLanguage(navigator.languages || [navigator.language], chosen);
const get = (source) => dictionary[source]?.[language] || source;
const selectors = '[data-i18n], [data-i18n-aria-label], [data-i18n-title], [data-i18n-placeholder], [data-i18n-variants]';
function translate(root) {
  const elements = [...(root.matches?.(selectors) ? [root] : []), ...(root.querySelectorAll?.(selectors) || [])];
  for (const element of elements) {
    if (element.hasAttribute('data-i18n-variants')) {
      try {
        const variants = JSON.parse(element.getAttribute('data-i18n-variants'));
        const value = variants[language] || variants.es;
        if (typeof value === 'string' && element.textContent !== value) element.textContent = value;
      } catch {}
    }
    if (element.hasAttribute('data-i18n')) {
      const value = get(element.getAttribute('data-i18n'));
      if (element.textContent !== value) element.textContent = value;
    }
    for (const attr of ['aria-label','title','placeholder']) {
      const source = element.getAttribute('data-i18n-'+attr);
      if (source !== null) element.setAttribute(attr,get(source));
    }
  }
}
function dynamic(root) {
  if (!root) return;
  const selector='[data-directory-count],[data-directory-notice] strong,[data-directory-notice] span,[data-directory-bell-status],[data-directory-geo-status],[data-directory-place-status],[data-directory-pages] button,[data-live-sold],[data-product-stock],[data-live-stock],[data-live-count],[data-cart-count],[data-checkout-count],#noctiva-product-max,[data-summary-extras][data-empty-summary],[data-cart-message],[data-cart-mutation-feedback],p[data-address-error],#checkout-point-error,[data-extra-sold-out],.noctiva-quick-feedback,[data-workspace-error]';
  for (const node of [...(root.matches?.(selector) ? [root] : []), ...(root.querySelectorAll?.(selector) || [])]) {
    const current=node.textContent.trim();
    const previous=node.dataset.uiTranslated;
    const source=node.hasAttribute('data-empty-summary') ? 'ninguno' : current===previous ? node.dataset.uiSource : current;
    if (!source) continue;
    let value=get(source);
    if(language!=='es'){
      const m=source.match(/^(\\d+) (opci[oó]n|opciones|art[ií]culo|art[ií]culos)$/);
      const words={
        en:['option','options','item','items'],
        ca:['opció','opcions','article','articles'],
        fr:['option','options','article','articles'],
        de:['Option','Optionen','Artikel','Artikel'],
        nl:['optie','opties','artikel','artikelen']
      };
      if(m) value=m[1]+' '+words[language][(m[2].startsWith('op')?0:2)+(m[1]==='1'?0:1)];
      const templates=source.match(/^Mostrando (\\d+) de (\\d+) plantillas?$/);
      if(templates){const [,a,b]=templates;value={ca:'Mostrant '+a+' de '+b+' '+(b==='1'?'plantilla':'plantilles'),en:'Showing '+a+' of '+b+' '+(b==='1'?'template':'templates'),fr:a+' sur '+b+' '+(b==='1'?'modèle':'modèles'),de:a+' von '+b+' '+(b==='1'?'Vorlage':'Vorlagen'),nl:a+' van '+b+' '+(b==='1'?'sjabloon':'sjablonen')}[language];}
      const stock=source.match(/^Qued(?:a|an) (\\d+)$/);
      const rate=source.match(/^Has hecho varias solicitudes seguidas\. Vuelve a intentarlo en (\\d+) s\.$/);
      if(rate){
        const n=rate[1];
        value={ca:'Has fet diverses sol\u00b7licituds seguides. Torna-ho a provar d\u2019aqu\u00ed a '+n+' s.',en:'You have made several consecutive requests. Try again in '+n+' s.',fr:'Vous avez envoy\u00e9 plusieurs demandes de suite. R\u00e9essayez dans '+n+' s.',de:'Du hast mehrere Anfragen hintereinander gestellt. Versuche es in '+n+' s erneut.',nl:'Je hebt meerdere aanvragen achter elkaar gedaan. Probeer het over '+n+' s opnieuw.'}[language];
      }
      const added=source.match(/^A\u00f1adido \u2713 \u00b7 (\\d+)$/);
      if(added){
        value={ca:'Afegit',en:'Added',fr:'Ajout\u00e9',de:'Hinzugef\u00fcgt',nl:'Toegevoegd'}[language]+' \u2713 \u00b7 '+added[1];
      }
      const maximum=source.match(/^M\u00e1ximo (\\d+) disponibles?$/);
      if(maximum){
        const n=maximum[1];
        value={ca:'M\u00e0xim '+n+' '+(n==='1'?'disponible':'disponibles'),en:'Maximum '+n+' available',fr:'Maximum '+n+' '+(n==='1'?'disponible':'disponibles'),de:'Maximal '+n+' verf\u00fcgbar',nl:'Maximaal '+n+' beschikbaar'}[language];
      }
      if(stock){
        const n=stock[1];
        value={en:n+' left',ca:(n==='1'?'Queda ':'Queden ')+n,fr:'Il reste '+n,de:'Noch '+n,nl:'Nog '+n}[language];
      }
    }
    node.dataset.uiSource=source;node.dataset.uiTranslated=value;
    if(current!==value)node.textContent=value;
  }
}
function apply() {
  document.documentElement.lang=language;
  document.querySelectorAll('[data-language-picker]').forEach(control=>{control.value=language;});
  translate(document);
  dynamic(document);
}
document.addEventListener('change',event=>{
  if(!event.target.matches?.('[data-language-picker]'))return;
  language=selectLanguage([],event.target.value);
  try{localStorage.setItem(key,language);}catch{}
  apply();
  document.dispatchEvent(new Event('pide-paga:language-changed'));
});
apply();
document.addEventListener('pide-paga:workspace-changed',apply);
const observer=new MutationObserver(records=>{
  for(const record of records){
    if(record.type==='characterData'){dynamic(record.target.parentElement);continue;}
    if(record.type==='attributes'){dynamic(record.target);continue;}
    for(const node of record.addedNodes)if(node.nodeType===1){translate(node);dynamic(node);}
    if(record.target.nodeType===1)dynamic(record.target);
  }
});
observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['data-empty-summary']});
`;
