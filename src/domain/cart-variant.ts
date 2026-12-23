const extraId = /^[a-z0-9_][a-z0-9_-]{0,31}$/;
const maxExtras = 8;

/** Identidad estable de una línea de carrito. El orden de extras no crea otra variante. */
export class CartVariant {
  readonly #extras: readonly string[];
  readonly #key: string;

  private constructor(extras: readonly string[]) {
    this.#extras = Object.freeze([...extras].sort());
    this.#key = JSON.stringify(this.#extras);
  }

  static fromSelection(extras: readonly string[]): CartVariant | null {
    if (
      extras.length > maxExtras ||
      extras.some((id) => !extraId.test(id)) ||
      new Set(extras).size !== extras.length
    )
      return null;
    return new CartVariant(extras);
  }

  /**
   * Una variante existente debe recibirse en la representación canónica exacta.
   * No se normalizan claves de otras líneas ni serializaciones ambiguas.
   */
  static fromKey(key: string): CartVariant | null {
    if (key.length > 300) return null;
    let decoded: unknown;
    try {
      decoded = JSON.parse(key);
    } catch {
      return null;
    }
    if (!Array.isArray(decoded) || decoded.some((id) => typeof id !== 'string')) return null;
    const variant = CartVariant.fromSelection(decoded);
    return variant?.key === key ? variant : null;
  }

  /** La selección de la ficha solo contiene extras ofrecidos; D1 revalida al escribir. */
  static selectionAvailable(
    extras: readonly string[],
    available: readonly { id: string }[],
  ): boolean {
    return (
      extras.length <= maxExtras &&
      new Set(extras).size === extras.length &&
      extras.every((key) => available.some((extra) => extra.id === key))
    );
  }

  get key(): string {
    return this.#key;
  }

  get extras(): readonly string[] {
    return this.#extras;
  }
}
