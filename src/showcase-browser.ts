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
