import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import worker from '../../dist/server/index.js';
import {setup,origin,owner} from '../shop-fixture.mjs';
test('entrada y listados: 360px, filtros, geolocalización, paginación y dos modos', {timeout:45_000},async()=>{
  const {request,raw,env}=setup();env.STORE_CREATOR_EMAIL='admin@example.com';
  let browser;
  try{
    for(let i=0;i<12;i++){
      raw.prepare('INSERT INTO stores(slug,name) VALUES (?,?)').run('demo-'+i,'Tienda '+String(i).padStart(2,'0'));
      raw.prepare("INSERT INTO store_operating_settings(store_slug,address,latitude,longitude,home_delivery,radius_km,directory_category,directory_locality) VALUES (?,?,?,?,?,?,?,?)").run('demo-'+i,'Centro privado',41.16+i*.009,1.11,0,3,i%2?'Ropa':'Cafeterías','Reus 43201');
    }
    const login=async(subject,email,customer=false)=>{
      const start=await request('/auth/google'+(customer?'?modo=cliente':''));
      const response=await request('/auth/google/callback?code=fixture&state='+new URL(start.headers.get('Location')).searchParams.get('state'),{headers:{Cookie:start.headers.getSetCookie()[0].split(';')[0]}},1_000_000,async()=>({subject,email}));
      return response.headers.getSetCookie().at(-1).split(';')[0];
    };
    const customer=await login('directory-customer','client@example.com',true),admin=await login('directory-admin','admin@example.com'),merchant=await login('directory-owner',owner);
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined});
    const context=await browser.newContext({viewport:{width:360,height:800},colorScheme:'dark',reducedMotion:'reduce',geolocation:{latitude:41.1489,longitude:1.1117},permissions:['geolocation']});
    const page=await context.newPage();let cookie='';
    const errors=[];page.on('pageerror',e=>errors.push(String(e)));
    await page.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin!==origin)return route.abort();
      const headers={...req.headers(),cookie};if(req.method()==='POST')headers.origin=origin;
      const options={method:req.method(),headers,body:req.postDataBuffer()??undefined};
      const response=await request(url.pathname+url.search,options)??await worker.fetch(new Request(url,options),env);
      return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
    });
    const fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
    await page.goto(origin+'/');await page.getByText('Soy cliente',{exact:true}).waitFor();assert.ok(await fits());
    await page.getByText('Soy una tienda',{exact:true}).waitFor();
    cookie=customer;await page.goto(origin+'/comprar');
    await page.locator('[data-directory-ready]').waitFor();assert.ok(await fits());
    await page.getByLabel('Categoría').selectOption('Cafeterías');
    assert.equal(await page.locator('[data-directory-store]:visible').count(),6);
    await page.getByLabel('Buscar por nombre').fill('Tienda 00');assert.equal(await page.locator('[data-directory-store]:visible').count(),1);
    await page.getByLabel('Buscar por nombre').fill('');
    await page.getByRole('button',{name:'Usar mi ubicación'}).click();
    await page.getByText(/No hay tiendas a 0,5 km/).waitFor();
    assert.equal(await page.locator('[data-directory-store]:visible').count(),1);
    await page.locator('[data-directory-radius]').evaluate(e=>{e.value='4';e.dispatchEvent(new Event('input',{bubbles:true}));});
    assert.ok(await page.locator('[data-directory-store]:visible').count()>1);assert.ok(await fits());
    cookie=admin;await page.goto(origin+'/mis-tiendas');await page.locator('[data-directory-ready]').waitFor();
    assert.equal(await page.locator('[data-directory-store]:visible').count(),8);
    await page.getByRole('button',{name:'Siguiente'}).click();assert.equal(await page.locator('[data-directory-store]:visible').count(),5);
    await page.getByLabel('Categoría').selectOption('Ropa');assert.equal(await page.locator('[data-directory-store]:visible').count(),6);
    await page.emulateMedia({colorScheme:'light'});await page.setViewportSize({width:1280,height:800});assert.ok(await fits());
    cookie=merchant;await page.goto(origin+'/mis-tiendas');assert.equal(await page.locator('[data-directory-query]').count(),0);
    assert.equal(await page.locator('[data-directory-store]').count(),1);
    await page.setViewportSize({width:360,height:800});await page.goto(origin+'/tiendas/noctiva?vista=ajustes');
    await page.locator('[data-settings-fold="4"] summary').click();assert.ok(await fits());
    assert.match(await page.locator('[data-time-24h]').first().getAttribute('placeholder'),/HH:MM/);
    await page.locator('[data-settings-fold="5"] > summary').click();
    assert.equal(await page.locator('.appearance-advanced').getAttribute('open'),null);
    await page.locator('.appearance-identity').waitFor({state:'visible'});assert.ok(await fits());
    assert.deepEqual(errors,[]);
  }finally{await browser?.close();raw.close();}
});
