import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ManualPaymentPolicy,
  type PaymentDraft,
  type PaymentOption,
} from '../src/domain/manual-payment-policy.ts';
import {
  ReadStorePayments,
  eligiblePayments,
  readPayments,
  selectPayment,
} from '../src/application/store-payment-state.ts';
import { parsePayments, validIban } from '../src/store-payments.ts';

const valid: PaymentDraft = {
  enabled: ['transfer', 'cash', 'bizum'],
  cash: true,
  phone: '+34 612-345-678',
  iban: 'es91 2100 0418 4502 0005 1332',
  bizumNote: '  Referencia  ',
  transferNote: '  Pedido  ',
};
const options: PaymentOption[] = [
  { id: 'bizum', recipient: '+34612345678', instructions: 'Referencia' },
  { id: 'cash', recipient: '', instructions: '' },
  { id: 'transfer', recipient: 'ES9121000418450200051332', instructions: 'Pedido' },
];

test('política manual valida, normaliza y ordena sin depender de HTML, formulario ni D1', () => {
  const result = ManualPaymentPolicy.configure(valid);
  assert.ok('policy' in result);
  assert.deepEqual(result.policy.toSnapshot(), options);
  assert.equal(valid.phone, '+34 612-345-678');
  assert.equal(validIban(options[2].recipient), true);
  assert.equal(validIban('ES9121000418450200051333'), false);
  assert.deepEqual(result.policy.eligible(false), [options[0], options[2]]);
  assert.deepEqual(result.policy.select(true, ['cash']), options[1]);
  assert.equal(result.policy.select(false, ['cash']), undefined);
  assert.equal(result.policy.select(true, ['cash', 'cash']), undefined);
  assert.equal(result.policy.select(true, ['card']), undefined);
  assert.equal(result.policy.select(true, [' cash ']), undefined);
  assert.equal(result.policy.select(true, []), undefined);
});

test('la precedencia de errores no cambia y tarjeta permanece deshabilitada', () => {
  const invalid = { ...valid, cash: false, phone: '', iban: '', transferNote: 'x'.repeat(281) };
  assert.deepEqual(ManualPaymentPolicy.configure({ ...invalid, enabled: ['bizum', 'card'] }), {
    error: 'invalid-method',
  });
  assert.deepEqual(ManualPaymentPolicy.configure({ ...invalid, enabled: ['cash', 'cash'] }), {
    error: 'invalid-method',
  });
  assert.deepEqual(ManualPaymentPolicy.configure({ ...invalid, enabled: [] }), {
    error: 'no-method',
  });
  assert.deepEqual(ManualPaymentPolicy.configure(invalid), { error: 'invalid-phone' });
  assert.deepEqual(ManualPaymentPolicy.configure({ ...invalid, phone: valid.phone }), {
    error: 'invalid-iban',
  });
  assert.deepEqual(
    ManualPaymentPolicy.configure({ ...invalid, phone: valid.phone, iban: valid.iban }),
    {
      error: 'cash-not-confirmed',
    },
  );
  assert.deepEqual(
    ManualPaymentPolicy.configure({ ...invalid, phone: valid.phone, iban: valid.iban, cash: true }),
    { error: 'instructions-too-long' },
  );
  // También cuando la nota excedida corresponde a un método no habilitado.
  assert.deepEqual(
    ManualPaymentPolicy.configure({ ...valid, enabled: ['cash'], bizumNote: 'x'.repeat(281) }),
    {
      error: 'instructions-too-long',
    },
  );
});

test('una configuración vacía, duplicada o mal formada mantiene contrato de formulario y mensaje', () => {
  assert.deepEqual(parsePayments(new URLSearchParams()), { raw: null });
  const form = new URLSearchParams({ payment_present: '1' });
  assert.equal(parsePayments(form).error, 'Activa al menos un método de pago.');
  form.append('payment_method', 'bizum');
  assert.equal(parsePayments(form).error, 'Introduce un número móvil español válido para Bizum.');
  form.append('payment_phone', '612345678');
  form.append('payment_phone', '612345678');
  assert.equal(parsePayments(form).error, 'Hay un método de pago no válido.');
  assert.equal(
    parsePayments(new URLSearchParams({ payment_present: '1', payment_method: 'card' })).error,
    'Hay un método de pago no válido.',
  );
  const successful = new URLSearchParams([
    ['payment_present', '1'],
    ['payment_method', 'transfer'],
    ['payment_method', 'cash'],
    ['payment_method', 'bizum'],
    ['payment_cash', '1'],
    ['payment_phone', valid.phone],
    ['payment_iban', valid.iban],
    ['payment_bizum_note', valid.bizumNote],
    ['payment_transfer_note', valid.transferNote],
  ]);
  assert.equal(parsePayments(successful).raw, JSON.stringify(options));
});

test('el caso de uso mantiene el JSON exacto y no confunde falta de configuración con elección inválida', async () => {
  const raw = JSON.stringify(options, null, 2);
  const calls: string[] = [];
  const read = new ReadStorePayments({
    async readByStore(slug) {
      calls.push(slug);
      return slug === 'noctiva' ? raw : null;
    },
  });
  const state = await read.execute('noctiva');
  assert.deepEqual(calls, ['noctiva']);
  assert.deepEqual(state, { raw, options });
  assert.deepEqual(eligiblePayments(state, false), [options[0], options[2]]);
  assert.deepEqual(selectPayment(state, true, ['cash']), { config: raw, option: options[1] });
  assert.equal(selectPayment(state, false, ['cash']), null);
  assert.equal(selectPayment(state, true, ['cash', 'cash']), null);
  assert.equal(selectPayment(state, true, ['card']), null);
  assert.deepEqual(await read.execute('other'), { raw: null, options: [] });
  assert.equal(selectPayment({ raw: null, options }, true, ['cash']), null);
});

test('configuraciones antiguas no se reescriben y la lectura rechaza opciones inválidas', () => {
  const legacyCash = { ...options[1], extraLegacyProperty: 'conservar' };
  const raw = JSON.stringify([
    null,
    false,
    'cash',
    {},
    { id: 'card', recipient: '', instructions: '' },
    { id: 'cash', recipient: 0, instructions: '' },
    { id: 'bizum', recipient: '123', instructions: '' },
    { id: 'transfer', recipient: 'ES00', instructions: '' },
    legacyCash,
    options[0],
    options[1],
  ]);
  // La consulta de datos conserva orden, duplicados históricos y propiedades originales.
  assert.deepEqual(readPayments(raw), [legacyCash, options[0], options[1]]);
  assert.deepEqual(readPayments('{"id":"cash"}'), []);
  assert.deepEqual(readPayments('{'), []);
  assert.deepEqual(readPayments(null), []);
  const state = { raw, options: readPayments(raw) };
  assert.deepEqual(selectPayment(state, true, ['cash']), { config: raw, option: legacyCash });
});
