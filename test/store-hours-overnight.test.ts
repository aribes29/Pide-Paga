import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultStoreHours, parseStoreHours, type StoreHours } from '../src/store-hours.ts';
import { describeHours, parseExceptions, type Exception } from '../src/store-hours-exceptions.ts';
import { parseReviewedHourStrings } from '../src/domain/hours-range.ts';

const range = (start: string, end: string) => ({
  closed: false,
  first: { start, end },
  second: null,
});
const overnight = range('20:00', '02:00');
const closed = (date: string): Exception => ({
  from: date,
  to: date,
  closed: true,
  start: '',
  end: '',
  note: 'Festivo',
});
const special = (from: string, to: string, start: string, end: string): Exception => ({
  from,
  to,
  closed: false,
  start,
  end,
  note: 'Especial',
});
const at = (hours: StoreHours, date: string, exceptions: Exception[] = []) =>
  describeHours(hours, exceptions, Date.parse(date));

test('opening-day ownership and Sunday to Monday boundary; equal endpoint invalid, adjacency allowed', () => {
  const values = new URLSearchParams(
    Object.keys(defaultStoreHours()).map((day) => ['hours_' + day + '_mode', 'closed']),
  );
  values.set('hours_sun_mode', 'open');
  values.set('hours_sun_first_start', '20:00');
  values.set('hours_sun_first_end', '02:00');
  assert.equal(parseStoreHours(values).ok, true);
  values.set('hours_mon_mode', 'open');
  values.set('hours_mon_first_start', '01:59');
  values.set('hours_mon_first_end', '12:00');
  const overlap = parseStoreHours(values);
  assert.equal(overlap.ok, false);
  if (!overlap.ok) assert.equal(overlap.field.name, 'hours_mon_first_start');
  values.set('hours_mon_first_start', '02:00');
  assert.equal(parseStoreHours(values).ok, true);
  values.set('hours_sun_second_start', '21:00');
  values.set('hours_sun_second_end', '23:00');
  const overlappingSameDay = parseStoreHours(values);
  assert.equal(overlappingSameDay.ok, false);
  if (!overlappingSameDay.ok) assert.equal(overlappingSameDay.field.name, 'hours_sun_second_start');
  values.delete('hours_sun_second_start');
  values.delete('hours_sun_second_end');
  values.set('hours_sun_first_end', '20:00');
  assert.equal(parseStoreHours(values).ok, false);
});

test('weekly overnight carries across a closed opening day, closes exactly at 02:00 and reports next local opening', () => {
  const hours = { ...defaultStoreHours(), sun: overnight };
  // December Madrid UTC+1: Sunday 23:30 and Monday 01:59.
  assert.equal(at(hours, '2026-12-27T22:30:00Z').caption, 'Abierto hasta las 02:00 de mañana');
  const after = at(hours, '2026-12-28T00:59:00Z');
  assert.equal(after.open, true);
  assert.equal(after.caption, 'Abierto hasta las 02:00');
  assert.equal(after.today, '2026-12-28');
  const end = at(hours, '2026-12-28T01:00:00Z');
  assert.equal(end.open, false);
  assert.deepEqual(end.nextOpening, { date: '2027-01-03', time: '20:00' });
  assert.match(after.weekly, /Dom\. 20:00–02:00 \(\+1\)/);
  assert.equal(
    at({ ...defaultStoreHours(), fri: overnight }, '2026-12-25T22:00:00Z').weekendClosed,
    false,
  );
});

test('calendar exception replaces openings and suppresses earlier tail; a repeated special rule retains its own tail', () => {
  const hours = { ...defaultStoreHours(), sun: overnight };
  const nextClosed = closed('2026-12-28');
  assert.equal(
    at(hours, '2026-12-27T22:30:00Z', [nextClosed]).caption,
    'Abierto hasta las 00:00 de mañana',
  );
  assert.equal(at(hours, '2026-12-28T00:00:00Z', [nextClosed]).open, false);
  assert.equal(at(hours, '2026-12-28T00:00:00Z', [closed('2026-12-27')]).open, false);
  const nextSpecial = special('2026-12-28', '2026-12-28', '08:00', '12:00');
  const interim = at(hours, '2026-12-28T00:00:00Z', [nextSpecial]);
  assert.equal(interim.open, false);
  assert.deepEqual(interim.nextOpening, { date: '2026-12-28', time: '08:00' });
  const both = special('2026-12-27', '2026-12-28', '21:00', '03:00');
  assert.equal(at(hours, '2026-12-28T00:00:00Z', [both]).caption, 'Abierto hasta las 03:00');
  assert.equal(at(hours, '2026-12-29T01:59:00Z', [both]).open, true);
  assert.equal(at(hours, '2026-12-29T02:00:00Z', [both]).open, false);
});

test('DST and calendar dates follow Madrid local clock rather than fixed UTC or 24-hour durations', () => {
  const night = range('20:00', '04:00');
  const hours = { ...defaultStoreHours(), sat: night };
  // Spring 2026: Sunday jumps from 01:59 CET to 03:00 CEST.
  assert.equal(at(hours, '2026-03-29T00:59:00Z').open, true);
  assert.equal(at(hours, '2026-03-29T01:00:00Z').open, true);
  assert.equal(at(hours, '2026-03-29T02:00:00Z').open, false);
  // Autumn: both repeated 02:xx wall-clock hours occur within the same overnight window.
  assert.equal(at(hours, '2026-10-25T00:30:00Z').open, true);
  assert.equal(at(hours, '2026-10-25T01:30:00Z').open, true);
  assert.equal(at(hours, '2026-10-25T03:00:00Z').open, false);
});

test('calendar exception rejects overlap with ordinary next-day opening unless another date exception supersedes it', () => {
  const hours = { ...defaultStoreHours(), mon: range('01:30', '09:00') };
  const values = new URLSearchParams({
    exception_present: '1',
    exception_from: '2026-12-27',
    exception_to: '2026-12-27',
    exception_mode: 'open',
    exception_start: '20:00',
    exception_end: '02:00',
    exception_note: '',
  });
  const result = parseExceptions(values, hours);
  assert.equal(result.field?.name, 'exception_end');
  assert.match(result.error ?? '', /solapa/);
  for (const [name, value] of Object.entries({
    exception_from: '2026-12-28',
    exception_to: '2026-12-28',
    exception_mode: 'closed',
    exception_start: '',
    exception_end: '',
    exception_note: '',
  }))
    values.append(name, value);
  assert.equal(parseExceptions(values, hours).error, undefined);
  values.set('exception_to', '2026-12-28');
  assert.match(parseExceptions(values, hours).error ?? '', /campos|solaparse/);
});

test('onboarding review understands overnight, rejects cross-week collisions and allows unconfigured days', () => {
  const accepted = parseReviewedHourStrings(['20:00-02:00', 'Cerrado']);
  assert.equal(accepted.ok, true);
  if (accepted.ok) assert.deepEqual(accepted.days[0], [{ start: '20:00', end: '02:00' }]);
  assert.deepEqual(parseReviewedHourStrings(['01:00-09:00', '', '', '', '', '', '20:00-02:00']), {
    ok: false,
    day: 0,
  });
  assert.equal(parseReviewedHourStrings(['20:00-20:00']).ok, false);
  assert.equal(parseReviewedHourStrings(['09:00-12:00, 20:00-02:00']).ok, true);
});

test('contiguous overnight and morning intervals report the actual continuous closure', () => {
  const hours = { ...defaultStoreHours(), sun: overnight, mon: range('02:00', '09:00') };
  assert.equal(at(hours, '2026-12-28T00:00:00Z').caption, 'Abierto hasta las 09:00');
  assert.equal(at(hours, '2026-12-27T22:30:00Z').caption, 'Abierto hasta las 09:00 de mañana');
  const gap = { ...hours, mon: range('02:01', '09:00') };
  assert.equal(at(gap, '2026-12-28T00:00:00Z').caption, 'Abierto hasta las 02:00');
});
