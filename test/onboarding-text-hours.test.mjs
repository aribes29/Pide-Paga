import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerTexto } from '../src/onboarding/texto.mjs';
import { combinar } from '../src/onboarding/catalogo.mjs';
import { parseReviewedHourStrings } from '../src/domain/hours-range.ts';

const read = (text) => leerTexto(text, 'Texto pegado');
const empty = () => Array(7).fill('');

test('horario abreviado pegado agrupa días expresos, sin inferir domingo ni confirmar el horario', () => {
  const reading = read(
    'Comercio: Prueba\nHorario: L-V 9-21, S 10-14\nEntrantes\nPan con queso 3.50',
  );
  assert.deepEqual(reading.horario, [
    '09:00-21:00',
    '09:00-21:00',
    '09:00-21:00',
    '09:00-21:00',
    '09:00-21:00',
    '10:00-14:00',
    '',
  ]);
  assert.equal(reading.productos.length, 1);
  assert.deepEqual(reading.dudas, []);
  const draft = combinar([reading]);
  assert.deepEqual(draft.horario, reading.horario);
  assert.notEqual(draft.horarioRevision, 'confirmado');
  assert.equal(parseReviewedHourStrings(draft.horario).ok, true);
});

test('acepta los formatos explícitos existentes, turnos separados, días abreviados y cierre explícito', () => {
  const reading = read('Lunes: 10:30–19:30\nM 9:05-14, 17-21\nX-J 8-14; V 20-02\nSábado cerrado');
  assert.deepEqual(reading.horario, [
    '10:30-19:30',
    '09:05-14:00, 17:00-21:00',
    '08:00-14:00',
    '08:00-14:00',
    '20:00-02:00',
    'Cerrado',
    '',
  ]);
  assert.deepEqual(reading.dudas, []);
  assert.equal(parseReviewedHourStrings(reading.horario).ok, true);
  assert.deepEqual(
    read('Lunes a viernes: 8-14; S 10-14').horario.slice(0, 5),
    Array(5).fill('08:00-14:00'),
  );
  assert.deepEqual(
    read('Opening hours: Mon-Fri 9-21, Sat 10-14').horario.slice(0, 5),
    Array(5).fill('09:00-21:00'),
  );
});

test('franjas inválidas quedan como dudas, no se inventan horas ni productos', () => {
  for (const text of [
    'L-V 9-25',
    'Lunes: 09:99-21:00',
    'Horario: S 14-14',
    'Lunes: 09-14, 13-21',
    'Lunes: 09-12, 14-16, 18-21',
    'Lunes: abierto 24 horas',
    'Horario: V-L 9-21',
    'L-Q 9-21',
    'Horario: 9-21',
  ]) {
    const reading = read(text);
    assert.deepEqual(reading.horario, empty(), text);
    assert.equal(reading.productos.length, 0, text);
    assert.ok(
      reading.dudas.some((doubt) => doubt.includes(text)),
      text,
    );
  }
  const adjacent = read('D 20-02\nL 01-09');
  assert.deepEqual(adjacent.horario, empty());
  assert.deepEqual(adjacent.horarioConflictos, [0, 6]);
  assert.match(adjacent.dudas.join(' '), /solapado/);
});

test('declaraciones repetidas equivalentes no discrepan y las contradicciones nunca se sobrescriben', () => {
  const repeated = read('L 9-21\nLunes: 09:00–21:00');
  assert.equal(repeated.horario[0], '09:00-21:00');
  assert.deepEqual(repeated.dudas, []);
  const contradictory = read('L-V 9-21\nM 10-22\nM 9-21');
  assert.equal(contradictory.horario[0], '09:00-21:00');
  assert.equal(contradictory.horario[1], '');
  assert.equal(contradictory.horario[2], '09:00-21:00');
  assert.deepEqual(contradictory.horarioConflictos, [1]);
  assert.match(contradictory.dudas.join(' '), /Horario contradictorio para Martes/);
  const extra = read('Martes: 9-21');
  for (const mixed of [combinar([contradictory, extra]), combinar([extra, contradictory])]) {
    assert.equal(mixed.horario[1], '');
    assert.deepEqual(mixed.horarioConflictos, [1]);
    assert.equal(combinar([mixed, extra]).horario[1], '');
  }
});

test('los nombres de platos y precios no se reinterpretan como horarios', () => {
  const reading = read('Bebidas\nM 3.50\nS — 4,25 €\nLunes especial — 7,50 €\nFlan 6.5');
  assert.deepEqual(reading.horario, empty());
  assert.deepEqual(
    reading.productos.map((p) => p.nombre),
    ['M', 'S', 'Lunes especial', 'Flan'],
  );
});
