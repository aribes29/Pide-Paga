import test from 'node:test';
import { describeHours, parseExceptions } from '../src/store-hours-exceptions.ts';
import assert from 'node:assert/strict';
import { defaultStoreHours, parseStoreHours, renderStoreHours } from '../src/store-hours.ts';
function form() {
  const data = new URLSearchParams(
    Object.keys(defaultStoreHours()).map((day) => ['hours_' + day + '_mode', 'closed']),
  );
  data.set('hours_mon_mode', 'open');
  data.set('hours_mon_first_start', '09:00');
  data.set('hours_mon_first_end', '13:00');
  return data;
}
test('acepta apertura partida y conserva los demás días cerrados', () => {
  const data = form();
  data.set('hours_mon_second_start', '16:00');
  data.set('hours_mon_second_end', '20:00');
  const result = parseStoreHours(data);
  assert(result.ok);
  assert.deepEqual(result.hours.mon, {
    closed: false,
    first: { start: '09:00', end: '13:00' },
    second: { start: '16:00', end: '20:00' },
  });
  assert.deepEqual(result.hours.sun, { closed: true, first: null, second: null });
  assert.match(renderStoreHours(result.hours), /name="hours_mon_second_end" value="20:00"/);
});
test('rechaza solapamientos, rangos nocturnos, horas incompletas y campos duplicados', () => {
  for (const [name, value] of [
    ['hours_mon_first_end', '07:00'],
    ['hours_mon_first_start', ''],
    ['hours_mon_first_end', '24:00'],
  ]) {
    const data = form();
    data.set(name, value);
    assert.equal(parseStoreHours(data).ok, false);
  }
  const data = form();
  data.set('hours_mon_second_start', '12:59');
  data.set('hours_mon_second_end', '18:00');
  assert.equal(parseStoreHours(data).ok, false);
  data.set('hours_mon_second_start', '13:00');
  assert.equal(parseStoreHours(data).ok, true);
  data.append('hours_mon_first_start', '10:00');
  assert.equal(parseStoreHours(data).ok, false);
});
test('cerrar el día descarta valores anteriores y no los vuelve a pintar', () => {
  const data = form();
  data.set('hours_mon_mode', 'closed');
  const result = parseStoreHours(data);
  assert(result.ok);
  assert.deepEqual(result.hours, defaultStoreHours());
});

test('renders compact schedule scaffolding without changing submitted field names', () => {
  const html = renderStoreHours(defaultStoreHours());
  assert.equal((html.match(/role="switch"/g) ?? []).length, 7);
  assert.match(html, /data-copy-monday[^>]*>Copiar lunes a laborables/);
  assert.match(html, /Sustituye el horario de martes a viernes/);
  assert.match(html, /data-hours-week-summary/);
  assert.match(html, /data-hour-day="sat"/);
  assert.match(html, /name="hours_mon_mode"><option value="closed" selected/);
  assert.match(html, /data-hour-second hidden>Añadir segunda franja/);
  const noctiva = renderStoreHours(defaultStoreHours(), true);
  assert.match(noctiva, /id="hours_mon_error"[^>]+data-hour-error/);
  assert.match(noctiva, /id="hours_sat_error"[^>]+data-hour-error/);
  assert.match(noctiva, /Puedes recibir pedidos fuera del horario/);
});

test('agrupa laborables, usa hora de Madrid y las excepciones tienen prioridad', () => {
  const roster = { ...defaultStoreHours() };
  for (const key of ['mon', 'tue', 'wed', 'thu', 'fri'] as const)
    roster[key] = { closed: false, first: { start: '10:00', end: '12:00' }, second: null };
  // El 6 de julio Madrid está en UTC+2; 09:00 UTC cae dentro del horario.
  const instant = Date.parse('2026-07-06T09:00:00Z');
  const normal = describeHours(roster, [], instant);
  assert.equal(normal.open, true);
  assert.equal(normal.weekly, 'Lun.–Vie. 10:00–12:00 · fin de semana cerrado');
  assert.equal(normal.caption, 'Abierto hasta las 12:00');
  const holiday = {
    from: '2026-07-06',
    to: '2026-07-07',
    closed: true,
    start: '',
    end: '',
    note: 'Vacaciones',
  };
  const closed = describeHours(roster, [holiday], instant);
  assert.equal(closed.open, false);
  assert.match(closed.caption, /miércoles 08\/07\/2026 a las 10:00/);
  assert.equal(closed.exception?.note, 'Vacaciones');
  const special = { ...holiday, to: holiday.from, closed: false, start: '11:00', end: '16:00' };
  assert.equal(describeHours(roster, [special], instant).caption, 'Abierto hasta las 16:00');
  const overlaps = new URLSearchParams({ exception_present: '1' });
  for (const date of ['2026-07-06', '2026-07-07']) {
    overlaps.append('exception_from', date);
    overlaps.append('exception_to', '2026-07-08');
    for (const [key, value] of [
      ['mode', 'closed'],
      ['start', ''],
      ['end', ''],
      ['note', ''],
    ])
      overlaps.append('exception_' + key, value);
  }
  assert.match(parseExceptions(overlaps).error ?? '', /solaparse/);
});
