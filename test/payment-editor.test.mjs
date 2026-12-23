import test from 'node:test';
import assert from 'node:assert/strict';
import { renderPayments, parsePayments, paymentEditorCss } from '../src/store-payments.ts';

test('el editor muestra cuatro iconos, deja la tarjeta deshabilitada y conserva la configuración', () => {
  const selected = new URLSearchParams([
    ['payment_present', '1'],
    ['payment_method', 'bizum'],
    ['payment_phone', '612345678'],
    ['payment_method', 'cash'],
    ['payment_cash', '1'],
  ]);
  const result = parsePayments(selected);
  assert.equal(result.error, undefined);
  const html = renderPayments(result.raw);
  assert.equal((html.match(/class="payment-method-icon"/g) ?? []).length, 4);
  assert.equal((html.match(/\bdata-active\b/g) ?? []).length, 2);
  assert.match(html, /value="card" aria-label="Tarjeta" disabled/);
  assert.match(html, /name="payment_phone" maxlength="24" value="612345678"/);
  assert.match(html, /name="payment_cash" value="1" checked/);
  assert.doesNotMatch(html, /Esta web no cobra automáticamente/);
  assert.match(paymentEditorCss, /--n-custom-field/);
  assert.match(paymentEditorCss, /@media\(max-width:550px\)/);
  selected.append('payment_method', 'card');
  assert.match(parsePayments(selected).error, /método de pago no válido/);
});
