export {};

let pageListeners: AbortController | undefined;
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
    if(adding || form.querySelector('button[type=submit]')?.getAttribute('aria-disabled')==='true')return;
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
          const available=data.available,stock=document.querySelector('[data-product-stock]');
          const max=form.querySelector('#noctiva-product-max'),qty=form.querySelector<HTMLInputElement>('[name=quantity]');
          if(stock)stock.textContent=available===0?'Agotado':available===1?'Queda 1':'Quedan '+available;
          if(max)max.textContent=available===0?'Sin unidades disponibles':'Máximo '+available+' '+(available===1?'disponible':'disponibles');
          if(qty){
            qty.max=String(available);
            qty.dispatchEvent(new Event('input',{bubbles:true}));
          }
          if(available===0){
            if(qty)qty.disabled=true;
            for(const step of form.querySelectorAll<HTMLButtonElement>('[data-quantity]'))step.disabled=true;
            if(button){button.textContent='Agotado';button.disabled=true;}
          }
        }
      } else if(data.soldOut&&button){
        button.textContent='Agotado';button.setAttribute('aria-disabled','true');button.removeAttribute('aria-label');button.classList.add('client-sold-out');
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
      const selected=[...f.querySelectorAll<HTMLInputElement>('input[data-extra]:checked')];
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
        for(const btn of f.querySelectorAll<HTMLButtonElement>('[data-quantity]')){
          btn.disabled=Number.isFinite(units)&&(btn.dataset.quantity==='1'?units>=Number(number.max):units<=1);
        }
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
}
document.addEventListener('pide-paga:workspace-changing',()=>pageListeners?.abort());
document.addEventListener('pide-paga:workspace-changed',mountCustomerControls);
mountCustomerControls();
