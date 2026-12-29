import type { Database } from '../d1.js';
import {
  defaultDesign,
  readDesign,
  type DesignLayout,
  type DesignTemplateId,
} from '../domain/store-design.js';
import { categoryProfile } from '../store-template.js';

export type DesignRow = {
  template_id: DesignTemplateId;
  template_version: number;
  draft_revision: number;
  published_json: string;
  draft_json: string;
};
export async function designForStore(db: Database, slug: string): Promise<DesignRow | null> {
  return db
    .prepare(
      'SELECT template_id,template_version,draft_revision,published_json,draft_json FROM store_designs WHERE store_slug=?',
    )
    .bind(slug)
    .first<DesignRow>();
}
export async function designForTemplate(
  db: Database,
  id: DesignTemplateId,
): Promise<DesignRow | null> {
  return db
    .prepare(
      'SELECT id AS template_id,version AS template_version,draft_revision,published_json,draft_json FROM design_templates WHERE id=?',
    )
    .bind(id)
    .first<DesignRow>();
}
export async function existingDesignPreview(db: Database, slug: string): Promise<DesignRow | null> {
  const prior = await designForStore(db, slug);
  if (prior) return prior;
  const store = await db
    .prepare(
      'SELECT s.slug,o.directory_category FROM stores s LEFT JOIN store_operating_settings o ON s.slug=o.store_slug WHERE s.slug=? AND s.platform_trashed_at IS NULL',
    )
    .bind(slug)
    .first<{ slug: string; directory_category: string | null }>();
  if (!store) return null;
  const id =
    slug === 'noctiva'
      ? 'noctiva'
      : slug === 'brasa-y-barrio'
        ? 'brasa'
        : (categoryProfile(store.directory_category)?.key ?? 'general');
  const neutral = JSON.stringify(defaultDesign());
  return {
    template_id: id,
    template_version: 1,
    draft_revision: 1,
    published_json: neutral,
    draft_json: neutral,
  };
}
export async function initializeExistingDesign(
  db: Database,
  slug: string,
  token: string,
  now: number,
): Promise<DesignRow | null> {
  const prior = await designForStore(db, slug);
  if (prior) return prior;
  const preview = await existingDesignPreview(db, slug);
  if (!preview) return null;
  const id = preview.template_id;
  // Existing shops start neutral, never inherit later master edits.
  const neutral = JSON.stringify(defaultDesign());
  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO store_designs(store_slug,template_id,template_version,uses_template,published_json,draft_json) SELECT ?,?,1,0,?,? WHERE EXISTS(SELECT 1 FROM merchant_account_sessions a JOIN store_memberships m ON m.google_subject=a.google_subject AND m.store_slug=? AND m.access_role='owner' WHERE a.token_hash=? AND a.idle>? AND a.absolute>?)`,
      )
      .bind(slug, id, neutral, neutral, slug, token, now, now),
  ]);
  return designForStore(db, slug);
}
export async function saveDesign(
  db: Database,
  target: { kind: 'store'; slug: string } | { kind: 'master'; id: DesignTemplateId },
  revision: number,
  layout: DesignLayout,
  publish: boolean,
  token: string,
  now: number,
): Promise<boolean> {
  const json = JSON.stringify(layout);
  if (target.kind === 'master') {
    const result = await db
      .prepare(
        'UPDATE design_templates SET draft_json=?,draft_revision=draft_revision+1,published_json=CASE WHEN ?=1 THEN ? ELSE published_json END,version=version+? WHERE id=? AND draft_revision=? AND EXISTS(SELECT 1 FROM merchant_account_sessions a JOIN store_creators c ON c.google_subject=a.google_subject AND c.enabled=1 AND c.platform_admin=1 WHERE a.token_hash=? AND a.idle>? AND a.absolute>?) RETURNING draft_revision',
      )
      .bind(json, Number(publish), json, Number(publish), target.id, revision, token, now, now)
      .first<{ draft_revision: number }>();
    return !!result;
  }
  const result = await db
    .prepare(
      `UPDATE store_designs SET draft_json=?,draft_revision=draft_revision+1,published_json=CASE WHEN ?=1 THEN ? ELSE published_json END WHERE store_slug=? AND draft_revision=? AND EXISTS(SELECT 1 FROM merchant_account_sessions a JOIN store_memberships m ON m.google_subject=a.google_subject AND m.store_slug=store_designs.store_slug AND m.access_role='owner' JOIN stores s ON s.slug=m.store_slug AND s.platform_trashed_at IS NULL WHERE a.token_hash=? AND a.idle>? AND a.absolute>?) RETURNING draft_revision`,
    )
    .bind(json, Number(publish), json, target.slug, revision, token, now, now)
    .first<{ draft_revision: number }>();
  return !!result;
}
export async function publishedStoreDesign(
  db: Database,
  slug: string,
): Promise<DesignLayout | null> {
  const row = await designForStore(db, slug);
  return row ? readDesign(row.published_json) : null;
}
