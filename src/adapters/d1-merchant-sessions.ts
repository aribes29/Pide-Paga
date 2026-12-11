import type { AuthorizedStore, MerchantSessions } from '../application/open-merchant-session.js';
import type { Database } from '../d1.js';

export function d1MerchantSessions(db: Database): MerchantSessions {
  return {
    async openForMember(record) {
      const statements = [db.prepare('DELETE FROM merchant_account_sessions WHERE idle<=?').bind(record.now)];
      if (record.invitedStore) {
        statements.push(db.prepare("INSERT INTO store_memberships(store_slug,google_subject,access_role) SELECT slug,?,'owner' FROM stores WHERE slug=? ON CONFLICT DO NOTHING")
          .bind(record.subject, record.invitedStore));
      }
      statements.push(db.prepare('INSERT INTO merchant_account_sessions(token_hash,google_subject,idle,absolute) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM store_memberships WHERE google_subject=?)')
        .bind(record.tokenHash, record.subject, record.idleExpiresAt, record.absoluteExpiresAt, record.subject));
      if (record.previousTokenHash) {
        statements.push(db.prepare('DELETE FROM merchant_account_sessions WHERE token_hash=? AND EXISTS(SELECT 1 FROM merchant_account_sessions WHERE token_hash=?)')
          .bind(record.previousTokenHash, record.tokenHash));
      }
      await db.batch(statements);
      return (await db.prepare('SELECT 1 FROM merchant_account_sessions WHERE token_hash=?').bind(record.tokenHash).first()) !== null;
    },
    async listBySession(tokenHash, now) {
      // One query: NULL slug marks a valid session with no current memberships.
      const {results}=await db.prepare(`SELECT s.slug,s.name,m.access_role AS accessRole FROM merchant_account_sessions AS a
        LEFT JOIN store_memberships AS m ON m.google_subject=a.google_subject
        LEFT JOIN stores AS s ON s.slug=m.store_slug
        WHERE a.token_hash=? AND a.idle>? AND a.absolute>? ORDER BY s.name COLLATE NOCASE,s.slug`)
        .bind(tokenHash,now,now).all<{slug:string|null; name:string|null;accessRole?:AuthorizedStore['accessRole']}>();
      if (!results.length) return null;
      return results.flatMap(r=>typeof r.slug==='string' && typeof r.name==='string' ? [{slug:r.slug,name:r.name,accessRole:r.accessRole}] : []);
    },
    async revoke(tokenHash) {
      await db.batch([db.prepare('DELETE FROM merchant_account_sessions WHERE token_hash=?').bind(tokenHash)]);
    },
  };
}
