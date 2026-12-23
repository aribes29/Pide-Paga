import type { DeliveryRulesRepository } from '../application/delivery-coverage.ts';
import type { Database } from '../d1.ts';
import type { DeliveryRules } from '../domain/delivery-policy.ts';

/** Adaptador de salida para la configuración de reparto de cada comercio. */
export class D1DeliveryRulesRepository implements DeliveryRulesRepository {
  readonly #db: Database;

  constructor(db: Database) {
    this.#db = db;
  }

  async findEnabledByStore(slug: string): Promise<DeliveryRules | null> {
    return this.#db
      .prepare(
        'SELECT shipping_cents,free_shipping_cents,minimum_order_cents,lead_hours,radius_km,latitude,longitude FROM store_operating_settings WHERE store_slug=? AND home_delivery=1',
      )
      .bind(slug)
      .first<DeliveryRules>();
  }
}
