import type { Coverage } from './delivery-policy.ts';

export type DeliveryPhase =
  | 'pending-out-of-range'
  | 'pending-unverified'
  | 'accepted'
  | 'scheduled'
  | 'store-confirmation';

/** Estado de reparto del pedido, incluido el caso de recibos históricos sin estado. */
export class OrderDeliveryState {
  readonly #raw: string | null;

  constructor(raw: string | null) {
    this.#raw = raw;
  }

  static initialStatus(coverage: Coverage): 'confirmed' | 'out_of_range' | 'unverified' {
    return coverage === 'in_range' ? 'confirmed' : coverage;
  }

  get phase(): DeliveryPhase {
    switch (this.#raw) {
      case 'out_of_range':
        return 'pending-out-of-range';
      case 'unverified':
        return 'pending-unverified';
      case 'accepted':
        return 'accepted';
      default:
        // Se mantiene el comportamiento histórico incluso para estados desconocidos.
        return this.#raw ? 'scheduled' : 'store-confirmation';
    }
  }

  get requiresAcceptance(): boolean {
    return this.#raw === 'out_of_range' || this.#raw === 'unverified';
  }

  get accepted(): boolean {
    return this.#raw === 'accepted';
  }

  /** No se muestran las instrucciones privadas del pago manual hasta aceptar un reparto pendiente. */
  get allowsPaymentDetails(): boolean {
    return !this.requiresAcceptance;
  }
}
