import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanWorkspaceHistory } from '../src/workspace-history.ts';

const origin = 'https://pide-paga.example';
const id = '11111111-1111-4111-8111-111111111111';
const clean = (path: string, from?: string, pop = false) => {
  const raw = new URL(origin + path);
  const next = cleanWorkspaceHistory(raw, from ? new URL(origin + from) : undefined, pop);
  assert.equal(raw.href, origin + path);
  return next.pathname + next.search + next.hash;
};

test('el historial de compra elimina avisos y conserva los filtros y el QR', () => {
  const base = '/comprar/noctiva';
  const params = 'punto=' + id + '&pagina=2&categoria=Fruta';
  assert.equal(
    clean(base + '?' + params + '&pedido=' + id + '&anadido=1&quitado=1#customer-products'),
    base + '?' + params + '#customer-products',
  );
  assert.equal(clean(base + '?ver=pedido&' + params), base + '?ver=pedido&' + params);
  assert.equal(
    clean(base + '?ver=pedido&' + params + '&pedido=' + id, base + '/productos/' + id, true),
    base + '?' + params,
  );
  assert.equal(
    clean(base + '?ver=pedido&' + params, '/comprar/otra/productos/' + id, true),
    base + '?ver=pedido&' + params,
  );
});

test('en tienda no se restauran avisos de acciones, pero sí la pestaña y la página', () => {
  const base = '/tiendas/noctiva';
  assert.equal(clean(base + '?vista=ajustes&guardado=1'), base + '?vista=ajustes');
  assert.equal(
    clean(base + '?pagina=2&existencias=guardadas&producto=' + id + '#existencias-' + id),
    base + '?pagina=2#existencias-' + id,
  );
  assert.equal(clean(base + '?pagina=2&actualizado=1&stock=1'), base + '?pagina=2');
  assert.equal(
    clean(base + '/productos/' + id + '?venta=retirada#stock-heading'),
    base + '/productos/' + id + '#stock-heading',
  );
  assert.equal(clean(base + '/extras?guardado=1'), base + '/extras');
  assert.equal(clean(base + '/puntos?vista=nuevo&creado=' + id), base + '/puntos?vista=nuevo');
  assert.equal(clean(base + '/puntos?borrado=1'), base + '/puntos');
  assert.equal(clean(base + '/pedidos?pagina=2&pedido=borrado'), base + '/pedidos?pagina=2');
  assert.equal(
    clean(base + '/productos/papelera?pagina=2&pagina-puntos=3&punto=recuperado&pedido=recuperado'),
    base + '/productos/papelera?pagina=2&pagina-puntos=3',
  );
  assert.equal(clean(base + '/pedidos/' + id), base + '/pedidos/' + id);
  assert.equal(
    clean(base + '/puntos/' + id + '/qr-png?descargar=1'),
    base + '/puntos/' + id + '/qr-png?descargar=1',
  );
  assert.equal(
    clean('/auth/google/callback?state=123&code=abc'),
    '/auth/google/callback?state=123&code=abc',
  );
});
