export type PaymentId = 'bizum' | 'cash' | 'transfer';
export type PaymentOption = { id: PaymentId; recipient: string; instructions: string };
export type PaymentDraft = {
  enabled: string[];
  cash: boolean;
  phone: string;
  iban: string;
  bizumNote: string;
  transferNote: string;
};

export type PaymentConfigurationError =
  | 'invalid-method'
  | 'no-method'
  | 'invalid-phone'
  | 'invalid-iban'
  | 'cash-not-confirmed'
  | 'instructions-too-long';

const supported: readonly PaymentId[] = ['bizum', 'cash', 'transfer'];
const phoneOk = (value: string) => /^(?:\+34)?[67]\d{8}$/.test(value);
const clean = (s: string) => s.replace(/[\s-]/g, '');

export function validIban(value: string): boolean {
  if (
    !/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(value) ||
    (value.startsWith('ES') && value.length !== 24)
  )
    return false;
  let remainder = 0;
  for (const char of value.slice(4) + value.slice(0, 4))
    remainder =
      (remainder * (char >= 'A' ? 100 : 10) +
        (char >= 'A' ? char.charCodeAt(0) - 55 : Number(char))) %
      97;
  return remainder === 1;
}

function isStoredOption(value: unknown): value is PaymentOption {
  if (!value || typeof value !== 'object') return false;
  const x = value as Record<string, unknown>;
  return (
    typeof x.recipient === 'string' &&
    typeof x.instructions === 'string' &&
    (x.id === 'cash' ||
      (x.id === 'bizum' && phoneOk(x.recipient)) ||
      (x.id === 'transfer' && validIban(x.recipient)))
  );
}

/**
 * Política de métodos manuales. No conoce formularios, JSON, D1 ni pasarelas.
 * Tarjeta no es un método disponible: esta política no realiza cobros.
 */
export class ManualPaymentPolicy {
  readonly #options: readonly PaymentOption[];

  constructor(options: readonly PaymentOption[]) {
    this.#options = options.slice();
  }

  static fromStored(decoded: unknown): ManualPaymentPolicy {
    return new ManualPaymentPolicy(Array.isArray(decoded) ? decoded.filter(isStoredOption) : []);
  }

  static configure(
    draft: Readonly<PaymentDraft>,
  ): { policy: ManualPaymentPolicy } | { error: PaymentConfigurationError } {
    const { enabled } = draft;
    if (
      new Set(enabled).size !== enabled.length ||
      enabled.some((id) => !supported.some((method) => method === id))
    )
      return { error: 'invalid-method' };
    if (!enabled.length) return { error: 'no-method' };
    if (enabled.includes('bizum') && !phoneOk(clean(draft.phone)))
      return { error: 'invalid-phone' };
    if (enabled.includes('transfer') && !validIban(clean(draft.iban).toUpperCase()))
      return { error: 'invalid-iban' };
    if (enabled.includes('cash') && !draft.cash) return { error: 'cash-not-confirmed' };
    if ([draft.bizumNote, draft.transferNote].some((note) => note.length > 280))
      return { error: 'instructions-too-long' };

    // Mantiene el orden canónico del contrato persistido.
    const options = supported
      .filter((id) => enabled.includes(id))
      .map((id) => ({
        id,
        recipient:
          id === 'bizum'
            ? clean(draft.phone)
            : id === 'transfer'
              ? clean(draft.iban).toUpperCase()
              : '',
        instructions:
          id === 'bizum'
            ? draft.bizumNote.trim()
            : id === 'transfer'
              ? draft.transferNote.trim()
              : '',
      }));
    return { policy: new ManualPaymentPolicy(options) };
  }

  toSnapshot(): PaymentOption[] {
    return this.#options.slice();
  }

  /** El efectivo solo se admite para entrega a domicilio o punto concertado. */
  eligible(delivery: boolean): PaymentOption[] {
    return this.#options.filter((option) => option.id !== 'cash' || delivery);
  }

  /** Una única elección exacta; nunca se acepta un método repetido o no disponible. */
  select(delivery: boolean, values: readonly string[]): PaymentOption | undefined {
    return values.length === 1
      ? this.eligible(delivery).find((m) => m.id === values[0])
      : undefined;
  }
}
