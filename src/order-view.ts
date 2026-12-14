import { backLink } from './back-link.js';
import { brasaSlug } from './brasa.js';
import { labelPoint, merchantNewPointUrl, merchantPointsUrl } from './delivery-paths.js';
import type { Order } from './adapters/d1-orders.js';
import { d1Orders, orderIdPattern } from './adapters/d1-orders.js';
import type { Database } from './d1.js';
import { merchantNoctivaPage, merchantBrasaPage } from './showcase.js';

const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]??c);
const euro=new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'});
const date=new Intl.DateTimeFormat('es-ES',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Madrid'});
export const money=(cents:number)=>euro.format(cents/100);
export const orderRef=(id:string)=>id.slice(0,8).toUpperCase();
export const merchantOrderPath=new RegExp('^/tiendas/([a-z0-9]+(?:-[a-z0-9]+)*)/pedidos(?:/('+orderIdPattern+'))?$');
export const merchantOrderStatusPath=/^\/tiendas\/([a-z0-9]+(?:-[a-z0-9]+)*)\/pedidos\/estado$/;
type Scope={slug:string;tokenHash:string;now:number};
const deliveryLabel=(o:Order):string|null=>o.delivery_point_kind&&o.delivery_point_code
  ?labelPoint({kind:o.delivery_point_kind,code:o.delivery_point_code,name:o.delivery_point_name}):null;
export async function orderStatus(req:Request,db:Database,scope:Scope) {
  const {searchParams}=new URL(req.url),repo=d1Orders(db);
  const count=(await repo.count(scope))?.count??0;
  if(searchParams.get('lista')!=='1'||searchParams.get('desde')===String(count))return {count};
  const {orders,next}=await repo.list(scope,1);
  return {count,next,orders:orders.map(o=>({id:o.id,reference:orderRef(o.id),date:date.format(o.created_at),
    iso:new Date(o.created_at).toISOString(),total:money(o.total_cents),delivery:deliveryLabel(o)}))};
}
const bell='<span class="order-bell" aria-hidden="true"><span class="order-bell-emoji">🔔</span><svg class="order-bell-slash" viewBox="0 0 24 24" fill="none" stroke-linecap="round" aria-hidden="true" focusable="false"><path class="order-bell-knockout" d="m3 3 18 18"/><path class="order-bell-red-line" d="m3 3 18 18"/></svg></span>';
function liveOrderTools(base:string,count:number,{refreshList=false,settings=false,compact=false}={}) {
  const notice='<p data-order-notice role="status" aria-live="polite"></p>';
  const controls=!settings?'':compact?`<div class="order-audio-row">
    <button class="order-audio-toggle" type="button" data-order-sound data-bell-state="off" aria-label="Avisos, sonido desactivado" aria-pressed="false" aria-controls="order-inline-volume">${bell}<span>Avisos</span></button>
    <div class="order-inline-volume" id="order-inline-volume" data-inline-volume hidden><label class="sr-only" for="order-volume">Volumen de avisos</label><input id="order-volume" data-order-volume type="range" min="0" max="100" step="5" value="75"></div>
  </div>`:`<details><summary>Avisos de pedidos</summary>
    <div class="order-settings">
    <p><label>Volumen <input data-order-volume type="range" min="0" max="100" step="5" value="75"></label></p>
    <div class="orders-sound-actions"><button type="button" data-order-sound>Activar y probar sonido</button>
    <button type="button" data-order-preview hidden>Probar sonido</button></div>
    <small data-audio-status>El aviso visual funciona aunque el sonido esté desactivado.</small>
    </div></details>`;
  return `<aside class="orders-live${compact?' orders-live-compact':''}${settings?'':' orders-live-passive'}" data-live-orders="${base}/pedidos/estado" data-count="${count}" data-list="${refreshList?'1':'0'}" hidden${settings?' aria-label="Avisos de pedidos"':''}>
    ${compact?controls+notice:notice+controls}</aside><script type="module" src="/pedidos-en-directo.js"></script>`;
}

const meta=(o:Order)=>`<time datetime="${new Date(o.created_at).toISOString()}">${date.format(o.created_at)}</time>`;
function screen(title:string,body:string,slug:string) {
  if(slug==='noctiva')return merchantNoctivaPage(title,body);
  if(slug===brasaSlug)return merchantBrasaPage(title,body);
  return `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)} · Pide-Paga</title>
  <link rel="stylesheet" href="/comercio-productos.css"><body><main><h1>${escape(title)}</h1>${body}</main></body></html>`;
}
export function merchantOrderLink(slug:string,count:number) {
  const base='/tiendas/'+encodeURIComponent(slug);
  if(slug==='noctiva'||slug===brasaSlug)return `<div class="merchant-ops">${liveOrderTools(base,count,{settings:true,compact:true})}</div><nav class="merchant-shortcuts" aria-label="Accesos de tienda">
      <div class="merchant-shortcut-row" role="group" aria-labelledby="merchant-consult-label">
        <h2 id="merchant-consult-label">Consulta:</h2>
        <a class="merchant-shortcut" href="${base}/pedidos" aria-label="Lista de pedidos" aria-describedby="merchant-order-count"><span>Pedidos</span><strong id="merchant-order-count" data-live-count>${count}</strong></a>
        <a class="merchant-shortcut" href="${merchantPointsUrl(slug)}" aria-label="Lista de puntos de entrega">Puntos de entrega</a>
      </div>
      <div class="merchant-shortcut-row merchant-shortcut-add" role="group" aria-labelledby="merchant-add-label">
        <h2 id="merchant-add-label">Añadir:</h2>
        <a class="merchant-shortcut" href="${base}/productos/nuevo" aria-label="Añadir producto">+ Producto</a>
        <a class="merchant-shortcut" href="${merchantNewPointUrl(slug)}" aria-label="Añadir punto de entrega">+ Punto Entrega</a>
      </div>
    </nav>`;
  return `<p><a class="new-product" href="${base}/pedidos">Número de pedidos: <span data-live-count>${count}</span></a></p>${liveOrderTools(base,count,{settings:true})}`;
}
export async function merchantOrderPage(req:Request,db:Database,scope:Scope,name:string,id?:string) {
  const base='/tiendas/'+encodeURIComponent(scope.slug),repo=d1Orders(db);
  if(id) {
    const [detail,count]=await Promise.all([repo.detail(scope,id),repo.count(scope)]);
    if(!detail)return null;
    return screen('Pedido '+orderRef(id),`${liveOrderTools(base,count?.count??0)}<section class="inventory" aria-label="Resumen del pedido"><p>${escape(name)} · ${meta(detail)}</p><p>Pedido de prueba. Sin pago registrado.</p>
    ${deliveryLabel(detail)?`<p><strong>${escape(deliveryLabel(detail)!)}</strong>${detail.delivery_point_address?' · '+escape(detail.delivery_point_address):''}</p>`:''}
    <ul class="inventory-list">${detail.lines.map(l=>`<li><span><strong>${escape(l.name)}</strong><br>${l.extras_label?`<small>Extras: ${escape(l.extras_label)}</small><br>`:''}${l.units} × ${money(l.unit_cents)}</span>
    <strong>${money(l.units*l.unit_cents)}</strong></li>`).join('')}</ul>
    <p class="cart-total"><span>Total</span><strong>${money(detail.total_cents)}</strong></p></section>
    ${backLink(base+'/pedidos','Volver a pedidos')}`,scope.slug);
  }
  const input=new URL(req.url).searchParams.get('pagina')??'';
  const page=/^[1-9][0-9]{0,3}$/.test(input)?Number(input):1;
  const [{orders,next},count]=await Promise.all([repo.list(scope,page),repo.count(scope)]);
  return screen('Pedidos de '+name,`${liveOrderTools(base,count?.count??0,{refreshList:page===1})}
    <section class="inventory" aria-label="Lista de pedidos">
    <ul class="inventory-list"${page===1?' data-live-order-list':''}${orders.length?'':' hidden'}>${orders.map(o=>`<li data-order-id="${o.id}"><span>
    <a href="${base}/pedidos/${o.id}">Pedido ${orderRef(o.id)}</a><br>${meta(o)}${deliveryLabel(o)?`<br><small>${escape(deliveryLabel(o)!)}</small>`:''}</span><strong>${money(o.total_cents)}</strong></li>`).join('')}</ul>
    <p data-live-empty${orders.length?' hidden':''}>Todavía no hay pedidos.</p>
    <nav class="catalog-pages" aria-label="Páginas de pedidos"${page===1&&!next?' hidden':''} data-live-pagination>
      ${page>1?`<a href="${base}/pedidos?pagina=${page-1}">Anterior</a>`:''}
      ${page===1||next?`<a href="${base}/pedidos?pagina=${page+1}"${!next?' hidden':''} data-live-next>Siguiente</a>`:''}</nav>
    </section>${backLink(base,'Volver a '+name)}`,scope.slug);
}
