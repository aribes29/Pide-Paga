import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ConfirmCustomerOrder,
  type ConfirmOrderInput,
  type ConfirmOrderPorts,
  type PlaceOrder,
} from '../src/application/confirm-order.ts';
import type { DeliveryRules } from '../src/domain/delivery-policy.ts';

const pickup = {
  id: '00000000-0000-4000-8000-000000000001',
  kind: 'pickup' as const,
  label: 'Punto A',
};
const table = {
  id: '00000000-0000-4000-8000-000000000002',
  kind: 'table' as const,
  label: 'Mesa 2',
};
type Point = typeof pickup | typeof table;
const cash = { id: 'cash' as const, recipient: '', instructions: '' };
const payments = { raw: JSON.stringify([cash], null, 2), options: [cash] };
const rules: DeliveryRules = {
  shipping_cents: 222,
  free_shipping_cents: 1200,
  minimum_order_cents: 1000,
  lead_hours: 2,
  radius_km: 3,
  latitude: 41.15,
  longitude: 1.1,
};
const input: ConfirmOrderInput<Point> = {
  session: 'fixture-session',
  slug: 'noctiva',
  now: 1_000_000,
  id: 'test-order',
  total: 1000,
  point: null,
  chosen: 'domicilio',
  address: '  Reus  ',
  shipping: '222',
  paymentValues: ['cash'],
  pickupAvailable: true,
  rules,
  payments,
};

function fixture(overrides: Partial<ConfirmOrderPorts<Point>> = {}) {
  const calls: string[] = [];
  let placed: PlaceOrder | undefined;
  const ports: ConfirmOrderPorts<Point> = {
    async receipt() {
      calls.push('receipt');
      return null;
    },
    async account() {
      calls.push('account');
      return { google_subject: 'fixture-owner' };
    },
    async consume(action) {
      calls.push(action);
      return { allowed: true };
    },
    async publicPoint() {
      calls.push('point');
      return pickup;
    },
    async cart() {
      calls.push('cart');
      return [{ units: 2, price_cents: 500, available: true }];
    },
    hasGeocoder() {
      calls.push('has-geocoder');
      return true;
    },
    async coverage(_rules, address) {
      calls.push('coverage:' + address);
      return 'in_range';
    },
    async place(command) {
      calls.push('place');
      placed = command;
      return { id: command.id };
    },
    async paymentState() {
      calls.push('payment-state');
      return payments;
    },
    async homeDeliveryAvailable() {
      calls.push('home-available');
      return true;
    },
    ...overrides,
  };
  return {
    calls,
    execute: (changes: Partial<ConfirmOrderInput<Point>> = {}) =>
      new ConfirmCustomerOrder(ports).execute({ ...input, ...changes }),
    get placed() {
      return placed;
    },
  };
}

test('reintento idempotente antes de sesión/cuota y sin consultar carrito ni reescribir', async () => {
  const f = fixture({
    async receipt() {
      return { id: 'already-confirmed' };
    },
  });
  assert.deepEqual(await f.execute({ point: table }), {
    status: 'confirmed',
    orderId: 'already-confirmed',
    point: table,
  });
  assert.deepEqual(f.calls, []);
  assert.equal(f.placed, undefined);
});

test('la sesión y cuota bloquean antes de validar dirección/punto', async () => {
  const noSession = fixture({
    async account() {
      return null;
    },
  });
  assert.deepEqual(await noSession.execute({ address: '' }), { status: 'unauthorized' });
  assert.deepEqual(noSession.calls, ['receipt']);
  const denied = { allowed: false, status: 429, seconds: 5, message: 'Espera' } as const;
  const limited = fixture({
    async consume() {
      return denied;
    },
  });
  assert.deepEqual(await limited.execute({ point: pickup, address: '' }), {
    status: 'limited',
    limit: denied,
    point: pickup,
  });
  assert.deepEqual(limited.calls, ['receipt', 'account']);
});

test('precedencia de entrega, pago, carrito, mínimo y tarifa, sin geocodificar ni escribir', async () => {
  const scenarios = [
    {
      changes: { rules: null, address: '', paymentValues: ['card'] },
      reason: 'home-unavailable',
      address: '',
    },
    { changes: { address: '  ', paymentValues: ['card'] }, reason: 'address-empty', address: '' },
    {
      changes: { address: 'a\x01b', paymentValues: ['card'] },
      reason: 'address-invalid',
      address: 'a\x01b',
    },
    { changes: { address: 'x'.repeat(241) }, reason: 'address-invalid', address: 'x'.repeat(240) },
    { changes: { chosen: 'invalid' }, reason: 'point-unavailable', address: undefined },
    { changes: { chosen: null }, reason: 'point-required', address: undefined },
    {
      changes: { paymentValues: ['card'], total: 999 },
      reason: 'payment-unavailable',
      address: 'Reus',
    },
    { changes: { total: 999, shipping: 'invalid' }, reason: 'cart-changed', address: 'Reus' },
    {
      changes: { rules: { ...rules, minimum_order_cents: 1001 }, shipping: 'invalid' },
      reason: 'below-minimum',
      address: 'Reus',
    },
    { changes: { shipping: '0222' }, reason: 'shipping-changed', address: 'Reus' },
  ] as const;
  for (const { changes, reason, address } of scenarios) {
    const f = fixture();
    const result = await f.execute(changes);
    assert.ok(result.status === 'rejected');
    assert.equal(result.problem.reason, reason);
    assert.equal(result.homeAddress, address);
    assert.ok(!f.calls.includes('has-geocoder'));
    assert.equal(f.placed, undefined);
  }
});

test('mesa no acepta efectivo ni cambio a punto concertado; recogida acepta efectivo sin mapa', async () => {
  const f = fixture();
  const change = await f.execute({ point: table, chosen: pickup.id, rules: null });
  assert.ok(change.status === 'rejected');
  assert.equal(change.problem.reason, 'point-unavailable');
  assert.equal(change.point, table);
  const t = await f.execute({ point: table, chosen: null, rules: null });
  assert.ok(t.status === 'rejected');
  assert.equal(t.problem.reason, 'payment-unavailable');
  const p = await f.execute({ point: null, chosen: pickup.id });
  assert.deepEqual(p, { status: 'confirmed', orderId: input.id, point: pickup });
  assert.equal(f.placed?.pointId, pickup.id);
  assert.equal(f.placed?.homeAddress, null);
  assert.equal(f.placed?.quote, null);
  assert.deepEqual(f.placed?.payment, { config: payments.raw, option: cash });
  assert.ok(!f.calls.includes('cart'));
});

test('la cuota geográfica se consume solo tras presupuesto; rechazo conserva punto actualizado', async () => {
  const limiter = { allowed: false, status: 503, seconds: 10, message: 'Error cuota' } as const;
  const actions: string[] = [];
  const f = fixture({
    async consume(action) {
      actions.push(action);
      return action === 'checkout' ? { allowed: true } : limiter;
    },
  });
  assert.deepEqual(await f.execute({ point: pickup }), {
    status: 'limited',
    limit: limiter,
    point: null,
  });
  assert.deepEqual(actions, ['checkout', 'delivery-geocode']);
  assert.deepEqual(f.calls, ['receipt', 'account', 'cart', 'has-geocoder']);
  assert.equal(f.placed, undefined);
});

test('preserva snapshot exacto y los argumentos de la escritura atómica', async () => {
  const f = fixture();
  assert.deepEqual(await f.execute({ point: pickup }), {
    status: 'confirmed',
    orderId: input.id,
    point: null,
  });
  assert.deepEqual(f.calls, [
    'receipt',
    'account',
    'checkout',
    'cart',
    'has-geocoder',
    'delivery-geocode',
    'coverage:Reus',
    'place',
  ]);
  assert.deepEqual(f.placed, {
    session: input.session,
    slug: input.slug,
    now: input.now,
    id: input.id,
    total: input.total,
    pointId: null,
    homeAddress: 'Reus',
    payment: { config: payments.raw, option: cash },
    quote: { rules, fee: 222, readyAt: 8_200_000, coverage: 'in_range' },
  });
  const unverified = fixture({
    hasGeocoder() {
      return false;
    },
    async coverage() {
      return 'unverified';
    },
  });
  assert.equal((await unverified.execute()).status, 'confirmed');
  assert.ok(!unverified.calls.includes('delivery-geocode'));
  assert.equal(unverified.placed?.quote?.coverage, 'unverified');
});

test('si la escritura no confirma, diagnostica cambio de pagos antes de reparto/punto/stock', async () => {
  const failPlace = async () => null;
  const changed = fixture({
    place: failPlace,
    async paymentState() {
      return { raw: '[]', options: [] };
    },
  });
  const a = await changed.execute();
  assert.ok(a.status === 'rejected');
  assert.equal(a.problem.reason, 'payment-changed');
  assert.ok(!changed.calls.includes('home-available'));

  const disabled = fixture({
    place: failPlace,
    async homeDeliveryAvailable() {
      return false;
    },
  });
  const b = await disabled.execute();
  assert.ok(b.status === 'rejected');
  assert.equal(b.problem.reason, 'home-disabled');
  assert.ok(disabled.calls.includes('payment-state'));

  const out = fixture({
    place: failPlace,
    async publicPoint() {
      return null;
    },
  });
  const c = await out.execute({ point: pickup, chosen: null });
  assert.ok(c.status === 'rejected');
  assert.equal(c.problem.reason, 'point-disabled');

  const stock = fixture({ place: failPlace });
  const d = await stock.execute();
  assert.ok(d.status === 'rejected');
  assert.equal(d.problem.reason, 'stock-or-cart-changed');
  assert.deepEqual(stock.calls.slice(-2), ['payment-state', 'home-available']);
});

test('para llevar usa el punto esperado y exige la misma configuración al confirmar atómicamente', async () => {
  const f = fixture();
  const order = await f.execute({
    chosen: 'para-llevar',
    takeawayPointId: pickup.id,
    expectedTakeawayPointId: pickup.id,
  });
  assert.deepEqual(order, { status: 'confirmed', orderId: input.id, point: pickup });
  assert.equal(f.placed?.pointId, pickup.id);
  assert.equal(f.placed?.requireTakeaway, true);
  assert.equal(f.placed?.quote, null);
  assert.deepEqual(f.placed?.payment, { config: payments.raw, option: cash });
  for (const changes of [
    { expectedTakeawayPointId: null },
    { expectedTakeawayPointId: table.id },
    { point: table },
  ]) {
    const stale = fixture();
    const result = await stale.execute({
      chosen: 'para-llevar',
      takeawayPointId: pickup.id,
      expectedTakeawayPointId: pickup.id,
      ...changes,
    });
    assert.equal(result.status, 'rejected');
    if (result.status === 'rejected') assert.equal(result.problem.reason, 'point-unavailable');
    assert.equal(stale.placed, undefined);
  }
  const qr = fixture();
  await qr.execute({ point: pickup, chosen: null, takeawayPointId: pickup.id, viaPickupQr: true });
  assert.equal(qr.placed?.requireTakeaway, true);
  assert.equal(qr.placed?.viaPickupQr, undefined);
  const existing = fixture();
  await existing.execute({ point: pickup, chosen: null, viaPickupQr: true });
  assert.equal(existing.placed?.viaPickupQr, true);
  assert.equal(existing.placed?.requireTakeaway, undefined);
});
