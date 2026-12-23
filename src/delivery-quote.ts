import type { Database } from './d1.ts';
import { DeliveryPolicy, type Coverage, type DeliveryRules } from './domain/delivery-policy.ts';
import { CheckDeliveryCoverage } from './application/delivery-coverage.ts';
import { D1DeliveryRulesRepository } from './adapters/d1-delivery-rules.ts';
import { GoogleDeliveryGeocoder } from './adapters/google-delivery-geocoder.ts';

export type { Coverage, DeliveryQuote, DeliveryRules, Position } from './domain/delivery-policy.ts';
export { distanceKm } from './domain/delivery-policy.ts';

/**
 * Fachada de compatibilidad para los consumidores actuales.
 * Compone dominio, caso de uso y adaptadores sin cambiar el contrato público.
 */
export async function deliveryRules(db: Database, slug: string): Promise<DeliveryRules | null> {
  const repository = new D1DeliveryRulesRepository(db);
  return repository.findEnabledByStore(slug);
}

export function shippingFee(rules: DeliveryRules, subtotal: number): number {
  return new DeliveryPolicy(rules).shippingFee(subtotal);
}

export function hasGeocoder(rules: DeliveryRules, key?: string): boolean {
  return Boolean(key) && new DeliveryPolicy(rules).hasOrigin;
}

export async function checkCoverage(
  rules: DeliveryRules,
  address: string,
  key?: string,
  http: typeof fetch = fetch,
): Promise<Coverage> {
  const policy = new DeliveryPolicy(rules);
  const geocoder = key ? new GoogleDeliveryGeocoder(key, http) : undefined;
  const useCase = new CheckDeliveryCoverage(geocoder);

  return useCase.execute(policy, address);
}
