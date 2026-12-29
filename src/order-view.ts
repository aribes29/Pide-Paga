import { trashConfirmDialog, trashConfirmPage, trashConfirmTrigger } from './trash-confirm.js';
import { backLink } from './back-link.js';
import { labelPoint, merchantTrashUrl } from './delivery-paths.js';
import type { Order } from './adapters/d1-orders.js';
import { d1Orders, orderIdPattern } from './adapters/d1-orders.js';
import type { Database } from './d1.js';
import { OrderDeliveryState } from './domain/order-delivery-state.ts';
import { merchantPage } from './showcase.js';

const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );
const euro = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const date = new Intl.DateTimeFormat('es-ES', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Europe/Madrid',
});
export const money = (cents: number) => euro.format(cents / 100);
export const orderRef = (id: string) => id.slice(0, 8).toUpperCase();
export const merchantOrderPath = new RegExp(
  '^/tiendas/([a-z0-9]+(?:-[a-z0-9]+)*)/pedidos(?:/(' +
    orderIdPattern +
    ')(?:/(borrar|recuperar|eliminar|aceptar-envio))?)?$',
);
export const merchantOrderStatusPath = /^\/tiendas\/([a-z0-9]+(?:-[a-z0-9]+)*)\/pedidos\/estado$/;
type Scope = { slug: string; tokenHash: string; now: number };
const deliveryLabel = (o: Order): string | null =>
  o.home_delivery_address
    ? 'A domicilio'
    : o.delivery_point_kind && o.delivery_point_code
      ? labelPoint({
          kind: o.delivery_point_kind,
          code: o.delivery_point_code,
          name: o.delivery_point_name,
        })
      : null;
export async function orderStatus(req: Request, db: Database, scope: Scope) {
  const { searchParams } = new URL(req.url),
    repo = d1Orders(db);
  const counts = (await repo.count(scope)) ?? { count: 0, lifetime: 0, revision: 0 };
  if (
    searchParams.get('lista') !== '1' ||
    searchParams.get('version') === counts.lifetime + ':' + counts.revision
  )
    return counts;
  const { orders, next } = await repo.list(scope, 1);
  return {
    ...counts,
    next,
    orders: orders.map((o) => ({
      id: o.id,
      reference: orderRef(o.id),
      date: date.format(o.created_at),
      iso: new Date(o.created_at).toISOString(),
      total: money(o.total_cents),
      delivery: deliveryLabel(o),
    })),
  };
}
const bell =
  '<span class="order-bell" aria-hidden="true"><span class="order-bell-emoji">🔔</span><svg class="order-bell-slash" viewBox="0 0 24 24" fill="none" stroke-linecap="round" aria-hidden="true" focusable="false"><path class="order-bell-knockout" d="m3 3 18 18"/><path class="order-bell-red-line" d="m3 3 18 18"/></svg></span>';
export function liveOrderTools(
  base: string,
  count: number,
  { refreshList = false, settings = false, lifetime = count, revision = 0 } = {},
) {
  const notice = '<p data-order-notice role="status" aria-live="polite"></p>';
  const controls = settings
    ? `<div class="order-audio-row">
    <button class="order-audio-toggle" type="button" data-order-sound data-bell-state="off" aria-label="Avisos, sonido desactivado" aria-pressed="false" aria-controls="order-inline-volume">${bell}<span>Avisos</span></button>
    <div class="order-inline-volume" id="order-inline-volume" data-inline-volume hidden><label class="sr-only" for="order-volume">Volumen de avisos</label><input id="order-volume" data-order-volume type="range" min="0" max="100" step="5" value="75"></div>
  </div>`
    : '';
  return `<aside class="orders-live${settings ? ' orders-live-compact' : ''}${settings ? '' : ' orders-live-passive'}" data-live-orders="${base}/pedidos/estado" data-count="${count}" data-lifetime="${lifetime}" data-revision="${revision}" data-list="${refreshList ? '1' : '0'}" hidden${settings ? ' aria-label="Avisos de pedidos"' : ''}>
    ${controls + notice}</aside>`;
}

const trashIcon =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3m4 0-1 15H6L5 6m5 4v7m4-7v7"/></svg>';
const moveOrder = (url: string, ref: string) =>
  `<form class="compact-form order-trash-form" action="${url}/borrar" method="post"><button type="submit" class="danger-button point-delete" aria-label="Enviar pedido ${ref} a la papelera" title="Enviar a la papelera">${trashIcon}</button></form>`;
const orderPurgeTitle = '¿Eliminar el pedido definitivamente?';
const orderPurgeWarning = (reference: string) =>
  `El pedido ${reference} desaparecerá de la gestión de la tienda y no podrás recuperarlo. Se conservará el recibo del cliente y no cambiarán las existencias.`;
function purgeOrder(slug: string, id: string) {
  const reference = orderRef(id);
  return {
    action: '/tiendas/' + encodeURIComponent(slug) + '/pedidos/' + id + '/eliminar',
    dialogId: 'order-purge-' + id,
    label: 'pedido ' + reference,
    title: orderPurgeTitle,
    warning: orderPurgeWarning(reference),
  };
}
export function orderPurgePage(slug: string, name: string, id: string) {
  const confirm = purgeOrder(slug, id);
  return merchantPage(
    name,
    confirm.title,
    trashConfirmPage(confirm.action, merchantTrashUrl(slug), confirm.warning),
    { nav: { slug, active: 'trash', canManage: true } },
  );
}
export function orderTrashSection(
  slug: string,
  orders: readonly Order[],
  status: string | null,
  page: number,
  next: boolean,
) {
  const trash = merchantTrashUrl(slug),
    base = '/tiendas/' + encodeURIComponent(slug);
  const links = (p: number) => trash + '?pagina-pedidos=' + p;
  return `<section class="inventory${slug === 'noctiva' ? ' utility-trash' : ''}" aria-labelledby="order-trash-title"><div class="trash-heading"><h2 id="order-trash-title">Pedidos borrados</h2>${slug === 'noctiva' && orders.length ? `<span class="trash-count" aria-label="${orders.length} ${orders.length === 1 ? 'elemento' : 'elementos'}${page > 1 || next ? ' en esta página' : ''}">${orders.length}</span>` : ''}</div>
    ${status === 'recuperado' ? '<p class="notice success" role="status" data-notice-query="pedido">Pedido recuperado.</p>' : ''}
    ${
      orders.length
        ? `<ul class="trash-list">${orders
            .map((o) => {
              const purge = purgeOrder(slug, o.id);
              return `<li><div><strong>Pedido ${orderRef(o.id)}</strong><br>${meta(o)} · ${money(o.total_cents)}</div>
        <div class="trash-actions"><form class="compact-form" action="${base}/pedidos/${o.id}/recuperar" method="post"><button type="submit">Recuperar<span class="sr-only"> pedido ${orderRef(o.id)}</span></button></form>
        ${trashConfirmTrigger(purge)}</div>${trashConfirmDialog(purge)}</li>`;
            })
            .join('')}</ul>`
        : '<p>No hay pedidos borrados.</p>'
    }
    ${page > 1 || next ? `<nav class="catalog-pages" aria-label="Páginas de pedidos borrados">${page > 1 ? `<a href="${links(page - 1)}">Anteriores</a>` : ''}${next ? `<a href="${links(page + 1)}">Siguientes</a>` : ''}</nav>` : ''}
  </section>`;
}
const meta = (o: Order) =>
  `<time datetime="${new Date(o.created_at).toISOString()}">${date.format(o.created_at)}</time>`;
export async function merchantOrderPage(
  req: Request,
  db: Database,
  scope: Scope,
  name: string,
  id?: string,
) {
  const base = '/tiendas/' + encodeURIComponent(scope.slug),
    repo = d1Orders(db);
  if (id) {
    const [detail, count] = await Promise.all([repo.detail(scope, id), repo.count(scope)]);
    if (!detail) return null;
    const delivery = new OrderDeliveryState(detail.delivery_status);
    return merchantPage(
      name,
      'Pedido ' + orderRef(id),
      `${liveOrderTools(base, count?.count ?? 0, { lifetime: count?.lifetime, revision: count?.revision })}<section class="inventory order-detail-summary" aria-label="Resumen del pedido"><p>${escape(name)} · ${meta(detail)}${detail.customer_email ? ` · <span class="order-customer-email">${escape(detail.customer_email)}</span>` : ''}</p>
    ${detail.home_delivery_address ? `<p><strong>A domicilio</strong> · ${escape(detail.home_delivery_address)}</p>` : ''}
    ${!detail.home_delivery_address && deliveryLabel(detail) ? `<p><strong>${escape(deliveryLabel(detail)!)}</strong>${detail.delivery_point_address ? ' · ' + escape(detail.delivery_point_address) : ''}</p>` : ''}
    ${delivery.requiresAcceptance ? `<p><strong>Pendiente de aceptación</strong> · ${delivery.phase === 'pending-out-of-range' ? 'Fuera del radio de reparto.' : 'No se pudo verificar el radio de reparto.'}</p><form method="post" action="${base}/pedidos/${detail.id}/aceptar-envio"><button type="submit">Aceptar reparto</button></form>` : delivery.accepted ? '<p>Reparto aceptado.</p>' : ''}
    ${detail.delivery_ready_at ? `<p>Posible entrega a partir de ${date.format(detail.delivery_ready_at)}; hora no garantizada.</p><p>Envío: ${money(detail.shipping_cents)}</p>` : ''}
    <ul class="inventory-list">${detail.lines
      .map(
        (l) => `<li class="order-detail-line">
      <div class="order-line-product"><strong class="order-line-name">${escape(l.name)}</strong>
      ${l.extras_label ? `<small class="order-line-extras" title="Extras: ${escape(l.extras_label)}">Extras: ${escape(l.extras_short_label ?? l.extras_label)}</small>` : ''}</div>
      <span class="order-line-quantity">${l.units} × ${money(l.unit_cents)}</span>
      <strong class="order-line-total">${money(l.units * l.unit_cents)}</strong></li>`,
      )
      .join('')}</ul>
    <p class="cart-total"><span>Total</span><strong>${money(detail.total_cents)}</strong></p></section>
    ${backLink(base + '/pedidos', 'Volver a pedidos')}`,
      { nav: { slug: scope.slug, active: 'orders', canManage: true, count: count?.count ?? 0 } },
    );
  }
  const input = new URL(req.url).searchParams.get('pagina') ?? '';
  const page = /^[1-9][0-9]{0,3}$/.test(input) ? Number(input) : 1;
  // Snapshot the revision first: changes between these reads trigger another refresh.
  const count = await repo.count(scope);
  const { orders, next } = await repo.list(scope, page);
  const noctiva = scope.slug === 'noctiva',
    total = count?.count ?? 0;
  return merchantPage(
    name,
    'Pedidos de ' + name,
    `${liveOrderTools(base, count?.count ?? 0, { refreshList: page === 1, lifetime: count?.lifetime, revision: count?.revision })}
    ${noctiva ? `<header class="noctiva-orders-heading"><h2>Pedidos</h2><span data-order-title-count>${total} ${total === 1 ? 'pedido' : 'pedidos'}</span></header>` : ''}
    <section class="inventory${noctiva ? ' noctiva-order-list' : ''}" aria-label="Lista de pedidos" data-order-list-panel>
    ${new URL(req.url).searchParams.get('pedido') === 'borrado' ? '<p class="point-toast order-trash-toast" role="status" data-order-trash-toast data-notice-query="pedido">Pedido enviado a la papelera.</p>' : ''}
    <template data-order-trash-icon>${trashIcon}</template>
    <ul class="inventory-list"${page === 1 ? ' data-live-order-list' : ''}${orders.length ? '' : ' hidden'}>${orders
      .map((o) => {
        const delivery = deliveryLabel(o);
        if (noctiva) {
          const ref = orderRef(o.id),
            url = base + '/pedidos/' + o.id;
          return `<li data-order-id="${o.id}"><span class="order-list-meta"><strong class="order-list-reference">Pedido ${ref}</strong>
          <small class="order-list-delivery${delivery ? ' order-fulfilment' + (o.home_delivery_address ? ' order-fulfilment-home' : '') : ''}"${delivery ? ' title="' + escape(delivery) + '"' : ' hidden'}>${delivery ? escape(delivery) : ''}</small>${meta(o)}</span>
          <div class="order-row-actions"><a class="order-detail-link" href="${url}" aria-label="Ver detalle del pedido ${ref}">Ver detalle</a>
          <strong class="order-list-total">${money(o.total_cents)}</strong>${moveOrder(url, ref)}</div></li>`;
        }
        return `<li data-order-id="${o.id}"><span class="order-list-meta"><a href="${base}/pedidos/${o.id}">Pedido ${orderRef(o.id)}</a>
      ${delivery ? `<small class="order-list-delivery">${escape(delivery)}</small>` : ''}${meta(o)}</span><div class="order-row-actions"><strong>${money(o.total_cents)}</strong>${moveOrder(base + '/pedidos/' + o.id, orderRef(o.id))}</div></li>`;
      })
      .join('')}</ul>
    <p data-live-empty${orders.length ? ' hidden' : ''}>Todavía no hay pedidos.</p>
    <nav class="catalog-pages" aria-label="Páginas de pedidos"${page === 1 && !next ? ' hidden' : ''} data-live-pagination>
      ${page > 1 ? `<a href="${base}/pedidos?pagina=${page - 1}">Anterior</a>` : ''}
      ${page === 1 || next ? `<a href="${base}/pedidos?pagina=${page + 1}"${!next ? ' hidden' : ''} data-live-next>Siguiente</a>` : ''}</nav>
    </section>`,
    {
      quietHeading: scope.slug === 'noctiva',
      nav: { slug: scope.slug, active: 'orders', canManage: true, count: count?.count ?? 0 },
    },
  );
}
