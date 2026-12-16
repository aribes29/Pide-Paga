import { maxPhotoBytes } from './application/product.js';
import { preparePhoto } from './photo-resize.js';

let pageListeners: AbortController | undefined;
function mountProductControls() {
  pageListeners?.abort();
  pageListeners = new AbortController();
  const options = {signal:pageListeners.signal};
  const form=document.querySelector<HTMLFormElement>('#product-form');
  const feedback=document.querySelector<HTMLParagraphElement>('#product-feedback');
  const progress=document.querySelector<HTMLParagraphElement>('#product-progress');
  const button=document.querySelector<HTMLButtonElement>('button[form="product-form"][type="submit"]');
  const photoInput=form?.querySelector<HTMLInputElement>('#photo');

  const levels=(target:HTMLFormElement)=>{
    const stock=target.elements.namedItem('stockUnits'),sale=target.elements.namedItem('saleUnits');
    if(!(stock instanceof HTMLInputElement)||!(sale instanceof HTMLInputElement))return true;
    const invalid=Number.isFinite(sale.valueAsNumber)&&Number.isFinite(stock.valueAsNumber)&&sale.valueAsNumber>stock.valueAsNumber;
    sale.setCustomValidity(invalid?'Las unidades a la venta no pueden superar el inventario.':'');
    if(invalid)sale.setAttribute('aria-invalid','true');else sale.removeAttribute('aria-invalid');
    const error=target.querySelector<HTMLElement>('[data-level-error]');
    if(error){
      error.textContent=invalid?'Las unidades a la venta no pueden superar el inventario.':'';
      error.hidden=!invalid;
      if(invalid)sale.setAttribute('aria-describedby',error.id);else sale.removeAttribute('aria-describedby');
    }
    return !invalid;
  };
  function bindOverview(){
    for(const card of document.querySelectorAll<HTMLFormElement>('form.card-stock')){
      const update=()=>{
        const same=[['stockUnits','previousStock'],['saleUnits','previousSale'],['price','previousPrice']]
          .every(([current,before])=>{
            const field=card.elements.namedItem(current),original=card.elements.namedItem(before);
            return field instanceof HTMLInputElement&&original instanceof HTMLInputElement&&field.value.trim().replace(',','.')===original.value.replace(',','.');
          });
        const previous=card.elements.namedItem('previousSale');
        const visible=card.elements.namedItem('catalogVisible');
        const badge=card.closest('li')?.querySelector<HTMLElement>('[data-availability]');
        if(previous instanceof HTMLInputElement&&badge){
          const units=Number(previous.value);
          const tone=visible instanceof HTMLInputElement&&visible.value==='0'?'hidden':units===0?'out':units<=3?'low':'visible';
          const status=tone==='hidden'?'No visible':tone==='out'?'Agotado':tone==='low'?'Quedan pocas unidades':'Visible';
          badge.dataset.availability=tone;
          if(badge.textContent!==status)badge.textContent=status;
        }
        const save=card.querySelector<HTMLButtonElement>('button[type=submit]');
        if(save)save.disabled=!levels(card)||same&&!card.querySelector('[role=alert]:not([hidden])');
      };
      card.addEventListener('input',update,options);
      const observer=new MutationObserver(records=>{if(records.some(r=>r.target===card))update();});
      observer.observe(card,{childList:true});
      options.signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
      update();
    }
  }
  bindOverview();

  if (form && feedback && progress && button && photoInput && typeof window.fetch==='function') {
    const preview=form.querySelector<HTMLImageElement>('[data-product-preview-image]'),empty=form.querySelector<HTMLElement>('[data-product-no-photo]');
    const name=form.querySelector<HTMLElement>('[data-product-preview-name]'),price=form.querySelector<HTMLElement>('[data-product-preview-price]');
    const initial=preview?.getAttribute('src');
    let objectUrl:string|undefined;
    const editFields=Array.from(form.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>('input:not([type=hidden],[type=file]),select,textarea'));
    const original=editFields.map(field=>field.value);
    let busy=false;
    const refresh=()=>{
      const valid=levels(form);
      button.disabled=busy||!valid||('editProduct' in form.dataset&&!photoInput.files?.length&&editFields.every((field,i)=>field.value===original[i]));
      const inputName=form.querySelector<HTMLInputElement>('#name'),inputPrice=form.querySelector<HTMLInputElement>('#price');
      if(name)name.textContent=inputName?.value.trim()||'Nombre del producto';
      if(price)price.textContent=inputPrice?.value.trim()?inputPrice.value.trim()+' €':'Precio por indicar';
    };
    const showPhoto=()=>{
      const file=photoInput.files?.[0];
      if(objectUrl)URL.revokeObjectURL(objectUrl);
      objectUrl=file&&/^image\/(?:jpeg|png|webp)$/.test(file.type)?URL.createObjectURL(file):undefined;
      const src=objectUrl??initial;
      if(preview){if(src)preview.src=src;else preview.removeAttribute('src');preview.hidden=!src;}
      if(empty)empty.hidden=!!src;
      refresh();
    };
    photoInput.addEventListener('change',showPhoto,options);
    const picker=form.querySelector<HTMLButtonElement>('[data-product-picker]'),drop=form.querySelector<HTMLElement>('[data-product-drop]');
    if(picker){picker.hidden=false;photoInput.classList.add('sr-only');photoInput.tabIndex=-1;picker.addEventListener('click',()=>photoInput.click(),options);}
    drop?.addEventListener('dragover',event=>{if(event.dataTransfer?.types.includes('Files')){event.preventDefault();drop.dataset.dragover='';}},options);
    drop?.addEventListener('dragleave',()=>delete drop.dataset.dragover,options);
    drop?.addEventListener('drop',event=>{
      event.preventDefault();delete drop.dataset.dragover;
      const file=event.dataTransfer?.files[0];if(!file)return;
      const data=new DataTransfer();data.items.add(file);photoInput.files=data.files;showPhoto();
    },options);
    form.addEventListener('input',refresh,options);
    refresh();
    options.signal.addEventListener('abort',()=>{if(objectUrl)URL.revokeObjectURL(objectUrl);},{once:true});
    const trash=document.querySelector<HTMLDialogElement>('#product-trash-dialog');
    form.querySelector('[data-product-trash]')?.addEventListener('click',()=>{if(trash&&!trash.open)trash.showModal();},options);
    const notify=(text:string)=>{progress.textContent=text;};
    const fail=(message:string)=>{feedback.textContent=message;feedback.hidden=false;feedback.focus();};
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if (busy || button.disabled) return;
      busy=true;
      button.disabled=true;
      form.setAttribute('aria-busy','true');
      feedback.hidden=true;
      feedback.textContent='';
      let navigating=false;
      try {
        const data=new FormData(form);
        const file=photoInput.files?.[0];
        if (file) {
          if (file.size>maxPhotoBytes) notify('Reduciendo la foto en este dispositivo…');
          try {data.set('photo',await preparePhoto(file));}
          catch(error) {
            fail((error instanceof Error?error.message:'No se pudo preparar la foto.')+' Los demás campos siguen rellenados.');
            return;
          }
        }
        notify('Guardando el producto…');
        const response=await fetch(form.action,{
          method:'POST',body:data,credentials:'same-origin',mode:'same-origin',
          referrerPolicy:'same-origin',redirect:'error',headers:{Accept:'application/json'},
        });
        const result:unknown=await response.json().catch(()=>null);
        if (!response.ok) {
          const message=response.status===401 ? 'Tu sesión ha caducado. Vuelve a entrar a la tienda en otra pestaña y repite el envío.' :
            result && typeof result==='object' && 'error' in result && typeof result.error==='string' ? result.error :
            'No se pudo guardar el producto. Comprueba el catálogo antes de volver a intentarlo.';
          fail(message);
          return;
        }
        if (!result || typeof result!=='object' || !('location' in result) || typeof result.location!=='string')
          throw new Error('Missing redirect');
        const next=new URL(result.location,location.href);
        const expected=form.dataset.returnPath;
        if (next.origin!==location.origin || next.pathname!==expected) throw new Error('Unexpected redirect');
        const change:{url:URL;result?:Promise<boolean>}={url:next};
        document.dispatchEvent(new CustomEvent('pide-paga:workspace-load',{detail:change}));
        if (change.result) {
          if (!await change.result) fail('El producto se guardó, pero no se pudo abrir la lista. Consulta Productos sin volver a enviarlo.');
          return;
        }
        navigating=true;
        location.assign(next.href);
      } catch {
        fail('No se pudo confirmar el guardado. Los datos siguen aquí; comprueba el catálogo antes de volver a intentarlo.');
      } finally {
        if (!navigating) {
          busy=false;
          refresh();
          form.removeAttribute('aria-busy');
          notify('');
        }
      }
    },options);
    // Back/forward cache may restore a page captured while the request was pending.
    window.addEventListener('pageshow',event=>{
      if (event.persisted) {
        busy=false;refresh();form.removeAttribute('aria-busy');notify('');
      }
    },options);
  }

  for (const stockForm of Array.from(document.querySelectorAll<HTMLFormElement>('.stock-form'))) {
    const stockQuantity=stockForm.querySelector<HTMLInputElement>('input[name=quantity]');
    const stockError=stockForm.querySelector<HTMLParagraphElement>('.stock-error');
    if (!stockQuantity || !stockError) continue;
    const focusQuantity=()=>{
      stockQuantity.focus({preventScroll:true});
      stockQuantity.scrollIntoView({block:'center'});
      if(!stockError.hidden)stockError.scrollIntoView({block:'nearest'});
    };
    if (!stockError.hidden) focusQuantity();
    stockQuantity.addEventListener('invalid',event=>{
      event.preventDefault();
      stockQuantity.setAttribute('aria-invalid','true');
      stockError.hidden=false;
      stockError.textContent=stockQuantity.validity.rangeOverflow
        ? 'La cantidad supera el máximo permitido.'
        : 'Introduce una cantidad entera de al menos 1 unidad.';
      focusQuantity();
    },options);
    stockQuantity.addEventListener('input',()=>{
      stockQuantity.removeAttribute('aria-invalid');
      stockError.hidden=true;
      stockError.textContent='';
    },options);
  }
}
document.addEventListener('pide-paga:workspace-changing',()=>pageListeners?.abort());
document.addEventListener('pide-paga:workspace-changed',mountProductControls);
mountProductControls();
