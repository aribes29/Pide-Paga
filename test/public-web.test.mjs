import test from 'node:test';
import assert from 'node:assert/strict';
import {
  publicWebUrl,
  isPublicIpv4,
  readPublicWebsite,
  readPublicImage,
} from '../src/onboarding/public-web.mjs';

test('URL HTTPS pública, sin credenciales, IP literal, puertos especiales ni nombres locales', () => {
  assert.equal(publicWebUrl('https://cafe.myshop.org/menu').href, 'https://cafe.myshop.org/menu');
  for (const url of [
    'http://cafe.myshop.org',
    'https://user:pass@cafe.myshop.org',
    'https://cafe.myshop.org:8443',
    'https://127.1/',
    'https://[::1]/',
    'https://localhost',
    'https://foo.local',
    'https://foo.internal',
    'https://foo.home',
    'https://cafe.myshop.org/#fragment',
    'https://cafe.myshop.org./',
  ]) {
    assert.throws(() => publicWebUrl(url), undefined, url);
  }
});
test('direcciones privadas, reservadas, loopback, link-local y metadatos nunca son públicas', () => {
  for (const ip of [
    '0.1.2.3',
    '10.1.2.3',
    '100.64.0.1',
    '127.0.0.1',
    '169.254.169.254',
    '172.16.0.1',
    '192.0.0.1',
    '192.0.2.1',
    '192.168.1.1',
    '198.18.1.1',
    '198.51.100.1',
    '203.0.113.1',
    '224.1.2.3',
    '::1',
    '::ffff:127.0.0.1',
  ]) {
    assert.equal(isPublicIpv4(ip), false, ip);
  }
  assert.equal(isPublicIpv4('104.18.10.1'), true);
});
test('resolución mixta o privada se rechaza antes del transporte', async () => {
  for (const addresses of [
    [{ address: '127.0.0.1', family: 4 }],
    [
      { address: '104.18.10.1', family: 4 },
      { address: '10.0.0.1', family: 4 },
    ],
    [],
  ]) {
    let count = 0;
    await assert.rejects(
      readPublicWebsite('https://cafe.myshop.org', {
        resolve: async () => addresses,
        fetchDocument: async () => {
          count++;
          throw Error();
        },
      }),
    );
    assert.equal(count, 0);
  }
});
test('fija la IP de cada salto, solo redirección del mismo dominio y no descarga recursos', async () => {
  const requests = [];
  const result = await readPublicWebsite('https://myshop.org', {
    resolve: async (host) => [
      { address: host.startsWith('www.') ? '104.18.10.2' : '104.18.10.1', family: 4 },
    ],
    fetchDocument: async ({ url, address }) => {
      requests.push([url.hostname, address, url.pathname]);
      return requests.length === 1
        ? { status: 301, location: 'https://www.myshop.org/menu' }
        : { status: 200, html: '<html><script>neither execute nor fetch</script></html>' };
    },
  });
  assert.deepEqual(requests, [
    ['myshop.org', '104.18.10.1', '/'],
    ['www.myshop.org', '104.18.10.2', '/menu'],
  ]);
  assert.match(result.html, /script/);
  assert.equal(result.url, 'https://www.myshop.org/menu');
});
test('no sigue redirecciones externas, privadas ni cadenas largas', async () => {
  for (const location of [
    'https://other.org/menu',
    'https://127.0.0.1/',
    'http://myshop.org/menu',
    '/loop',
  ]) {
    let calls = 0;
    await assert.rejects(
      readPublicWebsite('https://myshop.org', {
        resolve: async () => [{ address: '104.18.10.1', family: 4 }],
        fetchDocument: async () => {
          calls++;
          return { status: 302, location };
        },
      }),
    );
    assert.ok(calls <= 2);
    if (location !== '/loop') assert.equal(calls, 1);
  }
});
test('el resultado tiene límite estricto, aunque el transporte sea una prueba inyectada', async () => {
  await assert.rejects(
    readPublicWebsite('https://myshop.org', {
      resolve: async () => [{ address: '104.18.10.1', family: 4 }],
      fetchDocument: async () => ({ status: 200, html: 'a'.repeat(1024 * 1024 + 1) }),
    }),
  );
});

test('imagen elegida del mismo sitio: fija IP, limita bytes y valida firma', async () => {
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0]);
  const options = {
    resolve: async () => [{ address: '104.18.10.1', family: 4 }],
    fetchDocument: async ({ address, maxBytes, image }) => {
      assert.equal(address, '104.18.10.1');
      assert.equal(maxBytes, 180000);
      assert.equal(image, true);
      return { status: 200, media: 'image/png', bytes: png };
    },
  };
  const result = await readPublicImage(
    'https://www.myshop.org/logo.png',
    'https://myshop.org/menu',
    'logo',
    options,
  );
  assert.deepEqual(result, { mime: 'image/png', base64: png.toString('base64') });
});
test('imagen rechaza otros dominios, IP privadas, redirecciones, SVG, exceso y falsa firma', async () => {
  const source = 'https://myshop.org/menu',
    image = 'https://myshop.org/logo.png';
  const resolve = async () => [{ address: '104.18.10.1', family: 4 }];
  const noFetch = async () => assert.fail('no debe conectar');
  await assert.rejects(
    readPublicImage('https://other.org/logo.png', source, 'logo', {
      resolve,
      fetchDocument: noFetch,
    }),
  );
  await assert.rejects(
    readPublicImage(image, source, 'logo', {
      resolve: async () => [{ address: '127.0.0.1', family: 4 }],
      fetchDocument: noFetch,
    }),
  );
  for (const payload of [
    { status: 302, location: '/logo2.png' },
    { status: 200, media: 'image/svg+xml', bytes: Buffer.from('<svg/>') },
    { status: 200, media: 'image/png', bytes: Buffer.alloc(180001) },
    { status: 200, media: 'image/png', bytes: Buffer.from('<html>') },
  ]) {
    await assert.rejects(
      readPublicImage(image, source, 'logo', { resolve, fetchDocument: async () => payload }),
    );
  }
});
