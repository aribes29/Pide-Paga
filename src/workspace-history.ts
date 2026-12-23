const slug = '[a-z0-9]+(?:-[a-z0-9]+)*';
const uuid = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const customerBase = new RegExp('^/comprar/' + slug + '$');
const productDetail = new RegExp('^/productos/' + uuid + '$');
const merchantPath = new RegExp('^/tiendas/' + slug + '(/.*)?$');

// A redirect can carry a one-shot message to the browser. The rendered
// response keeps that message, but the history entry should store the view.
export function cleanWorkspaceHistory(input: URL, from?: URL, historyTraversal = false): URL {
  const clean = new URL(input),
    query = clean.searchParams;
  const drop = (...keys: string[]) => {
    for (const key of keys) if (query.has(key)) query.delete(key);
  };
  if (customerBase.test(clean.pathname)) {
    drop('pedido', 'anadido', 'quitado');
    if (
      historyTraversal &&
      from?.pathname.startsWith(clean.pathname + '/') &&
      productDetail.test(from.pathname.slice(clean.pathname.length)) &&
      query.get('ver') === 'pedido'
    )
      drop('ver');
    return clean;
  }
  const route = merchantPath.exec(clean.pathname);
  if (!route) return clean;
  const sub = route[1] ?? '';
  if (!sub) {
    if (query.has('existencias')) drop('existencias', 'producto');
    drop('guardado', 'actualizado', 'borrado', 'recuperado', 'stock');
  } else if (sub === '/extras') {
    drop('guardado');
  } else if (sub === '/puntos') {
    drop('creado', 'borrado');
  } else if (sub === '/pedidos' || sub === '/productos/papelera') {
    if (['borrado', 'recuperado'].includes(query.get('pedido') ?? '')) drop('pedido');
    if (
      sub === '/productos/papelera' &&
      ['recuperado', 'duplicado'].includes(query.get('punto') ?? '')
    )
      drop('punto');
  } else if (productDetail.test(sub)) {
    drop('venta');
  }
  return clean;
}
