import { ManualPaymentPolicy, type PaymentOption } from '../domain/manual-payment-policy.ts';

export type PaymentSelection = { config: string; option: PaymentOption };
export type PaymentState = { raw: string | null; options: PaymentOption[] };

/** Puerto de lectura: el caso de uso no conoce el motor de almacenamiento. */
export interface PaymentConfigRepository {
  readByStore(slug: string): Promise<string | null>;
}

export function readPayments(raw: string | null): PaymentOption[] {
  if (!raw) return [];
  try {
    return ManualPaymentPolicy.fromStored(JSON.parse(raw)).toSnapshot();
  } catch {
    return [];
  }
}

export class ReadStorePayments {
  readonly #repository: PaymentConfigRepository;

  constructor(repository: PaymentConfigRepository) {
    this.#repository = repository;
  }

  async execute(slug: string): Promise<PaymentState> {
    const raw = await this.#repository.readByStore(slug);
    return { raw, options: readPayments(raw) };
  }
}

export function eligiblePayments(state: PaymentState, delivery: boolean): PaymentOption[] {
  return new ManualPaymentPolicy(state.options).eligible(delivery);
}

/**
 * Conserva el JSON de configuración exacto, necesario para que el adaptador
 * de pedidos lo compruebe atómicamente antes de registrar el pedido.
 */
export function selectPayment(
  state: PaymentState,
  delivery: boolean,
  values: readonly string[],
): PaymentSelection | null {
  if (!state.raw) return null;
  const option = new ManualPaymentPolicy(state.options).select(delivery, values);
  return option ? { config: state.raw, option } : null;
}
