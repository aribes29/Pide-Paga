import { createHash } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {origin,owner,setup} from './shop-fixture.mjs';

const settingsPath='/tiendas/noctiva?vista=ajustes',postPath='/tiendas/noctiva/ajustes';
async function merchantLogin(request,subject,email) {
  const start=await request('/auth/google');
  const state=new URL(start.headers.get('Location')).searchParams.get('state');
  const result=await request('/auth/google/callback?code=fixture&state='+state,
    {headers:{Cookie:start.headers.getSetCookie()[0].split(';')[0]}},1_000_000,async()=>({subject,email}));
  assert.equal(result.status,303);
  return result.headers.getSetCookie().at(-1).split(';')[0];
}
function sample(overrides={}){
  return new URLSearchParams({
    ...Object.fromEntries(['mon','tue','wed','thu','fri','sat','sun'].map(day=>['hours_'+day+'_mode','closed'])),
    address:'Carrer de prova 12, Reus',latitude:'41,1498',longitude:'1.1055',home_delivery:'1',radius_km:'6',
    hours_mon_mode:'open',hours_mon_first_start:'09:00',hours_mon_first_end:'14:30',
    hours_mon_second_start:'17:00',hours_mon_second_end:'20:00',...overrides,
  });
}
test('el titular guarda y lee ubicación, radio y horario de su tienda; no se mezclan tiendas',async()=>{
  const {request,raw}=setup();
  try{
    raw.exec("INSERT INTO stores(slug,name) VALUES ('otra','Otra tienda')");
    const Cookie=await merchantLogin(request,'owner-fixture',owner);
    const post=(path,body,from=origin)=>request(path,{method:'POST',headers:{Cookie,Origin:from},body});
    const old=await request(settingsPath,{headers:{Cookie}});
    assert.equal(old.status,200);
    assert.match(await old.text(),/Reparto a domicilio.*Horario semanal/s);
    assert.equal((await post(postPath,sample({latitude:''}))).status,422);
    assert.equal((await post(postPath,sample({address:''}))).status,422);
    assert.equal((await post(postPath,sample({radius_km:'31'}))).status,422);
    assert.equal((await post(postPath,sample({hours_mon_second_start:'13:00'}))).status,422);
    assert.equal((await post(postPath,sample(),'https://fuera.invalid')).status,403);
    assert.equal((await post('/tiendas/otra/ajustes',sample())).status,404);
    assert.equal((await request(postPath,{method:'POST',headers:{Origin:origin},body:sample()})).status,401);
    const saved=await post(postPath,sample());
    assert.equal(saved.headers.get('Location'),settingsPath+'&guardado=1');
    const page=await (await request(saved.headers.get('Location'),{headers:{Cookie}})).text();
    assert.match(page,/Ajustes guardados.*Carrer de prova 12/s);
    const row=raw.prepare('SELECT * FROM store_operating_settings').get();
    assert.equal(row.store_slug,'noctiva');
    assert.equal(row.home_delivery,1);
    assert.equal(row.latitude,41.1498);
    assert.equal(row.longitude,1.1055);
    assert.equal(row.radius_km,6);
    assert.deepEqual(JSON.parse(row.hours_json).mon.second,{start:'17:00',end:'20:00'});
    const disabled=sample();
    disabled.delete('home_delivery');
    assert.equal((await post(postPath,disabled)).status,303);
    assert.equal(raw.prepare('SELECT home_delivery FROM store_operating_settings').get().home_delivery,0);
  }finally{raw.close();}
});
test('Google Maps solo se ofrece si hay una clave separada; no abre permisos externos en el panel',async()=>{
  const {request,raw,env}=setup();
  try{
    const Cookie=await merchantLogin(request,'owner-fixture',owner);
    assert.equal((await request('/mapa-ajustes')).status,404);
    assert.doesNotMatch(await (await request(settingsPath,{headers:{Cookie}})).text(),/Cargar Google Maps/);
    env.GOOGLE_MAPS_BROWSER_KEY='fixture-placeholder-not-a-key';
    const panel=await request(settingsPath,{headers:{Cookie}});
    assert.match(panel.headers.get('Content-Security-Policy'),/script-src 'self';/);
    assert.doesNotMatch(panel.headers.get('Content-Security-Policy'),/googleapis/);
    assert.match(await panel.text(),/Cargar Google Maps/);
    const iframe=await request('/mapa-ajustes');
    assert.equal(iframe.status,200);
    assert.match(iframe.headers.get('Content-Security-Policy'),/sandbox allow-scripts;/);
    assert.doesNotMatch(iframe.headers.get('Content-Security-Policy'),/allow-same-origin/);
    const html=await iframe.text();
    assert.match(html,/data-google-map="fixture-placeholder-not-a-key"/);
    assert.doesNotMatch(html,/src="\/mapa-ajustes\.js"/);
    const bootstrap=html.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1];
    assert.ok(bootstrap);
    const digest=createHash('sha256').update(bootstrap).digest('base64');
    const scripts=iframe.headers.get('Content-Security-Policy').split(';').find(d=>d.trim().startsWith('script-src'));
    assert.ok(scripts.includes("'sha256-"+digest+"'"));
    assert.doesNotMatch(scripts,/unsafe-inline|unsafe-eval/);
  }finally{raw.close();}
});
