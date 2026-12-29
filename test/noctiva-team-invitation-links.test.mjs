import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, origin, owner } from './shop-fixture.mjs';

const links = '/tiendas/noctiva/equipo/enlaces';
const recipient = '/tiendas/noctiva/equipo/enlace';
const emailTeam = '/tiendas/noctiva/equipo';
const now = 1_000_000;
const day = 86_400_000;
const cookie = (response, name) =>
  response.headers
    .getSetCookie()
    .find((c) => c.startsWith(name + '='))
    ?.split(';')[0];
async function login(request, subject, email, at = now, query = '') {
  const start = await request('/auth/google' + query, {}, at);
  assert.equal(start.status, 303);
  const target = new URL(start.headers.get('Location'));
  assert.equal(target.origin, 'https://accounts.google.com');
  assert.equal(target.searchParams.has('equipo'), false);
  const response = await request(
    '/auth/google/callback?state=' + target.searchParams.get('state') + '&code=fixture',
    { headers: { Cookie: cookie(start, '__Host-noctiva-login-flow') } },
    at,
    async () => ({ subject, email }),
  );
  return {
    response,
    merchant: cookie(response, '__Host-noctiva-merchant'),
    proof: cookie(response, '__Host-noctiva-equipo-invitacion'),
  };
}
const post = async (request, path, c, data, at = now, headers = {}) => {
  if (path === recipient && !Object.hasOwn(data, 'context')) {
    const page = await request(path, { headers: { Cookie: c ?? '' } }, at);
    data = { ...data, context: /data-context="([^"]*)"/.exec(await page.text())?.[1] ?? '' };
  }
  return request(
    path,
    {
      method: 'POST',
      headers: { Cookie: c ?? '', Origin: origin, Accept: 'application/json', ...headers },
      body: new URLSearchParams(data),
    },
    at,
  );
};
const membership = (db, subject) =>
  db
    .prepare(
      "SELECT access_role FROM store_memberships WHERE store_slug='noctiva' AND google_subject=?",
    )
    .get(subject);

test('enlace de equipo: propietario, OAuth aislado y consumo atómico de un solo uso', async () => {
  const { request, raw } = setup();
  try {
    const admin = await login(request, 'owner-invite-link', owner);
    assert.ok(admin.merchant);
    const get = (path, c) => request(path, { headers: { Cookie: c ?? '' } });
    assert.equal((await get(links)).status, 401);
    assert.equal((await get(recipient)).status, 200);
    assert.equal((await get('/tiendas/brasa-y-barrio/equipo/enlace')).status, 404);
    assert.equal(
      (await post(request, links, admin.merchant, { action: 'create', role: 'owner' })).status,
      422,
    );
    assert.equal(
      (
        await post(request, links, admin.merchant, { action: 'create', role: 'waiter' }, now, {
          Origin: 'https://other.invalid',
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await post(request, links, admin.merchant, { action: 'create', role: 'waiter' }, now, {
          'Sec-Fetch-Site': 'cross-site',
        })
      ).status,
      403,
    );
    const creation = await post(request, links, admin.merchant, {
      action: 'create',
      role: 'waiter',
    });
    assert.equal(creation.status, 201, await creation.clone().text());
    assert.match(creation.headers.get('Cache-Control'), /no-store/);
    const created = await creation.json();
    const url = new URL(created.link),
      token = url.hash.slice(1);
    assert.equal(url.origin, origin);
    assert.equal(url.pathname, recipient);
    assert.equal(url.search, '');
    assert.match(token, /^[A-Za-z0-9_-]{43}$/);
    const record = raw.prepare('SELECT * FROM noctiva_team_invitation_links').get();
    assert.equal(record.token_hash.length, 43);
    assert.notEqual(record.token_hash, token);
    assert.equal(
      record.token_hash,
      Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))).toString(
        'base64url',
      ),
    );
    assert.equal(record.expires_at, now + day);
    assert.ok(
      !JSON.stringify(raw.prepare('SELECT * FROM noctiva_team_audit').all()).includes(token),
    );
    const ownerList = await (await get(links, admin.merchant)).text();
    assert.ok(!ownerList.includes(token));
    assert.ok(!ownerList.includes(record.token_hash));
    assert.match(ownerList, /"active"/);

    // Normal OAuth still denies a stranger; the invitation OAuth can only issue
    // a short-lived proof, not an ordinary merchant or customer session.
    const stranger = await login(request, 'recipient-one', 'one@example.com');
    assert.equal(stranger.response.status, 403);
    const first = await login(request, 'recipient-one', 'one@example.com', now, '?equipo=1');
    const second = await login(request, 'recipient-two', 'two@example.com', now, '?equipo=1');
    for (const result of [first, second]) {
      assert.equal(result.response.status, 303);
      assert.equal(result.response.headers.get('Location'), recipient);
      assert.ok(result.proof);
      assert.equal(result.merchant, undefined);
      assert.equal(cookie(result.response, '__Host-pide-paga-customer'), undefined);
    }
    assert.equal(membership(raw, 'recipient-one'), undefined);
    assert.equal(membership(raw, 'recipient-two'), undefined);
    assert.equal((await get(links, first.proof)).status, 401);
    assert.equal((await post(request, recipient, null, { action: 'inspect', token })).status, 401);
    assert.equal(
      (
        await post(request, recipient, first.proof, { action: 'inspect', token }, now, {
          Origin: 'https://other.invalid',
        })
      ).status,
      403,
    );
    assert.equal(
      (await post(request, recipient, first.proof, { action: 'accept', token })).status,
      422,
    );
    assert.equal(
      (
        await post(request, recipient, first.proof, {
          action: 'accept',
          token,
          confirm: '1',
          role: 'owner',
        })
      ).status,
      422,
    );
    assert.equal(
      (await post(request, recipient, first.proof, { action: 'inspect', token: 'bad' })).status,
      422,
    );
    const inspected = await post(request, recipient, first.proof, { action: 'inspect', token });
    assert.equal(inspected.status, 200);
    assert.deepEqual(await inspected.json(), { role: 'waiter', expiresAt: now + day });
    assert.equal(membership(raw, 'recipient-one'), undefined);

    const pageA = await get(recipient, first.proof);
    const staleContext = /data-context="([^"]+)"/.exec(await pageA.text())[1];
    const switchedInspect = await post(request, recipient, second.proof, {
      action: 'inspect',
      token,
      context: staleContext,
    });
    assert.equal(switchedInspect.status, 409);
    const switched = await post(request, recipient, second.proof, {
      action: 'accept',
      token,
      confirm: '1',
      context: staleContext,
    });
    assert.equal(switched.status, 409);
    assert.equal(membership(raw, 'recipient-two'), undefined);
    const attempts = await Promise.all(
      [first, second].map((result) =>
        post(request, recipient, result.proof, { action: 'accept', token, confirm: '1' }),
      ),
    );
    assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 409]);
    const winner = attempts[0].status === 200 ? 'recipient-one' : 'recipient-two';
    const loser = winner === 'recipient-one' ? 'recipient-two' : 'recipient-one';
    assert.equal(membership(raw, winner).access_role, 'staff');
    assert.equal(membership(raw, loser), undefined);
    const final = raw.prepare('SELECT role,status,subject FROM noctiva_team_people').get();
    assert.deepEqual({ ...final }, { role: 'waiter', status: 'active', subject: winner });
    assert.equal(
      raw.prepare('SELECT accepted_subject FROM noctiva_team_invitation_links').get()
        .accepted_subject,
      winner,
    );
    const winnerResponse = attempts.find((r) => r.status === 200),
      winnerCookie = cookie(winnerResponse, '__Host-noctiva-merchant');
    assert.ok(winnerCookie);
    assert.deepEqual(await winnerResponse.json(), { accepted: true, destination: '/mis-tiendas' });
    assert.match(await (await get('/tiendas/noctiva', winnerCookie)).text(), /Área de Camarero/);
    assert.equal((await get('/tiendas/noctiva?vista=ajustes', winnerCookie)).status, 403);
    assert.equal((await get(links, winnerCookie)).status, 403);
    assert.equal(
      (await post(request, links, winnerCookie, { action: 'create', role: 'kitchen' })).status,
      403,
    );
    assert.ok(
      [401, 409].includes(
        (await post(request, recipient, first.proof, { action: 'accept', token, confirm: '1' }))
          .status,
      ),
    );
  } finally {
    raw.close();
  }
});

test('enlaces revocados, caducados, con acceso existente o emisor anterior fallan cerrados', async () => {
  const { request, raw } = setup();
  try {
    const admin = await login(request, 'owner-link-2', owner);
    const create = async (role = 'kitchen') => {
      const response = await post(request, links, admin.merchant, { action: 'create', role });
      assert.equal(response.status, 201, await response.clone().text());
      const row = await response.json();
      return { id: row.createdId, token: new URL(row.link).hash.slice(1) };
    };
    const revoked = await create(),
      expired = await create(),
      existing = await create('courier'),
      formerOwner = await create();
    assert.equal(
      (await post(request, links, admin.merchant, { action: 'revoke', id: revoked.id })).status,
      422,
    );
    assert.equal(
      (
        await post(request, links, admin.merchant, {
          action: 'revoke',
          id: revoked.id,
          confirm: '1',
        })
      ).status,
      200,
    );
    const claimant = await login(
      request,
      'claimed-revoked',
      'revoked@example.com',
      now,
      '?equipo=1',
    );
    assert.equal(
      (
        await post(request, recipient, claimant.proof, {
          action: 'accept',
          token: revoked.token,
          confirm: '1',
        })
      ).status,
      409,
    );
    assert.equal(membership(raw, 'claimed-revoked'), undefined);
    const late = await login(
      request,
      'claimed-expired',
      'expired@example.com',
      now + day + 1,
      '?equipo=1',
    );
    assert.equal(
      (
        await post(
          request,
          recipient,
          late.proof,
          { action: 'accept', token: expired.token, confirm: '1' },
          now + day + 1,
        )
      ).status,
      409,
    );
    assert.equal(membership(raw, 'claimed-expired'), undefined);

    // Existing email invite and existing active role are left unchanged.
    assert.equal(
      (
        await post(request, emailTeam, admin.merchant, {
          action: 'invite',
          email: 'already@example.com',
          role: 'cleaning',
        })
      ).status,
      200,
    );
    const pending = await login(request, 'existing-role', 'already@example.com', now, '?equipo=1');
    assert.equal(
      (await post(request, recipient, pending.proof, { action: 'inspect', token: existing.token }))
        .status,
      409,
    );
    assert.equal(
      (
        await post(request, recipient, pending.proof, {
          action: 'accept',
          token: existing.token,
          confirm: '1',
        })
      ).status,
      409,
    );
    const before = raw
      .prepare("SELECT role,status FROM noctiva_team_people WHERE email='already@example.com'")
      .get();
    assert.deepEqual({ ...before }, { role: 'cleaning', status: 'pending' });
    const ordinary = await login(request, 'existing-role', 'already@example.com');
    assert.ok(ordinary.merchant);
    assert.equal(
      (await post(request, emailTeam, ordinary.merchant, { action: 'accept' })).status,
      200,
    );
    assert.equal(
      (
        await post(request, recipient, pending.proof, {
          action: 'accept',
          token: existing.token,
          confirm: '1',
        })
      ).status,
      409,
    );
    assert.equal(
      raw.prepare("SELECT role FROM noctiva_team_people WHERE email='already@example.com'").get()
        .role,
      'cleaning',
    );
    // Simulate actual owner change and return; previously issued links stay revoked.
    raw
      .prepare(
        "UPDATE store_memberships SET access_role='staff' WHERE store_slug='noctiva' AND google_subject='owner-link-2'",
      )
      .run();
    raw
      .prepare(
        "UPDATE store_memberships SET access_role='owner' WHERE store_slug='noctiva' AND google_subject='owner-link-2'",
      )
      .run();
    assert.notEqual(
      raw
        .prepare('SELECT revoked_at FROM noctiva_team_invitation_links WHERE id=?')
        .get(formerOwner.id).revoked_at,
      null,
    );
    const freshClaimant = await login(
      request,
      'claimed-revoked',
      'revoked@example.com',
      now,
      '?equipo=1',
    );
    assert.equal(
      (
        await post(request, recipient, freshClaimant.proof, {
          action: 'accept',
          token: formerOwner.token,
          confirm: '1',
        })
      ).status,
      409,
    );
  } finally {
    raw.close();
  }
});

test('prueba OAuth caduca y el modo dedicado no se combina con otro destino', async () => {
  const { request, raw } = setup();
  try {
    assert.equal((await request('/auth/google?equipo=1&modo=cliente')).status, 422);
    assert.equal((await request('/auth/google?equipo=1&equipo=1')).status, 422);
    const admin = await login(request, 'owner-link-3', owner);
    const created = await (
      await post(request, links, admin.merchant, { action: 'create', role: 'cleaning' })
    ).json();
    const token = new URL(created.link).hash.slice(1);
    const claimant = await login(request, 'short-proof', 'proof@example.com', now, '?equipo=1');
    assert.ok(claimant.proof);
    assert.equal(
      (
        await post(
          request,
          recipient,
          claimant.proof,
          { action: 'accept', token, confirm: '1' },
          now + 600_001,
        )
      ).status,
      401,
    );
    const newProof = await login(
      request,
      'short-proof',
      'proof@example.com',
      now + 600_001,
      '?equipo=1',
    );
    assert.equal(
      (await post(request, '/auth/google/salir', newProof.proof, {}, now + 600_001)).status,
      303,
    );
    assert.equal(
      (
        await post(
          request,
          recipient,
          newProof.proof,
          { action: 'accept', token, confirm: '1' },
          now + 600_001,
        )
      ).status,
      401,
    );
    assert.equal(membership(raw, 'short-proof'), undefined);
  } finally {
    raw.close();
  }
});

test('el entorno local no concede sesión con las cabeceras de acceso del Site privado', async () => {
  const { env, raw } = setup();
  try {
    const { default: worker } = await import('../dist/server/index.js');
    const localOrigin = 'https://localhost:8787';
    const identity = {
      'oai-authenticated-user-id': 'fixture-site-owner',
      'oai-authenticated-user-email': 'owner@example.test',
    };
    const runtime = {
      ...env,
      APP_ORIGIN: localOrigin,
      PIDE_PAGA_SITES_TEST_ADMIN_EMAIL: 'owner@example.test',
    };
    const access = (path, headers = {}, method = 'GET', body) =>
      worker.fetch(new Request(localOrigin + path, { headers, method, body }), runtime);
    const login = await access('/auth/google', identity);
    assert.equal(login.status, 303);
    assert.match(login.headers.get('Location'), /^https:\/\/accounts\.google\.com\//);
    assert.equal(cookie(login, '__Host-noctiva-merchant'), undefined);
    assert.equal((await access(links, identity)).status, 401);
    const fakeLogin = await access('/auth/google?equipo=1', identity);
    assert.equal(fakeLogin.status, 422);
    assert.equal(cookie(fakeLogin, '__Host-noctiva-equipo-invitacion'), undefined);
    assert.equal(raw.prepare('SELECT count(*) n FROM noctiva_team_invitation_auth').get().n, 0);
    assert.equal(
      (
        await access(
          recipient,
          { ...identity, Origin: localOrigin },
          'POST',
          new URLSearchParams({ action: 'accept', token: 'a'.repeat(43), confirm: '1' }),
        )
      ).status,
      503,
    );
  } finally {
    raw.close();
  }
});
