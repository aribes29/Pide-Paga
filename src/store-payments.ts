
import type {Database} from './d1.js';

export const paymentMethods=[
  {id:'bizum',name:'Bizum',icon:'B',description:'Pago inmediato por tu cuenta.'},
  {id:'card',name:'Tarjeta',icon:'▤',description:'No disponible hasta configurar una pasarela.'},
  {id:'cash',name:'Efectivo al entregar',icon:'€',description:'Solo a domicilio y puntos concertados.'},
  {id:'transfer',name:'Transferencia',icon:'▥',description:'Con antelación, tras recibir el pedido.'},
] as const;
export type PaymentId='bizum'|'cash'|'transfer';
export type PaymentOption={id:PaymentId;recipient:string;instructions:string};
export type PaymentSelection={config:string;option:PaymentOption};
export type PaymentState={raw:string|null;options:PaymentOption[]};
export type PaymentDraft={enabled:string[];cash:boolean;phone:string;iban:string;bizumNote:string;transferNote:string};
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]??c);
const phoneOk=(value:string)=>/^(?:\+34)?[67]\d{8}$/.test(value);
export function validIban(value:string):boolean{
  if(!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(value)||value.startsWith('ES')&&value.length!==24)return false;
  let remainder=0;
  for(const char of value.slice(4)+value.slice(0,4))
    remainder=(remainder*(char>='A'?100:10)+(char>='A'?char.charCodeAt(0)-55:Number(char)))%97;
  return remainder===1;
}
export function readPayments(raw:string|null):PaymentOption[]{
  if(!raw)return [];
  try{
    const options:unknown=JSON.parse(raw);
    if(!Array.isArray(options))return [];
    return options.filter((x):x is PaymentOption=>x&&typeof x.recipient==='string'&&typeof x.instructions==='string'&&
      (x.id==='cash'||x.id==='bizum'&&phoneOk(x.recipient)||x.id==='transfer'&&validIban(x.recipient)));
  }catch{return [];}
}
export async function paymentState(db:Database,slug:string):Promise<PaymentState>{
  const row=await db.prepare('SELECT payment_json FROM store_operating_settings WHERE store_slug=?').bind(slug).first<{payment_json:string|null}>();
  const raw=row?.payment_json??null;
  return {raw,options:readPayments(raw)};
}
export const paymentName=(id:string)=>paymentMethods.find(m=>m.id===id)?.name??'';
export const eligiblePayments=(state:PaymentState,delivery:boolean)=>state.options.filter(option=>option.id!=='cash'||delivery);
export function parsePayments(form:URLSearchParams):{raw:string|null;draft?:PaymentDraft;error?:string}{
  const enabled=form.getAll('payment_method');
  if(form.get('payment_present')!=='1'&&!enabled.length)return {raw:null};
  const get=(key:string)=>form.get(key)??'';
  const clean=(s:string)=>s.replace(/[\s-]/g,'');
  const draft={enabled,cash:get('payment_cash')==='1',phone:get('payment_phone'),iban:get('payment_iban'),
    bizumNote:get('payment_bizum_note'),transferNote:get('payment_transfer_note')};
  const invalid=(error:string)=>({raw:null,draft,error});
  if(new Set(enabled).size!==enabled.length||enabled.some(id=>!['bizum','cash','transfer'].includes(id))||
    ['payment_present','payment_cash','payment_phone','payment_iban','payment_bizum_note','payment_transfer_note'].some(key=>form.getAll(key).length>1))
    return invalid('Hay un método de pago no válido.');
  if(!enabled.length)return invalid('Activa al menos un método de pago.');
  if(enabled.includes('bizum')&&!phoneOk(clean(draft.phone)))return invalid('Introduce un número móvil español válido para Bizum.');
  if(enabled.includes('transfer')&&!validIban(clean(draft.iban).toUpperCase()))return invalid('Introduce un IBAN válido.');
  if(enabled.includes('cash')&&!draft.cash)return invalid('Confirma que aceptas efectivo al entregar.');
  if([draft.bizumNote,draft.transferNote].some(note=>note.length>280))return invalid('Las instrucciones admiten hasta 280 caracteres.');
  const options=paymentMethods.filter(m=>enabled.includes(m.id)).map(({id})=>({id,
    recipient:id==='bizum'?clean(draft.phone):id==='transfer'?clean(draft.iban).toUpperCase():'',
    instructions:id==='bizum'?draft.bizumNote.trim():id==='transfer'?draft.transferNote.trim():''}));
  return {raw:JSON.stringify(options),draft};
}
export function renderPayments(raw:string|null,draft?:PaymentDraft){
  const options=readPayments(raw),enabled=draft?.enabled??options.map(m=>m.id);
  const bizum=options.find(m=>m.id==='bizum'),transfer=options.find(m=>m.id==='transfer');
  const textarea=(key:string,caption:string,value:string)=>`<label>${caption}<textarea name="${key}" maxlength="280" rows="2">${esc(value.slice(0,280))}</textarea></label>`;
  const group=(id:string,fields:string)=>`<div class="settings-payment-fields" data-payment-fields="${id}">${fields}</div>`;
  return `<div data-settings-payments>
      <input type="hidden" name="payment_present" value="${raw!==null||draft?'1':'0'}">
      <div class="settings-methods settings-payment-methods">${paymentMethods.map(m=>`<label class="settings-method"${m.id==='card'?' data-method-disabled':''}>
        <input type="checkbox" name="payment_method" value="${m.id}" aria-label="${m.name}"${m.id==='card'?' disabled':enabled.includes(m.id)?' checked':''}>
        <span class="settings-method-icon" aria-hidden="true">${m.icon}</span><strong>${m.name}</strong><small>${m.description}</small>
        <span class="settings-state" data-payment-state>${m.id==='card'?'Sin pasarela':enabled.includes(m.id)?'Configurar':'No activo'}</span>
      </label>`).join('')}</div>
      ${group('bizum',`<label>Número de Bizum<input type="tel" name="payment_phone" maxlength="24" value="${esc(draft?.phone??bizum?.recipient??'')}" aria-describedby="payment-phone-error"><small id="payment-phone-error" class="settings-error" hidden>Indica un móvil español válido.</small></label>
        ${textarea('payment_bizum_note','Instrucciones para el cliente (opcional)',draft?.bizumNote??bizum?.instructions??'')}`)}
      ${group('cash',`<label class="settings-check"><input type="checkbox" name="payment_cash" value="1"${(draft?.cash??enabled.includes('cash'))?' checked':''}> Permitir pago contra reembolso / al entregar</label>
        <small>Solo en entregas a domicilio y puntos concertados.</small>`)}
      ${group('transfer',`<label>IBAN<input name="payment_iban" maxlength="42" value="${esc(draft?.iban??transfer?.recipient??'')}" aria-describedby="payment-iban-error"><small id="payment-iban-error" class="settings-error" hidden>Indica un IBAN válido.</small></label>
        ${textarea('payment_transfer_note','Instrucciones para el cliente',draft?.transferNote??transfer?.instructions??'')}
        <small>El IBAN solo aparece en el justificante privado de un pedido que haya elegido transferencia.</small>`)}
      <p data-payment-error class="settings-error" role="alert" hidden></p>
      <p class="settings-note">Los clientes solo verán los métodos activos. Esta web no cobra automáticamente.</p>
    </div>`;
}
