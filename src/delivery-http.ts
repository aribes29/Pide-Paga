import { backLink } from './back-link.js';
import { orderIdPattern } from './adapters/d1-orders.js';
import { d1DeliveryPoints } from './adapters/d1-delivery-points.js';
import type { DeliveryPoint } from './adapters/d1-delivery-points.js';
import { brasaSlug } from './brasa.js';
import type { Database } from './d1.js';
import { labelPoint, merchantNewPointUrl, merchantPointsUrl, pointCartPath } from './delivery-paths.js';
import { readBody } from './product-http.js';
import { qrPng, qrSvg } from './qr.js';
import { merchantBrasaPage, merchantNoctivaPage } from './showcase.js';

const html={'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'same-origin'};
type Reply=(body:BodyInit|null,status?:number,headers?:Record<string,string>)=>Response;
type Merchant=Readonly<{slug:string;name:string;accessRole?:'owner'|'staff'}>;
type Draft={kind:'table'|'pickup';code:string;name:string;address:string};
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]??c);
const validPointId=new RegExp('^'+orderIdPattern+'$');
const typeFor=(slug:string)=>slug===brasaSlug?'table':slug==='noctiva'?'pickup':null;
const storeUrl=(slug:string)=>'/tiendas/'+encodeURIComponent(slug);
export const printPointScript="document.querySelector('[data-print-point]')?.addEventListener('click',()=>window.print());";
export const deliveryCss=`
.point-intro{max-width:62ch}.point-fields{max-width:38rem}
.point-list{list-style:none;padding:0;display:grid;gap:10px}.point-item{padding:12px;border:1px solid var(--line,#d5ddd6);border-radius:14px;background:var(--surface,#fff);overflow-wrap:anywhere}
.point-item .point-name,.point-item p{margin:0 0 .35rem}.point-item .point-name{font-size:1.17em}.point-item .actions{margin-top:5px}
.point-item a{display:inline-flex;align-items:center;min-height:44px}
.point-fields input,.point-fields select{max-width:none!important}.point-fields input[name=code]{text-transform:uppercase}
html.point-poster{color-scheme:only light}
.point-card-page{background:#fffcf8;color:#242422;margin:0}
.point-paper{max-width:560px;margin:12px auto;padding:24px;text-align:center;border:1px solid #d5ddd6;border-radius:20px;background:#fff;color:#161616}
.point-paper img{display:block;width:min(100%,300px);height:auto;margin:14px auto;background:#fff;color-scheme:only light;forced-color-adjust:none;image-rendering:pixelated;print-color-adjust:exact;-webkit-print-color-adjust:exact}
.point-paper p{margin:.45rem 0}.point-paper .actions{justify-content:center}.point-paper h1{overflow-wrap:anywhere}
.point-paper .point-short-url{overflow-wrap:anywhere;font-size:.78rem;color:#414141}.point-paper .point-kicker{font-weight:700}
@media print{
  .point-card-page{background:#fff!important;color:#000!important;margin:0}
  .point-paper{break-inside:avoid;width:95mm;max-width:95mm;margin:0 auto;border:1px solid #444;border-radius:0;padding:6mm}
  .point-paper img{width:63mm}
  .point-paper .no-print{display:none!important}
  .point-paper a{color:inherit;text-decoration:none}
}
`;

function pointForm(shop:Merchant,draft:Draft,error?:string,created?:string){
  const base=merchantPointsUrl(shop.slug),fixed=typeFor(shop.slug);
  const title=fixed==='table'?'Añadir mesa':fixed==='pickup'?'Añadir punto de recogida':'Añadir punto de entrega';
  const notice=error?`<p class="notice error" role="alert">${esc(error)}</p>`:created
    ?`<p class="notice success" role="status">Punto guardado. <a href="${base}/${created}/cartel">Ver cartel QR</a>.</p>`:'';
  return pointScreen(shop,title,`<p class="point-intro">${fixed==='table'?'Registra el código de cada mesa y coloca su QR impreso en la mesa correspondiente.':fixed==='pickup'?'Registra solo comercios con los que ya hayas acordado la recogida. Cada uno tendrá su propio QR.':'Registra una mesa o un punto de recogida. Cada punto tendrá su propio QR.'}</p>${notice}
  <form class="point-fields" action="${merchantNewPointUrl(shop.slug)}" method="post">
    ${fixed?`<input type="hidden" name="kind" value="${fixed}">`:`<label for="point-kind">Tipo de punto</label><select name="kind" id="point-kind"><option value="table"${draft.kind==='table'?' selected':''}>Mesa</option><option value="pickup"${draft.kind==='pickup'?' selected':''}>Recogida</option></select>`}
    <label for="point-code">${fixed==='table'?'Número o código de mesa':'Código del punto'}</label><input id="point-code" name="code" maxlength="32" required value="${esc(draft.code)}" placeholder="${fixed==='table'?'07':'CENTRO'}"><small>Letras, números, guion o guion bajo.</small>
    ${fixed==='table'?'':`<label for="point-name">Nombre del comercio colaborador${fixed?'':' (para recogida)'}</label><input id="point-name" name="name" maxlength="120"${fixed?' required':''} value="${esc(draft.name)}">
    <label for="point-address">Dirección (opcional)</label><input id="point-address" name="address" maxlength="240" value="${esc(draft.address)}">`}
    <div class="actions"><button type="submit">Guardar y generar QR</button></div>
  </form>`);
}

function pointList(shop:Merchant,points:DeliveryPoint[],removed:boolean){
  const base=merchantPointsUrl(shop.slug),fixed=typeFor(shop.slug);
  const title=fixed==='table'?'Mesas y sus QR':fixed==='pickup'?'Puntos de recogida':'Puntos de entrega';
  const notice=removed?'<p class="notice success" role="status">Punto borrado. Su QR ya no está disponible.</p>':'';
  const itemHeading=fixed==='table'?'h3':'h2';
  const list=points.length?`<ul class="point-list">${points.map(p=>`<li class="point-item"><${itemHeading} class="point-name">${esc(labelPoint(p))}</${itemHeading}>
    ${p.kind==='pickup'?`<p>Código: ${esc(p.code)}</p>`:''}${p.address?`<p>${esc(p.address)}</p>`:''}
    <div class="actions"><a href="${base}/${p.id}/cartel">Ver e imprimir QR</a><form class="compact-form" action="${base}/${p.id}/borrar" method="post"><button type="submit" class="danger-button" aria-label="Borrar ${esc(labelPoint(p))}">Borrar</button></form></div>
  </li>`).join('')}</ul>`:'<p>Todavía no hay puntos registrados.</p>';
  const content=fixed==='table'
    ?`<section aria-labelledby="point-list-title"><h2 id="point-list-title">Mesas registradas</h2>${list}</section>`
    :list;
  return pointScreen(shop,title,notice+content);
}

function pointScreen(shop:Merchant,title:string,content:string){
  const body=content+backLink(storeUrl(shop.slug),'Volver a la tienda');
  const css='<link rel="stylesheet" href="/puntos-entrega.css">';
  if(shop.slug==='noctiva'||shop.slug===brasaSlug){
    const frame=shop.slug==='noctiva'?merchantNoctivaPage:merchantBrasaPage;
    // The points stylesheet is a fixed, same-origin asset.
    return frame(title,body).replace('</head>',css+'</head>');
  }
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · ${esc(shop.name)}</title><link rel="stylesheet" href="/comercio-productos.css">${css}</head><body><main><h1>${title}</h1>${body}</main></body></html>`;
}

function poster(shop:Merchant, point:DeliveryPoint, publicLink:string) {
  const base=merchantPointsUrl(shop.slug),svg=base+'/'+point.id+'/qr',label=esc(labelPoint(point));
  // Auto-darkening can invert or dim the QR finder patterns. Opt out on the printable poster only.
  return `<!doctype html><html lang="es" class="point-poster"><head><meta charset="utf-8"><meta name="color-scheme" content="only light"><meta name="viewport" content="width=device-width,initial-scale=1"><title>QR · ${label}</title><link rel="stylesheet" href="/comercio-productos.css"><link rel="stylesheet" href="/puntos-entrega.css"><script defer src="/puntos-entrega.js"></script></head>
  <body class="point-card-page"><main class="point-paper"><p class="point-kicker">${esc(shop.name)}</p><h1>${label}</h1>
    ${point.address?`<p>${esc(point.address)}</p>`:''}<img src="${svg}-png" width="300" height="300" alt="Código QR de ${label}">
    <p>Escanea para abrir la carta en Pide-Paga.</p>
    <div class="no-print"><p><a class="point-short-url" href="${esc(publicLink)}">Abrir el enlace del QR</a></p>
    <div class="actions"><button type="button" data-print-point>Imprimir cartel</button><a href="${svg}" download="pide-paga-${esc(point.code.toLowerCase())}.svg">Descargar QR</a></div>
    ${backLink(base,'Volver a puntos de entrega')}</div>
  </main></body></html>`;
}

export async function merchantPoints(req:Request,db:Database,shop:Merchant,tokenHash:string,now:number,match:RegExpExecArray,reply:Reply){
  if(shop.accessRole!=='owner')return reply(null,403);
  const base=merchantPointsUrl(shop.slug),scope={slug:shop.slug,tokenHash,now},repo=d1DeliveryPoints(db);
  const [, ,id,action]=match;
  const post=action==='borrar'||(!id&&req.method==='POST');
  if(req.method!==(post?'POST':'GET'))return reply(null,405,{Allow:id?(post?'POST':'GET'):'GET, POST'});
  const requestUrl=new URL(req.url);
  if(post&&(req.headers.get('Origin')!==requestUrl.origin||!['same-origin',null].includes(req.headers.get('Sec-Fetch-Site'))))return reply(null,403);
  const fixed=typeFor(shop.slug);
  let draft:Draft={kind:fixed??'table',code:'',name:'',address:''};
  if(id){
    if(action==='borrar'){
      if(!await repo.archive(scope,id))return reply(null,404);
      return reply(null,303,{Location:base+'?borrado=1'});
    }
    const p=await repo.get(scope,id);
    if(!p?.active)return reply(null,404);
    const link=new URL(pointCartPath(shop.slug,p.id),requestUrl.origin).href;
    if(action==='qr-png')return reply(await qrPng(link),200,{'Content-Type':'image/png',
      'Cross-Origin-Resource-Policy':'same-origin'});
    if(action==='qr')return reply(qrSvg(link),200,{'Content-Type':'image/svg+xml; charset=utf-8',
      'Content-Security-Policy':"default-src 'none'; sandbox",'Cross-Origin-Resource-Policy':'same-origin'});
    return reply(poster(shop,p,link),200,html);
  }
  if(!post){
    const params=requestUrl.searchParams;
    if(params.get('vista')==='nuevo'){
      const id=params.get('creado');
      const created=id&&validPointId.test(id)?await repo.get(scope,id):null;
      return reply(pointForm(shop,draft,undefined,created?.active?created.id:undefined),200,html);
    }
    const points=(await repo.list(scope)).filter(p=>p.active);
    return reply(pointList(shop,points,params.get('borrado')==='1'),200,html);
  }
  if(req.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/x-www-form-urlencoded')return reply(null,415);
  const body=await readBody(req,2048);
  if(typeof body==='number')return reply(null,body);
  const fields=new URLSearchParams(await body.text()),kind=fields.get('kind');
  const code=(fields.get('code')??'').trim().toUpperCase(),name=(fields.get('name')??'').trim(),address=(fields.get('address')??'').trim();
  draft={kind:fixed??(kind==='pickup'?'pickup':'table'),code:code.slice(0,32),name:name.slice(0,120),address:address.slice(0,240)};
  if((kind!=='table'&&kind!=='pickup')||(fixed&&fixed!==kind)||['kind','code','name','address'].some(key=>fields.getAll(key).length>1)
    ||!/^[A-Z0-9][A-Z0-9_-]{0,31}$/.test(code)||name.length>120||address.length>240||/[\x00-\x1f\x7f]/.test(name+address)||kind==='pickup'&&!name){
    return reply(pointForm(shop,draft,'Revisa el código y, para recogida, indica el nombre del comercio.'),422,html);
  }
  const created=await repo.add(scope,{id:crypto.randomUUID(),kind,code,name:kind==='pickup'?name:null,address:kind==='pickup'&&address?address:null});
  return created?reply(null,303,{Location:merchantNewPointUrl(shop.slug)+'&creado='+created.id}):
    reply(pointForm(shop,draft,'Ese código ya está registrado en esta tienda, o la sesión ya no permite guardarlo. Usa otro código.'),409,html);
}
