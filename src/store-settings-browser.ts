export {};

let mount:AbortController|undefined;
function setup(){
  mount?.abort();
  const form=document.querySelector<HTMLFormElement>('form[data-store-settings]');
  if(!form)return;
  mount=new AbortController();
  const options={signal:mount.signal};
  const radius=form.querySelector<HTMLInputElement>('[name=radius_km]')!;
  const delivery=form.querySelector<HTMLInputElement>('[name=home_delivery]')!;
  const lat=form.querySelector<HTMLInputElement>('[name=latitude]')!;
  const lng=form.querySelector<HTMLInputElement>('[name=longitude]')!;
  const address=form.querySelector<HTMLInputElement>('[name=address]')!;
  const output=form.querySelector<HTMLOutputElement>('output[for=store-radius]')!;
  const schematic=form.querySelector<HTMLElement>('[data-map-schematic]')!;
  const link=form.querySelector<HTMLAnchorElement>('[data-store-map-link]')!;
  const load=form.querySelector<HTMLButtonElement>('[data-load-store-map]');
  let frame:HTMLIFrameElement|undefined;
  let ready=false;
  const number=(s:string,limit:number)=>s.trim()&&Number.isFinite(Number(s.replace(',','.')))&&Math.abs(Number(s.replace(',','.')))<=limit?Number(s.replace(',','.')):null;
  function refresh(fit=false){
    const y=number(lat.value,90),x=number(lng.value,180),km=Number(radius.value);
    const coordinate=y!==null&&x!==null;
    output.value=km+' km';
    schematic.querySelector('.store-map-radius')?.setAttribute('r',String(Math.max(3,km*2.6)));
    const args=new URLSearchParams({api:'1',query:coordinate?y+','+x:address.value.trim()||'Reus'});
    link.href='https://www.google.com/maps/search/?'+args;
    if(ready)frame?.contentWindow?.postMessage({kind:'pide-paga-map-state',position:coordinate?{lat:y,lng:x}:null,radius:delivery.checked?km*1000:0,fit},'*');
  }
  radius.addEventListener('input',()=>refresh(),options);
  radius.addEventListener('change',()=>refresh(true),options);
  delivery.addEventListener('change',()=>refresh(true),options);
  for(const field of [lat,lng])field.addEventListener('change',()=>refresh(true),options);
  address.addEventListener('input',()=>refresh(),options);
  window.addEventListener('message',event=>{
    if(event.origin!=='null'||!frame||event.source!==frame.contentWindow||!event.data||typeof event.data!=='object')return;
    if(event.data.kind==='pide-paga-map-ready'){ready=true;schematic.hidden=true;load?.remove();refresh(true);}
    else if(event.data.kind==='pide-paga-map-error'){
      frame.remove();frame=undefined;ready=false;schematic.hidden=false;
      if(load){load.disabled=false;load.textContent='Reintentar Google Maps';}
    }
    else if(event.data.kind==='pide-paga-map-pin'&&ready){
      const y=event.data.lat,x=event.data.lng;
      if(typeof y==='number'&&typeof x==='number'&&Number.isFinite(y)&&Number.isFinite(x)&&Math.abs(y)<=90&&Math.abs(x)<=180){
        lat.value=y.toFixed(7);lng.value=x.toFixed(7);refresh();
      }
    }
  },options);
  load?.addEventListener('click',()=>{
    if(frame)return;
    frame=document.createElement('iframe');
    frame.title='Google Maps · Ubicación de la tienda';
    frame.setAttribute('sandbox','allow-scripts');
    frame.referrerPolicy='origin';
    frame.src='/mapa-ajustes';
    schematic.before(frame);
    load.disabled=true;
  },options);
  refresh();
}
document.addEventListener('pide-paga:workspace-changing',()=>mount?.abort());
document.addEventListener('pide-paga:workspace-changed',setup);
setup();
