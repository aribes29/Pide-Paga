import { test } from 'node:test';
import assert from 'node:assert/strict';
import { observeRequest, routeLabel } from '../src/request-log.ts';

test('normaliza la ruta y no guarda identificadores ni rutas desconocidas', () => {
  assert.equal(routeLabel('/tiendas/noctiva'), '/tiendas/:slug');
  assert.equal(
    routeLabel('/tiendas/noctiva/productos/abc/quitar-stock'),
    '/tiendas/:slug/productos/:id/quitar-stock',
  );
  assert.equal(routeLabel('/tiendas/noctiva/extras/_lino'), '/tiendas/:slug/extras/:id');
  assert.equal(routeLabel('/tiendas/noctiva/extras/_lino/foto'), '/tiendas/:slug/extras/:id/foto');
  assert.equal(routeLabel('/tiendas/noctiva/noche.webp'), 'asset');
  assert.equal(routeLabel('/usuario/privado'), 'other');
});

test('registra latencia y estado sin copiar datos de la solicitud o respuesta', async (t) => {
  const logger = t.mock.method(console, 'info', () => {});
  const times = [10, 52.3];
  const req = new Request('https://example.test/auth/google/callback?code=private', {
    headers: { Cookie: 'session=private', Authorization: 'Bearer private' },
  });
  const result = Response.redirect('https://example.test/mis-tiendas');
  assert.equal(
    await observeRequest(
      req,
      async () => result,
      () => new Response(null, { status: 500 }),
      () => times.shift()!,
    ),
    result,
  );
  assert.deepEqual(logger.mock.calls[0]?.arguments, [
    {
      event: 'pide-paga.request',
      route: '/auth/google/callback',
      method: 'GET',
      status: 302,
      durationMs: 42,
      outcome: 'ok',
    },
  ]);
});

test('registra un fallo interno sin incluir el mensaje de la excepción', async (t) => {
  const logger = t.mock.method(console, 'error', () => {});
  const result = await observeRequest(
    new Request('https://example.test/password-secret'),
    async () => {
      throw new Error('password-secret');
    },
    () => new Response(null, { status: 500 }),
    () => 10,
  );
  assert.equal(result.status, 500);
  assert.deepEqual(logger.mock.calls[0]?.arguments, [
    {
      event: 'pide-paga.request',
      route: 'other',
      method: 'GET',
      status: 500,
      durationMs: 0,
      outcome: 'unhandled',
    },
  ]);
});
