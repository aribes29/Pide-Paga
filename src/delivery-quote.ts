import type { Database } from './d1.js';

export type DeliveryRules = { shipping_cents:number; free_shipping_cents:number|null; minimum_order_cents:number;
  lead_hours:number; radius_km:number; latitude:number|null; longitude:number|null };
export type Coverage = 'in_range'|'out_of_range'|'unverified';
export type DeliveryQuote = { rules:DeliveryRules; fee:number; readyAt:number; coverage:Coverage };
export async function deliveryRules(db:Database, slug:string):Promise<DeliveryRules|null> {
  return db.prepare('SELECT shipping_cents,free_shipping_cents,minimum_order_cents,lead_hours,radius_km,latitude,longitude FROM store_operating_settings WHERE store_slug=? AND home_delivery=1').bind(slug).first<DeliveryRules>();
}
export const shippingFee=(r:DeliveryRules,subtotal:number)=>r.free_shipping_cents!==null
  && r.free_shipping_cents>0 && subtotal>=r.free_shipping_cents?0:r.shipping_cents;

export type Position={lat:number;lng:number};
function valid({lat,lng}:Position) { return Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180; }
export function distanceKm(a:Position,b:Position) {
  const rad=Math.PI/180;
  const h=Math.sin((b.lat-a.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((b.lng-a.lng)*rad/2)**2;
  return 6371.0088*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
}
export const hasGeocoder=(r:DeliveryRules,key?:string)=>!!key&&r.latitude!==null&&r.longitude!==null&&valid({lat:r.latitude,lng:r.longitude});
export async function checkCoverage(r:DeliveryRules,address:string,key?:string,http:typeof fetch=fetch):Promise<Coverage>{
  if(!key||r.latitude===null||r.longitude===null||!valid({lat:r.latitude,lng:r.longitude}))return 'unverified';
  try {
    const url=new URL('https://maps.googleapis.com/maps/api/geocode/json');
    url.search=new URLSearchParams({address,components:'country:ES',key}).toString();
    const res=await http(url,{redirect:'error',signal:AbortSignal.timeout(3000)});
    if(!res.ok)return 'unverified';
    const data=await res.json() as {status?:string;results?:{partial_match?:boolean;geometry?:{location_type?:string;location?:Position}}[]};
    if(data.status!=='OK'||data.results?.length!==1)return 'unverified';
    const [hit]=data.results;
    const pos=hit.geometry?.location;
    if(hit.partial_match||hit.geometry?.location_type!=='ROOFTOP'||!pos||!valid(pos))return 'unverified';
    return distanceKm({lat:r.latitude,lng:r.longitude},pos)<=r.radius_km?'in_range':'out_of_range';
  }catch{return 'unverified';}
}