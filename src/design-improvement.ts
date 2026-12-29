import type { Database } from './d1.js';
import type { DesignTemplateId } from './domain/store-design.js';
import { readBody } from './read-body.js';

export const improvementTypes = ['button', 'input', 'select', 'checkbox', 'radio', 'date'] as const;
type Target = { kind: 'store'; slug: string } | { kind: 'master'; id: DesignTemplateId };
type Reply = (body: BodyInit | null, status?: number, extra?: Record<string, string>) => Response;
const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
const statuses = { pending: 'Pendiente', review: 'En revisión', resolved: 'Resuelta' } as const;
type Status = keyof typeof statuses;
const clean = (value: unknown, max: number): string | null => {
  if (
    typeof value !== 'string' ||
    value.length > max ||
    /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value)
  )
    return null;
  const text = value.trim();
  return text ? text : null;
};
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
type Submission = {
  id: string;
  type: (typeof improvementTypes)[number];
  label: string;
  text: string;
};
export function parseImprovement(raw: unknown): Submission | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (
    Object.keys(r).length !== 4 ||
    typeof r.id !== 'string' ||
    !/^element-[a-z0-9]{1,32}$/.test(r.id) ||
    !(improvementTypes as readonly unknown[]).includes(r.type)
  )
    return null;
  const label = clean(r.label, 120),
    text = clean(r.text, 2000);
  return label && text ? { id: r.id, type: r.type as Submission['type'], label, text } : null;
}
/** Authenticated owner/admin only. Recheck the permission in the same SQL statement as the insert. */
export async function submitImprovement(
  req: Request,
  db: Database,
  target: Target,
  token: string,
  now: number,
  reply: Reply,
) {
  if (req.method !== 'POST') return reply(null, 405);
  if (req.headers.get('Content-Type')?.split(';')[0] !== 'application/json')
    return reply(null, 415);
  const bytes = await readBody(req, 18000);
  if (typeof bytes === 'number') return reply(null, bytes);
  let input;
  try {
    input = parseImprovement(JSON.parse(await bytes.text()));
  } catch {
    return reply(null, 422);
  }
  if (!input) return reply(null, 422);
  const id = crypto.randomUUID();
  const values = [
    id,
    target.kind === 'store' ? target.slug : null,
    target.kind === 'master' ? target.id : null,
    input.id,
    input.type,
    input.label,
    input.text,
    now,
    now,
  ] as const;
  const row =
    target.kind === 'store'
      ? await db
          .prepare(
            `INSERT INTO design_improvement_requests(id,store_slug,template_id,element_id,element_type,element_label,request_text,created_at,updated_at)
      SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM merchant_account_sessions a JOIN store_memberships m ON m.google_subject=a.google_subject JOIN stores s ON s.slug=m.store_slug WHERE m.store_slug=? AND m.access_role='owner' AND s.platform_trashed_at IS NULL AND a.token_hash=? AND a.idle>? AND a.absolute>?) RETURNING id`,
          )
          .bind(...values, target.slug, token, now, now)
          .first<{ id: string }>()
      : await db
          .prepare(
            `INSERT INTO design_improvement_requests(id,store_slug,template_id,element_id,element_type,element_label,request_text,created_at,updated_at)
      SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM merchant_account_sessions a JOIN store_creators c ON c.google_subject=a.google_subject AND c.enabled=1 AND c.platform_admin=1 WHERE a.token_hash=? AND a.idle>? AND a.absolute>?) RETURNING id`,
          )
          .bind(...values, token, now, now)
          .first<{ id: string }>();
  return row
    ? reply(JSON.stringify({ ok: true, id: row.id }), 201, {
        'Content-Type': 'application/json; charset=utf-8',
      })
    : reply(null, 403);
}
export async function changeImprovementStatus(
  db: Database,
  id: string,
  status: string,
  token: string,
  now: number,
): Promise<boolean> {
  if (!uuid.test(id) || !Object.hasOwn(statuses, status)) return false;
  const row = await db
    .prepare(
      `UPDATE design_improvement_requests SET status=?,updated_at=? WHERE id=? AND EXISTS(SELECT 1 FROM merchant_account_sessions a JOIN store_creators c ON c.google_subject=a.google_subject AND c.enabled=1 AND c.platform_admin=1 WHERE a.token_hash=? AND a.idle>? AND a.absolute>?) RETURNING id`,
    )
    .bind(status, now, id, token, now, now)
    .first<{ id: string }>();
  return !!row;
}
type Row = {
  id: string;
  store_slug: string | null;
  template_id: string | null;
  display_name: string | null;
  element_id: string;
  element_type: string;
  element_label: string;
  request_text: string;
  status: Status;
  created_at: number;
  updated_at: number;
};
export async function renderImprovementRequests(db: Database, page: number): Promise<string> {
  const rows = (
    await db
      .prepare(
        `SELECT r.id,r.store_slug,r.template_id,s.name AS display_name,r.element_id,r.element_type,r.element_label,r.request_text,r.status,r.created_at,r.updated_at FROM design_improvement_requests r LEFT JOIN stores s ON s.slug=r.store_slug ORDER BY CASE r.status WHEN 'pending' THEN 0 WHEN 'review' THEN 1 ELSE 2 END,r.created_at DESC,r.id LIMIT 51 OFFSET ?`,
      )
      .bind((page - 1) * 50)
      .all<Row>()
  ).results;
  const formatter = new Intl.DateTimeFormat('es-ES', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Europe/Madrid',
  });
  const cards = rows
    .slice(0, 50)
    .map(
      (r) =>
        `<article class="platform-shop-actions" data-improvement-request="${r.id}"><h3>${escape(r.display_name ?? 'Plantilla · ' + r.template_id)} · ${escape(r.element_label)}</h3><small>${escape(r.element_type)} · ${escape(r.element_id)} · ${formatter.format(r.created_at)}</small><p data-request-text>${escape(r.request_text)}</p><form method="post" action="/mis-tiendas/pide-paga" data-full-navigation><input type="hidden" name="action" value="improvement-status"><input type="hidden" name="request" value="${r.id}"><label>Estado <select name="status">${Object.entries(
          statuses,
        )
          .map(
            ([key, label]) =>
              `<option value="${key}"${key === r.status ? ' selected' : ''}>${label}</option>`,
          )
          .join('')}</select></label><button>Guardar estado</button></form></article>`,
    )
    .join('');
  return (
    '<p>Solicitudes privadas de los comercios. Se conserva solo el texto confirmado, no el audio. Ninguna petición ejecuta código ni publica cambios automáticamente.</p>' +
    (cards || '<p>No hay solicitudes de mejora.</p>') +
    `<nav>${page > 1 ? `<a href="?solicitudes=${page - 1}#seccion-7">← Anteriores</a> ` : ''}${rows.length > 50 ? `<a href="?solicitudes=${page + 1}#seccion-7">Más solicitudes →</a>` : ''}</nav>`
  );
}
