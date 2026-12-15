import { customerExtraPhotoPath, extraPhoto, extraPhotoResponse, extraPlaceholder } from './store-extras.js';
import { noticeAssets } from './platform-notices.js';
import { faviconLink } from './brand.js';
import { backLink } from './back-link.js';
import { d1Orders, validOrderId, orderIdPattern, type Order } from './adapters/d1-orders.js';
import { d1DeliveryPoints, type DeliveryPoint } from './adapters/d1-delivery-points.js';
import { labelPoint } from './delivery-paths.js';
import { money, orderRef } from './order-view.js';
import { customerCss } from './customer-style.js';
import { brasaSlug } from './brasa.js';
import { commerceCover, commerceHeader } from './commerce-frame.js';
import { dayImage, nightImage, showcaseScript } from './showcase-assets.js';
import { customerCatalog } from './adapters/d1-customer-catalog.js';
import type { CustomerDetail, CustomerExtra, CustomerProduct, CustomerStore } from './adapters/d1-customer-catalog.js';
import type { Database } from './d1.js';
import { parseStockUnits } from './application/inventory.js';
import { readBody } from './read-body.js';

type Reply=(body:BodyInit|null,status?:number,headers?:Record<string,string>)=>Response;
const html={'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'same-origin'};
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]??c);
const amount=new Intl.NumberFormat('es-ES',{maximumFractionDigits:3});
const storeUrl=(slug:string)=>'/comprar/'+encodeURIComponent(slug);
const itemUrl=(base:string,item:CustomerProduct)=>base+'/productos/'+encodeURIComponent(item.id);
const withPoint=(href:string,point:DeliveryPoint|null)=>{
  if(!point)return href;
  const [path,fragment]=href.split('#',2);
  return path+(path.includes('?')?'&':'?')+'punto='+encodeURIComponent(point.id)+(fragment?'#'+fragment:'');
};
const pointBanner=(p:DeliveryPoint|null)=>p?`<p class="notice client-delivery"><strong>${escape(labelPoint(p))}</strong>${p.address?' · '+escape(p.address):''}</p>`:'';
type DeliveryContext={point:DeliveryPoint|null;pickup:readonly DeliveryPoint[];home:boolean;homeAddress?:string;addressError?:boolean};

const identifier=orderIdPattern;
const itemPath=new RegExp('^/comprar/([a-z0-9]+(?:-[a-z0-9]+)*)/productos/('+identifier+')(?:/(foto|anadir|quitar))?$');
const checkoutPath=/^\/comprar\/([a-z0-9]+(?:-[a-z0-9]+)*)\/realizar-pedido$/;
const shopPath=/^\/comprar\/([a-z0-9]+(?:-[a-z0-9]+)*)$/;
const logout='<form class="compact-form" action="/cliente/salir" method="post"><button type="submit">Cerrar sesión</button></form>';
type ScreenOptions={store?:CustomerStore; hero?:boolean; dock?:string};
const cover=(store:CustomerStore,main:boolean)=>store.slug==='noctiva'
  ?commerceCover(store.name,'TIENDA · REUS',main,'/comprar/noctiva','Yocool · Fermentos lácteos artesanos')
  :store.slug===brasaSlug?commerceCover(store.name,'RESTAURANTE DE PRUEBA',main,undefined,main?'Elige, personaliza y pide sin salir de la carta.':undefined,'brasa')
    :commerceCover(store.name,'TIENDA · PIDE-PAGA',main);
// Keep each HTML version paired with its own stylesheet after deployments.
const customerStyleRevision=(()=>{
  let hash=2166136261;
  for(let i=0;i<customerCss.length;i++)hash=Math.imul(hash^customerCss.charCodeAt(i),16777619);
  return (hash>>>0).toString(16);
})();
const screen=(title:string,body:string,{store,hero=false,dock=''}:ScreenOptions={})=>{
  const branded=store?.slug==='noctiva';
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="color-scheme" content="${branded?'dark':'only light'}"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${escape(title)} · Pide-Paga</title>${faviconLink}${noticeAssets}
  <link rel="stylesheet" href="/comercio-productos.css"><link rel="stylesheet" href="/carta-cliente.css?v=${customerStyleRevision}"><script type="module" src="/carta-cliente.js"></script>${store?'<script type="module" src="/espacio-dinamico.js"></script>':''}${branded?'<script type="module" src="/comprar/noctiva/portada.js"></script>':''}</head>
  <body class="customer-ui commerce-ui${branded?' customer-noctiva noctiva-ui':store?.slug===brasaSlug?' brasa-ui':''}"><a class="client-skip" href="#client-main">Saltar al contenido</a>
  ${commerceHeader('cliente','/comprar',branded,store?cover(store,hero):'')}
  <main class="client-shell" id="client-main" ${store?`data-workspace="${storeUrl(store.slug)}"`:''} tabindex="-1">${!store?`<h1>${escape(title)}</h1>`:''}${body}</main>${dock}</body></html>`;
};
function listStores(stores:CustomerStore[]) {
  return screen('Tiendas',stores.length?`<ul class="customer-stores">${stores.map(s=>`<li><a class="action-link" href="${storeUrl(s.slug)}">${escape(s.name)}</a></li>`).join('')}</ul><div class="client-utility">${logout}</div>`:'<p>Aún no hay tiendas disponibles.</p><div class="client-utility">'+logout+'</div>');
}
const categoryUrl=(base:string,category:string|null,page=1)=>{
  const q=new URLSearchParams();
  if(category!==null)q.set('categoria',category);
  if(page>1)q.set('pagina',String(page));
  return base+(q.size?'?'+q.toString():'')+'#customer-products';
};
const cartIcon='<svg class="client-cart-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M2 3h3l3 13h11l3-10H6M9 10h11M13 6l1 10M17 6l-1 10"/><circle cx="9.5" cy="20" r="1.3"/><circle cx="18" cy="20" r="1.3"/></svg>';
const stepIcon=(up:boolean)=>`<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path fill="currentColor" d="${up?'M2.5 10.5 8 5l5.5 5.5z':'M2.5 5.5 8 11l5.5-5.5z'}"/></svg>`;
function catalog(base:string,products:CustomerProduct[],page:number,next:boolean,categories:readonly string[],category:string|null,point:DeliveryPoint|null) {
  const quick=(item:CustomerProduct)=>`<div class="client-quick">${item.sale_units>0?base===storeUrl(brasaSlug)&&item.has_extras?
    `<a class="brasa-personalize" href="${escape(withPoint(itemUrl(base,item),point))}" aria-label="Personalizar ${escape(item.name)}">Personalizar</a>`:`<form class="compact-form" action="${escape(withPoint(itemUrl(base,item)+'/anadir',point))}" method="post" data-quick-add>
    <input type="hidden" name="quantity" value="1"><input type="hidden" name="quick" value="1">
    ${category===null?'':`<input type="hidden" name="categoria" value="${escape(category)}">`}<input type="hidden" name="pagina" value="${page}">
    <button type="submit" aria-label="Añadir ${escape(item.name)}">Añadir ${cartIcon}</button></form>`:'<span class="client-sold-out">Agotado</span>'}</div>`;
  const tiles=products.map(item=>`<li><a href="${escape(withPoint(itemUrl(base,item),point))}" aria-label="${escape(item.name)}" aria-describedby="price-${item.id}">${item.has_photo
    ?`<img src="${itemUrl(base,item)}/foto" alt="" width="360" height="270" loading="lazy" decoding="async">`
    :'<span class="catalog-no-photo" aria-hidden="true"><svg viewBox="0 0 56 56" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M13 21h30l-3 25H16zM22 24V16a6 6 0 0 1 12 0v8"/><path d="M22 35h12"/></svg></span>'}<span class="catalog-caption"><strong>${escape(item.name)}</strong><span class="catalog-price" id="price-${item.id}">${money(item.price_cents)}</span><span class="client-description">${escape(item.description)}</span></span></a>${quick(item)}</li>`).join('');
  const categoryNav=categories.length?`<nav class="client-categories" aria-label="Categorías de productos">${[null,...categories].map(label=>`<a href="${escape(withPoint(categoryUrl(base,label),point))}"${category===label?' aria-current="true"':''}>${label===null?'Todo':escape(label)}</a>`).join('')}</nav>`:'';
  return `<div class="client-layout">${categoryNav}<section aria-labelledby="customer-products">
  <header class="client-section-head"><div><p class="client-eyebrow">HAZLO A TU GUSTO</p><h2 id="customer-products" tabindex="-1">${category?escape(category):'La carta'}</h2></div><p class="muted">${products.length} ${products.length===1?'opción':'opciones'}</p></header>
  ${tiles?`<ul class="catalog-grid">${tiles}</ul>`:'<p class="client-empty">No hay productos a la venta en esta página.</p>'}
  ${page>1||next?`<nav class="catalog-pages" aria-label="Páginas de productos">${page>1?`<a href="${escape(withPoint(categoryUrl(base,category,page-1),point))}">Anterior</a>`:''}${next?`<a href="${escape(withPoint(categoryUrl(base,category,page+1),point))}">Siguiente</a>`:''}</nav>`:''}</section></div>`;
}
type Extra=CustomerExtra;
type Cart=Awaited<ReturnType<ReturnType<typeof customerCatalog>['cart']>>;
const safePage=(raw:string|null)=>raw!==null&&/^[1-9][0-9]{0,3}$/.test(raw)?Number(raw):1;
const countLabel=(cart:Cart)=>{const n=cart.reduce((sum,row)=>sum+row.units,0);return `${n} ${n===1?'artículo':'artículos'}`;};
const cartTotal=(cart:Cart)=>cart.reduce((sum,row)=>sum+(row.available?row.units*row.price_cents:0),0);
const checkoutUrl=(base:string,category:string|null,page:number,removed=false)=>{
  const q=new URLSearchParams({ver:'pedido'});
  if(removed)q.set('quitado','1');
  if(category!==null)q.set('categoria',category);
  if(page>1)q.set('pagina',String(page));
  return base+'?'+q.toString()+'#customer-cart';
};
const dockTotal=(cart:Cart)=>cart.some(row=>!row.available)?'Por revisar':money(cartTotal(cart));
const cartDock=(href:string,cart:Cart)=>`<footer class="client-dock" aria-label="Navegación y pedido"><div class="client-dock-inner">
  ${backLink('/comprar','Volver a tiendas')}
  <strong data-cart-count>${countLabel(cart)}</strong>
  <a class="client-order-link" data-open-cart aria-haspopup="dialog" href="${escape(href)}"><span>Ver pedido:</span> <strong data-cart-total>${dockTotal(cart)}</strong> ${cartIcon}</a>
  ${logout}
  </div></footer>`;
const orderNotice=(receipt:Order)=>`<p class="notice success" role="status" data-order-receipt data-notice-only data-notice-query="pedido">Pedido de prueba ${orderRef(receipt.id)} recibido. No se ha realizado ningún cobro.${receipt.home_delivery_address?` <strong>A domicilio</strong> · ${escape(receipt.home_delivery_address)}. Entrega sujeta a confirmación de la tienda.`:receipt.delivery_point_kind&&receipt.delivery_point_code?` <strong>${escape(labelPoint({kind:receipt.delivery_point_kind,code:receipt.delivery_point_code,name:receipt.delivery_point_name}))}</strong>${receipt.delivery_point_address?' · '+escape(receipt.delivery_point_address):''}.`:''}</p>`;
function cartContents(base:string,cart:Cart,{point,pickup,home,homeAddress,addressError}:DeliveryContext,error?:string,removed=false){
  const shortages=cart.filter(row=>!row.available);
  const total=cartTotal(cart);
  const lines=cart.map(row=>{
    const name=escape(row.name??'Producto ya no disponible');
    return `<li><div class="cart-line-info"><strong>${name}</strong><br>${row.units} ${row.units===1?'unidad':'unidades'}
      ${row.extras_label?`<small>${escape(row.extras_label)}</small>`:''}</div>
      <div class="cart-line-actions"><strong class="cart-line-price">${row.available?money(row.units*row.price_cents):row.sale_units===0?'Agotado':row.units>row.sale_units?'Quedan '+row.sale_units:'Revisar'}</strong>
      <form class="compact-form" action="${escape(withPoint(base+'/productos/'+encodeURIComponent(row.id)+'/quitar',point))}" method="post"><input type="hidden" name="variant" value="${escape(row.variant)}"><button class="remove-line" type="submit" aria-label="Quitar ${name} del carrito" title="Quitar del carrito"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 6h18M9 6V3h6v3m4 0-1 15H6L5 6m5 4v7m4-7v7"/></svg></button></form></div></li>`;
  }).join('');
  return `
    ${error?`<div class="notice error" role="alert"${addressError?' data-notice-only data-address-error':''}><p>${escape(error)}</p>${!addressError&&shortages.length?`<ul>${shortages.map(row=>`<li><strong>${escape(row.name??'Producto ya no disponible')}:</strong> ${row.sale_units===0?'no quedan unidades.':row.units>row.sale_units?`pediste ${row.units}; quedan ${row.sale_units}.`:'revisa la cantidad o los extras seleccionados.'}</li>`).join('')}</ul>`:''}</div>`:''}
    ${removed?'<p class="notice success" role="status" data-notice-query="quitado">Producto eliminado.</p>':''}
    ${lines?`<ul class="inventory-list">${lines}</ul>`:'<p>Tu carrito está vacío.</p>'}
    <p class="cart-total"><span>Total a pagar:</span><strong>${money(total)}</strong></p>
    ${shortages.length?'<p>Retira del carrito las líneas no disponibles para continuar.</p>':''}
    <div class="client-order-actions"><form class="compact-form" action="${escape(withPoint(base+'/realizar-pedido',point))}" method="post"><input type="hidden" name="pedido" value="${crypto.randomUUID()}"><input type="hidden" name="total" value="${total}">
    ${!cart.length?'':point?.kind==='table'?`<p><strong>Mesa:</strong> ${escape(point.code)}</p>`:pickup.length||home?`<label for="checkout-point">${home?'Opción de entrega':'Punto de recogida'}</label><select id="checkout-point" name="punto"><option value="">Sin punto seleccionado</option>${pickup.map(p=>`<option value="${p.id}"${!homeAddress&&p.id===point?.id?' selected':''}>${escape(p.name??p.code)}${p.address?' · '+escape(p.address):''}</option>`).join('')}${home?`<option value="domicilio"${homeAddress!==undefined?' selected':''}>A domicilio</option>`:''}</select>
    ${home?`<div data-home-address><label for="checkout-address">Dirección para entrega</label><input id="checkout-address" name="direccion" autocomplete="street-address" maxlength="240" aria-describedby="home-address-help"${addressError?' aria-invalid="true" autofocus':''} value="${escape(homeAddress??'')}"><small id="home-address-help">Solo para «A domicilio». Entrega sujeta a confirmación de la tienda.</small></div>`:''}`:''}
    <button type="submit"${!cart.length||shortages.length?' disabled':''}>Realizar pedido ${cartIcon}</button></form>
    <small>Pedido de prueba. No se cobrará ningún importe.</small></div>`;
}
const cartDialog=(backHref:string,contents:string,show:boolean)=>`<dialog class="client-cart" id="customer-cart" aria-labelledby="cart-title"${show?' open data-auto-open':''}>
  <header class="client-cart-head"><h2 id="cart-title">Tu pedido</h2><a href="${escape(backHref)}" class="client-close" data-close-cart aria-label="Cerrar carrito">×</a></header><div data-cart-body>${contents}</div>${backLink(backHref,'Volver a la carta','cart')}</dialog>`;
function detail(store:CustomerStore,item:CustomerDetail,extras:readonly Extra[],point:DeliveryPoint|null,error?:string,units?:number,selected:readonly string[]=[]) {
  const base=storeUrl(store.slug),url=itemUrl(base,item),line=(label:string,value:string)=>`<dt>${label}</dt><dd>${escape(value)}</dd>`;
  const local=extras.filter(e=>e.id.startsWith('_')), legacy=extras.filter(e=>!e.id.startsWith('_'));
  const check=(e:Extra)=>`<input type="checkbox" name="extra" value="${escape(e.id)}" data-extra="${e.price_cents}"${selected.includes(e.id)?' checked':''}>`;
  const total=(item.price_cents+extras.filter(e=>selected.includes(e.id)).reduce((n,e)=>n+e.price_cents,0))*(units??1);
  return screen(item.name,pointBanner(point)+`<article class="client-detail"><p class="client-eyebrow">PRODUCTO</p><h1>${escape(item.name)}</h1>
    <div class="client-detail-layout">
    ${item.has_photo?`<img class="product-photo" src="${url}/foto" alt="">`:''}
    <div class="client-detail-info">${item.sale_units===0?`<p class="notice muted">${error?escape(error):'Agotado por ahora.'}</p>`:`<form action="${escape(withPoint(url+'/anadir',point))}" method="post" data-detail-form data-unit-cents="${item.price_cents}">
    ${legacy.length?`<fieldset><legend>Personaliza tu producto · extras opcionales</legend>${legacy.map(e=>`<label class="client-extra">${check(e)}<span>${escape(e.name)}</span><strong>+${money(e.price_cents)}</strong></label>`).join('')}</fieldset>`:''}
    <div class="client-order-config${local.length?' with-extras':''}">
    <div class="client-config-quantity"><label class="client-config-label client-qty-label" for="cart-quantity">Cantidad</label><div class="client-qty">
    <input id="cart-quantity" name="quantity" type="number" inputmode="numeric" min="1" max="${item.sale_units}" step="1" required value="${units??1}"${error?' autofocus aria-invalid="true" aria-describedby="cart-error"':''}>
    <div class="client-qty-steps">
      <button type="button" data-quantity="1" aria-label="Aumentar cantidad">${stepIcon(true)}</button>
      <button type="button" data-quantity="-1" aria-label="Reducir cantidad">${stepIcon(false)}</button>
    </div></div></div>
    ${local.length?`<div class="client-config-extras"><h2 class="client-config-label client-extras-label" id="client-extras-title">Extras</h2>
    <div role="group" aria-labelledby="client-extras-title" class="client-extra-grid" tabindex="0">${local.map(e=>`<label class="client-extra-tile" title="${escape(e.name)}">${check(e)}
      <span class="client-extra-tile-content">${e.has_photo?extraPhoto(base+'/extras/'+encodeURIComponent(e.id)+'/foto',e.name,e.photo_revision):extraPlaceholder}
      <span>${escape(e.label)}</span><small>${e.price_cents===0?'Sin coste':'+'+money(e.price_cents)}</small></span></label>`).join('')}</div>
    ${extras.length>8?'<small class="client-extras-limit">Elige hasta 8 extras por unidad.</small>':''}</div>`:''}
    <div class="client-config-purchase"><button type="submit" class="client-add-item" aria-label="Añadir al carrito">Añadir ${cartIcon}</button>
    <div class="client-subtotal"><strong>Subtotal</strong><output data-subtotal aria-live="polite">${money(total)}</output></div></div></div>
    ${error?`<p id="cart-error" class="notice error" role="alert">${escape(error)}</p>`:''}</form>`}</div>
    <dl class="client-facts client-product-measures">
      ${item.quantity_milli!==null&&item.unit?line('Cantidad por unidad',amount.format(item.quantity_milli/1000)+' '+item.unit):''}
      ${line('Precio por unidad',money(item.price_cents))}
    </dl>
    <dl class="client-facts client-product-text">${line('Descripción',item.description)}
      ${item.ingredients?line('Ingredientes',item.ingredients):''}
    </dl></div></article>${backLink(withPoint(base+'#customer-products',point),'Volver a productos')}`,{store});
}
export async function customerRoute(req:Request,db:Database,session:string,now:number,reply:Reply):Promise<Response> {
  const url=new URL(req.url),path=url.pathname,repo=customerCatalog(db),orders=d1Orders(db);
  if(path==='/comprar')return req.method==='GET'?reply(listStores(await repo.stores()),200,html):reply(null,405,{Allow:'GET'});
  if(/^\/comprar\/noctiva\/(portada\.(css|js)|(dia|noche)\.webp)$/.test(path)) {
    if(req.method!=='GET')return reply(null,405,{Allow:'GET'});
    if(path.endsWith('.css'))return reply(customerCss,200,{'Content-Type':'text/css; charset=utf-8'});
    if(path.endsWith('.js'))return reply(showcaseScript,200,{'Content-Type':'text/javascript; charset=utf-8'});
    return reply(Uint8Array.from(atob(path.endsWith('/dia.webp')?dayImage:nightImage),c=>c.charCodeAt(0)),200,{'Content-Type':'image/webp'});
  }
  const extraPicture=customerExtraPhotoPath.exec(path);
  if(extraPicture)return req.method==='GET'?extraPhotoResponse(db,extraPicture[1],extraPicture[2],reply):reply(null,405,{Allow:'GET'});
  const product=itemPath.exec(path),checkout=checkoutPath.exec(path);
  const slug=product?.[1]??checkout?.[1]??shopPath.exec(path)?.[1];
  if(!slug)return reply(null,404);
  const post=!!checkout||product?.[3]==='anadir'||product?.[3]==='quitar', method=post?'POST':'GET';
  if(req.method!==method)return reply(null,405,{Allow:method});
  const site=req.headers.get('Sec-Fetch-Site');
  if(post&&(req.headers.get('Origin')!==url.origin||(site!==null&&site!=='same-origin')))return reply(null,403);
  const store=await repo.store(slug);
  if(!store)return reply(null,404);
  const base=storeUrl(slug);
  const pointRepo=d1DeliveryPoints(db),rawPoint=url.searchParams.get('punto');
  let point=rawPoint&&validOrderId.test(rawPoint)?await pointRepo.publicPoint(slug,rawPoint):null;
  if(rawPoint!==null&&(url.searchParams.getAll('punto').length!==1||!point))return reply(screen('Punto de entrega no disponible',
    '<p>Este punto ya no está disponible. Pide un QR actualizado en la tienda.</p>'+backLink(base,'Volver a la carta')),404,html);
  const homeAvailable=point?.kind!=='table'&&await orders.homeDeliveryAvailable(slug);
  let checkoutError:string|undefined, homeAddress:string|undefined, addressError=false;
  if(checkout) {
    if(req.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/x-www-form-urlencoded')return reply(null,415);
    const body=await readBody(req,4096);
    if(typeof body==='number')return reply(null,body);
    const form=new URLSearchParams(await body.text()),id=form.get('pedido')??'',raw=form.get('total')??'';
    const total=Number(raw);
    if(form.getAll('pedido').length!==1||form.getAll('total').length!==1||!validOrderId.test(id)||!/^\d{1,16}$/.test(raw)||!Number.isSafeInteger(total))return reply(null,422);
    const chosen=form.get('punto');
    if(form.getAll('punto').length>1||form.getAll('direccion').length>1)return reply(null,422);
    if(chosen==='domicilio'){
      const previous=await orders.receipt(session,slug,id,now);
      if(previous)return reply(null,303,{Location:base+'?pedido='+previous.id});
      const address=(form.get('direccion')??'').trim();
      homeAddress=address.slice(0,240);
      if(!homeAvailable)checkoutError='Esta tienda no admite pedidos a domicilio desde esta pantalla.';
      else if(!address||address.length>240||/[\x00-\x1f\x7f]/.test(address)){
        addressError=true;
        checkoutError=address?'Escribe una dirección válida para la entrega a domicilio.':'Indica la dirección para la entrega a domicilio.';
      }
      else point=null;
    }else if(chosen){
      const selected=validOrderId.test(chosen)?await pointRepo.publicPoint(slug,chosen):null;
      if(!selected||selected.kind!=='pickup'||point?.kind==='table')checkoutError='Ese punto de recogida no está disponible en esta tienda.';
      else point=selected;
    }
    if(!checkoutError){
      const order=await orders.place(session,slug,id,total,now,point?.id??null,homeAddress??null);
      if(order)return reply(null,303,{Location:withPoint(base+'?pedido='+order.id,point)});
      checkoutError=homeAddress!==undefined&&!await orders.homeDeliveryAvailable(slug)
        ?'La tienda acaba de desactivar la entrega a domicilio. Selecciona otra opción.'
        :point&&!await pointRepo.publicPoint(slug,point.id)
        ?'Este punto de entrega ya no está disponible. Pide un QR actualizado en la tienda.'
        :'El carrito ha cambiado o ya no hay suficientes unidades. Revisa las cantidades y el total antes de realizar el pedido.';
    }
  }
  const [id,action]=[product?.[2],product?.[3]];
  if(id&&action==='foto') {
    const picture=await repo.photo(slug,id);
    if(!picture)return reply(null,404);
    const binary=picture.photo instanceof ArrayBuffer?new Uint8Array(picture.photo):Uint8Array.from(picture.photo);
    return reply(binary,200,{'Content-Type':picture.photo_type,'Content-Security-Policy':"default-src 'none'; sandbox",'Cross-Origin-Resource-Policy':'same-origin'});
  }
  if(id&&action==='quitar') {
    const body=await readBody(req,512);
    if(typeof body==='number')return reply(null,body);
    const form=new URLSearchParams(await body.text()),variant=form.get('variant')??undefined;
    if(form.getAll('variant').length>1||variant!==undefined&&variant.length>300)return reply(null,422);
    const removed=await repo.remove(session,slug,id,now,variant);
    return reply(null,303,{Location:withPoint(checkoutUrl(base,null,1,!!removed),point)});
  }
  if(id) {
    const item=await repo.detail(slug,id);
    if(!item)return reply(screen('Producto no disponible',backLink(withPoint(base+'#customer-products',point),'Volver a productos')),404,html);
    if(!post)return reply(detail(store,item,await repo.extras(slug,id),point),200,html);
    if(req.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/x-www-form-urlencoded')return reply(null,415);
    const body=await readBody(req,1024);
    if(typeof body==='number')return reply(null,body);
    const form=new URLSearchParams(await body.text()),chosen=form.getAll('extra');
    const units=parseStockUnits(form);
    const quick=form.get('quick')==='1',json=quick&&req.headers.get('Accept')==='application/json';
    const extraOptions=chosen.length||!quick?await repo.extras(slug,id):[];
    const valid=chosen.length<=8&&new Set(chosen).size===chosen.length&&chosen.every(key=>extraOptions.some(extra=>extra.id===key));
    const message=units===undefined?'Introduce una cantidad entera de al menos 1 unidad.':
      !valid?'Alguno de los extras seleccionados ya no está disponible.':null;
    const added=message===null&&units!==undefined&&await repo.add(session,slug,id,units,now,chosen);
    const feedback=message??(added?'Producto añadido al carrito.':'No se pudo añadir esa cantidad. Prueba con menos unidades o revisa tu carrito.');
    if(json){
      const cart=await repo.cart(session,slug);
      return reply(JSON.stringify({message:feedback,cart:cartContents(base,cart,{point,pickup:point?.kind==='table'?[]:await pointRepo.pickupPoints(slug),home:homeAvailable}),count:countLabel(cart),total:dockTotal(cart),soldOut:!added&&((await repo.detail(slug,id))?.sale_units??0)===0}),
        added?200:message?422:409,{'Content-Type':'application/json; charset=utf-8'});
    }
    if(!added){
      const current=await repo.detail(slug,id);
      return current?reply(detail(store,current,extraOptions,point,feedback,units,chosen),message?422:409,html)
        :reply(screen('Producto no disponible',backLink(withPoint(base+'#customer-products',point),'Volver a productos')),409,html);
    }
    if(quick){
      const candidate=form.get('categoria');
      const q=new URLSearchParams({anadido:'1'}),p=safePage(form.get('pagina'));
      if(candidate&&candidate.length<=100)q.set('categoria',candidate);
      if(p>1)q.set('pagina',String(p));
      return reply(null,303,{Location:withPoint(base+'?'+q.toString()+'#customer-products',point)});
    }
    return reply(null,303,{Location:withPoint(base+'?anadido=1#customer-products',point)});
  }
  const page=safePage(url.searchParams.get('pagina')),confirmed=url.searchParams.get('pedido')??'';
  const categories=await repo.categories(slug),requested=url.searchParams.get('categoria');
  const category=requested!==null&&categories.includes(requested)?requested:null;
  const [items,cart,receipt]=await Promise.all([repo.list(slug,page,category),repo.cart(session,slug),
    validOrderId.test(confirmed)?orders.receipt(session,slug,confirmed,now):null]);
  if(!point&&receipt?.delivery_point_id)point=await pointRepo.publicPoint(slug,receipt.delivery_point_id);
  const delivery={point,pickup:point?.kind==='table'?[]:await pointRepo.pickupPoints(slug),home:homeAvailable,homeAddress,addressError};
  if(checkoutError&&!addressError&&cart.some(row=>!row.available))checkoutError='No se ha podido realizar el pedido. Revisa los productos o extras que ya no están disponibles.';
  const show=url.searchParams.get('ver')==='pedido'||!!checkoutError;
  return reply(screen(store.name,pointBanner(point)+catalog(base,items.products,page,items.next,categories,category,point)+(receipt?orderNotice(receipt):'')+
    `<p data-cart-message role="status">${url.searchParams.get('anadido')==='1'?'Producto añadido al carrito.':''}</p>`+
    cartDialog(withPoint(categoryUrl(base,category,page),point),cartContents(base,cart,delivery,checkoutError,show&&url.searchParams.get('quitado')==='1'),show),
    {store,hero:true,dock:cartDock(withPoint(checkoutUrl(base,category,page),point),cart)}),checkoutError?409:200,html);
}
