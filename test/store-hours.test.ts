import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultStoreHours, parseStoreHours, renderStoreHours } from '../src/store-hours.ts';
function form() {
  const data = new URLSearchParams(Object.keys(defaultStoreHours()).map(day=>['hours_'+day+'_mode','closed']));
  data.set('hours_mon_mode','open');
  data.set('hours_mon_first_start','09:00');
  data.set('hours_mon_first_end','13:00');
  return data;
}
test('acepta apertura partida y conserva los demás días cerrados',()=>{
  const data=form();
  data.set('hours_mon_second_start','16:00');
  data.set('hours_mon_second_end','20:00');
  const result=parseStoreHours(data);
  assert(result.ok);
  assert.deepEqual(result.hours.mon,{closed:false,first:{start:'09:00',end:'13:00'},second:{start:'16:00',end:'20:00'}});
  assert.deepEqual(result.hours.sun,{closed:true,first:null,second:null});
  assert.match(renderStoreHours(result.hours),/name="hours_mon_second_end" value="20:00"/);
});
test('rechaza solapamientos, rangos nocturnos, horas incompletas y campos duplicados',()=>{
  for(const [name,value] of [
    ['hours_mon_first_end','07:00'], ['hours_mon_first_start',''], ['hours_mon_first_end','24:00']
  ]) {
    const data=form();data.set(name,value);assert.equal(parseStoreHours(data).ok,false);
  }
  const data=form();
  data.set('hours_mon_second_start','12:59');data.set('hours_mon_second_end','18:00');
  assert.equal(parseStoreHours(data).ok,false);
  data.set('hours_mon_second_start','13:00');assert.equal(parseStoreHours(data).ok,true);
  data.append('hours_mon_first_start','10:00');assert.equal(parseStoreHours(data).ok,false);
});
test('cerrar el día descarta valores anteriores y no los vuelve a pintar',()=>{
  const data=form();data.set('hours_mon_mode','closed');
  const result=parseStoreHours(data);
  assert(result.ok);
  assert.deepEqual(result.hours,defaultStoreHours());
});

test('renders compact schedule scaffolding without changing submitted field names', () => {
  const html=renderStoreHours(defaultStoreHours());
  assert.equal((html.match(/role="switch"/g)??[]).length,7);
  assert.match(html,/data-copy-monday[^>]*>Copiar lunes a laborables/);
  assert.match(html,/Sustituye el horario de martes a viernes/);
  assert.match(html,/data-hours-week-summary/);
  assert.match(html,/data-hour-day="sat"/);
  assert.match(html,/name="hours_mon_mode"><option value="closed" selected/);
  assert.match(html,/data-hour-second hidden>Añadir segunda franja/);
});
