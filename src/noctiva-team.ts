import type { Database } from './d1.js';
import { readBody } from './read-body.js';

export const teamPath = '/tiendas/noctiva/equipo';
const week = 7 * 24 * 60 * 60 * 1000;
export const roles = {
  kitchen: {
    label: 'Cocina',
    summary: 'Consultar pedidos y extras; ajustar existencias y unidades a la venta.',
  },
  waiter: { label: 'Camarero', summary: 'Consultar pedidos, productos y puntos concertados.' },
  cleaning: {
    label: 'Limpieza',
    summary: 'Consultar el horario de la tienda. Sin acceso a pedidos.',
  },
  courier: {
    label: 'Repartidor',
    summary: 'Consultar puntos concertados. No se muestran direcciones de clientes sin asignación.',
  },
} as const;
export type Role = keyof typeof roles;
export const isTeamRole = (s: unknown): s is Role =>
  typeof s === 'string' && Object.hasOwn(roles, s);
export type Person = {
  email: string;
  role: Role;
  status: 'active' | 'pending';
  expires_at: number;
  transfer: number;
};
export type TeamView = { owner: string; people: Person[]; pending: string | null };
export type Contact = { phone: string; email: string; whatsapp: string };
const verifiedEmail = (s: string) =>
  s.length <= 254 && /^[^\s@<>]+@[^\s@<>.]+(?:\.[^\s@<>.]+)+$/.test(s);
export const escapeTeam = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );

type Actor = {
  subject: string;
  email: string;
  access_role: 'owner' | 'staff' | null;
  role: Role | null;
  status: string | null;
  inviteExpires: number | null;
  incoming: string | null;
};
export async function teamActor(db: Database, token: string, now: number) {
  return db
    .prepare(
      `SELECT a.google_subject AS subject,v.email,m.access_role,p.role,p.status,p.expires_at AS inviteExpires,
      (SELECT t.id FROM noctiva_team_transfers t WHERE t.target=a.google_subject AND t.status='pending' AND t.expires_at>?) AS incoming
    FROM merchant_account_sessions a JOIN noctiva_verified_merchant_emails v ON v.subject=a.google_subject
    LEFT JOIN store_memberships m ON m.store_slug='noctiva' AND m.google_subject=a.google_subject
    LEFT JOIN noctiva_team_people p ON p.email=v.email AND (p.subject IS NULL OR p.subject=a.google_subject)
    WHERE a.token_hash=? AND a.idle>? AND a.absolute>? AND NOT EXISTS
    (SELECT 1 FROM noctiva_revoked_merchant_sessions r WHERE r.token_hash=a.token_hash)`,
    )
    .bind(now, token, now, now)
    .first<Actor>();
}
export async function lockedTeamMember(db: Database, token: string, now: number) {
  // A role is bound to Google's stable subject, not a mutable address.
  return db
    .prepare(
      `SELECT p.role FROM noctiva_team_people p JOIN merchant_account_sessions a ON a.google_subject=p.subject
    WHERE a.token_hash=? AND a.idle>? AND a.absolute>? AND p.status='active'`,
    )
    .bind(token, now, now)
    .first<{ role: Role }>();
}
export async function teamView(
  db: Database,
  token: string,
  now: number,
  bootstrapOwner?: string,
): Promise<TeamView> {
  const actor = await teamActor(db, token, now);
  if (actor?.access_role !== 'owner')
    return { owner: bootstrapOwner ?? '', people: [], pending: null };
  const { results } = await db
    .prepare(
      `SELECT email,role,status,expires_at,
      EXISTS(SELECT 1 FROM noctiva_team_transfers t WHERE t.target=p.subject AND t.status='pending' AND t.expires_at>?) AS transfer
    FROM noctiva_team_people p WHERE status IN ('active','pending') ORDER BY status,email LIMIT 100`,
    )
    .bind(now)
    .all<Person>();
  return {
    owner: actor.email,
    people: results,
    pending: results.find((row) => row.transfer)?.email ?? null,
  };
}
const json = (data: object, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'",
      'Referrer-Policy': 'same-origin',
    },
  });
// Repeat the authorization in the write itself; a just-revoked session cannot race approval.
const ownerGuard = `EXISTS(SELECT 1 FROM merchant_account_sessions a JOIN store_memberships m
 ON m.google_subject=a.google_subject AND m.store_slug='noctiva' AND m.access_role='owner'
 WHERE a.token_hash=? AND a.idle>? AND a.absolute>? AND NOT EXISTS
 (SELECT 1 FROM noctiva_revoked_merchant_sessions r WHERE r.token_hash=a.token_hash))`;
const ownAction = new Set(['invite', 'resend', 'remove', 'role', 'transfer', 'cancel-transfer']);

export async function teamEndpoint(req: Request, db: Database, token: string, now: number) {
  const actor = await teamActor(db, token, now);
  if (!actor) return json({ error: 'Tu sesión de tienda no está disponible.' }, 403);
  let result: unknown;
  if (req.method !== 'POST') return json({ error: 'Método no permitido.' }, 405);
  const url = new URL(req.url),
    site = req.headers.get('Sec-Fetch-Site');
  if (req.headers.get('Origin') !== url.origin || (site !== null && site !== 'same-origin'))
    return json({ error: 'No se pudo autorizar la acción.' }, 403);
  if (req.headers.get('Content-Type')?.split(';')[0] !== 'application/x-www-form-urlencoded')
    return json({ error: 'Formato no válido.' }, 415);
  const body = await readBody(req, 2048);
  if (typeof body === 'number') return json({ error: 'No se pudo leer la acción.' }, body);
  const data = new URLSearchParams(await body.text());
  let badFields = false;
  data.forEach((_, k) => {
    if (!['action', 'email', 'role', 'confirm'].includes(k) || data.getAll(k).length !== 1)
      badFields = true;
  });
  if (badFields) return json({ error: 'Campos no válidos.' }, 422);
  const action = data.get('action') ?? '',
    email = (data.get('email') ?? '').trim().toLowerCase(),
    role = data.get('role');
  if (ownAction.has(action) && actor.access_role !== 'owner')
    return json({ error: 'Solo el encargado puede gestionar el equipo.' }, 403);
  if (['invite', 'resend', 'remove', 'role', 'transfer'].includes(action) && !verifiedEmail(email))
    return json({ error: 'Introduce un email válido.', field: 'email' }, 422);
  if (ownAction.has(action) && email && email === actor.email)
    return json({ error: 'No puedes cambiar tu propio acceso desde este formulario.' }, 422);
  if (['invite', 'role', 'transfer'].includes(action) && !isTeamRole(role))
    return json({ error: 'Selecciona un rol válido.', field: 'role' }, 422);
  if (['remove', 'transfer', 'accept-transfer'].includes(action) && data.get('confirm') !== '1')
    return json({ error: 'Confirma la acción antes de continuar.' }, 422);
  const auth = [token, now, now] as const;
  if (action === 'invite') {
    result = await db
      .prepare(
        `INSERT INTO noctiva_team_people(email,subject,role,status,expires_at,actor,changed_at,action)
      SELECT ?,NULL,?,'pending',?,?,?,'invitar' WHERE ${ownerGuard} AND (SELECT count(*) FROM noctiva_team_people WHERE status<>'removed')<100
      ON CONFLICT(email) DO UPDATE SET role=excluded.role,status='pending',expires_at=excluded.expires_at,
      actor=excluded.actor,changed_at=excluded.changed_at,action='invitar'
      WHERE noctiva_team_people.status='removed' RETURNING email`,
      )
      .bind(email, role, now + week, actor.subject, now, ...auth)
      .first();
  } else if (action === 'resend') {
    result = await db
      .prepare(
        `UPDATE noctiva_team_people SET expires_at=?,actor=?,changed_at=?,action='renovar invitación'
      WHERE email=? AND status='pending' AND ${ownerGuard} RETURNING email`,
      )
      .bind(now + week, actor.subject, now, email, ...auth)
      .first();
  } else if (action === 'remove') {
    result = await db
      .prepare(
        `UPDATE noctiva_team_people SET status='removed',actor=?,changed_at=?,action='retirar'
      WHERE email=? AND status IN ('pending','active') AND ${ownerGuard} RETURNING email`,
      )
      .bind(actor.subject, now, email, ...auth)
      .first();
  } else if (action === 'role') {
    result = await db
      .prepare(
        `UPDATE noctiva_team_people SET role=?,actor=?,changed_at=?,action='cambiar rol'
      WHERE email=? AND status IN ('pending','active') AND ${ownerGuard} RETURNING email`,
      )
      .bind(role, actor.subject, now, email, ...auth)
      .first();
  } else if (action === 'transfer') {
    await db
      .prepare(
        `UPDATE noctiva_team_transfers SET status='cancelled',changed_at=?
      WHERE status='pending' AND expires_at<=? AND source=? AND ${ownerGuard} RETURNING id`,
      )
      .bind(now, now, actor.subject, ...auth)
      .first();
    result = await db
      .prepare(
        `INSERT INTO noctiva_team_transfers(id,source,target,former_email,former_role,status,expires_at,changed_at)
      SELECT ?,?,p.subject,?,?,'pending',?,? FROM noctiva_team_people p JOIN store_memberships m
       ON m.store_slug='noctiva' AND m.access_role='staff' AND m.google_subject=p.subject
      WHERE p.email=? AND p.status='active' AND p.subject<>? AND ${ownerGuard}
      ON CONFLICT DO NOTHING RETURNING id`,
      )
      .bind(
        crypto.randomUUID(),
        actor.subject,
        actor.email,
        role,
        now + week,
        now,
        email,
        actor.subject,
        ...auth,
      )
      .first();
  } else if (action === 'cancel-transfer') {
    result = await db
      .prepare(
        `UPDATE noctiva_team_transfers SET status='cancelled',changed_at=?
       WHERE source=? AND status='pending' AND ${ownerGuard} RETURNING id`,
      )
      .bind(now, actor.subject, ...auth)
      .first();
  } else if (action === 'accept') {
    result = await db
      .prepare(
        `UPDATE noctiva_team_people SET status='active',subject=?,actor=?,changed_at=?,action='aceptar invitación'
      WHERE email=? AND status='pending' AND (subject IS NULL OR subject=?) AND expires_at>?
      AND NOT EXISTS(SELECT 1 FROM store_memberships WHERE store_slug='noctiva' AND google_subject=? AND access_role='owner')
      AND EXISTS(SELECT 1 FROM merchant_account_sessions a WHERE a.token_hash=? AND a.google_subject=? AND a.idle>? AND a.absolute>?
       AND NOT EXISTS(SELECT 1 FROM noctiva_revoked_merchant_sessions r WHERE r.token_hash=a.token_hash))
      RETURNING email`,
      )
      .bind(
        actor.subject,
        actor.subject,
        now,
        actor.email,
        actor.subject,
        now,
        actor.subject,
        token,
        actor.subject,
        now,
        now,
      )
      .first();
  } else if (action === 'accept-transfer') {
    result = await db
      .prepare(
        `UPDATE noctiva_team_transfers AS t SET status='accepted',changed_at=?
      WHERE target=? AND status='pending' AND expires_at>?
      AND EXISTS(SELECT 1 FROM store_memberships m WHERE m.store_slug='noctiva' AND m.access_role='owner' AND m.google_subject=t.source)
      AND EXISTS(SELECT 1 FROM noctiva_team_people p JOIN store_memberships m ON m.google_subject=p.subject AND m.store_slug='noctiva'
        AND m.access_role='staff' WHERE p.subject=t.target AND p.status='active')
      AND EXISTS(SELECT 1 FROM merchant_account_sessions a WHERE token_hash=? AND a.idle>? AND a.absolute>?
       AND NOT EXISTS(SELECT 1 FROM noctiva_revoked_merchant_sessions r WHERE r.token_hash=a.token_hash))
      RETURNING id`,
      )
      .bind(now, actor.subject, now, ...auth)
      .first();
  } else return json({ error: 'Acción no disponible.' }, 422);
  if (!result)
    return json(
      {
        error:
          action === 'invite'
            ? 'Ese email ya está en el equipo, o se alcanzó el límite de miembros.'
            : 'La acción ya no está disponible. Comprueba el estado actual.',
      },
      409,
    );
  const message: Record<string, string> = {
    invite: 'Invitación disponible dentro de la aplicación.',
    resend: 'Se ha renovado la invitación en la aplicación.',
    remove: 'Acceso retirado.',
    role: 'Rol actualizado.',
    transfer: 'Transferencia pendiente de aceptación.',
    'cancel-transfer': 'Transferencia cancelada.',
    accept: 'Invitación aceptada.',
    'accept-transfer': 'Transferencia aceptada. Inicia sesión de nuevo.',
  };
  // Non-owners never receive the roster, and only the origin can submit an action.
  return json({
    message: message[action],
    relogin: action === 'accept-transfer',
    ...(ownAction.has(action) ? { team: await teamView(db, token, now), now } : {}),
  });
}
