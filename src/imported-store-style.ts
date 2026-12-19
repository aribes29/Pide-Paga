
import type {Database} from './d1.js';
import {appearanceCoverHeaders} from './noctiva-appearance.js';
import {inkOn} from './noctiva-theme-model.js';

export const importedAssetPath=/^\/comprar\/([a-z0-9]+(?:-[a-z0-9]+)*)\/marca\/(tema\.css|logo|cabecera)$/;
export async function renderImportedAsset(db:Database,slug:string,asset:string):Promise<Response>{
  if(asset==='tema.css'){
    const profile=await db.prepare('SELECT template,color,crop_x,crop_y FROM store_menu_imports WHERE slug=?').bind(slug)
      .first<{template:string;color:string;crop_x:number;crop_y:number}>();
    if(!profile||!/^#[\da-f]{6}$/i.test(profile.color))return new Response(null,{status:404});
    const {template,color,crop_x:x,crop_y:y}=profile;
    const background=template==='noctiva'?'#FFF6E9':template==='brasa'?'#FFF0D9':'#EAF3ED';
    const ink=inkOn(color), radius=template==='noctiva'?20:template==='brasa'?10:14;
    const css=`
      .commerce-ui.imported-shop{--accent:${color};--soft:${background};--hero:${color}}
      .commerce-ui.imported-shop .client-hero{color:${ink};background:${color}}
      .commerce-ui.imported-shop .client-hero .client-eyebrow{color:inherit}
      .commerce-ui.imported-shop .imported-cover{width:100%;height:100%;object-fit:cover;object-position:${x}% ${y}%}
      .commerce-ui.imported-shop .client-hero:has(.imported-cover) .store-identity{background:${color};padding:.5rem .85rem;border-radius:${radius}px}
      .commerce-ui.imported-shop .imported-logo{height:3rem;max-width:8rem;object-fit:contain;display:block;margin-bottom:.3rem}
      .commerce-ui.imported-shop .catalog-grid>li{background:${background};border-radius:${radius}px}
      .commerce-ui.imported-shop .client-quick button:not([disabled]),.commerce-ui.imported-shop .client-add-item{background:${color};color:${ink}}
    `;
    return new Response(css,{headers:{'Content-Type':'text/css; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  }
  const query=asset==='logo'?'SELECT logo AS bytes,logo_type AS type FROM store_menu_imports WHERE slug=?':
    'SELECT cover AS bytes,cover_type AS type FROM store_menu_imports WHERE slug=?';
  const picture=await db.prepare(query).bind(slug).first<{bytes:ArrayBuffer|null;type:string|null}>();
  if(!picture?.bytes||!picture.type||!/^image\/(webp|jpeg|png)$/.test(picture.type))return new Response(null,{status:404});
  return new Response(Uint8Array.from(new Uint8Array(picture.bytes)),{headers:appearanceCoverHeaders(picture.type)});
}
