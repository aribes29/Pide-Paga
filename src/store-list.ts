import { backLink } from './back-link.js';
import type { AuthorizedStore } from './application/open-merchant-session.js';

const escape = (value:string):string => value.replace(/[&<>"']/g,ch=>({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;',
})[ch] ?? ch);
const logout = '<form action="/auth/google/salir" method="post"><button type="submit">Cerrar sesión</button></form>';
function page(title:string, contents:string, css='/demo.css',extra=''): string {
  return `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)} · Pide-Paga</title><link rel="stylesheet" href="${css}"><main${extra?' class="has-shop-actions"':''}><p class="eyebrow">PIDE-PAGA</p><h1>${escape(title)}</h1>${contents}${extra?'':logout}</main>${extra}</html>`;
}

export function storeList(stores:readonly AuthorizedStore[]):string {
  const items = stores.map(store=>`<li><a class="google-link" href="/tiendas/${encodeURIComponent(store.slug)}">${escape(store.name)}</a></li>`).join('');
  return page('Mis tiendas', items ? `<p>Elige una tienda para continuar.</p><ul class="store-list">${items}</ul>` :
    '<p>Tu cuenta ya no tiene acceso a ninguna tienda. Si esperabas ver una aquí, habla con el responsable de esa tienda.</p>');
}

export function storePlaceholder(store:AuthorizedStore,products:string,actions:string):string {
  return page(store.name,'<p>La portada de esta tienda todavía no está disponible.</p>'+products+backLink('/mis-tiendas','Volver a Mis tiendas'),'/comercio-productos.css',actions);
}
