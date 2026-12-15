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
  function updateHomeAddress(){
    const delivery=cartBody?.querySelector<HTMLSelectElement>('#checkout-point');
    const address=cartBody?.querySelector<HTMLInputElement>('#checkout-address');
    if(!delivery||!address)return;
    address.required=delivery.value==='domicilio';
    address.disabled=!address.required;
    const field=address.closest<HTMLElement>('[data-home-address]');
    if(field)field.hidden=!address.required;
    const missing=address.required&&!address.value.trim();
    address.setCustomValidity(missing?'Indica la dirección para la entrega a domicilio.':'');
    if(!missing){
      field?.querySelector('[data-address-error]')?.remove();
      address.removeAttribute('aria-invalid');
      address.setAttribute('aria-describedby','home-address-help');
    }
  }
  cartBody?.addEventListener('change',updateHomeAddress,options);
  cartBody?.addEventListener('input',updateHomeAddress,options);
  cartBody?.addEventListener('invalid',event=>{
    const address=event.target;
    if(!(address instanceof HTMLInputElement)||address.id!=='checkout-address'||!address.required||address.value.trim())return;
    const field=address.closest<HTMLElement>('[data-home-address]');
    if(!field)return;
    event.preventDefault();
    field.querySelector('[data-address-error]')?.remove();
    const error=document.createElement('p');
    error.id='checkout-address-error';
    error.className='notice error';
    error.dataset.addressError='';
    error.setAttribute('role','alert');
    error.textContent='Indica la dirección para la entrega a domicilio.';
    address.after(error);
    address.setAttribute('aria-invalid','true');
    address.setAttribute('aria-describedby','home-address-help checkout-address-error');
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
      dialog.querySelector<HTMLElement>('[data-order-receipt]')?.focus({preventScroll:true});
    }
  }
  let adding=false;
  document.addEventListener('submit',async e=>{
    const form=e.target;
    if(!(form instanceof HTMLFormElement)||form.dataset.quickAdd===undefined||!dialog||!cartBody||!status)return;
    e.preventDefault();
    if(adding || form.querySelector('button')?.getAttribute('aria-disabled')==='true')return;
    adding=true;
    const button=form.querySelector('button');
    form.setAttribute('aria-busy','true');
    try{
      const r=await fetch(form.action,{method:'POST',headers:{Accept:'application/json'},body:new URLSearchParams([...new FormData(form)].map(([key,val])=>[key,String(val)]))});
      if(r.redirected || !r.headers.get('Content-Type')?.includes('application/json')){
        status.dataset.noticeTone='error';
        status.textContent='No se pudo comprobar el carrito. Recarga la carta antes de volver a añadir.';
        return;
      }
      const data=await r.json() as {message?:string;cart?:string;count?:string;total?:string;soldOut?:boolean};
      status.dataset.noticeTone=r.ok&&data.message?'success':'error';
      status.textContent=data.message??'No se pudo añadir el producto.';
      if(data.soldOut&&button){button.textContent='Agotado';button.setAttribute('aria-disabled','true');button.removeAttribute('aria-label');button.classList.add('client-sold-out');}
      if(typeof data.cart==='string' && typeof data.count==='string' && typeof data.total==='string'){
        // Same-origin, server-rendered markup with all customer/catalog text escaped.
        cartBody.innerHTML=data.cart;
        updateHomeAddress();
        for(const node of document.querySelectorAll('[data-cart-count]'))node.textContent=data.count;
        for(const node of document.querySelectorAll('[data-cart-total]'))node.textContent=data.total;
      }
    }catch{status.dataset.noticeTone='error';status.textContent='No se pudo comprobar el carrito. Recarga la carta antes de volver a añadir.';}
    finally{form.removeAttribute('aria-busy');adding=false;}
  },options);
  for(const f of document.querySelectorAll<HTMLFormElement>('[data-detail-form]')){
    const base=Number(f.dataset.unitCents);
    const number=f.querySelector<HTMLInputElement>('[name=quantity]');
    const sum=f.querySelector<HTMLOutputElement>('[data-subtotal]');
    if(!number||!sum||!Number.isSafeInteger(base))continue;
    const refresh=()=>{
      const units=number.valueAsNumber;
      const extras=[...f.querySelectorAll<HTMLInputElement>('input[data-extra]:checked')].reduce((n,x)=>n+Number(x.dataset.extra),0);
      sum.value=Number.isInteger(units)&&units>0&&number.validity.valid?
        new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format((base+extras)*units/100):'—';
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
