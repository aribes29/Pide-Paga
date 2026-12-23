import type { Database } from '../d1.js';
import type { Language } from '../language.js';
import {
  type CatalogTranslationPort,
  catalogTranslationHash,
  protectCatalogText,
  TranslationFailure,
} from '../application/catalog-translation.js';

type Job = {
  store_slug: string;
  entity_kind: 'product' | 'extra' | 'product_extra';
  entity_id: string;
  field: string;
  source_text: string;
  language: Language;
  revision: number;
  claim: string;
  attempts: number;
};
type Desired = { source_language: Language; protected_terms: string; store_name: string };
const leaseMs = 90_000;
const maxJobAttempts = 3;
const maxJobs = 5;
import {
  CATALOG_TRANSLATION_GLOBAL_MONTHLY as globalMonthly,
  CATALOG_TRANSLATION_STORE_MONTHLY as storeMonthly,
  catalogTranslationPeriod as periodAt,
  catalogTranslationNextPeriod as nextPeriod,
} from '../application/catalog-translation-budget.js';
const key = (j: Job) => [j.store_slug, j.entity_kind, j.entity_id, j.field, j.language] as const;
const missing = (error: unknown) =>
  /no such (?:table|view):\s*(?:main\.)?store_catalog_translation_(?:settings|jobs|cache|usage|lock|desired|fields)\b/i.test(
    String(error),
  );
const fresh = (job: Job) => [...key(job), job.claim] as const;

export async function runCatalogTranslationJobs(
  db: Database,
  provider: CatalogTranslationPort | null,
  now = Date.now(),
  slug: string | null = null,
) {
  if (!provider) return { processed: 0, attempted: 0 };
  const token = crypto.randomUUID();
  let locked = false,
    processed = 0,
    attempted = 0;
  try {
    locked = !!(await db
      .prepare(
        `INSERT INTO store_catalog_translation_lock(id,token,expires) VALUES(1,?,?)
      ON CONFLICT(id) DO UPDATE SET token=excluded.token,expires=excluded.expires
      WHERE store_catalog_translation_lock.expires<=? RETURNING id`,
      )
      .bind(token, now + leaseMs, now)
      .first<{ id: number }>());
    if (!locked) return { processed, attempted };
    // Expired jobs without a reservation never reached the provider. Reserved jobs
    // are not retried automatically: they might already have been billed.
    await db
      .prepare(
        `UPDATE store_catalog_translation_jobs SET status=CASE WHEN EXISTS(
      SELECT 1 FROM store_catalog_translation_usage u WHERE u.attempt=store_catalog_translation_jobs.claim) THEN 'failed' ELSE 'pending' END,
      reason=CASE WHEN EXISTS(SELECT 1 FROM store_catalog_translation_usage u WHERE u.attempt=store_catalog_translation_jobs.claim) THEN 'uncertain' ELSE NULL END,
      claim=NULL,lease_until=0 WHERE status='processing' AND lease_until<=? RETURNING entity_id`,
      )
      .bind(now)
      .all();
    // Recover lost wakeups: reconcile current authorized catalogue, bounded per run.
    // Repeated saves with identical sources do not recreate jobs.
    await db
      .prepare(
        `INSERT INTO store_catalog_translation_jobs(store_slug,entity_kind,entity_id,field,source_text,language,revision)
      SELECT d.store_slug,d.entity_kind,d.entity_id,d.field,d.source_text,d.language,d.revision
      FROM store_catalog_translation_desired d LEFT JOIN store_catalog_translation_jobs j
       ON j.store_slug=d.store_slug AND j.entity_kind=d.entity_kind AND j.entity_id=d.entity_id AND j.field=d.field AND j.language=d.language
      WHERE (?1 IS NULL OR d.store_slug=?1) AND (j.store_slug IS NULL OR j.source_text<>d.source_text OR j.revision<>d.revision)
      ORDER BY d.store_slug,d.entity_kind,d.entity_id,d.field,d.language LIMIT 250
      ON CONFLICT(store_slug,entity_kind,entity_id,field,language) DO UPDATE SET source_text=excluded.source_text,
      revision=excluded.revision,status='pending',value=NULL,claim=NULL,lease_until=0,next_at=0,attempts=0,reason=NULL RETURNING entity_id`,
      )
      .bind(slug)
      .all();
    // Remove orphaned job rows (including removed products and emptied fields), but
    // disabling automatic translations retains reviewed/current translations.
    await db
      .prepare(
        `DELETE FROM store_catalog_translation_jobs WHERE (?1 IS NULL OR store_slug=?1)
      AND NOT EXISTS(SELECT 1 FROM store_catalog_translation_fields f WHERE f.store_slug=store_catalog_translation_jobs.store_slug
        AND f.entity_kind=store_catalog_translation_jobs.entity_kind AND f.entity_id=store_catalog_translation_jobs.entity_id
        AND f.field=store_catalog_translation_jobs.field AND length(trim(f.source_text))>0) RETURNING entity_id`,
      )
      .bind(slug)
      .all();
    for (let i = 0; i < maxJobs; i++) {
      const claim = crypto.randomUUID();
      const job = await db
        .prepare(
          `UPDATE store_catalog_translation_jobs SET status='processing',claim=?,lease_until=?
        WHERE rowid=(SELECT j.rowid FROM store_catalog_translation_jobs j JOIN store_catalog_translation_desired d
          ON d.store_slug=j.store_slug AND d.entity_kind=j.entity_kind AND d.entity_id=j.entity_id AND d.field=j.field AND d.language=j.language
          AND d.source_text=j.source_text AND d.revision=j.revision
          WHERE j.status='pending' AND j.next_at<=? AND (? IS NULL OR j.store_slug=?)
          ORDER BY j.attempts,j.rowid LIMIT 1) RETURNING store_slug,entity_kind,entity_id,field,source_text,language,revision,claim,attempts`,
        )
        .bind(claim, now + leaseMs, now, slug, slug)
        .first<Job>();
      if (!job) break;
      const finish = async (
        status: 'done' | 'failed' | 'pending',
        value: string | null,
        reason: string | null,
        next = 0,
      ) =>
        db
          .prepare(
            `UPDATE store_catalog_translation_jobs SET status=?,value=?,reason=?,next_at=?,claim=NULL,lease_until=0
        WHERE store_slug=? AND entity_kind=? AND entity_id=? AND field=? AND language=? AND claim=? RETURNING entity_id`,
          )
          .bind(status, value, reason, next, ...fresh(job))
          .first();
      const desired = async () =>
        db
          .prepare(
            `SELECT source_language,protected_terms,store_name FROM store_catalog_translation_desired
          WHERE store_slug=? AND entity_kind=? AND entity_id=? AND field=? AND language=? AND source_text=? AND revision=?`,
          )
          .bind(...key(job), job.source_text, job.revision)
          .first<Desired>();
      try {
        const d = await desired();
        if (!d) {
          await finish('pending', null, null);
          continue;
        }
        // Exact manual values (including an intentional blank) always win; no reason to bill them.
        const manual = await db
          .prepare(
            `SELECT data FROM store_catalog_translations WHERE store_slug=? AND entity_kind=? AND entity_id=? AND language=?`,
          )
          .bind(job.store_slug, job.entity_kind, job.entity_id, job.language)
          .first<{ data: string }>();
        if (manual) {
          const reviewed = JSON.parse(manual.data)[job.field];
          if (reviewed?.source === job.source_text && typeof reviewed.value === 'string') {
            await finish('done', null, 'manual');
            processed++;
            continue;
          }
        }
        const terms = JSON.parse(d.protected_terms) as string[];
        const input = { text: job.source_text, source: d.source_language, target: job.language };
        const protection = protectCatalogText(input.text, d.store_name, terms, job.field);
        const hash = await catalogTranslationHash(
          input,
          d.protected_terms,
          d.store_name,
          protection.text,
        );
        const cached = await db
          .prepare(
            'SELECT value FROM store_catalog_translation_cache WHERE store_slug=? AND source_hash=?',
          )
          .bind(job.store_slug, hash)
          .first<{ value: string }>();
        if (cached) {
          await finish('done', cached.value, null);
          processed++;
          continue;
        }

        // Do not bill text consisting solely of protected identifiers.
        if (!protection.text.replace(/__PP_KEEP_\d+__/g, '').trim()) {
          await finish('done', input.text, null);
          processed++;
          continue;
        }
        // Confirm authorization and exact source again immediately before reserving budget.
        if (!(await desired())) {
          await finish('pending', null, null);
          continue;
        }
        const count = Array.from(protection.text).length;
        if (count > 4000) throw new TranslationFailure('invalid-output');
        const period = periodAt(now);
        const reservation = await db
          .prepare(
            `INSERT INTO store_catalog_translation_usage(attempt,store_slug,period,characters,created_at)
          SELECT ?1,?2,?3,?4,?5 WHERE
            (SELECT coalesce(sum(characters),0) FROM store_catalog_translation_usage WHERE period=?3)+?4<=?6
            AND (SELECT coalesce(sum(characters),0) FROM store_catalog_translation_usage WHERE period=?3 AND store_slug=?2)+?4<=?7
            AND EXISTS(SELECT 1 FROM store_catalog_translation_desired WHERE store_slug=?2 AND entity_kind=?8 AND entity_id=?9
             AND field=?10 AND language=?11 AND source_text=?12 AND revision=?13)
          RETURNING attempt`,
          )
          .bind(
            claim,
            job.store_slug,
            period,
            count,
            now,
            globalMonthly,
            storeMonthly,
            job.entity_kind,
            job.entity_id,
            job.field,
            job.language,
            job.source_text,
            job.revision,
          )
          .first<{ attempt: string }>();
        if (!reservation) {
          await finish('pending', null, 'budget', nextPeriod(now));
          continue;
        }
        await db
          .prepare(
            `UPDATE store_catalog_translation_jobs SET attempts=attempts+1 WHERE store_slug=? AND entity_kind=? AND entity_id=? AND field=? AND language=? AND claim=? RETURNING entity_id`,
          )
          .bind(...fresh(job))
          .first();
        attempted++;
        const translated = protection.restore(
          await provider.translate({ ...input, text: protection.text }),
        );
        // If a merchant edited/disabled meanwhile, discard the stale result.
        if (!(await desired())) {
          await finish('pending', null, null);
          continue;
        }
        await db
          .prepare(
            `INSERT INTO store_catalog_translation_cache(store_slug,source_hash,value,created_at) VALUES(?,?,?,?)
          ON CONFLICT(store_slug,source_hash) DO NOTHING RETURNING source_hash`,
          )
          .bind(job.store_slug, hash, translated, now)
          .first();
        await finish('done', translated, null);
        processed++;
      } catch (error) {
        const reason = error instanceof TranslationFailure ? error.reason : 'uncertain';
        if (reason === 'rate-limit' && job.attempts + 1 < maxJobAttempts)
          await finish('pending', null, reason, now + 60000 * 2 ** job.attempts);
        else await finish('failed', null, reason);
      }
    }
    await db
      .prepare(
        'DELETE FROM store_catalog_translation_cache WHERE created_at<? RETURNING source_hash',
      )
      .bind(now - 90 * 86400000)
      .all();
    // Usage is aggregate-only, retain at most 3 months for budget/recovery.
    await db
      .prepare('DELETE FROM store_catalog_translation_usage WHERE created_at<? RETURNING attempt')
      .bind(now - 120 * 86400000)
      .all();
  } catch (error) {
    if (!missing(error)) console.warn('pide-paga.catalog_translation.worker_failed');
  } finally {
    if (locked)
      try {
        await db
          .prepare('DELETE FROM store_catalog_translation_lock WHERE token=? RETURNING id')
          .bind(token)
          .first();
      } catch {
        /* lease expires */
      }
  }
  return { processed, attempted };
}
