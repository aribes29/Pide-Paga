import type { Database } from '../d1.js';
import type { ApiSpendPort, MeteredApi } from '../application/api-spending.js';
import { catalogTranslationPeriod } from '../application/catalog-translation-budget.js';

/** Integer micro-euros; a single conditional INSERT checks all providers atomically. */
export class D1ApiSpend implements ApiSpendPort {
  constructor(private readonly db: Database) {}
  async reserve(service: MeteredApi, micros: number, now: number) {
    if (
      !['browser', 'translation', 'maps', 'whisper'].includes(service) ||
      !Number.isSafeInteger(micros) ||
      micros <= 0 ||
      micros > 999999990000 ||
      !Number.isSafeInteger(now) ||
      now < 0
    )
      return false;
    try {
      const period = catalogTranslationPeriod(now);
      if (!Number.isSafeInteger(period) || period < 0) return false;
      const id = crypto.randomUUID();
      const result = await this.db
        .prepare(
          `INSERT INTO platform_api_spend(reservation_id,service,period,reserved_micros,created_at)
        SELECT ?,?,?,?,? WHERE ?+(SELECT COALESCE(SUM(reserved_micros),0) FROM platform_api_spend WHERE period=?)
        <=(SELECT monthly_cents*10000 FROM platform_api_budget WHERE id=1) RETURNING reservation_id`,
        )
        .bind(id, service, period, micros, now, micros, period)
        .first<{ reservation_id: string }>();
      return result?.reservation_id === id;
    } catch {
      return false;
    }
  }
}
