import { cartIconMarkup, cartIconSprite, storeCartIcon, type CartIconId } from './cart-icons.js';
import { menuCopies, menuText } from './demo-menu.js';
import { serviceCopies, serviceLabel } from './service-modes-copy.js';
import { languageSelector } from './language.js';
import { designElementsMarkup } from './design-elements-view.js';
import {
  digitallyOrderable,
  orderModeNotice,
  tableOrdersPaused,
  tableOrdersPauseNotice,
} from './order-mode.js';
import { readDesign, templateId } from './domain/store-design.js';
import { CatalogCopy, readCatalogCopy, normalizeNoctivaIngredients } from './catalog-copy.js';
import { languageAssets } from './language.js';
import { directoryPlaces } from './directory-places.js';
import {
  localizeSchedule,
  shippingVariants,
  variantAttr,
  minimumOrderVariants,
  shortageVariants,
  rateLimitVariants,
  orderReceivedVariants,
  readyDateVariants,
  pointLabelVariants,
} from './language-store-info.js';
import type { LocalizedVariants } from './language-store-info.js';
import {
  directoryRows,
  publicDirectory,
  directoryDistances,
  type DirectoryCard,
} from './store-directory.js';
import {
  customerDirectory,
  customerDirectoryDock,
  customerDirectoryHeader,
  customerDirectoryOrders,
} from './customer-listing.js';
import { contactDisplay, publicContact } from './noctiva-team-view.js';
import { noctivaVariety } from './noctiva-variety.js';
import { productBadge, badgeMarkup } from './product-badge.js';
import { appearanceCoverHeaders, appearanceLink, customCover } from './noctiva-appearance.js';
import {
  customerExtraPhotoPath,
  extraPhoto,
  extraPhotoResponse,
  extraPlaceholder,
} from './store-extras.js';
import { noticeAssets } from './platform-notices.js';
import { faviconLink } from './brand.js';
import { backLink } from './back-link.js';
import { categoryProfile, motifProfile } from './store-template.js';
import { importedAssetPath, renderImportedAsset } from './imported-store-style.js';
import { d1Orders, validOrderId, orderIdPattern, type Order } from './adapters/d1-orders.js';
import { d1DeliveryPoints, type DeliveryPoint } from './adapters/d1-delivery-points.js';
import { labelPoint } from './delivery-paths.js';
import { money, orderRef } from './order-view.js';
import { customerCss, customerCartCss, customerAvailabilityCss } from './customer-style.js';
import { brasaSlug } from './brasa.js';
import { commerceCover, commerceHeader } from './commerce-frame.js';
import { platformThemeLink, platformThemeButton } from './platform-theme.js';
import { dayImage, nightImage, showcaseScript } from './showcase-assets.js';
import { customerCatalog } from './adapters/d1-customer-catalog.js';
import type {
  CustomerDetail,
  CustomerExtra,
  CustomerProduct,
  CustomerStore,
} from './adapters/d1-customer-catalog.js';
import type { Database } from './d1.js';
import { parseStockUnits } from './application/inventory.js';
import { cartSubtotal } from './domain/delivery-checkout.js';
import { ConfirmCustomerOrder, type ConfirmOrderProblem } from './application/confirm-order.ts';
import { CartChanges, parseCartChange } from './application/cart-changes.ts';
import { OrderDeliveryState, type DeliveryPhase } from './domain/order-delivery-state.ts';
import { readBody } from './read-body.js';
import { accountForSession, consumeBudget, retryHeaders } from './request-limits.js';
import type { RateResult } from './request-limits.js';
import { configuredShopHoursLabels } from './store-hours-label.js';
import { eligiblePayments, paymentName, paymentState } from './store-payments.js';
import type { PaymentOption, PaymentState } from './store-payments.js';
import { describeHours, readExceptions } from './store-hours-exceptions.js';
import { defaultStoreHours } from './store-hours.js';
import type { StoreHours } from './store-hours.js';

const deliveryStatusMessages: Record<DeliveryPhase, string> = {
  'pending-out-of-range':
    'Pendiente de aceptación por la tienda: la dirección está fuera del radio de reparto.',
  'pending-unverified': 'Pendiente de aceptación por la tienda: no se pudo verificar la distancia.',
  accepted: 'Reparto aceptado por la tienda.',
  scheduled: 'Entrega sujeta a horario de la tienda.',
  'store-confirmation': 'Entrega sujeta a confirmación de la tienda.',
};

const checkoutMessages: Record<Exclude<ConfirmOrderProblem['reason'], 'below-minimum'>, string> = {
  'home-unavailable': 'Esta tienda no admite pedidos a domicilio desde esta pantalla.',
  'address-empty': 'Indica la dirección para la entrega a domicilio.',
  'address-invalid': 'Escribe una dirección válida para la entrega a domicilio.',
  'point-unavailable': 'Ese punto de recogida no está disponible en esta tienda.',
  'point-required': 'Elige un punto de entrega para continuar.',
  'payment-unavailable': 'Elige un método de pago disponible para esta entrega.',
  'cart-changed': 'El carrito ha cambiado. Revisa las cantidades y el total.',
  'shipping-changed': 'El coste del envío ha cambiado. Revisa el nuevo total antes de confirmar.',
  'payment-changed':
    'La tienda ha cambiado los métodos de pago. Actualiza la carta antes de confirmar.',
  'home-disabled': 'La tienda acaba de desactivar la entrega a domicilio. Selecciona otra opción.',
  'point-disabled':
    'Este punto de entrega ya no está disponible. Pide un QR actualizado en la tienda.',
  'stock-or-cart-changed':
    'El carrito ha cambiado o ya no hay suficientes unidades. Revisa las cantidades y el total antes de realizar el pedido.',
};

type Reply = (body: BodyInit | null, status?: number, headers?: Record<string, string>) => Response;
const html = { 'Content-Type': 'text/html; charset=utf-8', 'Referrer-Policy': 'same-origin' };
const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );
const amount = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 });
const storeUrl = (slug: string) => '/comprar/' + encodeURIComponent(slug);
const itemUrl = (base: string, item: CustomerProduct) =>
  base + '/productos/' + encodeURIComponent(item.id);
const withPoint = (href: string, point: DeliveryPoint | null) => {
  if (!point) return href;
  const [path, fragment] = href.split('#', 2);
  return (
    path +
    (path.includes('?') ? '&' : '?') +
    'punto=' +
    encodeURIComponent(point.id) +
    (fragment ? '#' + fragment : '')
  );
};
const pointBanner = (p: DeliveryPoint | null, receipt?: Order | null) => {
  if (!p) return '';
  const label = `<strong ${variantAttr(pointLabelVariants(p.kind, p.code, p.name))}>${escape(labelPoint(p))}</strong>${p.address ? ' · ' + escape(p.address) : ''}`;
  if (p.kind !== 'pickup') return `<p class="notice client-delivery">${label}</p>`;
  return `<div class="notice client-delivery client-delivery-dismissible" data-pickup-banner="${escape(p.id)}"${receipt?.delivery_point_id === p.id ? ' data-pickup-receipt="' + escape(receipt.id) + '"' : ''}>
    <p>${label}</p><button type="button" class="client-delivery-close" data-close-pickup-banner aria-label="Cerrar mensaje de recogida" data-i18n-aria-label="Cerrar mensaje de recogida">×</button>
  </div>`;
};
import {
  checkCoverage,
  deliveryRules,
  hasGeocoder,
  shippingFee,
  type DeliveryRules,
} from './delivery-quote.js';
type DeliveryContext = {
  rules?: DeliveryRules | null;
  geocoder?: boolean;
  point: DeliveryPoint | null;
  pickup: readonly DeliveryPoint[];
  takeaway?: DeliveryPoint | null;
  fulfilmentRequired?: boolean;
  home: boolean;
  homeAddress?: string;
  addressError?: boolean;
  pointError?: boolean;
  shopHours?: LocalizedVariants;
  checkoutErrorVariants?: LocalizedVariants;
  payments?: PaymentState;
};
type RemovedCartLine = { id: string; variant: string; units: number };

const identifier = orderIdPattern;
const itemPath = new RegExp(
  '^/comprar/([a-z0-9]+(?:-[a-z0-9]+)*)/productos/(' +
    identifier +
    ')(?:/(foto|anadir|quitar|ajustar|deshacer))?$',
);
const checkoutPath = /^\/comprar\/([a-z0-9]+(?:-[a-z0-9]+)*)\/realizar-pedido$/;
const shopPath = /^\/comprar\/([a-z0-9]+(?:-[a-z0-9]+)*)$/;
export const customerCartReconcilePath =
  /^\/comprar\/([a-z0-9]+(?:-[a-z0-9]+)*)\/carrito\/reconciliar$/;
export const customerAvailabilityPath = /^\/comprar\/([a-z0-9]+(?:-[a-z0-9]+)*)\/disponibilidad$/;

const logout =
  '<form class="compact-form" action="/cliente/salir" method="post"><button type="submit" data-i18n="Cerrar sesión">Cerrar sesión</button></form>';
type ScreenOptions = {
  store?: CustomerStore;
  hero?: boolean;
  dock?: string;
  storeInfo?: string;
  directory?: boolean;
  directoryPage?: 'orders';
};
const cover = (store: CustomerStore, main: boolean, storeInfo: boolean) =>
  store.slug === 'noctiva'
    ? commerceCover(
        store.name,
        'TIENDA · REUS',
        main,
        '/comprar/noctiva',
        readDesign(store.design_json).subtitle || 'Yocool · Fermentos lácteos artesanos',
        undefined,
        storeInfo,
      )
    : store.slug === brasaSlug
      ? commerceCover(
          store.name,
          'RESTAURANTE DE PRUEBA',
          main,
          undefined,
          main
            ? readDesign(store.design_json).subtitle ||
                'Elige, personaliza y pide sin salir de la carta.'
            : undefined,
          'brasa',
        )
      : commerceCover(
          store.name,
          categoryProfile(store.directory_category)?.label ?? 'TIENDA · PIDE-PAGA',
          main,
          undefined,
          readDesign(store.design_json).subtitle || store.import_tagline || undefined,
          store.design_template
            ? motifProfile(store.design_template, store.directory_category)?.key
            : categoryProfile(store.directory_category)?.key,
          storeInfo,
          store.import_template
            ? {
                logo: store.import_logo ? '/comprar/' + store.slug + '/marca/logo' : undefined,
                cover: store.import_cover
                  ? '/comprar/' + store.slug + '/marca/cabecera'
                  : undefined,
              }
            : undefined,
        );
// Keep each HTML version paired with its own stylesheet after deployments.
const customerStyleRevision = (() => {
  const stylesheet = customerCss + customerCartCss + customerAvailabilityCss;
  let hash = 2166136261;
  for (let i = 0; i < stylesheet.length; i++)
    hash = Math.imul(hash ^ stylesheet.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16);
})();
const screen = (
  title: string,
  body: string,
  {
    store,
    hero = false,
    dock = '',
    storeInfo = '',
    directory = false,
    directoryPage,
  }: ScreenOptions = {},
) => {
  const branded = store?.slug === 'noctiva';
  const design = readDesign(hero ? store?.design_json : undefined);
  const menuStyle = !branded ? readDesign(store?.design_json).menuStyle : undefined;
  const theme = directory || !!menuStyle;
  const header = commerceHeader(
    'cliente',
    '/comprar',
    branded,
    store ? cover(store, hero, !!storeInfo) : '',
  );
  return `<!doctype html><html lang="es"${theme ? ' class="platform-skin"' : ''}><head><meta charset="utf-8"><meta name="color-scheme" content="${theme ? 'light dark' : branded ? 'dark' : 'only light'}"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${escape(title)} · Pide-Paga</title>${faviconLink}${noticeAssets}${languageAssets}
  <link rel="stylesheet" href="/comercio-productos.css"><link rel="stylesheet" href="/carta-cliente.css?v=${customerStyleRevision}"><script type="module" src="/carta-cliente.js?v=${customerStyleRevision}"></script>${store ? '<script type="module" src="/espacio-dinamico.js"></script>' : ''}${branded ? appearanceLink + '<script type="module" src="/comprar/noctiva/portada.js"></script>' : ''}${theme ? platformThemeLink : ''}${store && (store.design_json || store.import_template || categoryProfile(store.directory_category)) ? `<link rel="stylesheet" href="${storeUrl(store.slug)}/marca/tema.css">` : ''}</head>
  <body class="customer-ui commerce-ui${store?.design_json && hero ? ' store-designed' : ''}${store?.design_template && templateId(store.design_template) && !branded && store.slug !== brasaSlug ? ' template-' + store.design_template : ''}${directory ? ' customer-directory' : ''}${store && (store.design_template || store.import_template || categoryProfile(store.directory_category)) ? ' imported-shop' : ''}${branded ? ' customer-noctiva noctiva-ui' : store?.slug === brasaSlug ? ' brasa-ui' : ''}${menuStyle ? ' menu-style-v1' : ''}"${menuStyle ? ` data-menu-palette="${menuStyle.palette}"` : ''}><a class="client-skip" href="#client-main" data-i18n="Saltar al contenido">Saltar al contenido</a>
  ${store ? cartIconSprite : ''}
  ${directory ? customerDirectoryHeader(logout) : menuStyle ? header.replace(languageSelector, languageSelector + platformThemeButton) : header}
  <main class="client-shell" id="client-main" ${store ? `data-workspace="${storeUrl(store.slug)}" data-order-mode="${store.order_mode ?? 'full'}"` : ''} tabindex="-1">${directory ? (directoryPage ? `<div class="cd-head"><h1 data-i18n="${escape(title)}">${escape(title)}</h1></div>` : '') : !store ? `<h1>${escape(title)}</h1>` : ''}${body}${storeInfo}</main>${designElementsMarkup(design)}${directory ? customerDirectoryDock(logout, directoryPage === 'orders') : dock}</body></html>`;
};
function listStores(stores: DirectoryCard[]) {
  const title = 'Tiendas cerca de ti';
  return screen(
    title,
    customerDirectory(stores, title) + '<script type="module" src="/listado-tiendas.js"></script>',
    { directory: true },
  );
}
const categoryUrl = (
  base: string,
  category: string | null,
  page = 1,
  jumpToProducts = true,
  search = '',
) => {
  const q = new URLSearchParams();
  if (category !== null) q.set('categoria', category);
  if (page > 1) q.set('pagina', String(page));
  if (search) q.set('q', search);
  return base + (q.size ? '?' + q.toString() : '') + (jumpToProducts ? '#customer-products' : '');
};
const stepIcon = (up: boolean) =>
  `<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path fill="currentColor" d="${up ? 'M2.5 10.5 8 5l5.5 5.5z' : 'M2.5 5.5 8 11l5.5-5.5z'}"/></svg>`;
const packSize = (item: CustomerProduct) =>
  item.quantity_milli !== null && item.unit
    ? amount.format(item.quantity_milli / 1000) + ' ' + item.unit
    : '';
function catalog(
  base: string,
  products: CustomerProduct[],
  page: number,
  next: boolean,
  categories: readonly string[],
  category: string | null,
  point: DeliveryPoint | null,
  copy: CatalogCopy,
  mode: CustomerStore['order_mode'],
  customTitle = '',
  styledMenu = false,
  search = '',
  editorialRestaurant = false,
  icon: CartIconId = 'fine',
) {
  const noctiva = base === storeUrl('noctiva');
  const quick = (item: CustomerProduct) =>
    item.price_cents === 0
      ? '<div class="client-quick"><span class="client-sold-out" data-i18n="Precio pendiente">Precio pendiente</span></div>'
      : !digitallyOrderable(mode, item.digital_orderable)
        ? `<div class="client-quick">${mode === 'catalog' ? '' : orderModeNotice(mode)}</div>`
        : `<div class="client-quick">${
            base === storeUrl(brasaSlug) && item.has_extras
              ? `<a data-live-buy${item.sale_units === 0 ? ' hidden' : ''} class="brasa-personalize" href="${escape(withPoint(itemUrl(base, item), point))}" aria-label="Personalizar ${escape(item.name)}" data-i18n="Personalizar">Personalizar</a>`
              : `<form class="compact-form" action="${escape(withPoint(itemUrl(base, item) + '/anadir', point))}" method="post" data-quick-add data-live-buy${item.sale_units === 0 ? ' hidden' : ''}>
    <input type="hidden" name="quantity" value="1"><input type="hidden" name="quick" value="1">
    ${category === null ? '' : `<input type="hidden" name="categoria" value="${escape(category)}">`}<input type="hidden" name="pagina" value="${page}">
    <button type="submit"${item.sale_units === 0 ? ' disabled' : ''} aria-label="Añadir ${escape(item.name)}"${noctiva ? ' data-noctiva-quick' : ''}><span class="client-add-copy" data-i18n="Añadir">Añadir</span> ${cartIconMarkup(icon)}</button></form>`
          }${item.sale_units === 0 ? '<span class="client-sold-out" data-live-sold>Agotado</span>' : ''}</div>`;
  const tiles = products
    .map((item) => {
      const variety = noctiva ? noctivaVariety(item.name) : null,
        size = packSize(item),
        canOrder = item.price_cents > 0 && digitallyOrderable(mode, item.digital_orderable),
        scarce = canOrder && item.sale_units > 0 && item.sale_units <= 5;
      return `<li data-order-mode-product="${item.id}" data-order-mode-enabled="${Number(canOrder)}" data-live-product="${item.id}" data-live-units="${item.sale_units}" data-live-name="${escape(item.name)}"${canOrder && item.sale_units === 0 ? ' class="noctiva-unavailable"' : ''}><a href="${escape(withPoint(itemUrl(base, item), point))}" aria-label="${escape(item.name)}" aria-describedby="price-${item.id}">${
        item.has_photo
          ? `<img src="${itemUrl(base, item)}/foto" alt="" width="360" height="270" loading="lazy" decoding="async">`
          : '<span class="catalog-no-photo" aria-hidden="true"><svg viewBox="0 0 56 56" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M13 21h30l-3 25H16zM22 24V16a6 6 0 0 1 12 0v8"/><path d="M22 35h12"/></svg></span>'
      }<span class="catalog-caption">${badgeMarkup(productBadge(item, noctiva), escape)}<strong>${copy.markup('product', item.id, 'name', item.name)}</strong><span class="catalog-price" id="price-${item.id}">${money(item.price_cents)}${noctiva && size ? ` <span class="noctiva-pack-size">· ${escape(size)}</span>` : ''}</span><span class="client-description">${variety ? copy.markup('product', item.id, 'summary', variety.summary) : copy.markup('product', item.id, 'description', item.description)}</span>${editorialRestaurant && item.ingredients ? `<span class="client-ingredients"><strong data-i18n="Ingredientes">Ingredientes</strong>: ${copy.markup('product', item.id, 'ingredients', item.ingredients)}</span>` : ''}${noctiva && scarce ? `<span class="noctiva-low-stock" data-live-stock>${item.sale_units === 1 ? 'Queda 1' : 'Quedan ' + item.sale_units}</span>` : ''}</span></a>${quick(item)}</li>`;
    })
    .join('');
  const categoryNav = categories.length
    ? `<nav class="client-categories" aria-label="Categorías de productos" data-i18n-aria-label="Categorías de productos">${[null, ...categories].map((label) => `<a href="${escape(withPoint(categoryUrl(base, label, 1, false, search), point))}"${category === label ? ' aria-current="true"' : ''}>${label === null ? '<span data-i18n="Todas">Todas</span>' : escape(label)}</a>`).join('')}</nav>`
    : '';
  const title = `<div class="client-catalog-title"><p class="client-eyebrow" data-i18n="HAZLO A TU GUSTO">HAZLO A TU GUSTO</p><h2 id="customer-products" tabindex="-1">${category ? escape(category) : customTitle ? escape(customTitle) : '<span data-i18n="La carta">La carta</span>'}</h2></div>`;
  const count = `<p class="client-catalog-count" role="status" data-inline-only data-live-count>${products.length} ${products.length === 1 ? 'opción' : 'opciones'}</p>`;
  const sidebar = categoryNav
    ? `<aside class="client-catalog-sidebar"><header class="client-section-head">${title}</header>${categoryNav}</aside>`
    : '';
  const searchForm = styledMenu
    ? `<form class="menu-search" method="get" action="${escape(base)}"><label>${menuText(menuCopies.search)}<input name="q" type="search" maxlength="80" value="${escape(search)}"></label>${category === null ? '' : `<input type="hidden" name="categoria" value="${escape(category)}">`}${point ? `<input type="hidden" name="punto" value="${escape(point.id)}">` : ''}<button type="submit">${menuText(menuCopies.submit)}</button></form>`
    : '';
  return `${searchForm}${editorialRestaurant ? '<p class="editorial-allergen-note" data-i18n="Consulta al comercio sobre alérgenos">Consulta al comercio sobre alérgenos</p>' : ''}<div class="client-layout">${sidebar}<section aria-labelledby="customer-products">
  ${sidebar ? '' : `<header class="client-section-head">${title}</header>`}${count}
  ${tiles ? `<ul class="catalog-grid">${tiles}</ul>` : ''}<p class="client-empty" data-live-empty${tiles ? ' hidden' : ''} data-i18n="No hay productos a la venta en esta página.">No hay productos a la venta en esta página.</p>
  ${
    noctiva
      ? `<ul class="noctiva-trust" aria-label="Sobre NOCTIVA">
    <li data-i18n="Elaborado en Reus">Elaborado en Reus</li><li data-i18n="Conservar en frío">Conservar en frío</li><li data-i18n="Contiene leche">Contiene leche</li><li data-i18n="Pequeños lotes">Pequeños lotes</li>
  </ul>`
      : ''
  }
  ${page > 1 || next ? `<nav class="catalog-pages" aria-label="Páginas de productos" data-i18n-aria-label="Páginas de productos">${page > 1 ? `<a href="${escape(withPoint(categoryUrl(base, category, page - 1, true, search), point))}" data-i18n="Anterior">Anterior</a>` : ''}${next ? `<a href="${escape(withPoint(categoryUrl(base, category, page + 1, true, search), point))}" data-i18n="Siguiente">Siguiente</a>` : ''}</nav>` : ''}</section></div>`;
}
type Extra = CustomerExtra;
type Cart = Awaited<ReturnType<ReturnType<typeof customerCatalog>['cart']>>;
const extraKind = (id: string) =>
  id.startsWith('_') ? ('extra' as const) : ('product_extra' as const);
const extraKey = (productId: string, id: string) =>
  id.startsWith('_') ? id : productId + ':' + id;
const extraKeys = (productId: string, extras: readonly { id: string }[]) =>
  extras.map((e) => extraKey(productId, e.id));
function cartCopyIds(cart: Cart): string[] {
  return cart.flatMap((row) => {
    try {
      const extras = JSON.parse(row.extras_snapshot ?? '[]') as { id: string }[];
      return [row.id, ...extraKeys(row.id, extras)];
    } catch {
      return [row.id];
    }
  });
}
function extraText(
  copy: CatalogCopy,
  productId: string,
  e: { id: string; name: string; label?: string },
  field: 'name' | 'label',
) {
  return copy.markup(
    extraKind(e.id),
    extraKey(productId, e.id),
    e.id.startsWith('_') ? field : 'name',
    field === 'name' ? e.name : e.label || e.name,
  );
}
function extraLabelAttr(copy: CatalogCopy, productId: string, e: Extra) {
  return copy.attr(
    extraKind(e.id),
    extraKey(productId, e.id),
    e.id.startsWith('_') ? 'label' : 'name',
    e.label,
  );
}
const safePage = (raw: string | null) =>
  raw !== null && /^[1-9][0-9]{0,3}$/.test(raw) ? Number(raw) : 1;
const cartUnits = (cart: Cart) => cart.reduce((sum, row) => sum + row.units, 0);
const countLabel = (cart: Cart) => {
  const n = cartUnits(cart);
  return `${n} ${n === 1 ? 'artículo' : 'artículos'}`;
};
const cartTotal = cartSubtotal;
const checkoutUrl = (base: string, category: string | null, page: number, removed = false) => {
  const q = new URLSearchParams({ ver: 'pedido' });
  if (removed) q.set('quitado', '1');
  if (category !== null) q.set('categoria', category);
  if (page > 1) q.set('pagina', String(page));
  return base + '?' + q.toString() + '#customer-cart';
};
const dockTotal = (cart: Cart) =>
  cart.some((row) => !row.available) ? 'Por revisar' : money(cartTotal(cart));
const cartDock = (
  href: string,
  cart: Cart,
  consultation = false,
  icon: CartIconId = 'fine',
) => `<footer class="client-dock${consultation ? ' client-dock-consultation' : ''}" aria-label="Navegación y pedido" data-i18n-aria-label="Navegación y pedido"><div class="client-dock-inner">
  ${backLink('/comprar', 'Volver a tiendas')}
  ${consultation ? '' : `<a class="client-order-link" data-open-cart aria-haspopup="dialog"${cart.length ? '' : ' aria-disabled="true" tabindex="-1"'} href="${escape(href)}"><span data-i18n="Ver pedido">Ver pedido</span><strong data-cart-total>${dockTotal(cart)}</strong><span class="client-cart-mark"><span class="client-cart-badge" aria-hidden="true"${cartUnits(cart) === 0 ? ' hidden' : ''}><span data-cart-badge>${cartUnits(cart)}</span></span>${cartIconMarkup(icon)}<strong class="client-cart-count-sr" data-cart-count>${countLabel(cart)}</strong></span></a>`}
  ${logout}
  </div></footer>`;
const orderNotice = (receipt: Order) => {
  const received = orderReceivedVariants(orderRef(receipt.id), !receipt.payment_snapshot);
  const deliveryStatus =
    deliveryStatusMessages[new OrderDeliveryState(receipt.delivery_status).phase];
  const ready = receipt.delivery_ready_at
    ? readyDateVariants(receipt.delivery_ready_at, receipt.shipping_cents)
    : null;
  const pointLabel =
    receipt.delivery_point_kind && receipt.delivery_point_code
      ? pointLabelVariants(
          receipt.delivery_point_kind,
          receipt.delivery_point_code,
          receipt.delivery_point_name,
        )
      : null;
  return `<p class="notice success" role="status" data-order-receipt data-notice-only data-notice-query="pedido"><span ${variantAttr(received)}>${escape(received.es)}</span>${receipt.home_delivery_address ? ` <strong data-i18n="A domicilio">A domicilio</strong> · ${escape(receipt.home_delivery_address)}. <span data-i18n="${escape(deliveryStatus)}">${escape(deliveryStatus)}</span>${ready ? ` <span ${variantAttr(ready)}>${escape(ready.es)}</span>` : ''}` : pointLabel ? ` <strong ${variantAttr(pointLabel)}>${escape(pointLabel.es)}</strong>${receipt.delivery_point_address ? ' · ' + escape(receipt.delivery_point_address) : ''}.` : ''}</p>`;
};
function paymentReceipt(order: Order): string {
  if (
    !order.payment_snapshot ||
    !new OrderDeliveryState(order.delivery_status).allowsPaymentDetails
  )
    return '';
  let payment: PaymentOption;
  try {
    payment = JSON.parse(order.payment_snapshot) as PaymentOption;
  } catch {
    return '';
  }
  const label = paymentName(payment.id);
  if (!label) return '';
  return (
    '<section class="notice" aria-label="Pago de tu pedido" data-i18n-aria-label="Pago de tu pedido"><strong><span data-i18n="Método elegido:">Método elegido:</span> <span data-i18n="' +
    escape(label) +
    '">' +
    escape(label) +
    '</span></strong><p>' +
    (payment.id === 'cash'
      ? '<span data-i18n="Paga en efectivo al recibir tu pedido.">Paga en efectivo al recibir tu pedido.</span>'
      : (payment.id === 'transfer'
          ? 'IBAN: '
          : '<span data-i18n="Número de Bizum:">Número de Bizum:</span> ') +
        escape(payment.recipient)) +
    '</p>' +
    (payment.instructions ? '<p>' + escape(payment.instructions) + '</p>' : '') +
    '<small data-i18n="La web no ha realizado ningún cobro.">La web no ha realizado ningún cobro.</small></section>'
  );
}
function cartContents(
  base: string,
  cart: Cart,
  {
    point,
    pickup,
    takeaway,
    fulfilmentRequired,
    home,
    homeAddress,
    addressError,
    pointError,
    shopHours,
    checkoutErrorVariants,
    payments,
    rules,
    geocoder,
  }: DeliveryContext,
  copy: CatalogCopy,
  error?: string,
  removed = false,
  undo?: RemovedCartLine,
  icon: CartIconId = storeCartIcon(base === storeUrl('noctiva') ? 'noctiva' : ''),
) {
  const shortages = cart.filter((row) => !row.available);
  const total = cartTotal(cart),
    noctiva = base === storeUrl('noctiva');
  const lines = cart
    .map((row) => {
      const name = escape(row.name ?? 'Producto ya no disponible');
      const actions = base + '/productos/' + encodeURIComponent(row.id);
      const variant = `<input type="hidden" name="variant" value="${escape(row.variant)}">`;
      const productUnits = cart.reduce(
        (sum, line) => sum + (line.id === row.id ? line.units : 0),
        0,
      );
      const stepper = `<form class="compact-form cart-line-quantity" action="${escape(withPoint(actions + '/ajustar', point))}" method="post" data-cart-mutation aria-label="Cantidad de ${name}">${variant}<input type="hidden" name="actual" value="${row.units}">
        <button type="submit" name="paso" value="-1" aria-label="Reducir cantidad de ${name}"${row.units < 2 ? ' disabled' : ''}>−</button>
        <span aria-label="${row.units} ${row.units === 1 ? 'unidad' : 'unidades'}">${row.units}</span>
        <button type="submit" name="paso" value="1" aria-label="Aumentar cantidad de ${name}"${!row.available || row.sale_units <= productUnits ? ' disabled' : ''}>+</button>
      </form>`;
      const price = `<strong class="cart-line-price">${row.available ? money(row.units * row.price_cents) : row.price_pending ? '<span data-i18n="Precio pendiente">Precio pendiente</span>' : row.digital_disabled ? orderModeNotice('partial') : row.sale_units === 0 ? 'Agotado' : row.units > row.sale_units ? 'Quedan ' + row.sale_units : 'Revisar'}</strong>`;
      const remove = `<form class="compact-form" action="${escape(withPoint(actions + '/quitar', point))}" method="post" data-cart-mutation>${variant}<button class="remove-line" type="submit" aria-label="Quitar ${name} del carrito" title="Quitar del carrito" data-i18n-title="Quitar del carrito"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 6h18M9 6V3h6v3m4 0-1 15H6L5 6m5 4v7m4-7v7"/></svg>${noctiva ? '<span data-i18n="Eliminar">Eliminar</span>' : ''}</button></form>`;
      const unitPrice =
        row.price_cents > 0 && row.units > 1
          ? `<small data-cart-unit-price>${money(row.price_cents)} por unidad</small>`
          : '';
      let extras: { id: string; name: string; label?: string; price_cents: number }[] = [];
      try {
        extras = JSON.parse(row.extras_snapshot ?? '[]');
      } catch {
        /* No badge for missing metadata. */
      }
      const pricing = `data-passive-cart-line="${escape(row.id)}" data-cart-units="${row.units}" data-cart-available="${row.available ? '1' : '0'}" data-cart-variant="${escape(row.variant)}" data-cart-base-cents="${row.price_cents === null ? '' : row.price_cents - extras.reduce((sum, e) => sum + e.price_cents, 0)}" data-cart-extra-cents="${escape(JSON.stringify(Object.fromEntries(extras.map((e) => [e.id, e.price_cents]))))}"`;
      if (noctiva) {
        const variety = row.name ? noctivaVariety(row.name) : null;
        const weight =
          row.quantity_milli !== null && row.unit
            ? amount.format(row.quantity_milli / 1000) + ' ' + row.unit
            : '';
        const summary = variety?.tone === 'premium' ? 'Mezcla de 4 cultivos' : variety?.summary;
        return `<li class="noctiva-cart-line" ${pricing}>${row.has_photo ? `<img class="noctiva-cart-photo" src="${escape(actions + '/foto')}" width="64" height="64" alt="" loading="lazy">` : '<span class="noctiva-cart-photo no-photo" aria-hidden="true">·</span>'}
        <div class="cart-line-info"><strong>${row.name ? copy.markup('product', row.id, 'name', row.name) : name}</strong>${weight || summary ? `<small class="noctiva-cart-line-meta">${escape([weight, summary].filter(Boolean).join(' · '))}</small>` : ''}
        ${extras.length ? `<div class="noctiva-cart-extras">${extras.map((e) => `<span class="noctiva-cart-extra"><span aria-hidden="true">✓</span> <span>${extraText(copy, row.id, e, 'label')}</span><small data-cart-extra-price="${escape(e.id)}"> · +${money(e.price_cents)}</small></span>`).join('')}</div>` : row.extras_label ? `<small>+ ${escape(row.extras_label)}</small>` : ''}${unitPrice}</div>
        <div class="cart-line-actions">${price}${stepper}${remove}</div></li>`;
      }
      return `<li ${pricing}><div class="cart-line-info"><strong>${row.name ? copy.markup('product', row.id, 'name', row.name) : name}</strong>
      ${extras.length ? `<small>+ ${extras.map((e) => extraText(copy, row.id, e, 'label')).join(', ')}</small>` : row.extras_label ? `<small>+ ${escape(row.extras_label)}</small>` : ''}${unitPrice}${stepper}</div>
      <div class="cart-line-actions">${price}${remove}</div></li>`;
    })
    .join('');
  const takeawaySelected = homeAddress === undefined && takeaway && point?.id === takeaway.id;
  const noFulfilment = !point && !pickup.length && !takeaway && !home && fulfilmentRequired;
  const takeawayRadio = takeaway
    ? `<label class="noctiva-delivery-card"><input type="radio" name="punto" value="para-llevar" required data-delivery-option aria-describedby="checkout-point-error"${takeawaySelected ? ' checked' : ''}${pointError && !pickup.length ? ' aria-invalid="true" autofocus' : ''}><span><strong>${serviceLabel('takeaway')}</strong><small>${escape(takeaway.name ?? takeaway.code)}${takeaway.address ? ' · ' + escape(takeaway.address) : ''} · ${serviceLabel('counterHelp')}</small></span></label>`
    : '';
  const takeawayOption = takeaway
    ? `<option value="para-llevar"${takeawaySelected ? ' selected' : ''} ${variantAttr(serviceCopies.takeaway)}>${serviceCopies.takeaway.es}</option>`
    : '';
  const deliveryCards = noctiva
    ? `<fieldset class="noctiva-delivery"><legend data-i18n="Punto de entrega">Punto de entrega</legend>
    ${pickup
      .map(
        (
          p,
          index,
        ) => `<label class="noctiva-delivery-card"><input type="radio" name="punto" value="${escape(p.id)}" required data-delivery-option aria-describedby="checkout-point-error"${homeAddress === undefined && p.id === point?.id ? ' checked' : ''}${pointError && index === 0 ? ' aria-invalid="true" autofocus' : ''}>
      <span><strong>${escape(p.name ?? p.code)}</strong><small${p.address ? '' : ' data-i18n="La tienda confirma la dirección y el horario."'}>${p.address ? escape(p.address) : 'La tienda confirma la dirección y el horario.'}</small></span></label>`,
      )
      .join('')}
    ${takeawayRadio}
    ${home ? `<label class="noctiva-delivery-card"><input type="radio" name="punto" value="domicilio" required data-delivery-option aria-describedby="checkout-point-error"${homeAddress !== undefined ? ' checked' : ''}${pointError && !pickup.length && !takeaway ? ' aria-invalid="true" autofocus' : ''}><span><strong data-i18n="A domicilio">A domicilio</strong><small data-i18n="Indica la dirección para que la tienda confirme el reparto.">Indica la dirección para que la tienda confirme el reparto.</small></span></label>` : ''}</fieldset>`
    : '';
  const paymentOptions = payments?.raw
    ? eligiblePayments(payments, !!(home || pickup.length || takeaway || point?.kind === 'pickup'))
    : [];
  const choice =
    payments?.raw && cart.length
      ? paymentOptions.length
        ? `<label class="checkout-payment" for="checkout-payment" data-i18n="Método de pago">Método de pago</label>
      <select id="checkout-payment" name="pago" required><option value="" data-i18n="Elige cómo pagar">Elige cómo pagar</option>${paymentOptions.map((m) => `<option value="${m.id}" data-i18n="${escape(paymentName(m.id))}">${escape(paymentName(m.id))}</option>`).join('')}</select>
      <small data-i18n="No se realiza ningún cobro desde esta web. Recibirás los datos tras confirmar.">No se realiza ningún cobro desde esta web. Recibirás los datos tras confirmar.</small>`
        : '<p class="notice error" data-i18n="No hay métodos de pago disponibles para esta entrega.">No hay métodos de pago disponibles para esta entrega.</p>'
      : '';
  const fee = rules ? shippingFee(rules, total) : 0;
  const appliedFee = homeAddress !== undefined ? fee : 0;
  const totals = `<dl class="cart-breakdown"><div><dt data-i18n="Subtotal">Subtotal</dt><dd data-passive-cart-total>${money(total)}</dd></div><div><dt data-i18n="Entrega">Entrega</dt><dd data-shipping data-fee="${rules?.shipping_cents ?? 0}" data-free-from="${rules?.free_shipping_cents ?? 0}">${money(appliedFee)}</dd></div></dl>
    <p class="cart-total"><span data-i18n="Total a pagar:">Total a pagar:</span><strong data-full-cart-total aria-live="polite">${money(total + appliedFee)}</strong></p>`;
  return `
    ${error && !pointError ? `<div class="notice error" role="alert"${addressError ? ' data-notice-only data-address-error' : ''}><p ${checkoutErrorVariants?.es === error ? variantAttr(checkoutErrorVariants) : `data-i18n="${escape(error)}"`}>${escape(error)}</p>${!addressError && shortages.length ? `<ul>${shortages.map((row) => `<li><strong>${escape(row.name ?? 'Producto ya no disponible')}:</strong> ${row.price_pending ? '<span data-i18n="Precio pendiente">Precio pendiente</span>' : row.digital_disabled ? orderModeNotice('partial') : row.sale_units === 0 ? '<span data-i18n="no quedan unidades.">no quedan unidades.</span>' : row.units > row.sale_units ? `<span ${variantAttr(shortageVariants(row.units, row.sale_units))}>pediste ${row.units}; quedan ${row.sale_units}.</span>` : '<span data-i18n="revisa la cantidad o los extras seleccionados.">revisa la cantidad o los extras seleccionados.</span>'}</li>`).join('')}</ul>` : ''}</div>` : ''}
    ${undo ? `<div class="cart-undo"><p role="status" data-notice-only data-i18n="Producto eliminado.">Producto eliminado.</p><form class="compact-form" data-cart-mutation action="${escape(withPoint(base + '/productos/' + encodeURIComponent(undo.id) + '/deshacer', point))}" method="post"><input type="hidden" name="variant" value="${escape(undo.variant)}"><input type="hidden" name="cantidad" value="${undo.units}"><button type="submit" data-i18n="Deshacer">Deshacer</button></form></div>` : ''}
    ${removed ? '<p class="notice success" role="status" data-notice-query="quitado" data-i18n="Producto eliminado.">Producto eliminado.</p>' : ''}
    <div${noctiva ? ' class="noctiva-cart-grid"' : ''}><div${noctiva ? ' class="noctiva-cart-items"' : ''}>${lines ? `<ul class="inventory-list">${lines}</ul>` : '<p data-i18n="Tu carrito está vacío.">Tu carrito está vacío.</p>'}
    ${shortages.length ? '<p data-i18n="Retira del carrito las líneas no disponibles para continuar.">Retira del carrito las líneas no disponibles para continuar.</p>' : ''}</div>
    ${noctiva ? '' : totals}
    <div class="client-order-actions"><form class="compact-form" action="${escape(withPoint(base + '/realizar-pedido', point))}" method="post"><input type="hidden" name="pedido" value="${crypto.randomUUID()}"><input type="hidden" name="total" value="${total}"><input type="hidden" name="envio" value="${appliedFee}">${takeaway ? `<input type="hidden" name="takeaway_point" value="${escape(takeaway.id)}">` : ''}
    ${
      !cart.length
        ? ''
        : point?.kind === 'table'
          ? `<p><strong data-i18n="Mesa:">Mesa:</strong> ${escape(point.code)}</p>`
          : pickup.length || takeaway || home
            ? `${noctiva ? deliveryCards : `<label for="checkout-point" data-i18n="Punto de entrega">Punto de entrega</label><select id="checkout-point" name="punto" required aria-describedby="checkout-point-error${shopHours ? ' checkout-hours' : ''}"${pointError ? ' aria-invalid="true" autofocus' : ''}><option value="" data-i18n="Elige un punto de entrega">Elige un punto de entrega</option>${pickup.map((p) => `<option value="${p.id}"${!homeAddress && p.id === point?.id ? ' selected' : ''}>${escape(p.name ?? p.code)}${p.address ? ' · ' + escape(p.address) : ''}</option>`).join('')}${takeawayOption}${home ? `<option value="domicilio"${homeAddress !== undefined ? ' selected' : ''} data-i18n="A domicilio">A domicilio</option>` : ''}</select>`}<p class="cart-point-error" id="checkout-point-error" role="alert" data-inline-only${pointError ? '' : ' hidden'}>${pointError ? 'Elige un punto de entrega para continuar.' : ''}</p>
    ${takeaway && !noctiva ? `<small>${serviceLabel('takeaway')}: ${escape(takeaway.name ?? takeaway.code)}${takeaway.address ? ' · ' + escape(takeaway.address) : ''}</small>` : ''}
    ${shopHours ? `<small id="checkout-hours"><span data-i18n="Horario de la tienda:">Horario de la tienda:</span> <span ${variantAttr(shopHours)}>${escape(shopHours.es)}</span>. <span data-i18n="Confirma el horario de recogida con la tienda.">Confirma el horario de recogida con la tienda.</span></small>` : ''}
    ${home ? `<div data-home-address><label for="checkout-address" data-i18n="Dirección para entrega">Dirección para entrega</label><input id="checkout-address" name="direccion" autocomplete="street-address" maxlength="240" aria-describedby="home-address-help"${addressError ? ' aria-invalid="true" autofocus' : ''} value="${escape(homeAddress ?? '')}"><small id="home-address-help">${geocoder ? '<span data-i18n="Al confirmar, se envía solo la dirección a Google Maps para comprobar la distancia.">Al confirmar, se envía solo la dirección a Google Maps para comprobar la distancia.</span> ' : ''}<span data-i18n="Entrega sujeta a confirmación si está fuera del radio o no se puede comprobar.">Entrega sujeta a confirmación si está fuera del radio o no se puede comprobar.</span> ${rules?.minimum_order_cents ? '<span data-i18n="Pedido mínimo:">Pedido mínimo:</span> ' + money(rules.minimum_order_cents) + '. ' : ''}${rules?.lead_hours ? '<span data-i18n="Antelación mínima:">Antelación mínima:</span> ' + rules.lead_hours + ' h. ' : ''}<span data-i18n="La hora de entrega no se garantiza.">La hora de entrega no se garantiza.</span></small></div>` : ''}`
            : noFulfilment
              ? `<p class="notice error">${serviceLabel('noChannel')}</p>`
              : ''
    }
    ${choice}${noctiva ? totals + '<p class="noctiva-cart-test" data-i18n="' + (payments?.raw ? 'No se cobra online. Si eliges un pago manual, podrás acordarlo con la tienda.' : 'Pedido de prueba. No se cobrará ningún importe.') + '">' + (payments?.raw ? 'No se cobra online. Si eliges un pago manual, podrás acordarlo con la tienda.' : 'Pedido de prueba. No se cobrará ningún importe.') + '</p>' : ''}
    <button type="submit"${!cart.length || shortages.length || noFulfilment || (payments?.raw && !paymentOptions.length) ? ' disabled' : ''}><span data-i18n="Realizar pedido">Realizar pedido</span>${noctiva ? ` · <span data-checkout-count>${countLabel(cart)}</span> · <span data-checkout-submit-total>${money(total + appliedFee)}</span>` : ''} ${cartIconMarkup(icon)}</button></form>
    ${noctiva ? '' : '<small data-i18n="Pedido de prueba. No se cobrará ningún importe.">Pedido de prueba. No se cobrará ningún importe.</small>'}</div></div>
    ${noctiva ? '<ul class="noctiva-cart-trust" aria-label="Sobre NOCTIVA"><li data-i18n="Elaborado en Reus">Elaborado en Reus</li><li data-i18n="Conservar en frío">Conservar en frío</li><li data-i18n="Contiene leche">Contiene leche</li><li data-i18n="Pequeños lotes">Pequeños lotes</li></ul>' : ''}`;
}
const cartDialog = (
  backHref: string,
  contents: string,
  show: boolean,
  noctiva = false,
) => `<dialog class="client-cart${noctiva ? ' noctiva-cart' : ''}" id="customer-cart" aria-labelledby="cart-title"${show ? ' open data-auto-open' : ''}>
  <header class="client-cart-head"><div><h2 id="cart-title" data-i18n="Tu pedido">Tu pedido</h2>${noctiva ? '<p>NOCTIVA · Yocool, fermentos lácteos artesanos</p>' : ''}</div><a href="${escape(backHref)}" class="client-close" data-close-cart aria-label="Cerrar carrito" data-i18n-aria-label="Cerrar carrito">×</a></header><div data-cart-body>${contents}</div>${backLink(backHref, 'Volver a la carta', 'cart')}</dialog>`;
function detail(
  store: CustomerStore,
  item: CustomerDetail,
  extras: readonly Extra[],
  point: DeliveryPoint | null,
  copy: CatalogCopy,
  error?: string,
  units?: number,
  selected: readonly string[] = [],
) {
  const base = storeUrl(store.slug),
    url = itemUrl(base, item),
    line = (label: string, value: string, field?: 'description' | 'ingredients') =>
      `<dt data-i18n="${escape(label)}">${escape(label)}</dt><dd>${field ? copy.markup('product', item.id, field, value) : escape(value)}</dd>`;
  const local = extras.filter((e) => e.id.startsWith('_')),
    legacy = extras.filter((e) => !e.id.startsWith('_'));
  const check = (e: Extra) =>
    `<input type="checkbox" name="extra" value="${escape(e.id)}" data-extra="${e.price_cents}" data-extra-label="${escape(e.label)}" data-extra-label-variants="${extraLabelAttr(copy, item.id, e)}"${selected.includes(e.id) ? ' checked' : ''}>`;
  const total =
    (item.price_cents +
      extras.filter((e) => selected.includes(e.id)).reduce((n, e) => n + e.price_cents, 0)) *
    (units ?? 1);
  return screen(
    item.name,
    pointBanner(point) +
      `<article class="client-detail" data-order-mode-product="${item.id}" data-order-mode-enabled="1" data-live-product="${item.id}" data-live-units="${item.sale_units}" data-live-name="${escape(item.name)}"><p class="client-eyebrow" data-i18n="PRODUCTO">PRODUCTO</p>${badgeMarkup(productBadge(item, false), escape)}<h1>${copy.markup('product', item.id, 'name', item.name)}</h1>
    <div class="client-detail-layout">
    ${item.has_photo ? `<img class="product-photo" src="${url}/foto" alt="">` : ''}
    <div class="client-detail-info"><p class="notice muted" data-live-sold${item.sale_units > 0 ? ' hidden' : ''}>${item.sale_units === 0 && error ? escape(error) : 'Agotado por ahora.'}</p><form action="${escape(withPoint(url + '/anadir', point))}" method="post" data-detail-form data-live-buy${item.sale_units === 0 ? ' hidden' : ''} data-unit-cents="${item.price_cents}">
    ${legacy.length ? `<fieldset><legend data-i18n="Personaliza tu producto · extras opcionales">Personaliza tu producto · extras opcionales</legend>${legacy.map((e) => `<label class="client-extra">${check(e)}<span>${extraText(copy, item.id, e, 'name')}</span><strong>+${money(e.price_cents)}</strong></label>`).join('')}</fieldset>` : ''}
    <div class="client-order-config${local.length ? ' with-extras' : ''}">
    <div class="client-config-quantity"><label class="client-config-label client-qty-label" for="cart-quantity" data-i18n="Cantidad">Cantidad</label><div class="client-qty">
    <input id="cart-quantity" name="quantity" type="number" inputmode="numeric" min="1" max="${Math.max(1, item.sale_units)}" step="1" required value="${units ?? 1}"${item.sale_units === 0 ? ' disabled' : ''}${error ? ' autofocus aria-invalid="true" aria-describedby="cart-error"' : ''}>
    <div class="client-qty-steps">
      <button type="button" data-quantity="1" aria-label="Aumentar cantidad" data-i18n-aria-label="Aumentar cantidad">${stepIcon(true)}</button>
      <button type="button" data-quantity="-1" aria-label="Reducir cantidad" data-i18n-aria-label="Reducir cantidad">${stepIcon(false)}</button>
    </div></div></div>
    ${
      local.length
        ? `<div class="client-config-extras"><h2 class="client-config-label client-extras-label" id="client-extras-title" data-i18n="Extras">Extras</h2>
    <div role="group" aria-labelledby="client-extras-title" class="client-extra-grid" tabindex="0">${local
      .map(
        (e) => `<label class="client-extra-tile" title="${escape(e.name)}">${check(e)}
      <span class="client-extra-tile-content">${e.has_photo ? extraPhoto(base + '/extras/' + encodeURIComponent(e.id) + '/foto', e.name, e.photo_revision) : extraPlaceholder}
      <span>${extraText(copy, item.id, e, 'label')}</span><small>${e.price_cents === 0 ? 'Sin coste' : '+ ' + money(e.price_cents) + ' / unidad'}</small></span></label>`,
      )
      .join('')}</div>
    ${extras.length > 8 ? '<small class="client-extras-limit" data-i18n="Elige hasta 8 extras por unidad.">Elige hasta 8 extras por unidad.</small>' : ''}</div>`
        : ''
    }
    <div class="client-config-purchase"><button type="submit" class="client-add-item" aria-label="Añadir al carrito" data-i18n-aria-label="Añadir al carrito"><span class="client-add-copy" data-i18n="Añadir">Añadir</span> ${cartIconMarkup(storeCartIcon(store.slug, store.cart_icon))}</button><div class="client-subtotal"><strong data-i18n="Subtotal">Subtotal</strong><output data-subtotal aria-live="polite">${money(total)}</output></div></div></div>
    ${error && item.sale_units > 0 ? `<p id="cart-error" class="notice error" role="alert" data-i18n="${escape(error)}">${escape(error)}</p>` : ''}</form></div>
    <dl class="client-facts client-product-measures">
      ${item.quantity_milli !== null && item.unit ? line('Cantidad por unidad', amount.format(item.quantity_milli / 1000) + ' ' + item.unit) : ''}
      ${line('Precio por unidad', money(item.price_cents))}
    </dl>
    <dl class="client-facts client-product-text">${line('Descripción', item.description, 'description')}
      ${item.ingredients ? line('Ingredientes', item.ingredients, 'ingredients') : ''}
    </dl></div></article>${backLink(withPoint(base + '#customer-products', point), 'Volver a productos')}`,
    { store },
  );
}
function noctivaDetail(
  store: CustomerStore,
  item: CustomerDetail,
  extras: readonly Extra[],
  delivery: DeliveryContext,
  cart: Cart,
  storeInfo: string,
  copy: CatalogCopy,
  error?: string,
  units = 1,
  selected: readonly string[] = [],
) {
  const { point } = delivery,
    base = storeUrl(store.slug),
    url = itemUrl(base, item),
    variety = noctivaVariety(item.name);
  const title = escape(item.name),
    size = packSize(item),
    limit = item.sale_units;
  const quantity = Math.min(Math.max(1, units), Math.max(1, limit));
  const price = money(item.price_cents),
    picked = extras.filter((e) => selected.includes(e.id));
  const extrasPrice = picked.reduce((n, e) => n + e.price_cents, 0) * quantity;
  const priceTotal = money(item.price_cents * quantity + extrasPrice);
  const stock = limit === 0 ? 'Agotado' : limit === 1 ? 'Queda 1' : 'Quedan ' + limit;
  const ingredients = item.ingredients ? normalizeNoctivaIngredients(item.ingredients) : null;
  const milk = !!variety || /\bleche\b/iu.test(ingredients ?? '');
  const preserve = !!variety;
  const back = withPoint(base + '#customer-products', point);
  const gallery = extras
    .map(
      (
        e,
      ) => `<label class="client-extra-tile" title="${escape(e.name)}"><input type="checkbox" name="extra" value="${escape(e.id)}" data-extra="${e.price_cents}" data-extra-label="${escape(e.label)}" data-extra-label-variants="${extraLabelAttr(copy, item.id, e)}"${selected.includes(e.id) ? ' checked' : ''}>
    <span class="client-extra-tile-content">${e.has_photo ? extraPhoto(base + '/extras/' + encodeURIComponent(e.id) + '/foto', e.name, e.photo_revision) : extraPlaceholder}
    <span class="noctiva-extra-check" aria-hidden="true">✓</span><span>${extraText(copy, item.id, e, 'label')}</span><small>${e.price_cents === 0 ? 'Sin coste' : '+' + money(e.price_cents)}</small></span></label>`,
    )
    .join('');
  return screen(
    item.name,
    pointBanner(point) +
      `<article class="client-detail noctiva-product" data-order-mode-product="${item.id}" data-order-mode-enabled="1" data-live-product="${item.id}" data-live-units="${limit}" data-live-name="${title}">
    <div class="noctiva-product-main">
      <div class="noctiva-product-overview">
        <div class="noctiva-product-media${item.has_photo ? '' : ' no-photo'}">
          ${item.has_photo ? `<img class="product-photo" src="${url}/foto" alt="">` : ''}
          ${badgeMarkup(productBadge(item, true), escape)}<span class="noctiva-product-stock" data-product-stock>${stock}</span>
        </div>
        <div class="noctiva-product-intro">
          <p class="client-eyebrow" data-i18n="PRODUCTO">PRODUCTO</p><h1>${copy.markup('product', item.id, 'name', item.name)}</h1>
          <p class="noctiva-product-description">${variety?.tone === 'premium' ? copy.markup('product', item.id, 'summary', variety.summary) : copy.markup('product', item.id, 'description', item.description)}</p>
          <ul class="noctiva-product-pills" aria-label="Datos del producto" data-i18n-aria-label="Datos del producto">${size ? `<li>${escape(size)}</li>` : ''}<li class="noctiva-product-price">${price}</li>${preserve ? '<li data-i18n="Elaborado en Reus">Elaborado en Reus</li><li data-i18n="Conservar en frío">Conservar en frío</li>' : ''}</ul>
        </div>
      </div>
      <div class="noctiva-product-purchase">
        <p class="notice muted" data-live-sold${limit > 0 ? ' hidden' : ''}>${limit === 0 && error ? escape(error) : 'Agotado por ahora.'}</p><form action="${escape(withPoint(url + '/anadir', point))}" method="post" data-detail-form data-live-buy${limit === 0 ? ' hidden' : ''} data-noctiva-detail data-unit-cents="${item.price_cents}">
          <div class="client-order-config">
            <div class="noctiva-product-quantity">
              <div><label class="client-qty-label" for="cart-quantity" data-i18n="Cantidad">Cantidad</label><p id="noctiva-product-max">${limit === 0 ? 'Sin unidades disponibles' : 'Máximo ' + limit + ' ' + (limit === 1 ? 'disponible' : 'disponibles')}</p></div>
              <div class="client-qty">
                <button type="button" data-quantity="-1" aria-label="Reducir cantidad" data-i18n-aria-label="Reducir cantidad"${quantity <= 1 ? ' disabled' : ''}>−</button>
                <input id="cart-quantity" name="quantity" type="number" readonly tabindex="-1" min="1" max="${Math.max(1, limit)}" step="1" value="${quantity}"${limit === 0 ? ' disabled' : ''} aria-describedby="noctiva-product-max${error ? ' cart-error' : ''}"${error ? ' aria-invalid="true"' : ''}>
                <button type="button" data-quantity="1" aria-label="Aumentar cantidad" data-i18n-aria-label="Aumentar cantidad"${quantity >= limit ? ' disabled' : ''}>+</button>
              </div>
            </div>
            ${
              gallery
                ? `<div class="noctiva-product-extras"><h2 id="client-extras-title" data-i18n="Extras">Extras</h2><p data-i18n="Toca para añadirlos a cada unidad">Toca para añadirlos a cada unidad</p>
              <div role="group" aria-labelledby="client-extras-title" class="client-extra-grid">${gallery}</div>
              ${extras.length > 8 ? '<small data-i18n="Elige hasta 8 extras por unidad.">Elige hasta 8 extras por unidad.</small>' : ''}</div>`
                : ''
            }
            <dl class="noctiva-product-summary" aria-label="Resumen del pedido" data-i18n-aria-label="Resumen del pedido">
              <div><dt><span data-summary-quantity>${quantity}</span> × ${copy.markup('product', item.id, 'name', item.name)}</dt><dd data-summary-base>${money(item.price_cents * quantity)}</dd></div>
              ${gallery ? `<div><dt><span data-i18n="Extras:">Extras:</span> <span data-summary-extras${picked.length ? '' : ' data-empty-summary'}>${picked.length ? picked.map((e) => extraText(copy, item.id, e, 'label')).join(', ') : 'ninguno'}</span></dt><dd data-summary-extra-price>${money(extrasPrice)}</dd></div>` : ''}
              <div class="noctiva-product-total"><dt data-i18n="Total">Total</dt><dd data-summary-total>${priceTotal}</dd></div>
            </dl>
            <button type="submit" class="client-add-item"><span data-noctiva-add-copy><span class="client-add-copy" data-i18n="Añadir al pedido">Añadir al pedido</span> · <span data-subtotal>${priceTotal}</span> ${cartIconMarkup(storeCartIcon(store.slug, store.cart_icon))}</span><span data-noctiva-added hidden data-i18n="Añadido al pedido ✓">Añadido al pedido ✓</span></button>
            ${error && limit > 0 ? `<p id="cart-error" class="notice error" role="alert" data-i18n="${escape(error)}">${escape(error)}</p>` : ''}
          </div></form>
      </div>
    </div>
    ${
      ingredients || milk || preserve
        ? `<div class="noctiva-product-facts">${ingredients || milk ? `<section class="noctiva-product-fact"><h2 data-i18n="Ingredientes">Ingredientes</h2>${ingredients ? `<p>${copy.markup('product', item.id, 'ingredients', item.ingredients ?? '', ingredients)}</p>` : ''}${milk ? '<strong data-i18n="Contiene leche">Contiene leche</strong>' : ''}</section>` : ''}
      ${preserve ? '<section class="noctiva-product-fact"><h2 data-i18n="Conservación">Conservación</h2><p data-i18n="Conservar en frío. Respeta la fecha indicada en el tarro.">Conservar en frío. Respeta la fecha indicada en el tarro.</p></section>' : ''}</div>`
        : ''
    }
    </article>${backLink(back, 'Volver a productos')}
    <p data-cart-message role="status"></p>${cartDialog(back, cartContents(base, cart, delivery, copy, undefined, false, undefined, storeCartIcon(store.slug, store.cart_icon)), false, true)}`,
    {
      store,
      storeInfo,
      dock: cartDock(
        withPoint(checkoutUrl(base, null, 1), point),
        cart,
        false,
        storeCartIcon(store.slug, store.cart_icon),
      ),
    },
  );
}
export async function customerRoute(
  req: Request,
  db: Database,
  session: string,
  now: number,
  reply: Reply,
  geocodingKey?: string,
): Promise<Response> {
  const url = new URL(req.url),
    path = url.pathname,
    repo = customerCatalog(db),
    orders = d1Orders(db);
  const asset = importedAssetPath.exec(path);
  if (asset)
    return req.method === 'GET'
      ? renderImportedAsset(db, asset[1], asset[2])
      : reply(null, 405, { Allow: 'GET' });
  const live = customerAvailabilityPath.exec(path);
  if (live) {
    if (req.method !== 'GET') return reply(null, 405, { Allow: 'GET' });
    const ids = url.searchParams.getAll('id'),
      details = url.searchParams.getAll('detalle'),
      detail = details[0] ?? null;
    const versions = url.searchParams.getAll('version'),
      cursor = versions.length ? Number(versions[0]) : null;
    if (
      url.search.length > 1300 ||
      ids.length > 24 ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => !validOrderId.test(id)) ||
      details.length > 1 ||
      (detail !== null && (ids.length !== 1 || ids[0] !== detail)) ||
      versions.length > 1 ||
      (cursor !== null &&
        (!/^(?:0|[1-9][0-9]{0,15})$/.test(versions[0]) || !Number.isSafeInteger(cursor)))
    )
      return reply(null, 400);
    const availability = await repo.availability(live[1], ids, detail, cursor);
    if (!availability) return reply(null, 404);
    const currentStore = await repo.store(live[1]);
    if (!currentStore) return reply(null, 404);
    const { results: enabled } = await db
      .prepare(
        'SELECT id FROM store_digital_products WHERE store_slug=? AND id IN (SELECT value FROM json_each(?))',
      )
      .bind(live[1], JSON.stringify(ids))
      .all<{ id: string }>();
    const pointParams = url.searchParams.getAll('punto');
    const currentPoint =
      pointParams.length === 1 && validOrderId.test(pointParams[0])
        ? await d1DeliveryPoints(db).publicPoint(live[1], pointParams[0])
        : null;
    if (pointParams.length && !currentPoint) return reply(null, 404);
    const paused =
      tableOrdersPaused(currentStore.table_orders_enabled, currentPoint?.kind) ||
      (currentPoint?.kind === 'pickup' &&
        !(await d1DeliveryPoints(db).orderablePoint(live[1], currentPoint.id, true)));
    const controls = {
      'X-Order-Mode': paused ? 'catalog' : (currentStore.order_mode ?? 'full'),
      'X-Digital-Products': (paused ? [] : enabled)
        .map((p) => p.id)
        .sort()
        .join(','),
    };
    if ('unchanged' in availability) return reply(null, 304, controls);
    return reply(JSON.stringify(availability), 200, {
      'Content-Type': 'application/json; charset=utf-8',
      ...controls,
    });
  }
  if (path === '/comprar') {
    if (req.method === 'GET') {
      if (url.searchParams.get('vista') === 'pedidos') {
        const actor = await accountForSession(db, session, 'customer', now);
        if (!actor) return reply(null, 401);
        const history = await customerDirectoryOrders(db, actor.google_subject);
        return reply(
          screen('Mis pedidos', history, { directory: true, directoryPage: 'orders' }),
          200,
          html,
        );
      }
      return reply(listStores(publicDirectory(await directoryRows(db), now)), 200, html);
    }
    if (req.method !== 'POST') return reply(null, 405, { Allow: 'GET, POST' });
    if (req.headers.get('Origin') !== url.origin) return reply(null, 403);
    if (req.headers.get('Content-Type')?.split(';')[0] !== 'application/x-www-form-urlencoded')
      return reply(null, 415);
    const body = await readBody(req, 256);
    if (typeof body === 'number') return reply(null, body);
    const form = new URLSearchParams(await body.text()),
      lat = Number(form.get('lat')),
      lng = Number(form.get('lng'));
    const locality = form.has('locality');
    const places =
      locality && form.getAll('locality').length === 1 && !form.has('lat') && !form.has('lng')
        ? directoryPlaces(form.get('locality')!)
        : null;
    if (locality && !places) return reply(null, 400);
    if (
      !locality &&
      (!form.get('lat')?.trim() ||
        !form.get('lng')?.trim() ||
        form.getAll('lat').length !== 1 ||
        form.getAll('lng').length !== 1 ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        Math.abs(lat) > 90 ||
        Math.abs(lng) > 180)
    )
      return reply(null, 400);
    const actor = await accountForSession(db, session, 'customer', now);
    if (!actor) return reply(null, 401);
    const budget = await consumeBudget(
      db,
      'directory-location',
      { kind: 'account', id: actor.google_subject },
      now,
    );
    if (!budget.allowed) return reply(null, budget.status, retryHeaders(budget));
    if (places) {
      const only = places.places[0];
      const result =
        places.places.length === 1
          ? { place: only.label, distances: directoryDistances(await directoryRows(db), only) }
          : places;
      return reply(JSON.stringify(result), 200, {
        'Content-Type': 'application/json; charset=utf-8',
      });
    }
    return reply(JSON.stringify(directoryDistances(await directoryRows(db), { lat, lng })), 200, {
      'Content-Type': 'application/json; charset=utf-8',
    });
  }
  if (/^\/comprar\/noctiva\/(portada\.(css|js)|(dia|noche)\.webp)$/.test(path)) {
    if (req.method !== 'GET') return reply(null, 405, { Allow: 'GET' });
    if (path.endsWith('.css'))
      return reply(customerCss + customerCartCss + customerAvailabilityCss, 200, {
        'Content-Type': 'text/css; charset=utf-8',
      });
    if (path.endsWith('.js'))
      return reply(showcaseScript, 200, { 'Content-Type': 'text/javascript; charset=utf-8' });
    const mode = path.endsWith('/dia.webp') ? 'day' : 'night';
    const uploaded = await customCover(db, mode);
    return uploaded
      ? reply(
          Uint8Array.from(new Uint8Array(uploaded.bytes)),
          200,
          appearanceCoverHeaders(uploaded.type),
        )
      : reply(
          Uint8Array.from(atob(mode === 'day' ? dayImage : nightImage), (c) => c.charCodeAt(0)),
          200,
          appearanceCoverHeaders('image/webp'),
        );
  }
  const extraPicture = customerExtraPhotoPath.exec(path);
  if (extraPicture)
    return req.method === 'GET'
      ? extraPhotoResponse(db, extraPicture[1], extraPicture[2], reply)
      : reply(null, 405, { Allow: 'GET' });
  const product = itemPath.exec(path),
    checkout = checkoutPath.exec(path);
  const reconcile = customerCartReconcilePath.exec(path);
  const slug = product?.[1] ?? checkout?.[1] ?? reconcile?.[1] ?? shopPath.exec(path)?.[1];
  if (!slug) return reply(null, 404);
  const post =
      !!checkout ||
      !!reconcile ||
      ['anadir', 'quitar', 'ajustar', 'deshacer'].includes(product?.[3] ?? ''),
    method = post ? 'POST' : 'GET';
  if (req.method !== method) return reply(null, 405, { Allow: method });
  const site = req.headers.get('Sec-Fetch-Site');
  if (
    post &&
    (req.headers.get('Origin') !== url.origin || (site !== null && site !== 'same-origin'))
  )
    return reply(null, 403);
  const persistedStore = await repo.store(slug);
  if (!persistedStore) return reply(null, 404);
  const base = storeUrl(slug);
  const pointRepo = d1DeliveryPoints(db),
    rawPoint = url.searchParams.get('punto');
  let point =
    rawPoint && validOrderId.test(rawPoint) ? await pointRepo.publicPoint(slug, rawPoint) : null;
  if (rawPoint !== null && (url.searchParams.getAll('punto').length !== 1 || !point)) {
    // A previous receipt remains retrievable even if its pickup point was archived.
    if (
      checkout &&
      url.searchParams.getAll('punto').length === 1 &&
      validOrderId.test(rawPoint) &&
      req.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() ===
        'application/x-www-form-urlencoded'
    ) {
      const retry = await readBody(req, 4096);
      if (typeof retry !== 'number') {
        const form = new URLSearchParams(await retry.text());
        const id = form.get('pedido') ?? '';
        if (
          form.getAll('pedido').length === 1 &&
          validOrderId.test(id) &&
          (await orders.receipt(session, slug, id, now))
        )
          return reply(null, 303, { Location: base + '?pedido=' + id });
      }
    }
    return reply(
      screen(
        'Punto de entrega no disponible',
        '<p>Este punto ya no está disponible. Pide un QR actualizado en la tienda.</p>' +
          backLink(base, 'Volver a la carta'),
      ),
      404,
      html,
    );
  }
  const qrPaused = tableOrdersPaused(persistedStore.table_orders_enabled, point?.kind);
  const pickupPaused =
    point?.kind === 'pickup' && !(await pointRepo.orderablePoint(slug, point.id, true));
  const store: CustomerStore =
    qrPaused || pickupPaused ? { ...persistedStore, order_mode: 'catalog' } : persistedStore;
  const catalogOnly = store.order_mode === 'catalog';
  const notice = () =>
    qrPaused
      ? tableOrdersPauseNotice()
      : pickupPaused
        ? serviceLabel('counterPaused')
        : orderModeNotice(store.order_mode);
  const restricted = () =>
    req.headers.get('Accept') === 'application/json'
      ? reply(
          JSON.stringify({
            message: qrPaused
              ? 'Pedidos por QR temporalmente no disponibles.'
              : pickupPaused
                ? serviceCopies.counterPaused.es
                : catalogOnly
                  ? 'Carta disponible para consulta'
                  : 'Pedir al camarero',
          }),
          409,
          { 'Content-Type': 'application/json; charset=utf-8' },
        )
      : reply(
          screen(store.name, notice() + backLink(withPoint(base, point), 'Volver a la carta'), {
            store,
          }),
          409,
          html,
        );
  if (catalogOnly && post && !reconcile && product?.[3] !== 'quitar') {
    // Retries for an already completed order remain idempotent.
    if (!checkout) return restricted();
  }
  const rules = point?.kind === 'table' ? null : await deliveryRules(db, slug);
  const homeAvailable = !!rules;
  const pickup =
    point?.kind === 'table' || product?.[3] === 'foto'
      ? []
      : await pointRepo.ordinaryPickupPoints(slug);
  if (
    point?.kind === 'pickup' &&
    point.id !== persistedStore.takeaway_point_id &&
    !pickup.some((p) => p.id === point?.id) &&
    product?.[3] !== 'foto'
  )
    pickup.push(point);
  const takeaway =
    point?.kind === 'table' || product?.[3] === 'foto' ? null : await pointRepo.takeawayPoint(slug);
  const fulfilmentRequired = !!(
    pickup.length ||
    takeaway ||
    persistedStore.takeaway_point_id ||
    (point?.kind !== 'table' &&
      product?.[3] !== 'foto' &&
      (await pointRepo.pickupPoints(slug)).length)
  );
  const payments =
    slug === 'noctiva' && product?.[3] !== 'foto' ? await paymentState(db, slug) : undefined;
  const schedule =
    slug === 'noctiva' && product?.[3] !== 'foto'
      ? await db
          .prepare(
            'SELECT hours_json,exceptions_json,pickup_enabled FROM store_operating_settings WHERE store_slug=?',
          )
          .bind(slug)
          .first<{ hours_json: string; exceptions_json: string; pickup_enabled: number | null }>()
      : null;
  const scheduleInfo = schedule
    ? describeHours(
        { ...defaultStoreHours(), ...(JSON.parse(schedule.hours_json) as Partial<StoreHours>) },
        readExceptions(schedule.exceptions_json),
        now,
      )
    : null;
  const shopHours = pickup.length ? await configuredShopHoursLabels(db, slug) : undefined;
  // Do not show a generic closure if no hours or exception have been configured.
  const hoursCopy = scheduleInfo ? localizeSchedule(scheduleInfo) : null;
  const publicHours =
    scheduleInfo &&
    hoursCopy &&
    (scheduleInfo.open || scheduleInfo.weekly || scheduleInfo.exception)
      ? '<section class="client-shop-hours" aria-label="Horario de NOCTIVA" data-i18n-aria-label="Horario de NOCTIVA"><strong ' +
        variantAttr(hoursCopy.caption) +
        '>' +
        escape(scheduleInfo.caption) +
        '</strong>' +
        (scheduleInfo.exception?.note
          ? ' <span>' + escape(scheduleInfo.exception.note) + '</span>'
          : '') +
        (scheduleInfo.weekly
          ? '<small ' +
            variantAttr(hoursCopy.weekly) +
            '>' +
            escape(scheduleInfo.weekly) +
            '</small>'
          : '') +
        '</section>'
      : '';
  const storeInfo = async () => {
    if (slug !== 'noctiva') return '';
    const contact = contactDisplay(await publicContact(db, slug));
    const shipping = rules
      ? shippingVariants(rules.radius_km, rules.shipping_cents, rules.free_shipping_cents)
      : null;
    const shippingRow = shipping
      ? `<div><dt data-i18n="Entrega a domicilio en Reus">Entrega a domicilio en Reus</dt><dd ${variantAttr(shipping)}>${escape(shipping.es)}</dd></div>`
      : '';
    const points =
      pickup.length && schedule?.pickup_enabled !== 0
        ? '<div><dt data-i18n="Puntos concertados">Puntos concertados</dt><dd data-i18n="Elige tu punto al hacer el pedido.">Elige tu punto al hacer el pedido.</dd></div>'
        : '';
    const methods = payments?.options
      .map((option) => paymentName(option.id))
      .filter(Boolean)
      .map((label) => `<span data-i18n="${escape(label)}">${escape(label)}</span>`)
      .join(' · ');
    return `<dialog id="client-store-info" class="client-store-info settings-preview" aria-labelledby="client-store-info-title">
      <div class="client-store-info-head"><h2 id="client-store-info-title" data-i18n="Información de la tienda">Información de la tienda</h2><button type="button" data-close-store-info aria-label="Cerrar información" data-i18n-aria-label="Cerrar información">×</button></div>
      <div class="client-store-info-cover"><img data-store-info-image alt="" hidden><div><strong data-store-info-name>${escape(store.name)}</strong><small data-store-info-tagline>Yocool · Fermentos lácteos artesanos</small></div></div>
      <dl class="client-store-info-options">${shippingRow}${points}${takeaway ? `<div><dt>${serviceLabel('takeaway')}</dt><dd>${escape(takeaway.name ?? takeaway.code)} · ${serviceLabel('counterHelp')}</dd></div>` : '<div><dt data-i18n="Sin recogida en tienda">Sin recogida en tienda</dt><dd data-i18n="No hay recogida en una tienda física.">No hay recogida en una tienda física.</dd></div>'}</dl>
      ${publicHours ? '<h3 data-i18n="Horario">Horario</h3>' + publicHours : ''}${contact}
      <p class="settings-payment-preview"><strong data-i18n="Pago:">Pago:</strong> ${methods || '<span data-i18n="Sin métodos configurados">Sin métodos configurados</span>'}</p>
    </dialog>`;
  };
  let checkoutErrorVariants: LocalizedVariants | undefined;
  let checkoutError: string | undefined,
    homeAddress: string | undefined,
    addressError = false,
    pointError = false;
  const cartJson = async (
    message: string,
    status: number,
    extra: Record<string, unknown> = {},
    undo?: RemovedCartLine,
  ) => {
    const cart = await repo.cart(session, slug);
    return reply(
      JSON.stringify({
        message,
        cart: cartContents(
          base,
          cart,
          {
            point,
            pickup,
            takeaway,
            fulfilmentRequired,
            home: homeAvailable,
            shopHours,
            payments,
            rules,
            geocoder: !!geocodingKey,
          },
          await readCatalogCopy(db, slug, cartCopyIds(cart)),
          undefined,
          false,
          undo,
          storeCartIcon(store.slug, store.cart_icon),
        ),
        count: countLabel(cart),
        total: dockTotal(cart),
        ...extra,
      }),
      status,
      { 'Content-Type': 'application/json; charset=utf-8' },
    );
  };
  if (reconcile) {
    const removed = await repo.reconcileCart(session, slug, now);
    return removed.length || url.searchParams.get('actualizar') === '1'
      ? cartJson('', 200, { removed })
      : reply(JSON.stringify({ removed }), 200, {
          'Content-Type': 'application/json; charset=utf-8',
        });
  }
  if (checkout) {
    if (
      req.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !==
      'application/x-www-form-urlencoded'
    )
      return reply(null, 415);
    const body = await readBody(req, 4096);
    if (typeof body === 'number') return reply(null, body);
    const form = new URLSearchParams(await body.text()),
      id = form.get('pedido') ?? '',
      raw = form.get('total') ?? '';
    const total = Number(raw);
    if (
      form.getAll('pedido').length !== 1 ||
      form.getAll('total').length !== 1 ||
      !validOrderId.test(id) ||
      !/^\d{1,16}$/.test(raw) ||
      !Number.isSafeInteger(total)
    )
      return reply(null, 422);
    if (catalogOnly) {
      const existing = await orders.receipt(session, slug, id, now);
      return existing
        ? reply(null, 303, { Location: withPoint(base + '?pedido=' + id, point) })
        : restricted();
    }
    const chosen = form.get('punto');
    if (
      form.getAll('punto').length > 1 ||
      form.getAll('takeaway_point').length > 1 ||
      form.getAll('direccion').length > 1 ||
      form.getAll('envio').length > 1
    )
      return reply(null, 422);
    const rejectLimit = (limit: Extract<RateResult, { allowed: false }>) =>
      reply(
        screen(
          'Espera unos segundos',
          '<p role="alert" ' +
            (limit.status === 429
              ? variantAttr(rateLimitVariants(limit.seconds))
              : 'data-i18n="' + escape(limit.message) + '"') +
            '>' +
            escape(limit.message) +
            '</p>' +
            backLink(withPoint(checkoutUrl(base, null, 1), point), 'Volver al pedido'),
          { store },
        ),
        limit.status,
        { ...html, ...retryHeaders(limit) },
      );
    const confirmOrder = new ConfirmCustomerOrder<DeliveryPoint>({
      receipt: (scope, orderId) => orders.receipt(scope.session, scope.slug, orderId, scope.now),
      account: (scope) => accountForSession(db, scope.session, 'customer', scope.now),
      consume: (action, account, time) =>
        consumeBudget(db, action, { kind: 'account', id: account }, time),
      publicPoint: (storeSlug, pointId) =>
        pointRepo.orderablePoint(
          storeSlug,
          pointId,
          point?.kind === 'pickup' && point.id === pointId,
        ),
      cart: (scope) => repo.cart(scope.session, scope.slug),
      hasGeocoder: (delivery) => hasGeocoder(delivery, geocodingKey),
      coverage: (delivery, address) => checkCoverage(delivery, address, geocodingKey),
      place: (order) =>
        orders.place(
          order.session,
          order.slug,
          order.id,
          order.total,
          order.now,
          order.pointId,
          order.homeAddress,
          order.payment,
          order.quote,
          order.requireTakeaway,
          order.viaPickupQr,
        ),
      paymentState: (storeSlug) => paymentState(db, storeSlug),
      homeDeliveryAvailable: (storeSlug) => orders.homeDeliveryAvailable(storeSlug),
    });
    const result = await confirmOrder.execute({
      session,
      slug,
      now,
      id,
      total,
      point,
      chosen,
      address: form.get('direccion') ?? '',
      shipping: form.get('envio') ?? '0',
      paymentValues: form.getAll('pago'),
      pickupAvailable: fulfilmentRequired,
      takeawayPointId: takeaway?.id,
      expectedTakeawayPointId: form.get('takeaway_point'),
      viaPickupQr: point?.kind === 'pickup',
      rules,
      payments,
    });
    if (result.status === 'unauthorized') return reply(null, 401);
    point = result.point;
    if (result.status === 'confirmed')
      return reply(null, 303, { Location: withPoint(base + '?pedido=' + result.orderId, point) });
    if (result.status === 'limited') return rejectLimit(result.limit);

    homeAddress = result.homeAddress;
    const problem = result.problem;
    addressError = problem.reason === 'address-empty' || problem.reason === 'address-invalid';
    pointError =
      problem.reason === 'point-required' && !!(pickup.length || takeaway || homeAvailable);
    if (problem.reason === 'below-minimum') {
      checkoutErrorVariants = minimumOrderVariants(problem.minimumCents);
      checkoutError = checkoutErrorVariants.es;
    } else {
      checkoutError = checkoutMessages[problem.reason];
    }
  }
  const [id, action] = [product?.[2], product?.[3]];
  if (id && action === 'foto') {
    const picture = await repo.photo(slug, id);
    if (!picture) return reply(null, 404);
    const binary =
      picture.photo instanceof ArrayBuffer
        ? new Uint8Array(picture.photo)
        : Uint8Array.from(picture.photo);
    return reply(binary, 200, {
      'Content-Type': picture.photo_type,
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-origin',
    });
  }
  const cartChanges = new CartChanges<CustomerExtra>({
    extras: (storeSlug, productId) => repo.extras(storeSlug, productId),
    add: (scope, units, extras, onlyIfAbsent) =>
      repo.add(scope.session, scope.slug, scope.id, units, scope.now, extras, onlyIfAbsent),
    remove: (scope, variant) =>
      repo.remove(scope.session, scope.slug, scope.id, scope.now, variant),
    adjust: (scope, variant, expected, step) =>
      repo.adjust(scope.session, scope.slug, scope.id, variant, expected, step, scope.now),
  });
  if (id && (action === 'quitar' || action === 'ajustar' || action === 'deshacer')) {
    if (
      req.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !==
      'application/x-www-form-urlencoded'
    )
      return reply(null, 415);
    const body = await readBody(req, 1024);
    if (typeof body === 'number') return reply(null, body);
    const form = new URLSearchParams(await body.text());
    const command = parseCartChange(form, action);
    if (!command) return reply(null, 422);
    if (action !== 'quitar') {
      const currentItem = await repo.detail(slug, id);
      if (
        !currentItem ||
        currentItem.price_cents === 0 ||
        !digitallyOrderable(store.order_mode, currentItem.digital_orderable)
      )
        return restricted();
    }
    const variant = command.variant.key;
    const result = await cartChanges.change({ session, slug, id, now }, command);
    if (result.action === 'quitar') {
      const removed = result.removed;
      if (req.headers.get('Accept') === 'application/json')
        return cartJson(
          removed ? 'Producto eliminado.' : 'El producto ya no estaba en tu carrito.',
          200,
          {},
          removed ? { id, variant, units: removed.units } : undefined,
        );
      return reply(null, 303, {
        Location: withPoint(checkoutUrl(base, null, 1, !!removed), point),
      });
    }
    const changed = result.changed;
    const message = changed
      ? action === 'deshacer'
        ? 'Producto recuperado.'
        : 'Cantidad actualizada.'
      : 'No se pudo actualizar el carrito. Revisa las existencias y la cantidad.';
    if (req.headers.get('Accept') === 'application/json')
      return cartJson(message, changed ? 200 : 409);
    if (changed)
      return reply(null, 303, { Location: withPoint(checkoutUrl(base, null, 1), point) });
    checkoutError = message;
  }
  if (id && !checkoutError) {
    const item = await repo.detail(slug, id);
    if (!item)
      return reply(
        screen(
          'Producto no disponible',
          backLink(withPoint(base + '#customer-products', point), 'Volver a productos'),
        ),
        404,
        html,
      );
    const renderDetail = async (
      current: CustomerDetail,
      extras: readonly Extra[],
      error?: string,
      units?: number,
      selected?: readonly string[],
    ) => {
      const detailCart = slug === 'noctiva' ? await repo.cart(session, slug) : [];
      const copy = await readCatalogCopy(db, slug, [
        current.id,
        ...extraKeys(current.id, extras),
        ...cartCopyIds(detailCart),
      ]);
      return slug === 'noctiva'
        ? noctivaDetail(
            store,
            current,
            extras,
            {
              point,
              pickup,
              takeaway,
              fulfilmentRequired,
              home: homeAvailable,
              shopHours,
              payments,
              rules,
              geocoder: !!geocodingKey,
            },
            detailCart,
            await storeInfo(),
            copy,
            error,
            units,
            selected,
          )
        : detail(store, current, extras, point, copy, error, units, selected);
    };
    if (item.price_cents === 0 || !digitallyOrderable(store.order_mode, item.digital_orderable)) {
      if (post && item.price_cents === 0)
        return reply(JSON.stringify({ message: 'Precio pendiente' }), 409, {
          'Content-Type': 'application/json; charset=utf-8',
        });
      if (post) return restricted();
      const copy = await readCatalogCopy(db, slug, [item.id]);
      return reply(
        screen(
          item.name,
          `<article class="client-detail" data-order-mode-product="${item.id}" data-order-mode-enabled="0"><h1>${copy.markup('product', item.id, 'name', item.name)}</h1>${item.has_photo ? `<img class="product-photo" src="${itemUrl(base, item)}/foto" alt="">` : ''}<p>${money(item.price_cents)}</p><p>${copy.markup('product', item.id, 'description', item.description)}</p>${item.ingredients ? `<p>${copy.markup('product', item.id, 'ingredients', item.ingredients)}</p>` : ''}<p>${item.price_cents === 0 ? '<span data-i18n="Precio pendiente">Precio pendiente</span>' : notice()}</p></article>${backLink(withPoint(base, point), 'Volver a la carta')}`,
          { store },
        ),
        200,
        html,
      );
    }
    if (!post) return reply(await renderDetail(item, await repo.extras(slug, id)), 200, html);
    if (
      req.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !==
      'application/x-www-form-urlencoded'
    )
      return reply(null, 415);
    const body = await readBody(req, 1024);
    if (typeof body === 'number') return reply(null, body);
    const form = new URLSearchParams(await body.text()),
      chosen = form.getAll('extra');
    const units = parseStockUnits(form);
    const quick = form.get('quick') === '1',
      json = (quick || slug === 'noctiva') && req.headers.get('Accept') === 'application/json';
    const result = await cartChanges.add({ session, slug, id, now }, units, chosen, quick);
    const { extraOptions, added } = result;
    const message =
      result.status === 'invalid-quantity'
        ? 'Introduce una cantidad entera de al menos 1 unidad.'
        : result.status === 'invalid-extras'
          ? 'Alguno de los extras seleccionados ya no está disponible.'
          : null;
    const feedback =
      message ??
      (added
        ? 'Producto añadido al carrito.'
        : 'No se pudo añadir esa cantidad. Prueba con menos unidades o revisa tu carrito.');
    if (json) {
      const available = added ? item.sale_units : ((await repo.detail(slug, id))?.sale_units ?? 0);
      return cartJson(feedback, added ? 200 : message ? 422 : 409, {
        soldOut: !added && available === 0,
        available,
        lineUnits: added ? added.units : undefined,
      });
    }
    if (!added) {
      const current = await repo.detail(slug, id);
      return current
        ? reply(
            await renderDetail(current, extraOptions, feedback, units, chosen),
            message ? 422 : 409,
            html,
          )
        : reply(
            screen(
              'Producto no disponible',
              backLink(withPoint(base + '#customer-products', point), 'Volver a productos'),
            ),
            409,
            html,
          );
    }
    if (quick) {
      const candidate = form.get('categoria');
      const q = new URLSearchParams({ anadido: '1' }),
        p = safePage(form.get('pagina'));
      if (candidate && candidate.length <= 100) q.set('categoria', candidate);
      if (p > 1) q.set('pagina', String(p));
      return reply(null, 303, {
        Location: withPoint(base + '?' + q.toString() + '#customer-products', point),
      });
    }
    return reply(null, 303, { Location: withPoint(base + '?anadido=1#customer-products', point) });
  }
  const page = safePage(url.searchParams.get('pagina')),
    confirmed = url.searchParams.get('pedido') ?? '';
  const layout = readDesign(store.design_json);
  const search = layout.menuStyle ? (url.searchParams.get('q') ?? '').trim().slice(0, 80) : '';
  const categories = await repo.categories(slug),
    requested = url.searchParams.get('categoria');
  const category = requested !== null && categories.includes(requested) ? requested : null;
  const [items, cart, receipt, info] = await Promise.all([
    repo.list(slug, page, category, search),
    repo.cart(session, slug),
    validOrderId.test(confirmed) ? orders.receipt(session, slug, confirmed, now) : null,
    storeInfo(),
  ]);
  if (!point && receipt?.delivery_point_id) {
    point = await pointRepo.publicPoint(slug, receipt.delivery_point_id);
    // Keep an old receipt's physical table context when reopening it during a pause.
    if (point && tableOrdersPaused(persistedStore.table_orders_enabled, point.kind))
      return reply(null, 303, { Location: withPoint(url.pathname + url.search, point) });
  }
  const delivery = {
    point,
    pickup,
    takeaway,
    fulfilmentRequired,
    home: homeAvailable,
    homeAddress,
    addressError,
    pointError,
    shopHours,
    checkoutErrorVariants,
    payments,
    rules,
    geocoder: !!geocodingKey,
  };
  if (checkoutError && !addressError && !pointError && cart.some((row) => !row.available))
    checkoutError =
      'No se ha podido realizar el pedido. Revisa los productos o extras que ya no están disponibles.';
  const copy = await readCatalogCopy(db, slug, [
    ...items.products.map((p) => p.id),
    ...cartCopyIds(cart),
  ]);
  const show = url.searchParams.get('ver') === 'pedido' || !!checkoutError;
  return reply(
    screen(
      store.name,
      pointBanner(point, receipt) +
        (catalogOnly ? `<p class="notice">${notice()}</p>` : '') +
        catalog(
          base,
          items.products,
          page,
          items.next,
          categories,
          category,
          point,
          copy,
          store.order_mode,
          layout.catalogTitle,
          !!layout.menuStyle,
          search,
          store.design_template === 'restaurantv2',
          storeCartIcon(store.slug, store.cart_icon),
        ) +
        (receipt ? orderNotice(receipt) + paymentReceipt(receipt) : '') +
        `<p data-cart-message role="status">${url.searchParams.get('anadido') === '1' ? 'Producto añadido al carrito.' : ''}</p>` +
        (catalogOnly
          ? ''
          : cartDialog(
              withPoint(categoryUrl(base, category, page, true, search), point),
              cartContents(
                base,
                cart,
                delivery,
                copy,
                checkoutError,
                show && url.searchParams.get('quitado') === '1',
                undefined,
                storeCartIcon(store.slug, store.cart_icon),
              ),
              show,
              slug === 'noctiva',
            )),
      {
        store,
        hero: true,
        storeInfo: info,
        dock: cartDock(
          withPoint(checkoutUrl(base, category, page), point),
          cart,
          catalogOnly,
          storeCartIcon(store.slug, store.cart_icon),
        ),
      },
    ),
    checkoutError ? 409 : 200,
    html,
  );
}
