import type {
  Coverage,
  DeliveryPolicy,
  DeliveryRules,
  Position,
} from '../domain/delivery-policy.ts';

/** Puerto de lectura: la aplicación no conoce el motor de almacenamiento. */
export interface DeliveryRulesRepository {
  findEnabledByStore(slug: string): Promise<DeliveryRules | null>;
}

/** El adaptador solo devuelve coordenadas verificadas o null si no hay certeza. */
export interface DeliveryGeocoder {
  locate(address: string): Promise<Position | null>;
}

/**
 * Caso de uso: comprobar una dirección.
 * Las reglas geométricas pertenecen al dominio; la consulta externa se inyecta.
 */
export class CheckDeliveryCoverage {
  readonly #geocoder?: DeliveryGeocoder;

  constructor(geocoder?: DeliveryGeocoder) {
    this.#geocoder = geocoder;
  }

  async execute(policy: DeliveryPolicy, address: string): Promise<Coverage> {
    if (!this.#geocoder || !policy.hasOrigin) {
      return 'unverified';
    }

    try {
      const destination = await this.#geocoder.locate(address);
      return policy.coverageAt(destination);
    } catch {
      // Un fallo de red nunca equivale a una dirección fuera del radio.
      return 'unverified';
    }
  }
}
