import type { Database } from '../d1.js';
import { brasaSlug } from '../brasa.js';

export type CustomerStore = {slug:string; name:string};
export type CustomerProduct = {id:string;name:string;description:string;quantity_milli:number|null;unit:string|null;price_cents:number;sale_units:number;has_photo:number;has_extras:number};
export type CustomerDetail = CustomerProduct & {ingredients:string|null};
export type CustomerExtra = {id:string;name:string;label:string;price_cents:number;has_photo:number;photo_revision:number};
type CartItem = {id:string;name:string|null;price_cents:number;sale_units:number;units:number;variant:string;extras_label:string;extras_snapshot:string;quantity_milli:number|null;unit:string|null;has_photo:number;available:boolean};
const available='deleted_at IS NULL AND catalog_visible=1';
const extraId=/^[a-z0-9_][a-z0-9_-]{0,31}$/;
function variantKey(extras:readonly string[]) {
  if(extras.length>8 || extras.some(id=>!extraId.test(id)) || new Set(extras).size!==extras.length)return null;
  return JSON.stringify([...extras].sort());
}

export const customerCatalog=(db:Database)=>({
  async stores() {
    return (await db.prepare('SELECT slug,name FROM stores ORDER BY name COLLATE NOCASE,slug').bind().all<CustomerStore>()).results;
  },
  store(slug:string) {
    return db.prepare('SELECT slug,name FROM stores WHERE slug=?').bind(slug).first<CustomerStore>();
  },
  async categories(slug:string) {
    const {results}=await db.prepare(`SELECT DISTINCT catalog_category AS name FROM store_products
      WHERE store_slug=? AND ${available} AND catalog_category IS NOT NULL AND catalog_category<>'' ORDER BY name`)
      .bind(slug).all<{name:string}>();
    const names=results.map(r=>r.name);
    if(slug!==brasaSlug)return names;
    const order=['Principales','Para compartir','Bebidas','Postres'];
    return [...order.filter(name=>names.includes(name)),...names.filter(name=>!order.includes(name))];
  },
  async list(slug:string,page:number,category:string|null) {
    const {results}=await db.prepare(`SELECT id,name,description,quantity_milli,unit,price_cents,sale_units,(photo_type IS NOT NULL) AS has_photo,
        EXISTS(SELECT 1 FROM store_available_product_extras e WHERE e.store_slug=store_products.store_slug AND e.product_id=store_products.id) AS has_extras
      FROM store_products WHERE store_slug=? AND ${available} AND (? IS NULL OR catalog_category=?) ORDER BY created_at DESC,id DESC LIMIT 25 OFFSET ?`)
      .bind(slug,category,category,(page-1)*24).all<CustomerProduct>();
    return {products:results.slice(0,24),next:results.length>24};
  },
  async availability(slug:string,ids:readonly string[],detail:string|null) {
    // IDs are bounded at the HTTP edge. Only live customer catalogue rows are returned.
    const {results:products}=await db.prepare(`SELECT id,sale_units FROM store_products
      WHERE store_slug=? AND ${available} AND id IN (SELECT value FROM json_each(?))`)
      .bind(slug,JSON.stringify(ids)).all<{id:string;sale_units:number}>();
    if(!detail||!products.some(p=>p.id===detail))return {products,extras:[]};
    const {results:extras}=await db.prepare(`SELECT e.id,0 AS sold_out FROM store_product_extras e
      JOIN store_products p ON p.id=e.product_id
      WHERE p.store_slug=?1 AND p.id=?2 AND p.deleted_at IS NULL AND p.catalog_visible=1
      UNION ALL SELECT x.id,x.sold_out FROM store_extras x
      WHERE x.store_slug=?1 AND x.active=1 AND EXISTS(SELECT 1 FROM store_products p
        WHERE p.store_slug=?1 AND p.id=?2 AND p.deleted_at IS NULL AND p.catalog_visible=1)`)
      .bind(slug,detail).all<{id:string;sold_out:number}>();
    return {products,extras};
  },
  detail(slug:string,id:string) {
    return db.prepare(`SELECT id,name,description,ingredients,quantity_milli,unit,price_cents,sale_units,(photo_type IS NOT NULL) AS has_photo,
      EXISTS(SELECT 1 FROM store_available_product_extras e WHERE e.store_slug=store_products.store_slug AND e.product_id=store_products.id) AS has_extras
      FROM store_products WHERE store_slug=? AND id=? AND ${available}`).bind(slug,id).first<CustomerDetail>();
  },
  photo(slug:string,id:string) {
    return db.prepare(`SELECT photo,photo_type FROM store_products
      WHERE store_slug=? AND id=? AND ${available} AND photo_type IS NOT NULL`).bind(slug,id)
      .first<{photo:Uint8Array|number[]|ArrayBuffer;photo_type:'image/png'|'image/jpeg'|'image/webp'}>();
  },
  async extras(slug:string,id:string) {
    const {results}=await db.prepare(`SELECT e.id,e.name,e.label,e.price_cents,e.has_photo,coalesce(x.photo_revision,1) AS photo_revision FROM store_available_product_extras e
      JOIN store_products p ON p.id=e.product_id LEFT JOIN store_extras x ON x.store_slug=e.store_slug AND x.id=e.id
      WHERE p.store_slug=? AND p.id=? AND e.store_slug=p.store_slug
      AND p.deleted_at IS NULL AND p.catalog_visible=1 ORDER BY e.label COLLATE NOCASE,e.id`).bind(slug,id).all<CustomerExtra>();
    return results;
  },
  async cart(session:string,slug:string):Promise<CartItem[]> {
    const {results}=await db.prepare(`SELECT c.product_id AS id,c.name,c.price_cents,c.sale_units,c.units,c.variant,c.extras_label,
      CASE WHEN c.store_slug='noctiva' THEN (
        SELECT json_group_array(json(with_label)) FROM (
          SELECT json_set(j.value,'$.label',coalesce(e.label,json_extract(j.value,'$.name'))) AS with_label
          FROM json_each(c.extras_snapshot) j LEFT JOIN store_available_product_extras e
            ON e.store_slug=c.store_slug AND e.product_id=c.product_id AND e.id=json_extract(j.value,'$.id')
          ORDER BY CAST(j.key AS INTEGER)
        )
      ) ELSE c.extras_snapshot END AS extras_snapshot,c.available,
      p.quantity_milli,p.unit,(p.photo_type IS NOT NULL) AS has_photo
      FROM customer_cart_priced c LEFT JOIN store_products p ON p.store_slug=c.store_slug AND p.id=c.product_id AND p.deleted_at IS NULL AND p.catalog_visible=1
      WHERE c.session_hash=? AND c.store_slug=? ORDER BY c.name COLLATE NOCASE,c.product_id,c.variant`)
      .bind(session,slug).all<Omit<CartItem,'available'>&{available:number}>();
    return results.map(row=>({...row,available:row.available===1}));
  },
  remove(session:string,slug:string,id:string,now:number,variant='[]') {
    return db.prepare(`DELETE FROM customer_cart_items WHERE session_hash=? AND store_slug=? AND product_id=? AND variant=?
      AND EXISTS (SELECT 1 FROM customer_sessions WHERE token_hash=? AND idle>? AND absolute>?) RETURNING product_id,units`)
      .bind(session,slug,id,variant,session,now,now).first<{product_id:string;units:number}>();
  },
  adjust(session:string,slug:string,id:string,variant:string,expected:number,step:1|-1,now:number) {
    // Decreases can resolve a shortage. Increases recheck all variants and the current
    // sellable stock before changing the expected cart line, in the same statement.
    return db.prepare(`UPDATE customer_cart_items AS line SET units=units+?1
      WHERE session_hash=?2 AND store_slug=?3 AND product_id=?4 AND variant=?5
      AND units=?6 AND units+?1 BETWEEN 1 AND 999999
      AND EXISTS (SELECT 1 FROM customer_sessions WHERE token_hash=?2 AND idle>?7 AND absolute>?7)
      AND (?1<0 OR EXISTS (SELECT 1 FROM store_products p WHERE p.store_slug=?3 AND p.id=?4
        AND p.deleted_at IS NULL AND p.catalog_visible=1
        AND min(p.sale_units,p.stock_units)>=?1+(SELECT sum(c.units) FROM customer_cart_items c
          WHERE c.session_hash=?2 AND c.store_slug=?3 AND c.product_id=?4)
        AND json_array_length(?5)=(SELECT count(*) FROM json_each(?5) j JOIN store_available_product_extras e
          ON e.store_slug=?3 AND e.product_id=?4 AND e.id=j.value)))
      RETURNING units`).bind(step,session,slug,id,variant,expected,now).first<{units:number}>();
  },
  add(session:string,slug:string,id:string,units:number,now:number,extras:readonly string[]=[], onlyIfAbsent=false) {
    const variant=variantKey(extras);
    if(variant===null||!Number.isSafeInteger(units)||units<=0||units>999999)return Promise.resolve(null);
    // INSERT and the combined-unit stock test are one statement. The same product
    // cannot exceed stock by distributing quantities across different variants.
    return db.prepare(`INSERT INTO customer_cart_items(session_hash,store_slug,product_id,units,name_at_add,variant)
      SELECT ?1,p.store_slug,p.id,?2,p.name,?3 FROM store_products p
      WHERE p.store_slug=?4 AND p.id=?5 AND p.deleted_at IS NULL AND p.catalog_visible=1
      AND min(p.sale_units,p.stock_units)>=?2+coalesce((SELECT sum(c.units) FROM customer_cart_items c
        WHERE c.session_hash=?1 AND c.store_slug=?4 AND c.product_id=?5),0)
      AND json_array_length(?3)=(SELECT count(*) FROM json_each(?3) j JOIN store_available_product_extras e ON e.store_slug=p.store_slug AND e.product_id=p.id AND e.id=j.value)
      AND EXISTS (SELECT 1 FROM customer_sessions WHERE token_hash=?1 AND idle>?6 AND absolute>?6)
      AND (?7=0 OR NOT EXISTS (SELECT 1 FROM customer_cart_items WHERE session_hash=?1 AND store_slug=?4 AND product_id=?5 AND variant=?3))
      AND (EXISTS (SELECT 1 FROM customer_cart_items WHERE session_hash=?1 AND store_slug=?4 AND product_id=?5 AND variant=?3) OR
           (SELECT count(*) FROM customer_cart_items WHERE session_hash=?1 AND store_slug=?4)<50)
      ON CONFLICT(session_hash,store_slug,product_id,variant) DO UPDATE SET units=customer_cart_items.units+excluded.units,name_at_add=excluded.name_at_add
      RETURNING units`).bind(session,units,variant,slug,id,now,Number(onlyIfAbsent)).first<{units:number}>();
  },
});
