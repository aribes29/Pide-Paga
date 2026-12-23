/** Identificador público del pedido y de los puntos: contrato histórico en minúsculas. */
export const orderIdPattern = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
export const validOrderId = new RegExp('^' + orderIdPattern + '$');
