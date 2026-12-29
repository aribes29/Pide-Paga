import type { Database } from './d1.js';

type Draft = { revision: number; attempt: string };
export async function readAccountDraft(db: Database, subject: string) {
  // One statement gives a consistent snapshot while another device saves.
  const data = await db
    .prepare(
      `SELECT d.revision,p.ordinal,p.payload FROM onboarding_account_drafts d
      JOIN onboarding_account_draft_parts p ON d.subject=p.subject
      WHERE d.subject=? ORDER BY p.ordinal`,
    )
    .bind(subject)
    .all<{ revision: number; ordinal: number; payload: string }>();
  return data.results.length
    ? {
        revision: data.results[0].revision,
        value: JSON.parse(data.results.map((p) => p.payload).join('')),
      }
    : { revision: 0, value: null };
}

export async function saveAccountDraft(
  db: Database,
  subject: string,
  expected: number,
  value: unknown,
  now: number,
) {
  const serialized = JSON.stringify(value);
  if (
    !Number.isSafeInteger(expected) ||
    expected < 0 ||
    !serialized ||
    new TextEncoder().encode(serialized).length > 10 * 1024 * 1024
  )
    return null;
  const parts: string[] = [];
  let start = 0;
  while (start < serialized.length) {
    let end = Math.min(start + 250000, serialized.length);
    // Preserve UTF-16 surrogate pairs at chunk boundaries.
    if (end < serialized.length && /[\uD800-\uDBFF]/.test(serialized[end - 1])) end++;
    parts.push(serialized.slice(start, end));
    start = end;
  }
  const attempt = crypto.randomUUID();
  const gate = 'EXISTS(SELECT 1 FROM onboarding_account_drafts WHERE subject=? AND attempt=?)';
  await db.batch([
    db
      .prepare(
        `INSERT INTO onboarding_account_drafts(subject,revision,attempt,updated_at)
      SELECT ?,1,?,? WHERE ?=0 OR EXISTS(SELECT 1 FROM onboarding_account_drafts WHERE subject=? AND revision=?)
      ON CONFLICT(subject) DO UPDATE SET revision=revision+1,attempt=excluded.attempt,updated_at=excluded.updated_at
      WHERE revision=?`,
      )
      .bind(subject, attempt, now, expected, subject, expected, expected),
    db
      .prepare('DELETE FROM onboarding_account_draft_parts WHERE subject=? AND ' + gate)
      .bind(subject, subject, attempt),
    ...parts.map((p, i) =>
      db
        .prepare(
          'INSERT INTO onboarding_account_draft_parts(subject,ordinal,payload) SELECT ?,?,? WHERE ' +
            gate,
        )
        .bind(subject, i, p, subject, attempt),
    ),
  ]);
  const saved = await db
    .prepare('SELECT revision,attempt FROM onboarding_account_drafts WHERE subject=?')
    .bind(subject)
    .first<Draft>();
  if (saved?.attempt !== attempt) return { conflict: true, revision: saved?.revision ?? 0 };
  return { revision: saved.revision };
}
