import { merchantMenuStyleEnabled } from './merchant-menu-style.js';
import { pendingProducts, pendingLink } from './onboarding-pending.js';
import { catalogTranslationEditor } from './catalog-translation-editor.js';
import { merchantPage } from './showcase.js';
import { readTrashConfirmation } from './trash-confirm.js';
import { d1Orders } from './adapters/d1-orders.js';
import { orderTrashSection } from './order-view.js';
import { readBody } from './read-body.js';
import { d1DeliveryPoints } from './adapters/d1-delivery-points.js';
import { pointTrashSection } from './delivery-http.js';
import {
  inspectStockLevels,
  maxStockUnits,
  parseStockLevels,
  parseStockUnits,
} from './application/inventory.js';
import type { Database } from './d1.js';
import { ProductCategories } from './adapters/d1-product-categories.js';
import { categoryName, isNewCategory } from './application/product-category.js';
import { d1Products } from './adapters/d1-products.js';
import {
  maxPhotoBytes,
  parseProvisionalProductPrice,
  productInputIssues,
  validateProduct,
  type ProductFormField,
} from './application/product.js';
import { readProductPhoto } from './application/product-photo.js';
import {
  catalogSection,
  productDetail,
  productPurgePage,
  productsPage,
  trashPage,
} from './product-view.js';

const limit = maxPhotoBytes + 64 * 1024;
type Reply = (body: BodyInit | null, status?: number, headers?: Record<string, string>) => Response;

async function readForm(req: Request): Promise<FormData | 413 | 415 | 400> {
  const type = req.headers.get('Content-Type');
  if (!type || !/^multipart\/form-data\s*;/i.test(type)) return 415;
  const body = await readBody(req, limit);
  if (typeof body === 'number') return body;
  try {
    return await new Response(body, { headers: { 'Content-Type': type } }).formData();
  } catch {
    return 400;
  }
}
const uuid = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
export const productPath = new RegExp(
  '^/tiendas/([a-z0-9]+(?:-[a-z0-9]+)*)/productos/(?:(nuevo|papelera|pendientes)|(' +
    uuid +
    ')(?:/(foto|editar|traducciones|borrar|recuperar|eliminar|stock|quitar-stock|poner-a-la-venta|retirar-de-la-venta|ajustar-existencias))?)$',
);
type ProductAction =
  | 'nuevo'
  | 'papelera'
  | 'pendientes'
  | 'detalle'
  | 'foto'
  | 'editar'
  | 'traducciones'
  | 'borrar'
  | 'recuperar'
  | 'eliminar'
  | 'stock'
  | 'quitar-stock'
  | 'poner-a-la-venta'
  | 'retirar-de-la-venta'
  | 'ajustar-existencias';
const html = { 'Content-Type': 'text/html; charset=utf-8' };
const localForm = { ...html, 'Referrer-Policy': 'same-origin' };
const json = { 'Content-Type': 'application/json; charset=utf-8' };
const editForm = {
  ...localForm,
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
};

function pageNumber(url: URL, key = 'pagina') {
  const requested = url.searchParams.get(key) ?? '';
  return /^[1-9][0-9]{0,3}$/.test(requested) ? Number(requested) : 1;
}
export async function catalogForShop(
  url: URL,
  db: Database,
  slug: string,
  tokenHash: string,
  now: number,
  canManage: boolean,
) {
  const page = pageNumber(url);
  const repo = d1Products(db),
    scope = { slug, tokenHash, now };
  const { products, hasNext } = await repo.list(scope, page);
  const inlineStock = slug === 'noctiva' || (await merchantMenuStyleEnabled(db, slug));
  const saved = products.some((p) => p.id === url.searchParams.get('guardado'));
  const restored = url.searchParams.get('recuperado') === '1';
  const moved = url.searchParams.get('borrado') === '1';
  const stock = url.searchParams.get('stock');
  const edited = url.searchParams.get('actualizado') === '1';
  const notice = edited
    ? 'Cambios guardados.'
    : saved
      ? 'Producto guardado en tu tienda.'
      : restored
        ? 'Producto recuperado.'
        : moved
          ? 'Producto enviado a la papelera.'
          : undefined;
  const levelNotice = url.searchParams.get('existencias');
  const levelId = url.searchParams.get('producto') ?? '';
  const inline =
    canManage && inlineStock && products.some((p) => p.id === levelId)
      ? levelNotice === 'guardadas'
        ? { id: levelId, text: 'Cambios guardados.', error: false }
        : levelNotice === 'invalidas'
          ? {
              id: levelId,
              text: 'Introduce números enteros. Las unidades a la venta no pueden superar el inventario.',
              error: true,
            }
          : levelNotice === 'precio-provisional'
            ? {
                id: levelId,
                text: 'Indica un precio mayor que cero antes de poner unidades a la venta.',
                error: true,
              }
            : levelNotice === 'precio'
              ? {
                  id: levelId,
                  text: 'Indica un precio en euros mayor que cero, con hasta dos decimales.',
                  error: true,
                }
              : levelNotice === 'conflicto'
                ? {
                    id: levelId,
                    text: 'El inventario o el precio han cambiado. Revisa los valores antes de guardar de nuevo.',
                    error: true,
                  }
                : undefined
      : undefined;
  return (
    (canManage ? await pendingLink(db, slug, tokenHash, now) : '') +
    catalogSection(
      '/tiendas/' + encodeURIComponent(slug),
      products,
      page,
      hasNext,
      canManage,
      notice,
      stock === '1'
        ? 'Stock añadido al inventario.'
        : stock === 'quitado'
          ? 'Stock retirado del inventario.'
          : undefined,
      inline,
      inlineStock,
    )
  );
}

export async function productRoute(
  req: Request,
  db: Database,
  shop: Readonly<{ slug: string; name: string; accessRole?: 'owner' | 'staff' }>,
  tokenHash: string,
  now: number,
  match: RegExpExecArray,
  reply: Reply,
): Promise<Response> {
  const base = '/tiendas/' + encodeURIComponent(shop.slug);
  const id = match[3],
    action = (match[2] ?? match[4] ?? 'detalle') as ProductAction;
  const repo = d1Products(db),
    scope = { slug: shop.slug, tokenHash, now };
  const url = new URL(req.url);
  const owner = shop.accessRole === 'owner';
  const publicToMembers = action === 'detalle' || action === 'foto';
  if (!publicToMembers && !owner) return reply(null, 403);
  if (action === 'pendientes') return pendingProducts(req, db, shop, tokenHash, now, reply);
  const formAction = action === 'nuevo' || action === 'editar';
  const stockAction = action === 'stock' || action === 'quitar-stock';
  const saleAction = action === 'poner-a-la-venta' || action === 'retirar-de-la-venta';
  const levelsAction = action === 'ajustar-existencias';
  if (levelsAction && shop.slug !== 'noctiva' && !(await merchantMenuStyleEnabled(db, shop.slug)))
    return reply(null, 404);
  const mutation =
    action === 'borrar' || action === 'recuperar' || stockAction || saleAction || levelsAction;
  const allowed =
    formAction || action === 'eliminar' || action === 'traducciones'
      ? ['GET', 'POST']
      : mutation
        ? ['POST']
        : ['GET'];
  if (!allowed.includes(req.method)) return reply(null, 405, { Allow: allowed.join(', ') });
  if (action === 'traducciones' && id) {
    const item = await repo.detail(scope, id);
    if (!item) return reply(null, 404);
    const extra = url.searchParams.get('extra');
    const { results: productExtras } = await db
      .prepare('SELECT id,name FROM store_product_extras WHERE product_id=? ORDER BY name,id')
      .bind(id)
      .all<{ id: string; name: string }>();
    const selected = extra === null ? undefined : productExtras.find((x) => x.id === extra);
    if (extra !== null && !selected) return reply(null, 404);
    return catalogTranslationEditor(
      req,
      db,
      scope,
      selected
        ? { kind: 'product_extra', id: id + ':' + selected.id, fields: { name: selected.name } }
        : {
            kind: 'product',
            id,
            fields: {
              name: item.name,
              description: item.description,
              ingredients: item.ingredients ?? '',
            },
            productExtras,
          },
      reply,
      (body) =>
        merchantPage(shop.name, 'Traducciones', body, {
          nav: { slug: shop.slug, active: 'products', canManage: true },
        }),
    );
  }
  if (action === 'papelera') {
    const page = pageNumber(url);
    const pointPage = pageNumber(url, 'pagina-puntos');
    const [{ items, hasNext }, pointTrash] = await Promise.all([
      repo.trash(scope, page),
      d1DeliveryPoints(db).trash(scope, pointPage),
    ]);
    const orderPage = pageNumber(url, 'pagina-pedidos');
    const { orders, next } = await d1Orders(db).list(scope, orderPage, true);
    return reply(
      trashPage(
        shop.name,
        base,
        items,
        page,
        hasNext,
        pointTrashSection(
          shop.slug,
          pointTrash.points,
          url.searchParams.get('punto'),
          pointPage,
          pointTrash.hasNext,
        ) + orderTrashSection(shop.slug, orders, url.searchParams.get('pedido'), orderPage, next),
      ),
      200,
      localForm,
    );
  }
  if (action === 'eliminar' && id) {
    if (req.method === 'GET') {
      const archived = await repo.archived(scope, id);
      return archived
        ? reply(productPurgePage(shop.name, base, id, archived.name), 200, localForm)
        : reply(null, 404);
    }
    const site = req.headers.get('Sec-Fetch-Site');
    if (req.headers.get('Origin') !== url.origin || (site !== null && site !== 'same-origin'))
      return reply(null, 403);
    const invalid = await readTrashConfirmation(req);
    if (invalid) return reply(null, invalid);
    return (await repo.purge(scope, id))
      ? reply(null, 303, { Location: base + '/productos/papelera' })
      : reply(null, 404);
  }
  if (action === 'foto' && id) {
    const result = await repo.photo(scope, id);
    if (!result) return reply(null, 404);
    const binary =
      result.photo instanceof ArrayBuffer
        ? new Uint8Array(result.photo)
        : Uint8Array.from(result.photo);
    return reply(binary, 200, {
      'Content-Type': result.photo_type,
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-origin',
    });
  }
  const item =
    id && (action === 'detalle' || action === 'editar') ? await repo.detail(scope, id) : null;
  const categories =
    owner && (formAction || action === 'detalle')
      ? (await new ProductCategories(db).list(scope)).map((c) => c.name)
      : [];
  if (action === 'detalle' || action === 'editar') {
    if (!item) return reply(null, 404);
    if (action === 'detalle')
      return owner
        ? reply(productsPage(shop.name, base, undefined, item, categories), 200, editForm)
        : reply(productDetail(shop.name, base, item, false), 200, localForm);
  }
  const enhanced =
    formAction &&
    req.method === 'POST' &&
    (req.headers.get('Accept') ?? '').split(',').some((t) => t.trim() === 'application/json');
  const formPage = (status = 200, feedback?: Parameters<typeof productsPage>[2]) =>
    enhanced && feedback
      ? reply(JSON.stringify({ error: feedback.error, field: feedback.field }), status, json)
      : reply(
          productsPage(shop.name, base, feedback, item ?? undefined, categories),
          status,
          editForm,
        );
  // Only form pages opt into a same-origin referrer so browsers send Origin on POST.
  if (req.method === 'GET') return formPage();
  const requestOrigin = req.headers.get('Origin');
  const site = req.headers.get('Sec-Fetch-Site');
  if (requestOrigin !== url.origin || (site !== null && site !== 'same-origin')) {
    console.warn('pide-paga.catalog.save.origin_rejected', {
      opaqueOrigin: requestOrigin === null || requestOrigin === 'null',
    });
    return formAction
      ? formPage(403, {
          error:
            'No se pudo verificar el envío. Recarga el formulario desde tu tienda y vuelve a intentarlo.',
        })
      : reply(null, 403);
  }
  if (levelsAction && id) {
    const type = req.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
    if (type !== 'application/x-www-form-urlencoded') return reply(null, 415);
    const body = await readBody(req, 512);
    if (typeof body === 'number') return reply(null, body);
    const values = new URLSearchParams(await body.text());
    const levels = parseStockLevels(values),
      previous = parseStockLevels(values, { previous: true });
    const price = values.getAll('price'),
      oldPrice = values.getAll('previousPrice');
    const priceCents = price.length === 1 ? parseProvisionalProductPrice(price[0]) : undefined;
    const previousPriceCents =
      oldPrice.length === 1 ? parseProvisionalProductPrice(oldPrice[0]) : undefined;
    const result =
      !levels || !previous
        ? 'invalidas'
        : priceCents === undefined || previousPriceCents === undefined
          ? 'precio'
          : priceCents === 0 && levels.sale > 0
            ? 'precio-provisional'
            : (await repo.setCatalogValues(
                  scope,
                  id,
                  levels,
                  previous,
                  priceCents,
                  previousPriceCents,
                ))
              ? 'guardadas'
              : 'conflicto';
    if (result === 'conflicto' && !(await repo.detail(scope, id))) return reply(null, 404);
    const destination = new URLSearchParams({
      pagina: String(pageNumber(url)),
      existencias: result,
      producto: id,
    });
    return reply(null, 303, { Location: base + '?' + destination + '#existencias-' + id });
  }
  if ((stockAction || saleAction) && id) {
    const field = saleAction ? 'sale' : 'stock';
    const current = await repo.detail(scope, id);
    if (!current) return reply(null, 404);
    const invalid = (status: number, error: string) =>
      reply(productDetail(shop.name, base, current, owner, { field, error }), status, localForm);
    const type = req.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
    if (type !== 'application/x-www-form-urlencoded')
      return invalid(415, 'No se pudo leer la cantidad.');
    const body = await readBody(req, 512);
    if (typeof body === 'number') return invalid(body, 'No se pudo leer la cantidad.');
    const units = parseStockUnits(new URLSearchParams(await body.text()));
    if (units === undefined)
      return invalid(422, 'Introduce una cantidad entera de al menos 1 unidad.');
    const removing = action === 'quitar-stock' || action === 'retirar-de-la-venta';
    const direction = removing ? 'remove' : 'add';
    const adjusted = saleAction
      ? await repo.adjustSale(scope, id, units, direction)
      : await repo.adjustStock(scope, id, units, direction);
    if (!adjusted) {
      const updated = await repo.detail(scope, id);
      if (!updated) return reply(null, 404);
      const error = saleAction
        ? !removing && updated.price_cents === 0
          ? 'Indica un precio mayor que cero antes de poner unidades a la venta.'
          : removing
            ? 'No puedes quitar más unidades de las que ya están a la venta.'
            : 'No puedes poner a la venta más unidades de las que hay en stock.'
        : removing
          ? units > updated.stock_units
            ? 'No puedes quitar más unidades de las que hay en stock.'
            : 'Retira primero de la venta las unidades que quieres quitar del stock.'
          : `No se pudo añadir stock. El total no puede superar ${maxStockUnits.toLocaleString('es-ES')} unidades.`;
      return reply(
        productDetail(shop.name, base, updated, owner, { field, error, value: units }),
        409,
        localForm,
      );
    }
    const destination = saleAction
      ? base +
        '/productos/' +
        id +
        '?venta=' +
        (removing ? 'retirada' : 'anadida') +
        '#stock-heading'
      : base +
        '?stock=' +
        (removing ? 'quitado' : '1') +
        (shop.slug === 'noctiva' ? '#catalog-heading' : '#inventory-heading');
    return reply(null, 303, { Location: destination });
  }
  if (mutation && id) {
    const moved = action === 'borrar';
    if (!(await repo.setTrashed(scope, id, moved))) return reply(null, 404);
    return reply(null, 303, {
      Location: base + (moved ? '?borrado=1' : '?recuperado=1') + '#catalog-heading',
    });
  }
  const form = await readForm(req);
  if (typeof form === 'number')
    return formPage(form, {
      field: form === 413 ? 'photo' : undefined,
      error:
        form === 413
          ? 'La foto supera el tamaño permitido.'
          : 'No se pudo leer el formulario. Vuelve a intentarlo.',
    });
  const updatingLevels =
    action === 'editar' &&
    ['stockUnits', 'saleUnits', 'previousStock', 'previousSale'].some((key) => form.has(key));
  const checkedLevels =
    action === 'nuevo'
      ? inspectStockLevels(form, { allowEmpty: true })
      : updatingLevels
        ? inspectStockLevels(form)
        : undefined;
  const levels = checkedLevels && 'levels' in checkedLevels ? checkedLevels.levels : undefined;
  const previous = updatingLevels ? parseStockLevels(form, { previous: true }) : undefined;
  const picked = form.getAll('category');
  const category = picked.length === 1 ? categoryName(picked[0]) : undefined;
  const categoryValid =
    !!category &&
    categories.includes(category) &&
    (isNewCategory(category) || item?.catalog_category === category);
  const input = productInputIssues(form, action === 'editar', item?.description === '');
  const submitted = (key: string, fallback = '') => {
    const value = form.get(key);
    return typeof value === 'string' ? value.slice(0, 100) : fallback;
  };
  const draft = {
    fields: input.fields,
    category: submitted('category'),
    levels: {
      stock: submitted('stockUnits', String(item?.stock_units ?? 0)),
      sale: submitted('saleUnits', String(item?.sale_units ?? 0)),
    },
    photoNeedsReselect: form
      .getAll('photo')
      .some((value) => typeof value !== 'string' && !!value.name),
  };
  const stockError =
    'Introduce cantidades enteras. Las unidades a la venta no pueden superar el inventario.';
  if (action === 'nuevo') {
    // Match the visible form: generic stores place Foto before Precio;
    // NOCTIVA places it after Existencias. The domain still validates every field.
    const order: ProductFormField[] = [
      'name',
      'shortName',
      'badgeColor',
      'category',
      'description',
      'ingredients',
      ...(shop.slug === 'noctiva' ? [] : ['photo' as const]),
      'quantity',
      'unit',
      'price',
      'stockUnits',
      'saleUnits',
      ...(shop.slug === 'noctiva' ? ['photo' as const] : []),
    ];
    const issues = [...input.issues];
    if (!categoryValid)
      issues.push({ field: 'category', error: 'Selecciona una categoría de producto válida.' });
    if (checkedLevels && 'field' in checkedLevels)
      issues.push({ field: checkedLevels.field, error: stockError });
    let first = order.map((field) => issues.find((issue) => issue.field === field)).find(Boolean);
    if (first && order.indexOf(first.field) > order.indexOf('photo')) {
      const photo = await readProductPhoto(form);
      if ('error' in photo) first = { field: 'photo', error: photo.error };
    }
    if (first) return formPage(422, { ...draft, ...first });
  } else if (updatingLevels && (!levels || !previous)) {
    return formPage(422, {
      ...draft,
      error: stockError,
      field: checkedLevels && 'field' in checkedLevels ? checkedLevels.field : undefined,
    });
  }
  const result = await validateProduct(form, action === 'editar', item?.description === '');
  if ('error' in result) return formPage(422, { ...draft, ...result });
  if (result.product.priceCents === 0 && (levels?.sale ?? item?.sale_units ?? 0) > 0)
    return formPage(422, {
      ...draft,
      field: 'price',
      error: 'Indica un precio mayor que cero antes de poner unidades a la venta.',
    });
  if (!categoryValid || !category)
    return formPage(422, {
      ...draft,
      field: 'category',
      error: 'Selecciona una categoría de producto válida.',
    });
  let location: string;
  if (action === 'editar' && id) {
    if (!(await repo.update(scope, id, result.product, category, levels, previous))) {
      const current = await repo.detail(scope, id);
      return formPage(409, {
        error: !current
          ? 'El producto ya no está disponible.'
          : 'El inventario o las unidades a la venta han cambiado. Vuelve a abrir la ficha y revisa las cantidades antes de guardar.',
      });
    }
    location = base + '?actualizado=1#catalog-heading';
  } else {
    const newId = crypto.randomUUID();
    if (
      !(await repo.create(scope, newId, result.product, levels ?? { stock: 0, sale: 0 }, category))
    )
      return formPage(403, {
        error: 'Ya no tienes una sesión de propietario activa. Vuelve a entrar a la tienda.',
      });
    location = base + '?guardado=' + newId + '#catalog-heading';
  }
  return enhanced
    ? reply(JSON.stringify({ location }), action === 'editar' ? 200 : 201, {
        ...json,
        Location: location,
      })
    : reply(null, 303, { Location: location });
}
