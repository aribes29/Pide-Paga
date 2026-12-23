import { InventoryStock, type StockLevels } from '../domain/inventory-stock.ts';

export { maxStockUnits, type StockLevels } from '../domain/inventory-stock.ts';

type StockFields = Pick<FormData, 'getAll'> | Pick<URLSearchParams, 'getAll'>;

/** Interpreta el formulario; las invariantes del inventario viven en el dominio. */
export function parseStockLevels(
  fields: StockFields,
  options: { allowEmpty?: boolean; previous?: boolean } = {},
): StockLevels | undefined {
  const count = (key: string): number | undefined => {
    const values = fields.getAll(key);

    if (options.allowEmpty && (values.length === 0 || (values.length === 1 && values[0] === ''))) {
      return 0;
    }

    if (values.length !== 1 || typeof values[0] !== 'string' || !/^\d{1,6}$/.test(values[0])) {
      return undefined;
    }

    return Number(values[0]);
  };

  const stock = count(options.previous ? 'previousStock' : 'stockUnits');
  const sale = count(options.previous ? 'previousSale' : 'saleUnits');

  if (stock === undefined || sale === undefined) {
    return undefined;
  }

  return InventoryStock.create(stock, sale)?.toSnapshot();
}

export function parseStockUnits(fields: URLSearchParams): number | undefined {
  const values = fields.getAll('quantity');

  if (values.length !== 1 || !/^\d{1,6}$/.test(values[0])) {
    return undefined;
  }

  const quantity = Number(values[0]);
  return InventoryStock.isValidAdjustment(quantity) ? quantity : undefined;
}
