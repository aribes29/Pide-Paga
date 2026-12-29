import { orderIdPattern } from './adapters/d1-orders.js';
export const deliveryPath = new RegExp(
  '^/tiendas/([a-z0-9]+(?:-[a-z0-9]+)*)/puntos(?:/(' +
    orderIdPattern +
    ')/(qr|qr-png|cartel|borrar|recuperar|eliminar))?$',
);
export const pointStorePath = /^\/comprar\/([a-z0-9]+(?:-[a-z0-9]+)*)$/;
export const merchantPointsUrl = (slug: string) =>
  '/tiendas/' + encodeURIComponent(slug) + '/puntos';
export const merchantNewPointUrl = (slug: string) => merchantPointsUrl(slug) + '?vista=nuevo';
export const pointCartPath = (slug: string, id: string) =>
  '/comprar/' + encodeURIComponent(slug) + '?punto=' + encodeURIComponent(id);
export const labelPoint = (p: { kind: 'table' | 'pickup'; code: string; name: string | null }) =>
  p.kind === 'table' ? 'Mesa ' + p.code : 'Recogida: ' + (p.name ?? p.code);
export const merchantTrashUrl = (slug: string) =>
  '/tiendas/' + encodeURIComponent(slug) + '/productos/papelera';
