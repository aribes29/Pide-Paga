export const maxStockUnits=999_999;

export function parseStockUnits(fields:URLSearchParams):number | undefined {
  const values=fields.getAll('quantity');
  if (values.length!==1 || !/^\d{1,6}$/.test(values[0])) return;
  const quantity=Number(values[0]);
  return quantity>=1&&quantity<=maxStockUnits?quantity:undefined;
}
