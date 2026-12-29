import { escapeTeam, roles } from './noctiva-team.js';
import {
  invitationRecipientPath,
  invitationRecipientScriptPath,
  invitationRecipientStylePath,
} from './noctiva-team-invitation-links.js';
import { languageAssets, languageSelector } from './language.js';
import { faviconLink } from './brand.js';
import { teamInvitationTranslations } from './team-invitation-language.js';
import { settingsContactTranslations } from './settings-contact-language.js';

const copy = (source: string) =>
  '<span data-i18n="' + escapeTeam(source) + '">' + escapeTeam(source) + '</span>';
export const privateTestMessage =
  'En este Site privado puedes probar la gestión de enlaces. La aceptación con otro usuario necesita un entorno con Google habilitado.';
export function renderInvitationLinkPanel() {
  const roleOptions = Object.entries(roles)
    .map(
      ([key, role]) =>
        `<option value="${key}" data-i18n="${escapeTeam(role.label)}">${escapeTeam(role.label)}</option>`,
    )
    .join('');
  return `<section class="team-link-panel" data-team-links aria-labelledby="team-link-heading">
    <h4 id="team-link-heading" data-i18n="Invitar por enlace">Invitar por enlace</h4>
    <p>${copy('Crea un enlace de un solo uso, válido durante 24 horas. Compártelo solo con la persona que quieras invitar.')}</p>
    <div class="team-link-create"><label>${copy('Rol')}<select data-team-link-role>${roleOptions}</select></label><button type="button" data-team-link-create disabled>${copy('Crear enlace')}</button></div>
    <p class="settings-note" data-team-link-test-only hidden>${copy(privateTestMessage)}</p>
    <div class="team-link-generated" data-team-link-generated hidden>
      <p>${copy('Copia este enlace ahora. No volverá a mostrarse. No se envía ningún correo.')}</p>
      <label>${copy('Enlace generado')}<input type="text" data-team-link-value readonly autocomplete="off" spellcheck="false"></label>
      <button type="button" data-team-link-copy>${copy('Copiar enlace')}</button>
      <button type="button" data-team-link-hide>${copy('Ocultar enlace')}</button>
    </div>
    <p data-team-link-feedback role="status" aria-live="polite" hidden></p>
    <h4 data-i18n="Enlaces de invitación">Enlaces de invitación</h4>
    <div class="team-link-list" data-team-link-list aria-live="polite">${copy('Cargando enlaces…')}</div>
  </section>`;
}
export const invitationLinkOwnerCss = `
.noctiva-settings .team-link-panel{display:grid;gap:8px;margin-top:12px;padding:12px 0 0;border-top:1px solid var(--settings-line);min-width:0}
.noctiva-settings .team-link-panel h4,.noctiva-settings .team-link-panel p{margin:0;line-height:1.35}
.noctiva-settings .team-link-create{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:end;gap:8px}
.noctiva-settings .team-link-create button,.noctiva-settings .team-link-generated [data-team-link-copy]{background:#436d40;color:#fff;border:1px solid #436d40}
.noctiva-settings .team-link-generated{display:flex;flex-wrap:wrap;gap:8px;padding:9px;border-radius:10px;background:#fff0df;border:1px solid var(--settings-line);min-width:0}
.noctiva-settings .team-link-generated :is(p,label){flex-basis:100%;min-width:0}
.noctiva-settings .team-link-list{display:grid;gap:6px;min-width:0}
.noctiva-settings .team-link-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:6px;border-bottom:1px solid var(--settings-line);min-width:0;font-size:.83rem}
.noctiva-settings .team-link-row strong{min-width:0;overflow-wrap:anywhere}
.noctiva-settings .team-link-row small{flex:1 1 11rem;color:#5a455d}
.noctiva-settings .team-link-row button{margin-left:auto;font-size:.8rem}
@media(max-width:420px){.noctiva-settings .team-link-create{grid-template-columns:minmax(0,1fr)}}
`;
export function invitationRecipientPage(
  email: string,
  testOnly: boolean,
  unconfigured: boolean,
  context = '',
) {
  const ready = !!email && !testOnly && !unconfigured;
  const notice = testOnly
    ? privateTestMessage
    : unconfigured
      ? 'El inicio de sesión con Google todavía no está activado.'
      : '';
  return (
    '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Invitación al equipo de NOCTIVA</title>' +
    faviconLink +
    languageAssets +
    `<link rel="stylesheet" href="${invitationRecipientStylePath}"><script src="${invitationRecipientScriptPath}" defer></script>
    <header class="invite-header"><a href="/">Pide-Paga</a>${languageSelector}</header>
    <main class="invite-card" data-invitation-recipient data-verified="${Number(ready)}" data-context="${escapeTeam(context)}" data-disabled="${Number(!!notice)}">
      <h1 data-i18n="Invitación al equipo de NOCTIVA">Invitación al equipo de NOCTIVA</h1>
      <p>${copy('Entra con tu cuenta de Google y confirma la invitación. El enlace solo puede utilizarse una vez.')}</p>
      ${notice ? `<p class="invite-info" role="status">${copy(notice)}</p>` : ready ? `<p><strong>${copy('Cuenta verificada')}:</strong> ${escapeTeam(email)}</p>` : ''}
      <a class="invite-action" data-invitation-login hidden href="/auth/google?equipo=1">${copy(ready ? 'Cambiar cuenta de Google' : 'Continuar con Google')}</a>
      <section data-invitation-details hidden><p><strong>${copy('Rol')}:</strong> <span data-invitation-role></span></p><p><strong>${copy('Caduca')}:</strong> <span data-invitation-expiry></span></p>
      <button type="button" class="invite-action" data-invitation-accept disabled>${copy('Aceptar invitación')}</button></section>
      <p role="status" aria-live="polite" data-invitation-feedback hidden></p>
      <noscript><p>Para aceptar este enlace necesitas JavaScript y una cuenta de Google verificada.</p></noscript>
      <a href="/">${copy('Volver a Pide-Paga')}</a>
    </main></html>`
  );
}
export const invitationRecipientCss = `
:root{color-scheme:light dark;font-family:system-ui,sans-serif;background:#1b1226;color:#fff4ea}
*{box-sizing:border-box}body{margin:0;padding:16px;min-height:100vh;display:grid;align-content:start;gap:16px}
[hidden]{display:none!important}.invite-header{max-width:38rem;width:100%;margin-inline:auto;display:flex;justify-content:space-between;align-items:center}
.invite-header>a{color:inherit;text-decoration:none;font-size:1.2rem;font-weight:700}
.invite-card{max-width:38rem;width:100%;margin:12vh auto 0;background:#f4e3cd;color:#2b1d3a;padding:clamp(16px,5vw,32px);border-radius:16px;display:grid;gap:13px;border:1px solid #d8bfa5}
.invite-card h1,.invite-card p{margin:0;overflow-wrap:anywhere;line-height:1.45}
.invite-card h1{font:700 clamp(1.45rem,5vw,2rem)/1.2 Georgia,serif}
.invite-card a{color:#315b38}
.invite-card a.invite-action,.invite-action{border:1px solid #436d40;background:#436d40;color:white;font:650 1rem system-ui;min-height:44px;padding:10px 12px;border-radius:10px;text-decoration:none;text-align:center;cursor:pointer}
.invite-action:disabled{opacity:.55;cursor:not-allowed}
.invite-card section{display:grid;gap:8px}
.invite-info{background:#e5d6c3;padding:10px;border-radius:8px}
@media(prefers-color-scheme:light){:root{background:#f9f0e2;color:#2b1d3a}.invite-card{background:#fffaf0}}
`;

// The bearer never enters a URL query, cookie, server-rendered HTML or OAuth
// parameters. Keep it in this tab only, remove its fragment immediately, and
// submit it only by same-origin POST after a Google identity proof is present.
export const invitationRecipientScript = `
(() => {
  const root=document.querySelector('[data-invitation-recipient]');
  if(!root) return;
  const strings=${JSON.stringify({ ...settingsContactTranslations, ...teamInvitationTranslations })};
  const roles=${JSON.stringify(Object.fromEntries(Object.entries(roles).map(([key, value]) => [key, value.label])))};
  const pattern=/^[A-Za-z0-9_-]{43}$/;
  const key='pide-paga:noctiva-invitation-link:v1';
  const select=(s)=>root.querySelector(s);
  const login=select('[data-invitation-login]'), details=select('[data-invitation-details]'),
    accept=select('[data-invitation-accept]'), feedback=select('[data-invitation-feedback]');
  const locale=()=>document.documentElement.lang||'es';
  const copy=(node,source)=>{node.dataset.i18n=source;node.textContent=strings[source]?.[locale()]||source;};
  const report=(source)=>{copy(feedback,source);feedback.hidden=false;};
  let value='', unavailable=false;
  try {
    if(location.hash) {
      const fragment=location.hash.slice(1);
      history.replaceState(null,'',location.pathname);
      if(!pattern.test(fragment)) {sessionStorage.removeItem(key); unavailable=true;}
      else {sessionStorage.setItem(key,fragment); value=fragment;}
    } else value=sessionStorage.getItem(key)||'';
  } catch {unavailable=true; try{history.replaceState(null,'',location.pathname);}catch{}}
  const discard=()=>{value='';try{sessionStorage.removeItem(key);}catch{}};
  if(root.dataset.disabled==='1'){discard();return;}
  if(unavailable){discard();report('Tu navegador no conserva el enlace durante el inicio de sesión. Abre el enlace en otra pestaña o navegador.');return;}
  if(!pattern.test(value)){discard();report('Abre el enlace completo de invitación.');return;}
  login.hidden=false;
  if(root.dataset.verified!=='1') return;
  let role='', expires=0, busy=false;
  const updateDate=()=>{select('[data-invitation-expiry]').textContent=new Intl.DateTimeFormat(locale(),{dateStyle:'medium',timeStyle:'short'}).format(new Date(expires));};
  const request=async(action)=>{
    const data=new URLSearchParams({action,token:value,context:root.dataset.context||''});
    if(action==='accept')data.set('confirm','1');
    const response=await fetch(${JSON.stringify(invitationRecipientPath)},{method:'POST',credentials:'same-origin',mode:'same-origin',headers:{Accept:'application/json'},body:data,cache:'no-store'});
    const reply=await response.json().catch(()=>({}));
    if(!response.ok){
      if(response.status===401)report('Identifícate con Google para continuar.');
      else if(response.status===409){report('El enlace no está disponible o esta cuenta ya tiene acceso o invitación.');details.hidden=true;}
      else report('No se pudo comprobar la invitación. Vuelve a intentarlo.');
      return null;
    }
    return reply;
  };
  report('Comprobando invitación…');
  request('inspect').then((reply)=>{
    if(!reply || !Object.hasOwn(roles,reply.role) || !Number.isFinite(reply.expiresAt))return;
    role=roles[reply.role]; expires=reply.expiresAt; copy(select('[data-invitation-role]'),role); updateDate();
    details.hidden=false;accept.disabled=false;feedback.hidden=true;
  }).catch(()=>report('No se pudo comprobar la invitación. Vuelve a intentarlo.'));
  document.addEventListener('pide-paga:language-changed',()=>{if(expires)updateDate();});
  accept.addEventListener('click',async()=>{
    if(busy||!role||!value)return;
    busy=true;accept.disabled=true;
    try{
      const reply=await request('accept');
      if(reply?.accepted===true){
        discard();details.hidden=true;login.hidden=true;
        report('Invitación aceptada.');
        location.assign(reply.destination==='/mis-tiendas'?'/mis-tiendas':'/auth/google');
      }
    }catch{report('No se pudo comprobar la invitación. Vuelve a intentarlo.');}
    finally{busy=false;if(value)accept.disabled=false;}
  });
})();
`;
