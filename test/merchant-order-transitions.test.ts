import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OrderDeliveryState } from '../src/domain/order-delivery-state.ts';
import {
  ManageMerchantOrder,
  type MerchantOrderAction,
  type MerchantOrderTransitionRepository,
} from '../src/application/manage-merchant-order.ts';

test('la clasificación de reparto distingue petición pendiente, aceptación, horario y recibos históricos', () => {
  const cases = [
    { raw: 'out_of_range', phase: 'pending-out-of-range', pending: true, accepted: false },
    { raw: 'unverified', phase: 'pending-unverified', pending: true, accepted: false },
    { raw: 'accepted', phase: 'accepted', pending: false, accepted: true },
    { raw: 'confirmed', phase: 'scheduled', pending: false, accepted: false },
    { raw: 'unknown-legacy', phase: 'scheduled', pending: false, accepted: false },
    { raw: '', phase: 'store-confirmation', pending: false, accepted: false },
    { raw: null, phase: 'store-confirmation', pending: false, accepted: false },
  ] as const;
  for (const { raw, phase, pending, accepted } of cases) {
    const status = new OrderDeliveryState(raw);
    assert.equal(status.phase, phase);
    assert.equal(status.requiresAcceptance, pending);
    assert.equal(status.accepted, accepted);
    assert.equal(status.allowsPaymentDetails, !pending);
  }
  assert.equal(OrderDeliveryState.initialStatus('in_range'), 'confirmed');
  assert.equal(OrderDeliveryState.initialStatus('out_of_range'), 'out_of_range');
  assert.equal(OrderDeliveryState.initialStatus('unverified'), 'unverified');
});

const scope = { slug: 'fixture-shop', tokenHash: 'fixture-session', now: 1_000_000 };
const id = 'fixture-order';

function fixture(changed: boolean) {
  const calls: unknown[][] = [];
  const repository: MerchantOrderTransitionRepository = {
    async archived(scope, id) {
      calls.push(['archived', scope, id]);
      return changed ? { id } : null;
    },
    async setTrashed(scope, id, flag) {
      calls.push(['setTrashed', scope, id, flag]);
      return changed;
    },
    async purgeFromMerchant(scope, id) {
      calls.push(['purgeFromMerchant', scope, id]);
      return changed;
    },
    async acceptDelivery(scope, id) {
      calls.push(['acceptDelivery', scope, id]);
      return changed;
    },
  };
  return { calls, manage: new ManageMerchantOrder(repository) };
}

test('cada transición envía una única operación atómica con el alcance de titular intacto', async () => {
  const f = fixture(true);
  for (const action of ['trash', 'restore', 'purge', 'accept-delivery'] as const) {
    assert.deepEqual(await f.manage.execute(scope, id, action), { status: 'changed', action });
  }
  assert.deepEqual(f.calls, [
    ['setTrashed', scope, id, true],
    ['setTrashed', scope, id, false],
    ['purgeFromMerchant', scope, id],
    ['acceptDelivery', scope, id],
  ]);
});

test('una transición no disponible no reintenta, no altera stock ni consulta otro estado', async () => {
  const f = fixture(false);
  for (const action of ['trash', 'restore', 'purge', 'accept-delivery'] as const) {
    assert.deepEqual(await f.manage.execute(scope, id, action), { status: 'unavailable' });
  }
  assert.deepEqual(f.calls, [
    ['setTrashed', scope, id, true],
    ['setTrashed', scope, id, false],
    ['purgeFromMerchant', scope, id],
    ['acceptDelivery', scope, id],
  ]);
});

test('la página de confirmación de purga consulta solo el estado archivado; no escribe', async () => {
  for (const available of [true, false]) {
    const f = fixture(available);
    assert.equal(await f.manage.canPurge(scope, id), available);
    assert.deepEqual(f.calls, [['archived', scope, id]]);
  }
});

test('no convierte excepciones de infraestructura en éxito ni en otra transición', async () => {
  const error = new Error('infrastructure fixture');
  const repository: MerchantOrderTransitionRepository = {
    async archived() {
      throw error;
    },
    async setTrashed() {
      throw error;
    },
    async purgeFromMerchant() {
      throw error;
    },
    async acceptDelivery() {
      throw error;
    },
  };
  const manage = new ManageMerchantOrder(repository);
  await assert.rejects(manage.canPurge(scope, id), error);
  const actions: MerchantOrderAction[] = ['trash', 'restore', 'purge', 'accept-delivery'];
  for (const action of actions) await assert.rejects(manage.execute(scope, id, action), error);
});
