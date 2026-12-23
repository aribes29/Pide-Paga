import type { PaymentConfigRepository } from '../application/store-payment-state.ts';
import type { Database } from '../d1.ts';

/** Adaptador de salida: lectura de la configuración persistida de un comercio. */
export class D1PaymentConfigRepository implements PaymentConfigRepository {
  readonly #db: Database;

  constructor(db: Database) {
    this.#db = db;
  }

  async readByStore(slug: string): Promise<string | null> {
    const row = await this.#db
      .prepare('SELECT payment_json FROM store_operating_settings WHERE store_slug=?')
      .bind(slug)
      .first<{ payment_json: string | null }>();
    return row?.payment_json ?? null;
  }
}
