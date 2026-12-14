export function shopActions(base:string,owner:boolean):string {
  const trash=owner?`<a class="shop-trash" href="${base}/productos/papelera"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true" focusable="false"><path d="M3 6h18M9 6V3h6v3m4 0-1 14H6L5 6m5 4v6m4-6v6"/></svg>Papelera</a>`:'';
  return `<footer class="shop-actions" aria-label="Acciones de la tienda"><a class="shop-return" href="/mis-tiendas"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true" focusable="false"><path d="M20 12H4m7-7-7 7 7 7"/></svg>Volver a Mis tiendas</a><form class="shop-logout" action="/auth/google/salir" method="post"><button type="submit">Cerrar sesión de tienda</button></form>${trash}</footer>`;
}

