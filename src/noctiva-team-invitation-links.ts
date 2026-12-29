import type { Database } from './d1.js';
import type { VerifiedIdentity } from './application/open-merchant-session.js';
import { isTeamRole, teamActor, type Role } from './noctiva-team.js';
import { readBody } from './read-body.js';
import { consumeBudget, retryHeaders } from './request-limits.js';

export const invitationOwnerPath = '/tiendas/noctiva/equipo/enlaces';
export const invitationRecipientPath = '/tiendas/noctiva/equipo/enlace';
export const invitationRecipientScriptPath = invitationRecipientPath + '.js';
export const invitationRecipientStylePath = invitationRecipientPath + '.css';
export const invitationProofCookie = '__Host-noctiva-equipo-invitacion';
export const invitationProofSeconds = 600;
const day = 86_400_000;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const unavailable = 'El enlace no está disponible o esta cuenta ya tiene acceso o invitación.';
const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
export const invitationTokenHash = async (value: string) =>
  base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));

const ownerGuard = `EXISTS(SELECT 1 FROM merchant_account_sessions a
  JOIN store_memberships m ON m.google_subject=a.google_subject AND m.store_slug='noctiva' AND m.access_role='owner'
  JOIN stores s ON s.slug=m.store_slug AND s.platform_trashed_at IS NULL
  WHERE a.token_hash=? AND a.idle>? AND a.absolute>?
  AND NOT EXISTS(SELECT 1 FROM noctiva_revoked_merchant_sessions r WHERE r.token_hash=a.token_hash)
  AND NOT EXISTS(SELECT 1 FROM platform_blocked_subjects b WHERE b.google_subject=a.google_subject)
  AND NOT EXISTS(SELECT 1 FROM platform_identities i JOIN platform_user_blocks b ON b.email=i.email WHERE i.google_subject=a.google_subject))`;

const issuerGuard = `EXISTS(SELECT 1 FROM store_memberships m
  JOIN stores s ON s.slug=m.store_slug AND s.platform_trashed_at IS NULL
  WHERE m.store_slug='noctiva' AND m.access_role='owner'
  AND m.google_subject=noctiva_team_invitation_links.issuer_subject
  AND NOT EXISTS(SELECT 1 FROM platform_blocked_subjects b WHERE b.google_subject=m.google_subject)
  AND NOT EXISTS(SELECT 1 FROM platform_identities i JOIN platform_user_blocks b ON b.email=i.email WHERE i.google_subject=m.google_subject))`;

const proofGuard = `a.expires_at>?
  AND a.subject NOT LIKE 'sites-develop:%'
  AND EXISTS(SELECT 1 FROM platform_identities i WHERE i.google_subject=a.subject AND i.email=a.email)
  AND NOT EXISTS(SELECT 1 FROM platform_blocked_subjects b WHERE b.google_subject=a.subject)
  AND NOT EXISTS(SELECT 1 FROM platform_user_blocks b WHERE b.email=a.email)`;

// A link never overwrites an existing role, a prior removed employee's identity,
// a pending email invitation, or a separately managed grant for this store.
const recipientGuard = `
  AND NOT EXISTS(SELECT 1 FROM noctiva_team_people p WHERE p.email=a.email OR p.subject=a.subject)
  AND NOT EXISTS(SELECT 1 FROM store_memberships m LEFT JOIN platform_identities i ON i.google_subject=m.google_subject
    WHERE m.store_slug='noctiva' AND (m.google_subject=a.subject OR i.email=a.email))
  AND NOT EXISTS(SELECT 1 FROM managed_store_access g WHERE g.store_slug='noctiva' AND (g.email=a.email OR g.google_subject=a.subject))
  AND NOT EXISTS(SELECT 1 FROM platform_owner_invites g WHERE g.store_slug='noctiva' AND g.email=a.email AND g.accepted_subject IS NULL)
  AND (SELECT count(*) FROM noctiva_team_people WHERE status<>'removed')<100`;

const json = (body: object, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'none'",
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      ...extra,
    },
  });
function sameOrigin(req: Request) {
  return (
    req.headers.get('Origin') === new URL(req.url).origin &&
    [null, 'same-origin'].includes(req.headers.get('Sec-Fetch-Site'))
  );
}
async function fields(req: Request) {
  if (req.method !== 'POST') return json({ error: 'Método no permitido.' }, 405);
  if (!sameOrigin(req)) return json({ error: 'No se pudo autorizar la acción.' }, 403);
  if (req.headers.get('Content-Type')?.split(';')[0] !== 'application/x-www-form-urlencoded')
    return json({ error: 'Formato no válido.' }, 415);
  const body = await readBody(req, 1024);
  if (typeof body === 'number') return json({ error: 'No se pudo leer la acción.' }, body);
  const data = new URLSearchParams(await body.text());
  let duplicate = false;
  data.forEach((_, key) => {
    if (data.getAll(key).length !== 1) duplicate = true;
  });
  if (duplicate) return json({ error: 'Campos no válidos.' }, 422);
  return data;
}
const matchesFields = (data: URLSearchParams, names: readonly string[]) => {
  let count = 0;
  data.forEach(() => {
    count++;
  });
  return count === names.length && names.every((key) => data.getAll(key).length === 1);
};

type LinkRow = {
  id: string;
  role: Role;
  issued_at: number;
  expires_at: number;
  revoked_at: number | null;
  accepted_at: number | null;
  issuer_active: number;
};
type LinkStatus = 'active' | 'expired' | 'revoked' | 'used' | 'unavailable';
function linkStatus(row: LinkRow, now: number): LinkStatus {
  if (row.accepted_at !== null) return 'used';
  if (row.revoked_at !== null) return 'revoked';
  if (row.expires_at <= now) return 'expired';
  return row.issuer_active ? 'active' : 'unavailable';
}
async function listLinks(db: Database, token: string, now: number) {
  const { results } = await db
    .prepare(
      `SELECT id,role,issued_at,expires_at,revoked_at,accepted_at,
    CASE WHEN ${issuerGuard} THEN 1 ELSE 0 END AS issuer_active
    FROM noctiva_team_invitation_links WHERE store_slug='noctiva' AND ${ownerGuard}
    ORDER BY issued_at DESC,id LIMIT 60`,
    )
    .bind(token, now, now)
    .all<LinkRow>();
  return results.map((row) => ({
    id: row.id,
    role: row.role,
    expiresAt: row.expires_at,
    status: linkStatus(row, now),
  }));
}

export async function invitationOwnerEndpoint(
  req: Request,
  db: Database,
  token: string,
  now: number,
  testOnly: boolean,
) {
  const actor = await teamActor(db, token, now);
  if (actor?.access_role !== 'owner')
    return json({ error: 'Solo el encargado puede gestionar el equipo.' }, 403);
  if (req.method === 'GET') {
    if (req.headers.get('Sec-Fetch-Site') === 'cross-site')
      return json({ error: 'No se pudo autorizar la acción.' }, 403);
    return json({ links: await listLinks(db, token, now), testOnly });
  }
  const data = await fields(req);
  if (data instanceof Response) return data;
  const action = data.get('action');
  const role = data.get('role');
  const id = data.get('id');
  if (action === 'create') {
    if (!matchesFields(data, ['action', 'role']) || !isTeamRole(role))
      return json({ error: 'Selecciona un rol válido.' }, 422);
  } else if (action === 'revoke') {
    if (
      !matchesFields(data, ['action', 'id', 'confirm']) ||
      !uuidPattern.test(id ?? '') ||
      data.get('confirm') !== '1'
    )
      return json({ error: 'Confirma la acción antes de continuar.' }, 422);
  } else return json({ error: 'Acción no disponible.' }, 422);
  const allowed = await consumeBudget(
    db,
    'team-link-owner',
    { kind: 'account', id: actor.subject },
    now,
  );
  if (!allowed.allowed)
    return json({ error: allowed.message }, allowed.status, retryHeaders(allowed));
  if (action === 'create') {
    const value = random();
    const result = await db
      .prepare(
        `INSERT INTO noctiva_team_invitation_links(id,token_hash,role,issuer_subject,issued_at,expires_at)
      SELECT ?,?,?,?,?,? WHERE ${ownerGuard}
      AND (SELECT count(*) FROM noctiva_team_invitation_links WHERE issued_at>?)<50
      AND (SELECT count(*) FROM noctiva_team_invitation_links WHERE revoked_at IS NULL AND accepted_at IS NULL AND expires_at>?)<20
      RETURNING id`,
      )
      .bind(
        crypto.randomUUID(),
        await invitationTokenHash(value),
        role!,
        actor.subject,
        now,
        now + day,
        token,
        now,
        now,
        now - day,
        now,
      )
      .first<{ id: string }>();
    if (!result)
      return json({ error: 'No se pudo crear otro enlace. Comprueba los enlaces activos.' }, 409);
    return json(
      {
        links: await listLinks(db, token, now),
        createdId: result.id,
        link: new URL(req.url).origin + invitationRecipientPath + '#' + value,
        testOnly,
      },
      201,
    );
  }
  const result = await db
    .prepare(
      `UPDATE noctiva_team_invitation_links SET revoked_at=?,revoked_by=?
    WHERE id=? AND store_slug='noctiva' AND revoked_at IS NULL AND accepted_at IS NULL AND expires_at>? AND ${ownerGuard} RETURNING id`,
    )
    .bind(now, actor.subject, id!, now, token, now, now)
    .first();
  return result
    ? json({ links: await listLinks(db, token, now), testOnly })
    : json({ error: 'La acción ya no está disponible. Comprueba el estado actual.' }, 409);
}

// This cookie is issued only from the verified Google OAuth callback and cannot
// be used as a customer or merchant session. Never accept a Sites synthetic user.
export async function issueInvitationProof(
  db: Database,
  identity: VerifiedIdentity,
  now: number,
  previousHash?: string,
) {
  if (
    !identity.subject ||
    identity.subject.startsWith('sites-develop:') ||
    identity.email.length > 254 ||
    !/^[^\s@<>]+@[^\s@<>.]+(?:\.[^\s@<>.]+)+$/.test(identity.email)
  )
    return null;
  const value = random(),
    hash = await invitationTokenHash(value);
  const statements = [
    db.prepare('DELETE FROM noctiva_team_invitation_auth WHERE expires_at<=?').bind(now),
  ];
  if (previousHash)
    statements.push(
      db.prepare('DELETE FROM noctiva_team_invitation_auth WHERE token_hash=?').bind(previousHash),
    );
  statements.push(
    db
      .prepare(
        `INSERT INTO noctiva_team_invitation_auth(token_hash,subject,email,expires_at)
    SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM platform_identities i WHERE i.google_subject=? AND i.email=?)
    AND NOT EXISTS(SELECT 1 FROM platform_blocked_subjects b WHERE b.google_subject=?)
    AND NOT EXISTS(SELECT 1 FROM platform_user_blocks b WHERE b.email=?)`,
      )
      .bind(
        hash,
        identity.subject,
        identity.email,
        now + invitationProofSeconds * 1000,
        identity.subject,
        identity.email,
        identity.subject,
        identity.email,
      ),
  );
  await db.batch(statements);
  return (await readInvitationProof(db, hash, now)) ? value : null;
}

export function readInvitationProof(db: Database, hash: string, now: number) {
  return db
    .prepare(
      `SELECT a.subject,a.email FROM noctiva_team_invitation_auth a
    WHERE a.token_hash=? AND ${proofGuard}`,
    )
    .bind(hash, now)
    .first<VerifiedIdentity>();
}

export async function invitationRedemption(
  req: Request,
  db: Database,
  proofHash: string,
  now: number,
): Promise<{ response: Response } | { accepted: VerifiedIdentity }> {
  const data = await fields(req);
  if (data instanceof Response) return { response: data };
  const action = data.get('action');
  const token = data.get('token') ?? '';
  if (
    !tokenPattern.test(token) ||
    (action === 'inspect'
      ? !matchesFields(data, ['action', 'token', 'context'])
      : action !== 'accept' ||
        !matchesFields(data, ['action', 'token', 'confirm', 'context']) ||
        data.get('confirm') !== '1')
  )
    return { response: json({ error: 'Campos no válidos.' }, 422) };
  const identity = await readInvitationProof(db, proofHash, now);
  if (!identity)
    return { response: json({ error: 'Identifícate con Google para continuar.' }, 401) };
  // Bind the confirmation to the exact proof rendered with this page.
  if (data.get('context') !== (await invitationTokenHash('invitation-page:' + proofHash)))
    return { response: json({ error: unavailable }, 409) };
  const allowed = await consumeBudget(
    db,
    'team-link-recipient',
    { kind: 'account', id: identity.subject },
    now,
  );
  if (!allowed.allowed)
    return { response: json({ error: allowed.message }, allowed.status, retryHeaders(allowed)) };
  const tokenHash = await invitationTokenHash(token);
  if (action === 'inspect') {
    const row = await db
      .prepare(
        `SELECT role,expires_at AS expiresAt FROM noctiva_team_invitation_links
      WHERE token_hash=? AND store_slug='noctiva' AND revoked_at IS NULL AND accepted_at IS NULL AND expires_at>?
      AND ${issuerGuard} AND EXISTS(SELECT 1 FROM noctiva_team_invitation_auth a
        WHERE a.token_hash=? AND ${proofGuard} ${recipientGuard})`,
      )
      .bind(tokenHash, now, proofHash, now)
      .first<{ role: Role; expiresAt: number }>();
    return { response: row ? json(row) : json({ error: unavailable }, 409) };
  }
  // The WHERE clause is re-evaluated in the same statement as the trigger's
  // staff INSERT. Concurrent redemption/revoke/removal/ownership changes cannot
  // partially grant a role or reuse the same bearer link.
  const row = await db
    .prepare(
      `UPDATE noctiva_team_invitation_links SET accepted_at=?,accepted_subject=?,accepted_email=?
    WHERE token_hash=? AND store_slug='noctiva' AND revoked_at IS NULL AND accepted_at IS NULL AND expires_at>?
    AND ${issuerGuard} AND EXISTS(SELECT 1 FROM noctiva_team_invitation_auth a
      WHERE a.token_hash=? AND a.subject=? AND a.email=? AND ${proofGuard} ${recipientGuard})
    RETURNING id`,
    )
    .bind(
      now,
      identity.subject,
      identity.email,
      tokenHash,
      now,
      proofHash,
      identity.subject,
      identity.email,
      now,
    )
    .first();
  return row ? { accepted: identity } : { response: json({ error: unavailable }, 409) };
}
