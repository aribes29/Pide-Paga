/** Estado del inventario de un producto: las unidades a la venta forman parte del stock. */
export const maxStockUnits = 999_999;

export type StockLevels = Readonly<{ stock: number; sale: number }>;

function isValidLevel(units: number): boolean {
  return Number.isInteger(units) && units >= 0 && units <= maxStockUnits;
}

export class InventoryStock {
  readonly #stock: number;
  readonly #sale: number;

  private constructor(stock: number, sale: number) {
    // Comprobación también al construir en ejecución, no solo en el sistema de tipos.
    if (!InventoryStock.#validLevels(stock, sale)) {
      throw new RangeError('Niveles de inventario inválidos.');
    }

    this.#stock = stock;
    this.#sale = sale;
  }

  static #validLevels(stock: number, sale: number): boolean {
    return isValidLevel(stock) && isValidLevel(sale) && sale <= stock;
  }

  static create(stock: number, sale: number): InventoryStock | undefined {
    if (!InventoryStock.#validLevels(stock, sale)) {
      return undefined;
    }

    return new InventoryStock(stock, sale);
  }

  /** Las cantidades usadas para incrementar o reducir el inventario deben ser positivas. */
  static isValidAdjustment(units: number): boolean {
    return isValidLevel(units) && units > 0;
  }

  get stock(): number {
    return this.#stock;
  }

  get sale(): number {
    return this.#sale;
  }

  /** Contrato de datos compatible con los adaptadores actuales, sin exponer el estado interno. */
  toSnapshot(): StockLevels {
    return { stock: this.#stock, sale: this.#sale };
  }
}
