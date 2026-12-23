/**
 * Reglas de negocio del reparto, independientes de D1 y de cualquier servicio de mapas.
 * La distancia se expresa en km y los importes, en céntimos enteros.
 */
export type DeliveryRules = {
  shipping_cents: number;
  free_shipping_cents: number | null;
  minimum_order_cents: number;
  lead_hours: number;
  radius_km: number;
  latitude: number | null;
  longitude: number | null;
};

export type Position = { lat: number; lng: number };

export type Coverage = 'in_range' | 'out_of_range' | 'unverified';

export type DeliveryQuote = {
  rules: DeliveryRules;
  fee: number;
  readyAt: number;
  coverage: Coverage;
};

export function isValidPosition({ lat, lng }: Position): boolean {
  return (
    Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
  );
}

/** Fórmula de Haversine: no necesita red ni conoce el proveedor de coordenadas. */
export function distanceKm(a: Position, b: Position): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;

  return 6371.0088 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
}

export class DeliveryPolicy {
  readonly #rules: Readonly<DeliveryRules>;

  constructor(rules: Readonly<DeliveryRules>) {
    // Conservamos una copia privada para que modificar el DTO no altere la política.
    this.#rules = Object.freeze({ ...rules });
  }

  shippingFee(subtotal: number): number {
    const threshold = this.#rules.free_shipping_cents;
    const freeDelivery = threshold !== null && threshold > 0 && subtotal >= threshold;

    return freeDelivery ? 0 : this.#rules.shipping_cents;
  }

  get minimumOrderCents(): number {
    return this.#rules.minimum_order_cents;
  }

  readyAt(now: number): number {
    return now + this.#rules.lead_hours * 3600000;
  }

  toSnapshot(): DeliveryRules {
    return { ...this.#rules };
  }

  get hasOrigin(): boolean {
    return this.#origin() !== null;
  }

  coverageAt(destination: Position | null): Coverage {
    const origin = this.#origin();

    if (origin === null || destination === null || !isValidPosition(destination)) {
      return 'unverified';
    }

    return distanceKm(origin, destination) <= this.#rules.radius_km ? 'in_range' : 'out_of_range';
  }

  #origin(): Position | null {
    const { latitude, longitude } = this.#rules;

    if (latitude === null || longitude === null) {
      return null;
    }

    const position = { lat: latitude, lng: longitude };
    return isValidPosition(position) ? position : null;
  }
}
