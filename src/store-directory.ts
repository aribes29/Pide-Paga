import type { Database } from './d1.js';
import { distanceKm, type Position } from './delivery-quote.js';
import { defaultStoreHours, type StoreHours } from './store-hours.js';
import { describeHours, readExceptions } from './store-hours-exceptions.js';

export const categories = [
  'Cafeterías',
  'Restaurantes',
  'Heladerías',
  'Pastelerías',
  'Hamburgueserías',
  'Fermentos',
  'Bar / coctelería',
] as const;
const legacyCategories = [
  'Kebab',
  'Licores y bebidas',
  'Ropa',
  'Electrónica',
  'Electrodomésticos',
  'Otros',
] as const;
export const initialCategory = (value: string): value is (typeof categories)[number] =>
  (categories as readonly string[]).includes(value);
export const categoryLabel = (value: string) =>
  value === 'Fermentos'
    ? 'Fermentos lácticos'
    : value === 'Hamburgueserías'
      ? 'Fast food / hamburgueserías'
      : value;
export type StoreCategory = (typeof categories)[number] | (typeof legacyCategories)[number];
export const validCategory = (value: string): value is StoreCategory =>
  ([...categories, ...legacyCategories] as readonly string[]).includes(value);
export const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );
export const categoryOf = (slug: string, category: string | null, template?: string | null) =>
  category && validCategory(category)
    ? category
    : slug === 'noctiva'
      ? 'Fermentos'
      : slug === 'brasa-y-barrio'
        ? 'Hamburgueserías'
        : 'Otros';
export const categoryOptions = (selected = '') =>
  [...categories, ...(validCategory(selected) && !initialCategory(selected) ? [selected] : [])]
    .map(
      (c) =>
        '<option value="' +
        escape(c) +
        '"' +
        (c === selected ? ' selected' : '') +
        ' data-i18n="' +
        escape(categoryLabel(c)) +
        '">' +
        escape(categoryLabel(c)) +
        '</option>',
    )
    .join('');
type DirectoryRow = {
  slug: string;
  name: string;
  directory_category: string | null;
  directory_locality: string | null;
  latitude: number | null;
  longitude: number | null;
  home_delivery: number | null;
  radius_km: number | null;
  hours_json: string | null;
  exceptions_json: string | null;
  template: string | null;
  cover: number;
  pickup: number;
  preview_product: string | null;
};
export async function directoryRows(db: Database): Promise<DirectoryRow[]> {
  const { results } = await db
    .prepare(
      `SELECT s.slug,s.name,o.directory_category,o.directory_locality,o.latitude,o.longitude,o.home_delivery,o.radius_km,
    o.hours_json,o.exceptions_json,i.template,i.cover IS NOT NULL AS cover,
    (SELECT p.id FROM store_products p WHERE p.store_slug=s.slug AND p.deleted_at IS NULL AND p.catalog_visible=1 AND p.photo_type IS NOT NULL ORDER BY p.created_at DESC,p.id DESC LIMIT 1) AS preview_product,
    EXISTS(SELECT 1 FROM delivery_points p WHERE p.store_slug=s.slug AND p.kind='pickup' AND p.active=1) AND COALESCE(o.pickup_enabled,1)=1 AS pickup
    FROM stores s LEFT JOIN store_operating_settings o ON o.store_slug=s.slug
    LEFT JOIN store_menu_imports i ON i.slug=s.slug WHERE s.platform_trashed_at IS NULL AND s.slug<>'pide-paga' ORDER BY s.name COLLATE NOCASE,s.slug`,
    )
    .bind()
    .all<DirectoryRow>();
  return results;
}
export function publicDirectory(rows: readonly DirectoryRow[], now: number) {
  return rows.map((r) => {
    let status = 'Horario sin indicar';
    if (r.hours_json)
      try {
        const data = JSON.parse(r.hours_json) as Partial<StoreHours>;
        if (Object.keys(data).length) {
          const info = describeHours(
            { ...defaultStoreHours(), ...data },
            readExceptions(r.exceptions_json),
            now,
          );
          status = info.open ? 'Abierto' : 'Cerrado';
        }
      } catch {
        /* Unknown schedule. */
      }
    return {
      slug: r.slug,
      name: r.name,
      category: categoryOf(r.slug, r.directory_category, r.template),
      locality: r.directory_locality ?? (r.slug === 'noctiva' ? 'Reus' : ''),
      status,
      delivery: !!r.home_delivery,
      pickup: !!r.pickup,
      radius: r.radius_km,
      cover:
        r.slug === 'noctiva'
          ? '/comprar/noctiva/noche.webp'
          : r.cover
            ? '/comprar/' + encodeURIComponent(r.slug) + '/marca/cabecera'
            : r.preview_product
              ? '/comprar/' +
                encodeURIComponent(r.slug) +
                '/productos/' +
                encodeURIComponent(r.preview_product) +
                '/foto'
              : null,
    };
  });
}
export type DirectoryCard = ReturnType<typeof publicDirectory>[number];
// Coordinates of internal logistics centres never go into the HTML or JSON.
export function directoryDistances(rows: readonly DirectoryRow[], position: Position) {
  return rows.flatMap((r) => {
    if (r.latitude === null || r.longitude === null) return [];
    const km = distanceKm(position, { lat: r.latitude, lng: r.longitude });
    return [
      {
        slug: r.slug,
        km: Math.round(km * 10) / 10,
        searchRadius: [0.5, 1, 2, 5, 10].find((radius) => km <= radius) ?? null,
        within: r.home_delivery === 1 && r.radius_km !== null && km <= r.radius_km,
      },
    ];
  });
}
export const directoryScript = `
function initDirectory(){
for(const root of document.querySelectorAll('[data-directory]:not([data-directory-ready])')){
  root.dataset.directoryReady='';
  const cards=[...root.querySelectorAll('[data-directory-store]')],list=root.querySelector('.directory-list'),query=root.querySelector('[data-directory-query]'),category=root.querySelector('[data-directory-category]'),locality=root.querySelector('[data-directory-locality]'),radius=root.querySelector('[data-directory-radius]'),out=root.querySelector('[data-directory-radius-output]'),notice=root.querySelector('[data-directory-notice]'),pages=root.querySelector('[data-directory-pages]');
  const choices=[.5,1,2,5,10],fmt=n=>n.toLocaleString('es-ES',{maximumFractionDigits:1}),normalize=s=>s.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().trim();
  const pageSize=Number(root.dataset.directoryPageSize)||8,count=root.querySelector('[data-directory-count]');
  const words=s=>normalize(s).replace(/[^\\p{L}\\p{N}]+/gu,' ').trim().split(/ +/).filter(Boolean);
  const client=root.hasAttribute('data-customer-directory'),chips=[...root.querySelectorAll('[data-directory-chip]')],favoritesOnlyButton=root.querySelector('[data-directory-favorites]');
  const desktop=client?matchMedia('(min-width:740px)'):null;
  const storageKey='pide-paga:tiendas-favoritas';
  let favorites=new Set(),favoritesOnly=false;
  if(client)try{const saved=JSON.parse(localStorage.getItem(storageKey)||'[]');if(Array.isArray(saved))favorites=new Set(saved.filter(s=>typeof s==='string').slice(0,500));}catch{}
  let distances=null,page=1;
  const message=(headline,detail,notify=false)=>{notice.textContent='';if(!headline)return;const strong=document.createElement('strong');strong.textContent=headline;notice.append(strong);if(detail){const part=document.createElement('span');part.textContent=detail;notice.append(part);}if(notify){document.querySelector('.cd-bell')?.setAttribute('data-has-notice','');const panel=document.querySelector('[data-directory-bell-status]');if(panel)panel.textContent=[headline,detail].filter(Boolean).join('. ')+'.';}};
  function refresh(focusPage=false){
    if(client)favoritesOnly=category.value==='@favoritas';
    const term=normalize(query?.value||''),tokens=count||client?words(term):[];
    const matchesName=c=>{const name=normalize(c.dataset.name);return count||client?tokens.every(word=>name.includes(word)):name.includes(term);};
    let result=cards.filter(c=>(!favoritesOnly||favorites.has(c.dataset.directoryStore))&&matchesName(c)&&(!category?.value||favoritesOnly||category.value===c.dataset.category)&&(!locality?.value||normalize(c.dataset.locality).includes(normalize(locality.value))));
    if(cards.length||!count)notice.textContent='';
    if(client){document.querySelector('.cd-bell')?.removeAttribute('data-has-notice');const panel=document.querySelector('[data-directory-bell-status]');if(panel)panel.textContent='La ubicaci\u00f3n es opcional. Puedes buscar por nombre, categor\u00eda o ciudad.';}
    if(radius&&out){out.textContent=fmt(choices[Number(radius.value)])+' km';radius.setAttribute('aria-valuetext',out.textContent);for(const t of root.querySelectorAll('[data-radius-tick]'))t.toggleAttribute('data-current',t.dataset.radiusTick===radius.value);}
    if(distances){
      const limit=choices[Number(radius.value)],known=result.filter(c=>distances.has(c.dataset.directoryStore)).sort((a,b)=>distances.get(a.dataset.directoryStore).km-distances.get(b.dataset.directoryStore).km);
      const near=known.filter(c=>distances.get(c.dataset.directoryStore).searchRadius!==null&&distances.get(c.dataset.directoryStore).searchRadius<=limit);
      const covered=known.filter(c=>distances.get(c.dataset.directoryStore).within&&!near.includes(c));
      const unknown=result.filter(c=>!distances.has(c.dataset.directoryStore));
      if(!near.length&&known.length)message('No hay tiendas a '+fmt(limit)+' km',covered.length?'Te mostramos la m\u00e1s cercana y las que reparten hasta tu ubicaci\u00f3n.':'Te mostramos la m\u00e1s cercana.',true);
      result=[...new Set([...near,...(!near.length?known.slice(0,1):[]),...covered,...unknown])];
      for(const c of cards){const d=distances.get(c.dataset.directoryStore),label=c.querySelector('[data-distance]');if(!label)continue;label.textContent=d?fmt(d.km)+' km':'';label.parentElement.hidden=!d;label.parentElement.title=d?'Distancia aproximada en l\u00ednea recta'+(d.within?' \u00b7 Reparto disponible':''):'';}
    }
    const paged=pages&&(!desktop||desktop.matches);
    const total=paged?Math.max(1,Math.ceil(result.length/pageSize)):1;page=Math.min(page,total);
    const visible=paged?result.slice((page-1)*pageSize,page*pageSize):result;
    cards.forEach(c=>c.hidden=true);visible.forEach(c=>{c.hidden=false;list.append(c);});
    if(!result.length&&(cards.length||!count))message(favoritesOnly?(favorites.size?'No hay tiendas favoritas que coincidan.':'Todav\\u00eda no tienes favoritas. Selecciona Todas y pulsa el coraz\\u00f3n de tus tiendas.'):cards.length?'No hay tiendas que coincidan.':'Todav\u00eda no hay tiendas disponibles.');
    if(client){for(const chip of chips)chip.setAttribute('aria-pressed',String(!favoritesOnly&&chip.dataset.directoryChip===category.value));favoritesOnlyButton.setAttribute('aria-pressed',String(favoritesOnly));for(const c of cards)c.querySelector('[data-directory-favorite]').setAttribute('aria-pressed',String(favorites.has(c.dataset.directoryStore)));}
    if(count)count.textContent=result.length&&(!client||paged)?'Mostrando '+visible.length+' de '+result.length+(result.length===1?' tienda':' tiendas'):'';
    if(pages){
      if(!paged||(count&&!result.length)||(client&&total===1)){pages.replaceChildren();return;}
      pages.replaceChildren();
      const button=(label,n,disabled=false,current=false,step='')=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=disabled;if(current)b.setAttribute('aria-current','page');if(step)b.dataset.directoryStep=step;b.addEventListener('click',()=>{page=n;refresh(!!count)});pages.append(b);if(current&&focusPage)b.focus({preventScroll:true});};
      button('Anterior',page-1,page===1,false,'prev');
      for(let n=Math.max(1,page-2);n<=Math.min(total,page+2);n++)button(String(n),n,false,n===page);
      button('Siguiente',page+1,page===total,false,'next');
    }
  }
  const filter=()=>{page=1;refresh()};
  desktop?.addEventListener('change',filter);
  for(const field of [query,category,locality,radius])field?.addEventListener('input',filter);
  query?.addEventListener('search',filter);
  query?.addEventListener('change',filter);
  if(client){
    root.querySelector('.cd-chips').hidden=false;
    function updateClear(){root.querySelector('[data-directory-clear]').disabled=!query.value;}
    query.addEventListener('input',updateClear);query.addEventListener('search',updateClear);updateClear();
    root.querySelector('[data-directory-clear]').addEventListener('click',()=>{query.value='';filter();updateClear();query.focus();});
    document.querySelector('[data-directory-search-link]')?.addEventListener('click',e=>{e.preventDefault();query.focus();});
    for(const chip of chips)chip.addEventListener('click',()=>{category.value=chip.dataset.directoryChip;filter();});
    favoritesOnlyButton.addEventListener('click',()=>{category.value=favoritesOnly?'':'@favoritas';filter();});
    for(const c of cards)c.querySelector('[data-directory-favorite]').addEventListener('click',()=>{const control=c.querySelector('[data-directory-favorite]'),focused=document.activeElement===control,slug=c.dataset.directoryStore;if(favorites.has(slug))favorites.delete(slug);else favorites.add(slug);try{localStorage.setItem(storageKey,JSON.stringify([...favorites].slice(0,500)));}catch{}filter();if(focused)(c.hidden?(favoritesOnlyButton.getClientRects().length?favoritesOnlyButton:category):control).focus({preventScroll:true});});
    for(const photo of root.querySelectorAll('.cd-photo img')){const fallback=()=>{photo.hidden=true;};photo.addEventListener('error',fallback);if(photo.complete&&!photo.naturalWidth)fallback();}
  }
  const geo=root.querySelector('[data-directory-geo]'),status=root.querySelector('[data-directory-geo-status]');
  geo?.addEventListener('click',()=>{
    if(!navigator.geolocation){status.textContent='Ubicación no disponible. Escribe una ciudad o código postal.';return;}
    geo.disabled=true;status.textContent='Solicitando ubicación…';
    navigator.geolocation.getCurrentPosition(async p=>{
      try{const response=await fetch('/comprar',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({lat:p.coords.latitude,lng:p.coords.longitude})});if(!response.ok)throw Error();distances=new Map((await response.json()).map(d=>[d.slug,d]));status.textContent='Ubicación disponible. Distancias aproximadas.';refresh();}
      catch{status.textContent='No se pudo calcular la distancia. Busca por ciudad o código postal.';}finally{geo.disabled=false;}
    },()=>{geo.disabled=false;status.textContent='No se ha compartido la ubicación. Busca por ciudad o código postal.';},{timeout:10000,maximumAge:60000});
  });
  refresh();
}
}
initDirectory();document.addEventListener('pide-paga:workspace-changed',initDirectory);
`;
