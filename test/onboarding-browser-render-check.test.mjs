import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPublicRender, robotsAllowsRender } from '../src/onboarding/public-web.mjs';
const target = 'https://menu.example.org/carta';
const good = async () => [{ address: '8.8.8.8', family: 4 }];
test('render precheck pins robots and initial HTTPS page, denies redirect and private DNS', async () => {
  const seen = [];
  const mock = async (request) => {
    seen.push([request.url.href, request.address, request.robots]);
    return {
      status: 200,
      html: request.robots ? 'User-agent: *\nDisallow: /admin' : '<html></html>',
    };
  };
  assert.deepEqual(await checkPublicRender(target, { resolve: good, fetchDocument: mock }), {
    url: target,
    allowed: true,
  });
  assert.equal(seen.length, 2);
  assert.ok(seen.every((row) => row[1] === '8.8.8.8'));
  await assert.rejects(
    checkPublicRender(target, {
      resolve: async () => [{ address: '192.168.1.1', family: 4 }],
      fetchDocument: async () => assert.fail('never fetch private DNS'),
    }),
  );
  await assert.rejects(
    checkPublicRender(target, {
      resolve: good,
      fetchDocument: async (req) =>
        req.robots
          ? { status: 404, html: '' }
          : { status: 302, location: 'https://another.example.org/' },
    }),
  );
  await assert.rejects(
    checkPublicRender(target, {
      resolve: good,
      fetchDocument: async (req) =>
        req.robots ? { status: 200, html: 'Disallow: /carta' } : assert.fail('blocked by robots'),
    }),
  );
});
test('render preflight declines uncertain robots patterns or crawl delay', () => {
  const u = new URL(target);
  assert.equal(robotsAllowsRender('User-agent: *\nDisallow: /c*', u), false);
  assert.equal(robotsAllowsRender('User-agent: *\nDisallow: /not-this', u), true);
  assert.equal(robotsAllowsRender('Crawl-delay: 2', u), false);
  assert.equal(
    robotsAllowsRender('User-agent: *\nDisallow: /*?\nUser-agent: Slurp\nCrawl-delay: 20', u),
    true,
  );
  assert.equal(
    robotsAllowsRender('User-agent: *\nDisallow: /carta\nUser-agent: Slurp\nCrawl-delay: 20', u),
    false,
  );
  assert.equal(robotsAllowsRender('User-agent: Pide-Paga-WebImport\nCrawl-delay: 2', u), false);
  assert.equal(robotsAllowsRender('Content-Signal: ai-train=no', u), false);
});
