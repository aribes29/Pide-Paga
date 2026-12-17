import { createServer } from 'node:https';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jsQR from 'jsqr';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { origin, owner, photo, setup } from '../shop-fixture.mjs';
import worker from '../../dist/server/index.js';

const { chromium }=await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');

async function checkBackLink(link,href) {
  assert.equal(await link.getAttribute('href'),href);
  assert.equal(await link.getAttribute('class'),'back-link');
  assert.equal(await link.locator('svg').getAttribute('aria-hidden'),'true');
  assert.match(await link.locator('svg path').getAttribute('d'),/^M20 12H4/);
  const size=await link.boundingBox();
  assert.ok(size&&size.height>=44);
  assert.equal(await link.evaluate(a=>getComputedStyle(a).borderTopLeftRadius),'12px');
}

async function checkQrDownload(page, downloadLink, thumbnail, openPath, code) {
  const relative=await thumbnail.getAttribute('src');
  const expected=await page.request.get(new URL(relative,page.url()).href);
  assert.equal(expected.status(),200);
  assert.match(expected.headers()['content-type'],/^image\/png/);
  const event=page.waitForEvent('download');
  await downloadLink.click();
  const file=await event;
  assert.equal(await file.failure(),null);
  assert.equal(file.suggestedFilename(),'pide-paga-'+code+'.png');
  const bytes=await readFile(await file.path());
  assert.deepEqual(bytes,await expected.body(),'el archivo es idéntico al PNG de la miniatura');
  const {pixels,width,height}=await page.evaluate(async data=>{
    const bitmap=await createImageBitmap(new Blob([Uint8Array.from(data)],{type:'image/png'}));
    const canvas=document.createElement('canvas');
    const {width,height}=bitmap;
    canvas.width=width;canvas.height=height;
    const context=canvas.getContext('2d');
    context.drawImage(bitmap,0,0);
    bitmap.close();
    return {width,height,pixels:Array.from(context.getImageData(0,0,width,height).data)};
  },[...bytes]);
  const decoded=jsQR(new Uint8ClampedArray(pixels),width,height,{inversionAttempts:'dontInvert'});
  assert.equal(decoded?.data,new URL(openPath,origin).href,'el archivo descargado abre el punto de esa fila');
}

async function checkUnifiedHeader(page, desktop, role) {
  const masthead=page.locator('header.commerce-masthead');
  assert.equal(await masthead.count(),1);
  const items=['.client-brand','.client-tag','#theme','.client-hero','.store-identity .client-eyebrow','.client-shop-name','.store-subtitle'];
  const [brand,mode,theme,hero,label,name,subtitle]=await Promise.all(items.map(selector=>masthead.locator(selector).boundingBox()));
  assert.ok(brand&&mode&&theme&&hero&&label&&name&&subtitle);
  assert.equal(await masthead.locator('.client-tag').innerText(),'MODO '+role);
  const subtitleStyle=await masthead.locator('.store-subtitle').evaluate(el=>{
    const css=getComputedStyle(el);
    return {day:document.body.classList.contains('light'),color:css.color,weight:Number(css.fontWeight),shadow:css.textShadow};
  });
  assert.equal(subtitleStyle.color,subtitleStyle.day?'rgb(48, 36, 60)':'rgb(255, 255, 255)');
  assert.ok(subtitleStyle.weight>=700);
  assert.notEqual(subtitleStyle.shadow,'none');
  assert.ok(brand.x>=hero.x&&theme.x+theme.width<=hero.x+hero.width&&theme.width>=44&&theme.height>=44);
  assert.ok(mode.x>brand.x+brand.width&&theme.x>mode.x+mode.width);
  const cy=box=>box.y+box.height/2;
  if(desktop) {
    assert.ok(label.x+label.width<name.x&&name.x+name.width<subtitle.x);
    assert.ok([cy(label),cy(subtitle),cy(brand),cy(mode),cy(theme)].every(mid=>Math.abs(mid-cy(name))<3));
    assert.ok(brand.x+brand.width<label.x&&subtitle.x+subtitle.width<mode.x);
    for(const [variant,top,bottom] of [['night',546,785],['day',405,629]]){
      const inFrame=await masthead.locator('img.'+variant).evaluate(async (img,[top,bottom])=>{
        await img.decode();
        const scale=Math.max(img.clientWidth/img.naturalWidth,img.clientHeight/img.naturalHeight);
        const position=parseFloat(getComputedStyle(img).objectPosition.split(' ')[1])/100;
        const offset=(img.clientHeight-img.naturalHeight*scale)*position;
        return top*scale+offset>=0&&bottom*scale+offset<=img.clientHeight;
      },[top,bottom]);
      assert.ok(inFrame,'El rostro debe quedar dentro del encuadre: '+variant);
    }
  } else {
    assert.ok(brand.y>=hero.y&&theme.y>=hero.y&&theme.y+theme.height<label.y&&label.y<name.y);
    assert.equal(await masthead.locator('img.night').evaluate(img=>getComputedStyle(img).objectPosition),'68% 52%');
  }
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
}

async function checkMerchantTabBackLinks(page){
  assert.equal(await page.getByRole('main').getByRole('link',{name:/^Volver a (?:NOCTIVA|Brasa & Barrio|la tienda)$/i}).count(),0);
  assert.equal(await page.getByRole('contentinfo').getByRole('link',{name:'Volver a Mis tiendas',exact:true}).getAttribute('href'),'/mis-tiendas');
}

// This end-to-end flow covers both workspaces, QR, cart, extras and real-time notifications.
test('conserva los datos tras rechazar una foto y guarda una foto grande reducida en móvil', {timeout:150000}, async t=>{
  const {request,raw,env}=setup();
  env.STORE_CREATOR_EMAIL=owner;
  const start=await request('/auth/google');
  const state=new URL(start.headers.get('Location')).searchParams.get('state');
  const flowCookie=start.headers.getSetCookie()[0].split(';')[0];
  const authenticated=await request('/auth/google/callback?code=fixture&state='+state,
    {headers:{Cookie:flowCookie}},1_000_000,async()=>({subject:'fixture-owner',email:owner}));
  assert.equal(authenticated.status,303);
  const merchantCookie=authenticated.headers.getSetCookie().find(c=>c.startsWith('__Host-noctiva-merchant='));
  const [name,value]=merchantCookie.split(';')[0].split('=');
  let localOrigin, postedOrigin, postedStatus, uploadedBytes, uploadedMime;
  const certDir=await mkdtemp(join(tmpdir(),'pide-paga-tls-'));
  const key=join(certDir,'key.pem'), cert=join(certDir,'cert.pem');
  execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',key,'-out',cert,'-days','1','-subj','/CN=localhost'],{stdio:'ignore'});
  const server=createServer({key:await readFile(key),cert:await readFile(cert)},async (req,res)=>{
    try {
      const parts=[];
      for await(const part of req) parts.push(part);
      const url=new URL(req.url,localOrigin);
      const headers=new Headers();
      for(const [key,value] of Object.entries(req.headers)) if(typeof value==='string') headers.set(key,value);
      if(req.method==='POST'&&url.pathname.endsWith('/productos/nuevo')) {
        postedOrigin=headers.get('origin');
        const parsed=await new Response(Buffer.concat(parts),{headers}).formData();
        const uploaded=parsed.get('photo');
        uploadedBytes=uploaded?.size;
        uploadedMime=uploaded?.type;
      }
      if(headers.get('origin')===localOrigin) headers.set('origin',origin);
      const options={method:req.method,headers,body:parts.length?Buffer.concat(parts):undefined};
      const answer=await request(url.pathname+url.search,options) ?? await worker.fetch(new Request(origin+url.pathname+url.search,options),env);
      if(req.method==='POST'&&url.pathname.endsWith('/productos/nuevo')) postedStatus=answer.status;
      res.writeHead(answer.status,Object.fromEntries(answer.headers));
      res.end(Buffer.from(await answer.arrayBuffer()));
    } catch (error) {
      res.writeHead(500).end(String(error));
    }
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  localOrigin='https://127.0.0.1:'+server.address().port;
  let browser;
  try {
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined});
    const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block',ignoreHTTPSErrors:true});
    await context.addCookies([{name,value,url:localOrigin,secure:true,httpOnly:true,sameSite:'Lax'}]);
    await context.route('**/*',route=>new URL(route.request().url()).origin===localOrigin ? route.continue() : route.abort());
    const page=await context.newPage();
    page.setDefaultTimeout(7500);
    await page.goto(localOrigin+'/mis-tiendas');
    const createStore=page.getByRole('link',{name:'Crear tienda',exact:true});
    const heading=await page.getByRole('heading',{name:'Mis tiendas',exact:true}).boundingBox();
    const createBox=await createStore.boundingBox();
    assert.ok(heading&&createBox&&createBox.x>heading.x&&createBox.height>=44);
    await createStore.click();
    await page.getByRole('textbox',{name:'Nombre de la tienda'}).fill('Café de prueba');
    await page.getByRole('button',{name:'Guardar tienda'}).click();
    await page.waitForURL(localOrigin+'/tiendas/cafe-de-prueba');
    assert.equal(await page.getByRole('heading',{name:'Café de prueba',exact:true}).count(),1);
    await t.test('guarda dirección, zona y horario desde Ajustes en móvil',async()=>{
      env.GOOGLE_MAPS_BROWSER_KEY='test-placeholder-not-a-key';
      let requests=0;
      const script='https://maps.googleapis.com/maps/api/js?**';
      await page.route(script, route=>{
        requests++;
        return route.fulfill({contentType:'application/javascript',body:`
          window.google={maps:{
            Map:class{setCenter(){} fitBounds(){} addListener(_kind,callback){
              document.getElementById('store-map').addEventListener('click',()=>callback({latLng:{lat:()=>41.15,lng:()=>1.12}}));
            }},
            Marker:class{setPosition(){} setVisible(){}},
            Circle:class{setCenter(){} setRadius(m){document.getElementById('store-map').dataset.radius=m;}
              setVisible(v){document.getElementById('store-map').dataset.visible=v;} getBounds(){return {};}}
          }};
          window.pidePagaMapsReady();`});
      });
      await page.getByRole('link',{name:'Ajustes',exact:true}).click();
      const form=page.getByRole('region',{name:'Ubicación, reparto y horario'});
      await form.waitFor();
      assert.equal(await form.locator('[data-settings-fold][open]').count(),1);
      assert.equal(await form.locator('[data-settings-fold="1"] summary').getAttribute('aria-expanded'),'true');
      const preview=form.locator('.settings-preview');
      const range=form.getByRole('slider',{name:'Radio de reparto'});
      await form.getByLabel('Dirección',{exact:true}).fill('Carrer de prova 22, Reus');
      assert.equal(await range.isVisible(),false);
      await form.getByRole('checkbox',{name:'Reparto a domicilio'}).check();
      await range.waitFor();
      await range.fill('7');
      assert.equal(await form.locator('output[for=store-radius]').innerText(),'7 km');
      await form.getByLabel('Gastos de envío').fill('2,90');
      await form.getByLabel('Envío gratis desde').fill('35,00');
      assert.match(await preview.innerText(),/7 km.*2,90.*35,00/);
      assert.doesNotMatch(await preview.innerText(),/Carrer de prova/);
      await form.getByLabel('Pedido mínimo').fill('-1');
      assert.ok(await form.getByRole('button',{name:'Guardar ajustes'}).isDisabled());
      await form.getByLabel('Pedido mínimo').fill('12,00');
      await form.getByRole('button',{name:'Guardar ajustes'}).click();
      await form.getByRole('alert').getByText(/indica la dirección y sitúa/).waitFor();
      await form.getByLabel('Latitud',{exact:true}).fill('41,1498');
      await form.getByLabel('Longitud',{exact:true}).fill('1,1055');
      await form.locator('[data-settings-fold="4"] summary').click();
      assert.equal(await form.locator('[data-settings-fold="1"]').getAttribute('open'),null);
      const monday=form.getByRole('group',{name:'Lunes',exact:true});
      await monday.getByRole('switch',{name:'Abrir el lunes'}).check();
      await monday.getByLabel('Apertura 1').fill('09:00');
      await monday.getByLabel('Cierre 1').fill('17:00');
      page.once('dialog',dialog=>dialog.accept());
      await form.getByRole('button',{name:'Copiar lunes a laborables'}).click();
      const tuesday=form.getByRole('group',{name:'Martes',exact:true});
      assert.equal(await tuesday.getByRole('switch',{name:'Abrir el martes'}).isChecked(),true);
      assert.equal(await tuesday.getByLabel('Apertura 1').inputValue(),'09:00');
      assert.equal(await form.getByRole('switch',{name:'Abrir el sábado'}).isChecked(),false);
      assert.equal(await monday.getByLabel('Apertura 2').isVisible(),false);
      await page.locator('main[data-workspace]').evaluate(el=>el.setAttribute('data-e2e-same-document','true'));
      await form.getByRole('button',{name:'Guardar ajustes'}).click();
      await form.getByRole('status').getByText('Ajustes guardados.').waitFor();
      assert.equal(await page.locator('main[data-workspace]').getAttribute('data-e2e-same-document'),'true');
      assert.equal(await form.getByLabel('Dirección',{exact:true}).inputValue(),'Carrer de prova 22, Reus');
      assert.equal(await range.inputValue(),'7');
      assert.match(await form.locator('[data-preview-hours]').innerText(),/Lunes 09:00/);
      await form.locator('[data-settings-fold="4"] summary').click();
      assert.equal(await monday.getByLabel('Apertura 1').inputValue(),'09:00');
      await form.locator('[data-settings-fold="1"] summary').click();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      assert.equal(await form.getByRole('button',{name:'Cargar Google Maps'}).isVisible(),false);
      const map=page.frameLocator('iframe[title="Google Maps · Ubicación de la tienda"]').locator('#store-map');
      await page.frameLocator('iframe[title="Google Maps · Ubicación de la tienda"]').locator('#store-map[data-radius="7000"]').waitFor();
      assert.ok(requests>=1,'NOCTIVA inicia el mapa al abrir Ajustes');
      await map.click();
      await page.waitForFunction(()=>document.querySelector('[name=latitude]')?.value==='41.1500000');
      await form.getByRole('checkbox',{name:'Reparto a domicilio'}).uncheck();
      assert.equal(await range.isVisible(),false);
      await page.frameLocator('iframe[title="Google Maps · Ubicación de la tienda"]').locator('#store-map[data-visible="false"]').waitFor();
      await page.unroute(script);
      delete env.GOOGLE_MAPS_BROWSER_KEY;
    });
    await page.getByRole('link',{name:'Volver a Mis tiendas'}).click();
    await page.getByRole('link',{name:'Pide-Paga · Administración',exact:true}).click();
    await page.getByRole('heading',{name:'Café de prueba',exact:true}).waitFor();
    await page.getByRole('link',{name:'Volver a Mis tiendas'}).click();
    await page.getByRole('link',{name:'NOCTIVA',exact:true}).click();
    const newProduct=page.getByRole('link',{name:'Nuevo producto',exact:true});
    const shopBack=page.getByRole('link',{name:'Volver a Mis tiendas',exact:true});
    const [shopBackBox,initialInventoryBox]=await Promise.all([shopBack.boundingBox(),page.getByRole('region',{name:'Productos',exact:true}).boundingBox()]);
    assert.ok(shopBackBox && initialInventoryBox && shopBackBox.y>=initialInventoryBox.y+initialInventoryBox.height);
    await shopBack.click();
    await page.waitForURL(localOrigin+'/mis-tiendas');
    await page.getByRole('link',{name:'NOCTIVA',exact:true}).click();
    await newProduct.click();
    await checkMerchantTabBackLinks(page);
    await page.getByRole('navigation',{name:'Opciones de tienda'}).getByRole('link',{name:'Productos',exact:true}).click();
    await page.waitForURL(localOrigin+'/tiendas/noctiva');
    await newProduct.click();
    await page.getByRole('heading',{name:'Nuevo producto',exact:true}).waitFor();
    const measureProductForm=async current=>{
      const selectors=['#name','[data-product-picker]','#description','#ingredients','#quantity','#unit','#price','#initial-stock','#initial-sale','.product-edit-actions>button[form=product-form]','.product-edit-actions>a'];
      const boxes=Object.fromEntries(await Promise.all(selectors.map(async sel=>[sel,await current.locator(sel).boundingBox()])));
      assert.ok(Object.values(boxes).every(Boolean));
      const [name,photo,description,ingredients,quantity,unit,price,stock,sale,save,cancel]=selectors.map(k=>boxes[k]);
      const near=(a,b)=>Math.abs(a-b)<3;
      const bottom=b=>b.y+b.height;
      assert.ok([quantity,unit,price,stock,sale,save,cancel].every(b=>b.height>=48),JSON.stringify(boxes));
      assert.ok(near(quantity.y,unit.y)&&unit.x>quantity.x&&unit.width>=quantity.width&&price.y>=bottom(quantity),JSON.stringify(boxes));
      assert.ok(stock.x<sale.x&&near(stock.y,sale.y)&&near(stock.width,sale.width),JSON.stringify(boxes));
      const preview=await current.locator('.product-customer-preview').boundingBox();
      assert.ok(description.y>=bottom(name)&&ingredients.y>=bottom(description)&&preview&&preview.y>=Math.max(bottom(ingredients),bottom(sale)));
      assert.ok(await current.locator('#description,#ingredients').evaluateAll(fields=>fields.every(field=>
        parseFloat(getComputedStyle(field).height)>=3*parseFloat(getComputedStyle(field).lineHeight))));
      assert.equal(await current.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      if((await current.viewportSize()).width>=900)assert.ok(name.x<photo.x);
      else assert.ok(photo.y>=bottom(ingredients)&&quantity.y>=bottom(photo),JSON.stringify(boxes));
      return {save,cancel};
    };
    await t.test('agrupa Nuevo producto y deja la vista previa al final sin desbordamientos',async()=>{
      try{
        for(const width of [360,430,1366]){
          await page.setViewportSize({width,height:820});
          await measureProductForm(page);
        }
      }finally{await page.setViewportSize({width:390,height:844});}
    });
    await page.getByLabel('Nombre del producto').fill('Fermentado de prueba');
    await page.getByLabel('Descripción').fill('Producto ficticio para probar el alta.');
    await page.getByLabel('Ingredientes').fill('Leche');
    await page.getByLabel('Cantidad por producto').fill('250');
    await page.getByLabel('Unidad',{exact:true}).selectOption('g');
    await page.getByLabel('Precio (€)').fill('3,50');
    const upload=page.getByLabel('Foto (opcional)',{exact:true});
    await upload.setInputFiles({name:'invalida.png',mimeType:'image/png',buffer:Buffer.from('es una prueba, no una foto')});
    await page.getByRole('button',{name:'Guardar producto'}).click();
    await page.getByRole('alert').getByText('Usa una foto válida',{exact:false}).waitFor();
    assert.equal(postedStatus,422);
    assert.ok(page.url().endsWith('/productos/nuevo'));
    assert.equal(await page.getByLabel('Nombre del producto').inputValue(),'Fermentado de prueba');
    assert.equal(await page.getByLabel('Descripción').inputValue(),'Producto ficticio para probar el alta.');
    assert.equal(await page.getByLabel('Ingredientes').inputValue(),'Leche');
    assert.equal(await page.getByLabel('Cantidad por producto').inputValue(),'250');
    assert.equal(await page.getByLabel('Unidad').inputValue(),'g');
    assert.equal(await page.getByLabel('Precio (€)').inputValue(),'3,50');
    const capture=process.env.CATALOG_CAPTURE_DIR;
    const headerCapture=process.env.HEADER_CAPTURE_DIR;
    if(headerCapture)await mkdir(headerCapture,{recursive:true});
    if(capture) {
      await mkdir(capture,{recursive:true});
      await page.screenshot({path:join(capture,'noctiva-foto-rechazada-datos-conservados.png'),fullPage:true});
    }
    const dataUrl=await page.evaluate(()=>{
      const canvas=document.createElement('canvas');
      canvas.width=1400;canvas.height=1000;
      const ctx=canvas.getContext('2d');
      const img=ctx.createImageData(canvas.width,canvas.height);
      let random=0x9f99fa54;
      for(let i=0;i<img.data.length;i+=4){
        random^=random<<13;random^=random>>>17;random^=random<<5;
        img.data[i]=random&255;img.data[i+1]=(random>>>8)&255;img.data[i+2]=(random>>>16)&255;img.data[i+3]=255;
      }
      ctx.putImageData(img,0,0);
      return canvas.toDataURL('image/png');
    });
    const large=Buffer.from(dataUrl.split(',')[1],'base64');
    assert.ok(large.length>1_500_000);
    await upload.setInputFiles({name:'grande.png',mimeType:'image/png',buffer:large});
    if(capture) {
      await mkdir(capture,{recursive:true});
      await page.screenshot({path:join(capture,'noctiva-nuevo-producto.png'),fullPage:true});
    }
    await page.getByRole('button',{name:'Guardar producto'}).click();
    await page.getByRole('status').getByText('Producto guardado en tu tienda.').waitFor();
    assert.equal(postedOrigin,localOrigin,'el POST desde el navegador debe presentar el Origin válido');
    assert.equal(postedStatus,201);
    assert.equal(uploadedMime,'image/jpeg');
    assert.ok(uploadedBytes>0 && uploadedBytes<1_500_000);
    assert.equal(new URL(page.url()).pathname,'/tiendas/noctiva');
    const card=page.locator('.catalog-grid').getByRole('link',{name:'Fermentado de prueba',exact:true});
    const widths=[320,360,390,800];
    async function thumbnailSizes(link) {
      const pairs=[];
      for(const width of widths) {
        await page.setViewportSize({width,height:844});
        const box=await link.locator('img').boundingBox();
        assert.ok(box && box.width>0 && box.width<=160 && box.height<=121,
          `miniatura acotada en viewport de ${width}px`);
        pairs.push([box.width,box.height]);
      }
      await page.setViewportSize({width:390,height:844});
      return pairs;
    }
    await card.waitFor();
    assert.equal(await card.locator('img').count(),1);
    const withOne=await thumbnailSizes(card);
    if(capture) await page.screenshot({path:join(capture,'noctiva-producto-guardado.png'),fullPage:true});
    await card.click();
    await page.getByRole('heading',{name:'Fermentado de prueba',exact:true}).waitFor();
    assert.equal(await page.getByLabel('Descripción').inputValue(),'Producto ficticio para probar el alta.');
    assert.equal(await page.getByLabel('Precio (€)').inputValue(),'3,50');
    assert.equal(await page.getByLabel('Ingredientes').inputValue(),'Leche');
    assert.equal(await page.getByLabel('Cantidad por producto').inputValue(),'250');
    assert.equal(await page.getByLabel('Unidad').inputValue(),'g');
    if(capture) await page.screenshot({path:join(capture,'noctiva-ficha-producto.png'),fullPage:true});
    await t.test('la foto actual y la vista previa editable conservan la confirmación de borrado', async()=>{
      const detail=await context.newPage();
      try {
        for(const [width,height] of [[1280,600],[1366,650],[390,844]]){
          await detail.setViewportSize({width,height});
          await detail.goto(page.url());
          assert.equal(await detail.locator('#product-form input[type=checkbox]').count(),0);
          assert.ok(await detail.locator('[data-product-preview-image]').isVisible());
          const saveEdit=detail.getByRole('button',{name:'Modificar producto'});
          const nameField=detail.getByLabel('Nombre del producto');
          assert.ok(await saveEdit.isDisabled());
          await nameField.fill('Cambio temporal');
          assert.ok(await saveEdit.isEnabled());
          await nameField.fill('Fermentado de prueba');
          assert.ok(await saveEdit.isDisabled());
          assert.equal(await detail.getByLabel('Foto (opcional)',{exact:true}).evaluate(el=>el.files.length),0);
          assert.equal(await detail.getByLabel('En inventario',{exact:true}).inputValue(),'0');
          assert.equal(await detail.getByLabel('A la venta',{exact:true}).inputValue(),'0');
          await measureProductForm(detail);
          assert.ok(await detail.locator('[data-product-upload-image]').isVisible());
          const trash=detail.getByRole('button',{name:'Borrar producto'});
          assert.ok((await trash.boundingBox())?.width>=48);
          await trash.click();
          const confirm=detail.getByRole('dialog',{name:'¿Seguro que quieres eliminar este producto?'});
          assert.ok(await confirm.getByRole('button',{name:'Enviar a la papelera'}).isVisible());
          await confirm.getByRole('button',{name:'Cancelar',exact:true}).click();
          assert.equal(await confirm.isVisible(),false);
          if(headerCapture)await detail.screenshot({path:join(headerCapture,'noctiva-producto-detalle-'+width+'.png')});
        }
      }finally {await detail.close();}
    });

    assert.equal(raw.prepare('SELECT count(*) n FROM store_products').get().n,1);
    const compressed=raw.prepare('SELECT photo,length(photo) bytes FROM store_products').get();
    assert.equal(compressed.bytes,uploadedBytes);
    await page.getByRole('link',{name:'Cancelar',exact:true}).click();
    await page.waitForURL(localOrigin+'/tiendas/noctiva#catalog-heading');
    const nav=page.getByRole('navigation',{name:'Opciones de tienda'});
    const options=nav.getByRole('link');
    const orderCount=nav.getByRole('link',{name:'Pedidos',exact:true});
    const settings=nav.getByRole('link',{name:'Ajustes',exact:true});
    assert.equal(await options.count(),8);
    assert.equal(await nav.getByRole('link',{name:'Productos',exact:true}).getAttribute('aria-current'),'page');
    assert.equal(await orderCount.locator('[data-live-count]').innerText(),'0');
    assert.equal(await page.locator('[data-order-sound],[data-order-volume]').count(),0);
    const sameRow=(left,right)=>left&&right&&left.x+left.width<=right.x&&Math.abs(left.y+left.height/2-right.y-right.height/2)<1;
    for(const width of [320,390,1366]){
      await page.setViewportSize({width,height:844});
      assert.ok(sameRow(await options.first().boundingBox(),await settings.boundingBox()));
      const measured=await nav.evaluate(el=>{
        const first=el.firstElementChild,last=el.lastElementChild;
        const frame=el.getBoundingClientRect();
        // Font metrics and native scrollbars can differ across Chromium builds.
        el.scrollLeft=0;
        const start=first.getBoundingClientRect();
        el.scrollLeft=el.scrollWidth;
        const end=last.getBoundingClientRect();
        el.scrollLeft=0;
        return {startVisible:start.left>=frame.left&&start.right<=frame.right,
          endVisible:end.left>=frame.left&&end.right<=frame.right,startHeight:start.height,endHeight:end.height};
      });
      assert.ok(measured.startVisible&&measured.endVisible,`ambos extremos accesibles a ${width}px`);
      assert.ok(measured.startHeight>=44&&measured.endHeight>=44);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await page.setViewportSize({width:390,height:844});
    await settings.click();
    await page.getByRole('region',{name:'Ajustes de avisos'}).waitFor();
    assert.equal(await settings.getAttribute('aria-current'),'page');
    assert.equal(await page.locator('.catalog-grid').count(),0);
    const avisos=page.locator('.merchant-settings [data-bell-state]');
    const volume=page.getByRole('slider',{name:'Volumen de avisos'});
    await avisos.waitFor();
    assert.equal(await volume.count(),0);
    await avisos.click();
    await volume.waitFor();
    assert.ok(sameRow(await avisos.boundingBox(),await volume.boundingBox()));
    if(capture)await page.screenshot({path:join(capture,'noctiva-ajustes-avisos.png')});
    await avisos.click();
    assert.equal(await volume.count(),0);
    await newProduct.click();
    await page.getByLabel('Nombre del producto').fill('Segundo producto de prueba');
    await page.getByLabel('Descripción').fill('Otro producto ficticio para comparar miniaturas.');
    await page.getByLabel('Precio (€)').fill('4,00');
    await page.getByLabel('Foto (opcional)',{exact:true}).setInputFiles({
      name:'foto-2.jpg',mimeType:'image/jpeg',buffer:Buffer.from(compressed.photo),
    });
    await page.getByRole('button',{name:'Guardar producto'}).click();
    await page.getByRole('status').getByText('Producto guardado en tu tienda.').waitFor();
    assert.equal(raw.prepare('SELECT count(*) n FROM store_products').get().n,2);
    const sameThumbnails=actual=>actual.every(([w,h],i)=>Math.abs(w-withOne[i][0])<.5&&Math.abs(h-withOne[i][1])<.5);
    assert.ok(sameThumbnails(await thumbnailSizes(card)),'la primera miniatura no cambia cuando hay dos productos');
    const second=page.locator('.catalog-grid').getByRole('link',{name:'Segundo producto de prueba',exact:true});
    assert.ok(sameThumbnails(await thumbnailSizes(second)),
      'las dos miniaturas tienen las mismas dimensiones, salvo redondeo subpíxel');
    if(capture) await page.screenshot({path:join(capture,'noctiva-dos-miniaturas.png'),fullPage:true});
    assert.equal(await page.getByText('VISTA PREVIA · TIENDA',{exact:true}).count(),0);
    const price=card.locator('..').getByLabel('Precio (€)',{exact:true});
    assert.equal(await price.inputValue(),'3,50');
    await page.getByText('MODO TIENDA',{exact:true}).waitFor();
    assert.equal(await page.getByRole('link',{name:/Ver pedido/}).count(),0);
    const panelCover=await page.locator('.client-hero').boundingBox();
    assert.ok(panelCover && panelCover.height<page.viewportSize().height/2);
    const themeSwitch=page.getByRole('button',{name:'Modo claro'});
    const duskCover=page.locator('.client-hero');
    const coverSize=async()=>duskCover.evaluate(el=>[el.clientWidth,el.clientHeight,
      el.querySelector('.client-hero-art').clientWidth,el.querySelector('p:last-child').clientHeight]);
    const nightSize=await coverSize();
    await themeSwitch.click();
    assert.deepEqual(await coverSize(),nightSize);
    assert.ok(await coverParagraphFits());
    async function coverParagraphFits(){
      return duskCover.locator('div:first-child > p:last-child').evaluate(el=>el.clientHeight<=parseFloat(getComputedStyle(el).lineHeight)+1);
    }
    assert.match(await page.locator('html').evaluate(el=>getComputedStyle(el).colorScheme),/only.*light|light.*only/);
    assert.equal(await page.locator('body').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 253, 249)');
    const cover=page.locator('.client-hero');
    assert.equal(await cover.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 243, 228)');
    assert.equal(await cover.evaluate(el=>getComputedStyle(el).color),'rgb(48, 36, 60)');
    assert.match(await cover.locator('.day').evaluate(el=>getComputedStyle(el).filter),/brightness/);
    if(capture)await page.screenshot({path:join(capture,'noctiva-panel-tienda-dia.png')});
    await page.getByRole('button',{name:'Modo oscuro'}).click();
    const nameBox=await card.locator('strong').boundingBox(), priceBox=await price.boundingBox();
    assert.ok(priceBox && nameBox && priceBox.y>=nameBox.y+nameBox.height);
    const trashLink=nav.getByRole('link',{name:'Papelera',exact:true});
    await trashLink.waitFor();
    assert.equal(await page.getByRole('contentinfo').getByRole('link',{name:'Papelera'}).count(),0);
    const logout=page.getByRole('button',{name:'Cerrar sesión de tienda'});
    const logoutBox=await logout.boundingBox();
    const returnBox=await page.getByRole('link',{name:'Volver a Mis tiendas',exact:true}).boundingBox();
    assert.ok(logoutBox && returnBox && returnBox.x<24 && returnBox.x+returnBox.width<logoutBox.x);
    assert.ok(Math.abs((returnBox.y+returnBox.height/2)-(logoutBox.y+logoutBox.height/2))<1);
    await page.locator('.client-top').evaluate(el=>el.setAttribute('data-e2e-same-document','true'));
    const catalog=page.getByRole('region',{name:'Productos'});
    assert.equal(await page.getByRole('region',{name:'Inventario',exact:true}).count(),0);
    const inventoryRow=catalog.getByRole('form',{name:'Existencias de Fermentado de prueba',exact:true});
    const cardStock=inventoryRow.getByLabel('En inventario',{exact:true});
    const cardSale=inventoryRow.getByLabel('A la venta',{exact:true});
    assert.equal(await cardStock.inputValue(),'0');
    for(const width of [360,430,1366]){
      await page.setViewportSize({width,height:844});
      const layout=await inventoryRow.evaluate(form=>{
        const bounds=form.getBoundingClientRect();
        return [...form.querySelectorAll('input:not([type=hidden])')].map(field=>{
          const rect=field.getBoundingClientRect();
          return {x:rect.left,y:rect.top,height:rect.height,right:rect.right,inside:rect.right<=bounds.right,
            mode:field.inputMode};
        });
      });
      assert.equal(layout.length,3);
      assert.ok(layout[0].x<layout[1].x&&layout[1].x<layout[2].x);
      assert.ok(layout.every(field=>field.inside&&field.height>=48&&Math.abs(field.y-layout[0].y)<2),JSON.stringify(layout));
      assert.deepEqual(layout.map(field=>field.mode),['numeric','numeric','decimal']);
      assert.ok(await inventoryRow.getByText('Precio (€)',{exact:true}).isVisible());
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    }
    await page.setViewportSize({width:390,height:844});
    const untouched=second.locator('..');
    const untouchedPrice=untouched.getByLabel('Precio (€)',{exact:true});
    const rowSave=inventoryRow.getByRole('button',{name:'Guardar'});
    assert.equal(await rowSave.isEnabled(),false);
    assert.ok(await untouched.getByRole('button',{name:'Guardar'}).isDisabled());
    await untouchedPrice.fill('4,40');
    assert.ok(await untouched.getByRole('button',{name:'Guardar'}).isEnabled());
    assert.ok(await rowSave.isDisabled());
    await price.fill('4,25');
    await cardStock.fill('-1');
    assert.equal(await rowSave.isEnabled(),false);
    assert.match(await inventoryRow.locator('[data-level-error]').innerText(),/no negativo/);
    await cardStock.fill('2');
    await cardSale.fill('3');
    assert.equal(await rowSave.isEnabled(),false);
    assert.match(await inventoryRow.locator('[data-level-error]').innerText(),/no pueden superar el inventario/);
    await cardSale.fill('1');
    assert.equal(await rowSave.isEnabled(),true);
    await inventoryRow.getByRole('button',{name:'Guardar'}).click();
    await inventoryRow.getByRole('status').getByText('Cambios guardados.').waitFor();
    assert.equal(await inventoryRow.getByRole('button',{name:'Guardado ✓',exact:true}).isDisabled(),true);
    assert.equal(await cardStock.inputValue(),'2');
    assert.equal(await cardSale.inputValue(),'1');
    assert.equal(await price.inputValue(),'4,25');
    assert.equal(await untouchedPrice.inputValue(),'4,40');
    assert.equal(await page.locator('.client-top').getAttribute('data-e2e-same-document'),'true');
    await price.fill('3,50');
    await cardStock.fill('0');
    await cardSale.fill('0');
    await inventoryRow.getByRole('button',{name:'Guardar'}).click();
    await inventoryRow.locator('input[name=previousStock][value="0"]').waitFor({state:'attached'});
    await cardStock.evaluate(el=>{if(el.value!=='0')throw new Error('Las existencias no se reiniciaron');});
    await card.click();
    assert.equal(await page.getByLabel('Nombre del producto').inputValue(),'Fermentado de prueba');
    await page.getByLabel('Precio (€)').fill('3,75');
    const editStock=page.getByLabel('En inventario',{exact:true});
    const editSale=page.getByLabel('A la venta',{exact:true});
    const saveProduct=page.getByRole('button',{name:'Modificar producto',exact:true});
    await editStock.fill('5');
    await editSale.fill('6');
    assert.ok(await saveProduct.isDisabled());
    await page.getByRole('alert').getByText('Las unidades a la venta no pueden superar el inventario.',{exact:false}).waitFor();
    assert.equal(await editSale.inputValue(),'6');
    assert.equal(raw.prepare('SELECT stock_units FROM store_products WHERE name=?').get('Fermentado de prueba').stock_units,0);
    await editSale.fill('1');
    await saveProduct.click();
    await page.getByRole('status').getByText('Cambios guardados.').waitFor();
    assert.equal(new URL(page.url()).pathname,'/tiendas/noctiva');
    assert.equal(await price.inputValue(),'3,75');
    assert.equal(await cardStock.inputValue(),'5');
    assert.equal(await cardSale.inputValue(),'1');
    await card.click();
    await page.locator('[data-product-picker]').waitFor();
    assert.deepEqual(raw.prepare('SELECT photo FROM store_products WHERE name=?').get('Fermentado de prueba').photo,compressed.photo);
    await editStock.fill('7');
    page.once('dialog',dialog=>dialog.accept());
    await page.getByRole('link',{name:'Cancelar',exact:true}).click();
    await page.waitForURL(localOrigin+'/tiendas/noctiva#catalog-heading');
    assert.equal(await cardStock.inputValue(),'5');
    await card.click();
    const deleteProduct=page.getByRole('button',{name:'Borrar producto'});
    await deleteProduct.click();
    const productConfirmation=page.getByRole('dialog',{name:'¿Seguro que quieres eliminar este producto?'});
    await productConfirmation.getByRole('button',{name:'Cancelar',exact:true}).click();
    assert.equal(await productConfirmation.isVisible(),false);
    await deleteProduct.click();
    await productConfirmation.getByRole('button',{name:'Enviar a la papelera',exact:true}).click();
    await page.getByRole('status').getByText('Producto enviado a la papelera.').waitFor();
    assert.equal(await card.count(),0);
    await trashLink.click();
    const trashHeading=page.getByRole('heading',{name:'Papelera',exact:true});
    await trashHeading.waitFor();
    assert.equal(await trashHeading.evaluate(el=>getComputedStyle(el).clipPath),'inset(50%)');
    assert.equal(await trashLink.getAttribute('aria-current'),'page');
    assert.equal(await page.getByText('Al recuperar un producto, vuelve al catálogo de la tienda.',{exact:true}).count(),0);
    await page.getByText('MODO TIENDA',{exact:true}).waitFor();
    assert.equal(await page.locator('.client-hero img').count(),2);
    await page.getByRole('region',{name:'Productos borrados'}).getByRole('button',{name:'Recuperar Fermentado de prueba'}).waitFor();
    assert.equal(await page.getByRole('link',{name:'Volver a productos',exact:true}).count(),0);
    if(capture) await page.screenshot({path:join(capture,'noctiva-papelera.png'),fullPage:true});
    await page.getByRole('navigation',{name:'Opciones de tienda'}).getByRole('link',{name:'Productos',exact:true}).click();
    await page.waitForURL(localOrigin+'/tiendas/noctiva');
    await trashLink.click();
    await page.getByRole('button',{name:'Recuperar Fermentado de prueba'}).click();
    await page.getByRole('status').getByText('Producto recuperado.').waitFor();
    assert.equal(await price.inputValue(),'3,75');
    assert.equal(await card.locator('img').count(),1);
    assert.equal(raw.prepare('SELECT count(*) n FROM store_products WHERE deleted_at IS NOT NULL').get().n,0);
    assert.equal(await cardStock.inputValue(),'5');
    assert.equal(await page.locator('.client-top').getAttribute('data-e2e-same-document'),'true');
    await logout.click();
    await page.waitForURL(localOrigin+'/');
    assert.equal(raw.prepare('SELECT count(*) n FROM merchant_account_sessions').get().n,0);

    const google=page.getByRole('link',{name:'Continuar con Google',exact:true});
    await page.getByLabel('Tipo de acceso').selectOption('client');
    assert.equal(await google.getAttribute('href'),'/auth/google?modo=cliente');
    await page.getByLabel('Recordarme en este dispositivo').check();
    assert.equal(await google.getAttribute('href'),'/auth/google?modo=cliente&recordar=1');
    await page.getByLabel('Recordarme en este dispositivo').uncheck();
    const customerStart=await request(await google.getAttribute('href'));
    const customerState=new URL(customerStart.headers.get('Location')).searchParams.get('state');
    const customerLogin=await request('/auth/google/callback?code=fixture&state='+customerState,
      {headers:{Cookie:customerStart.headers.getSetCookie()[0].split(';')[0]}},1_000_000,
      async()=>({subject:'fixture-customer',email:'customer@gmail.com'}));
    assert.equal(customerLogin.headers.get('Location'),'/comprar');
    const [customerName,customerValue]=customerLogin.headers.getSetCookie().at(-1).split(';')[0].split('=');
    await context.addCookies([{name:customerName,value:customerValue,url:localOrigin,secure:true,httpOnly:true,sameSite:'Lax'}]);
    await page.goto(localOrigin+'/comprar');
    await page.getByRole('link',{name:'NOCTIVA',exact:true}).click();
    await page.getByRole('heading',{name:'La carta'}).waitFor();
    const beforeDock=await page.getByRole('link',{name:/Ver pedido.*0,00/}).boundingBox();
    assert.ok(beforeDock && beforeDock.y+beforeDock.height<=page.viewportSize().height);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true);
    const heroBox=await page.locator('.client-hero').boundingBox();
    assert.ok(heroBox && heroBox.height<page.viewportSize().height/2);
    await checkUnifiedHeader(page,false,'CLIENTE');
    await checkBackLink(page.getByRole('link',{name:'Volver a tiendas',exact:true}),'/comprar');
    const nightImage=page.locator('img.hero.night'),dayImage=page.locator('img.hero.day');
    await nightImage.evaluate(img=>img.decode());
    await dayImage.evaluate(img=>img.decode());
    await page.emulateMedia({colorScheme:'dark'});
    await page.getByRole('button',{name:'Modo claro'}).click();
    assert.equal(await page.getByRole('button',{name:'Modo oscuro'}).getAttribute('aria-pressed'),'true');
    const checkCustomerDay=async()=>{
      assert.match(await page.locator('html').evaluate(el=>getComputedStyle(el).colorScheme),/only.*light|light.*only/);
      const mobile=page.viewportSize().width<=767;
      assert.equal(await page.locator('body').evaluate(el=>getComputedStyle(el).backgroundColor),mobile?'rgb(255, 255, 255)':'rgb(255, 253, 249)');
      assert.equal(await page.locator('meta[name="color-scheme"]').getAttribute('content'),'only light');
      if(mobile)assert.equal(await page.locator('html').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 255, 255)');
      assert.equal(await page.locator('.client-hero').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 243, 228)');
    };
    await checkCustomerDay();
    for(const width of [320,390,1366]){
      await page.setViewportSize({width,height:844});
      await checkCustomerDay();
      const controls=await page.locator('.client-dock').evaluate(footer=>{
        const back=footer.querySelector('.back-link').getBoundingClientRect();
        const count=footer.querySelector('[data-cart-count]').getBoundingClientRect();
        const signOut=footer.querySelector('button').getBoundingClientRect();
        const order=footer.querySelector('[data-open-cart]').getBoundingClientRect();
        const price=footer.querySelector('[data-cart-total]').getBoundingClientRect();
        const icon=footer.querySelector('[data-open-cart] svg').getBoundingClientRect();
        const cy=rect=>(rect.top+rect.bottom)/2;
        return {centerDelta:Math.max(...[back,signOut].map(rect=>Math.abs(cy(rect)-cy(order)))),
          orderCenter:(order.left+order.right)/2,leftGap:order.left-back.right,
          countInside:count.left>=order.left&&count.right<=order.right,
          priceInside:price.left>=order.left&&price.right<=order.right,
          rightGap:signOut.left-order.right,right:signOut.right,iconWidth:icon.width,
          label:footer.querySelector('button').textContent};
      });
      assert.equal(controls.label,'Cerrar sesión');
      assert.ok(controls.centerDelta<2&&controls.leftGap>=0&&controls.countInside&&controls.priceInside&&controls.rightGap>=0&&controls.right<=width,JSON.stringify(controls));
      assert.ok(Math.abs(controls.orderCenter-width/2)<24&&controls.iconWidth>=18,JSON.stringify(controls));
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    }
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.getByText('Segundo producto de prueba',{exact:true}).count(),0);
    assert.equal(await page.getByRole('heading',{name:'Inventario',exact:true}).count(),0);
    await page.getByRole('link',{name:/Fermentado de prueba/}).click();
    await page.getByText('250 g',{exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Modo oscuro'}).getAttribute('aria-pressed'),'true');
    const customerViewport=page.viewportSize();
    const detailPhoto=page.locator('.client-detail .product-photo');
    const detailIntro=page.locator('.noctiva-product-intro');
    assert.equal(await page.getByText('Unidades a la venta',{exact:true}).count(),0);
    await detailPhoto.evaluate(img=>img.decode());
    const mobilePhoto=await detailPhoto.boundingBox(),mobileIntro=await detailIntro.boundingBox();
    assert.ok(mobilePhoto && mobileIntro && mobileIntro.y>=mobilePhoto.y+mobilePhoto.height-1);
    assert.ok(Math.abs(mobilePhoto.x-mobileIntro.x)<1&&Math.abs(mobilePhoto.width-mobileIntro.width)<1);
    await page.setViewportSize({width:1366,height:768});
    await page.evaluate(()=>window.scrollTo(0,0));
    const desktopPhoto=await detailPhoto.boundingBox();
    await checkUnifiedHeader(page,true,'CLIENTE');
    if(headerCapture)await page.screenshot({path:join(headerCapture,'noctiva-cliente-escritorio.png')});
    const desktopCover=await page.locator('.client-hero').boundingBox();
    const desktopAction=await page.getByRole('button',{name:/Añadir al pedido/}).boundingBox();
    const chooser=await page.locator('[data-detail-form]').boundingBox();
    const measures=await page.locator('.noctiva-product-pills').boundingBox();
    assert.ok(desktopPhoto&&desktopPhoto.height<=240);
    assert.ok(desktopCover&&desktopCover.height<=110);
    assert.ok(chooser&&measures&&chooser.x>=desktopPhoto.x+desktopPhoto.width&&measures.y>=desktopPhoto.y+desktopPhoto.height);
    assert.ok(desktopAction&&desktopAction.y+desktopAction.height<=768,'La compra debe quedar visible sin desplazar la ficha de prueba');
    if(capture)await page.screenshot({path:join(capture,'noctiva-cliente-ficha-escritorio.png')});
    await page.setViewportSize(customerViewport);
    await dayImage.evaluate(img=>img.decode());
    await checkCustomerDay();
    if(capture) await page.screenshot({path:join(capture,'noctiva-cliente-ficha-dia.png'),fullPage:true});
    await page.getByRole('button',{name:'Modo oscuro'}).click();
    assert.equal(await page.getByRole('button',{name:'Modo claro'}).getAttribute('aria-pressed'),'false');
    assert.equal(await page.locator('body').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(27, 18, 38)');
    await page.emulateMedia({colorScheme:null});
    const customerBack=page.getByRole('link',{name:'Volver a productos',exact:true});
    await checkBackLink(customerBack,'/comprar/noctiva#customer-products');
    const [customerBackBox,customerDetailBox]=await Promise.all([customerBack.boundingBox(),page.locator('.client-detail').boundingBox()]);
    assert.ok(customerBackBox&&customerDetailBox&&Math.abs(customerBackBox.x-customerDetailBox.x)<2);
    const customerQty=page.getByRole('spinbutton',{name:'Cantidad',exact:true});
    const addCart=page.getByRole('button',{name:/Añadir al pedido/});
    await customerQty.fill('1.5');
    await addCart.click();
    assert.equal(await customerQty.evaluate(i=>i.validity.stepMismatch),true);
    const fixtureSale=raw.prepare("UPDATE store_products SET sale_units=? WHERE name='Fermentado de prueba' AND store_slug='noctiva'");
    fixtureSale.run(2);
    await customerQty.fill('1');
    await addCart.click();
    const cart=page.getByRole('dialog',{name:'Tu pedido',exact:true});
    await page.getByRole('button',{name:'Añadido al pedido ✓'}).waitFor();
    assert.equal(await cart.isVisible(),false);
    assert.ok(page.url().includes('/productos/'));
    await page.getByRole('link',{name:/Ver pedido.*3,75/}).click();
    assert.equal(await cart.evaluate(d=>d.matches(':modal')),true);
    assert.match(await cart.innerText(),/Fermentado de prueba.*1.*3,75.*Total a pagar:\s*3,75/s);
    const [labelBox,amountBox]=await Promise.all([cart.locator('.cart-total span').boundingBox(),cart.locator('.cart-total strong').boundingBox()]);
    assert.ok(labelBox && amountBox && amountBox.x>labelBox.x+labelBox.width);
    const perform=cart.getByRole('button',{name:'Realizar pedido'});
    assert.equal(await perform.isEnabled(),true);
    await cart.getByRole('button',{name:'Aumentar cantidad de Fermentado de prueba'}).click();
    await cart.locator('.cart-total').getByText('7,50 €',{exact:true}).waitFor();
    await cart.getByText('3,75 € por unidad',{exact:true}).waitFor();
    await cart.getByRole('button',{name:'Reducir cantidad de Fermentado de prueba'}).click();
    await cart.locator('.cart-total').getByText('3,75 €',{exact:true}).waitFor();
    fixtureSale.run(1);

    assert.equal(await perform.locator('svg.client-cart-icon').count(),1);
    if(capture) await page.screenshot({path:join(capture,'noctiva-cliente-carrito.png'),fullPage:true});
    await page.locator('.client-top').evaluate(el=>el.setAttribute('data-e2e-same-document','true'));
    const removeCartLine=cart.getByRole('button',{name:'Quitar Fermentado de prueba del carrito'});
    const cartPrice=await cart.locator('.cart-line-price').boundingBox();
    const trashBox=await removeCartLine.boundingBox();
    assert.ok(cartPrice&&trashBox&&cartPrice.y+cartPrice.height<trashBox.y&&trashBox.width>=44&&trashBox.height>=44);
    assert.equal(await removeCartLine.locator('svg').count(),1);
    assert.equal(await removeCartLine.innerText(),'Eliminar');
    await page.emulateMedia({reducedMotion:'no-preference'});
    await removeCartLine.click();
    const removedToast=cart.getByRole('status').filter({hasText:'Producto eliminado.'});
    await removedToast.waitFor();
    assert.deepEqual(await removedToast.evaluate(el=>{
      const css=getComputedStyle(el);return [css.position,css.color,css.borderTopColor,css.animationName];
    }),['fixed','rgb(22, 101, 52)','rgb(21, 128, 61)','platform-toast-in']);
    await cart.getByText('Tu carrito está vacío.',{exact:true}).waitFor();
    await removedToast.waitFor({state:'detached',timeout:4500});
    await cart.getByRole('button',{name:'Deshacer',exact:true}).click();
    await removeCartLine.waitFor();
    assert.match(await cart.locator('.cart-total').innerText(),/3,75/);
    await removeCartLine.click();
    await cart.getByText('Tu carrito está vacío.',{exact:true}).waitFor();

    assert.equal(new URL(page.url()).searchParams.has('quitado'),false);
    await page.emulateMedia({reducedMotion:'reduce'});
    assert.equal(await page.locator('.client-top').getAttribute('data-e2e-same-document'),'true');
    assert.match(await cart.locator('.cart-total').innerText(),/0,00/);
    await cart.getByRole('link',{name:'Volver a la carta',exact:true}).click();
    await page.getByRole('link',{name:'Volver a productos',exact:true}).click();
    await page.getByRole('button',{name:/Añadir Fermentado de prueba/}).click();
    await page.getByRole('link',{name:/Ver pedido.*3,75/}).click();
    await perform.click();
    const receipt=page.locator('[data-order-receipt].platform-toast').filter({hasText:/Pedido de prueba .* recibido. No se ha realizado ningún cobro/});
    await receipt.waitFor();
    assert.equal(await page.locator('.client-top').getAttribute('data-e2e-same-document'),'true');
    await page.waitForFunction(()=>document.activeElement?.id==='customer-products');
    assert.equal(await cart.isVisible(),false);
    assert.equal(await page.locator('[data-order-receipt]').count(),1);
    await page.getByRole('heading',{name:'La carta',exact:true}).waitFor();
    const placed=raw.prepare('SELECT id,total_cents FROM customer_orders').get();
    assert.equal(placed.total_cents,375);
    const remaining=raw.prepare("SELECT stock_units,sale_units FROM store_products WHERE name='Fermentado de prueba'").get();
    assert.deepEqual({...remaining},{stock_units:4,sale_units:0});
    await page.getByText('Agotado',{exact:true}).waitFor();
    assert.equal(new URL(page.url()).searchParams.has('pedido'),false);
    await page.getByRole('link',{name:'Fermentado de prueba',exact:true}).click();
    await page.getByRole('heading',{name:'Fermentado de prueba',exact:true}).waitFor();
    await page.goBack();
    await page.getByRole('heading',{name:'La carta',exact:true}).waitFor();
    assert.equal(await cart.isVisible(),false);
    assert.equal(await page.locator('[data-order-receipt]').count(),0);
    assert.equal(new URL(page.url()).searchParams.has('pedido'),false);
    await page.getByRole('link',{name:/Ver pedido.*0,00/}).click();
    assert.equal(await cart.isVisible(),true);
    const cartBack=cart.getByRole('link',{name:'Volver a la carta',exact:true});
    await checkBackLink(cartBack,'/comprar/noctiva#customer-products');
    await cartBack.click();
    await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();
    await page.waitForURL(localOrigin+'/');

    const secondMerchantStart=await request('/auth/google');
    const merchantState=new URL(secondMerchantStart.headers.get('Location')).searchParams.get('state');
    const secondMerchant=await request('/auth/google/callback?code=fixture&state='+merchantState,
      {headers:{Cookie:secondMerchantStart.headers.getSetCookie()[0].split(';')[0]}},1_000_000,
      async()=>({subject:'fixture-owner',email:owner}));
    const [merchantName,merchantValue]=secondMerchant.headers.getSetCookie().at(-1).split(';')[0].split('=');
    await context.addCookies([{name:merchantName,value:merchantValue,url:localOrigin,secure:true,httpOnly:true,sameSite:'Lax'}]);
    await page.addInitScript(()=>{
      window.fixtureChimeNotes=0;
      const create=AudioContext.prototype.createOscillator;
      AudioContext.prototype.createOscillator=function() {
        window.fixtureChimeNotes++;
        return create.call(this);
      };
    });
    await page.goto(localOrigin+'/tiendas/noctiva?vista=ajustes');
    const soundBell=page.locator('.merchant-settings [data-bell-state]');
    const slashVisible=()=>soundBell.locator('.order-bell-slash').evaluate(el=>getComputedStyle(el).visibility==='visible');
    assert.equal(await soundBell.getAttribute('data-bell-state'),'off');
    assert.equal(await slashVisible(),true);
    assert.equal(await soundBell.locator('.order-bell-red-line').evaluate(el=>getComputedStyle(el).stroke),'rgb(252, 101, 117)');
    assert.equal(await soundBell.locator('.order-bell-emoji').innerText(),'🔔');
    if(capture)await page.screenshot({path:join(capture,'noctiva-campana-tachada.png')});
    await soundBell.click();
    await page.waitForFunction(()=>document.querySelector('[data-bell-state]')?.getAttribute('data-bell-state')==='on');
    await page.waitForFunction(()=>window.fixtureChimeNotes===6);
    assert.equal(await soundBell.getAttribute('data-bell-state'),'on');
    assert.equal(await slashVisible(),false);
    const volumeSlider=page.getByRole('slider',{name:'Volumen de avisos'});
    await volumeSlider.press('Home');
    assert.equal(await soundBell.getAttribute('data-bell-state'),'muted');
    assert.equal(await slashVisible(),true);
    assert.equal(await page.evaluate(()=>window.fixtureChimeNotes),6);
    await volumeSlider.press('End');
    await page.waitForFunction(()=>window.fixtureChimeNotes===12);
    await soundBell.click();
    assert.equal(await volumeSlider.count(),0);
    assert.equal(await soundBell.getAttribute('data-bell-state'),'off');
    assert.equal(await slashVisible(),true);
    assert.equal(await soundBell.getAttribute('aria-label'),'Avisos, sonido desactivado');
    assert.equal(await page.evaluate(()=>window.fixtureChimeNotes),12);
    await soundBell.click();
    await page.waitForFunction(()=>window.fixtureChimeNotes===18);
    assert.equal(await slashVisible(),false);
    if(capture)await page.screenshot({path:join(capture,'noctiva-campana-activa.png')});
    await page.getByRole('link',{name:'Pedidos',exact:true}).click();
    await page.getByRole('heading',{name:'Pedidos de NOCTIVA'}).waitFor();
    assert.equal(await page.locator('[data-order-volume],[data-order-sound],.orders-live summary').count(),0);
    const merchantTheme=page.locator('#theme');
    await page.locator('img.hero.night').evaluate(img=>img.decode());
    await merchantTheme.click();
    assert.equal(await merchantTheme.getAttribute('aria-pressed'),'true');
    await page.locator('img.hero.day').evaluate(img=>img.decode());
    assert.equal(await page.locator('img.hero.day').evaluate(img=>getComputedStyle(img).opacity),'1');
    if(capture) await page.screenshot({path:join(capture,'noctiva-tienda-lista-pedidos-dia.png'),fullPage:true});
    const ref=placed.id.slice(0,8).toUpperCase();
    await page.getByRole('link',{name:'Pedido '+ref,exact:true}).click();
    await page.getByRole('heading',{name:'Pedido '+ref,exact:true}).waitFor();
    await page.getByRole('button',{name:'Modo oscuro',exact:true}).waitFor();
    await page.locator('img.hero.day').evaluate(img=>img.decode());
    await merchantTheme.click();
    assert.equal(await merchantTheme.getAttribute('aria-pressed'),'false');
    await page.locator('img.hero.night').evaluate(img=>img.decode());
    assert.equal(await page.locator('img.hero.night').evaluate(img=>getComputedStyle(img).opacity),'1');
    await page.getByText('Fermentado de prueba',{exact:true}).waitFor();
    assert.match(await page.locator('.cart-total').innerText(),/Total\s*3,75/);
    await checkBackLink(page.getByRole('link',{name:'Volver a pedidos',exact:true}),'/tiendas/noctiva/pedidos');
    if(capture) await page.screenshot({path:join(capture,'noctiva-tienda-detalle-pedido.png'),fullPage:true});
    const board=await context.newPage();
    await board.goto(localOrigin+'/tiendas/noctiva/pedidos');
    await checkMerchantTabBackLinks(board);
    await board.evaluate(()=>{document.documentElement.dataset.keptPage='board';});
    await page.bringToFront();
    assert.equal(await page.locator('[data-order-volume],[data-order-sound],.orders-live summary').count(),0);
    await page.getByRole('heading',{name:'Pedido '+ref,exact:true}).click();
    await page.evaluate(()=>{document.documentElement.dataset.keptPage='detail';});
    const displayed=page.url();
    const notesBeforeOrder=await page.evaluate(()=>window.fixtureChimeNotes);
    const otherCustomerStart=await request('/auth/google?modo=cliente');
    const nextCustomerState=new URL(otherCustomerStart.headers.get('Location')).searchParams.get('state');
    const otherCustomer=await request('/auth/google/callback?code=fixture&state='+nextCustomerState,
      {headers:{Cookie:otherCustomerStart.headers.getSetCookie()[0].split(';')[0]}},1_000_000,
      async()=>({subject:'fixture-other-customer',email:'other@gmail.com'}));
    const otherHeaders={Cookie:otherCustomer.headers.getSetCookie().at(-1).split(';')[0],Origin:origin};
    raw.prepare("UPDATE store_products SET stock_units=1,sale_units=1 WHERE name='Segundo producto de prueba'").run();
    const secondProduct=raw.prepare("SELECT id FROM store_products WHERE name='Segundo producto de prueba'").get();
    assert.equal((await request('/comprar/noctiva/productos/'+secondProduct.id+'/anadir',
      {method:'POST',headers:otherHeaders,body:new URLSearchParams({quantity:'1'})})).status,303);
    const secondId=crypto.randomUUID();
    assert.equal((await request('/comprar/noctiva/realizar-pedido',
      {method:'POST',headers:otherHeaders,body:new URLSearchParams({pedido:secondId,total:'400'})})).status,303);
    await page.locator('[data-order-notice]').getByText('Nuevo pedido.').waitFor();
    await page.waitForFunction(before=>window.fixtureChimeNotes===before+6,notesBeforeOrder);
    assert.equal(page.url(),displayed);
    assert.equal(await page.locator('html').getAttribute('data-kept-page'),'detail');
    assert.match(await page.getByRole('heading',{name:'Pedido '+ref}).innerText(),/Pedido /);
    if(capture) await page.screenshot({path:join(capture,'noctiva-aviso-sin-recargar.png'),fullPage:true});
    await board.bringToFront();
    await board.getByRole('link',{name:'Pedido '+secondId.slice(0,8).toUpperCase(),exact:true}).waitFor();
    assert.equal(await board.locator('html').getAttribute('data-kept-page'),'board');

    // Ejercita el catálogo e ilustraciones exactos de la publicación, en la base desechable.
    raw.exec(await readFile(new URL('../../drizzle/0012_noctiva_demo_products.sql',import.meta.url),'utf8'));
    const [buyerName,buyerValue]=otherCustomer.headers.getSetCookie().at(-1).split(';')[0].split('=');
    await context.addCookies([{name:buyerName,value:buyerValue,url:localOrigin,secure:true,httpOnly:true,sameSite:'Lax'}]);
    const preview=await context.newPage();
    await preview.goto(localOrigin+'/comprar/noctiva');
    await preview.getByRole('link',{name:'Natural',exact:true}).waitFor();
    await preview.locator('.catalog-grid img').evaluateAll(imgs=>Promise.all(imgs.map(img=>{img.loading='eager';return img.decode();})));
    await preview.locator('img.hero.night').evaluate(img=>img.decode());
    assert.equal(await preview.locator('.catalog-grid > li').count(),4);
    await preview.getByText('Agotado',{exact:true}).waitFor();
    assert.equal(await preview.getByRole('dialog').count(),0);
    const previewUrl=preview.url();
    await preview.getByRole('button',{name:'Añadir Natural',exact:true}).click();
    await preview.getByRole('link',{name:/Ver pedido.*3,20/}).waitFor();
    assert.equal(preview.url(),previewUrl);
    await preview.getByRole('link',{name:'Natural',exact:true}).click();
    await preview.locator('.client-extra-tile').filter({hasText:'Canela'}).click();
    await preview.getByRole('button',{name:'Aumentar cantidad'}).click();
    assert.match(await preview.locator('[data-subtotal]').innerText(),/7,00/);
    await preview.getByRole('button',{name:/Añadir al (?:carrito|pedido)/}).click();
    await preview.getByRole('link',{name:/Ver pedido.*10,20/}).click();
    const cinnamonBadge=preview.getByRole('dialog').locator('.noctiva-cart-extra').filter({hasText:'Canela'});
    await cinnamonBadge.getByText('Canela',{exact:true}).waitFor();
    assert.match(await cinnamonBadge.locator('[data-cart-extra-price]').innerText(),/\+0,30/);
    if(capture)await preview.screenshot({path:join(capture,'noctiva-carrito-modal.png')});
    await preview.keyboard.press('Escape');
    assert.equal(await preview.getByRole('dialog').count(),0);
    assert.equal(await preview.locator('[data-open-cart]').evaluate(el=>el===document.activeElement),true);
    await preview.getByRole('link',{name:'Volver a productos',exact:true}).click();
    await preview.getByRole('link',{name:'Natural',exact:true}).waitFor();
    if(capture)await preview.screenshot({path:join(capture,'noctiva-carta-productos-demo.png')});
    await t.test('mantiene pequeñas las fotos de la carta en escritorio sin cambiar el móvil',async()=>{
      const photos=preview.locator('.catalog-grid img');
      const metrics=()=>photos.evaluateAll(imgs=>imgs.map(img=>{
        const {width,height}=img.getBoundingClientRect();
        return {width,height,ratio:getComputedStyle(img).aspectRatio};
      }));
      const mobile=await metrics();
      assert.ok(mobile.length>=3&&mobile.every(p=>p.ratio==='4 / 3'));
      for(const width of [1024,1366,1920]){
        await preview.setViewportSize({width,height:768});
        const desktop=await metrics();
        assert.ok(desktop.length===mobile.length&&desktop.every(p=>p.width<=216&&p.height<=144&&p.ratio==='3 / 2'),`miniaturas acotadas a ${width}px`);
      }
      await preview.setViewportSize({width:390,height:844});
      assert.deepEqual(await metrics(),mobile);
    });
    await preview.getByRole('link',{name:'Packs',exact:true}).click();
    await preview.locator('.client-categories a[aria-current=true]').filter({hasText:'Packs'}).waitFor();
    assert.equal(await preview.getByRole('link',{name:'Packs',exact:true}).getAttribute('aria-current'),'true');
    assert.equal(await preview.locator('.catalog-grid > li').count(),1);
    await preview.getByRole('link',{name:'Dúo para compartir',exact:true}).click();
    await preview.getByRole('heading',{name:'Dúo para compartir',exact:true}).waitFor();

    for(const migration of ['0014_brasa_barrio_demo','0015_brasa_barrio_owner'])
      raw.exec(await readFile(new URL('../../drizzle/'+migration+'.sql',import.meta.url),'utf8'));
    await preview.goto(localOrigin+'/comprar');
    await preview.getByRole('link',{name:'Brasa & Barrio',exact:true}).click();
    await preview.getByRole('heading',{name:'Brasa & Barrio',exact:true}).waitFor();
    assert.equal(await preview.locator('.catalog-grid li').count(),5);
    await preview.locator('.catalog-grid img').evaluateAll(imgs=>Promise.all(imgs.map(img=>{img.loading='eager';return img.decode();})));
    assert.equal(await preview.locator('.client-hero').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(25, 54, 42)');
    assert.equal(await preview.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    if(capture)await preview.screenshot({path:join(capture,'brasa-barrio-carta-movil.png')});
    await preview.getByRole('link',{name:'Personalizar Brasa de la casa'}).click();
    await preview.getByRole('checkbox',{name:/Queso extra/}).check();
    assert.match(await preview.locator('[data-subtotal]').innerText(),/9,80/);
    await preview.getByRole('button',{name:/Añadir al (?:carrito|pedido)/}).click();
    await preview.getByRole('link',{name:/Ver pedido.*9,80/}).click();
    await preview.getByRole('dialog').getByText('+ Queso extra',{exact:true}).waitFor();
    await board.goto(localOrigin+'/mis-tiendas');
    await board.getByRole('link',{name:'Brasa & Barrio',exact:true}).click();
    await board.getByRole('heading',{name:'Brasa & Barrio',exact:true}).waitFor();
    assert.equal(await board.locator('.catalog-grid li').count(),5);
    await board.getByRole('link',{name:'Pedidos',exact:true}).waitFor();
    assert.equal(await board.locator('[data-order-volume]').count(),0);
    if(capture)await board.screenshot({path:join(capture,'brasa-barrio-panel-tienda.png')});
    await board.getByRole('link',{name:'Puntos de entrega',exact:true}).click();
    await board.getByRole('heading',{name:'Mesas registradas'}).waitFor();
    await board.getByRole('contentinfo').getByRole('link',{name:'Volver a Mis tiendas'}).waitFor();
    await board.getByRole('navigation',{name:'Opciones de tienda'}).getByRole('link',{name:'Papelera'}).waitFor();
    assert.equal(await board.getByRole('link',{name:'Puntos de entrega',exact:true}).getAttribute('aria-current'),'page');
    assert.equal(await board.getByRole('button',{name:'Guardar y generar QR'}).count(),0);
    await checkMerchantTabBackLinks(board);
    await board.getByRole('link',{name:'Nuevo punto',exact:true}).click();
    await board.getByLabel('Número o código de mesa').waitFor();
    await checkMerchantTabBackLinks(board);
    assert.equal(await board.getByRole('heading',{name:'Mesas registradas'}).count(),0);
    assert.equal(await board.getByRole('link',{name:'Nuevo punto',exact:true}).getAttribute('aria-current'),'page');
    await board.locator('.merchant-nav').evaluate(nav=>nav.setAttribute('data-e2e-same-document','true'));
    await board.getByLabel('Número o código de mesa').fill('07');
    await board.getByRole('button',{name:'Guardar y generar QR'}).click();
    const toast=board.getByRole('status').filter({hasText:'Punto guardado'});
    await toast.waitFor();
    assert.equal(new URL(board.url()).searchParams.has('creado'),false,'el enlace queda limpio antes de desaparecer el aviso');
    assert.deepEqual(await toast.evaluate(el=>{
      const css=getComputedStyle(el);return [css.position,css.color,css.borderTopColor];
    }),['fixed','rgb(22, 101, 52)','rgb(21, 128, 61)']);
    assert.equal(await board.getByRole('heading',{name:'Mesas registradas'}).count(),0);
    const merchantDuration=await toast.evaluate(el=>new Promise(resolve=>{
      const start=performance.now();
      const watch=new MutationObserver(()=>{
        if(!el.isConnected){watch.disconnect();resolve(performance.now()-start);}
      });
      watch.observe(el.parentNode,{childList:true});
    }));
    assert.ok(merchantDuration>=2450&&merchantDuration<=4300,`duración en modo tienda: ${merchantDuration} ms`);
    assert.equal(new URL(board.url()).searchParams.has('creado'),false);
    assert.equal(await board.locator('.merchant-nav').getAttribute('data-e2e-same-document'),'true');
    assert.equal(await board.getByLabel('Número o código de mesa').inputValue(),'');
    await board.locator('header.commerce-masthead').evaluate(el=>el.dataset.historySameDocument='true');
    await board.getByRole('link',{name:'Puntos de entrega',exact:true}).click();
    await board.getByRole('heading',{name:'Mesa 07',exact:true}).waitFor();
    await board.goBack();
    await board.getByLabel('Número o código de mesa').waitFor();
    assert.equal(await board.getByText('Punto guardado.',{exact:true}).count(),0);
    assert.equal(new URL(board.url()).searchParams.get('vista'),'nuevo');
    assert.equal(await board.locator('header.commerce-masthead').getAttribute('data-history-same-document'),'true');
    await board.locator('.merchant-nav').evaluate(nav=>nav.setAttribute('data-e2e-same-document','true'));
    await board.getByLabel('Número o código de mesa').fill('07');
    await board.getByRole('button',{name:'Guardar y generar QR'}).click();
    await board.getByRole('alert').getByText(/Ese código ya está registrado/).waitFor();
    const errorToast=board.locator('.platform-toast[data-platform-toast-tone="error"]').filter({hasText:'Ese código ya está registrado'});
    await errorToast.waitFor();
    assert.deepEqual(await errorToast.evaluate(el=>{
      const css=getComputedStyle(el);return [css.position,css.color,css.borderTopColor];
    }),['fixed','rgb(153, 27, 27)','rgb(185, 28, 28)']);
    assert.equal(await errorToast.getAttribute('aria-hidden'),'true','el lector de pantalla ya anuncia el error junto al formulario');
    assert.equal(await board.getByLabel('Número o código de mesa').inputValue(),'07');
    assert.equal(await board.getByLabel('Número o código de mesa').evaluate(el=>el===document.activeElement),true);
    assert.equal(await board.locator('.merchant-nav').getAttribute('data-e2e-same-document'),'true');
    await errorToast.waitFor({state:'detached',timeout:4500});
    await board.getByRole('alert').getByText(/Ese código ya está registrado/).waitFor();
    await board.getByRole('link',{name:'Puntos de entrega',exact:true}).click();
    const thumbnail=board.getByRole('link',{name:'Ampliar QR de Mesa 07'});
    assert.equal(await board.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await thumbnail.click();
    const pointModal=board.getByRole('dialog',{name:'Mesa 07'});
    await pointModal.getByRole('img',{name:'Código QR de Mesa 07'}).waitFor();
    assert.ok(await pointModal.getByRole('img').evaluate(async img=>{await img.decode();return img.clientWidth>150;}));
    await board.keyboard.press('Escape');
    await pointModal.waitFor({state:'hidden'});
    assert.equal(await thumbnail.evaluate(el=>document.activeElement===el),true);
    const openPath=await board.getByRole('link',{name:'Abrir enlace',exact:true}).getAttribute('href');
    await checkQrDownload(board,board.getByRole('link',{name:'Descargar',exact:true}),thumbnail.locator('img'),openPath,'07');
    await board.setViewportSize({width:1366,height:768});
    const [item,qr,actions]=await Promise.all([board.locator('.point-item').boundingBox(),thumbnail.boundingBox(),board.locator('.point-actions').boundingBox()]);
    assert.ok(Math.abs((item.x+item.width/2)-(qr.x+qr.width/2))<2);
    assert.ok(actions.x>=qr.x+qr.width);
    if(capture)await board.screenshot({path:join(capture,'brasa-puntos-escritorio.png')});
    await board.setViewportSize({width:390,height:844});
    const printUrl=await board.getByRole('link',{name:'Imprimir',exact:true}).getAttribute('href');
    assert.match(printUrl,/\/cartel\?imprimir=1$/);
    await context.addInitScript(()=>{window.print=()=>document.documentElement.setAttribute('data-print-called','true');});
    const popup=board.waitForEvent('popup');
    await board.getByRole('link',{name:'Imprimir',exact:true}).click();
    const printed=await popup;
    await printed.locator('html[data-print-called=true]').waitFor({state:'attached'});
    await printed.close();
    await board.goto(localOrigin+printUrl.split('?')[0]);
    await board.getByRole('heading',{name:'Mesa 07',exact:true}).waitFor();
    const qrImage=board.getByRole('img',{name:'Código QR de Mesa 07'});
    assert.match(await qrImage.getAttribute('src'),/\/qr-png$/);
    const printSession=await context.newCDPSession(board);
    await printSession.send('Emulation.setAutoDarkModeOverride',{enabled:true});
    await board.emulateMedia({media:'print',colorScheme:'dark'});
    assert.equal(await board.getByRole('button',{name:'Imprimir cartel'}).isVisible(),false);
    assert.deepEqual(await qrImage.evaluate(async img=>{
      await img.decode();
      const canvas=document.createElement('canvas');
      canvas.width=img.naturalWidth;
      canvas.height=img.naturalHeight;
      const ctx=canvas.getContext('2d');
      ctx.drawImage(img,0,0);
      return [[0,0],[32,32]].map(([x,y])=>Array.from(ctx.getImageData(x,y,1,1).data));
    }),[[255,255,255,255],[0,0,0,255]]);
    if(capture)await board.pdf({path:join(capture,'brasa-cartel-mesa-07.pdf'),width:'125mm',height:'176mm'});
    await printSession.send('Emulation.setAutoDarkModeOverride',{enabled:false});
    await printSession.detach();
    await board.emulateMedia({media:null,colorScheme:null});
    assert.match(await board.getByRole('link',{name:'Descargar QR'}).getAttribute('download'),/07\.png$/);
    if(capture)await board.screenshot({path:join(capture,'brasa-cartel-mesa-07.png')});
    const fromQR=new URL(await board.getByRole('link',{name:'Abrir el enlace del QR'}).getAttribute('href'));
    assert.equal(openPath,fromQR.pathname+fromQR.search);
    await preview.goto(localOrigin+fromQR.pathname+fromQR.search);
    await preview.getByText('Mesa 07',{exact:true}).waitFor();
    await preview.getByRole('link',{name:/Ver pedido.*9,80/}).click();
    await preview.getByRole('dialog').getByRole('button',{name:'Realizar pedido'}).click();
    await preview.locator('[data-order-receipt].platform-toast').getByText('Mesa 07',{exact:true}).waitFor();
    assert.equal(await preview.getByRole('dialog',{name:'Tu pedido'}).isVisible(),false);
    assert.equal(new URL(preview.url()).searchParams.get('punto'),fromQR.searchParams.get('punto'));
    await board.goto(localOrigin+'/tiendas/brasa-y-barrio/pedidos');
    await board.getByText('Mesa 07',{exact:true}).waitFor();
    await board.locator('[data-live-order-list] a').first().click();
    const orderCard=board.getByRole('region',{name:'Resumen del pedido'});
    await orderCard.locator('.order-detail-line').first().waitFor();
    const priorOrderViewport=board.viewportSize();
    for(const width of [320,390,1366]){
      await board.setViewportSize({width,height:768});
      const line=orderCard.locator('.order-detail-line').first();
      const [name,extra,qty,total]=await Promise.all([
        line.locator('.order-line-name').boundingBox(),line.locator('.order-line-extras').boundingBox(),
        line.locator('.order-line-quantity').boundingBox(),line.locator('.order-line-total').boundingBox(),
      ]);
      assert.ok(name&&extra&&qty&&total&&qty.x>=name.x+name.width&&total.x>=qty.x+qty.width);
      assert.ok(Math.abs(name.y-qty.y)<3&&Math.abs(qty.y-total.y)<3);
      if(width>640)assert.ok(extra.x>=name.x+name.width&&Math.abs(extra.y-name.y)<5);
      assert.equal(await board.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      assert.match(await line.innerText(),/Brasa de la casa.*Queso extra.*1 × 9,80.*9,80/s);
    }
    await board.setViewportSize(priorOrderViewport);
    await board.goto(localOrigin+'/tiendas/brasa-y-barrio/puntos');
    await board.locator('.merchant-nav').evaluate(nav=>nav.setAttribute('data-e2e-same-document','true'));
    await board.getByRole('button',{name:'Borrar Mesa 07'}).click();
    await board.getByRole('status').getByText(/Punto enviado a la papelera/).waitFor();
    assert.equal(await board.locator('.merchant-nav').getAttribute('data-e2e-same-document'),'true');
    assert.equal(new URL(board.url()).search,'');
    assert.equal(await board.getByRole('heading',{name:'Mesa 07',exact:true}).count(),0);
    assert.equal((await preview.goto(localOrigin+fromQR.pathname+fromQR.search)).status(),404);
    await board.getByRole('link',{name:'Papelera',exact:true}).click();
    const restorePoint=board.getByRole('button',{name:'Recuperar Mesa 07',exact:true});
    await restorePoint.click();
    await board.getByRole('status').getByText(/Punto recuperado/).waitFor();
    assert.equal(await restorePoint.count(),0);
    assert.equal((await preview.goto(localOrigin+openPath)).status(),200);
    await board.getByRole('link',{name:'Puntos de entrega',exact:true}).click();
    await board.getByRole('button',{name:'Borrar Mesa 07'}).click();
    await board.getByRole('status').getByText(/Punto enviado a la papelera/).waitFor();
    await board.getByRole('link',{name:'Papelera',exact:true}).click();
    const purgePoint=board.getByRole('link',{name:'Eliminar definitivamente Mesa 07',exact:true});
    await purgePoint.click();
    const confirmation=board.getByRole('dialog',{name:'¿Eliminar el punto definitivamente?'});
    await confirmation.waitFor();
    await confirmation.getByRole('button',{name:'Cancelar',exact:true}).click();
    await confirmation.waitFor({state:'hidden'});
    await purgePoint.click();
    await confirmation.getByRole('button',{name:'Eliminar definitivamente',exact:true}).click();
    await purgePoint.waitFor({state:'detached'});
    assert.equal(await board.getByText('Punto eliminado definitivamente.').count(),0);
    assert.equal(await restorePoint.count(),0);
    assert.equal((await preview.goto(localOrigin+openPath)).status(),404);


    await t.test('envía un pedido a la papelera y lo recupera',async()=>{
      await board.emulateMedia({reducedMotion:'no-preference'});
      await board.goto(localOrigin+'/tiendas/noctiva/pedidos');
      const list=board.getByRole('region',{name:'Lista de pedidos'});
      const button=list.getByRole('button',{name:'Enviar pedido '+ref+' a la papelera',exact:true});
      await button.click();
      const toast=board.getByRole('status').filter({hasText:'Pedido enviado a la papelera.'});
      await toast.waitFor();
      const effect=await toast.evaluate(el=>({position:getComputedStyle(el).position,animation:getComputedStyle(el).animationName,transition:getComputedStyle(el).transitionProperty}));
      assert.deepEqual(effect,{position:'fixed',animation:'platform-toast-in',transition:'opacity, transform'});
      assert.equal(await list.getByRole('link',{name:'Pedido '+ref,exact:true}).count(),0);
      await toast.waitFor({state:'detached',timeout:4500});
      assert.equal(new URL(board.url()).searchParams.has('pedido'),false);
      await board.emulateMedia({reducedMotion:'reduce'});
      await board.getByRole('link',{name:'Papelera',exact:true}).click();
      const bin=board.getByRole('region',{name:'Pedidos borrados'});
      await bin.getByRole('button',{name:'Recuperar pedido '+ref,exact:true}).click();
      const restored=bin.getByRole('status').filter({hasText:'Pedido recuperado.'});
      await restored.waitFor();
      assert.equal(await restored.evaluate(el=>getComputedStyle(el).position),'fixed');
      assert.equal(await restored.evaluate(el=>getComputedStyle(el).animationName),'none','respeta el movimiento reducido');
      await restored.waitFor({state:'detached',timeout:4500});
      assert.equal(await bin.getByText('Pedido '+ref,{exact:true}).count(),0);
      await board.getByRole('link',{name:'Pedidos',exact:true}).click();
      await list.getByRole('link',{name:'Pedido '+ref,exact:true}).waitFor();
      await button.waitFor();
    });

    await t.test('confirma y retira definitivamente un pedido de la gestión, sin cancelarlo',async()=>{
      await board.goto(localOrigin+'/tiendas/noctiva/pedidos');
      await board.locator('.client-top').evaluate(nav=>nav.setAttribute('data-e2e-same-document','true'));
      const move=board.getByRole('button',{name:'Enviar pedido '+ref+' a la papelera',exact:true});
      await move.click();
      await move.waitFor({state:'detached'});
      await board.getByRole('link',{name:'Papelera',exact:true}).click();
      const bin=board.getByRole('region',{name:'Pedidos borrados'});
      const cross=bin.getByRole('link',{name:'Eliminar definitivamente pedido '+ref,exact:true});
      const recover=bin.getByRole('button',{name:'Recuperar pedido '+ref,exact:true});
      await cross.click();
      const confirmation=board.getByRole('dialog',{name:'¿Eliminar el pedido definitivamente?'});
      await confirmation.waitFor();
      await confirmation.getByRole('button',{name:'Cancelar',exact:true}).click();
      await confirmation.waitFor({state:'hidden'});
      await recover.waitFor();
      const before=raw.prepare("SELECT stock_units,sale_units FROM store_products WHERE store_slug='noctiva' ORDER BY id").all();
      await cross.click();
      await confirmation.getByRole('button',{name:'Eliminar definitivamente',exact:true}).click();
      await cross.waitFor({state:'detached'});
      assert.equal(await recover.count(),0);
      assert.equal(await board.locator('.client-top').getAttribute('data-e2e-same-document'),'true');
      assert.deepEqual(raw.prepare("SELECT stock_units,sale_units FROM store_products WHERE store_slug='noctiva' ORDER BY id").all(),before);
    });

    await t.test('confirma antes de eliminar un producto y solo retira su fila',async()=>{
      const disposable=crypto.randomUUID();
      raw.prepare(`INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,deleted_at)
        VALUES (?,'noctiva','Producto descartable','Solo pruebas',250,1,1)`).run(disposable);
      await board.goto(localOrigin+'/tiendas/noctiva/productos/papelera');
      const cross=board.getByRole('link',{name:'Eliminar definitivamente Producto descartable',exact:true});
      await cross.click();
      const confirmation=board.getByRole('dialog',{name:'¿Eliminar el producto definitivamente?'});
      await confirmation.waitFor();
      await confirmation.getByRole('button',{name:'Cancelar',exact:true}).click();
      await confirmation.waitFor({state:'hidden'});
      assert.equal(raw.prepare('SELECT id FROM store_products WHERE id=?').get(disposable).id,disposable);
      await cross.click();
      await confirmation.getByRole('button',{name:'Eliminar definitivamente',exact:true}).click();
      await cross.waitFor({state:'detached'});
      assert.equal(raw.prepare('SELECT id FROM store_products WHERE id=?').get(disposable),undefined);
      assert.equal(await board.getByText('Producto eliminado definitivamente.').count(),0);
      assert.equal(await board.getByRole('link',{name:'Volver a productos',exact:true}).count(),0);
    });

    await t.test('pega la barra a la cabecera y oculta los títulos duplicados de NOCTIVA',async()=>{
      const shop=await context.newPage();
      const scenes=[
        ['', 'Productos', '#catalog-heading'],
        ['/productos/nuevo','Nuevo producto','#product-form'],
        ['/pedidos','Pedidos de NOCTIVA','[aria-label="Lista de pedidos"]'],
        ['/puntos','Puntos de recogida','[data-point-panel]'],
        ['/puntos?vista=nuevo','Añadir punto de recogida','form.point-fields'],
      ];
      try{
        for(const width of [390,1366]){
          await shop.setViewportSize({width,height:820});
          for(const [path,title,content] of scenes){
            await shop.goto(localOrigin+'/tiendas/noctiva'+path);
            await shop.locator(content).waitFor();
            const top=await shop.locator('.commerce-masthead').boundingBox();
            const bar=await shop.getByRole('navigation',{name:'Opciones de tienda'}).boundingBox();
            assert.ok(top && bar && Math.abs(bar.y-top.y-top.height)<1,title);
            const heading=shop.getByRole('heading',{name:title,exact:true});
            assert.equal(await heading.evaluate(el=>getComputedStyle(el).clipPath),'inset(50%)',title);
            assert.equal(await shop.getByText(/Registra solo comercios|Catálogo de NOCTIVA\. Solo aparecerá/).count(),0);
            assert.ok(await shop.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          }
        }
      }finally{await shop.close();}
    });

    await t.test('agrupa el QR, los datos y las acciones en la tarjeta de recogida',async()=>{
      const point=await context.newPage();
      try{
        await point.goto(localOrigin+'/tiendas/noctiva/puntos?vista=nuevo');
        for(const width of [390,1366]){
          await point.setViewportSize({width,height:820});
          const [name,code,hint,address,save]=await Promise.all([
            point.getByLabel('Nombre del comercio colaborador',{exact:true}),point.getByLabel('Código del punto',{exact:true}),
            point.locator('#point-code-hint'),point.getByLabel('Dirección (opcional)',{exact:true}),
            point.getByRole('button',{name:'Guardar y generar QR'}),
          ].map(node=>node.boundingBox()));
          assert.ok(name&&code&&hint&&address&&save);
          assert.ok(hint.y>=code.y+code.height-1);
          if(width>=800){
            assert.ok(Math.abs(name.y-code.y)<2&&name.x+name.width<code.x&&name.width>code.width*2);
            assert.ok(Math.abs(address.x-name.x)<2&&Math.abs(save.x-code.x)<2);
            assert.ok(address.y>name.y+name.height&&Math.abs(address.y+address.height-save.y-save.height)<2);
          }else{
            assert.ok(code.y>=name.y+name.height&&address.y>=hint.y+hint.height&&save.y>=address.y+address.height);
          }
          assert.ok(await point.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        }

        await point.getByLabel('Código del punto',{exact:true}).fill('PUNTO-PRUEBA');
        await point.getByLabel('Nombre del comercio colaborador',{exact:true}).fill('Comercio de prueba');
        await point.getByLabel('Dirección (opcional)',{exact:true}).fill('Calle de prueba, 123');
        await point.getByRole('button',{name:'Guardar y generar QR'}).click();
        await point.getByRole('status').getByText('Punto guardado.').waitFor();
        await point.getByRole('link',{name:'Puntos de entrega',exact:true}).click();
        const card=point.locator('.point-item-pickup');
        const print=card.getByRole('link',{name:'Imprimir QR',exact:true});
        await print.waitFor();
        assert.equal(await card.getByRole('link',{name:'Descargar QR',exact:true}).count(),1);
        await point.setViewportSize({width:390,height:820});
        await checkQrDownload(point,card.getByRole('link',{name:'Descargar QR',exact:true}),card.locator('.point-thumb img'),
          await card.getByRole('link',{name:'Abrir enlace',exact:true}).getAttribute('href'),'punto-prueba');
        for(const width of [320,390,740,1366,1920]){
          await point.setViewportSize({width,height:820});
          const [row,list,qr,qrImage,info,actions,trash]=await Promise.all([
            card,point.locator('.point-list'),card.locator('.point-thumb'),card.locator('.point-thumb img'),card.locator('.point-info'),
            card.locator('.point-actions'),card.getByRole('button',{name:/^Borrar/}),
          ].map(el=>el.boundingBox()));
          assert.ok(row&&list&&qr&&qrImage&&info&&actions&&trash);
          assert.ok(qr.x+qr.width<=info.x && info.x-qr.x-qr.width<=13 && row.width<=list.width);
          assert.ok(Math.abs(qr.width-qr.height)<1&&Math.abs(qr.width-qrImage.width-10)<1);
          const controls=await card.locator('.point-actions :is(a,button)').evaluateAll(els=>els.map(el=>{
            const {left,right,top,bottom,width,height}=el.getBoundingClientRect();
            return {left,right,top,bottom,width,height};
          }));
          assert.equal(controls.length,4);
          const cy=r=>(r.top+r.bottom)/2;
          assert.ok(controls.every(r=>r.height>=44&&Math.abs(cy(r)-cy(controls[0]))<1));
          assert.ok(controls.slice(1).every((r,i)=>r.left>=controls[i].right));
          const endGap=row.x+row.width-trash.x-trash.width;
          if(width>=740)assert.ok(endGap>=23&&endGap<=26,`margen derecho del grupo de botones: ${endGap}px`);
          else assert.ok(endGap>=9&&endGap<=12.5);
          if(width>=740){
            assert.ok(info.x+info.width<=actions.x && actions.x-info.x-info.width<=15);
            assert.equal(await print.locator('.point-action-label').isVisible(),true);
          }else{
            assert.ok(actions.y>=qr.y+qr.height&&controls.every(r=>r.width>=44));
            assert.equal(await print.locator('.point-action-label').isVisible(),false);
            assert.equal(await print.locator('.point-action-icon').isVisible(),true);
          }
          if(width>=1366)await point.waitForFunction(()=>{
            const card=document.querySelector('.point-item-pickup'), anchor=document.querySelector('[data-points-width-anchor]');
            return card&&anchor&&Math.abs(card.getBoundingClientRect().right-anchor.getBoundingClientRect().right)<2;
          });
          if(headerCapture&&(width===390||width===1366))await card.screenshot({path:join(headerCapture,'noctiva-qr-compacto-'+width+'.png')});
          assert.ok(await point.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        }
      }finally{await point.close();}
    });

    await t.test('pide dirección solo si el cliente elige entrega a domicilio',async()=>{
      const store='/comprar/noctiva',id=crypto.randomUUID();
      raw.prepare('INSERT INTO store_operating_settings (store_slug,address,latitude,longitude,home_delivery) VALUES (?,?,?,?,1)').run('noctiva','Reus',41.15,1.10);
      raw.prepare('INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units) VALUES (?,?,?,?,?,?,?,?)')
        .run(id,'noctiva','Producto para reparto','Descripción',450,1,2,2);
      const homeContext=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',ignoreHTTPSErrors:true,serviceWorkers:'block'});
      try{
        const start=await request('/auth/google?modo=cliente');
        const state=new URL(start.headers.get('Location')).searchParams.get('state');
        const session=await request('/auth/google/callback?code=fixture&state='+state,
          {headers:{Cookie:start.headers.getSetCookie()[0].split(';')[0]}},1_000_000,
          async()=>({subject:'fixture-home-delivery',email:'buyer-home@gmail.com'}));
        const [name,value]=session.headers.getSetCookie().at(-1).split(';')[0].split('=');
        await homeContext.addCookies([{name,value,url:localOrigin,secure:true,httpOnly:true,sameSite:'Lax'}]);
        const client=await homeContext.newPage();
        await client.goto(localOrigin+store+'/productos/'+id);
        await client.getByRole('button',{name:/Añadir al (?:carrito|pedido)/}).click();
        await client.getByRole('link',{name:/Ver pedido.*4,50/}).click();
        const dialog=client.getByRole('dialog',{name:'Tu pedido'});
        const address=dialog.getByLabel('Dirección para entrega');
        assert.equal(await address.isVisible(),false);
        await dialog.getByRole('button',{name:'Realizar pedido'}).click();
        await dialog.locator('#checkout-point-error').filter({hasText:'Elige un punto de entrega para continuar.'}).waitFor();
        await dialog.getByRole('radio',{name:/A domicilio/}).check();
        assert.equal(await address.isVisible(),true);
        assert.equal(await address.evaluate(el=>el.required),true);
        const before=client.url(),ordersBefore=raw.prepare('SELECT count(*) n FROM customer_orders').get().n;
        await dialog.getByRole('button',{name:'Realizar pedido'}).click();
        const toast=dialog.locator('.platform-toast[data-platform-toast-tone="error"]');
        await toast.waitFor();
        const requiredMessage='Indica la dirección para la entrega a domicilio.';
        assert.equal(await toast.innerText(),requiredMessage);
        assert.equal(await dialog.getByText(requiredMessage,{exact:true}).count(),1);
        assert.equal(await toast.evaluate(el=>getComputedStyle(el).color),'rgb(153, 27, 27)');
        assert.equal(await address.evaluate(el=>el===document.activeElement),true);
        assert.equal(await address.getAttribute('aria-invalid'),'true');
        const duration=await toast.evaluate(el=>new Promise(resolve=>{
          const start=performance.now();
          const watch=new MutationObserver(()=>{
            if(!el.isConnected){watch.disconnect();resolve(performance.now()-start);}
          });
          watch.observe(el.parentNode,{childList:true});
        }));
        assert.ok(duration>=2450&&duration<=4300,`el aviso dura cerca de tres segundos: ${duration} ms`);
        assert.equal(await dialog.getByText(requiredMessage,{exact:true}).count(),0);
        assert.equal(await address.getAttribute('aria-invalid'),'true');
        assert.equal(raw.prepare('SELECT count(*) n FROM customer_orders').get().n,ordersBefore);
        assert.equal(client.url(),before);
        assert.equal(await dialog.isVisible(),true);
        await address.fill('Calle de prueba, 1, Reus');
        await dialog.getByRole('button',{name:'Realizar pedido'}).click();
        const receipt=client.locator('[data-order-receipt].platform-toast');
        await receipt.getByText('A domicilio',{exact:true}).waitFor();
        assert.equal(await dialog.isVisible(),false);
        assert.match(await receipt.innerText(),/Calle de prueba, 1, Reus.*Entrega sujeta a confirmación/);
        const board=await context.newPage();
        await board.setViewportSize({width:1366,height:850});
        try {
          let polls=0;
          await board.route('**/tiendas/noctiva/pedidos/estado?*',route=>
            ++polls===1?route.fulfill({status:404,body:''}):route.continue());
          await board.goto(localOrigin+'/tiendas/noctiva/pedidos');
          const meta=board.locator('.order-list-meta').filter({hasText:'A domicilio'}).first();
          const positions=()=>meta.evaluate(el=>Array.from(el.children).map(child=>child.getBoundingClientRect().toJSON()));
          const [ref,delivery,date]=await positions();
          assert.ok(ref.x<delivery.x&&delivery.x<date.x&&Math.abs(ref.y-date.y)<6);
          for(const width of [1366,1920]){
            await board.setViewportSize({width,height:850});
            await board.waitForFunction(()=>{
              const panel=document.querySelector('[data-order-list-panel]'), anchor=document.querySelector('[data-points-width-anchor]');
              if(!panel||!anchor)return false;
              return Math.abs(panel.getBoundingClientRect().right-anchor.getBoundingClientRect().right)<2;
            });
            const actions=meta.locator('xpath=../div');
            const total=await actions.locator('strong').boundingBox();
            const bin=await actions.getByRole('button',{name:/Enviar pedido/}).boundingBox();
            assert.ok(total&&bin&&bin.x-total.x-total.width>=16);
          }

          await board.setViewportSize({width:390,height:844});
          const [mobileRef,,mobileDate]=await positions();
          assert.ok(mobileDate.y>mobileRef.y);
          assert.ok(await board.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          const error=board.locator('[data-order-check-error].platform-toast[data-platform-toast-tone="error"]');
          await error.waitFor();
          assert.equal(await board.locator('[data-order-check-error]').count(),1);
          assert.equal(await board.locator('[data-order-notice]').innerText(),'');
          const recovered=board.waitForResponse(r=>r.url().includes('/pedidos/estado?')&&r.status()===200);
          await board.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
          await recovered;
          await error.waitFor({state:'detached'});
          assert.equal(await board.locator('[data-order-check-error]').count(),0);
          assert.equal(await meta.count(),1);
        } finally {await board.close();}

      }finally{
        await homeContext.close();
        raw.prepare('DELETE FROM store_operating_settings WHERE store_slug=?').run('noctiva');
      }
    });

    await t.test('agrupa las acciones de tienda en móvil y escritorio',async()=>{
      const desktop=await context.newPage();
      await desktop.setViewportSize({width:1366,height:768});
      try{
        for(const [slug,label] of [['noctiva','NOCTIVA'],['brasa-y-barrio','Brasa & Barrio']]){
          await desktop.goto(localOrigin+'/tiendas/'+slug);
          const shortcuts=desktop.locator('.merchant-nav-link');
          await shortcuts.first().waitFor();
          assert.equal(await shortcuts.count(),8,label);
          if(slug==='noctiva'){
            await checkUnifiedHeader(desktop,true,'TIENDA');
            for(const width of [1024,1920]){
              await desktop.setViewportSize({width,height:768});
              await checkUnifiedHeader(desktop,true,'TIENDA');
            }
            await desktop.setViewportSize({width:1366,height:768});
            const cover=desktop.locator('.client-hero');
            const night=await cover.boundingBox();
            assert.ok(night && night.height<=164,'NOCTIVA: cabecera compacta de tienda en escritorio');
            await desktop.getByRole('button',{name:'Modo claro'}).click();
            if(headerCapture) {
              await desktop.locator('img.hero.day').evaluate(img=>img.decode());
              await desktop.waitForFunction(()=>getComputedStyle(document.querySelector('img.hero.day')).opacity==='1');
              await desktop.screenshot({path:join(headerCapture,'noctiva-tienda-dia-escritorio.png')});
            }
            await checkUnifiedHeader(desktop,true,'TIENDA');
            const day=await cover.boundingBox();
            assert.ok(day && day.height===night.height,'NOCTIVA: la cabecera conserva su tamaño de día y noche');
            await desktop.getByRole('button',{name:'Modo oscuro'}).click();
            if(headerCapture)await desktop.screenshot({path:join(headerCapture,'noctiva-tienda-escritorio.png')});
          }
          const desktopCard=await desktop.locator('.catalog-grid>li').first().boundingBox();
          assert.ok(desktopCard && desktopCard.width>=700 && desktopCard.height<120,JSON.stringify({label,desktopCard}));
          const desktopRow=await desktop.locator('.merchant-nav').boundingBox();
          const desktopButton=await shortcuts.first().boundingBox();
          assert.ok(desktopRow&&desktopRow.width>520,label);
          assert.ok(desktopButton&&desktopButton.width<200&&desktopButton.height>=44,label);
          await board.setViewportSize({width:390,height:844});
          await board.goto(localOrigin+'/tiendas/'+slug);
          const mobileRow=board.locator('.merchant-nav');
          await mobileRow.waitFor();
          if(slug==='noctiva') {
            assert.ok((await board.locator('.client-hero').boundingBox())?.height<=120,'NOCTIVA: cabecera móvil reducida');
            assert.equal(await mobileRow.locator('.merchant-nav-short:visible').count(),8);
            assert.equal(await mobileRow.locator('[aria-current=page]').getAttribute('aria-label'),'Productos');
            await checkUnifiedHeader(board,false,'TIENDA');
            if(headerCapture)await board.screenshot({path:join(headerCapture,'noctiva-tienda-movil.png')});
          }
          const consumed=await mobileRow.evaluate(el=>({right:el.getBoundingClientRect().right,width:document.documentElement.clientWidth}));
          assert.ok(consumed.right<=consumed.width&&consumed.right>=consumed.width-50,label);
          if(capture)await desktop.screenshot({path:join(capture,slug+'-panel-escritorio.png'),fullPage:true});
        }
      }finally{await desktop.close();}
    });

    await t.test('personaliza NOCTIVA con miniaturas redondas y administra extras sin recargar',async()=>{
      raw.exec(await readFile(new URL('../../drizzle/0025_noctiva_trial_extras.sql',import.meta.url),'utf8'));
      await board.goto(localOrigin+'/tiendas/noctiva');
      await board.locator('header.commerce-masthead').evaluate(el=>el.dataset.extrasSameDocument='1');
      await board.getByRole('link',{name:'Extras',exact:true}).click();
      const addExtra=board.getByRole('link',{name:'+ Nuevo extra',exact:true});
      await addExtra.waitFor();
      const largerTrash=await board.locator('.extras-list-layout .trash-purge svg').first().boundingBox();
      assert.equal(largerTrash?.width,26);
      assert.equal(await board.locator('main > h2').getAttribute('class'),'merchant-title sr-only');
      assert.equal(await board.getByText('Los extras activos y disponibles',{exact:false}).count(),0);
      const extrasViewport=board.viewportSize();
      for(const width of [320,390,1366]){
        await board.setViewportSize({width,height:768});
        const [first,create]=await Promise.all([
          board.locator('.extras-list-layout li').first().boundingBox(),addExtra.boundingBox(),
        ]);
        assert.ok(first&&create&&create.height>=44);
        if(width>=800){
          assert.ok(create.x>=first.x+first.width&&create.y<first.y+first.height&&create.y+create.height>first.y);
        }else{
          const layout=await board.locator('.extras-list-layout').boundingBox();
          const cards=await board.locator('.extras-list-layout li').evaluateAll(rows=>rows.map(row=>{
            const {left,right}=row.getBoundingClientRect();return {left,right};
          }));
          assert.ok(layout&&cards.length>=2);
          const edge=layout.x+layout.width;
          assert.ok(create.y+create.height<=first.y&&Math.abs(create.x+create.width-edge)<1);
          assert.ok(cards.every(card=>Math.abs(card.left-layout.x)<1&&Math.abs(card.right-edge)<1));
        }
        const firstExtra=board.locator('.extras-list-layout li').first();
        const label=await firstExtra.locator('.extra-description strong').boundingBox();
        const price=await firstExtra.locator('.extra-list-price').boundingBox();
        assert.ok(label&&price);
        if(width>=800){
          const cells=await Promise.all([
            firstExtra.locator('.extra-photo').boundingBox(),Promise.resolve(label),firstExtra.locator('.extra-state').boundingBox(),
            Promise.resolve(price),firstExtra.locator('.extra-row-actions a').first().boundingBox(),firstExtra.locator('.trash-purge').boundingBox(),
          ]);
          assert.ok(cells.every(Boolean));
          const center=box=>box.y+box.height/2;
          assert.ok(cells.every(box=>Math.abs(center(box)-center(label))<2));
          assert.ok(cells.slice(1).every((box,i)=>box.x>=cells[i].x+cells[i].width-1));
          assert.equal(await firstExtra.locator('.extra-description strong').textContent(),'Semillas de calabaza');
          assert.ok(await firstExtra.locator('.extra-description strong').evaluate(el=>{
            const text=document.createRange();text.selectNodeContents(el);
            const rects=Array.from(text.getClientRects());const cell=el.getBoundingClientRect();
            return rects.length>0&&rects.every(r=>Math.abs(r.top-rects[0].top)<2&&r.right<=cell.right+1)
              &&getComputedStyle(el).textOverflow!=='ellipsis';
          }));

        }else assert.ok(price.y>=label.y+label.height-1);

        assert.equal(await board.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      }
      await board.setViewportSize(extrasViewport);
      await addExtra.click();
      const f=board.locator('[data-extra-form]');
      const checkExtraFormLayout=async width=>{
        await board.setViewportSize({width,height:720});
        const [photo,preview,toggles,active,sold,save,cancel,price,unit]=await Promise.all([
          f.getByLabel('Foto (opcional)',{exact:true}).boundingBox(),f.locator('[data-extra-preview]').boundingBox(),
          f.locator('.extras-toggles').boundingBox(),f.getByLabel('Activo en todos los productos',{exact:true}).boundingBox(),
          f.getByLabel('Producto agotado',{exact:true}).boundingBox(),f.getByRole('button',{name:'Guardar extra'}).boundingBox(),
          f.getByRole('link',{name:'Cancelar',exact:true}).boundingBox(),f.getByLabel('Precio por unidad',{exact:true}).boundingBox(),
          f.getByText('(€)',{exact:true}).boundingBox(),
        ]);
        assert.ok(photo&&preview&&toggles&&active&&sold&&save&&cancel&&price&&unit);
        assert.ok(preview.x>=photo.x+photo.width-1&&unit.x>=price.x+price.width-1);
        assert.ok(sold.y>active.y&&cancel.x>save.x&&Math.abs(cancel.y-save.y)<=2);
        if(width>=800)assert.ok(toggles.x>=preview.x+preview.width&&Math.abs(toggles.y+toggles.height/2-photo.y-photo.height/2)<32);
        else assert.ok(toggles.y>=photo.y+photo.height);
        assert.ok(await board.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      };
      for(const width of [1366,390])await checkExtraFormLayout(width);
      await board.setViewportSize(extrasViewport);

      await f.getByLabel('Nombre',{exact:true}).fill('Coco rallado');
      await f.getByLabel('Nombre corto').fill('Coco');
      await f.getByLabel('Precio por unidad').fill('0,35');
      const uploadPhoto=f.getByLabel('Foto (opcional)',{exact:true});
      const bigPhoto={name:'extra-grande.png',mimeType:'image/png',buffer:large};
      await uploadPhoto.setInputFiles(bigPhoto);
      const thumbnail=f.locator('[data-extra-preview] canvas');
      assert.equal(await thumbnail.evaluate(img=>getComputedStyle(img).borderRadius),'50%');
      await f.getByRole('button',{name:'Guardar extra'}).click();
      await board.getByText('Coco rallado',{exact:true}).waitFor();
      const saved=raw.prepare("SELECT photo_type,length(photo) AS size FROM store_extras WHERE name='Coco rallado'").get();
      assert.match(saved.photo_type,/^image\/(webp|jpeg)$/);
      assert.ok(saved.size>0&&saved.size<200_000,'el original de más de 1,5 MB no se guarda');
      const originalChia=raw.prepare("SELECT photo FROM store_extras WHERE id='_chia'").get().photo;
      const chiaThumb=board.locator('.extras-manager li').filter({hasText:'Semillas de chía'}).locator('img');
      const originalThumb=await chiaThumb.getAttribute('src');
      assert.match(originalThumb,/\?v=1$/);
      await chiaThumb.evaluate(img=>img.decode());
      await board.setViewportSize({width:1366,height:650});
      await board.getByRole('link',{name:'Editar Semillas de chía',exact:true}).click();
      for(const width of [1366,390])await checkExtraFormLayout(width);
      for(const size of [{width:1366,height:650},{width:1150,height:595}]){
        await board.setViewportSize(size);
        await board.evaluate(()=>window.scrollTo(0,0));
        const [name,short,price,unit,save,footer]=await Promise.all([
          f.getByLabel('Nombre',{exact:true}).boundingBox(),f.getByLabel('Nombre corto').boundingBox(),
          f.getByLabel('Precio por unidad',{exact:true}).boundingBox(),f.getByText('(€)',{exact:true}).boundingBox(),f.getByRole('button',{name:'Guardar extra'}).boundingBox(),
          board.getByRole('contentinfo').boundingBox(),
        ]);
        assert.ok(name&&short&&price&&unit&&save&&footer);
        assert.ok(name.x+name.width<short.x&&short.x+short.width<price.x);
        assert.ok(Math.abs(name.y-price.y)<2&&Math.abs(name.y-short.y)<2);
        assert.ok(unit.x>=price.x+price.width&&unit.y>=price.y&&unit.y+unit.height<=price.y+price.height);
        assert.ok(price.width<=110&&save.y+save.height<=footer.y,`formulario entero sin bajar en ${size.width}×${size.height}`);
      }
      await f.getByLabel('Precio por unidad').fill('0,20');
      await uploadPhoto.setInputFiles({name:'dañada.png',mimeType:'image/png',buffer:Buffer.from('no es una foto')});
      await f.getByRole('alert').getByText(/No se pudo abrir la foto/).waitFor();
      await f.getByRole('button',{name:'Guardar extra'}).click();
      const single=f.locator('[role="alert"].platform-toast').filter({hasText:'Los demás campos siguen rellenados'});
      await single.waitFor();
      assert.equal(await f.getByText('Los demás campos siguen rellenados.',{exact:false}).count(),1);
      assert.equal(await single.evaluate(el=>getComputedStyle(el).position),'fixed');
      assert.equal(await f.getByLabel('Precio por unidad').inputValue(),'0,20');
      assert.deepEqual(raw.prepare("SELECT photo FROM store_extras WHERE id='_chia'").get().photo,originalChia);
      assert.ok(bigPhoto.buffer.length>2_000_000);
      const uploadUrl='**/tiendas/noctiva/extras/_chia';
      await board.route(uploadUrl,route=>{
        if(route.request().method()!=='POST')return route.continue();
        const headers=route.request().headers();
        assert.equal(headers.accept,'application/json');
        assert.ok(route.request().postDataBuffer().length<210_000,'solo viaja la foto recortada');
        return route.fulfill({status:413,contentType:'text/plain',body:'Payload too large'});
      });
      await uploadPhoto.setInputFiles(bigPhoto);
      await f.getByRole('button',{name:'Guardar extra'}).click();
      const lastError=f.locator('[role="alert"].platform-toast').filter({hasText:'La foto preparada es demasiado grande'});
      await lastError.waitFor();
      assert.equal(await f.getByText('La foto preparada es demasiado grande para guardarla.',{exact:true}).count(),1);
      assert.equal(await f.getByLabel('Precio por unidad').inputValue(),'0,20');
      await board.unroute(uploadUrl);
      const writeResult=board.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/extras/_chia'));
      await f.getByRole('button',{name:'Guardar extra'}).click();
      const write=await writeResult;
      assert.equal(write.status(),200);
      assert.match(write.headers()['content-type'],/^application\/json/);
      await board.getByText('Semillas de chía',{exact:true}).waitFor();
      const edited=raw.prepare("SELECT price_cents,photo,length(photo) AS size FROM store_extras WHERE id='_chia'").get();
      assert.notDeepEqual(edited.photo,originalChia);
      assert.ok(edited.size>0&&edited.size<200_000);
      assert.equal(edited.price_cents,20);
      const refreshedThumb=await chiaThumb.getAttribute('src');
      assert.match(refreshedThumb,/\?v=2$/);
      assert.notEqual(refreshedThumb,originalThumb);
      assert.deepEqual(await chiaThumb.evaluate(async img=>{
        await img.decode();return [img.naturalWidth,img.naturalHeight];
      }),[320,320]);
      const updatedResponse=await board.request.get(new URL(refreshedThumb,board.url()).href);
      assert.equal(updatedResponse.status(),200);
      assert.deepEqual(await updatedResponse.body(),Buffer.from(edited.photo));
      assert.equal(await board.locator('header.commerce-masthead').getAttribute('data-extras-same-document'),'1');
      const id=raw.prepare("SELECT id FROM store_products WHERE store_slug='noctiva' AND sale_units>=2 AND deleted_at IS NULL AND catalog_visible=1 LIMIT 1").get().id;
      await preview.setViewportSize({width:390,height:844});
      await preview.goto(localOrigin+'/comprar/noctiva/productos/'+id);
      const extras=preview.locator('.client-order-config');
      const strip=extras.locator('.client-extra-grid'),quantity=extras.getByLabel('Cantidad',{exact:true});
      const add=extras.getByRole('button',{name:/Añadir al (?:carrito|pedido)/});
      await strip.waitFor();
      assert.match(await add.innerText(),/Añadir al pedido.*€/s);
      for(const width of [320,390,1366]){
        await preview.setViewportSize({width,height:844});
        const [qLabel,eLabel,q,rail,button,firstPhoto]=await Promise.all([
          extras.locator('.client-qty-label').boundingBox(),extras.getByRole('heading',{name:'Extras',exact:true}).boundingBox(),
          quantity.boundingBox(),strip.boundingBox(),add.boundingBox(),strip.locator('img').first().boundingBox(),
        ]);
        assert.ok(qLabel&&eLabel&&q&&rail&&button&&firstPhoto);
        assert.ok(eLabel.y<firstPhoto.y&&button.y>=rail.y+rail.height);
        assert.equal(await extras.locator('.client-subtotal').count(),0);
        assert.equal(await add.locator('[data-subtotal]').count(),1);
        const metrics=await strip.evaluate(grid=>({
          columns:getComputedStyle(grid).gridTemplateColumns.split(' ').length,
          noOverflow:grid.scrollWidth<=grid.clientWidth+1,
          targets:[...grid.querySelectorAll('label')].map(e=>e.getBoundingClientRect().height),
        }));
        if(width<=390)assert.equal(metrics.columns,2);
        assert.ok(metrics.noOverflow&&metrics.targets.every(height=>height>=44));
        assert.equal(await preview.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      }
      await preview.setViewportSize({width:390,height:844});
      const grow=extras.getByRole('button',{name:'Aumentar cantidad'});
      const shrink=extras.getByRole('button',{name:'Reducir cantidad'});
      const [up,down]=await Promise.all([grow.boundingBox(),shrink.boundingBox()]);
      assert.ok(up&&down&&down.x+down.width<up.x&&Math.abs(up.y-down.y)<2);
      await grow.click();
      assert.equal(await quantity.inputValue(),'2');
      await shrink.click();
      assert.equal(await shrink.isDisabled(),true);
      assert.equal(await quantity.inputValue(),'1');
      const chia=extras.locator('label').filter({hasText:'Chía'}).locator('img');
      assert.match(await chia.getAttribute('src'),/\?v=2$/);
      const tile=extras.locator('label').filter({hasText:'Coco'});
      await tile.locator('.client-extra-tile-content').click();
      assert.equal(await tile.getByRole('checkbox').isChecked(),true);
      assert.equal(await tile.locator('.noctiva-extra-check').isVisible(),true);
      assert.equal(await tile.locator('img').evaluate(async img=>{await img.decode();return [getComputedStyle(img).borderRadius,img.width,img.height,img.naturalWidth,img.naturalHeight].join(',');}),'50%,47,47,320,320');
      assert.equal(await preview.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      const base=raw.prepare('SELECT price_cents FROM store_products WHERE id=?').get(id).price_cents;
      const expected=new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format((base+35)/100);
      assert.equal((await preview.locator('[data-subtotal]').innerText()).replace(/\s/g,' '),expected.replace(/\s/g,' '));
      await board.getByRole('link',{name:'Editar Semillas de chía',exact:true}).click();
      await f.getByRole('checkbox',{name:'Producto agotado',exact:true}).check();
      await f.getByRole('button',{name:'Guardar extra'}).click();
      await board.locator('.extras-manager li').filter({hasText:'Semillas de chía'}).getByText(/Agotado/).waitFor();
      await preview.reload();
      await preview.locator('.client-extra-grid').waitFor();
      assert.equal(await chia.count(),0);
      const del=board.getByRole('link',{name:'Eliminar definitivamente Coco rallado'});
      await del.click();
      const confirmation=board.getByRole('dialog',{name:'Eliminar extra'});
      assert.match(await confirmation.innerText(),/no irá a la papelera/);
      await confirmation.getByRole('button',{name:'Cancelar',exact:true}).click();
      assert.equal(await del.count(),1);
      await del.click();
      await confirmation.getByRole('button',{name:'Eliminar definitivamente',exact:true}).click();
      await del.waitFor({state:'detached'});
      assert.equal(raw.prepare("SELECT count(*) n FROM store_extras WHERE name='Coco rallado'").get().n,0);
      await preview.reload();
      await preview.locator('.client-extra-grid').waitFor();
      assert.equal(await preview.locator('.client-extra-tile').filter({hasText:'Coco'}).count(),0);
    });

  } finally {await browser?.close();server.closeAllConnections();server.close();raw.close();await rm(certDir,{recursive:true,force:true});}
});

test('centra los distintivos de NOCTIVA y conserva sus colores entre carta, ficha y tienda',async()=>{
  const {request,raw,env}=setup();
  let browser;
  try{
    const names=['Yocool PREMIUM','Yocool Helveticus','Yocool Shirota','Yocool Gasseri','Yocool Original Reuteri'];
    const insert=raw.prepare("INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units) VALUES (?,'noctiva',?,?,450,?,5,5)");
    const products=names.map((name,i)=>({name,id:crypto.randomUUID(),order:i+1}));
    for(const {id,name,order} of products)insert.run(id,name,'Producto de prueba',order);
    const colors={
      premium:'rgb(164, 106, 23)',helveticus:'rgb(118, 84, 173)',shirota:'rgb(72, 116, 159)',
      gasseri:'rgb(77, 120, 72)',reuteri:'rgb(162, 92, 41)',
    };
    const start=await request('/auth/google?modo=cliente');
    const callback=await request('/auth/google/callback?code=fixture&state='+new URL(start.headers.get('Location')).searchParams.get('state'),
      {headers:{Cookie:start.headers.getSetCookie()[0].split(';')[0]}},1_000_000,
      async()=>({subject:'fixture-culture-customer',email:'catalogo@example.com'}));
    const cookie=callback.headers.getSetCookie().at(-1).split(';')[0];
    const merchantStart=await request('/auth/google');
    const merchant=await request('/auth/google/callback?code=fixture&state='+new URL(merchantStart.headers.get('Location')).searchParams.get('state'),
      {headers:{Cookie:merchantStart.headers.getSetCookie()[0].split(';')[0]}},1_000_000,
      async()=>({subject:'fixture-culture-merchant',email:owner}));
    const merchantCookie=merchant.headers.getSetCookie().find(c=>c.startsWith('__Host-noctiva-merchant=')).split(';')[0];
    const merchantCatalog=await request('/tiendas/noctiva',{headers:{Cookie:merchantCookie}});
    assert.equal(merchantCatalog.status,200);
    const merchantHtml=await merchantCatalog.text();
    const catalog=await request('/comprar/noctiva',{headers:{Cookie:cookie}});
    assert.equal(catalog.status,200);
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined});
    const page=await browser.newPage({reducedMotion:'reduce'});
    const html=await catalog.text();
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin)return route.abort();
      if(url.pathname==='/tiendas/noctiva')return route.fulfill({contentType:'text/html; charset=utf-8',body:merchantHtml});
      if(url.pathname==='/comprar/noctiva')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
      const asset=url.pathname.startsWith('/comprar/noctiva/productos/')
        ?await request(url.pathname,{headers:{Cookie:cookie}}):url.pathname.startsWith('/tiendas/noctiva/')
        ?await request(url.pathname,{headers:{Cookie:merchantCookie}}):await worker.fetch(new Request(url),env);
      return route.fulfill({status:asset.status,headers:Object.fromEntries(asset.headers),body:Buffer.from(await asset.arrayBuffer())});
    });
    await page.goto(origin+'/comprar/noctiva');
    for(const width of [320,390,1366]){
      await page.setViewportSize({width,height:844});
      await page.mouse.move(0,0);
      for(const light of [false,true]){
        await page.evaluate(light=>document.body.classList.toggle('light',light),light);
        const cards=await page.locator('.catalog-grid>li').evaluateAll(elements=>elements.map(card=>{
          const badge=card.querySelector('.noctiva-culture');
          const picture=card.querySelector('img,.catalog-no-photo');
          const a=card.getBoundingClientRect(),b=badge.getBoundingClientRect(),p=picture.getBoundingClientRect();
          return {centerDelta:Math.abs((b.left+b.right-a.left-a.right)/2),above:b.top<p.top,overlap:b.bottom>p.top,
            fits:b.left>=a.left&&b.right<=a.right,visible:getComputedStyle(card).overflow==='visible',
            tone:badge.dataset.culture,color:getComputedStyle(badge).backgroundColor,text:getComputedStyle(badge).color,bg:getComputedStyle(card).backgroundColor};
        }));
        assert.equal(cards.length,5);
        assert.equal(new Set(cards.map(card=>card.tone)).size,5);
        for(const card of cards){
          assert.equal(card.color,colors[card.tone]);
          assert.equal(card.text,'rgb(255, 255, 255)');
        }
        assert.ok(cards.every(card=>card.centerDelta<1&&card.above&&card.overlap&&card.fits&&card.visible));
        assert.ok(cards.every(card=>card.bg===(light?'rgb(236, 232, 226)':'rgb(41, 37, 31)')));
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      }
    }
    for(const {id} of products){
      await page.goto(origin+'/comprar/noctiva/productos/'+id);
      const badge=page.locator('.noctiva-product-media .noctiva-culture');
      for(const width of [390,1366]){
        await page.setViewportSize({width,height:844});
        for(const light of [false,true]){
          await page.evaluate(light=>document.body.classList.toggle('light',light),light);
          const tone=await badge.getAttribute('data-culture');
          const appearance=await badge.evaluate(el=>{
            const style=getComputedStyle(el);return [style.backgroundColor,style.color];
          });
          assert.deepEqual(appearance,[colors[tone],'rgb(255, 255, 255)']);
        }
      }
    }
    await page.goto(origin+'/tiendas/noctiva');
    for(const width of [390,1366]){
      await page.setViewportSize({width,height:844});
      const badges=await page.locator('.card-product-badges .noctiva-culture').evaluateAll(elements=>elements.map(el=>{
        const style=getComputedStyle(el);return [el.dataset.culture,style.backgroundColor,style.color];
      }));
      assert.equal(badges.length,5);
      assert.equal(new Set(badges.map(([tone])=>tone)).size,5);
      for(const [tone,background,text] of badges){
        assert.equal(background,colors[tone]);
        assert.equal(text,'rgb(255, 255, 255)');
      }
    }
  }finally{await browser?.close();raw.close();}
});

test('ficha Yocool PREMIUM muestra stock real, calcula extras y confirma sin salir',async()=>{
  const {request,raw,env}=setup();
  let browser;
  try {
    const id=crypto.randomUUID(),path='/comprar/noctiva/productos/'+id;
    raw.exec(await readFile(new URL('../../drizzle/0025_noctiva_trial_extras.sql',import.meta.url),'utf8'));
    raw.prepare("UPDATE store_extras SET price_cents=20 WHERE store_slug='noctiva' AND id='_calabaza'").run();
    raw.prepare("INSERT INTO store_products(id,store_slug,name,description,ingredients,price_cents,quantity_milli,unit,created_at,stock_units,sale_units,photo,photo_type) VALUES (?,'noctiva','Yocool PREMIUM','Mezcla','Leche entera, azucar de panela, inulina y cultivos.',650,400000,'g',1,5,3,?,'image/png')").run(id,photo);
    const start=await request('/auth/google?modo=cliente');
    const session=await request('/auth/google/callback?code=fixture&state='+new URL(start.headers.get('Location')).searchParams.get('state'),
      {headers:{Cookie:start.headers.getSetCookie()[0].split(';')[0]}},1_000_000,
      async()=>({subject:'fixture-premium-detail',email:'catalogo@example.com'}));
    const cookie=session.headers.getSetCookie().at(-1).split(';')[0];
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined});
    const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
    page.setDefaultTimeout(7500);
    await page.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin!==origin)return route.abort();
      const method=req.method(),headers={...req.headers(),cookie,...(method==='POST'?{origin}:{})};
      const response=await request(url.pathname+url.search,{method,headers,body:req.postDataBuffer()??undefined})
        ??await worker.fetch(new Request(url,{method,headers,body:req.postDataBuffer()??undefined}),env);
      return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
    });
    await page.goto(origin+path);
    const media=page.locator('.noctiva-product-media');
    await media.getByText('4 cultivos',{exact:true}).waitFor();
    await media.getByText('Quedan 3',{exact:true}).waitFor();
    assert.match(await page.locator('.noctiva-product-intro').innerText(),/100 g de cada uno.*400 g.*6,50.*Elaborado en Reus.*Conservar en frío/s);
    assert.match(await page.locator('.noctiva-product-facts').innerText(),/azúcar de panela.*Contiene leche.*Conservación/s);
    const qty=page.getByRole('spinbutton',{name:'Cantidad'}),plus=page.getByRole('button',{name:'Aumentar cantidad'});
    assert.equal(await qty.getAttribute('max'),'3');
    await plus.click();await plus.click();
    assert.equal(await qty.inputValue(),'3');
    assert.equal(await plus.isDisabled(),true);
    await page.getByRole('button',{name:'Reducir cantidad'}).click();
    await page.getByRole('button',{name:'Reducir cantidad'}).click();
    const tile=page.locator('.client-extra-tile').filter({hasText:'Calabaza'});
    await tile.locator('.client-extra-tile-content').click();
    assert.equal(await tile.getByRole('checkbox').isChecked(),true);
    assert.equal(await tile.locator('.noctiva-extra-check').isVisible(),true);
    assert.equal(await tile.locator('.client-extra-tile-content').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(229, 239, 220)');
    assert.match(await page.locator('.noctiva-product-summary').innerText(),/1 × Yocool PREMIUM.*6,50.*Extras: Calabaza.*0,20.*Total.*6,70/s);
    for(const width of [320,390,1366]){
      await page.setViewportSize({width,height:844});
      const [art,purchase]=await Promise.all([media.boundingBox(),page.locator('.noctiva-product-purchase').boundingBox()]);
      assert.ok(art&&purchase);
      assert.ok(width>800?purchase.x>=art.x+art.width-1:purchase.y>art.y+art.height);
      const button=await page.getByRole('button',{name:/Añadir al pedido.*6,70/}).evaluate(el=>{
        const {left,width,height}=el.getBoundingClientRect();
        const config=el.closest('.client-order-config').getBoundingClientRect();
        return {width,height,configWidth:config.width,rightOffset:Math.abs(left+width-config.right)};
      });
      assert.ok(button.width<=button.configWidth*.95&&button.height>=48&&button.rightOffset<1,JSON.stringify({width,button}));
      assert.equal(await page.locator('.noctiva-product-main').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 246, 233)');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    }
    const post=page.waitForResponse(response=>response.url().endsWith(path+'/anadir')&&response.request().method()==='POST');
    await page.getByRole('button',{name:/Añadir al pedido.*6,70/}).click();
    assert.equal((await post).status(),200);
    await page.getByRole('button',{name:'Añadido al pedido ✓'}).waitFor();
    assert.equal(page.url(),origin+path);
    const updated=page.getByRole('link',{name:/Ver pedido.*6,70/});
    await updated.click();
    const cart=page.getByRole('dialog',{name:'Tu pedido'});
    const pumpkinBadge=cart.locator('.noctiva-cart-extra').filter({hasText:'Calabaza'});
    await pumpkinBadge.getByText('Calabaza',{exact:true}).waitFor();
    assert.match(await pumpkinBadge.locator('[data-cart-extra-price]').innerText(),/\+0,20/);
    assert.equal(await cart.locator('[data-cart-unit-price]').count(),0);
    assert.ok(await cart.locator('.noctiva-cart-photo').isVisible());
    assert.match(await cart.getByRole('button',{name:/Realizar pedido/}).innerText(),/1 artículo.*6,70/);
    assert.ok(await cart.getByText('Pedido de prueba. No se cobrará ningún importe.').isVisible());
    for(const width of [320,390,1366]){
      await page.setViewportSize({width,height:844});
      const [items,checkout]=await Promise.all([cart.locator('.noctiva-cart-items').boundingBox(),cart.locator('.client-order-actions').boundingBox()]);
      assert.ok(items&&checkout);
      assert.ok(width>800?checkout.x>items.x+items.width:checkout.y>=items.y+items.height);
      const over=await cart.evaluate(el=>{
        const edge=el.getBoundingClientRect().left+el.clientWidth;
        return [...el.querySelectorAll('*')].filter(e=>e.getBoundingClientRect().right>edge+1).slice(0,8).map(e=>[e.className,e.getBoundingClientRect().right,edge]);
      });
      assert.equal(await cart.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,`desborda a ${width}px: ${JSON.stringify(over)}`);
    }
    assert.equal(raw.prepare('SELECT units FROM customer_cart_items WHERE product_id=?').get(id).units,1);
    assert.equal(raw.prepare('SELECT sale_units FROM store_products WHERE id=?').get(id).sale_units,3);
    await page.keyboard.press('Escape');
    await page.getByRole('button',{name:/Añadir al pedido.*6,70/}).waitFor();
    raw.prepare('UPDATE store_products SET sale_units=0 WHERE id=?').run(id);
    await page.getByRole('button',{name:/Añadir al pedido.*6,70/}).click();
    await media.getByText('Agotado',{exact:true}).waitFor();
    assert.equal(await page.locator('#cart-quantity').isDisabled(),true);
    assert.equal(await page.locator('[data-detail-form]').isVisible(),false);
    assert.equal(raw.prepare('SELECT units FROM customer_cart_items WHERE product_id=?').get(id).units,1);
  }finally{await browser?.close();raw.close();}
});

test('gestión NOCTIVA a 360 px: editar sin perder cambios, inventario y navegación accesibles',{timeout:45000},async()=>{
  const {request,raw,env}=setup();
  let browser;
  try{
    const id=crypto.randomUUID(),other=crypto.randomUUID();
    const insert=raw.prepare(`INSERT INTO store_products(id,store_slug,name,description,ingredients,price_cents,created_at,
      stock_units,sale_units,catalog_visible,quantity_milli,unit,photo,photo_type) VALUES
      (?,'noctiva',?,'Leche fermentada con cultivos.','Leche entera y cultivos.',450,?,4,3,1,400000,'g',?,?)`);
    const productImage=process.env.MERCHANT_DEMO_PHOTO?await readFile(process.env.MERCHANT_DEMO_PHOTO):photo;
    const productMime=process.env.MERCHANT_DEMO_PHOTO?'image/webp':'image/png';
    insert.run(id,'Yocool Helveticus',2,productImage,productMime);insert.run(other,'Yocool Shirota',1,productImage,productMime);
    const start=await request('/auth/google');
    const auth=await request('/auth/google/callback?code=fixture&state='+new URL(start.headers.get('Location')).searchParams.get('state'),
      {headers:{Cookie:start.headers.getSetCookie()[0].split(';')[0]}},1_000_000,
      async()=>({subject:'fixture-merchant-ux',email:owner}));
    const cookie=auth.headers.getSetCookie().find(c=>c.startsWith('__Host-noctiva-merchant=')).split(';')[0];
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined});
    const page=await browser.newPage({viewport:{width:360,height:800},reducedMotion:'reduce'});
    page.setDefaultTimeout(7500);
    await page.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin!==origin)return route.abort();
      const headers={...req.headers(),cookie};
      const response=await request(url.pathname+url.search,{method:req.method(),headers,body:req.postDataBuffer()??undefined})
        ??await worker.fetch(new Request(url,{method:req.method(),headers}),env);
      return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
    });
    const path='/tiendas/noctiva';
    const capture=process.env.MERCHANT_UX_CAPTURE;
    if(capture)await mkdir(capture,{recursive:true});
    await page.goto(origin+path);
    const nav=page.getByRole('navigation',{name:'Opciones de tienda'}), footer=page.getByRole('contentinfo');
    assert.ok((await page.locator('.client-hero').boundingBox())?.height<=120);
    assert.deepEqual(await nav.locator('.merchant-nav-short:visible').allTextContents(),['Productos','Nuevo','Pedidos','Entrega','Nuevo punto','Extras','Papelera','Ajustes']);
    assert.equal(await nav.locator('[aria-current=page]').getAttribute('aria-label'),'Productos');
    assert.ok(await nav.locator('.merchant-nav-link').evaluateAll(nodes=>nodes.every(el=>el.clientHeight>=46&&el.getAttribute('aria-label'))));
    assert.deepEqual(await footer.locator('.shop-action-short:visible').allTextContents(),['Mis tiendas','Cerrar sesión']);
    assert.ok(await footer.locator('.shop-action-short:visible').evaluateAll(nodes=>nodes.every(el=>getComputedStyle(el).whiteSpace==='nowrap')));
    const first=page.getByRole('form',{name:'Existencias de Yocool Helveticus'});
    const second=page.getByRole('form',{name:'Existencias de Yocool Shirota'});
    const stock=first.getByLabel('En inventario',{exact:true}),sale=first.getByLabel('A la venta',{exact:true}),save=first.getByRole('button',{name:'Guardar'});
    await first.waitFor();
    assert.equal(await save.isDisabled(),true);
    const card=page.getByRole('link',{name:'Yocool Helveticus',exact:true});
    assert.equal(await card.locator('.card-product-badges').innerText(),'Helveticus');
    assert.equal(await card.locator('[data-availability]').count(),0);
    assert.doesNotMatch(await card.innerText(),/Quedan|Queda 1|Visible|Agotado/);
    assert.match(await card.innerText(),/Yocool Helveticus.*400 g · Toca para editar/s);
    const bg=await card.locator('..').evaluate(el=>getComputedStyle(el).backgroundColor);
    assert.equal(bg,'rgb(255, 246, 233)','mantiene el fondo crema de la tarjeta');
    for(const width of [320,360,430,1366,1920]){
      await page.setViewportSize({width,height:800});
      await page.waitForFunction(desktop=>{
        const row=document.querySelector('[data-product-list-panel] .catalog-with-stock>li');
        const panel=document.querySelector('[data-product-list-panel]');
        const anchor=document.querySelector('[data-points-width-anchor]');
        if(!row||!panel||!anchor)return false;
        const expected=(desktop?anchor:panel).getBoundingClientRect().right;
        return Math.abs(row.getBoundingClientRect().right-expected)<1.5;
      },width>=1024);
      const sizes=await first.locator('.card-stock-stepper,.card-price-control').evaluateAll(controls=>controls.map(el=>{
        const box=el.getBoundingClientRect();
        const field=el.closest('[data-card-field]').getBoundingClientRect();
        return {width:box.width,startsWithLabel:Math.abs(box.left-field.left)<1};
      }));
      assert.equal(sizes.length,3);
      assert.ok(sizes.every(el=>el.startsWithLabel&&Math.abs(el.width-(width>=1020?112:76))<1),JSON.stringify({width,sizes}));
      const [formBox,saveBox,inventory,saleField,priceField]=await Promise.all([
        first.boundingBox(),save.boundingBox(),stock.boundingBox(),sale.boundingBox(),first.getByLabel('Precio (€)',{exact:true}).boundingBox()]);
      assert.ok(formBox&&saveBox&&saveBox.width<formBox.width*.8&&saveBox.width<110&&saveBox.height>=38&&saveBox.height<=44);
      assert.ok(inventory&&saleField&&priceField&&Math.abs(inventory.y-saleField.y)<2&&Math.abs(inventory.y-priceField.y)<2);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      assert.equal(await first.locator('[data-card-field=price] [data-card-step]').count(),0);
      assert.equal(await save.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(72, 102, 76)');
      const step=await first.locator('[data-card-step]').first().boundingBox();
      assert.ok(step&&step.width<40&&step.height<=40);
    }
    await page.setViewportSize({width:360,height:800});
    const addInventory=first.getByRole('button',{name:'Aumentar unidades en inventario',exact:true});
    const removeInventory=first.getByRole('button',{name:'Reducir unidades en inventario',exact:true});
    const addSale=first.getByRole('button',{name:'Aumentar unidades a la venta',exact:true});
    const removeSale=first.getByRole('button',{name:'Reducir unidades a la venta',exact:true});
    await addInventory.click();assert.equal(await stock.inputValue(),'5');
    await addSale.click();await addSale.click();assert.equal(await sale.inputValue(),'5');
    assert.equal(await addSale.isDisabled(),true);
    assert.equal(await second.getByRole('button',{name:'Guardar',exact:true}).isDisabled(),true);
    await removeSale.click();await removeSale.click();assert.equal(await sale.inputValue(),'3');
    await removeInventory.click();assert.equal(await stock.inputValue(),'4');
    assert.equal(await save.isDisabled(),true);
    if(capture){
      await page.locator('.catalog-grid img,.hero.night').evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
      await page.screenshot({path:join(capture,'NOCTIVA-gestion-lista-360.png')});
    }
    await stock.fill('5');
    assert.equal(await save.isEnabled(),true);
    assert.equal(await second.getByRole('button',{name:'Guardar'}).isDisabled(),true);
    await sale.fill('6');
    assert.equal(await save.isDisabled(),true);
    assert.match(await first.locator('[data-level-error]').innerText(),/no pueden superar el inventario/);
    await stock.fill('-1');
    assert.equal(await save.isDisabled(),true);
    assert.match(await first.locator('[data-level-error]').innerText(),/no negativo/);
    await page.getByRole('link',{name:'Yocool Helveticus',exact:true}).click();
    const form=page.locator('#product-form'),original=page.locator('[data-product-upload-image]');
    await original.waitFor();
    const name=page.getByLabel('Nombre del producto'), price=page.getByLabel('Precio (€)',{exact:true});
    assert.equal(await name.inputValue(),'Yocool Helveticus');
    const hero=page.locator('img.hero.night');
    if(capture){
      await Promise.all([original.evaluate(img=>img.decode()),hero.evaluate(img=>img.decode())]);
      await page.evaluate(()=>window.scrollTo(0,0));
      await page.screenshot({path:join(capture,'NOCTIVA-gestion-formulario-arriba-360.png')});
    }
    const preview=page.locator('.product-customer-preview');
    assert.match(await preview.innerText(),/4,50.*400 g/s);
    assert.ok(await preview.getByRole('button',{name:'Añadir'}).isDisabled());
    await name.fill('Yocool Shirota edición');
    await price.fill('5,25');
    await page.getByLabel('Cantidad por producto').fill('350');
    await page.getByLabel('Descripción').fill('Texto nuevo para la carta del cliente.');
    assert.match(await preview.innerText(),/Yocool Shirota edición.*Texto nuevo.*5,25.*350 g/s);
    assert.equal(await preview.locator('[data-preview-culture]').innerText(),'Shirota');
    const initial=await original.getAttribute('src');
    assert.equal(initial,`${path}/productos/${id}/foto`);
    assert.equal(await preview.locator('[data-product-preview-image]').getAttribute('src'),initial);
    await form.locator('input[name=photo]').setInputFiles({name:'foto-test.png',mimeType:'image/png',buffer:photo});
    await page.getByRole('button',{name:'Deshacer cambio de foto'}).waitFor();
    const temporarySrc=await preview.locator('[data-product-preview-image]').getAttribute('src');
    assert.match(temporarySrc,/^blob:/);
    assert.equal(await original.getAttribute('src'),temporarySrc);
    await page.getByRole('button',{name:'Deshacer cambio de foto'}).click();
    assert.equal(await original.getAttribute('src'),initial);
    assert.equal(await preview.locator('[data-product-preview-image]').getAttribute('src'),initial);
    await form.locator('#initial-sale').fill('6');
    assert.equal(await page.getByRole('button',{name:'Modificar producto'}).isDisabled(),true);
    await form.locator('#initial-sale').fill('3');
    if(capture){
      await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
      await page.screenshot({path:join(capture,'NOCTIVA-gestion-formulario-abajo-360.png')});
    }
    await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
    const [foot,actions]=await Promise.all([footer.boundingBox(),page.locator('.product-edit-actions').boundingBox()]);
    assert.ok(foot&&actions&&actions.y+actions.height<=foot.y,JSON.stringify({foot,actions}));
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    let warning='';
    page.once('dialog',async dialog=>{warning=dialog.message();await dialog.dismiss();});
    await form.getByRole('link',{name:'Cancelar',exact:true}).click();
    assert.match(warning,/cambios sin guardar/);
    assert.equal(await name.inputValue(),'Yocool Shirota edición');
    await page.getByRole('button',{name:'Borrar producto'}).click();
    const confirm=page.getByRole('dialog',{name:'¿Seguro que quieres eliminar este producto?'});
    assert.ok(await confirm.getByRole('button',{name:'Enviar a la papelera'}).isVisible());
    await confirm.getByRole('button',{name:'Cancelar',exact:true}).click();
    assert.equal(await confirm.isVisible(),false);
    page.once('dialog',dialog=>dialog.accept());
    await nav.getByRole('link',{name:'Productos',exact:true}).click();
    await first.waitFor();
    assert.deepEqual({...raw.prepare('SELECT price_cents,stock_units,sale_units,deleted_at FROM store_products WHERE id=?').get(id)},
      {price_cents:450,stock_units:4,sale_units:3,deleted_at:null});
  }finally{await browser?.close();raw.close();}
});

test('actualiza existencias y retiradas en carta y ficha abiertas sin recargar ni cambiar precios',{timeout:45000},async()=>{
  const {request,raw,env}=setup();
  let browser;
  try{
    const first=crypto.randomUUID(),second=crypto.randomUUID();
    const add=raw.prepare("INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units,catalog_visible) VALUES (?,'noctiva',?,'Ficha',450,1,3,3,1)");
    add.run(first,'Yocool Helveticus');add.run(second,'Yocool Gasseri');
    raw.exec(`INSERT INTO store_extras(store_slug,id,name,label,price_cents,active,sold_out) VALUES
      ('noctiva','_chia','Semillas de chía','Chía',10,1,0),
      ('noctiva','_lino','Semillas de lino','Lino',20,1,0)`);
    const start=await request('/auth/google?modo=cliente');
    const session=await request('/auth/google/callback?code=fixture&state='+new URL(start.headers.get('Location')).searchParams.get('state'),
      {headers:{Cookie:start.headers.getSetCookie()[0].split(';')[0]}},1_000_000,
      async()=>({subject:'fixture-passive-catalogue',email:'catalogo@example.com'}));
    const cookie=session.headers.getSetCookie().at(-1).split(';')[0];
    const staffStart=await request('/auth/google');
    const staffAuth=await request('/auth/google/callback?code=fixture&state='+new URL(staffStart.headers.get('Location')).searchParams.get('state'),
      {headers:{Cookie:staffStart.headers.getSetCookie()[0].split(';')[0]}},1_000_000,
      async()=>({subject:'fixture-availability-owner',email:owner}));
    const staff=staffAuth.headers.getSetCookie().find(c=>c.startsWith('__Host-noctiva-merchant=')).split(';')[0];
    let fault=false;
    const requestCounts=new Map();
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined});
    async function open(path,browserCookie=cookie){
      const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
      page.setDefaultTimeout(7500);
      await page.clock.install();
      await page.addInitScript(()=>{Math.random=()=>.5;});
      await page.route('**/*',async route=>{
        const req=route.request(),url=new URL(req.url());
        if(url.origin!==origin)return route.abort();
        const headers={...req.headers(),cookie:browserCookie};
        if(url.pathname.endsWith('/disponibilidad')){
          requestCounts.set(page,(requestCounts.get(page)??0)+1);
          if(fault)return route.fulfill({status:503,body:'temporarily unavailable'});
        }
        const response=await request(url.pathname+url.search,{method:req.method(),headers,body:req.postDataBuffer()??undefined})
          ??await worker.fetch(new Request(url,{method:req.method(),headers}),env);
        return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
      });
      const initial=browserCookie===cookie?page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/disponibilidad')):null;
      await page.goto(origin+path);
      if(initial){
        assert.equal((await initial).status(),200);
        await page.locator('#client-main').evaluate(el=>el.dataset.keepNode='yes');
      }
      return page;
    }
    const root='/comprar/noctiva',slow='/disponibilidad';
    const list=await open(root), detail=await open(root+'/productos/'+first), board=await open('/tiendas/noctiva',staff);
    async function refresh(page,status=200,elapsed=12200){
      const done=page.waitForResponse(r=>new URL(r.url()).pathname===root+slow);
      await page.clock.fastForward(elapsed);
      assert.equal((await done).status(),status);
      assert.equal(await page.locator('#client-main').getAttribute('data-keep-node'),'yes');
    }
    const tile=detail.locator('.client-extra-tile').filter({hasText:'Chía'});
    const lino=detail.locator('.client-extra-tile').filter({hasText:'Lino'});
    await lino.locator('.client-extra-tile-content').click();
    await detail.getByRole('button',{name:/Añadir al pedido.*4,70/}).click();
    await detail.locator('[data-cart-count]').getByText('1 artículo',{exact:true}).waitFor();
    await lino.locator('.client-extra-tile-content').click();
    await tile.locator('.client-extra-tile-content').click();
    assert.equal(await tile.getByRole('checkbox').isChecked(),true);
    assert.match(await detail.locator('[data-summary-total]').innerText(),/4,60/);
    const row=board.getByRole('form',{name:'Existencias de Yocool Helveticus',exact:true});
    await row.getByLabel('Precio (€)',{exact:true}).fill('9,50');
    const savedPrice=board.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/ajustar-existencias'));
    await row.getByRole('button',{name:'Guardar'}).click();
    assert.equal((await savedPrice).status(),303);
    await board.reload();
    assert.equal(raw.prepare('SELECT price_cents FROM store_products WHERE id=?').get(first).price_cents,950);
    await refresh(list,304);
    assert.match(await list.locator('#price-'+first).innerText(),/4,50/);
    raw.exec("UPDATE store_extras SET sold_out=1 WHERE id='_chia';");
    await refresh(detail);await refresh(list);
    const soldToast=detail.locator('.platform-toast').filter({hasText:'El extra «Chía» se ha agotado y se ha retirado de tu selección.'});
    await soldToast.waitFor();
    assert.equal(await soldToast.getAttribute('data-platform-toast-tone'),'success');
    assert.equal(await tile.getByRole('checkbox').isDisabled(),true);
    assert.equal(await tile.getByRole('checkbox').isChecked(),false);
    assert.equal(await tile.getAttribute('aria-disabled'),'true');
    assert.ok(Number(await tile.evaluate(el=>getComputedStyle(el).opacity))<1);
    assert.match(await detail.locator('[data-summary-total]').innerText(),/4,50/);
    assert.match(await list.locator('#price-'+first).innerText(),/4,50/);
    assert.equal(await list.locator('.platform-toast').count(),0);
    assert.equal(await soldToast.getByRole('button').count(),0,'el aviso lateral no tiene botón de cierre');
    await soldToast.waitFor({state:'detached'});
    await lino.locator('.client-extra-tile-content').click();
    assert.equal(await lino.getByRole('checkbox').isChecked(),true);
    const order=detail.locator('[data-open-cart]');
    await order.click();
    const cart=detail.locator('#customer-cart');
    assert.match(await cart.locator('[data-cart-body]').innerText(),/lino/i);
    raw.exec("DELETE FROM store_extras WHERE id='_lino'; UPDATE store_extras SET sold_out=0 WHERE id='_chia';");
    await refresh(detail);
    await cart.locator('.platform-toast').filter({hasText:'se ha retirado de tu selección y del carrito'}).waitFor();
    assert.equal(await lino.isVisible(),false);
    assert.equal(await tile.getByRole('checkbox').isDisabled(),false);
    assert.equal(await tile.getByRole('checkbox').isChecked(),false);
    assert.match(await cart.locator('.platform-toast').innerText(),/vuelve a estar disponible/);
    assert.equal(await cart.getByText('Lino',{exact:true}).count(),0);
    assert.match(await detail.locator('[data-cart-total]').innerText(),/4,50/,'la retirada no aplica el nuevo precio');
    await detail.keyboard.press('Escape');
    await detail.locator('#cart-quantity').fill('3');
    raw.prepare('UPDATE store_products SET sale_units=2 WHERE id=?').run(first);
    await refresh(detail);
    assert.equal(await detail.locator('#cart-quantity').inputValue(),'2');
    await detail.locator('.platform-toast').filter({hasText:'Hemos ajustado la cantidad'}).waitFor();
    await board.reload();
    await row.getByLabel('A la venta',{exact:true}).fill('0');
    const savedStock=board.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/ajustar-existencias'));
    await row.getByRole('button',{name:'Guardar'}).click();
    assert.equal((await savedStock).status(),303);
    assert.equal(raw.prepare('SELECT sale_units FROM store_products WHERE id=?').get(first).sale_units,0);
    await refresh(detail);await refresh(list);
    await detail.locator('.platform-toast').filter({hasText:'Yocool Helveticus se ha agotado.'}).waitFor();
    assert.equal(await detail.locator('[data-detail-form]').isVisible(),false);
    assert.equal(await list.locator('[data-live-product="'+first+'"] [data-live-buy]').isVisible(),false);
    await list.locator('[data-live-product="'+first+'"] [data-live-sold]').waitFor();
    assert.equal(await list.locator('.platform-toast').getAttribute('data-platform-toast-tone'),'success');
    await refresh(list,304);
    assert.equal(await list.locator('.platform-toast').count(),0,'no repite el aviso si nada cambió');
    // Simula un error de transporte y verifica el backoff y la primera recuperación.
    fault=true;
    await refresh(list,503);
    const count=requestCounts.get(list);
    await list.clock.fastForward(12500);
    assert.equal(requestCounts.get(list),count,'no consulta a 12 s tras un 503');
    fault=false;
    raw.exec(`UPDATE store_products SET sale_units=2 WHERE id='${first}'`);
    await refresh(list,200,12500);
    await list.locator('.platform-toast').filter({hasText:'Yocool Helveticus vuelve a estar disponible.'}).waitFor();
    // Oculta durante cuatro minutos virtuales: no hay peticiones; al volver, actualiza al instante.
    await list.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});document.dispatchEvent(new Event('visibilitychange'));});
    const hiddenCount=requestCounts.get(list);
    raw.exec(`UPDATE store_products SET deleted_at=100 WHERE id IN ('${first}','${second}')`);
    await list.clock.fastForward(240000);
    assert.equal(requestCounts.get(list),hiddenCount);
    const resumed=list.waitForResponse(r=>new URL(r.url()).pathname===root+slow);
    await list.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});document.dispatchEvent(new Event('visibilitychange'));});
    assert.equal((await resumed).status(),200);
    await list.locator('[data-live-empty]').waitFor();
    assert.equal(await list.locator('.catalog-grid').isVisible(),false);
    await refresh(detail);
    await detail.locator('[data-live-sold]').getByText('Este producto ya no está disponible',{exact:false}).waitFor();
    assert.equal(await detail.locator('[data-product-stock]').textContent(),'Retirado');
    assert.equal(await detail.getByRole('link',{name:'Volver a productos'}).isVisible(),true);
    await detail.locator('[data-cart-count]').getByText('0 artículos',{exact:true}).waitFor();
    assert.equal(raw.prepare('SELECT count(*) n FROM customer_orders').get().n,0);
  }finally{await browser?.close();raw.close();}
});

test('cierra solo el mensaje fijo de recogida sin cambiar el punto ni el pedido',async()=>{
  const {request,raw,env}=setup();
  let browser;
  try{
    const id=crypto.randomUUID(),point=crypto.randomUUID();
    raw.prepare("INSERT INTO store_products(id,store_slug,name,description,price_cents,created_at,stock_units,sale_units) VALUES (?,'noctiva','Producto de prueba','Descripción',450,1,3,3)").run(id);
    raw.prepare("INSERT INTO delivery_points(id,store_slug,kind,code,name,address) VALUES (?,'noctiva','pickup','RECOGIDA-01','Punto de prueba','Avenida de la Prueba, número 13, 43850 Cambrils, Tarragona')").run(point);
    const start=await request('/auth/google?modo=cliente');
    const session=await request('/auth/google/callback?code=fixture&state='+new URL(start.headers.get('Location')).searchParams.get('state'),
      {headers:{Cookie:start.headers.getSetCookie()[0].split(';')[0]}},1_000_000,
      async()=>({subject:'fixture-pickup-banner',email:'recogida@example.com'}));
    const cookie=session.headers.getSetCookie().at(-1).split(';')[0];
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined});
    const page=await browser.newPage({viewport:{width:1366,height:800},reducedMotion:'reduce'});
    page.setDefaultTimeout(7500);
    await page.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin!==origin)return route.abort();
      const method=req.method(),headers={...req.headers(),cookie,...(method==='POST'?{origin}:{})};
      const response=await request(url.pathname+url.search,{method,headers,body:req.postDataBuffer()??undefined})
        ??await worker.fetch(new Request(url,{method,headers,body:req.postDataBuffer()??undefined}),env);
      return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
    });
    await page.goto(origin+'/comprar/noctiva?punto='+point);
    await page.getByRole('button',{name:'Añadir Producto de prueba'}).click();
    await page.getByRole('link',{name:/Ver pedido.*4,50/}).click();
    const form=page.locator('form[action*="/realizar-pedido"]');
    const order=await form.locator('input[name="pedido"]').inputValue();
    const total=await form.locator('input[name="total"]').inputValue();
    const response=await request('/comprar/noctiva/realizar-pedido?punto='+point,{method:'POST',
      headers:{Cookie:cookie,Origin:origin},body:new URLSearchParams({pedido:order,total,punto:point})});
    assert.equal(response.status,303);
    await page.goto(origin+response.headers.get('Location'));
    const receipt=page.locator('[data-order-receipt]');
    await receipt.waitFor();
    assert.equal(await receipt.getByRole('button').count(),0);
    const banner=page.locator('[data-pickup-banner]');
    const close=banner.getByRole('button',{name:'Cerrar mensaje de recogida'});
    assert.match(await banner.innerText(),/Recogida: Punto de prueba · Avenida de la Prueba/);
    for(const width of [320,390,1366]){
      await page.setViewportSize({width,height:800});
      const look=await banner.evaluate(el=>{
        const text=el.querySelector('p').getBoundingClientRect();
        const button=el.querySelector('button');
        const b=button.getBoundingClientRect(),box=el.getBoundingClientRect();
        return [b.left>=text.right,b.right<=box.right,b.width,b.height,getComputedStyle(button).color];
      });
      assert.deepEqual(look,[true,true,44,44,'rgb(50, 27, 73)']);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    }
    await close.focus();
    await page.keyboard.press('Enter');
    await banner.waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>document.activeElement?.id),'customer-products');
    assert.equal(new URL(page.url()).searchParams.get('punto'),point);
    assert.deepEqual({...raw.prepare('SELECT delivery_point_id AS point, total_cents AS total FROM customer_orders').get()},{point,total:450});
    await page.getByRole('button',{name:'Añadir Producto de prueba'}).click();
    await page.getByRole('link',{name:/Ver pedido.*4,50/}).click();
    assert.equal(await page.locator('input[name="punto"][value="'+point+'"]').isChecked(),true);
    assert.equal(await banner.count(),0);
  }finally{await browser?.close();raw.close();}
});

test('Google Maps no desplaza el esquema y permite volver a intentar si falla',async()=>{
  const {request,raw,env}=setup();env.GOOGLE_MAPS_BROWSER_KEY='test-placeholder-not-a-key';
  let browser,allowFailure;
  const waitForFailure=new Promise(resolve=>{allowFailure=resolve});
  try{
    const start=await request('/auth/google');
    const auth=await request('/auth/google/callback?code=fixture&state='+new URL(start.headers.get('Location')).searchParams.get('state'),
      {headers:{Cookie:start.headers.getSetCookie()[0].split(';')[0]}},1_000_000,
      async()=>({subject:'fixture-map-loading',email:owner}));
    const cookie=auth.headers.getSetCookie().find(c=>c.startsWith('__Host-noctiva-merchant=')).split(';')[0];
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined});
    const page=await browser.newPage({viewport:{width:1366,height:800}});
    let mapRequests=0;
    await page.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.hostname==='maps.googleapis.com'&&url.pathname==='/maps/api/js'){
        if(++mapRequests===1){await waitForFailure;return route.abort();}
        return route.fulfill({contentType:'application/javascript',body:`window.google={maps:{
          Map:class{constructor(el){el.textContent='Mapa ficticio';}setCenter(){}fitBounds(){}addListener(){}},
          Geocoder:class{geocode(){return Promise.resolve({results:[{geometry:{location:{lat:()=>41.15,lng:()=>1.12}}}]});}},
          Marker:class{setPosition(){}setVisible(){}},
          Circle:class{setCenter(){}setRadius(){}setVisible(){}getBounds(){}}
        }};window.pidePagaMapsReady();`});
      }
      if(url.origin!==origin)return route.abort();
      // Match the private host denying an opaque iframe's separate script request.
      if(url.pathname==='/mapa-ajustes.js')return route.fulfill({status:403,body:''});
      const headers={...req.headers(),cookie};
      const response=await request(url.pathname+url.search,{method:req.method(),headers})
        ??await worker.fetch(new Request(url,{method:req.method(),headers}),env);
      return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
    });
    await page.goto(origin+'/tiendas/noctiva?vista=ajustes',{waitUntil:'domcontentloaded'});
    const stage=page.locator('.store-map-stage');
    const [mainBox,asideBox]=await Promise.all([page.locator('.settings-main').boundingBox(),page.locator('.settings-aside').boundingBox()]);
    assert.ok(mainBox&&asideBox&&asideBox.x>mainBox.x+mainBox.width);
    assert.equal(await page.locator('.settings-fold').first().evaluate(el=>getComputedStyle(el,'::details-content').transitionDuration.includes('1s')),true);
    const grid=stage.locator('svg');
    const frame=stage.locator('iframe');
    const before=await grid.evaluate(el=>[el.offsetWidth,el.getBoundingClientRect().top+scrollY,el.getBoundingClientRect().height]);
    await page.getByText('El esquema seguirá visible mientras se carga el mapa.').waitFor();
    assert.equal(await page.getByRole('button',{name:'Cargar Google Maps'}).isVisible(),false);
    assert.deepEqual(await grid.evaluate(el=>[el.offsetWidth,el.getBoundingClientRect().top+scrollY,el.getBoundingClientRect().height]),before);
    assert.equal(await frame.isVisible(),false);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    allowFailure();
    const retry=page.getByRole('button',{name:'Reintentar Google Maps'});
    await retry.waitFor();
    assert.equal(await retry.isEnabled(),true);
    assert.equal(await frame.count(),0);
    assert.equal(await grid.isVisible(),true);
    await page.setViewportSize({width:360,height:800});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    const panel=page.locator('[data-noctiva-settings]');
    assert.equal(await panel.locator('[data-settings-fold][open]').count(),1);
    await panel.locator('[data-settings-fold="4"] summary').focus();
    await page.keyboard.press('Enter');
    assert.equal(await panel.locator('[data-settings-fold="4"]').getAttribute('open'),'');
    assert.equal(await panel.locator('[data-settings-fold="1"]').getAttribute('open'),null);
    await panel.locator('[data-settings-fold="1"] summary').click();
    await panel.getByLabel('Reparto a domicilio').check();
    await panel.getByLabel('Gastos de envío').fill('2,90');
    await panel.getByRole('slider').fill('7');
    assert.match(await panel.locator('[data-preview-delivery]').innerText(),/7 km.*2,90/);
    await panel.getByLabel('Pedido mínimo').fill('-1');
    assert.equal(await panel.getByRole('button',{name:'Guardar ajustes'}).isDisabled(),true);
    await panel.getByLabel('Pedido mínimo').fill('12,00');
    await retry.click();
    await page.frameLocator('.store-map-stage iframe').getByText('Mapa ficticio').waitFor();
    await panel.getByLabel('Dirección',{exact:true}).fill('Calle de prueba, Reus');
    await panel.getByRole('button',{name:'Buscar dirección en el mapa'}).click();
    await page.waitForFunction(()=>document.querySelector('[name=latitude]')?.value==='41.1500000');
    assert.doesNotMatch(await panel.locator('.settings-preview').innerText(),/Calle de prueba/);
    await page.waitForFunction(()=>document.querySelector('[data-map-schematic]').hidden);
    assert.equal(await frame.isVisible(),true);
    assert.equal(await grid.isVisible(),false);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.equal(mapRequests,2);
    const save=panel.getByRole('button',{name:'Guardar ajustes'});
    const pay=panel.locator('[data-settings-fold="3"]');
    assert.equal(await pay.getAttribute('open'),null);
    await pay.locator('summary').click();
    assert.equal(await pay.getByRole('checkbox',{name:'Tarjeta'}).isDisabled(),true);
    await pay.getByRole('checkbox',{name:'Bizum'}).check();
    assert.equal(await save.isDisabled(),true);
    await pay.getByLabel('Número de Bizum').fill('612345678');
    await pay.getByRole('checkbox',{name:'Efectivo al entregar'}).check();
    await pay.getByRole('checkbox',{name:/Permitir pago contra reembolso/}).check();
    assert.match(await panel.locator('[data-preview-payments]').innerText(),/Bizum.*Efectivo/);
    await pay.getByRole('checkbox',{name:'Bizum'}).uncheck();
    await pay.getByRole('checkbox',{name:'Efectivo al entregar'}).uncheck();
    assert.equal(await save.isDisabled(),true);
    await pay.getByRole('checkbox',{name:'Efectivo al entregar'}).check();
    const hours=panel.locator('[data-settings-fold="4"]');
    await hours.locator('summary').click();
    assert.equal(await hours.locator('[data-hour-day]').count(),7);
    const monday=hours.locator('[data-hour-day="mon"]');
    await monday.getByRole('switch').check();
    assert.equal(await save.isDisabled(),true);
    await monday.getByLabel('Apertura 1').fill('09:00');
    await monday.getByLabel('Cierre 1').fill('13:00');
    await monday.getByRole('button',{name:'Añadir segunda franja'}).click();
    await monday.getByLabel('Apertura 2').fill('12:00');
    await monday.getByLabel('Cierre 2').fill('17:00');
    assert.equal(await save.isDisabled(),true);
    await monday.getByLabel('Apertura 2').fill('14:00');
    assert.equal(await save.isEnabled(),true);
    await hours.getByRole('button',{name:'Añadir excepción'}).click();
    const row=hours.locator('[data-exception-row]');
    await row.getByLabel('Desde').fill(await panel.getAttribute('data-settings-today'));
    await row.getByLabel('Motivo visible (opcional)').fill('Vacaciones');
    assert.match(await panel.locator('[data-preview-exception]').innerText(),/Hoy: cerrado.*Vacaciones/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }finally{allowFailure();await browser?.close();raw.close();}
});
