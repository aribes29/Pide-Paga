import type { AuthorizedStore, MerchantSessions } from '../application/open-merchant-session.js';
import type { Database } from '../d1.js';

export function d1MerchantSessions(db: Database): MerchantSessions {
  return {
    async openForMember(record) {
      const statements = [
        db.prepare('DELETE FROM merchant_account_sessions WHERE idle<=?').bind(record.now),
      ];
      if (record.invitedStore) {
        statements.push(
          db
            .prepare(
              `INSERT INTO store_memberships(store_slug,google_subject,access_role)
          SELECT s.slug,?,'owner' FROM stores s WHERE s.slug=? AND s.platform_trashed_at IS NULL AND
           (s.slug<>'noctiva' OR (NOT EXISTS(SELECT 1 FROM store_memberships m WHERE m.store_slug=s.slug AND m.access_role='owner')
             AND NOT EXISTS(SELECT 1 FROM noctiva_team_people p WHERE p.email=? OR p.subject=?)))
          ON CONFLICT DO NOTHING`,
            )
            .bind(
              record.subject,
              record.invitedStore,
              record.verifiedEmail ?? null,
              record.subject,
            ),
        );
      }
      if (record.bootstrapCreator)
        statements.push(
          db
            .prepare(
              'INSERT INTO store_creators(google_subject,platform_admin) VALUES (?,1) ON CONFLICT DO NOTHING',
            )
            .bind(record.subject),
        );
      if (record.verifiedEmail) {
        statements.push(
          db
            .prepare(
              `UPDATE managed_store_access SET google_subject=?
          WHERE email=? AND google_subject IS NULL
          AND EXISTS(SELECT 1 FROM stores WHERE slug=managed_store_access.store_slug AND platform_trashed_at IS NULL) AND (store_slug<>'noctiva' OR NOT EXISTS(
            SELECT 1 FROM noctiva_team_people p WHERE p.email=managed_store_access.email OR p.subject=?
          )) AND NOT EXISTS(
            SELECT 1 FROM store_memberships m WHERE m.store_slug=managed_store_access.store_slug AND m.google_subject=?
          )`,
            )
            .bind(record.subject, record.verifiedEmail, record.subject, record.subject),
        );
        statements.push(
          db
            .prepare(
              `INSERT INTO store_memberships(store_slug,google_subject,access_role)
          SELECT store_slug,?,'staff' FROM managed_store_access
          WHERE email=? AND google_subject=?
          AND EXISTS(SELECT 1 FROM stores WHERE slug=managed_store_access.store_slug AND platform_trashed_at IS NULL) AND (store_slug<>'noctiva' OR NOT EXISTS(
            SELECT 1 FROM noctiva_team_people p WHERE p.email=managed_store_access.email OR p.subject=managed_store_access.google_subject
          )) ON CONFLICT DO NOTHING`,
            )
            .bind(record.subject, record.verifiedEmail, record.subject),
        );
      }
      statements.push(
        db
          .prepare(
            `INSERT INTO merchant_account_sessions(token_hash,google_subject,idle,absolute,idle_duration_ms)
        SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM store_memberships WHERE google_subject=?)
        OR EXISTS(SELECT 1 FROM store_creators WHERE google_subject=? AND enabled=1)
        OR EXISTS(SELECT 1 FROM noctiva_team_people WHERE email=? AND status='pending' AND expires_at>? AND (subject IS NULL OR subject=?))
        OR EXISTS(SELECT 1 FROM platform_owner_invites WHERE email=? AND expires_at>? AND accepted_subject IS NULL)`,
          )
          .bind(
            record.tokenHash,
            record.subject,
            record.idleExpiresAt,
            record.absoluteExpiresAt,
            record.idleDurationMs,
            record.subject,
            record.subject,
            record.verifiedEmail ?? null,
            record.now,
            record.subject,
            record.verifiedEmail ?? null,
            record.now,
          ),
      );
      if (record.verifiedEmail)
        statements.push(
          db
            .prepare(
              `INSERT INTO noctiva_verified_merchant_emails(subject,email)
        SELECT ?,? WHERE EXISTS(SELECT 1 FROM merchant_account_sessions WHERE token_hash=?)
        ON CONFLICT(subject) DO UPDATE SET email=excluded.email`,
            )
            .bind(record.subject, record.verifiedEmail, record.tokenHash),
        );
      if (record.previousTokenHash) {
        statements.push(
          db
            .prepare(
              'DELETE FROM merchant_account_sessions WHERE token_hash=? AND EXISTS(SELECT 1 FROM merchant_account_sessions WHERE token_hash=?)',
            )
            .bind(record.previousTokenHash, record.tokenHash),
        );
      }
      await db.batch(statements);
      return (
        (await db
          .prepare('SELECT 1 FROM merchant_account_sessions WHERE token_hash=?')
          .bind(record.tokenHash)
          .first()) !== null
      );
    },
    async listBySession(tokenHash, now) {
      // One query: NULL slug marks a valid session with no current memberships.
      const { results } = await db
        .prepare(
          `SELECT s.slug,s.name,m.access_role AS accessRole FROM merchant_account_sessions AS a
        LEFT JOIN store_memberships AS m ON m.google_subject=a.google_subject
          AND (m.store_slug<>'noctiva' OR NOT EXISTS(SELECT 1 FROM noctiva_revoked_merchant_sessions r WHERE r.token_hash=a.token_hash))
        LEFT JOIN stores AS s ON s.slug=m.store_slug AND s.platform_trashed_at IS NULL
        WHERE a.token_hash=? AND a.idle>? AND a.absolute>? ORDER BY s.name COLLATE NOCASE,s.slug`,
        )
        .bind(tokenHash, now, now)
        .all<{
          slug: string | null;
          name: string | null;
          accessRole?: AuthorizedStore['accessRole'];
        }>();
      if (!results.length) return null;
      return results.flatMap((r) =>
        typeof r.slug === 'string' && typeof r.name === 'string'
          ? [{ slug: r.slug, name: r.name, accessRole: r.accessRole }]
          : [],
      );
    },
    async revoke(tokenHash) {
      await db.batch([
        db.prepare('DELETE FROM merchant_account_sessions WHERE token_hash=?').bind(tokenHash),
      ]);
    },
  };
}
