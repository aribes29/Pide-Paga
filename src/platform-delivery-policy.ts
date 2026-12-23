import type { Database } from './d1.js';

export const DELIVERY_RADIUS_CEILING = 500;

export async function platformDeliveryRadius(db: Database): Promise<number> {
  return (
    (
      await db
        .prepare('SELECT max_km FROM platform_delivery_policy WHERE id=1')
        .bind()
        .first<{ max_km: number }>()
    )?.max_km ?? DELIVERY_RADIUS_CEILING
  );
}

export function parseDeliveryRadiusLimit(value: string): number | null {
  const km = Number(value);
  return /^[1-9][0-9]{0,2}$/.test(value) && km <= DELIVERY_RADIUS_CEILING ? km : null;
}
