const routes = new Set([
  '/',
  '/auth/google',
  '/auth/google/callback',
  '/auth/google/salir',
  '/mis-tiendas',
  '/mis-tiendas/nueva',
  '/mis-tiendas/pide-paga',
  '/mis-tiendas/nueva/importar/analizar',
  '/mis-tiendas/nueva/importar/publicar',
  '/comprar',
  '/cliente/salir',
  '/api/session',
  '/api/login',
  '/api/logout',
  '/api/activity',
  '/api/forget',
]);
const assets = new Set([
  '/vigilancia-sesion.js',
  '/apariencia-plataforma.css',
  '/administracion-plataforma.js',
  '/avisos.css',
  '/avisos.js',
  '/demo.css',
  '/demo.js',
  '/carta-cliente.css',
  '/panel-tienda.css',
  '/puntos-entrega.css',
  '/puntos-entrega.js',
  '/espacio-dinamico.js',
  '/carta-cliente.js',
  '/pedidos-en-directo.js',
  '/comercio-productos.css',
  '/comercio-productos.js',
  '/tiendas/noctiva/portada.css',
  '/tiendas/noctiva/portada.js',
  '/tiendas/noctiva/dia.webp',
  '/tiendas/noctiva/noche.webp',
]);

// Only known labels leave this function, never the URL, shop slug, query or headers.
export function routeLabel(path: string): string {
  if (routes.has(path)) return path;
  if (assets.has(path)) return 'asset';
  const pointRoute =
    /^\/tiendas\/[a-z0-9-]+\/puntos(?:\/[0-9a-f-]+\/(qr|qr-png|cartel|borrar|recuperar|eliminar))?$/.exec(
      path,
    );
  if (pointRoute) return '/tiendas/:slug/puntos' + (pointRoute[1] ? '/:id/' + pointRoute[1] : '');
  if (/^\/comprar\/noctiva\/(portada\.(js|css)|(dia|noche)\.webp)$/.test(path)) return 'asset';
  if (/^\/comprar\/[a-z0-9-]+\/realizar-pedido$/.test(path))
    return '/comprar/:slug/realizar-pedido';
  if (/^\/tiendas\/[a-z0-9-]+\/pedidos\/estado$/.test(path)) return '/tiendas/:slug/pedidos/estado';
  const merchantOrder =
    /^\/tiendas\/[a-z0-9-]+\/pedidos(\/[0-9a-f-]+)?(?:\/(borrar|recuperar))?$/.exec(path);
  if (merchantOrder)
    return (
      '/tiendas/:slug/pedidos' +
      (merchantOrder[1] ? '/:id' : '') +
      (merchantOrder[2] ? '/' + merchantOrder[2] : '')
    );
  const customerProduct =
    /^\/comprar\/[a-z0-9-]+\/productos\/[0-9a-f-]+(?:\/(foto|anadir|quitar))?$/.exec(path);
  if (customerProduct)
    return '/comprar/:slug/productos/:id' + (customerProduct[1] ? '/' + customerProduct[1] : '');
  if (/^\/tiendas\/[a-z0-9-]+\/traducciones$/.test(path)) return '/tiendas/:slug/traducciones';
  const extraRoute =
    /^\/tiendas\/[a-z0-9-]+\/extras(?:\/(nuevo|_[a-z0-9_-]+)(?:\/(foto|eliminar|traducciones))?)?$/.exec(
      path,
    );
  if (extraRoute)
    return (
      '/tiendas/:slug/extras' +
      (extraRoute[1] === 'nuevo' ? '/nuevo' : extraRoute[1] ? '/:id' : '') +
      (extraRoute[2] ? '/' + extraRoute[2] : '')
    );
  if (/^\/comprar\/[a-z0-9-]+$/.test(path)) return '/comprar/:slug';
  const shopProductList = /^\/tiendas\/[a-z0-9-]+\/productos\/(nuevo|papelera)$/.exec(path);
  if (shopProductList) return '/tiendas/:slug/productos/' + shopProductList[1];
  const shopProductAction =
    /^\/tiendas\/[a-z0-9-]+\/productos\/[0-9a-f-]+\/(editar|traducciones|borrar|recuperar|eliminar|stock|quitar-stock|poner-a-la-venta|retirar-de-la-venta)$/.exec(
      path,
    );
  if (shopProductAction) return '/tiendas/:slug/productos/:id/' + shopProductAction[1];
  if (/^\/tiendas\/[a-z0-9-]+\/productos\/[0-9a-f-]+\/foto$/.test(path))
    return '/tiendas/:slug/productos/:id/foto';
  if (/^\/tiendas\/[a-z0-9-]+\/productos\/[0-9a-f-]+$/.test(path))
    return '/tiendas/:slug/productos/:id';
  if (/^\/tiendas\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path)) return '/tiendas/:slug';
  return 'other';
}

export type RequestObservation = { route: string; status: number; durationMs: number };

export async function observeRequest(
  request: Request,
  handle: () => Promise<Response>,
  fallback: () => Response,
  clock = () => performance.now(),
  collect?: (event: RequestObservation) => void,
): Promise<Response> {
  const started = clock();
  const route = routeLabel(new URL(request.url).pathname);
  let failed = false;
  let response: Response;
  try {
    response = await handle();
  } catch {
    failed = true;
    response = fallback();
  }
  if ((route !== 'asset' && route !== 'other') || response.status >= 500) {
    const event = {
      event: 'pide-paga.request',
      route,
      method: request.method === 'GET' || request.method === 'POST' ? request.method : 'OTHER',
      status: response.status,
      durationMs: Math.max(0, Math.round(clock() - started)),
      outcome: failed
        ? 'unhandled'
        : response.status >= 500
          ? 'server_error'
          : response.status >= 400
            ? 'rejected'
            : 'ok',
    };
    collect?.({ route: event.route, status: event.status, durationMs: event.durationMs });
    if (response.status >= 500) console.error(event);
    else if (response.status >= 400) console.warn(event);
    else console.info(event);
  }
  return response;
}
