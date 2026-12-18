import { directoryCard, directoryFilters, type DirectoryCard } from './store-directory.js';
import { platformThemeLink } from './platform-theme.js';
import { noticeAssets } from './platform-notices.js';
import { brandWordmark, faviconLink } from './brand.js';
import { backLink } from './back-link.js';
import type { AuthorizedStore } from './application/open-merchant-session.js';

const escape = (value:string):string => value.replace(/[&<>"']/g,ch=>({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;',
})[ch] ?? ch);
const logout = '<form action="/auth/google/salir" method="post"><button type="submit">Cerrar sesión</button></form>';
function page(title:string, contents:string, css='/demo.css',extra='', headingAction='',skin=false): string {
  return `<!doctype html><html lang="es"${skin?' class="platform-skin"':''}><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)} · Pide-Paga</title>${faviconLink}${noticeAssets}<link rel="stylesheet" href="${css}">${skin?platformThemeLink:''}<script type="module" src="/espacio-dinamico.js"></script><script type="module" src="/listado-tiendas.js"></script><main data-workspace="/mis-tiendas" tabindex="-1"${extra?' class="has-shop-actions"':''}>${brandWordmark}<div class="store-list-heading"><h1>${escape(title)}</h1>${headingAction}</div>${contents}${extra?'':logout}</main>${extra}</html>`;
}

export function storeList(stores:readonly AuthorizedStore[],canCreate=false,isAdmin=false,teamNotice='',directory:DirectoryCard[]=[]):string {
  const admin=isAdmin?'<li><a class="google-link" href="/mis-tiendas/pide-paga">Pide-Paga · Administración</a></li>':'';
  const items = directory.map(store=>directoryCard(store,false)).join('');
  const action=canCreate?'<a class="create-store-link" href="/mis-tiendas/nueva"><span class="create-store-label">Crear tienda</span><span class="create-store-glyph" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg></span></a>':'';
  return page('Mis tiendas', teamNotice+(admin?`<ul class="store-list admin-shortcut">${admin}</ul>`:'')+`<section class="directory" data-directory>${isAdmin?directoryFilters(false):''}<p data-directory-notice role="status"></p><ul class="directory-list store-list">${items}</ul><nav data-directory-pages aria-label="Páginas de tiendas"></nav></section>`+(items?'':canCreate?'<p>Todavía no tienes tiendas. Puedes crear la primera.</p>':'<p>Tu cuenta ya no tiene acceso a ninguna tienda.</p>'), '/demo.css','',action,true);
}

export function createStoreForm(name='', error=''): string {
  return page('Crear tienda', `<p><a class="google-link" data-full-navigation href="/mis-tiendas/nueva/importar">Importar carta y revisar borrador</a></p><form class="create-store-form" action="/mis-tiendas/nueva" method="post">
    ${error?`<p role="alert">${escape(error)}</p>`:''}
    <label for="store-name">Nombre de la tienda</label>
    <input id="store-name" name="name" value="${escape(name)}" required maxlength="80">
    <button type="submit">Guardar tienda</button></form>
    ${backLink('/mis-tiendas','Volver a Mis tiendas')}`,'/demo.css','','',true);
}

const adminCentre='/mis-tiendas/pide-paga';
export function storeDeletionPage(store:{slug:string;name:string},error=''):string {
  return page('Enviar tienda a la papelera',`<section class="admin-store"><h2>${escape(store.name)}</h2>
    <p>La tienda quedará oculta y no admitirá pedidos mientras esté en la papelera. Puedes recuperarla con su catálogo, pedidos, puntos de entrega y permisos.</p>
    ${error?`<p role="alert" data-notice-only>${escape(error)}</p>`:''}
    <form class="create-store-form" method="post" action="${adminCentre}" data-full-navigation>
      <input type="hidden" name="action" value="delete"><input type="hidden" name="store" value="${escape(store.slug)}">
      <label for="confirm-store">Escribe «${escape(store.name)}» para confirmar</label>
      <input id="confirm-store" name="confirmation" maxlength="80" autocomplete="off" required>
      <button type="submit">Enviar a la papelera</button>
    </form></section>${backLink(adminCentre+'?tienda='+encodeURIComponent(store.slug),'Cancelar')}`,'/demo.css','','',true);
}

export function storeInspectionPage(view:{
  store:{slug:string;name:string;products:number;orders:number};
  products:readonly {name:string;price_cents:number;stock_units:number;sale_units:number}[];hasNext:boolean;
},number:number):string {
  const {store,products,hasNext}=view;
  const href='/tiendas/'+encodeURIComponent(store.slug);
  const euro=new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'});
  return page(store.name,`<p>Administración de Pide-Paga · Solo consulta</p>
  <p>Productos: ${store.products} · Pedidos: ${store.orders}</p>
  <section class="admin-store"><h2>Inventario</h2>
  ${products.length?`<ul>${products.map(p=>`<li><strong>${escape(p.name)}</strong> · ${euro.format(p.price_cents/100)} · En inventario: ${p.stock_units} · A la venta: ${p.sale_units}</li>`).join('')}</ul>`:'<p>No hay productos.</p>'}
  ${number>1?`<a href="${href}?pagina=${number-1}">Anterior</a> `:''}
  ${hasNext?`<a href="${href}?pagina=${number+1}">Siguiente</a>`:''}</section>
  ${backLink(adminCentre,'Volver a Administración')}`);
}
