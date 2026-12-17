import { merchantExtras, merchantExtrasCss, merchantExtrasPath } from './store-extras.js';
import { readTrashConfirmation } from './trash-confirm.js';
import { noticeAssets, noticeCss } from './platform-notices.js';
import { appliedAppearance, appearanceCoverHeaders, appearanceEndpoint, customCover, isAppearanceSave, publicAppearance, storedAppearance } from './noctiva-appearance.js';
import { noticesScript, storeSettingsScript, storeMapScript } from './browser-asset.js';
import { loadStoreSettings, mapsBrowserKey, parseStoreSettings, saveStoreSettings, settingsCss, storeSettingsForm } from './store-settings.js';
import { readBody } from './read-body.js';
import {teamActor,teamEndpoint,teamPath,teamView,lockedTeamMember} from './noctiva-team.js';
import {invitationPanel,staffInventory,staffPanel,teamCss} from './noctiva-team-view.js';
import { faviconLink } from './brand.js';
import { backLink, backLinkCss } from './back-link.js';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { d1Orders, validOrderId } from './adapters/d1-orders.js';
import { d1DeliveryPoints } from './adapters/d1-delivery-points.js';
import { deliveryPath, merchantTrashUrl, pointCartPath, pointStorePath } from './delivery-paths.js';
import { deliveryCss, merchantPoints } from './delivery-http.js';
import { liveOrderTools, merchantOrderPage, merchantOrderPath, merchantOrderStatusPath, orderPurgePage, orderStatus } from './order-view.js';
import { customerAvailabilityPath, customerCartReconcilePath, customerRoute } from './customer-http.js';
import { customerCss, customerCartCss, customerAvailabilityCss } from './customer-style.js';
import { interRegular, interBold } from './noctiva-font-assets.js';
import { merchantPage, merchantCss } from './showcase.js';
import { merchantNavCss } from './merchant-nav.js';
import { dayImage, nightImage, showcaseScript } from './showcase-assets.js';
import type { Database } from './d1.js';
import { openMerchantSession } from './application/open-merchant-session.js';
import type { VerifiedIdentity } from './application/open-merchant-session.js';
import { d1MerchantSessions } from './adapters/d1-merchant-sessions.js';
import { platformAdminPage, createStoreForm, storeList } from './store-list.js';
import { d1StoreCreators } from './adapters/d1-store-creators.js';
import { newStore } from './application/create-store.js';
import { catalogForShop, productPath, productRoute } from './product-http.js';
import { productScript, orderScript, customerScript, deliveryScript, workspaceScript } from './browser-asset.js';
import { catalogCss, productCss } from './product-view.js';

type Credentials = { id: string; secret: string; owner?: string; returnUri: string };
export type StoreEnv = { DB: Database; APP_ORIGIN?: string; GOOGLE_CLIENT_ID?: string; GOOGLE_CLIENT_SECRET?: string; NOCTIVA_OWNER_EMAIL?: string; STORE_CREATOR_EMAIL?: string; GOOGLE_MAPS_BROWSER_KEY?: string; GOOGLE_MAPS_GEOCODING_KEY?: string };
type Flow = { state: string; nonce: string; verifier: string };
type AccessMode='store'|'customer'|'remembered_customer';
export type Exchange = (code:string, flow:Flow, credentials:Credentials) => Promise<VerifiedIdentity>;
function configuredOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
    return url.origin;
  } catch { return null; }
}
const flowCookie = '__Host-noctiva-login-flow';
const sessionCookie = '__Host-noctiva-merchant';
const customerCookie='__Host-pide-paga-customer';
const jwks = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const minute = 60_000;
const day=1440*minute;
const encoding = new TextEncoder();
const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,'');
const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
const hash = async (value: string) => base64url(new Uint8Array(await crypto.subtle.digest('SHA-256',encoding.encode(value))));
const cook = (key: string, value: string, max?: number) => key+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax'+(max===undefined?'':'; Max-Age='+max);
const fromCookie = (req:Request,key:string) => {
  const values=(req.headers.get('Cookie')??'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(key+'='));
  const v=values[0]?.slice(key.length+1);return values.length===1 && /^[A-Za-z0-9_-]{43}$/.test(v??'')?v:undefined;
};
const clearFlow=cook(flowCookie,'',0);
const credentials = (e:StoreEnv,returnUri:string):Credentials|null => {
  const id=e.GOOGLE_CLIENT_ID?.trim(), secret=e.GOOGLE_CLIENT_SECRET?.trim(), owner=e.NOCTIVA_OWNER_EMAIL?.trim().toLowerCase();
  return id && secret ? {id,secret,returnUri,owner:owner?.endsWith('@gmail.com') ? owner : undefined} : null;
};
function respond(body:BodyInit|null,status=200,extra:Record<string,string>={},cookies:string[]=[]){
  const h=new Headers({'Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; frame-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...extra});
  for(const c of cookies)h.append('Set-Cookie',c);
  return new Response(body,{status,headers:h});
}
const redirect = (path:string, cookies:string[]=[])=>respond(null,303,{Location:path},cookies);
function message(text:string,status:number, cookies:string[]=[]):Response{
  return respond('<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Acceso a Pide-Paga</title>'+faviconLink+noticeAssets+'<link rel="stylesheet" href="/demo.css"><main><h1>Acceso a Pide-Paga</h1><p role="alert">'+text+'</p><p><a href="/">Volver</a></p></main>',status,{'Content-Type':'text/html; charset=utf-8'},cookies);
}
const denied=()=>message('Esta cuenta no está autorizada para entrar en la tienda.',403,[clearFlow]);
type Failure = 'return_incomplete' | 'flow_missing' | 'transport_error' | 'client_rejected' |
  'grant_rejected' | 'exchange_rejected' | 'id_token_missing' | 'id_token_invalid' | 'claims_invalid';
class GoogleExchangeError extends Error {
  constructor(readonly phase: Extract<Failure,'transport_error'|'client_rejected'|'grant_rejected'|'exchange_rejected'|'id_token_missing'|'id_token_invalid'|'claims_invalid'>) { super(phase); }
}
function invalid(phase:Failure): Response {
  // Never log provider payloads, cookies, credentials, codes, subject or email.
  console.warn('pide-paga.oauth.callback.'+phase);
  const retry=phase==='flow_missing'||phase==='return_incomplete'||phase==='grant_rejected';
  const hint=retry
    ? 'No se pudo completar el acceso. Vuelve a empezar desde la página principal en la misma ventana.'
    : 'No se pudo completar el acceso con Google. No necesitas cambiar tu contraseña.';
  return message(hint,400,[clearFlow]);
}

export const exchangeGoogle:Exchange=async(code, flow, cfg)=>{
  const form=new URLSearchParams({
    grant_type:'authorization_code',code,code_verifier:flow.verifier,client_id:cfg.id,client_secret:cfg.secret,redirect_uri:cfg.returnUri
  });
  let token:Response;
  try {
    // Older Workers profiles support manual redirect handling. Never forward the client secret.
    token=await fetch('https://oauth2.googleapis.com/token',{
      method:'POST',redirect:'manual',signal:AbortSignal.timeout(7000),
      headers:{'Content-Type':'application/x-www-form-urlencoded'},body:form.toString(),
    });
  } catch { throw new GoogleExchangeError('transport_error'); }
  if(token.status>=300 && token.status<400)throw new GoogleExchangeError('exchange_rejected');
  const response:unknown=await token.json().catch(()=>null);
  if(!token.ok) {
    const reason=response && typeof response==='object' && 'error' in response ? response.error : null;
    if(reason==='invalid_client'||reason==='unauthorized_client'||token.status===401)throw new GoogleExchangeError('client_rejected');
    if(reason==='invalid_grant')throw new GoogleExchangeError('grant_rejected');
    throw new GoogleExchangeError('exchange_rejected');
  }
  if(!response||typeof response!=='object'||!('id_token' in response)||typeof response.id_token!=='string')throw new GoogleExchangeError('id_token_missing');
  const verified=await jwtVerify(response.id_token,jwks,{issuer:'https://accounts.google.com',audience:cfg.id,algorithms:['RS256'],requiredClaims:['exp','iat','sub','nonce','email','email_verified'],maxTokenAge:'10 minutes',clockTolerance:5})
    .catch(()=>{throw new GoogleExchangeError('id_token_invalid');});
  const payload=verified.payload;
  if(payload.nonce!==flow.nonce||payload.email_verified!==true||typeof payload.email!=='string'||typeof payload.sub!=='string'||!payload.sub|| (payload.azp!==undefined&&payload.azp!==cfg.id))throw new GoogleExchangeError('claims_invalid');
  return {subject:payload.sub,email:payload.email.trim().toLowerCase()};
};

export async function merchantRoute(req:Request,env:StoreEnv, now=Date.now(), exchange:Exchange=exchangeGoogle):Promise<Response|null>{
  const url=new URL(req.url),path=url.pathname,db=env.DB;
  if(path==='/noctiva-apariencia.css'&&req.method==='GET'){
    return respond(appliedAppearance((await storedAppearance(db)).appearance),200,{'Content-Type':'text/css; charset=utf-8','Cache-Control':'no-store'});
  }
  if(path==='/noctiva-identidad.json'&&req.method==='GET')return publicAppearance(await storedAppearance(db));
  if(isAppearanceSave(path)){
    const token=fromCookie(req,sessionCookie);
    if(!token)return respond(null,401);
    const tokenHash=await hash(token);
    const access=await d1MerchantSessions(db).listBySession(tokenHash,now);
    if(!access?.some(s=>s.slug==='noctiva'&&s.accessRole==='owner'))return respond(null,403);
    return appearanceEndpoint(req,db,{tokenHash,now});
  }
  if(path==='/ajustes-tienda.js'&&req.method==='GET')return respond(storeSettingsScript,200,{'Content-Type':'text/javascript; charset=utf-8'});
  if(path==='/mapa-ajustes.js'&&req.method==='GET')return respond(storeMapScript,200,{'Content-Type':'text/javascript; charset=utf-8','Access-Control-Allow-Origin':'*'});
  if(path==='/mapa-ajustes.css'&&req.method==='GET')return respond('html,body,#store-map{height:100%;margin:0}body{font:16px system-ui}',200,{'Content-Type':'text/css; charset=utf-8'});
  if(path==='/mapa-ajustes'&&req.method==='GET'){
    const key=mapsBrowserKey(env.GOOGLE_MAPS_BROWSER_KEY),expected=configuredOrigin(env.APP_ORIGIN);
    if(!key||url.origin!==expected)return respond(null,404);
    const slug=url.searchParams.get('tienda')??'noctiva',token=fromCookie(req,sessionCookie);
    if(url.searchParams.getAll('tienda').length>1||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))return respond(null,400);
    if(!token)return respond(null,401);
    const access=await d1MerchantSessions(db).listBySession(await hash(token),now);
    if(!access?.some(store=>store.slug===slug&&store.accessRole==='owner'))return respond(null,403);
    // Keep Google scripts in a sandboxed document, never in the merchant workspace.
    // The private Sites proxy can reject a module request from the opaque iframe origin.
    // Inline only the built-in bootstrap, with its exact CSP hash, keeping the iframe isolated.
    const mapBootstrap=storeMapScript.replace(/<\/script/gi,'<\\/script').replace(/\r\n?/g,'\n');
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',encoding.encode(mapBootstrap)));
    const allowBootstrap="'sha256-"+btoa(String.fromCharCode(...digest))+"'";
    const mapPolicy="default-src 'none'; sandbox allow-scripts; script-src "+allowBootstrap+" https://maps.googleapis.com https://maps.gstatic.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https://*.googleapis.com https://*.gstatic.com https://*.google.com https://*.googleusercontent.com; font-src https://fonts.gstatic.com; connect-src https://*.googleapis.com https://*.gstatic.com https://*.google.com; worker-src blob:; frame-ancestors 'self'; form-action 'none'; base-uri 'none'";
    return respond(`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mapa de la tienda</title><style>html,body,#store-map{height:100%;margin:0}body{font:16px system-ui}</style><main id="store-map" data-google-map="${key}"></main><script type="module">${mapBootstrap}</script></html>`,200,
      {'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'origin','Content-Security-Policy':mapPolicy});
  }
  if(path==='/avisos.css'&&req.method==='GET')return respond(noticeCss,200,{'Content-Type':'text/css; charset=utf-8'});
  if(path==='/avisos.js'&&req.method==='GET')return respond(noticesScript,200,{'Content-Type':'text/javascript; charset=utf-8'});
  if(path==='/puntos-entrega.css'&&req.method==='GET')return respond(deliveryCss,200,{'Content-Type':'text/css; charset=utf-8'});
  if(path==='/espacio-dinamico.js'&&req.method==='GET')return respond(workspaceScript,200,{'Content-Type':'text/javascript; charset=utf-8'});
  if(path==='/puntos-entrega.js'&&req.method==='GET')return respond(deliveryScript,200,{'Content-Type':'text/javascript; charset=utf-8'});
  if(path==='/comercio-productos.js' && req.method==='GET')return respond(productScript,200,{'Content-Type':'text/javascript; charset=utf-8'});
  if(path==='/pedidos-en-directo.js' && req.method==='GET')return respond(orderScript,200,{'Content-Type':'text/javascript; charset=utf-8'});
  if(path==='/comercio-productos.css' && req.method==='GET')return respond(productCss+catalogCss+backLinkCss+merchantNavCss+merchantExtrasCss+settingsCss+teamCss,200,{'Content-Type':'text/css; charset=utf-8'});
  if(path==='/carta-cliente.js' && req.method==='GET')return respond(customerScript,200,{'Content-Type':'text/javascript; charset=utf-8'});
  if(path==='/panel-tienda.css' && req.method==='GET')return respond(customerCss+merchantCss+merchantExtrasCss,200,{'Content-Type':'text/css; charset=utf-8'});
  if(path==='/carta-cliente.css' && req.method==='GET')return respond(customerCss+customerCartCss+customerAvailabilityCss,200,{'Content-Type':'text/css; charset=utf-8'});
  if((path==='/inter-noctiva-400.woff'||path==='/inter-noctiva-700.woff')&&(req.method==='GET'||req.method==='HEAD')){
    const encoded=path.includes('-400.')?interRegular:interBold;
    return respond(req.method==='HEAD'?null:Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)),200,{
      'Content-Type':'font/woff','Cache-Control':'public, max-age=86400','Cross-Origin-Resource-Policy':'same-origin'});
  }
  const createStorePath=path==='/mis-tiendas/nueva';
  const adminPath=path==='/mis-tiendas/pide-paga';
  const customerPath=path==='/comprar'||path.startsWith('/comprar/')||path==='/cliente/salir';
  if(!customerPath&&!path.startsWith('/auth/google')&&!path.startsWith('/tiendas/')&&path!=='/mis-tiendas'&&!createStorePath&&!adminPath)return null;
  const sessions=d1MerchantSessions(db);
  const origin=configuredOrigin(env.APP_ORIGIN);
  if(!origin)return message('Este entorno aún no tiene un origen HTTPS configurado.',503);
  if(url.origin!==origin)return message('Este acceso solo está disponible en el sitio privado de NOCTIVA.',421);
  if(customerPath) {
    const t=fromCookie(req,customerCookie),tokenHash=t?await hash(t):undefined;
    const site=req.headers.get('Sec-Fetch-Site');
    if(req.method==='POST'&&(req.headers.get('Origin')!==origin||(site!==null&&site!=='same-origin')))return respond(null,403);
    if(path==='/cliente/salir') {
      if(req.method!=='POST')return respond(null,405,{Allow:'POST'});
      if(tokenHash)await db.batch([db.prepare('DELETE FROM customer_sessions WHERE token_hash=?').bind(tokenHash)]);
      return redirect('/',[cook(customerCookie,'',0)]);
    }
    if(customerAvailabilityPath.test(path)||customerCartReconcilePath.test(path)){
      const method=customerCartReconcilePath.test(path)?'POST':'GET';
      if(req.method!==method)return respond(null,405,{Allow:method});
      const active=tokenHash&&await db.prepare('SELECT 1 AS active FROM customer_sessions WHERE token_hash=? AND idle>? AND absolute>?')
        .bind(tokenHash,now,now).first<{active:number}>();
      // Passive refresh must never extend the lifetime of an unattended login.
      return active&&tokenHash?customerRoute(req,db,tokenHash,now,respond,env.GOOGLE_MAPS_GEOCODING_KEY):respond(null,401);
    }
    const session=tokenHash?await db.prepare(`UPDATE customer_sessions SET idle=max(idle,min(absolute,?+CASE WHEN remembered=1 THEN ? ELSE ? END))
      WHERE token_hash=? AND idle>? AND absolute>? RETURNING remembered`)
      .bind(now,8*day,120*minute,tokenHash,now,now).first<{remembered:number}>():null;
    if(!session||!tokenHash) {
      if(req.method!=='GET'||path.endsWith('/foto'))return respond(null,401);
      const pointSlug=pointStorePath.exec(path)?.[1],point=url.searchParams.get('punto');
      if(pointSlug&&point!==null&&(url.searchParams.getAll('punto').length!==1||!validOrderId.test(point)
        ||!await d1DeliveryPoints(db).publicPoint(pointSlug,point)))
        return message('Este punto de entrega ya no está disponible. Pide un QR actualizado en la tienda.',404);
      const query=new URLSearchParams({modo:'cliente'});
      if(pointSlug&&point)query.set('punto',point);
      return redirect('/auth/google?'+query.toString(),t?[cook(customerCookie,'',0)]:[]);
    }
    return customerRoute(req,db,tokenHash,now,respond,env.GOOGLE_MAPS_GEOCODING_KEY);
  }
  if(path==='/auth/google/salir'){
    if(req.method!=='POST'||req.headers.get('Origin')!==origin)return denied();
    const t=fromCookie(req,sessionCookie);
    if(t)await sessions.revoke(await hash(t));
    return redirect('/',[cook(sessionCookie,'',0)]);
  }
  const teamAction=path===teamPath,teamStock=path===teamPath+'/inventario';
  const catalog=productPath.exec(path),orderPage=merchantOrderPath.exec(path),orderCheck=merchantOrderStatusPath.exec(path),points=deliveryPath.exec(path);
  const extras=merchantExtrasPath.exec(path);
  const operatingPath=/^\/tiendas\/([a-z0-9]+(?:-[a-z0-9]+)*)\/ajustes$/.exec(path);
  if(req.method!=='GET'&&!catalog&&!points&&!orderPage?.[3]&&!createStorePath&&!adminPath&&!operatingPath&&!extras&&!teamAction&&!teamStock)return respond(null,405,{Allow:'GET'});
  const cfg=credentials(env,origin+'/auth/google/callback');
  if(path==='/auth/google'||path==='/auth/google/callback'){
    if(!cfg)return message('El inicio de sesión con Google todavía no está activado.',503,[clearFlow]);
    if(path==='/auth/google'){
      const token=random(), state=random(), nonce=random(), verifier=random();
      const accessMode:AccessMode=url.searchParams.get('modo')==='cliente'
        ? (url.searchParams.get('recordar')==='1'?'remembered_customer':'customer') : 'store';
      const candidatePoint=accessMode==='store'?null:url.searchParams.get('punto');
      const point=candidatePoint!==null&&(url.searchParams.getAll('punto').length!==1||!validOrderId.test(candidatePoint))
        ?null:candidatePoint?await d1DeliveryPoints(db).publicById(candidatePoint):null;
      if(candidatePoint!==null&&!point)return message('Este punto de entrega ya no está disponible. Pide un QR actualizado en la tienda.',404);
      await db.batch([db.prepare('DELETE FROM store_login_flows WHERE expires<=?').bind(now),
        db.prepare('INSERT INTO store_login_flows(flow_hash,state,nonce,verifier,expires,access_mode,delivery_point_id) VALUES (?,?,?,?,?,?,?)').bind(await hash(token),state,nonce,verifier,now+10*minute,accessMode,point?.id??null)]);
      const q = new URLSearchParams({client_id:cfg.id,redirect_uri:cfg.returnUri,response_type:'code',scope:'openid email',state,nonce,code_challenge:await hash(verifier),code_challenge_method:'S256'});
      return redirect('https://accounts.google.com/o/oauth2/v2/auth?'+q.toString(),[cook(flowCookie,token,600)]);
    }
    const token=fromCookie(req,flowCookie),code=url.searchParams.get('code'),state=url.searchParams.get('state');
    if(!token||!code||!state||url.searchParams.getAll('code').length!==1||url.searchParams.getAll('state').length!==1)return invalid('return_incomplete');
    const flow=await db.prepare('DELETE FROM store_login_flows WHERE flow_hash=? AND state=? AND expires>? RETURNING state,nonce,verifier,access_mode,delivery_point_id').bind(await hash(token),state,now).first<Flow & {access_mode:AccessMode;delivery_point_id:string|null}>();
    if(!flow)return invalid('flow_missing');
    let visitor:VerifiedIdentity;
    try{visitor=await exchange(code,flow,cfg);}catch(error){return invalid(error instanceof GoogleExchangeError?error.phase:'exchange_rejected');}
    if(flow.access_mode!=='store') {
      const previous=fromCookie(req,customerCookie),value=random();
      const remembered=flow.access_mode==='remembered_customer';
      const previousHash=previous?await hash(previous):'';
      const statements=[db.prepare('DELETE FROM customer_sessions WHERE idle<=? OR absolute<=?').bind(now,now)];
      if(previousHash)statements.push(db.prepare('DELETE FROM customer_sessions WHERE token_hash=?').bind(previousHash));
      statements.push(db.prepare('INSERT INTO customer_sessions(token_hash,google_subject,remembered,idle,absolute) VALUES (?,?,?,?,?)')
        .bind(await hash(value),visitor.subject,Number(remembered),now+(remembered?8*day:120*minute),now+(remembered?30*day:day)));
      await db.batch(statements);
      const point=flow.delivery_point_id?await d1DeliveryPoints(db).publicById(flow.delivery_point_id):null;
      return redirect(point?pointCartPath(point.store_slug,point.id):'/comprar',[clearFlow,cook(customerCookie,value,remembered?30*day/1000:undefined)]);
    }
    const previous=fromCookie(req,sessionCookie);
    const result = await openMerchantSession(
      { identity: visitor, ownerEmail: cfg.owner, creatorEmail: env.STORE_CREATOR_EMAIL?.trim().toLowerCase(), pilotStoreSlug: 'noctiva', now },
      { sessions, tokens: {
        async issue() { const value = random(); return { value, hash: await hash(value) }; },
        async hashPrevious() { return previous ? hash(previous) : undefined; },
      } },
    );
    if (result.status === 'denied') return denied();
    return redirect('/mis-tiendas',[clearFlow,cook(sessionCookie,result.token)]);
  }
  const asset = ({
    '/tiendas/noctiva/portada.css':'css','/tiendas/noctiva/portada.js':'js',
    '/tiendas/noctiva/dia.webp':'day','/tiendas/noctiva/noche.webp':'night'
  } as Record<string,string>)[path];
  const storeSlug=/^\/tiendas\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(path)?.[1];
  if(!asset&&!storeSlug&&!operatingPath&&!extras&&!catalog&&!orderPage&&!orderCheck&&!points&&!teamAction&&!teamStock&&path!=='/mis-tiendas'&&!createStorePath&&!adminPath)return respond(null,404);
  if(!cfg)return message('El inicio de sesión con Google todavía no está activado.',503);
  const t=fromCookie(req,sessionCookie);
  const tokenHash=t ? await hash(t) : undefined;
  const stores=tokenHash ? await sessions.listBySession(tokenHash,now) : null;
  if(!stores) {
    if(orderCheck||((createStorePath||adminPath||orderPage||operatingPath||extras)&&req.method!=='GET'))return respond(null,401);
    if(asset||extras?.[3]||catalog?.[4]==='foto'||points?.[3]==='qr'||points?.[3]==='qr-png') return respond(null,401);
    if((catalog||points)&&req.method!=='GET') return message('Tu sesión de tienda ha caducado. Vuelve a entrar para guardar el producto.',401);
    return redirect('/auth/google',t?[cook(sessionCookie,'',0)]:[]);
  }
  if(teamAction||teamStock){
    if(!tokenHash||!stores)return respond(null,401);
    if(teamStock){
      if(!stores.some(s=>s.slug==='noctiva'&&s.accessRole==='staff'))return respond(null,403);
      return staffInventory(req,db,tokenHash,now);
    }
    const result=await teamEndpoint(req,db,tokenHash,now);
    if(result.ok&&!req.headers.get('Accept')?.includes('application/json')){
      const action=await result.clone().json() as {relogin?:boolean};
      return redirect(action.relogin?'/auth/google':'/mis-tiendas');
    }
    return result;
  }
  if(path==='/mis-tiendas'||createStorePath||adminPath){
    if(!tokenHash)return respond(null,401);
    const creators=d1StoreCreators(db);
    const canCreate=await creators.canCreate(tokenHash,now);
    // Same-origin form posts keep their Origin header in Chromium.
    const html={'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'same-origin'};
    const isAdmin=canCreate&&await creators.isAdmin(tokenHash,now);
    if(!createStorePath&&!adminPath){
      const team=await teamActor(db,tokenHash,now);
      return respond(storeList(stores,canCreate,isAdmin,team?invitationPanel(team.status==='pending'&&(team.inviteExpires??0)>now,!!team.incoming):''),200,html);
    }
    if(adminPath&&!isAdmin)return respond(null,403);
    if(adminPath&&req.method==='GET'){
      const [overview,access]=await Promise.all([creators.overview(),creators.accessList()]);
      return respond(platformAdminPage(overview,access),200,html);
    }
    if(!canCreate)return respond(null,403);
    if(req.method==='GET')return respond(createStoreForm(),200,html);
    if(req.method!=='POST')return respond(null,405,{Allow:'GET, POST'});
    const site=req.headers.get('Sec-Fetch-Site');
    if(req.headers.get('Origin')!==origin||(site!==null&&site!=='same-origin'))return respond(null,403);
    if(req.headers.get('Content-Type')?.split(';')[0]?.toLowerCase()!=='application/x-www-form-urlencoded')return respond(null,415);
    const reader=req.body?.getReader();
    if(!reader)return respond(null,400);
    let bytes=0,text='';
    const decoder=new TextDecoder('utf-8',{fatal:true});
    try{
      while(true){
        const {value,done}=await reader.read();
        if(done)break;
        bytes+=value.length;
        if(bytes>2048){void reader.cancel();return respond(null,413);}
        text+=decoder.decode(value,{stream:true});
      }
      text+=decoder.decode();
    }catch{return respond(null,400);}finally{reader.releaseLock();}
    const form=new URLSearchParams(text);
    if(adminPath){
      const slug=form.get('store')??'',email=(form.get('email')??'').trim().toLowerCase(), action=form.get('action');
      if(['store','email','action'].some(key=>form.getAll(key).length!==1)
        ||!/^[-a-z0-9]{1,60}$/.test(slug)||email.length>254||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)
        ||(action!=='grant'&&action!=='revoke'))return respond(null,422);
      if(action==='grant')await creators.grant(slug,email,tokenHash,now);
      else await creators.revoke(slug,email,tokenHash,now);
      return redirect('/mis-tiendas/pide-paga');
    }
    const names=form.getAll('name');
    const candidate=names.length===1?newStore(names[0]):null;
    if(!candidate||candidate.slug==='pide-paga')return respond(createStoreForm(names[0]?.slice(0,80),'Escribe un nombre válido para la tienda.'),422,html);
    if(!await creators.create(candidate,tokenHash,now)){
      if(!await creators.canCreate(tokenHash,now))return respond(null,403);
      return respond(createStoreForm(candidate.name,'Ya existe una tienda con esa dirección. Prueba otro nombre.'),409,html);
    }
    return redirect('/tiendas/'+encodeURIComponent(candidate.slug));
  }
  const selected=stores.find(store=>store.slug===(asset?'noctiva':catalog?.[1]??orderPage?.[1]??orderCheck?.[1]??points?.[1]??operatingPath?.[1]??extras?.[1]??storeSlug));
  if(!selected||!tokenHash)return respond(null,404);
  if(!asset&&selected.slug==='noctiva'&&selected.accessRole==='staff'){
    const person=await lockedTeamMember(db,tokenHash,now);
    if(person){
      if(path!=='/tiendas/noctiva'||url.searchParams.has('vista')||req.method!=='GET')return respond(null,403);
      const content=await staffPanel(db,person.role,tokenHash,now);
      return respond(merchantPage(selected.name,'Área del equipo',content,{
        quietHeading:true,nav:{slug:selected.slug,active:'products',canManage:false}
      }),200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'same-origin'});
    }
  }
  if(orderCheck) {
    if(req.method!=='GET')return respond(null,405,{Allow:'GET'});
    if(selected.accessRole!=='owner')return respond(null,403);
    return respond(JSON.stringify(await orderStatus(req,db,{slug:selected.slug,tokenHash,now})),200,
      {'Content-Type':'application/json; charset=utf-8'});
  }
  if(orderPage) {
    if(selected.accessRole!=='owner')return respond(null,403);
    const id=orderPage[2],action=orderPage[3],allowed=action==='eliminar'?['GET','POST']:action?['POST']:['GET'];
    if(!allowed.includes(req.method))return respond(null,405,{Allow:allowed.join(', ')});
    const scope={slug:selected.slug,tokenHash,now};
    const orders=d1Orders(db);
    if(action==='eliminar'&&req.method==='GET'){
      return await orders.archived(scope,id)?respond(orderPurgePage(selected.slug,selected.name,id),200,
        {'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'same-origin'}):respond(null,404);
    }
    if(action){
      const site=req.headers.get('Sec-Fetch-Site');
      if(req.headers.get('Origin')!==url.origin||(site!==null&&site!=='same-origin'))return respond(null,403);
      if(action==='eliminar'){
        const invalid=await readTrashConfirmation(req);
        if(invalid)return respond(null,invalid);
        return await orders.purgeFromMerchant(scope,id)?redirect(merchantTrashUrl(selected.slug)):respond(null,404);
      }
      if(action==='aceptar-envio')return await orders.acceptDelivery(scope,id)?redirect('/tiendas/'+encodeURIComponent(selected.slug)+'/pedidos/'+id):respond(null,404);
      const trashed=action==='borrar';
      if(!await orders.setTrashed(scope,id,trashed))return respond(null,404);
      return redirect(trashed?'/tiendas/'+encodeURIComponent(selected.slug)+'/pedidos?pedido=borrado':merchantTrashUrl(selected.slug)+'?pedido=recuperado');
    }
    const page=await merchantOrderPage(req,db,scope,selected.name,orderPage[2]);
    return page?respond(page,200,{'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'same-origin'}):respond(null,404);
  }
  if(extras){
    if(selected.accessRole!=='owner')return respond(null,403);
    return merchantExtras(req,db,{slug:selected.slug,tokenHash,now},extras,respond,body=>
      merchantPage(selected.name,'Extras',body,{quietHeading:true,nav:{slug:selected.slug,active:'extras',canManage:true}}));
  }
  if(points)return merchantPoints(req,db,selected,tokenHash,now,points,respond);
  if(catalog) return productRoute(req,db,selected,tokenHash,now,catalog,respond);
  if(!asset){
    const canManage=selected.accessRole==='owner';
    const settings=!!operatingPath||url.searchParams.get('vista')==='ajustes';
    if(settings&&!canManage)return respond(null,403);
    if(operatingPath&&req.method!=='POST')return respond(null,405,{Allow:'POST'});
    if(!operatingPath&&req.method!=='GET')return respond(null,405,{Allow:'GET'});
    const base='/tiendas/'+encodeURIComponent(selected.slug);
    let parsed:ReturnType<typeof parseStoreSettings>|undefined;
    if(operatingPath){
      const site=req.headers.get('Sec-Fetch-Site');
      if(req.headers.get('Origin')!==url.origin||(site!==null&&site!=='same-origin'))return respond(null,403);
      if(req.headers.get('Content-Type')?.split(';')[0]?.toLowerCase()!=='application/x-www-form-urlencoded')return respond(null,415);
      const body=await readBody(req,selected.slug==='noctiva'?12_288:4096);
      if(typeof body==='number')return respond(null,body);
      parsed=parseStoreSettings(new URLSearchParams(await body.text()),selected.slug==='noctiva');
      if(!parsed.error){
        if(!await saveStoreSettings(db,{slug:selected.slug,tokenHash,now},parsed.data,parsed.contactProvided))return respond(null,403);
        return redirect(base+'?vista=ajustes&guardado=1');
      }
    }
    const [products,orders,operating,pickup,appearance,team]=await Promise.all([
      settings?'':catalogForShop(url,db,selected.slug,tokenHash,now,canManage),
      canManage?d1Orders(db).count({slug:selected.slug,tokenHash,now}):null,
      settings?(parsed?.data??loadStoreSettings(db,selected.slug)):null,
      settings&&selected.slug==='noctiva'?d1DeliveryPoints(db).pickupPoints(selected.slug):[],
      settings&&selected.slug==='noctiva'?storedAppearance(db):null,
      settings&&selected.slug==='noctiva'?teamView(db,tokenHash,now,cfg.owner):undefined,
    ]);
    const count=canManage?orders?.count??0:undefined;
    const tools=count===undefined?'':liveOrderTools(base,count,{settings,lifetime:orders?.lifetime,revision:orders?.revision});
    const feedback=parsed?.error?{error:parsed.error,draft:parsed.draft,paymentDraft:parsed.paymentDraft,exceptionDraft:parsed.exceptionDraft}:url.searchParams.get('guardado')==='1'?{saved:true as const}:undefined;
    const noctivaSettings=appearance?{pointCount:pickup.length,tools,name:selected.name,now,appearance,team}:undefined;
    const body=operating?(noctivaSettings?'':`<section class="merchant-settings" aria-label="Ajustes de avisos"><h2>Avisos de pedidos</h2>${tools}</section>`)
      +storeSettingsForm(base,operating,!!mapsBrowserKey(env.GOOGLE_MAPS_BROWSER_KEY),feedback,noctivaSettings):tools+products;
    return respond(merchantPage(selected.name,selected.name,body,{
      dashboard:true,nav:{slug:selected.slug,active:settings?'settings':'products',canManage,count},
    }),parsed?.error?422:200,{'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'same-origin'});
  }
  if(asset==='css')return respond(customerCss+merchantCss+merchantExtrasCss,200,{'Content-Type':'text/css; charset=utf-8'});
  if(asset==='js')return respond(showcaseScript,200,{'Content-Type':'application/javascript; charset=utf-8'});
  const mode=asset==='day'?'day':'night';
  const uploaded=url.searchParams.get('original')==='1'?null:await customCover(db,mode);
  return uploaded?respond(Uint8Array.from(new Uint8Array(uploaded.bytes)),200,appearanceCoverHeaders(uploaded.type)):
    respond(Uint8Array.from(atob(mode==='day'?dayImage:nightImage),c=>c.charCodeAt(0)),200,appearanceCoverHeaders('image/webp'));
}
