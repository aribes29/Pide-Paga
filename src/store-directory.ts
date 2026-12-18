import type { Database } from './d1.js';
import { distanceKm, type Position } from './delivery-quote.js';
import { defaultStoreHours, type StoreHours } from './store-hours.js';
import { describeHours, readExceptions } from './store-hours-exceptions.js';

export const categories=['Cafeterías','Restaurantes','Heladerías','Pastelerías','Hamburgueserías','Kebab','Licores y bebidas','Fermentos','Ropa','Electrónica','Electrodomésticos','Otros'] as const;
export type StoreCategory=typeof categories[number];
export const validCategory=(value:string):value is StoreCategory=>(categories as readonly string[]).includes(value);
export const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]??c);
export const categoryOf=(slug:string,category:string|null,template?:string|null)=>category&&validCategory(category)?category:slug==='noctiva'?'Fermentos':slug==='brasa-y-barrio'?'Hamburgueserías':'Otros';
export const categoryOptions=(selected='')=>categories.map(c=>'<option'+(c===selected?' selected':'')+'>'+escape(c)+'</option>').join('');
type DirectoryRow={slug:string;name:string;directory_category:string|null;directory_locality:string|null;latitude:number|null;longitude:number|null;home_delivery:number|null;radius_km:number|null;hours_json:string|null;exceptions_json:string|null;template:string|null;cover:number;pickup:number};
export async function directoryRows(db:Database):Promise<DirectoryRow[]>{
  const {results}=await db.prepare(`SELECT s.slug,s.name,o.directory_category,o.directory_locality,o.latitude,o.longitude,o.home_delivery,o.radius_km,
    o.hours_json,o.exceptions_json,i.template,i.cover IS NOT NULL AS cover,
    EXISTS(SELECT 1 FROM delivery_points p WHERE p.store_slug=s.slug AND p.kind='pickup' AND p.active=1) AND COALESCE(o.pickup_enabled,1)=1 AS pickup
    FROM stores s LEFT JOIN store_operating_settings o ON o.store_slug=s.slug
    LEFT JOIN store_menu_imports i ON i.slug=s.slug WHERE s.platform_trashed_at IS NULL AND s.slug<>'pide-paga' ORDER BY s.name COLLATE NOCASE,s.slug`).bind().all<DirectoryRow>();
  return results;
}
export function publicDirectory(rows:readonly DirectoryRow[],now:number) {
  return rows.map(r=>{
    let status='Horario sin indicar';
    if(r.hours_json)try{
      const data=JSON.parse(r.hours_json) as Partial<StoreHours>;
      if(Object.keys(data).length){ const info=describeHours({...defaultStoreHours(),...data},readExceptions(r.exceptions_json),now);status=info.open?'Abierto':'Cerrado'; }
    }catch{/* Unknown schedule. */}
    return {slug:r.slug,name:r.name,category:categoryOf(r.slug,r.directory_category,r.template),locality:r.directory_locality??(r.slug==='noctiva'?'Reus':''),
      status,delivery:!!r.home_delivery,pickup:!!r.pickup,radius:r.radius_km,cover:r.slug==='noctiva'?'/comprar/noctiva/noche.webp':r.cover?'/comprar/'+encodeURIComponent(r.slug)+'/marca/cabecera':null};
  });
}
export type DirectoryCard=ReturnType<typeof publicDirectory>[number];
// Coordinates of internal logistics centres never go into the HTML or JSON.
export function directoryDistances(rows:readonly DirectoryRow[],position:Position){
  return rows.flatMap(r=>{
    if(r.latitude===null||r.longitude===null)return [];
    const km=distanceKm(position,{lat:r.latitude,lng:r.longitude});
    return [{slug:r.slug,km:Math.round(km*10)/10,searchRadius:[.5,1,2,5,10].find(radius=>km<=radius)??null,within:r.home_delivery===1&&r.radius_km!==null&&km<=r.radius_km}];
  });
}
export const directoryFilters=(customer:boolean)=>`<div class="directory-filters"><label>Buscar por nombre<input type="search" data-directory-query placeholder="Nombre de la tienda"></label>
  <label>Categoría<select data-directory-category><option value="">Todas</option>${categoryOptions()}</select></label>
  ${customer?'<label>Ciudad o código postal<input type="search" data-directory-locality placeholder="Ciudad o CP"></label><button type="button" class="directory-action" data-directory-geo>Usar mi ubicación</button><label class="directory-radius">Radio: <output data-directory-radius-output>0,5 km</output><input type="range" min="0" max="4" step="1" value="0" data-directory-radius aria-label="Radio de búsqueda"><span>0,5 · 1 · 2 · 5 · 10 km</span></label><p data-directory-geo-status aria-live="polite">Puedes buscar sin compartir tu ubicación.</p>':''}</div>`;
export function directoryCard(s:DirectoryCard,customer:boolean){
  const href=(customer?'/comprar/':'/tiendas/')+encodeURIComponent(s.slug);
  return `<li class="directory-card" data-directory-store="${escape(s.slug)}" data-name="${escape(s.name)}" data-category="${escape(s.category)}" data-locality="${escape(s.locality)}">
  ${customer&&s.cover?`<img class="directory-cover" src="${escape(s.cover)}" alt="" loading="lazy">`:''}
  <div class="directory-info"><strong>${escape(s.name)}</strong><small>${escape(s.category)}${s.locality?' · '+escape(s.locality):''}</small><small>${s.status}${s.delivery?' · Domicilio':''}${s.pickup?' · Recogida':''}</small><small data-distance></small>${!customer&&s.delivery&&s.radius!==null?`<small>Radio de reparto: ${s.radius} km</small>`:''}</div>
  <a class="google-link directory-action" href="${href}" aria-label="${customer?'Ver tienda':'Entrar en'} ${escape(s.name)}">${customer?'Ver tienda':'Entrar'}</a></li>`;
}
export const directoryScript=`
function initDirectory(){
for(const root of document.querySelectorAll('[data-directory]:not([data-directory-ready])')){
  root.dataset.directoryReady='';
  const cards=[...root.querySelectorAll('[data-directory-store]')],list=root.querySelector('.directory-list'),query=root.querySelector('[data-directory-query]'),category=root.querySelector('[data-directory-category]'),locality=root.querySelector('[data-directory-locality]'),radius=root.querySelector('[data-directory-radius]'),out=root.querySelector('[data-directory-radius-output]'),notice=root.querySelector('[data-directory-notice]'),pages=root.querySelector('[data-directory-pages]');
  const choices=[.5,1,2,5,10],fmt=n=>n.toLocaleString('es-ES',{maximumFractionDigits:1}),normalize=s=>s.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().trim();
  let distances=null,page=1;
  function refresh(){
    let result=cards.filter(c=>normalize(c.dataset.name).includes(normalize(query?.value||''))&&(!category?.value||category.value===c.dataset.category)&&(!locality?.value||normalize(c.dataset.locality).includes(normalize(locality.value))));
    notice.textContent='';
    if(radius&&out)out.textContent=fmt(choices[Number(radius.value)])+' km';
    if(distances){
      const limit=choices[Number(radius.value)],known=result.filter(c=>distances.has(c.dataset.directoryStore)).sort((a,b)=>distances.get(a.dataset.directoryStore).km-distances.get(b.dataset.directoryStore).km);
      const near=known.filter(c=>distances.get(c.dataset.directoryStore).searchRadius!==null&&distances.get(c.dataset.directoryStore).searchRadius<=limit);
      const covered=known.filter(c=>distances.get(c.dataset.directoryStore).within&&!near.includes(c));
      const unknown=result.filter(c=>!distances.has(c.dataset.directoryStore));
      if(!near.length&&known.length)notice.textContent='No hay tiendas a '+fmt(limit)+' km; se muestra la más cercana y las que ofrecen reparto hasta tu ubicación.';
      result=[...new Set([...near,...(!near.length?known.slice(0,1):[]),...covered,...unknown])];
      for(const c of cards){const d=distances.get(c.dataset.directoryStore);c.querySelector('[data-distance]').textContent=d?'≈ '+fmt(d.km)+' km'+(d.within?' · Reparto disponible':''):'Distancia no disponible';}
    }
    const total=pages?Math.max(1,Math.ceil(result.length/8)):1;page=Math.min(page,total);
    const visible=pages?result.slice((page-1)*8,page*8):result;
    cards.forEach(c=>c.hidden=true);visible.forEach(c=>{c.hidden=false;list.append(c);});
    if(!result.length)notice.textContent='No hay tiendas que coincidan.';
    if(pages){
      pages.replaceChildren();
      const button=(label,n,disabled=false,current=false)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=disabled;if(current)b.setAttribute('aria-current','page');b.addEventListener('click',()=>{page=n;refresh()});pages.append(b);};
      button('Anterior',page-1,page===1);
      for(let n=Math.max(1,page-2);n<=Math.min(total,page+2);n++)button(String(n),n,false,n===page);
      button('Siguiente',page+1,page===total);
    }
  }
  for(const field of [query,category,locality,radius])field?.addEventListener('input',()=>{page=1;refresh()});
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
