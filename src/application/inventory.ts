export const maxStockUnits=999_999;

export type StockLevels = Readonly<{stock:number;sale:number}>;
type StockFields = Pick<FormData,'getAll'> | Pick<URLSearchParams,'getAll'>;

export function parseStockLevels(fields:StockFields, options:{allowEmpty?:boolean;previous?:boolean}={}):StockLevels|undefined {
  const count=(key:string):number|undefined=>{
    const values=fields.getAll(key);
    if(options.allowEmpty && (values.length===0 || (values.length===1 && values[0]==='')))return 0;
    if(values.length!==1 || typeof values[0]!=='string' || !/^\d{1,6}$/.test(values[0]))return;
    const value=Number(values[0]);
    return value<=maxStockUnits?value:undefined;
  };
  const stock=count(options.previous?'previousStock':'stockUnits');
  const sale=count(options.previous?'previousSale':'saleUnits');
  return stock!==undefined && sale!==undefined && sale<=stock ? {stock,sale} : undefined;
}

export function parseStockUnits(fields:URLSearchParams):number | undefined {
  const values=fields.getAll('quantity');
  if (values.length!==1 || !/^\d{1,6}$/.test(values[0])) return;
  const quantity=Number(values[0]);
  return quantity>=1&&quantity<=maxStockUnits?quantity:undefined;
}
