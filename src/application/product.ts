import { maxPhotoBytes } from './photo-limit.ts';
export { maxPhotoBytes };
export const units = ['g','kg','ml','l','ud'] as const;
type Unit = typeof units[number];
type PhotoType = 'image/jpeg' | 'image/png' | 'image/webp';
export type NewProduct = Readonly<{
  name:string; shortName:string|null; badgeColor:string|null; description:string; ingredients:string|null; quantityMilli:number|null; unit:Unit|null;
  priceCents:number; photo:ArrayBuffer|null; photoType:PhotoType|null;
}>;

function decimal(raw:string, places:number):number | undefined {
  const match=/^(\d{1,6})(?:[,.](\d{1,3}))?$/.exec(raw);
  if (!match || (match[2]?.length ?? 0)>places) return;
  const n=Number(match[1])*10**places + Number((match[2]??'').padEnd(places,'0'));
  return n>0?n:undefined;
}

export const parseProductPrice=(raw:string):number|undefined=>decimal(raw.trim(),2);

export function imageType(b:Uint8Array):PhotoType | undefined {
  const matches=(bytes:readonly number[], offset=0)=>bytes.every((v,i)=>v===b[offset+i]);
  if (b.length>12 && matches([255,216,255]) && matches([255,217],b.length-2)) return 'image/jpeg';
  if (b.length>=45 && matches([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82])
      && matches([0,0,0,0,73,69,78,68,174,66,96,130],b.length-12)) return 'image/png';
  if (b.length>=20 && matches([82,73,70,70]) && matches([87,69,66,80,86,80,56],8)
      && [32,76,88].includes(b[15]) && new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(4,true)===b.length-8) return 'image/webp';
}
export type ProductFields = { [K in 'name'|'shortName'|'badgeColor'|'description'|'ingredients'|'quantity'|'unit'|'price']:string };
export type ProductResult = {product:NewProduct} | {error:string; fields:ProductFields};
export async function validateProduct(form:FormData):Promise<ProductResult> {
  const field=(key:string, max:number)=>{
    const entries=form.getAll(key);
    return entries.length===1 && typeof entries[0]==='string'?entries[0].trim().slice(0,max+1):'';
  };
  const fields={name:field('name',120),shortName:field('shortName',24),badgeColor:field('badgeColor',7),description:field('description',1000),ingredients:field('ingredients',1000),
    quantity:field('quantity',12),unit:field('unit',2),price:field('price',12)};
  const fail=(error:string)=>({error,fields});
  if (!fields.name || fields.name.length>120) return fail('Escribe un nombre de entre 1 y 120 caracteres.');
  if (!fields.description || fields.description.length>1000) return fail('Escribe una descripción de entre 1 y 1000 caracteres.');
  if (fields.ingredients.length>1000) return fail('Los ingredientes no pueden superar los 1000 caracteres.');
  const badgeSubmitted=form.has('shortName')||form.has('badgeColor');
  if (badgeSubmitted && (form.getAll('shortName').length!==1 || typeof form.get('shortName')!=='string' ||
      form.getAll('badgeColor').length!==1 || !/^#[0-9a-f]{6}$/i.test(fields.badgeColor)))
    return fail('Elige un color válido para el nombre corto.');
  if (fields.shortName.length>24 || /[\x00-\x1f\x7f]/.test(fields.shortName))
    return fail('Escribe un nombre corto de hasta 24 caracteres.');
  const unit=units.find(option=>option===fields.unit);
  const quantityMilli=fields.quantity ? decimal(fields.quantity,3) : null;
  if (fields.quantity && (!unit || !quantityMilli || (unit==='ud' && quantityMilli%1000!==0))) return fail('Indica una cantidad positiva y su unidad. Para unidades, usa un número entero.');
  const priceCents=parseProductPrice(fields.price);
  if (!priceCents) return fail('Indica un precio en euros mayor que cero, con hasta dos decimales.');
  const photos=form.getAll('photo'), entry=photos[0];
  const file=typeof entry==='string'?undefined:entry;
  if (photos.length>1 || (typeof entry==='string' && entry!=='') || (file && file.size>maxPhotoBytes))
    return fail('Selecciona una foto de hasta 1,5 MB.');
  if (file && file.size===0 && file.name) return fail('La foto está vacía. Elige otra o deja el campo sin rellenar.');
  const photo=file?.size ? await file.arrayBuffer() : null;
  const photoType=photo ? imageType(new Uint8Array(photo)) : null;
  if (photo && (!photoType || photoType!==file?.type)) return fail('Usa una foto válida en formato JPEG, PNG o WebP.');
  return {product:{name:fields.name,shortName:badgeSubmitted?fields.shortName:null,badgeColor:badgeSubmitted?fields.badgeColor.toUpperCase():null,description:fields.description,ingredients:fields.ingredients||null,
    quantityMilli:quantityMilli??null,unit:quantityMilli?unit??null:null,priceCents,photo,photoType:photoType??null}};
}
