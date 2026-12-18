import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setup,origin,owner} from './shop-fixture.mjs';

async function login(request,subject,email,customer=false){
  const first=await request('/auth/google'+(customer?'?modo=cliente':''));
  const state=new URL(first.headers.get('Location')).searchParams.get('state');
  const response=await request('/auth/google/callback?code=fixture&state='+state,{headers:{Cookie:first.headers.getSetCookie()[0].split(';')[0]}},1_000_000,async()=>({subject,email}));
  assert.equal(response.status,303);
  return response.headers.getSetCookie().at(-1).split(';')[0];
}
test('directorio: permisos, categorías, reparto distante, privacidad de ubicación y sesión existente',async()=>{
  const {request,raw,env}=setup();env.STORE_CREATOR_EMAIL='admin@example.com';
  try{
    raw.exec("INSERT INTO stores(slug,name) VALUES ('electronica','Electrónica lejana'),('oculta','Oculta')");
    raw.exec("UPDATE stores SET platform_trashed_at=1 WHERE slug='oculta'");
    raw.exec("INSERT INTO store_operating_settings(store_slug,address,latitude,longitude,home_delivery,radius_km,directory_category,directory_locality) VALUES ('noctiva','Centro privado',41.1489,1.1117,1,1,'Fermentos','Reus 43201'),('electronica','Otro centro privado',40.0,-3.0,1,500,'Electrónica','Madrid')");
    const merchant=await login(request,'owner-directory',owner),admin=await login(request,'admin-directory','admin@example.com'),client=await login(request,'cliente-directory','cliente@example.com',true);
    const get=async(path,cookie)=>request(path,{headers:{Cookie:cookie}});
    // Fixture sessions are dated in the fixture clock; use the route directly for session redirects.
    assert.equal((await get('/',merchant)).headers.get('Location'),'/mis-tiendas');
    assert.equal((await get('/',client)).headers.get('Location'),'/comprar');
    const mine=await (await get('/mis-tiendas',merchant)).text();
    assert.match(mine,/data-directory-store="noctiva"/);assert.doesNotMatch(mine,/data-directory-store="electronica"|data-directory-query/);
    const all=await (await get('/mis-tiendas',admin)).text();
    assert.match(all,/data-directory-store="electronica"/);assert.match(all,/data-directory-query/);assert.doesNotMatch(all,/data-directory-store="oculta"/);
    const list=await (await get('/comprar',client)).text();
    assert.match(list,/Electrónica/);assert.doesNotMatch(list,/Centro privado|41\.1489|1\.1117/);
    const post=()=>request('/comprar',{method:'POST',headers:{Cookie:client,Origin:origin},body:new URLSearchParams({lat:'41.1489',lng:'1.1117'})});
    const geo=await post();assert.equal(geo.status,200);const distances=await geo.json();
    assert.equal(distances.find(d=>d.slug==='noctiva').km,0);
    const remote=distances.find(d=>d.slug==='electronica');assert.ok(remote.km>300&&remote.km<500);assert.equal(remote.within,true);assert.equal(remote.searchRadius,null);
    assert.ok(distances.every(d=>!('latitude'in d)&&!('longitude'in d)));
    const bad=await request('/comprar',{method:'POST',headers:{Cookie:client,Origin:'https://otro.example'},body:new URLSearchParams({lat:'0',lng:'0'})});assert.equal(bad.status,403);
    for(let i=0;i<4;i++)assert.equal((await post()).status,200);
    assert.equal((await post()).status,429);
  }finally{raw.close();}
});
