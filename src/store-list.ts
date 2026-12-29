import { categoryOptions, type DirectoryCard } from './store-directory.js';
import { merchantDirectoryView } from './merchant-listing.js';
import { platformThemeLink, platformThemeButton } from './platform-theme.js';
import { noticeAssets } from './platform-notices.js';
import { brandWordmark, faviconLink } from './brand.js';
import { backLink } from './back-link.js';

const escape = (value: string): string =>
  value.replace(
    /[&<>"']/g,
    (ch) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[ch] ?? ch,
  );
const logout =
  '<form action="/auth/google/salir" method="post"><button type="submit">Cerrar sesión</button></form>';
function page(
  title: string,
  contents: string,
  css = '/demo.css',
  extra = '',
  headingAction = '',
  skin = false,
  customHeading = false,
): string {
  return `<!doctype html><html lang="es"${skin ? ' class="platform-skin"' : ''}><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)} · Pide-Paga</title>${faviconLink}${noticeAssets}<link rel="stylesheet" href="${css}">${skin ? platformThemeLink : ''}<script type="module" src="/espacio-dinamico.js"></script><script type="module" src="/listado-tiendas.js"></script><main data-workspace="/mis-tiendas" tabindex="-1"${extra ? ' class="has-shop-actions"' : ''}>${customHeading ? contents : brandWordmark + (skin ? platformThemeButton : '') + '<div class="store-list-heading"><h1>' + escape(title) + '</h1>' + headingAction + '</div>' + contents + (extra ? '' : logout)}</main>${extra}</html>`;
}

export function storeList(
  canCreate: boolean,
  isAdmin: boolean,
  teamNotice: string,
  directory: DirectoryCard[],
  counts: ReadonlyMap<string, number>,
): string {
  return page(
    'Mis tiendas',
    merchantDirectoryView(directory, counts, canCreate, isAdmin, teamNotice, logout),
    '/demo.css',
    '',
    '',
    true,
    true,
  );
}

export function createStoreForm(name = '', error = '', category = 'Cafeterías'): string {
  return page(
    'Crear tienda',
    `<p><a class="google-link" data-full-navigation href="/mis-tiendas/nueva/importar?asistente=1">Crear tienda paso a paso (experimental)</a></p><p>Empieza por tu web o tu carta y revisa un borrador antes de publicar.</p><p><a class="google-link" data-full-navigation href="/mis-tiendas/nueva/importar">Importar carta y revisar borrador</a></p><form class="create-store-form" action="/mis-tiendas/nueva" method="post">
    ${error ? `<p role="alert">${escape(error)}</p>` : ''}
    <label for="store-name">Nombre de la tienda</label>
    <input id="store-name" name="name" value="${escape(name)}" required maxlength="80">
    <label for="store-category">Tipo de tienda</label><select required id="store-category" name="category">${categoryOptions(category)}</select><p>La tienda comenzará con una plantilla visual de esta categoría. Podrás cambiar sus ajustes.</p><button type="submit">Guardar tienda</button></form>
    ${backLink('/mis-tiendas', 'Volver a Mis tiendas')}`,
    '/demo.css',
    '',
    '',
    true,
  );
}

const adminCentre = '/mis-tiendas/pide-paga';
export function storeDeletionPage(store: { slug: string; name: string }, error = ''): string {
  return page(
    'Enviar tienda a la papelera',
    `<section class="admin-store"><h2>${escape(store.name)}</h2>
    <p>La tienda quedará oculta y no admitirá pedidos mientras esté en la papelera. Puedes recuperarla con su catálogo, pedidos, puntos de entrega y permisos.</p>
    ${error ? `<p role="alert" data-notice-only>${escape(error)}</p>` : ''}
    <form class="create-store-form" method="post" action="${adminCentre}" data-full-navigation>
      <input type="hidden" name="action" value="delete"><input type="hidden" name="store" value="${escape(store.slug)}">
      <label for="confirm-store">Escribe «${escape(store.name)}» para confirmar</label>
      <input id="confirm-store" name="confirmation" maxlength="80" autocomplete="off" required>
      <button type="submit">Enviar a la papelera</button>
    </form></section>${backLink(adminCentre + '?tienda=' + encodeURIComponent(store.slug), 'Cancelar')}`,
    '/demo.css',
    '',
    '',
    true,
  );
}

export function storeInspectionPage(
  view: {
    store: { slug: string; name: string; products: number; orders: number };
    products: readonly {
      name: string;
      price_cents: number;
      stock_units: number;
      sale_units: number;
    }[];
    hasNext: boolean;
  },
  number: number,
): string {
  const { store, products, hasNext } = view;
  const href = '/tiendas/' + encodeURIComponent(store.slug);
  const euro = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
  return page(
    store.name,
    `<p>Administración de Pide-Paga · Solo consulta</p>
  <p>Productos: ${store.products} · Pedidos: ${store.orders}</p>
  <section class="admin-store"><h2>Inventario</h2>
  ${products.length ? `<ul>${products.map((p) => `<li><strong>${escape(p.name)}</strong> · ${euro.format(p.price_cents / 100)} · En inventario: ${p.stock_units} · A la venta: ${p.sale_units}</li>`).join('')}</ul>` : '<p>No hay productos.</p>'}
  ${number > 1 ? `<a href="${href}?pagina=${number - 1}">Anterior</a> ` : ''}
  ${hasNext ? `<a href="${href}?pagina=${number + 1}">Siguiente</a>` : ''}</section>
  ${backLink(adminCentre, 'Volver a Administración')}`,
  );
}
