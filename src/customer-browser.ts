export {};

let pageListeners: AbortController | undefined;
const stockCopy=(units:number)=>units===0?'Agotado':units===1?'Queda 1':'Quedan '+units;
function patchProduct(node:HTMLElement,units:number|null){
  node.dataset.liveUnits=units===null?'retirado':String(units);
  const unavailable=units===null||units===0;
  if(node.matches('li')&&units===null){
    const focus=node.contains(document.activeElement);
    const list=node.closest('ul');
    node.remove();
    const count=list?.querySelectorAll('[data-live-product]').length??0;
    const label=document.querySelector('[data-live-count]');
    if(label)label.textContent=count+' '+(count===1?'opción':'opciones');
    if(count===0){
      const empty=document.querySelector<HTMLElement>('[data-live-empty]');
      if(empty)empty.hidden=false;
      list?.remove();
    }
    if(focus)document.querySelector<HTMLElement>('#customer-products')?.focus({preventScroll:true});
    return;
  }
  const action=node.querySelector<HTMLElement>('[data-live-buy]');
  const lostFocus=unavailable&&action?.contains(document.activeElement);
  if(action)action.hidden=unavailable;
  if(node.matches('li')){
    const submit=action?.querySelector<HTMLButtonElement>('button[type=submit]');
    if(submit)submit.disabled=unavailable;
    node.classList.toggle('noctiva-unavailable',unavailable);
    let status=node.querySelector<HTMLElement>('[data-live-sold]');
    if(unavailable&&!status){
      status=document.createElement('span');status.dataset.liveSold='';status.className='client-sold-out';
      status.textContent='Agotado';node.querySelector('.client-quick')?.append(status);
    }else if(!unavailable)status?.remove();
    if(document.body.classList.contains('customer-noctiva')){
      let stock=node.querySelector<HTMLElement>('[data-live-stock]');
      if(units!==null&&units>0&&units<=5){
        if(!stock){
          stock=document.createElement('span');stock.className='noctiva-low-stock';stock.dataset.liveStock='';
          node.querySelector('.catalog-caption')?.append(stock);
        }
        stock.textContent=stockCopy(units);
      }else stock?.remove();
    }
    if(lostFocus)node.querySelector<HTMLElement>('a')?.focus({preventScroll:true});
  }else{
    const status=node.querySelector<HTMLElement>('[data-live-sold]'),badge=node.querySelector('[data-product-stock]');
    const max=node.querySelector('#noctiva-product-max'),qty=node.querySelector<HTMLInputElement>('[name=quantity]');
    if(status){
      status.hidden=!unavailable;
      status.textContent=units===null?'Este producto ya no está en la carta.':'Agotado por ahora.';
    }
    if(badge)badge.textContent=units===null?'Retirado':stockCopy(units);
    if(max)max.textContent=unavailable?'Sin unidades disponibles':'Máximo '+units+' '+(units===1?'disponible':'disponibles');
    if(qty){
      qty.max=String(Math.max(1,units??0));
      qty.disabled=unavailable;
      if(!unavailable&&qty.valueAsNumber>(units??0))qty.value=String(units);
      qty.dispatchEvent(new Event('input',{bubbles:true}));
    }
    for(const button of node.querySelectorAll<HTMLButtonElement>('[data-quantity]'))if(unavailable)button.disabled=true;
    const submit=action?.querySelector<HTMLButtonElement>('button[type=submit]');
    if(submit)submit.disabled=unavailable;
    if(lostFocus){
      const heading=node.querySelector<HTMLElement>('h1');
      heading?.setAttribute('tabindex','-1');heading?.focus({preventScroll:true});
    }
  }
}

function trackAvailability(options:{signal:AbortSignal}, busy:()=>boolean){
  const root=document.querySelector<HTMLElement>('[data-workspace]');
  if(!root?.dataset.workspace||!root.querySelector('[data-live-product]')||typeof fetch!=='function')return;
  const url=new URL(root.dataset.workspace+'/disponibilidad',location.origin);
  let timer=0, resolving=false, suspended=false, last=0;
  const interval=12000;
  const hidden=()=>document.visibilityState==='hidden';
  const schedule=()=>{clearTimeout(timer);if(!options.signal.aborted&&!suspended)timer=window.setTimeout(poll,interval);};
  const inform=(message:string)=>{
    const notice=document.createElement('p');
    notice.dataset.noticeOnly='';notice.dataset.noticeTone='success';notice.setAttribute('role','status');
    notice.textContent=message;
    (root.querySelector('dialog[open] [data-cart-body]')??root).append(notice);
  };
  async function poll(){
    if(options.signal.aborted||suspended||resolving)return;
    const nodes=[...root!.querySelectorAll<HTMLElement>('[data-live-product]:not([data-live-units=retirado])')];
    if(!nodes.length)return;
    if(hidden()||busy()){schedule();return;}
    resolving=true;last=Date.now();
    const query=new URLSearchParams(nodes.map(el=>['id',el.dataset.liveProduct!]));
    const detail=nodes.find(el=>el.matches('article'));
    if(detail)query.set('detalle',detail.dataset.liveProduct!);
    url.search=query.toString();
    const request=new AbortController();
    const cancel=()=>request.abort();
    options.signal.addEventListener('abort',cancel,{once:true});
    const timeout=window.setTimeout(cancel,5000);
    try{
      const response=await fetch(url,{headers:{Accept:'application/json'},cache:'no-store',credentials:'same-origin',mode:'same-origin',redirect:'error',signal:request.signal});
      if(response.status===401){suspended=true;return;}
      if(!response.ok||!response.headers.get('Content-Type')?.includes('application/json'))return;
      const data=await response.json() as {products:{id:string;sale_units:number}[];extras:{id:string;sold_out:number}[]};
      if(options.signal.aborted||busy()||hidden()||
        !Array.isArray(data.products)||!Array.isArray(data.extras)||
        data.products.some(x=>typeof x.id!=='string'||!Number.isSafeInteger(x.sale_units)||x.sale_units<0)||
        data.extras.some(x=>typeof x.id!=='string'||x.sold_out!==0&&x.sold_out!==1))return;
      const products=new Map(data.products.map(p=>[p.id,p.sale_units]));
      const extras=new Map(data.extras.map(e=>[e.id,e.sold_out]));
      const messages:string[]=[];
      for(const node of nodes){
        if(!node.isConnected)continue;
        const units=products.get(node.dataset.liveProduct!)??null;
        const before=node.dataset.liveUnits;
        const name=node.dataset.liveName??'El producto';
        if(before!==String(units)){
          patchProduct(node,units);
          if(units===null)messages.push(name+' ya no está en la carta.');
          else if(units===0&&Number(before)>0)messages.push(name+' se ha agotado.');
        }
      }
      if(detail&&detail.dataset.liveUnits!=='retirado'){
        let changed=false;
        for(const input of detail.querySelectorAll<HTMLInputElement>('input[data-extra]')){
          const tile=input.closest('label');
          if(!tile)continue;
          const state=extras.get(input.value),label=input.dataset.extraLabel??tile.title??'';
          const name=label?'El extra «'+label+'»':'Un extra';
          if(state===undefined){
            const focus=tile.contains(document.activeElement);
            tile.remove();changed=true;messages.push(name+' ya no está disponible.');
            if(focus)detail.querySelector<HTMLElement>('[name=quantity]:not(:disabled)')?.focus({preventScroll:true});
          }else if(input.disabled!==(state===1)){
            const focus=state===1&&tile.contains(document.activeElement);
            input.disabled=state===1;changed=true;
            if(state===1){
              input.checked=false;
              const flag=document.createElement('small');flag.dataset.extraSoldOut='';flag.textContent='Agotado';
              (tile.querySelector('.client-extra-tile-content')??tile).append(flag);
              messages.push(name+' se ha agotado.');
              if(focus)detail.querySelector<HTMLElement>('[name=quantity]:not(:disabled)')?.focus({preventScroll:true});
            }else tile.querySelector('[data-extra-sold-out]')?.remove();
          }
        }
        if(changed){
          const group=detail.querySelector<HTMLElement>('.noctiva-product-extras,.client-config-extras');
          if(group)group.hidden=!group.querySelector('input[data-extra]');
          if(!group||group.hidden)detail.querySelector('.client-order-config')?.classList.remove('with-extras');
          const legacy=detail.querySelector<HTMLElement>('fieldset:has(.client-extra),fieldset[data-live-empty-extras]');
          if(legacy&&!legacy.querySelector('input[data-extra]')){legacy.hidden=true;legacy.dataset.liveEmptyExtras='';}
          detail.querySelector('[name=quantity]')?.dispatchEvent(new Event('input',{bubbles:true}));
        }
      }
      if(messages.length)inform(messages.length>3?messages.slice(0,2).join(' ')+' Y '+(messages.length-2)+' cambios más de disponibilidad.':messages.join(' '));
    }catch{/* An offline or failed poll never hides purchases or emits a false stock alert. */}
    finally{clearTimeout(timeout);options.signal.removeEventListener('abort',cancel);resolving=false;schedule();}
  }
  function returnToPage(){
    if(!hidden()&&Date.now()-last>=1200){clearTimeout(timer);void poll();}
  }
  options.signal.addEventListener('abort',()=>clearTimeout(timer),{once:true});
  document.addEventListener('visibilitychange',returnToPage,options);
  window.addEventListener('focus',returnToPage,options);
  window.addEventListener('online',returnToPage,options);
  window.addEventListener('pageshow',event=>{if(event.persisted)returnToPage();},options);
  schedule();
}
function mountCustomerControls() {
  pageListeners?.abort();
  pageListeners = new AbortController();
  const options = {signal:pageListeners.signal};
  const dialog=document.querySelector<HTMLDialogElement>('#customer-cart');
  const open=document.querySelector<HTMLAnchorElement>('[data-open-cart]');
  const close=document.querySelectorAll<HTMLAnchorElement>('[data-close-cart]');
  const status=document.querySelector<HTMLElement>('[data-cart-message]');
  const cartBody=dialog?.querySelector<HTMLElement>('[data-cart-body]');
  const selectedDelivery=()=>cartBody?.querySelector<HTMLSelectElement|HTMLInputElement>('#checkout-point,[data-delivery-option]:checked');
  const focusDelivery=()=>cartBody?.querySelector<HTMLElement>('#checkout-point,[data-delivery-option]');
  function updateHomeAddress(event?:Event){
    const delivery=selectedDelivery();
    const address=cartBody?.querySelector<HTMLInputElement>('#checkout-address');
    if(!address)return;
    address.required=delivery?.value==='domicilio';
    address.disabled=!address.required;
    const field=address.closest<HTMLElement>('[data-home-address]');
    if(field)field.hidden=!address.required;
    const missing=address.required&&!address.value.trim();
    address.setCustomValidity(missing?'Indica la dirección para la entrega a domicilio.':'');
    if(!missing&&(event||!address.hasAttribute('aria-invalid'))){
      cartBody?.querySelector('[data-address-error]')?.remove();
      address.removeAttribute('aria-invalid');
      address.setAttribute('aria-describedby','home-address-help');
    }
  }
  cartBody?.addEventListener('change',event=>{
    updateHomeAddress(event);
    const delivery=event.target;
    if((delivery instanceof HTMLSelectElement&&delivery.id==='checkout-point'||delivery instanceof HTMLInputElement&&delivery.hasAttribute('data-delivery-option'))&&delivery.value){
      const error=cartBody.querySelector<HTMLElement>('#checkout-point-error');
      if(error){error.hidden=true;error.textContent='';}
      cartBody.querySelectorAll('#checkout-point,[data-delivery-option]').forEach(node=>node.removeAttribute('aria-invalid'));
    }
  },options);
  cartBody?.addEventListener('input',updateHomeAddress,options);
  cartBody?.addEventListener('invalid',event=>{
    const address=event.target;
    if(address instanceof HTMLSelectElement&&address.id==='checkout-point'&&!address.value||address instanceof HTMLInputElement&&address.hasAttribute('data-delivery-option')&&!selectedDelivery()) {
      const error=cartBody.querySelector<HTMLElement>('#checkout-point-error');
      if(!error)return;
      event.preventDefault();
      error.textContent='Elige un punto de entrega para continuar.';
      error.hidden=false;
      const first=focusDelivery();
      first?.setAttribute('aria-invalid','true');
      if(first!==document.activeElement)first?.focus();
      return;
    }
    if(!(address instanceof HTMLInputElement)||address.id!=='checkout-address'||!address.required||address.value.trim())return;
    const field=address.closest<HTMLElement>('[data-home-address]');
    if(!field)return;
    event.preventDefault();
    cartBody?.querySelector('[data-address-error]')?.remove();
    const error=document.createElement('p');
    error.className='notice error';
    error.dataset.addressError='';
    error.dataset.noticeOnly='';
    error.setAttribute('role','alert');
    error.textContent='Indica la dirección para la entrega a domicilio.';
    address.after(error);
    address.setAttribute('aria-invalid','true');
    address.focus();
  },{...options,capture:true});
  updateHomeAddress();
  function showCart(){
    if(!dialog?.showModal)return false;
    if(dialog.open){
      if(dialog.matches(':modal'))return true;
      dialog.removeAttribute('open');
    }
    dialog.showModal();
    return true;
  }
  if(dialog&&open){
    open.addEventListener('click',e=>{if(showCart())e.preventDefault();},options);
    close.forEach(link=>link.addEventListener('click',e=>{if(dialog.matches(':modal')){e.preventDefault();dialog.close();}},options));
    dialog.addEventListener('close',()=>open.focus(),options);
    if(dialog.dataset.autoOpen!==undefined&&showCart()){
      dialog.querySelector<HTMLElement>('[aria-invalid=true]')?.focus({preventScroll:true});
    }
  }
  function refreshCart(data:{cart?:string;count?:string;total?:string}){
    if(!cartBody||typeof data.cart!=='string'||typeof data.count!=='string'||typeof data.total!=='string')return false;
    const delivery=selectedDelivery()?.value;
    const address=cartBody.querySelector<HTMLInputElement>('#checkout-address')?.value;
    // The response is same-origin server-rendered HTML; customer/catalog text is escaped.
    cartBody.innerHTML=data.cart;
    const selection=cartBody.querySelector<HTMLSelectElement>('#checkout-point');
    const radio=[...cartBody.querySelectorAll<HTMLInputElement>('[data-delivery-option]')].find(input=>input.value===delivery);
    if(delivery&&(radio||selection&&Array.from(selection.options).some(option=>option.value===delivery))){
      if(radio)radio.checked=true;
      else if(selection)selection.value=delivery;
      const field=cartBody.querySelector<HTMLInputElement>('#checkout-address');
      if(field&&address!==undefined)field.value=address;
    }
    updateHomeAddress();
    for(const node of document.querySelectorAll('[data-cart-count]'))node.textContent=data.count;
    for(const node of document.querySelectorAll('[data-cart-total]'))node.textContent=data.total;
    return true;
  }
  let mutating=false;
  cartBody?.addEventListener('submit',async e=>{
    const form=e.target;
    if(!(form instanceof HTMLFormElement)||!form.hasAttribute('data-cart-mutation'))return;
    if(typeof fetch!=='function')return;
    e.preventDefault();
    if(mutating)return;
    mutating=true;
    const body=new URLSearchParams([...new FormData(form,e.submitter)].map(([key,val])=>[key,String(val)]));
    form.setAttribute('aria-busy','true');
    const report=(message:string,tone:string)=>{
      cartBody.querySelector('[data-cart-mutation-feedback]')?.remove();
      const p=document.createElement('p');
      p.dataset.cartMutationFeedback='';
      p.dataset.noticeOnly='';
      p.setAttribute('role',tone==='error'?'alert':'status');
      p.textContent=message;
      cartBody.prepend(p);
    };
    try{
      const response=await fetch(form.action,{method:'POST',body,credentials:'same-origin',mode:'same-origin',
        referrerPolicy:'same-origin',redirect:'error',headers:{Accept:'application/json'}});
      if(!response.headers.get('Content-Type')?.startsWith('application/json'))throw new Error('No JSON');
      const data=await response.json() as {message?:string;cart?:string;count?:string;total?:string};
      if(!refreshCart(data))throw new Error('No cart');
      const active=Array.from(cartBody.querySelectorAll<HTMLFormElement>('form[data-cart-mutation]')).find(el=>
        el.action===form.action&&el.querySelector<HTMLInputElement>('input[name=variant]')?.value===body.get('variant'));
      const destination=active&&Array.from(active.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')).find(btn=>btn.value===e.submitter?.getAttribute('value'));
      (destination||active?.querySelector<HTMLButtonElement>('button:not(:disabled)')||
        cartBody.querySelector<HTMLButtonElement>('.cart-undo button')||
        focusDelivery()||cartBody.querySelector<HTMLElement>('.client-order-actions button:not(:disabled)')||
        dialog?.querySelector<HTMLElement>('[data-close-cart]'))?.focus({preventScroll:true});
      if(!response.ok||!cartBody.querySelector('.cart-undo'))report(data.message??'Carrito actualizado.',response.ok?'success':'error');
    }catch{report('No se pudo confirmar el cambio. Revisa el carrito antes de repetirlo.','error');}
    finally{mutating=false;form.removeAttribute('aria-busy');}
  },options);
  let adding=false;
  document.addEventListener('submit',async e=>{
    const form=e.target;
    if(!(form instanceof HTMLFormElement)||!dialog||!cartBody||!status)return;
    const isDetail=form.hasAttribute('data-noctiva-detail');
    if(!isDetail&&form.dataset.quickAdd===undefined)return;
    e.preventDefault();
    if(adding || form.hidden || form.querySelector('button[type=submit]')?.getAttribute('aria-disabled')==='true')return;
    adding=true;
    const button=form.querySelector<HTMLButtonElement>('button[type=submit]');
    form.setAttribute('aria-busy','true');
    try{
      const r=await fetch(form.action,{method:'POST',headers:{Accept:'application/json'},body:new URLSearchParams([...new FormData(form)].map(([key,val])=>[key,String(val)]))});
      if(r.redirected || !r.headers.get('Content-Type')?.includes('application/json')){
        status.dataset.noticeTone='error';
        status.textContent='No se pudo comprobar el carrito. Recarga la carta antes de volver a añadir.';
        return;
      }
      const data=await r.json() as {message?:string;cart?:string;count?:string;total?:string;soldOut?:boolean;lineUnits?:number;available?:number};
      status.dataset.noticeTone=r.ok&&data.message?'success':'error';
      status.textContent=data.message??'No se pudo añadir el producto.';
      if(r.ok&&button?.hasAttribute('data-noctiva-quick')){
        const label=document.createElement('span');label.className='noctiva-quick-feedback';label.textContent='Añadido ✓ · '+(Number.isSafeInteger(data.lineUnits)?data.lineUnits:1);
        button.querySelector('.noctiva-quick-feedback')?.remove();
        button.append(label);
        window.setTimeout(()=>label.remove(),1350);
      }
      refreshCart(data);
      if(isDetail&&form.isConnected){
        const copy=form.querySelector<HTMLElement>('[data-noctiva-add-copy]');
        const done=form.querySelector<HTMLElement>('[data-noctiva-added]');
        if(r.ok&&copy&&done&&button){
          copy.hidden=true;done.hidden=false;button.setAttribute('aria-disabled','true');
          window.setTimeout(()=>{copy.hidden=false;done.hidden=true;button.removeAttribute('aria-disabled');},2000);
        }
        if(!r.ok&&typeof data.available==='number'&&Number.isSafeInteger(data.available)&&data.available>=0){
          const product=form.closest<HTMLElement>('[data-live-product]');
          if(product)patchProduct(product,data.available);
        }
      } else if(data.soldOut&&button){
        const product=form.closest<HTMLElement>('[data-live-product]');
        if(product)patchProduct(product,0);
      }
    }catch{status.dataset.noticeTone='error';status.textContent='No se pudo comprobar el carrito. Recarga la carta antes de volver a añadir.';}
    finally{form.removeAttribute('aria-busy');adding=false;}
  },options);
  for(const f of document.querySelectorAll<HTMLFormElement>('[data-detail-form]')){
    const base=Number(f.dataset.unitCents);
    const number=f.querySelector<HTMLInputElement>('[name=quantity]');
    const sum=f.querySelector<HTMLElement>('[data-subtotal]');
    if(!number||!sum||!Number.isSafeInteger(base))continue;
    const isNoctiva=f.hasAttribute('data-noctiva-detail');
    const format=new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'});
    const money=(cents:number)=>format.format(cents/100);
    const set=(selector:string,value:string)=>{
      const el=f.querySelector(selector);
      if(el&&el.textContent!==value)el.textContent=value;
    };
    const refresh=()=>{
      const units=number.valueAsNumber;
      const selected=[...f.querySelectorAll<HTMLInputElement>('input[data-extra]:checked:not(:disabled)')];
      const extras=selected.reduce((n,x)=>n+Number(x.dataset.extra),0);
      const valid=Number.isInteger(units)&&units>0&&number.validity.valid;
      const total=valid?money((base+extras)*units):'—';
      sum.textContent=total;
      if(isNoctiva){
        set('[data-summary-quantity]',valid?String(units):'—');
        set('[data-summary-base]',valid?money(base*units):'—');
        set('[data-summary-extras]',selected.map(x=>x.dataset.extraLabel).join(', ')||'ninguno');
        set('[data-summary-extra-price]',valid?money(extras*units):'—');
        set('[data-summary-total]',total);
      }
      for(const btn of f.querySelectorAll<HTMLButtonElement>('[data-quantity]')){
        btn.disabled=number.disabled||Number.isFinite(units)&&(btn.dataset.quantity==='1'?units>=Number(number.max):units<=1);
      }
    };
    f.addEventListener('change',refresh,options);
    f.addEventListener('input',refresh,options);
    for(const btn of f.querySelectorAll<HTMLButtonElement>('[data-quantity]')){
      btn.addEventListener('click',()=>{
        const qty=number.valueAsNumber;
        const change=Number(btn.dataset.quantity);
        number.value=String(Number.isFinite(qty)?Math.max(1,Math.min(Number(number.max),qty+change)):1);
        refresh();
      },options);
    }
    refresh();
  }
  trackAvailability(options,()=>adding||mutating);
}
document.addEventListener('pide-paga:workspace-changing',()=>pageListeners?.abort());
document.addEventListener('pide-paga:workspace-changed',mountCustomerControls);
mountCustomerControls();
