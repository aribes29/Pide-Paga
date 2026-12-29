import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePayments, readPayments, renderPayments } from '../src/store-payments.ts';
import { paymentCount, paymentSummary } from '../src/settings-payment-copy.ts';

test('la vista agrupada de pagos distingue métodos manuales, online no disponible y efectivo', () => {
  const html = renderPayments(null);
  assert.match(html, /Pago previo o por cuenta propia/);
  assert.match(html, /Pago online/);
  assert.match(html, /Pago al entregar/);
  assert.match(html, /value="card" aria-label="Tarjeta" disabled/);
  assert.doesNotMatch(html, /data-payment-fields="bizum" hidden/);
  assert.match(html, /data-payment-preview-method="bizum" hidden/);
  assert.match(html, /data-payment-preview-method="cash" hidden/);
  assert.match(html, /data-payment-preview-method="transfer" hidden/);
  assert.match(html, /data-payment-preview-empty>/);
  assert.doesNotMatch(html, /data-payment-preview-method="card"/);
  assert.doesNotMatch(html, /24,50|Pagar ahora|Número verificado/);
});

test('previsualización y resumen siguen el orden canónico sin cambiar el contrato ni exponer datos del receptor', () => {
  const result = parsePayments(
    new URLSearchParams([
      ['payment_present', '1'],
      ['payment_method', 'transfer'],
      ['payment_iban', 'ES7620770024003102575766'],
      ['payment_method', 'cash'],
      ['payment_cash', '1'],
      ['payment_method', 'bizum'],
      ['payment_phone', '+34 612 345 678'],
    ]),
  );
  assert.equal(result.error, undefined);
  assert.deepEqual(
    readPayments(result.raw).map((option) => option.id),
    ['bizum', 'cash', 'transfer'],
  );
  const html = renderPayments(result.raw);
  const preview = html.split('<section class="payment-checkout-preview"')[1];
  assert.match(
    preview,
    /data-payment-preview-method="bizum"[\s\S]*data-payment-preview-method="cash"[\s\S]*data-payment-preview-method="transfer"/,
  );
  assert.doesNotMatch(preview, /hidden[^>]*><span class="payment-preview-radio"/);
  assert.doesNotMatch(preview, /612345678|ES7620770024003102575766/);
  assert.match(preview, /efectivo depende del tipo de entrega/);
  const ids = new Set(['transfer', 'bizum', 'card', 'cash']);
  assert.deepEqual(paymentSummary(ids), {
    es: 'Bizum · Efectivo al entregar · Transferencia',
    ca: 'Bizum · Efectiu en lliurar · Transferència',
    en: 'Bizum · Cash on delivery · Bank transfer',
    fr: 'Bizum · Espèces à la livraison · Virement bancaire',
    de: 'Bizum · Barzahlung bei Lieferung · Überweisung',
    nl: 'Bizum · Contant bij levering · Bankoverschrijving',
  });
  assert.equal(paymentCount(0).es, '0 activos');
  assert.equal(paymentCount(1).fr, '1 actif');
  assert.equal(paymentCount(2).nl, '2 actief');
});

test('un Bizum no válido conserva su entrada y queda fuera de métodos preparados', () => {
  const result = parsePayments(
    new URLSearchParams([
      ['payment_present', '1'],
      ['payment_method', 'bizum'],
      ['payment_phone', '123'],
    ]),
  );
  assert.equal(result.field?.name, 'payment_phone');
  const html = renderPayments(result.raw, result.draft);
  assert.match(html, /data-payment-fields="bizum">/);
  assert.match(html, /name="payment_phone" maxlength="24" value="123"/);
  assert.match(html, /Falta configurar/);
  assert.match(html, /data-payment-preview-method="bizum" hidden/);
});
