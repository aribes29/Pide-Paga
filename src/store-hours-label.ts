import type { Database } from './d1.js';

const labels:Readonly<Record<string,string>>={mon:'lun',tue:'mar',wed:'mié',thu:'jue',fri:'vie',sat:'sáb',sun:'dom'};
const time=/^(?:[01]\d|2[0-3]):[0-5]\d$/;

/** This is the shop's published weekly schedule, not the pickup partner's hours. */
export async function configuredShopHoursLabel(db:Database, slug:string):Promise<string|undefined> {
  const row=await db.prepare('SELECT hours_json FROM store_operating_settings WHERE store_slug=?').bind(slug).first<{hours_json:string}>();
  if(!row)return;
  let schedule:unknown;
  try{schedule=JSON.parse(row.hours_json);}catch{return;}
  if(!schedule||typeof schedule!=='object')return;
  const active:string[]=[];
  for(const [key,label] of Object.entries(labels)){
    const day=(schedule as Record<string,unknown>)[key];
    if(!day||typeof day!=='object'||!('closed' in day)||day.closed!==false)continue;
    const valid=(slot:unknown)=>{
      if(!slot||typeof slot!=='object'||!('start' in slot)||!('end' in slot)||
        typeof slot.start!=='string'||typeof slot.end!=='string'||!time.test(slot.start)||!time.test(slot.end)||slot.start>=slot.end)return '';
      return slot.start+'–'+slot.end;
    };
    const first='first' in day?valid(day.first):'';
    const second='second' in day?valid(day.second):'';
    if(first)active.push(label+' '+first+(second?' y '+second:''));
  }
  return active.length?active.join(' · '):undefined;
}
