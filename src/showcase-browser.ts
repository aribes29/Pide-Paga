export {};
const toggle = document.querySelector('#theme');
const knob = toggle?.querySelector('span');
if (toggle instanceof HTMLButtonElement && knob instanceof HTMLElement) {
  const update=(light:boolean)=>{
    document.body.classList.toggle('light',light);
    if(document.body.classList.contains('noctiva-ui'))document.documentElement.classList.toggle('noctiva-day',light);
    const colorScheme=document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if(colorScheme)colorScheme.content=light?'only light':'dark';
    toggle.setAttribute('aria-pressed',String(light));
    toggle.setAttribute('aria-label',light?'Modo oscuro':'Modo claro');
    knob.textContent=light?'☀️':'🌙';
  };
  const preference='noctiva-day-theme';
  try { update(localStorage.getItem(preference)==='day'); } catch { /* The toggle still works. */ }
  toggle.addEventListener('click',()=>{
    const light=!document.body.classList.contains('light');
    update(light);
    try { localStorage.setItem(preference,light?'day':'night'); } catch { /* Preference stays on this page. */ }
  });
}

// Preserve vertical working position while making the active tab visible on narrow screens.
function revealActiveMerchantTab(){
  const nav=document.querySelector<HTMLElement>('.noctiva-ui.merchant-ui .merchant-nav');
  const current=nav?.querySelector<HTMLElement>('[aria-current=page]');
  if(!nav||!current||nav.scrollWidth<=nav.clientWidth)return;
  const outer=nav.getBoundingClientRect(), item=current.getBoundingClientRect();
  if(item.left<outer.left||item.right>outer.right)
    nav.scrollLeft+=item.left+item.width/2-outer.left-outer.width/2;
}
revealActiveMerchantTab();
document.addEventListener('pide-paga:workspace-changed',revealActiveMerchantTab);
