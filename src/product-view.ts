import { orderModeLink } from './order-mode-http.js';
import { badgeMarkup, defaultBadgeColor, isBadgeColor, productBadge } from './product-badge.js';
import type { MerchantSection } from './merchant-nav.js';
import { trashConfirmDialog, trashConfirmPage, trashConfirmTrigger } from './trash-confirm.js';
import { backLink } from './back-link.js';
import { maxStockUnits } from './application/inventory.js';
import { isNewCategory } from './application/product-category.js';
import { units } from './application/product.js';
import { merchantPage } from './showcase.js';
import type { ProductDetail, ProductSummary } from './adapters/d1-products.js';
import type { ProductFields, ProductFormField } from './application/product.js';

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
const qty = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 });
const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const unitLabels: Record<(typeof units)[number], string> = {
  g: 'Gramos (g)',
  kg: 'Kilogramos (kg)',
  ml: 'Mililitros (ml)',
  l: 'Litros (l)',
  ud: 'Unidades (ud)',
};
export const productCss = `*{box-sizing:border-box}body{margin:0;background:#f8f6f0;color:#172321;font:16px/1.5 system-ui,sans-serif}main{width:min(100%,42rem);margin:auto;padding:clamp(16px,5vw,36px)}a{color:#155a48}h1{font-size:clamp(1.9rem,6vw,2.7rem);margin:.3em 0;line-height:1.15}h2{font-size:1.2rem}form,.recent{background:#fff;border:1px solid #d5ddd6;border-radius:16px;padding:clamp(14px,4vw,25px)}label{display:block;font-weight:650;margin-top:12px}input,textarea,select{width:100%;min-width:0;font:inherit;border:1px solid #6e8079;border-radius:8px;padding:8px;color:inherit;background:#fff}input[type=file]{padding:7px;overflow:hidden}textarea{resize:vertical}small{display:block;color:#475953;margin:.25rem 0}.row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.actions{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin-top:18px}button{font:inherit;font-weight:700;cursor:pointer;background:#155a48;color:#fff;border:1px solid transparent;border-radius:8px;padding:.65rem 1rem}button:disabled{opacity:.62;cursor:wait}#product-progress:empty{margin:0}.notice{padding:.8rem;border:1px solid;border-radius:8px}.error{color:#922820;background:#fff2ee}.success{color:#155a48;background:#edf8ef}.recent{margin-top:16px}.recent ul{padding-left:1.3rem}.recent li{margin:.65rem 0;overflow-wrap:anywhere}.sr-only{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}.product-photo{display:block;width:min(100%,26rem);max-height:28rem;object-fit:contain;object-position:left;border-radius:12px;background:#edf2ee}dd{margin:0 0 .75rem;white-space:pre-wrap;overflow-wrap:anywhere}dt{font-weight:700}:focus-visible{outline:3px solid #1f7e65;outline-offset:3px}@media(max-width:370px){.row{grid-template-columns:1fr}}`;

const stockText = (count: number) => qty.format(count) + (count === 1 ? ' unidad' : ' unidades');
const productUrl = (base: string, id: string) => `${base}/productos/${encodeURIComponent(id)}`;
type FormError = {
  error: string;
  field?: ProductFormField;
  fields?: ProductFields;
  category?: string;
  photoNeedsReselect?: boolean;
  levels?: { stock: string; sale: string };
};
const draft = (item: ProductDetail, noctiva: boolean): ProductFields => ({
  shortName: productBadge(item, noctiva)?.label ?? '',
  badgeColor: productBadge(item, noctiva)?.color ?? defaultBadgeColor,
  name: item.name,
  description: item.description,
  ingredients: item.ingredients ?? '',
  unit: item.unit ?? '',
  quantity:
    item.quantity_milli === null ? '' : String(item.quantity_milli / 1000).replace('.', ','),
  price: (item.price_cents / 100).toFixed(2).replace('.', ','),
});
const productScreen = (
  title: string,
  name: string,
  base: string,
  body: string,
  canManage = true,
  active: MerchantSection = 'products',
  compactHeading = false,
) => {
  const slug = decodeURIComponent(base.split('/').at(-1)!);
  return merchantPage(name, title, body, {
    quietHeading:
      (active === 'trash' && title === 'Papelera') ||
      (active === 'new-product' && slug === 'noctiva') ||
      compactHeading,
    nav: { slug, active, canManage },
  });
};
export function productsPage(
  name: string,
  base: string,
  feedback?: FormError,
  item?: ProductDetail,
  categories: readonly string[] = [],
): string {
  const fields = feedback?.fields ?? (item ? draft(item, base === '/tiendas/noctiva') : undefined);
  const options = categories.filter((c) => isNewCategory(c) || item?.catalog_category === c);
  const selected =
    feedback?.category ?? item?.catalog_category ?? (options.length === 1 ? options[0] : '');
  const title = item ? item.name : 'Nuevo producto';
  const detail = item ? productUrl(base, item.id) : '';
  const back = base + '#catalog-heading';
  const action = item ? detail + '/editar' : base + '/productos/nuevo';
  const val = (key: keyof ProductFields) => escape(fields?.[key] ?? '');
  const level = (key: 'stock' | 'sale') =>
    escape(
      feedback?.levels?.[key] ??
        String((key === 'stock' ? item?.stock_units : item?.sale_units) ?? 0),
    );
  const note = feedback
    ? `<p class="notice error" id="product-validation-note" role="alert">${escape(feedback.error)}${feedback.photoNeedsReselect ? ' Si habías elegido una foto, vuelve a seleccionarla.' : ''}</p>`
    : '';
  const invalid = (field: ProductFormField, describedBy = '') => {
    const bad = feedback?.field === field;
    const described = [describedBy, bad ? 'product-validation-note' : ''].filter(Boolean).join(' ');
    return (
      (bad ? ' data-product-error-focus aria-invalid="true" autofocus' : '') +
      (described ? ' aria-describedby="' + described + '"' : '')
    );
  };
  const noctivaEditor = base === '/tiendas/noctiva';
  const noctivaCreate = noctivaEditor && !item;
  const preview = `<aside class="product-customer-preview" aria-label="Vista previa para el cliente">
      <strong>Vista previa para el cliente</strong>
      <div class="product-preview-card"><small class="product-preview-culture" data-preview-culture hidden></small>
        <img data-product-preview-image alt="Foto del producto"${item?.has_photo ? ` src="${detail}/foto"` : ' hidden'}>
        <span data-product-no-photo${item?.has_photo ? ' hidden' : ''}>Sin foto</span>
        <div><strong data-product-preview-name>${val('name') || 'Nombre del producto'}</strong>
          <span class="product-preview-measure" data-product-preview-price><span data-preview-amount>${val('price') ? val('price') + ' €' : 'Precio por indicar'}</span><span class="product-preview-pack" data-preview-pack>${val('quantity') && fields?.unit ? ' · ' + val('quantity') + ' ' + escape(fields.unit) : ''}</span></span>
          <p data-preview-description>${val('description') || 'Descripción breve del producto'}</p><small data-preview-stock></small><button type="button" disabled>Añadir</button></div>
      </div>
    </aside>`;
  const photoField = `<section><h2 class="product-edit-heading">Foto</h2>
          <div><label class="sr-only" for="photo">Foto (opcional)</label><div class="product-drop" data-product-drop>
          <input id="photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp"${invalid('photo', 'photo-formats')}>
          <button type="button" class="product-file-picker" data-product-picker hidden>${item?.has_photo ? 'Cambiar foto' : 'Seleccionar foto'}</button>
          <img class="product-current-photo" data-product-upload-image alt="Foto actual del producto"${item?.has_photo ? ` src="${detail}/foto"` : ' hidden'}><button type="button" class="product-file-picker" data-product-undo-photo hidden>Deshacer cambio de foto</button>
          <small id="photo-formats">JPEG, PNG o WebP. También puedes arrastrar una imagen.</small>
          </div>
          </div>
        </section>`;
  const footer = `<div class="product-edit-values product-edit-footer">
        <div class="product-edit-actions">
          <button form="product-form" type="submit">${item ? 'Modificar producto' : 'Guardar producto'}</button>
          <a href="${back}">Cancelar</a>
          ${item ? `<button type="button" data-product-trash class="danger-button product-edit-trash" aria-label="Borrar producto" title="Borrar producto"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3m4 0-1 15H6L5 6m5 4v7m4-7v7"/></svg><span>Borrar</span></button>` : ''}
        </div>
      </div>`;
  return productScreen(
    title,
    name,
    base,
    `${note}
  <p id="product-feedback" class="notice error" role="alert" tabindex="-1" hidden></p>
  <div class="product-editor"${noctivaEditor ? ' data-noctiva-editor' : ''}>
  <form id="product-form" method="post" enctype="multipart/form-data" action="${action}" data-return-path="${base}" data-preview-visible="${item?.catalog_visible ?? 1}"${item ? ' data-edit-product' : ''}>
    ${item ? `<input type="hidden" name="previousStock" value="${item.stock_units}"><input type="hidden" name="previousSale" value="${item.sale_units}">` : ''}
    <div class="product-edit-grid"${noctivaCreate ? ' data-noctiva-create' : ''}>
      <div class="product-edit-copy">
        ${noctivaCreate ? '' : '<h2 class="product-edit-heading">Producto</h2>'}
        <div class="product-name-fields">
          <div><label for="name">Nombre del producto</label><input id="name" name="name" maxlength="120" required value="${val('name')}"${invalid('name')}></div>
          <div><label for="short-name">Nombre corto</label><input id="short-name" name="shortName" maxlength="24" value="${val('shortName')}" autocomplete="off"${invalid('shortName')}></div>
          <div><label for="badge-color">Color de fondo</label><input id="badge-color" name="badgeColor" type="color" value="${isBadgeColor(fields?.badgeColor) ? fields.badgeColor : defaultBadgeColor}"${invalid('badgeColor')}></div>
        </div>
        <div><label for="category" data-i18n="Categoría del producto">Categoría del producto</label><select id="category" name="category" required${invalid('category')}><option value="" data-i18n="Selecciona una categoría">Selecciona una categoría</option>${options.map((c) => `<option value="${escape(c)}"${selected === c ? ' selected' : ''}>${escape(c)}</option>`).join('')}</select><div class="product-category-links"><a href="${base}/categorias-productos" data-i18n="Gestionar categorías">Gestionar categorías</a>${item ? `<a href="${detail}/traducciones" data-i18n="Traducciones">Traducciones</a>${orderModeLink(base, item.id)}` : ''}</div></div>
        <div><label for="description">Descripción</label><textarea id="description" name="description" rows="${noctivaEditor ? 2 : 3}" maxlength="1000"${!item || item.description ? ' required' : ''}${invalid('description')}>${val('description')}</textarea>${noctivaEditor ? '' : `<small>Se mostrará en la ficha del cliente.</small>`}</div>
        <div><label for="ingredients">Ingredientes (opcional)</label><textarea id="ingredients" name="ingredients" rows="${noctivaEditor ? 2 : 3}" maxlength="1000"${invalid('ingredients')}>${val('ingredients')}</textarea>${noctivaEditor ? '' : `<small>Se mostrarán en la ficha del cliente.</small>`}</div>
        ${noctivaEditor ? preview : ''}
      </div>
      <div class="product-edit-values">
        ${noctivaEditor ? '' : photoField}
        <section><h2 class="product-edit-heading product-edit-price-heading">Precio y cantidad</h2>
        <div class="product-measures">
          <label for="quantity">Cantidad por producto</label><input id="quantity" name="quantity" inputmode="decimal" maxlength="10" placeholder="250" value="${val('quantity')}"${invalid('quantity', 'negative-quantity')}><small id="negative-quantity" class="notice error" data-negative-for="quantity" hidden></small>
          <div class="product-edit-unit"><label for="unit">Unidad</label><select id="unit" name="unit"${invalid('unit')}>${units.map((unit) => `<option value="${unit}"${fields?.unit === unit ? ' selected' : ''}>${unitLabels[unit]}</option>`).join('')}</select></div>
          <label for="price">Precio (€)</label><input id="price" name="price" inputmode="decimal" maxlength="9" placeholder="3,50" required value="${val('price')}"${invalid('price', 'negative-price')}><small id="negative-price" class="notice error" data-negative-for="price" hidden></small>
        </div>
        </section>
        <fieldset class="initial-levels"><legend>${item ? 'Existencias' : 'Existencias iniciales'}</legend>
          <div class="product-stock-values">
            <label for="initial-stock">En inventario</label><input id="initial-stock" name="stockUnits" type="number" min="0" max="${maxStockUnits}" step="1" inputmode="numeric" required value="${level('stock')}"${invalid('stockUnits')}>
            <label for="initial-sale">A la venta</label><input id="initial-sale" name="saleUnits" type="number" min="0" max="${maxStockUnits}" step="1" inputmode="numeric" required value="${level('sale')}"${invalid('saleUnits')}>
          </div>
        </fieldset>
        <p id="edit-level-error" data-level-error class="notice error" role="alert" hidden></p>
        ${noctivaEditor ? photoField + footer : ''}
      </div>
      ${noctivaEditor ? '' : preview + footer}
    </div>
    <p id="product-progress" role="status"></p>
  </form>
  ${
    item
      ? `<form id="product-trash-form" class="compact-form" action="${detail}/borrar" method="post" hidden></form>
    <dialog id="product-trash-dialog" class="point-dialog" aria-labelledby="product-trash-title"><h2 id="product-trash-title">¿Seguro que quieres eliminar este producto?</h2>
      <p>Podrás recuperarlo en la papelera de la tienda.</p><div class="trash-purge-buttons">
      <form method="dialog" class="compact-form"><button type="submit" autofocus>Cancelar</button></form>
      <button form="product-trash-form" type="submit" class="danger-button">Enviar a la papelera</button>
      </div></dialog>`
      : ''
  }</div>`,
    true,
    item ? 'products' : 'new-product',
    true,
  );
}

const pagination = (base: string, page: number, hasNext: boolean, anchor = '') =>
  page > 1 || hasNext
    ? `<nav class="catalog-pages" aria-label="Páginas de productos">${page > 1 ? `<a href="${base}?pagina=${page - 1}${anchor}">Anterior</a>` : ''}${hasNext ? `<a href="${base}?pagina=${page + 1}${anchor}">Siguiente</a>` : ''}</nav>`
    : '';

const cardStockField = (id: string, type: 'stock' | 'sale', value: number) => {
  const stock = type === 'stock',
    field = `card-${type}-${id}`,
    label = stock ? 'En inventario' : 'A la venta';
  const step = (up: boolean) =>
    `<button type="button" data-card-step="${up ? 1 : -1}" aria-controls="${field}" aria-label="${up ? 'Aumentar' : 'Reducir'} unidades ${label.toLowerCase()}"><span aria-hidden="true">${up ? '▲' : '▼'}</span></button>`;
  return `<div class="card-stock-field" data-card-field="${type}"><label for="${field}">${label}</label>
    <div class="card-stock-stepper"><input type="number" id="${field}" name="${stock ? 'stockUnits' : 'saleUnits'}" min="0" max="${maxStockUnits}" step="1" inputmode="numeric" required value="${value}">
      <div class="card-stock-arrows" data-card-arrows hidden>${step(true)}${step(false)}</div></div></div>`;
};

export function catalogSection(
  base: string,
  items: readonly ProductSummary[],
  page: number,
  hasNext: boolean,
  canManage: boolean,
  notice?: string,
  inventoryNotice?: string,
  inline?: { id: string; text: string; error: boolean },
  inlineStock = base === '/tiendas/noctiva',
): string {
  const links = items
    .map((item) => {
      const url = productUrl(base, item.id);
      const picture = item.has_photo
        ? `<img src="${url}/foto" alt="" loading="lazy" decoding="async" width="360" height="270">`
        : '<span class="catalog-no-photo" aria-hidden="true">Sin foto</span>';
      const feedback = inline?.id === item.id ? inline : undefined;
      const price = (item.price_cents / 100).toFixed(2).replace('.', ',');
      const counts = inlineStock
        ? canManage
          ? `<form class="card-stock compact-form" action="${url}/ajustar-existencias?pagina=${page}" method="post" aria-label="Existencias de ${escape(item.name)}" id="existencias-${item.id}">
      <input type="hidden" name="previousStock" value="${item.stock_units}"><input type="hidden" name="previousSale" value="${item.sale_units}"><input type="hidden" name="previousPrice" value="${price}"><input type="hidden" name="catalogVisible" value="${item.catalog_visible}">
      ${cardStockField(item.id, 'stock', item.stock_units)}
      ${cardStockField(item.id, 'sale', item.sale_units)}
      <label data-card-field="price"><span>Precio (€)</span><span class="card-price-control"><input inputmode="decimal" name="price" maxlength="9" required value="${price}"></span></label>
      <button type="submit" class="card-stock-save">Guardar</button>
      <p id="level-error-${item.id}" data-level-error class="card-stock-note notice error" role="alert" hidden></p>
      ${feedback ? `<p class="card-stock-note${feedback.error ? ' notice error' : ''}" role="${feedback.error ? 'alert' : 'status'}">${escape(feedback.text)}</p>` : ''}
      </form>`
          : `<div class="card-stock"><span>En inventario <b>${item.stock_units}</b></span><span>A la venta <b>${item.sale_units}</b></span><span>Precio <b>${eur.format(item.price_cents / 100)}</b></span></div>`
        : '';
      const status = !item.catalog_visible
        ? 'No visible'
        : item.price_cents === 0
          ? 'Precio pendiente'
          : item.sale_units === 0
            ? 'Agotado'
            : item.sale_units <= 3
              ? 'Quedan pocas unidades'
              : 'Visible';
      const tone = !item.catalog_visible
        ? 'hidden'
        : item.sale_units === 0
          ? 'out'
          : item.sale_units <= 3
            ? 'low'
            : 'visible';
      const badge = badgeMarkup(productBadge(item, inlineStock), escape);
      const weight =
        item.quantity_milli !== null && item.unit
          ? `${qty.format(item.quantity_milli / 1000)} ${escape(item.unit)} · `
          : '';
      const availability = `<small class="product-availability" data-availability="${tone}">${status}</small>`;
      return `<li><a href="${url}" aria-label="${escape(item.name)}"${inlineStock ? ` aria-describedby="catalog-edit-${item.id}"` : ` aria-describedby="price-${encodeURIComponent(item.id)}"`}>${picture}<span class="catalog-caption">${
        inlineStock
          ? `${badge ? `<span class="card-product-badges">${badge}</span>` : ''}<strong>${escape(item.name)}</strong><small class="card-edit-copy" id="catalog-edit-${item.id}">${weight}Toca para editar</small>`
          : `<strong>${escape(item.name)}</strong>${availability}<span class="catalog-price" id="price-${item.id}">${eur.format(item.price_cents / 100)}</span>`
      }</span></a>${counts}</li>`;
    })
    .join('');
  const inventory = items
    .map(
      (item) =>
        `<li><a href="${productUrl(base, item.id)}">${escape(item.name)}</a><strong>${stockText(item.stock_units)}</strong></li>`,
    )
    .join('');
  return `<section class="catalog" id="catalog-heading" aria-labelledby="catalog-label"${inlineStock ? ' data-product-list-panel' : ''}><h2 id="catalog-label"${base === '/tiendas/noctiva' ? ' class="sr-only"' : ''}>Productos</h2>
    ${notice ? `<p class="catalog-notice" role="status">${escape(notice)}</p>` : ''}
    ${inlineStock && inventoryNotice ? `<p class="catalog-notice" role="status">${escape(inventoryNotice)}</p>` : ''}
    ${links ? `<ul class="catalog-grid${inlineStock ? ' catalog-with-stock' : ''}">${links}</ul>` : '<p>No hay productos en esta página.</p>'}
    ${pagination(base, page, hasNext, '#catalog-heading')}
    </section>
    ${
      inlineStock
        ? ''
        : `<section class="inventory" aria-labelledby="inventory-heading"><h2 id="inventory-heading">Inventario</h2>
    ${inventoryNotice ? `<p class="catalog-notice" role="status">${escape(inventoryNotice)}</p>` : ''}
    ${inventory ? `<ul class="inventory-list">${inventory}</ul>` : '<p>No hay productos en esta página.</p>'}</section>`
    }`;
}
export const catalogCss = `.merchant-menu-toolbar{display:none}[hidden]{display:none!important}.orders-live{margin:1rem 0;color:#172321;background:#fff;border:1px solid #d5ddd6;border-radius:12px;padding:.65rem .85rem}.orders-live summary{cursor:pointer;font-weight:650}.orders-live p:empty{display:none}.orders-live.orders-live-passive:has([data-order-notice]:empty){margin:0;padding:0;border:0;background:transparent}.orders-live p{margin:.25rem 0 .45rem}.orders-live input[type=range]{display:block;max-width:16rem;width:100%;margin:.35rem 0}.orders-sound-actions{display:flex;flex-wrap:wrap;gap:.45rem}.orders-sound-actions button{background:#155a48;color:#fff;border:0;border-radius:8px;padding:.5rem .75rem;min-height:44px;font:inherit;cursor:pointer}.orders-live small{display:block;color:#475953;margin:.35rem 0 0}.orders-live [data-order-notice] a{color:#155a48;font-weight:650}.cart-total{display:flex;justify-content:space-between;align-items:baseline;gap:1rem;font-weight:700}.cart-total strong{font-variant-numeric:tabular-nums;text-align:right}.inventory-list li>span{min-width:0;overflow-wrap:anywhere}.new-product{display:inline-block;background:#d9f4e4;color:#16372c;padding:.6rem 1rem;border-radius:9px;font-weight:700;text-decoration:none}.new-product:focus-visible{outline:3px solid currentColor;outline-offset:3px}.catalog{position:relative;margin-top:1.75rem}.catalog-grid{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,8rem),1fr));gap:.75rem;justify-items:start}.catalog-grid>li{width:100%;max-width:10rem;min-width:0}.catalog-grid a{display:block;background:#fff;color:#172321;text-decoration:none;border:1px solid #d5ddd6;border-radius:12px;overflow:hidden}.catalog-grid a:hover strong{text-decoration:underline}.catalog-grid a:focus-visible{outline:3px solid #28a98a;outline-offset:3px}.catalog-grid img,.catalog-no-photo{background:#edf2ee;display:grid;place-items:center;aspect-ratio:4/3;width:100%;height:auto;object-fit:cover}.catalog-caption{display:grid;grid-template-columns:minmax(0,1fr) max-content;gap:.32rem;align-items:start;padding:.55rem .48rem}.catalog-grid strong{overflow-wrap:anywhere;line-height:1.3}.catalog-price{font-size:.875rem;font-weight:650;white-space:nowrap;line-height:1.45}.catalog-pages{display:flex;gap:1rem}.catalog-notice{display:inline-block;background:#e8f7ed;color:#173c2c;padding:.45rem .7rem;border-radius:8px} .shop-actions{position:fixed;left:max(12px,env(safe-area-inset-left));right:max(12px,env(safe-area-inset-right));bottom:max(12px,env(safe-area-inset-bottom));z-index:3;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:center;gap:.45rem;pointer-events:none}.shop-actions>*,.shop-actions button{pointer-events:auto}.shop-return,.shop-logout button{display:inline-flex;align-items:center;justify-content:center;gap:.35rem;min-height:44px;padding:.5rem .7rem;border-radius:99px;background:#fff;color:#154238!important;border:1px solid #b8d0c4;text-decoration:none;font:650 clamp(.78rem,3.8vw,1rem)/1.2 system-ui,sans-serif;box-shadow:0 2px 6px #0005}.shop-return{justify-self:start}
.shop-return svg{width:1.15rem;height:1.15rem;flex:none}
.shop-actions .shop-logout{justify-self:center}
.shop-actions .shop-return,.shop-actions .shop-logout button{max-width:100%;text-align:center}
@media(max-width:520px){.shop-actions .shop-return,.shop-actions .shop-logout button{padding:.32rem .37rem;font-size:.73rem;line-height:1.13}.shop-return svg{width:.9rem;height:.9rem}}.shop-logout{margin:0;padding:0;border:0;background:transparent}.has-shop-actions{padding-bottom:max(5rem,calc(env(safe-area-inset-bottom) + 4rem))!important}.inventory{margin-top:1.2rem;padding:.8rem 1rem;border-radius:12px;border:1px solid #d5ddd6;background:#fff;color:#172321}.inventory h2{margin:.05rem 0 .4rem}.inventory-list{list-style:none;padding:0;margin:0}.inventory-list li{display:flex;justify-content:space-between;gap:.55rem;padding:.5rem 0;align-items:baseline}.inventory-list li+li{border-top:1px solid #d5ddd6}.inventory-list a{min-width:0;overflow-wrap:anywhere;color:#155a48}.inventory-list strong{flex:none;font-variant-numeric:tabular-nums}.stock-panel{margin-top:1rem;background:#fff;border:1px solid #d5ddd6;border-radius:16px;padding:clamp(.65rem,3vw,1.15rem)}.stock-panel h2{margin:0 0 .45rem}.stock-totals{display:flex;flex-wrap:wrap;column-gap:1rem;row-gap:.2rem;margin:0 0 .75rem}.stock-totals>div{display:flex;flex-wrap:wrap;gap:.32rem}.stock-totals dd{margin:0}.stock-form+.stock-form{margin-top:.55rem}.stock-grid{display:grid;grid-template-columns:5.4rem minmax(2.6rem,6rem) max-content max-content;gap:clamp(.25rem,1.5vw,.6rem);align-items:center}.stock-grid label{margin:0}.stock-grid button{padding-inline:clamp(.4rem,2vw,.85rem);min-height:44px}.stock-form .stock-error{margin:.5rem 0 0;overflow-wrap:anywhere}.stock-error[hidden]{display:none}@media(max-width:375px){.stock-grid{grid-template-columns:4.7rem minmax(2.6rem,1fr) max-content max-content;font-size:.875rem}.stock-grid input{padding-inline:.25rem}}.action-link{display:inline-block;padding:.65rem 1rem;border-radius:8px;background:#155a48;color:#fff;text-decoration:none;font-weight:700}.compact-form{margin:0;padding:0;border:0;background:transparent}.danger-button{color:#842921;background:#fff;border-color:#a44d48}.trash-list{list-style:none;margin:0;padding:0}.trash-list>li{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:.8rem;margin-block:.6rem;padding:.8rem;background:#fff;border:1px solid #d5ddd6;border-radius:12px}.trash-list strong{overflow-wrap:anywhere}.trash-price{display:block;color:#475953}.photo-check input{width:auto}.edit-photo{width:8rem;max-height:6rem}
.order-detail-summary>p:not(.cart-total){margin:.4rem 0}
.order-customer-email{overflow-wrap:anywhere}
.order-detail-summary>.inventory-list{margin-top:.65rem}
.inventory-list>.order-detail-line{display:grid;grid-template-columns:minmax(0,1fr) max-content max-content;align-items:baseline;gap:clamp(.4rem,2vw,1.4rem);padding:.5rem 0}
.order-line-product{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 .6rem;min-width:0;overflow-wrap:anywhere}
.order-line-product .order-line-extras{display:inline;margin:0;font-size:.85em}
.order-line-quantity,.order-line-total{white-space:nowrap;font-variant-numeric:tabular-nums}
.order-line-total{text-align:right;min-width:5.5ch}
.order-detail-summary>.cart-total{margin:.65rem 0 .1rem}
@media(max-width:640px){
  .inventory-list>.order-detail-line{font-size:.875rem}
  .order-line-product .order-line-extras{flex-basis:100%}
}
.inventory-list li>.order-list-meta{display:flex;align-items:baseline;flex-wrap:wrap;column-gap:clamp(.65rem,2.4vw,2rem);row-gap:.2rem}
.order-list-meta>a,.order-list-meta>time{white-space:nowrap}
.order-list-meta>time,.order-list-delivery{color:inherit;opacity:.82;font-size:.875rem}
.order-list-delivery{overflow-wrap:anywhere}
@media(max-width:620px){.inventory-list li>.order-list-meta{column-gap:.5rem}.order-list-meta>time{flex-basis:100%}}
.order-row-actions{display:inline-flex;align-items:center;gap:.72rem;flex:none}
@media(min-width:740px){.order-row-actions{gap:1.1rem}}
@media(min-width:1024px){
  [data-order-list-panel][data-merchant-width-aligned],[data-product-list-panel][data-merchant-width-aligned]{box-sizing:border-box;inline-size:var(--merchant-aligned-width);max-inline-size:100%}
}
.order-trash-form .point-delete{min-width:44px;min-height:44px;padding:.4rem;display:grid;place-items:center}
.order-trash-form .point-delete svg{width:20px;height:20px}

.merchant-detail{display:grid;grid-template-columns:minmax(0,1fr);grid-template-areas:"photo" "info" "stock" "actions"}
.merchant-detail-left,.merchant-detail-right{display:contents}
.merchant-detail .product-photo{grid-area:photo}
.merchant-detail .stock-panel{grid-area:stock}
.merchant-detail-data{grid-area:info;overflow-wrap:anywhere}
.merchant-detail-footer{grid-area:actions}
.merchant-detail .merchant-detail-data{padding:clamp(.65rem,2vw,1.15rem);border:1px solid var(--line,#d5ddd6);border-radius:16px;background:var(--surface,#fff)}
.merchant-detail-data dt{font-weight:700}
.merchant-detail-data dd{margin:0 0 .75rem;white-space:pre-wrap}
.merchant-detail-data dd:last-child{margin-bottom:0}
@media(min-width:920px){
  .merchant-workspace main.has-shop-actions:has(>.merchant-detail){width:min(1160px,100%);padding-bottom:calc(61px + env(safe-area-inset-bottom))!important}
  .merchant-workspace main:has(>.merchant-detail)>.merchant-nav{margin-bottom:.4rem}
  .merchant-workspace main:has(>.merchant-detail)>.merchant-title{font-size:clamp(1.45rem,2.4vw,2rem);margin:.35rem 0 .55rem}
  .merchant-detail{grid-template-columns:minmax(20rem,24rem) minmax(0,1fr);grid-template-areas:none;gap:.65rem 1rem;align-items:start}
  .merchant-detail-left,.merchant-detail-right{display:grid;min-width:0;gap:.55rem}
  .merchant-detail :is(.product-photo,.stock-panel,.merchant-detail-data,.merchant-detail-footer){grid-area:auto}
  .merchant-workspace .merchant-detail .product-photo:not(.edit-photo){display:block;width:auto;max-width:min(100%,13rem);height:clamp(90px,16vh,160px);object-fit:contain;margin:0;background:transparent}
  .merchant-detail .merchant-detail-data{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:.35rem 1rem;margin:0;padding:.65rem .85rem;font-size:.94rem;line-height:1.35}
  .merchant-detail-data dd{margin:0}
  .merchant-workspace .merchant-detail .stock-panel{margin:0;padding:.5rem .75rem}
  .merchant-detail .stock-panel h2{display:inline-block;font-size:1.04rem;margin:0 .55rem .35rem 0}
  .merchant-detail .stock-totals{display:inline-flex;font-size:.9rem;margin:0 0 .4rem}
  .merchant-detail .stock-grid{grid-template-columns:5.4rem minmax(3.2rem,6rem) max-content max-content}
  .merchant-detail-footer{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:.45rem 1rem}
  .merchant-detail-footer .actions,.merchant-detail-footer .product-back{margin:0;padding:0;border:0}
}
/* A single shared form for the product catalogue's create and edit views. */
.product-drop{position:relative;border:1px dashed var(--line,#c3cfc6);border-radius:8px;padding:.3rem .55rem}
.product-drop:focus-within,.product-drop[data-dragover]{outline:2px solid var(--accent,#155a48)}
.product-file-picker:not([hidden]){min-height:44px}
.product-drop small{margin:.12rem 0}
.product-customer-preview{margin:.65rem 0 0}.product-preview-card{margin-top:.35rem;display:flex;align-items:center;gap:.65rem;padding:.4rem;border:1px solid var(--line,#d5ddd6);border-radius:10px;width:min(100%,24rem);background:#fff5e3;color:#312619;border-color:#e4d3b3}
.product-preview-card img,.product-preview-card [data-product-no-photo]{inline-size:60px;block-size:54px;flex:none;object-fit:contain;display:grid;place-items:center;background:var(--soft,#edf3ef);border-radius:6px;font-size:.8rem}
.product-preview-card div{min-width:0;overflow-wrap:anywhere}.product-preview-card div>span{display:block}
.product-availability{width:max-content;max-width:100%;margin:0;color:var(--accent,#155a48);font-weight:650;font-size:.74rem;line-height:1.15}
.product-availability[data-availability=out]{color:#a84949}.product-availability[data-availability=low]{color:inherit;opacity:.8}
.merchant-workspace .product-edit-trash{background:transparent;color:#a84949;border-color:currentColor}
@media(min-width:1000px){
  .merchant-workspace .catalog .catalog-grid{display:block}
  .merchant-workspace .catalog .catalog-grid>li{width:100%;max-width:none;display:grid;grid-template-columns:minmax(0,1fr);margin-block:.45rem;border:1px solid var(--line,#d5ddd6);border-radius:12px;background:var(--surface,#fff);overflow:hidden}
  .merchant-workspace .catalog .catalog-with-stock>li{grid-template-columns:minmax(10rem,1fr) minmax(30rem,1.8fr)}
  .merchant-workspace .catalog .catalog-grid>li>a{display:flex;align-items:center;flex-direction:row;border:0;border-radius:0;min-width:0;padding:.3rem .6rem;gap:.5rem}
  .merchant-workspace .catalog .catalog-grid>li>a>:is(img,.catalog-no-photo){width:66px;height:53px;flex:none;border-radius:6px;object-fit:cover}
  .merchant-workspace .catalog .catalog-grid .catalog-caption{flex:1;min-width:0;padding:.25rem .4rem;grid-template-columns:minmax(0,1fr) max-content;gap:.25rem .5rem}
  .merchant-workspace .catalog .catalog-grid .product-availability{grid-column:1;grid-row:2}
  .merchant-workspace .catalog .catalog-grid .catalog-price{grid-row:1;grid-column:2}
  .merchant-workspace .catalog .catalog-with-stock .card-stock{display:grid;grid-template-columns:repeat(3,minmax(0,1fr)) auto;gap:.35rem .7rem;align-items:center;border-radius:0;margin:0;padding:.4rem .55rem}
  .merchant-workspace .catalog .catalog-with-stock .card-stock :is(label,span){display:grid;grid-template-columns:1fr;gap:.15rem}
  .merchant-workspace .catalog .catalog-with-stock .card-stock input{min-height:32px}
  .merchant-workspace .catalog .catalog-with-stock .card-stock button[type=submit]{grid-column:4;grid-row:1;min-height:40px;padding:.25rem .6rem}
}
.merchant-workspace:not(.merchant-ui) main:has(>.product-editor){width:min(100%,72rem)}
.merchant-workspace .product-editor{max-inline-size:65rem;margin-block:.6rem 1rem;padding:clamp(.65rem,2vw,.85rem);border:1px solid var(--line,#d5ddd6);border-radius:16px;background:var(--surface,#fff);container-type:inline-size}
.merchant-workspace #product-form{padding:0;border:0;background:transparent;margin:0}
.product-edit-grid,.product-edit-copy,.product-edit-values{display:grid;min-inline-size:0;gap:.45rem 1rem;align-content:start}
.product-edit-grid :is(label,legend){font-size:.92rem;margin:0}
.merchant-workspace .product-edit-grid :is(input,textarea,select){min-inline-size:0;max-inline-size:100%;width:100%}
.product-edit-grid :is(input:not([type=checkbox]),select){min-block-size:44px}
.merchant-workspace .product-edit-grid input[type=file].sr-only{inset:0 auto auto 0;width:1px;height:1px;min-block-size:0}
.product-name-fields{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) max-content;gap:.45rem;align-items:end}
.product-name-fields>div{min-width:0}
.merchant-workspace .product-name-fields input[type=color]{width:100%;min-width:48px;padding:.2rem .4rem;cursor:pointer}
@media(max-width:520px){.product-name-fields{grid-template-columns:minmax(0,1fr) max-content}.product-name-fields>div:first-child{grid-column:1/-1}}
.product-edit-copy textarea{display:block;min-block-size:44px;block-size:46px;line-height:1.28}
.product-measures{display:grid;grid-template-columns:minmax(0,1fr) clamp(3.2rem,14cqi,4.6rem) minmax(0,7.3rem);gap:.6rem;align-items:end}
.product-measures>label{align-self:center}
.product-measures>label:first-child{align-self:end;margin-bottom:.6rem}
.product-measures>input,.product-stock-values>input{text-align:center;padding-inline:.3rem}
.product-edit-unit label{display:block;text-align:center}
.product-edit-unit select{padding-inline:.38rem}
.product-edit-values{gap:.7rem}
.product-edit-values .initial-levels{margin:0;padding:0;border:0;min-inline-size:0}
.product-edit-values .initial-levels legend{font-weight:700;text-align:start;padding:0;margin-bottom:.35rem}
.product-stock-values{display:grid;grid-template-columns:minmax(0,1fr) clamp(3rem,13cqi,4.6rem) minmax(0,1fr) clamp(3rem,13cqi,4.6rem);gap:.5rem;align-items:center}
.product-category-links{display:flex;flex-wrap:wrap;gap:.25rem .8rem}
.product-edit-actions{display:grid;grid-template-columns:minmax(0,1fr) max-content;align-items:center;gap:.4rem;margin-top:.2rem}
.product-edit-actions:has(.product-edit-trash){grid-template-columns:minmax(0,1fr) max-content 44px}
.product-edit-actions>button{margin:0;min-height:44px;justify-self:start}
.product-edit-actions>a{min-height:44px;display:inline-flex;align-items:center;justify-self:center;padding-inline:.35rem}
.product-edit-actions .product-edit-trash{justify-self:end;width:44px;height:44px;display:grid;place-items:center;padding:0}
.product-edit-trash svg{width:23px;height:23px}
.product-edit-heading{margin:0 0 .25rem;font-size:1rem}.product-edit-actions>button:disabled{opacity:.52;cursor:not-allowed}
@container (min-width:47rem){
  .product-edit-grid{grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);column-gap:clamp(1.5rem,5cqi,4rem)}
  .product-edit-copy{row-gap:.4rem}
  .product-edit-values{row-gap:.45rem}
  .product-drop:has(.product-file-picker:not([hidden])){display:grid;grid-template-columns:max-content minmax(0,1fr);align-items:center;gap:.45rem}
  .product-edit-actions:has(.product-edit-trash){grid-template-columns:minmax(0,1fr) minmax(max-content,1fr) 44px}
  .product-edit-actions{grid-template-columns:minmax(0,1fr) minmax(max-content,1fr)}
  .product-edit-actions>button{white-space:nowrap}
  .product-stock-values{column-gap:clamp(.35rem,1.2cqi,.85rem)}
}
@container (max-width:21rem){
  .product-measures{grid-template-columns:minmax(0,1fr) 3.25rem minmax(0,6.6rem);gap:.35rem}
  .product-stock-values{column-gap:.3rem}
  .product-stock-values label{font-size:.82rem}
}

.commerce-ui .catalog-grid .card-stock{display:grid;grid-template-columns:minmax(0,1fr);gap:5px;padding:8px 10px;background:var(--soft);border:0;border-radius:0 0 12px 12px;margin:0;font-size:.81rem;scroll-margin-block:14px}
.commerce-ui .catalog-grid .card-stock label,.commerce-ui .catalog-grid .card-stock>span{display:grid;grid-template-columns:minmax(0,1fr) minmax(3.2rem,4.6rem);gap:5px;align-items:center;margin:0;line-height:1.2}
.commerce-ui .catalog-grid .card-stock :is(input,b){min-width:0;text-align:center;font-variant-numeric:tabular-nums}
.commerce-ui .catalog-grid .card-stock input{display:block;width:100%;margin:0;padding:4px;min-height:36px}
.commerce-ui .catalog-grid .card-stock input[type=number]{appearance:textfield}
.commerce-ui .catalog-grid .card-stock input::-webkit-inner-spin-button,.commerce-ui .catalog-grid .card-stock input::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}
@media(max-width:899px){
  .commerce-ui .catalog-grid .card-stock{
    grid-template-columns:minmax(max-content,1fr) clamp(2.3rem,28%,2.75rem) minmax(0,.45fr);column-gap:4px}
  .commerce-ui .catalog-grid .card-stock label,.commerce-ui .catalog-grid .card-stock>span{
    grid-column:1/-1;grid-template-columns:subgrid;
    font-size:clamp(.7rem,3.15vw,.77rem);letter-spacing:-.018em;white-space:nowrap}
  .commerce-ui .catalog-grid .card-stock input{padding-inline:3px;letter-spacing:normal}
}
@media(max-width:350px){.commerce-ui .catalog-grid .card-stock{padding-inline:6px}}
@media(min-width:900px){
  .commerce-ui .catalog-grid .card-stock label,.commerce-ui .catalog-grid .card-stock>span{grid-template-columns:minmax(0,1.6fr) minmax(3.2rem,32%) minmax(0,1fr)}
}
.commerce-ui .catalog-grid .card-stock button[type=submit]{grid-column:1/-1;min-height:44px;padding:.25rem .4rem}
.commerce-ui .catalog-grid .card-stock:target{outline:2px solid var(--accent);outline-offset:-2px}
.commerce-ui .card-stock-note{grid-column:1/-1;margin:0;padding:4px;overflow-wrap:anywhere}
.merchant-workspace [data-noctiva-editor]{background:#fff6e9;color:#2b1d3a;border:0;border-radius:20px;box-shadow:0 6px 24px #100a2050;padding:clamp(12px,3vw,24px)}
.merchant-workspace [data-noctiva-editor] #product-form{background:transparent;color:inherit}
[data-noctiva-editor] :is(.product-edit-copy,.product-edit-values){gap:.8rem}
[data-noctiva-editor] .product-edit-grid :is(label,legend){font-weight:600}
[data-noctiva-editor] .product-edit-heading{font-weight:700;color:#2b1d3a}
[data-noctiva-editor] :is(.product-edit-price-heading,.initial-levels>legend){text-decoration:underline;text-underline-offset:.18em}
[data-noctiva-editor] .product-edit-price-heading{font-size:calc(1rem + 2px)}
[data-noctiva-editor] .initial-levels>legend{font-size:calc(.92rem + 2px)}
.merchant-ui [data-noctiva-editor] .product-edit-copy textarea{block-size:calc(2lh + 18px);min-block-size:calc(2lh + 18px);max-block-size:15rem;line-height:1.35;field-sizing:fixed}
.merchant-ui [data-noctiva-editor] .product-edit-grid :is(input:not([type=file]),textarea,select){background:#fffcf8;color:#2b1d3a;border-radius:12px;border-color:#93819a}
[data-noctiva-editor] .product-edit-grid :is(input:not([type=file]),select){min-block-size:48px}
[data-noctiva-editor] .product-drop:has(.product-file-picker),[data-noctiva-editor] .product-drop{grid-template-columns:minmax(0,1fr);background:#f8eddf;border:1px dashed #9b83a6;border-radius:16px;display:grid;gap:8px;padding:12px;text-align:start}
[data-noctiva-editor] .product-drop[data-dragover]{background:#eee3f8;border-color:#5b407a}
[data-noctiva-editor] .product-current-photo{inline-size:100%;max-block-size:210px;object-fit:contain;background:#fff6e9;border-radius:12px;grid-row:1}
[data-noctiva-editor] :is([hidden],img[hidden],button[hidden]){display:none!important}
[data-noctiva-editor] .product-file-picker{min-block-size:48px;color:#42275e;background:#eee3f8;border-radius:12px}
[data-noctiva-editor] :is(small,.product-customer-preview strong){color:#5d456a}
[data-noctiva-editor] .product-measures{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:4px 10px}
[data-noctiva-editor] .product-measures>label[for=quantity]{grid-column:1;grid-row:1;margin-bottom:0}
[data-noctiva-editor] .product-measures>#quantity{grid-column:1;grid-row:2}
[data-noctiva-editor] .product-edit-unit{grid-column:2;grid-row:1/span 2;display:grid;grid-template-rows:subgrid;text-align:start}
[data-noctiva-editor] .product-edit-unit label{text-align:start}
[data-noctiva-editor] .product-edit-unit select{padding-inline:8px 26px}
[data-noctiva-editor] .product-measures>:is(label[for=price],#price,small){grid-column:1/-1}
[data-noctiva-editor] #negative-quantity:not([hidden]){grid-row:3}
[data-noctiva-editor] .product-stock-values{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 10px}
[data-noctiva-editor] .product-stock-values label{grid-row:1}
[data-noctiva-editor] .product-stock-values input{grid-row:2}
[data-noctiva-editor] .product-customer-preview{grid-column:1/-1;min-width:0}
[data-noctiva-editor] .product-preview-card{position:relative;display:grid;grid-template-columns:minmax(0,1fr);gap:0;max-inline-size:20rem;padding:0;overflow:hidden;border:0;border-radius:18px;background:var(--n-custom-card,#fff6e9);color:var(--n-custom-text,#2b1d3a);box-shadow:0 3px 14px #2b1d3a30}
[data-noctiva-editor] .product-preview-card :is(img,[data-product-no-photo]){width:100%;height:130px;object-fit:cover;border-radius:0;background:#f6ead8;color:#594465}
[data-noctiva-editor] .product-preview-card>div{padding:.75rem;min-width:0}
[data-noctiva-editor] .product-preview-card p{max-block-size:3lh;overflow:hidden;margin:.25rem 0;color:var(--n-custom-muted,#54415e);font-weight:450}
[data-noctiva-editor] .product-preview-card [data-product-preview-price]{display:block;color:var(--n-custom-price,#805018);font-weight:700}
[data-noctiva-editor] .product-preview-pack{color:var(--n-custom-muted,#54415e);font-weight:600;white-space:nowrap}
[data-noctiva-editor] [data-preview-stock]{display:block;width:fit-content;margin:.25rem 0 .45rem;color:var(--n-custom-muted,#54415e)}
[data-noctiva-editor] [data-preview-stock][data-scarce]{color:#754414;background:#f6e1bf;font-size:.8125rem;font-weight:600;border-radius:8px;padding:.16rem .35rem}
[data-noctiva-editor] .product-preview-card button{min-block-size:48px;width:100%;background:var(--n-custom-confirm,#5f8f5a);color:var(--n-custom-confirm-text,#142711);border-radius:var(--n-custom-button-radius,12px);cursor:default;opacity:.78}
[data-noctiva-editor] .product-preview-culture{position:absolute;align-self:start;justify-self:center;top:8px;border-radius:99px;background:#e8c07e;padding:3px 10px;overflow-wrap:anywhere;max-width:95%}
[data-noctiva-editor] .product-preview-culture[data-tone=helveticus]{background:#d7c1eb}
[data-noctiva-editor] .product-preview-culture[data-tone=shirota]{background:#d4e4f0}
[data-noctiva-editor] .product-preview-culture[data-tone=gasseri]{background:#c9e2c2}
[data-noctiva-editor] .product-edit-footer{background:transparent;padding-block-start:.45rem}
[data-noctiva-editor] .product-edit-actions{display:flex;justify-content:center;align-items:center;gap:clamp(.62rem,2vw,1.35rem);flex-wrap:nowrap}
[data-noctiva-editor] .product-edit-actions>button[type=submit]{width:auto;white-space:nowrap;min-block-size:48px;background:#5f8f5a;color:#142711;border-radius:12px;padding-inline:.75rem;font-size:.93rem;line-height:1.2}
[data-noctiva-editor] .product-edit-actions>a{min-block-size:48px;color:#5d387c;white-space:nowrap}
@container (max-width:21rem){
  [data-noctiva-editor] .product-edit-actions>button[type=submit]{padding-inline:.5rem;font-size:.84rem}
  [data-noctiva-editor] .product-edit-actions>a{font-size:.84rem;padding-inline:.25rem}
  [data-noctiva-editor] .product-edit-actions .product-edit-trash{width:44px;flex:0 0 44px}
}
[data-noctiva-editor] .product-edit-actions .product-edit-trash{width:48px;height:48px;background:#f8e2df;color:#882a26;border-color:transparent;border-radius:12px}
[data-noctiva-editor] :focus-visible{outline:2px solid #68408a;outline-offset:3px}

`;

type StockFeedback = { field: 'stock' | 'sale'; error: string; value?: number };

function stockForm(url: string, field: 'stock' | 'sale', feedback?: StockFeedback): string {
  const sale = field === 'sale';
  const label = sale ? 'A la venta' : 'Cantidad';
  const current = feedback?.field === field ? feedback : undefined;
  const add = sale ? 'poner-a-la-venta' : 'stock';
  const remove = sale ? 'retirar-de-la-venta' : 'quitar-stock';
  return `<form class="stock-form compact-form" action="${url}/${add}" method="post" aria-label="${sale ? 'Unidades a la venta' : 'Existencias'}">
  <div class="stock-grid">
  <label for="${field}-quantity">${label}</label>
  <input id="${field}-quantity" name="quantity" type="number" inputmode="numeric" min="1" max="${maxStockUnits}" step="1" required aria-describedby="${field}-error"${current ? ' autofocus aria-invalid="true"' : ''}${current?.value === undefined ? '' : ` value="${current.value}"`}>
  <button type="submit" aria-label="${sale ? 'Añadir a la venta' : 'Añadir stock'}">Añadir</button>
  <button type="submit" aria-label="${sale ? 'Quitar de la venta' : 'Quitar stock'}" formaction="${url}/${remove}">Quitar</button>
  </div><p class="notice error stock-error" id="${field}-error" role="alert"${current ? '' : ' hidden'}>${current ? escape(current.error) : ''}</p></form>`;
}

export function productDetail(
  name: string,
  base: string,
  item: ProductDetail,
  owner: boolean,
  feedback?: StockFeedback,
  saleStatus?: string | null,
): string {
  const line = (label: string, value: string) => `<dt>${label}</dt><dd>${escape(value)}</dd>`;
  const url = productUrl(base, item.id);
  return productScreen(
    item.name,
    name,
    base,
    `
  <div class="merchant-detail"><div class="merchant-detail-left">
  ${item.has_photo ? `<img class="product-photo" src="${url}/foto" alt="${escape(item.name)}">` : ''}
  <section class="stock-panel" aria-labelledby="stock-heading">
    <h2 id="stock-heading">STOCK</h2>
    <dl class="stock-totals">
      <div>${line('Disponible:', stockText(item.stock_units))}</div>
      <div>${line('A la venta:', stockText(item.sale_units))}</div>
    </dl>
    ${saleStatus === 'anadida' || saleStatus === 'retirada' ? `<p class="notice success" role="status">${saleStatus === 'anadida' ? 'Unidades añadidas a la venta.' : 'Unidades retiradas de la venta.'}</p>` : ''}
    ${item.price_cents === 0 ? '<p class="notice muted" data-i18n="Indica un precio mayor que cero antes de poner unidades a la venta.">Indica un precio mayor que cero antes de poner unidades a la venta.</p>' : ''}
    ${owner ? stockForm(url, 'stock', feedback) + stockForm(url, 'sale', feedback) : ''}
  </section></div><div class="merchant-detail-right">
  <dl class="merchant-detail-data">${line('Descripción', item.description)}${line('Categoría', item.catalog_category ?? 'Sin categoría')}${line('Precio', eur.format(item.price_cents / 100))}
  ${item.ingredients ? line('Ingredientes', item.ingredients) : ''}
  ${item.quantity_milli !== null && item.unit ? line('Cantidad por producto', qty.format(item.quantity_milli / 1000) + ' ' + item.unit) : ''}
  </dl>
  <div class="merchant-detail-footer">
  ${
    owner
      ? `  <div class="actions"><a class="action-link" href="${url}/editar">Modificar producto</a>
  <form class="compact-form" action="${url}/borrar" method="post"><button type="submit" class="danger-button">Borrar producto</button></form></div>`
      : ''
  }
  ${backLink(base + '#catalog-heading', 'Volver a productos')}</div></div></div>
  `,
    owner,
  );
}

const productPurgeTitle = '¿Eliminar el producto definitivamente?';
const productPurgeWarning = (name: string) =>
  `Vas a eliminar «${name}». No podrás recuperarlo. Los pedidos anteriores conservarán los datos del producto.`;
export function productPurgePage(name: string, base: string, id: string, label: string) {
  return productScreen(
    productPurgeTitle,
    name,
    base,
    trashConfirmPage(
      productUrl(base, id) + '/eliminar',
      base + '/productos/papelera',
      productPurgeWarning(label),
    ),
    true,
    'trash',
  );
}
export function trashPage(
  name: string,
  base: string,
  items: readonly Pick<ProductSummary, 'id' | 'name' | 'price_cents'>[],
  page: number,
  hasNext: boolean,
  points: string,
): string {
  const list = items
    .map((item) => {
      const route = productUrl(base, item.id);
      const purge = {
        action: route + '/eliminar',
        dialogId: 'product-purge-' + item.id,
        label: item.name,
        title: productPurgeTitle,
        warning: productPurgeWarning(item.name),
      };
      return `<li><div><strong>${escape(item.name)}</strong><span class="trash-price">${eur.format(item.price_cents / 100)}</span></div>
      <div class="trash-actions"><form class="compact-form" action="${route}/recuperar" method="post"><button type="submit">Recuperar<span class="sr-only"> ${escape(item.name)}</span></button></form>
      ${trashConfirmTrigger(purge)}</div>${trashConfirmDialog(purge)}</li>`;
    })
    .join('');
  return productScreen(
    'Papelera',
    name,
    base,
    `<section class="inventory${base === '/tiendas/noctiva' ? ' utility-trash' : ''}" aria-labelledby="product-trash-title">
  <div class="trash-heading"><h2 id="product-trash-title">Productos borrados</h2>${base === '/tiendas/noctiva' && items.length ? `<span class="trash-count" aria-label="${items.length} ${items.length === 1 ? 'elemento' : 'elementos'}${page > 1 || hasNext ? ' en esta página' : ''}">${items.length}</span>` : ''}</div>
  ${list ? `<ul class="trash-list">${list}</ul>` : '<p>No hay productos borrados.</p>'}
  ${pagination(base + '/productos/papelera', page, hasNext)}
  </section>${points}`,
    true,
    'trash',
  );
}
