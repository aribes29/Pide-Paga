import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import { setup, origin } from './shop-fixture.mjs';

test(
  'administración consulta roles y revoca todas las sesiones, incluido el canal SSE opcional',
  { timeout: 20_000 },
  async () => {
    const { request, raw, env } = setup();
    env.STORE_CREATOR_EMAIL = 'admin-usuarios@example.com';
    env.PLATFORM_SESSION_SSE = '1';
    const base = '/mis-tiendas/pide-paga',
      email = 'ambos@example.com',
      slug = 'gestiona-prueba';
    let reader;
    async function login(subject, email, asCustomer = false) {
      const first = await request(
        '/auth/google' + (asCustomer ? '?modo=cliente' : ''),
        {},
        Date.now(),
      );
      const flow = first.headers.getSetCookie().at(0).split(';')[0];
      const state = new URL(first.headers.get('Location')).searchParams.get('state');
      return request(
        '/auth/google/callback?code=fixture&state=' + state,
        { headers: { Cookie: flow } },
        Date.now(),
        async () => ({ subject, email }),
      );
    }
    const cookie = (res) => res.headers.getSetCookie().at(-1).split(';')[0];
    const get = (path, Cookie) => request(path, { headers: { Cookie } }, Date.now());
    const post = (Cookie, values, Origin = origin) =>
      request(
        base,
        { method: 'POST', headers: { Cookie, Origin }, body: new URLSearchParams(values) },
        Date.now(),
      );
    const status = (mode, token) => get('/sesion/estado?modo=' + mode, token);
    try {
      raw
        .prepare(
          "INSERT INTO store_creations(slug,name,google_subject) VALUES (?,'Comercio ficticio','ambos')",
        )
        .run(slug);
      raw
        .prepare(
          "INSERT INTO managed_store_access(store_slug,email) VALUES (?,'invitado@example.com')",
        )
        .run(slug);
      const admin = cookie(await login('admin-users', 'admin-usuarios@example.com'));
      const merchant = cookie(await login('ambos', email));
      const customer = cookie(await login('ambos', email, true));
      const other = cookie(await login('otro', 'otro@example.com', true));
      assert.equal((await status('cliente', customer)).status, 204);
      assert.equal((await status('tienda', merchant)).status, 204);
      delete env.PLATFORM_SESSION_SSE;
      assert.equal((await status('cliente', customer)).headers.get('X-Session-SSE'), '0');
      assert.equal((await get('/sesion/eventos?modo=cliente', customer)).status, 503);
      env.PLATFORM_SESSION_SSE = '1';
      const tasks = [];
      const shown = await worker.fetch(
        new Request(origin + '/comprar', { headers: { Cookie: customer } }),
        env,
        {
          waitUntil(p) {
            tasks.push(p);
          },
        },
      );
      assert.equal(shown.status, 200);
      await Promise.all(tasks);
      const read = await post(admin, { action: 'lookup-user', email: '  AMBOS@example.com  ' });
      const result = await read.text();
      assert.equal(read.status, 200);
      assert.match(result, /Usuarios y accesos/);
      assert.match(result, /Encargado/);
      assert.match(result, /Cliente/);
      assert.match(result, /Sesiones vigentes: 1 de cliente · 1 de tienda/);
      assert.match(result, /Actividad reciente/);
      assert.ok(result.includes('<td>/comprar</td>'));
      assert.match(
        await (await post(admin, { action: 'lookup-user', email: 'invitado@example.com' })).text(),
        />Invitado</,
      );
      assert.equal((await post(merchant, { action: 'lookup-user', email })).status, 403);
      const action = { action: 'revoke-user', email, confirm_email: email };
      assert.equal((await post(admin, action, 'https://otro.example')).status, 403);
      assert.equal(
        (await post(admin, { ...action, confirm_email: 'otro@example.com' })).status,
        422,
      );
      assert.equal(
        (
          await post(admin, {
            action: 'revoke-user',
            email: 'admin-usuarios@example.com',
            confirm_email: 'admin-usuarios@example.com',
          })
        ).status,
        403,
      );
      assert.equal((await get('/sesion/eventos?modo=cliente', customer)).status, 503);
      const stream = await get('/sesion/eventos?modo=tienda', merchant);
      assert.equal(stream.status, 200);
      assert.ok(stream.headers.get('Content-Type').startsWith('text/event-stream'));
      reader = stream.body.getReader();
      const decode = new TextDecoder();
      assert.match(decode.decode((await reader.read()).value), /event: ready/);
      const blocked = await post(admin, action);
      assert.equal(blocked.status, 200, await blocked.clone().text());
      assert.match(await blocked.text(), /Acceso revocado y sesiones cerradas/);
      assert.equal((await status('cliente', customer)).status, 401);
      assert.equal((await status('tienda', merchant)).status, 401);
      assert.equal((await status('cliente', other)).status, 204);
      assert.equal((await get('/comprar/' + slug, customer)).status, 303);
      assert.equal((await get('/tiendas/' + slug, merchant)).status, 303);
      assert.match(decode.decode((await reader.read()).value), /event: revoked/);
      assert.equal((await reader.read()).done, true);
      assert.equal((await login('ambos', 'nuevo-email@example.com', true)).status, 403);
      assert.equal((await login('nuevo-subject', email, true)).status, 403);
      assert.equal(
        raw
          .prepare("SELECT count(*) AS n FROM store_memberships WHERE google_subject='ambos'")
          .get().n,
        1,
      );
      assert.equal(
        raw
          .prepare(
            "SELECT count(*) AS n FROM platform_audit WHERE action='Acceso global revocado' AND target=?",
          )
          .get(email).n,
        1,
      );
    } finally {
      await reader?.cancel();
      raw.close();
    }
  },
);
