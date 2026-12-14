import { brandWordmark, faviconLink } from './brand.js';
import { backLink } from './back-link.js';
import type { AuthorizedStore } from './application/open-merchant-session.js';

const escape = (value:string):string => value.replace(/[&<>"']/g,ch=>({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;',
})[ch] ?? ch);
const logout = '<form action="/auth/google/salir" method="post"><button type="submit">Cerrar sesión</button></form>';
function page(title:string, contents:string, css='/demo.css',extra='', headingAction=''): string {
  return `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)} · Pide-Paga</title>${faviconLink}<link rel="stylesheet" href="${css}"><main${extra?' class="has-shop-actions"':''}>${brandWordmark}<div class="store-list-heading"><h1>${escape(title)}</h1>${headingAction}</div>${contents}${extra?'':logout}</main>${extra}</html>`;
}

export function storeList(stores:readonly AuthorizedStore[],canCreate=false,isAdmin=false):string {
  const admin=isAdmin?'<li><a class="google-link" href="/mis-tiendas/pide-paga">Pide-Paga · Administración</a></li>':'';
  const items = admin+stores.map(store=>`<li><a class="google-link" href="/tiendas/${encodeURIComponent(store.slug)}">${escape(store.name)}</a></li>`).join('');
  const action=canCreate?'<a class="create-store-link" href="/mis-tiendas/nueva"><span class="create-store-label">Crear tienda</span><span class="create-store-glyph" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg></span></a>':'';
  return page('Mis tiendas', items ? `<p>Elige una tienda para continuar.</p><ul class="store-list">${items}</ul>` :
    canCreate?'<p>Todavía no tienes tiendas. Puedes crear la primera.</p>':
    '<p>Tu cuenta ya no tiene acceso a ninguna tienda. Si esperabas ver una aquí, habla con el responsable de esa tienda.</p>', '/demo.css','',action);
}

export function storePlaceholder(store:AuthorizedStore,products:string,actions:string):string {
  return page(store.name,'<p>La portada de esta tienda todavía no está disponible.</p>'+products+backLink('/mis-tiendas','Volver a Mis tiendas'),'/comercio-productos.css',actions);
}

export function createStoreForm(name='', error=''): string {
  return page('Crear tienda', `<form class="create-store-form" action="/mis-tiendas/nueva" method="post">
    ${error?`<p role="alert">${escape(error)}</p>`:''}
    <label for="store-name">Nombre de la tienda</label>
    <input id="store-name" name="name" value="${escape(name)}" required maxlength="80">
    <button type="submit">Guardar tienda</button></form>
    ${backLink('/mis-tiendas','Volver a Mis tiendas')}`);
}

export function platformAdminPage(stores:readonly {slug:string;name:string;products:number;orders:number}[], grants:readonly {slug:string;email:string}[]):string {
  const centre='/mis-tiendas/pide-paga';
  const lines=stores.map(store=>{
    const people=grants.filter(person=>person.slug===store.slug).map(person=>`<li><form method="post" action="${centre}">
      <input type="hidden" name="action" value="revoke"><input type="hidden" name="store" value="${escape(store.slug)}">
      <input type="hidden" name="email" value="${escape(person.email)}">${escape(person.email)} <button>Retirar permiso</button></form></li>`).join('');
    return `<section class="admin-store"><h2>${escape(store.name)}</h2><p>Productos: ${store.products} · Pedidos: ${store.orders}</p>
      ${people?`<ul>${people}</ul>`:'<p>No hay permisos de personal asignados desde el panel.</p>'}
      <form class="create-store-form" method="post" action="${centre}"><input type="hidden" name="action" value="grant">
      <input type="hidden" name="store" value="${escape(store.slug)}"><label for="invite-${escape(store.slug)}">Correo de Google del personal</label>
      <input id="invite-${escape(store.slug)}" type="email" name="email" maxlength="254" required><button>Dar acceso de personal</button></form></section>`;
  }).join('');
  return page('Pide-Paga','<p>Administración privada de la plataforma</p>'+lines+backLink('/mis-tiendas','Volver a Mis tiendas'));
}
