import { orderIdPattern } from './adapters/d1-orders.js';
export const deliveryPath = new RegExp(
  '^/tiendas/([a-z0-9]+(?:-[a-z0-9]+)*)/puntos(?:/(' +
    orderIdPattern +
    ')/(qr|qr-png|cartel|borrar|recuperar|eliminar))?$',
);
export const pointStorePath = /^\/comprar\/([a-z0-9]+(?:-[a-z0-9]+)*)$/;
// A return destination is a store slug, never an arbitrary URL. OAuth's
// existing random state and server-side single-use comparison stay intact.
export const customerReturnSlug = (slug: string | null | undefined): string | null =>
  slug && slug.length <= 60 && slug === slug.trim() && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
    ? slug
    : null;
export const customerReturnQuery = (query: URLSearchParams): string | null =>
  query.getAll('tienda').length === 1 ? customerReturnSlug(query.get('tienda')) : null;
export const customerReturnPath = (slug: string | null | undefined): string =>
  customerReturnSlug(slug) ? '/comprar/' + slug : '/comprar';
export const customerReturnFromState = (state: string): string | null => {
  const match = /^[A-Za-z0-9_-]{43}\.([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(state);
  return customerReturnSlug(match?.[1]);
};

export const merchantPointsUrl = (slug: string) =>
  '/tiendas/' + encodeURIComponent(slug) + '/puntos';
export const merchantNewPointUrl = (slug: string) => merchantPointsUrl(slug) + '?vista=nuevo';
export const pointCartPath = (slug: string, id: string) =>
  '/comprar/' + encodeURIComponent(slug) + '?punto=' + encodeURIComponent(id);
export const labelPoint = (p: { kind: 'table' | 'pickup'; code: string; name: string | null }) =>
  p.kind === 'table' ? 'Mesa ' + p.code : 'Recogida: ' + (p.name ?? p.code);
export const merchantTrashUrl = (slug: string) =>
  '/tiendas/' + encodeURIComponent(slug) + '/productos/papelera';
