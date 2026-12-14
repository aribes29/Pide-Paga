const role=document.querySelector<HTMLSelectElement>('#role');
const remember=document.querySelector<HTMLInputElement>('#remember');
const label=document.querySelector<HTMLElement>('label[for="remember"]');
const note=document.querySelector<HTMLElement>('#remember-note');
const customer=document.querySelector<HTMLElement>('#google-client');
const merchant=document.querySelector<HTMLElement>('#google-store');
const link=document.querySelector<HTMLAnchorElement>('#google-client-link');
if (role&&remember&&label&&note&&customer&&merchant&&link) {
  const update=()=>{
    const store=role.value==='store';
    customer.hidden=store;
    merchant.hidden=!store;
    label.hidden=note.hidden=remember.disabled=store;
    if(store)remember.checked=false;
    link.href='/auth/google?modo=cliente'+(remember.checked?'&recordar=1':'');
  };
  role.addEventListener('change',update);
  remember.addEventListener('change',update);
  window.addEventListener('pageshow',update);
  update();
}
