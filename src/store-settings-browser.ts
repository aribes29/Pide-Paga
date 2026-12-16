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
  const feedback=form.querySelector<HTMLElement>('[data-store-map-feedback]');
  let ready=false;
  let timer:number|undefined;
  const clearWait=()=>{window.clearTimeout(timer);timer=undefined;};
  function showFallback(){
    clearWait();
    frame?.remove();frame=undefined;ready=false;schematic.hidden=false;
    if(load){load.hidden=false;load.disabled=false;load.textContent='Reintentar Google Maps';}
    if(feedback)feedback.textContent='No se pudo cargar Google Maps. Puedes reintentar o introducir las coordenadas.';
  }
  options.signal.addEventListener('abort',clearWait,{once:true});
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
    if(event.data.kind==='pide-paga-map-ready'){
      clearWait();
      ready=true;schematic.hidden=true;frame.removeAttribute('data-map-loading');
      if(load)load.textContent='Google Maps cargado';
      if(feedback)feedback.textContent='';
      refresh(true);
    }
    else if(event.data.kind==='pide-paga-map-error')showFallback();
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
    frame.setAttribute('data-map-loading','');
    frame.src='/mapa-ajustes';
    schematic.before(frame);
    load.disabled=true;
    load.textContent='Cargando Google Maps…';
    if(feedback)feedback.textContent='El esquema seguirá visible mientras se carga el mapa.';
    timer=window.setTimeout(showFallback,16000);
  },options);
  setupHours(form,options);
  refresh();
}

function setupHours(form:HTMLFormElement, options:AddEventListenerOptions){
  const schedule=form.querySelector<HTMLElement>('[data-weekly-hours]');
  if(!schedule)return;
  const weekSummary=schedule.querySelector<HTMLElement>('[data-hours-week-summary]')!;
  const rows=[...schedule.querySelectorAll<HTMLFieldSetElement>('[data-hour-day]')].map(element=>{
    const mode=element.querySelector<HTMLSelectElement>('select')!;
    const toggle=element.querySelector<HTMLInputElement>('[data-hour-switch]')!;
    const ranges=element.querySelector<HTMLElement>('[data-hour-ranges]')!;
    const second=element.querySelector<HTMLElement>('[data-hour-slot=second]')!;
    const secondButton=element.querySelector<HTMLButtonElement>('[data-hour-second]')!;
    const fields=[...ranges.querySelectorAll<HTMLInputElement>('input')];
    const state=element.querySelector<HTMLElement>('[data-hour-state]')!;
    const summary=element.querySelector<HTMLElement>('[data-hour-summary]')!;
    const model={element,mode,toggle,fields,summary,showSecond:element.dataset.secondExpanded==='true'||fields.slice(2).some(field=>!!field.value),render};
    function render(){
      const open=mode.value==='open';
      toggle.checked=open;
      state.textContent=open?'Abierto':'Cerrado';
      ranges.hidden=!open;
      second.hidden=!model.showSecond;
      element.dataset.secondExpanded=String(model.showSecond);
      secondButton.textContent=model.showSecond?'Quitar segunda franja':'Añadir segunda franja';
      secondButton.setAttribute('aria-expanded',String(model.showSecond));
      for(const [index,field] of fields.entries())field.disabled=!open||(index>=2&&!model.showSecond);
      const format=(start:string,end:string)=>start&&end?start+'–'+end:'Por completar';
      summary.textContent=open
        ?[format(fields[0].value,fields[1].value),...(model.showSecond?[format(fields[2].value,fields[3].value)]:[])].join(' · ')
        :'Cerrado';
    }
    element.querySelector<HTMLElement>('[data-hour-fallback]')!.hidden=true;
    toggle.closest('label')!.hidden=false;
    secondButton.hidden=false;
    toggle.addEventListener('change',()=>{mode.value=toggle.checked?'open':'closed';render();},options);
    for(const field of fields)field.addEventListener('input',render,options);
    secondButton.addEventListener('click',()=>{
      model.showSecond=!model.showSecond;
      if(!model.showSecond)for(const field of fields.slice(2))field.value='';
      render();
      if(model.showSecond)fields[2].focus();
    },options);
    render();
    return model;
  });
  const updateSummary=()=>{
    const first=rows.find(row=>row.mode.value==='open');
    if(!first){weekSummary.textContent='Cerrado toda la semana';return;}
    const same=rows.filter(row=>row.mode.value==='open'&&row.summary.textContent===first.summary.textContent);
    const names=same.map(row=>row.element.querySelector('legend')!.textContent!.toLowerCase());
    const time=first.summary.textContent??'';
    weekSummary.textContent='Abres '+new Intl.ListFormat('es').format(names)+' · '+time
      +(rows.some(row=>row.mode.value==='open'&&!same.includes(row))?' · Otros días con horario distinto':'');
  };
  schedule.addEventListener('input',updateSummary,options);
  schedule.addEventListener('change',updateSummary,options);
  schedule.addEventListener('click',updateSummary,options);
  updateSummary();
  const button=schedule.querySelector<HTMLButtonElement>('[data-copy-monday]')!;
  const notice=schedule.querySelector<HTMLElement>('[data-copy-notice]')!;
  button.closest<HTMLElement>('.store-hours-tools')!.hidden=false;
  button.addEventListener('click',()=>{
    const monday=rows.find(row=>row.element.dataset.hourDay==='mon');
    if(!monday)return;
    for(const row of rows.filter(row=>['tue','wed','thu','fri'].includes(row.element.dataset.hourDay??''))){
      row.mode.value=monday.mode.value;
      row.showSecond=monday.showSecond;
      row.fields.forEach((field,index)=>field.value=monday.fields[index].value);
      row.render();
    }
    updateSummary();
    notice.textContent='Horario del lunes copiado de martes a viernes.';
  },options);
}
document.addEventListener('pide-paga:workspace-changing',()=>mount?.abort());
document.addEventListener('pide-paga:workspace-changed',setup);
setup();
