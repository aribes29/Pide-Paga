export type MeteredApi = 'browser' | 'translation' | 'maps' | 'whisper';
export interface ApiSpendPort {
  reserve(service: MeteredApi, upperBoundMicros: number, now: number): Promise<boolean>;
}
export class ApiSpendLimit extends Error {
  constructor() {
    super('Presupuesto mensual de API agotado o no verificable');
  }
}
/** An adapter may only supply an independently verified, conservative euro cost bound.
 * Unknown/uncertain cost is refused; unused reservation is not automatically released.
 * A verified free operation needs no paid budget and is still subject to its own quota. */
export async function executeMeteredApi<T>(
  budget: ApiSpendPort,
  service: MeteredApi,
  upperBoundMicros: number | null,
  now: number,
  request: () => Promise<T>,
): Promise<T> {
  if (upperBoundMicros === null || !Number.isSafeInteger(upperBoundMicros) || upperBoundMicros < 0)
    throw new ApiSpendLimit();
  if (upperBoundMicros > 0 && !(await budget.reserve(service, upperBoundMicros, now)))
    throw new ApiSpendLimit();
  return request();
}
