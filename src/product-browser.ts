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

  if (form && feedback && progress && button && photoInput && typeof window.fetch==='function') {
    const notify=(text:string)=>{progress.textContent=text;};
    const fail=(message:string)=>{feedback.textContent=message;feedback.hidden=false;feedback.focus();};
    let busy=false;
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if (busy) return;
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
          button.disabled=false;
          form.removeAttribute('aria-busy');
          notify('');
        }
      }
    },options);
    // Back/forward cache may restore a page captured while the request was pending.
    window.addEventListener('pageshow',event=>{
      if (event.persisted) {
        busy=false;button.disabled=false;form.removeAttribute('aria-busy');notify('');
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
