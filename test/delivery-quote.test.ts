import test from 'node:test';
import assert from 'node:assert/strict';
import { checkCoverage, distanceKm, shippingFee } from '../src/delivery-quote.ts';
const rules = {
  latitude: 41.15,
  longitude: 1.1,
  shipping_cents: 222,
  free_shipping_cents: 1200,
  minimum_order_cents: 1000,
  lead_hours: 2,
  radius_km: 3,
};
test('el envío es gratis desde el umbral exacto sin contar el envío', () => {
  assert.equal(shippingFee(rules, 1199), 222);
  assert.equal(shippingFee(rules, 1200), 0);
});
test('comprueba distancia sin red y no confunde una aproximación con certeza', async () => {
  assert(distanceKm({ lat: 41.15, lng: 1.1 }, { lat: 41.16, lng: 1.1 }) > 1);
  const mock = (lat: number, type = 'ROOFTOP') =>
    (async () =>
      Response.json({
        status: 'OK',
        results: [{ geometry: { location_type: type, location: { lat, lng: 1.1 } } }],
      })) as typeof fetch;
  assert.equal(await checkCoverage(rules, 'Ficticia 12', 'fixture', mock(41.16)), 'in_range');
  assert.equal(await checkCoverage(rules, 'Ficticia 12', 'fixture', mock(41.3)), 'out_of_range');
  assert.equal(
    await checkCoverage(rules, 'Ficticia 12', 'fixture', mock(41.3, 'APPROXIMATE')),
    'unverified',
  );
  assert.equal(await checkCoverage(rules, 'Ficticia 12', undefined, mock(41.3)), 'unverified');
});
