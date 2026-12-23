export type MerchantOrderScope = Readonly<{ slug: string; tokenHash: string; now: number }>;
export type MerchantOrderAction = 'trash' | 'restore' | 'purge' | 'accept-delivery';

/**
 * El adaptador comprueba estado, tienda, titular y sesión en la misma operación
 * de escritura. Retirar/restaurar/purgar solo afectan a la gestión del comercio:
 * no cancelan el pedido ni liberan stock.
 */
export interface MerchantOrderTransitionRepository {
  archived(scope: MerchantOrderScope, id: string): Promise<{ id: string } | null>;
  setTrashed(scope: MerchantOrderScope, id: string, trashed: boolean): Promise<boolean>;
  purgeFromMerchant(scope: MerchantOrderScope, id: string): Promise<boolean>;
  acceptDelivery(scope: MerchantOrderScope, id: string): Promise<boolean>;
}

export type MerchantOrderTransitionResult =
  | { status: 'changed'; action: MerchantOrderAction }
  | { status: 'unavailable' };

/** Vocabulario y transiciones de la gestión. No conoce rutas, HTTP ni D1. */
export class ManageMerchantOrder {
  readonly #repository: MerchantOrderTransitionRepository;

  constructor(repository: MerchantOrderTransitionRepository) {
    this.#repository = repository;
  }

  async canPurge(scope: MerchantOrderScope, id: string): Promise<boolean> {
    return Boolean(await this.#repository.archived(scope, id));
  }

  async execute(
    scope: MerchantOrderScope,
    id: string,
    action: MerchantOrderAction,
  ): Promise<MerchantOrderTransitionResult> {
    // No leer y después escribir: la decisión sobre concurrencia y permisos
    // corresponde a la condición atómica del repositorio.
    const changed = await (action === 'purge'
      ? this.#repository.purgeFromMerchant(scope, id)
      : action === 'accept-delivery'
        ? this.#repository.acceptDelivery(scope, id)
        : this.#repository.setTrashed(scope, id, action === 'trash'));
    return changed ? { status: 'changed', action } : { status: 'unavailable' };
  }
}
