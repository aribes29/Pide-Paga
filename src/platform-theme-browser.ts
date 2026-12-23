/** Only platform surfaces with authored day/night palettes; same preference as NOCTIVA. */
export const platformThemeScript = `
const key='noctiva-day-theme';
const media=matchMedia('(prefers-color-scheme: dark)');
const root=document.documentElement;
const labels={es:['Modo oscuro','Modo claro'],ca:['Mode fosc','Mode clar'],en:['Dark mode','Light mode'],fr:['Mode sombre','Mode clair'],de:['Dunkler Modus','Heller Modus'],nl:['Donkere modus','Lichte modus']};
let preference;
try{preference=localStorage.getItem(key);}catch{}
function update(){
  if(preference==='day'||preference==='night') root.dataset.platformTheme=preference;
  else delete root.dataset.platformTheme;
  const light=preference==='day'||(preference!=='night'&&!media.matches);
  const name=(labels[root.lang]||labels.es)[light?0:1];
  for(const button of document.querySelectorAll('[data-platform-theme-toggle]')){
    button.setAttribute('aria-pressed',String(light));
    button.setAttribute('aria-label',name);
    button.title=name;
    button.querySelector('span').textContent=light?'\u2600\ufe0f':'\u{1f319}';
  }
}
update();
media.addEventListener('change',update);
document.addEventListener('click',event=>{
  const button=event.target.closest?.('[data-platform-theme-toggle]');
  if(!button)return;
  preference=button.getAttribute('aria-pressed')==='true'?'night':'day';
  try{localStorage.setItem(key,preference);}catch{}
  update();
});
document.addEventListener('pide-paga:workspace-changed',update);
new MutationObserver(update).observe(root,{attributes:true,attributeFilter:['lang']});
`;
