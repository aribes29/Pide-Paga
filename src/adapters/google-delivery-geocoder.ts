import type { DeliveryGeocoder } from '../application/delivery-coverage.ts';
import { isValidPosition, type Position } from '../domain/delivery-policy.ts';

type GeocodeResponse = {
  status?: string;
  results?: {
    partial_match?: boolean;
    geometry?: { location_type?: string; location?: Position };
  }[];
};

/** Adaptador de Google Maps: concentra el protocolo HTTP y el formato de su respuesta. */
export class GoogleDeliveryGeocoder implements DeliveryGeocoder {
  readonly #key: string;
  readonly #http: typeof fetch;

  constructor(key: string, http: typeof fetch = fetch) {
    this.#key = key;
    this.#http = http;
  }

  async locate(address: string): Promise<Position | null> {
    const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
    url.search = new URLSearchParams({
      address,
      components: 'country:ES',
      key: this.#key,
    }).toString();

    const response = await this.#http(url, {
      redirect: 'error',
      signal: AbortSignal.timeout(3000),
    });

    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as GeocodeResponse;

    if (data.status !== 'OK' || data.results?.length !== 1) {
      return null;
    }

    const [hit] = data.results;
    const position = hit.geometry?.location;

    // Una coincidencia parcial o aproximada no permite confirmar la cobertura.
    if (
      hit.partial_match ||
      hit.geometry?.location_type !== 'ROOFTOP' ||
      !position ||
      !isValidPosition(position)
    ) {
      return null;
    }

    return position;
  }
}
