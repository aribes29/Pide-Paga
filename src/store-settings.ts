import type { Database } from './d1.js';
import { defaultStoreHours, parseStoreHours, renderStoreHours } from './store-hours.js';
import type { StoreHours } from './store-hours.js';

type Scope = {slug:string;tokenHash:string;now:number};
export type Settings = {address:string;latitude:number|null;longitude:number|null;home_delivery:0|1;radius_km:number;hours:StoreHours};
type Row = Omit<Settings,'hours'> & {hours_json:string};
const blank=():Settings=>({address:'',latitude:null,longitude:null,home_delivery:0,radius_km:3,hours:defaultStoreHours()});
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]??c);

export async function loadStoreSettings(db:Database,slug:string):Promise<Settings> {
  const row=await db.prepare('SELECT address,latitude,longitude,home_delivery,radius_km,hours_json FROM store_operating_settings WHERE store_slug=?').bind(slug).first<Row>();
  if(!row)return blank();
  const {hours_json,...columns}=row;
  return {...columns,hours:{...defaultStoreHours(),...JSON.parse(hours_json) as Partial<StoreHours>}};
}
export function parseStoreSettings(form:URLSearchParams):{data:Settings;error?:string}{
  const badDuplicates=['address','latitude','longitude','home_delivery','radius_km'].some(k=>form.getAll(k).length>1);
  const decimal=(s:string,limit:number)=>/^-?\d{1,3}(?:[.,]\d{1,8})?$/.test(s)?(Math.abs(Number(s.replace(',','.')))<=limit?Number(s.replace(',','.')):null):null;
  const address=(form.get('address')??'').trim();
  const inputLat=(form.get('latitude')??'').trim(),inputLng=(form.get('longitude')??'').trim();
  const latitude=decimal(inputLat,90),longitude=decimal(inputLng,180);
  const check=form.get('home_delivery');
  const radiusText=form.get('radius_km')??'3';
  const radius=Number(radiusText),validRadius=/^\d{1,2}$/.test(radiusText)&&radius>=1&&radius<=30;
  const parsedHours=parseStoreHours(form);
  const data:Settings={address:address.slice(0,240),latitude,longitude,home_delivery:check==='1'?1:0,radius_km:validRadius?radius:3,
    hours:parsedHours.ok?parsedHours.hours:readHoursDraft(form)};
  if(badDuplicates||check!==null&&check!=='1')return {data,error:'No se pudieron leer los ajustes.'};
  if(address.length>240)return {data,error:'La dirección admite hasta 240 caracteres.'};
  if((inputLat||inputLng)&&(latitude===null||longitude===null))return {data,error:'Introduce una latitud y una longitud válidas.'};
  if(data.home_delivery&&(!address||latitude===null||longitude===null))return {data,error:'Para activar el reparto, indica la dirección y sitúa la tienda en el mapa o introduce sus coordenadas.'};
  if(!validRadius)return {data,error:'El radio debe estar entre 1 y 30 km.'};
  if(!parsedHours.ok)return {data,error:parsedHours.error};
  return {data};
}
function readHoursDraft(form:URLSearchParams):StoreHours {
  const data={...defaultStoreHours()};
  for(const day of Object.keys(data) as (keyof StoreHours)[]){
    const key='hours_'+day;
    const slot=(part:string)=>({start:form.get(key+'_'+part+'_start')??'',end:form.get(key+'_'+part+'_end')??''});
    data[day]={closed:form.get(key+'_mode')!=='open',first:slot('first'),second:slot('second')};
  }
  return data;
}
export async function saveStoreSettings(db:Database,scope:Scope,s:Settings):Promise<boolean>{
  const {slug,tokenHash,now}=scope;
  return await db.prepare(`INSERT INTO store_operating_settings(store_slug,address,latitude,longitude,home_delivery,radius_km,hours_json)
    SELECT ?,?,?,?,?,?,? WHERE EXISTS (
      SELECT 1 FROM merchant_account_sessions a JOIN store_memberships m ON m.google_subject=a.google_subject
      WHERE m.store_slug=? AND m.access_role='owner' AND a.token_hash=? AND a.idle>? AND a.absolute>?
    ) ON CONFLICT(store_slug) DO UPDATE SET address=excluded.address,latitude=excluded.latitude,longitude=excluded.longitude,
    home_delivery=excluded.home_delivery,radius_km=excluded.radius_km,hours_json=excluded.hours_json RETURNING store_slug`)
    .bind(slug,s.address,s.latitude,s.longitude,s.home_delivery,s.radius_km,JSON.stringify(s.hours),slug,tokenHash,now,now)
    .first<{store_slug:string}>() !== null;
}

export const mapsBrowserKey=(key:string|undefined)=>/^[a-zA-Z0-9_-]{20,128}$/.test(key?.trim()??'')?key!.trim():null;
export function storeSettingsForm(base:string,data:Settings,mapEnabled:boolean,feedback?:{error:string}|{saved:true}):string {
  const {address,latitude,longitude,home_delivery:enabled,radius_km:radius,hours}=data;
  const mapQuery=latitude!==null&&longitude!==null?latitude+','+longitude:address.trim();
  const googleHref='https://www.google.com/maps/search/?'+new URLSearchParams({api:'1',query:mapQuery||'Reus'});
  const notice=feedback?'error' in feedback
    ?`<p class="notice error" role="alert" tabindex="-1">${escape(feedback.error)}</p>`
    :'<p class="notice success" role="status" data-notice-query="guardado">Ajustes guardados.</p>':'';
  return `<section class="merchant-settings store-operating" aria-labelledby="operating-heading">
  <h2 id="operating-heading">Ubicación, reparto y horario</h2>
  <form method="post" action="${escape(base+'/ajustes')}" data-store-settings>${notice}
    <label class="store-address">Dirección <input type="text" name="address" maxlength="240" autocomplete="street-address" value="${escape(address)}" placeholder="Calle, número, código postal y localidad"></label>
    <div class="store-location-options">
      <label class="store-delivery-switch"><input type="checkbox" name="home_delivery" value="1"${enabled?' checked':''}> Reparto a domicilio</label>
      <div class="store-radius"><label for="store-radius">Radio de reparto</label><output for="store-radius">${radius} km</output>
        <input id="store-radius" name="radius_km" type="range" min="1" max="30" step="1" value="${radius}">
        <small>En línea recta desde la tienda, no por carretera.</small>
      </div>
    </div>
    <div class="store-map-tools">
      ${mapEnabled?'<button type="button" data-load-store-map>Cargar Google Maps</button><small>Al cargar el mapa, Google recibe la ubicación que se muestra. Toca el mapa para situar la tienda.</small>':'<small>El mapa interactivo aún no está configurado. Puedes indicar las coordenadas manualmente.</small>'}
      <a data-store-map-link href="${escape(googleHref)}" target="_blank" rel="noopener noreferrer">Abrir en Google Maps</a>
    </div>
    <div class="store-map-stage">
      <figure class="store-map-schematic" data-map-schematic>
        <svg viewBox="0 0 300 180" role="img" aria-label="Esquema de cobertura sin mapa de calles">
          <path d="M0 30H300M0 60H300M0 90H300M0 120H300M0 150H300M30 0V180M60 0V180M90 0V180M120 0V180M150 0V180M180 0V180M210 0V180M240 0V180M270 0V180" class="store-map-grid"/>
          <circle class="store-map-radius" cx="150" cy="90" r="${Math.max(3,radius*2.6)}"/><circle class="store-map-point" cx="150" cy="90" r="5"/>
        </svg><figcaption>Esquema del radio · vista orientativa sin calles</figcaption>
      </figure>
    </div>
    ${mapEnabled?'<p class="store-map-feedback" data-store-map-feedback role="status" data-inline-only></p>':''}
    <div class="store-coordinates">
      <label>Latitud <input type="text" inputmode="decimal" maxlength="14" name="latitude" value="${latitude??''}" placeholder="41,1498"></label>
      <label>Longitud <input type="text" inputmode="decimal" maxlength="14" name="longitude" value="${longitude??''}" placeholder="1,1055"></label>
    </div>
    ${renderStoreHours(hours)}
    <button class="store-settings-save" type="submit">Guardar ajustes</button>
  </form></section>`;
}
export const settingsCss=`
.store-operating{margin-block:14px;padding:clamp(12px,2.4vw,25px);border:1px solid var(--line,#d5ddd6);border-radius:16px;background:var(--surface,#fff)}
.store-operating h2{margin:0 0 .65rem}
.store-operating [data-store-settings]{display:grid;gap:12px}
.store-operating label{display:grid;gap:4px}
.store-operating :is(input:not([type=checkbox],[type=range]),select){width:100%;max-width:none;min-height:44px;background:var(--surface,#fff);color:var(--ink,#172321);border:1px solid var(--line,#b8c5bb);border-radius:8px;padding:.32rem .55rem;font:inherit}
.store-operating :is(fieldset,figure){margin:0;min-width:0}
.store-operating input[type=checkbox]{height:1.2rem;width:1.2rem;accent-color:var(--accent,#155a48)}
.store-operating .store-delivery-switch{display:flex;align-items:center;gap:8px;min-height:44px}
.store-operating .store-radius{display:grid;grid-template-columns:1fr auto;gap:6px;max-width:32rem}
.store-operating .store-radius input,.store-operating .store-radius small{grid-column:1/-1}
.store-operating .store-radius input{width:100%;accent-color:var(--accent,#155a48)}
.store-operating form:not(:has([name=home_delivery]:checked)) :is(.store-radius,.store-map-radius){display:none}
.store-operating .store-map-tools{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.store-operating .store-map-tools small{flex:1;min-width:min(100%,14rem)}
.store-map-stage :is(iframe,svg){display:block;width:100%;height:clamp(220px,32vw,370px);border:1px solid var(--line,#b8c5bb);border-radius:12px}
.store-map-stage{position:relative}
@media(min-width:800px){
  .store-operating .store-map-stage{width:50%}
  .store-operating .store-map-stage :is(iframe,svg){height:clamp(220px,19vw,270px)}
}
.store-map-stage iframe[data-map-loading]{position:absolute;inset:0 auto auto 0;visibility:hidden;pointer-events:none}
.store-map-feedback{min-block-size:1.4em;margin:-.35rem 0 0;font-size:.86rem;color:var(--muted,#526157)}
.store-map-schematic svg{background:var(--soft,#edf5ef)}
.store-map-grid{fill:none;stroke:var(--muted,#526157);opacity:.28;stroke-width:.7}
.store-map-radius{fill:#4a89e743;stroke:#2776cd;stroke-width:1.25}
.store-map-point{fill:var(--accent,#155a48);stroke:var(--surface,#fff);stroke-width:1.5}
.store-map-schematic figcaption{font-size:.82rem;padding:.3rem 0;color:var(--muted,#526157)}
.store-coordinates{display:grid;grid-template-columns:repeat(2,minmax(0,10rem));gap:8px}
.store-hours{border:1px solid var(--line,#b8c5bb);border-radius:12px;padding:8px 12px}
.store-hours p{margin:0 0 8px;font-size:.86rem}
.store-hours [hidden]{display:none!important}
.store-hours-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px}
.store-hours-day{border:0;border-top:1px solid var(--line,#b8c5bb);padding:6px 0}
.store-hours-day legend{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.store-hours-head{display:grid;grid-template-columns:7rem 7rem minmax(0,1fr);align-items:center;gap:8px}
.store-hours-day-name{font-weight:650}
.store-operating .store-hours-switch{display:inline-flex;align-items:center;gap:6px;min-height:44px}
.store-operating .store-hours-switch input{appearance:none;box-sizing:border-box;position:relative;flex:none;width:2.25rem;height:1.3rem;margin:0;border-radius:20px;border:1px solid currentColor;background:var(--surface,#fff);color:var(--ink,#172321)}
.store-hours-switch input::before{content:'';position:absolute;inset:.19rem auto .19rem .19rem;aspect-ratio:1;border-radius:50%;background:currentColor}
.store-hours-switch input:checked{background:var(--accent,#155a48);color:#fff;border-color:var(--accent,#155a48)}
.store-hours-switch input:checked::before{left:auto;right:.19rem}
.store-hours-summary,.store-hours-tools [role=status]{font-size:.875rem}
.store-hours-ranges{display:flex;align-items:end;gap:8px;flex-wrap:wrap}
.store-hours-slot{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;min-width:0}
.store-hours-day:has(option[value=closed]:checked) .store-hours-ranges{display:none}
.store-hours-ranges button,.store-hours-tools button{min-height:44px}
.store-settings-save{justify-self:start}
@media(max-width:680px){
  .store-hours-head{grid-template-columns:minmax(0,1fr) auto;gap:4px 8px}
  .store-hours-summary{grid-column:1/-1}
  .store-hours-ranges{display:grid;grid-template-columns:minmax(0,1fr)}
  .store-hours-slot{grid-template-columns:repeat(2,minmax(0,1fr))}
  .store-hours-ranges button{justify-self:start}
  .store-coordinates{grid-template-columns:repeat(2,minmax(0,1fr))}
}
`;
