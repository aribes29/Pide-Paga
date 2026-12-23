import test from 'node:test';
import assert from 'node:assert/strict';
import { DeliveryPolicy, distanceKm, type DeliveryRules } from '../src/domain/delivery-policy.ts';
import { CheckDeliveryCoverage } from '../src/application/delivery-coverage.ts';
import { GoogleDeliveryGeocoder } from '../src/adapters/google-delivery-geocoder.ts';
import { D1DeliveryRulesRepository } from '../src/adapters/d1-delivery-rules.ts';
import { checkCoverage, hasGeocoder } from '../src/delivery-quote.ts';
import type { Database } from '../src/d1.ts';

const sample: DeliveryRules = {
  shipping_cents: 222,
  free_shipping_cents: 1200,
  minimum_order_cents: 1000,
  lead_hours: 2,
  radius_km: 3,
  latitude: 41.15,
  longitude: 1.1,
};

test('la política encapsula su configuración y mantiene el umbral exacto', () => {
  const input = { ...sample };
  const policy = new DeliveryPolicy(input);
  input.shipping_cents = 999;
  input.free_shipping_cents = 1;
  input.radius_km = 50;

  assert.equal(policy.shippingFee(1199), 222);
  assert.equal(policy.shippingFee(1200), 0);
  assert.equal(policy.coverageAt({ lat: 41.3, lng: 1.1 }), 'out_of_range');

  for (const threshold of [null, 0, -1]) {
    const noDiscount = new DeliveryPolicy({ ...sample, free_shipping_cents: threshold });
    assert.equal(noDiscount.shippingFee(10_000), 222);
  }
});

test('la cobertura de dominio respeta el radio y distingue coordenadas inválidas', () => {
  const origin = { lat: 41.15, lng: 1.1 };
  const point = { lat: 41.16, lng: 1.1 };
  const radius = distanceKm(origin, point);
  const policy = new DeliveryPolicy({ ...sample, radius_km: radius });

  assert.equal(policy.coverageAt(point), 'in_range');
  assert.equal(policy.coverageAt(null), 'unverified');
  assert.equal(policy.coverageAt({ lat: 91, lng: 1.1 }), 'unverified');
  assert.equal(policy.coverageAt({ lat: 41.15, lng: NaN }), 'unverified');
  assert.equal(new DeliveryPolicy({ ...sample, latitude: null }).hasOrigin, false);
  assert.equal(new DeliveryPolicy({ ...sample, longitude: 181 }).coverageAt(point), 'unverified');
});

test('el caso de uso utiliza el puerto inyectado sin conocer Google y evita consultas innecesarias', async () => {
  let calls = 0;
  let receivedAddress = '';
  const useCase = new CheckDeliveryCoverage({
    async locate(address) {
      calls++;
      receivedAddress = address;
      return { lat: 41.16, lng: 1.1 };
    },
  });
  const policy = new DeliveryPolicy(sample);

  assert.equal(
    await useCase.execute(new DeliveryPolicy({ ...sample, latitude: null }), 'Prueba'),
    'unverified',
  );
  assert.equal(calls, 0);
  assert.equal(await new CheckDeliveryCoverage().execute(policy, 'Prueba'), 'unverified');
  assert.equal(await useCase.execute(policy, 'Prueba'), 'in_range');
  assert.equal(calls, 1);
  assert.equal(receivedAddress, 'Prueba');
});

test('fallos y ausencia de coordenadas del proveedor mantienen la entrega sin verificar', async () => {
  const policy = new DeliveryPolicy(sample);
  const nullResult = new CheckDeliveryCoverage({ locate: async () => null });
  const failing = new CheckDeliveryCoverage({
    async locate() {
      throw new Error('red simulada');
    },
  });

  assert.equal(await nullResult.execute(policy, 'Prueba'), 'unverified');
  assert.equal(await failing.execute(policy, 'Prueba'), 'unverified');
});

test('el adaptador Google envía únicamente la consulta prevista y exige coincidencia precisa', async () => {
  let requested = false;
  const mock: typeof fetch = async (input, init) => {
    requested = true;
    const url = new URL(String(input));
    assert.equal(url.origin, 'https://maps.googleapis.com');
    assert.equal(url.pathname, '/maps/api/geocode/json');
    assert.equal(url.searchParams.get('address'), 'Calle ficticia 1');
    assert.equal(url.searchParams.get('components'), 'country:ES');
    assert.equal(url.searchParams.get('key'), 'fixture');
    assert.equal(init?.redirect, 'error');
    assert.ok(init?.signal);

    return Response.json({
      status: 'OK',
      results: [{ geometry: { location_type: 'ROOFTOP', location: { lat: 41.16, lng: 1.1 } } }],
    });
  };
  const adapter = new GoogleDeliveryGeocoder('fixture', mock);
  const position = await adapter.locate('Calle ficticia 1');

  assert.ok(requested);
  assert.deepEqual(position, { lat: 41.16, lng: 1.1 });

  const hit = { geometry: { location_type: 'ROOFTOP', location: { lat: 41.16, lng: 1.1 } } };
  for (const body of [
    { status: 'OK', results: [{ ...hit, partial_match: true }] },
    { status: 'OK', results: [hit, hit] },
    { status: 'ZERO_RESULTS', results: [] },
  ]) {
    const ambiguous = new GoogleDeliveryGeocoder('fixture', async () => Response.json(body));
    assert.equal(await ambiguous.locate('Prueba'), null);
  }

  assert.equal(
    await checkCoverage(
      sample,
      'Prueba',
      'fixture',
      async () => new Response('bad', { status: 503 }),
    ),
    'unverified',
  );
});

test('la fachada evita la red si no está configurado el proveedor', async () => {
  let requests = 0;
  const mock: typeof fetch = async () => {
    requests++;
    throw new Error('No debe llamarse');
  };

  assert.equal(hasGeocoder(sample), false);
  assert.equal(hasGeocoder(sample, 'fixture'), true);
  assert.equal(hasGeocoder({ ...sample, latitude: NaN }, 'fixture'), false);
  assert.equal(await checkCoverage(sample, 'Prueba', undefined, mock), 'unverified');
  assert.equal(
    await checkCoverage({ ...sample, longitude: null }, 'Prueba', 'fixture', mock),
    'unverified',
  );
  assert.equal(requests, 0);
});

test('el adaptador D1 consulta solo reparto habilitado y enlaza el identificador de tienda', async () => {
  const captured: { sql?: string; parameters?: unknown[] } = {};
  const statement = {
    bind(...parameters: unknown[]) {
      captured.parameters = parameters;
      return statement;
    },
    async first<T>() {
      return sample as T;
    },
    async all<T>() {
      return { results: [] as T[] };
    },
  };
  const db: Database = {
    prepare(sql) {
      captured.sql = sql;
      return statement;
    },
    async batch() {
      return [];
    },
  };

  const actual = await new D1DeliveryRulesRepository(db).findEnabledByStore('tienda-ejemplo');

  assert.match(captured.sql ?? '', /WHERE store_slug=\? AND home_delivery=1/);
  assert.deepEqual(captured.parameters, ['tienda-ejemplo']);
  assert.deepEqual(actual, sample);
});
