import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DeliveryCheckout,
  cartSubtotal,
  type PricedCartLine,
} from '../src/domain/delivery-checkout.ts';
import type { Coverage, DeliveryRules } from '../src/domain/delivery-policy.ts';

const sample: DeliveryRules = {
  shipping_cents: 222,
  free_shipping_cents: 1200,
  minimum_order_cents: 1000,
  lead_hours: 2,
  radius_km: 3,
  latitude: 41.15,
  longitude: 1.1,
};

type Request = Parameters<typeof DeliveryCheckout.validateCartQuote>[0];

const line = (units: number, price: number, available = true): PricedCartLine => ({
  units,
  price_cents: price,
  available,
});

function prepare(overrides: Partial<Request> = {}) {
  return DeliveryCheckout.validateCartQuote({
    cart: [line(2, 500)],
    rules: sample,
    submittedSubtotal: 1000,
    submittedShipping: '222',
    now: 1_000_000,
    ...overrides,
  });
}

test('recalcula el subtotal sin el envío y no permite confirmar líneas agotadas', () => {
  const available = [line(2, 450), line(1, 200)];

  assert.equal(cartSubtotal(available), 1100);
  assert.equal(cartSubtotal([...available, line(1, 999, false)]), 1100);
  assert.deepEqual(prepare({ submittedSubtotal: 999 }), { error: { reason: 'cart-changed' } });
  assert.deepEqual(prepare({ cart: [], submittedSubtotal: 0 }), {
    error: { reason: 'cart-changed' },
  });
  assert.deepEqual(
    prepare({ cart: [...available, line(1, 999, false)], submittedSubtotal: 1100 }),
    { error: { reason: 'cart-changed' } },
  );
});

test('la precedencia sigue siendo carrito, mínimo y tarifa; el envío no cuenta para el mínimo', () => {
  const invalid = {
    cart: [line(1, 999)],
    submittedShipping: '999',
  };

  assert.deepEqual(prepare({ ...invalid, submittedSubtotal: 1000 }), {
    error: { reason: 'cart-changed' },
  });
  assert.deepEqual(prepare({ ...invalid, submittedSubtotal: 999 }), {
    error: { reason: 'below-minimum', minimumCents: 1000 },
  });
  assert.deepEqual(prepare({ submittedShipping: '999' }), {
    error: { reason: 'shipping-changed' },
  });

  const exact = prepare();

  assert.ok('checkout' in exact);
  assert.equal(exact.checkout.subtotal, 1000);
  assert.equal(exact.checkout.complete('unverified').fee, 222);
});

test('la tarifa gratis empieza exactamente en su umbral y mantiene el contrato de céntimos', () => {
  const paid = prepare({ cart: [line(1, 1199)], submittedSubtotal: 1199 });
  assert.ok('checkout' in paid);
  assert.equal(paid.checkout.complete('in_range').fee, 222);

  const free = prepare({
    cart: [line(1, 1200)],
    submittedSubtotal: 1200,
    submittedShipping: '0',
  });

  assert.ok('checkout' in free);
  assert.equal(free.checkout.complete('in_range').fee, 0);

  assert.deepEqual(prepare({ submittedShipping: '0222' }), {
    error: { reason: 'shipping-changed' },
  });
  assert.deepEqual(prepare({ submittedShipping: '222.0' }), {
    error: { reason: 'shipping-changed' },
  });

  for (const threshold of [null, 0, -1]) {
    const noDiscount = prepare({
      rules: { ...sample, free_shipping_cents: threshold },
      cart: [line(1, 2000)],
      submittedSubtotal: 2000,
    });

    assert.ok('checkout' in noDiscount);
    assert.equal(noDiscount.checkout.complete('out_of_range').fee, 222);
  }
});

test('el presupuesto conserva la configuración y el momento calculados antes de geolocalizar', () => {
  const rules = { ...sample };
  const entry = { ...line(2, 500) };
  const cart = [entry];
  const result = prepare({ rules, cart });

  assert.ok('checkout' in result);
  rules.shipping_cents = 999;
  rules.lead_hours = 10;
  entry.price_cents = 999;

  for (const coverage of ['in_range', 'out_of_range', 'unverified'] as const) {
    const quote = result.checkout.complete(coverage);

    assert.deepEqual(quote, {
      rules: sample,
      fee: 222,
      readyAt: 8_200_000,
      coverage,
    });
    quote.rules.shipping_cents = 123;
  }

  assert.equal(result.checkout.subtotal, 1000);
  assert.throws(() => Reflect.construct(DeliveryCheckout, [Symbol()]), TypeError);
});

test('paridad con las comprobaciones anteriores del checkout en una matriz de escenarios', () => {
  const old = (request: Request, coverage: Coverage) => {
    const { cart, rules, submittedSubtotal, submittedShipping, now } = request;
    const subtotal = cart.reduce(
      (sum, row) => sum + (row.available ? row.units * row.price_cents : 0),
      0,
    );

    if (subtotal !== submittedSubtotal || !cart.length || cart.some((row) => !row.available)) {
      return { error: { reason: 'cart-changed' } };
    }
    if (subtotal < rules.minimum_order_cents) {
      return { error: { reason: 'below-minimum', minimumCents: rules.minimum_order_cents } };
    }

    const fee =
      rules.free_shipping_cents !== null &&
      rules.free_shipping_cents > 0 &&
      subtotal >= rules.free_shipping_cents
        ? 0
        : rules.shipping_cents;

    if (submittedShipping !== String(fee)) {
      return { error: { reason: 'shipping-changed' } };
    }

    return { rules, fee, readyAt: now + rules.lead_hours * 3600000, coverage };
  };
  const cases = [[], [line(1, 999)], [line(2, 500)], [line(1, 1200)], [line(1, 1000, false)]];
  let checked = 0;

  for (const cart of cases) {
    for (const submittedSubtotal of [0, 999, 1000, 1200]) {
      for (const free_shipping_cents of [null, 0, 1000, 1200]) {
        for (const submittedShipping of ['0', '00', '222', '0222']) {
          for (const coverage of ['in_range', 'out_of_range', 'unverified'] as const) {
            const request = {
              cart,
              rules: { ...sample, free_shipping_cents },
              submittedSubtotal,
              submittedShipping,
              now: 1_000_000,
            };
            const result = DeliveryCheckout.validateCartQuote(request);
            const actual = 'error' in result ? result : result.checkout.complete(coverage);

            assert.deepEqual(actual, old(request, coverage));
            checked++;
          }
        }
      }
    }
  }

  assert.equal(checked, 960);
});
