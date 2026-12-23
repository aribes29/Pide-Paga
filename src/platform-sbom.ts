import type { Database } from './d1.js';
import { compiledSbom } from './platform-sbom-generated.js';

type Bom = { json: string; count: number; sha256: string };
type Build = {
  release: string;
  id: string;
  commit: string | null;
  lockSha256: string;
  generatedAt: string;
  runtime: Bom;
  complete: Bom;
};
const current: Build = compiledSbom;
const recent = new WeakMap<Database, { future: Promise<void>; retryAfter: number }>();
export const sbomPageSize = 12;
export const sbomId = (id: string) => id === 'actual' || /^[0-9a-f]{64}$/.test(id);
export function keepReleaseSbom(db: Database): Promise<void> {
  if (!current.commit) return Promise.resolve();
  const previous = recent.get(db);
  if (previous && previous.retryAfter > Date.now()) return previous.future;
  const entry = { future: Promise.resolve(), retryAfter: Number.POSITIVE_INFINITY };
  entry.future = (async () => {
    try {
      await db.batch([
        db
          .prepare(
            `INSERT INTO platform_release_sbom
        (id,release,commit_sha,lock_sha256,generated_at,runtime_count,complete_count,runtime_hash,complete_hash,runtime_bom,complete_bom)
        VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`,
          )
          .bind(
            current.id,
            current.release,
            current.commit,
            current.lockSha256,
            current.generatedAt,
            current.runtime.count,
            current.complete.count,
            current.runtime.sha256,
            current.complete.sha256,
            current.runtime.json,
            current.complete.json,
          ),
      ]);
    } catch {
      entry.retryAfter = Date.now() + 60_000;
    }
  })();
  recent.set(db, entry);
  return entry.future;
}
export async function sbomSummary(db: Database, page: number) {
  await keepReleaseSbom(db);
  type Row = {
    id: string;
    release: string;
    commit_sha: string;
    generated_at: string;
    runtime_count: number;
    complete_count: number;
  };
  let history: Row[];
  try {
    history = (
      await db
        .prepare(
          `SELECT id,release,commit_sha,generated_at,runtime_count,complete_count
      FROM platform_release_sbom WHERE id<>? ORDER BY generated_at DESC,id LIMIT ? OFFSET ?`,
        )
        .bind(current.id, sbomPageSize + 1, (page - 1) * sbomPageSize)
        .all<Row>()
    ).results;
  } catch {
    history = [];
  }
  return {
    active: {
      id: 'actual',
      release: current.release,
      commit_sha: current.commit,
      generated_at: current.generatedAt,
      runtime_count: current.runtime.count,
      complete_count: current.complete.count,
    },
    history: history.slice(0, sbomPageSize),
    page,
    next: history.length > sbomPageSize,
  };
}
export async function sbomDownload(db: Database, id: string, scope: 'runtime' | 'complete') {
  if (id === 'actual' || id === current.id) return { ...current[scope], release: current.release };
  if (!sbomId(id)) return null;
  try {
    const row = await db
      .prepare(
        `SELECT release,runtime_bom,runtime_count,runtime_hash,complete_bom,complete_count,complete_hash
      FROM platform_release_sbom WHERE id=?`,
      )
      .bind(id)
      .first<{
        release: string;
        runtime_bom: string;
        runtime_count: number;
        runtime_hash: string;
        complete_bom: string;
        complete_count: number;
        complete_hash: string;
      }>();
    if (!row) return null;
    return scope === 'runtime'
      ? {
          release: row.release,
          json: row.runtime_bom,
          count: row.runtime_count,
          sha256: row.runtime_hash,
        }
      : {
          release: row.release,
          json: row.complete_bom,
          count: row.complete_count,
          sha256: row.complete_hash,
        };
  } catch {
    return null;
  }
}
