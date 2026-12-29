import test from 'node:test';
import assert from 'node:assert/strict';
import {
  type HoursDraftDay,
  hoursVariants,
  summarizeDraftDay,
  summarizeSettingsWeek,
  timelineRanges,
  calendarTimelineRanges,
} from '../src/settings-hours-presentation.ts';
import { defaultStoreHours, parseStoreHours, renderStoreHours } from '../src/store-hours.ts';
import { parseExceptions, renderExceptions } from '../src/store-hours-exceptions.ts';

const closed: HoursDraftDay = { open: false, fields: ['', '', '', ''], second: false };
const split: HoursDraftDay = {
  open: true,
  fields: ['09:00', '12:00', '16:00', '20:00'],
  second: true,
};
const single: HoursDraftDay = { open: true, fields: ['09:00', '12:00', '', ''], second: false };

test('weekly visual timeline maps actual same-day slots onto 24-hour scale; closed and invalid drafts show no bars', () => {
  const ranges = timelineRanges(split);
  assert.equal(ranges.length, 2);
  assert.equal(ranges[0].left, 37.5);
  assert.equal(ranges[0].width, 12.5);
  assert.ok(Math.abs(ranges[1].left - 66.6667) < 0.001);
  assert.deepEqual(timelineRanges(closed), []);
  const overnight = { ...single, fields: ['20:00', '02:00', '', ''] };
  assert.ok(Math.abs(timelineRanges(overnight)[0].left - 83.3333) < 0.001);
  assert.ok(Math.abs(timelineRanges(overnight)[0].width - 16.6667) < 0.001);
  const [tail] = calendarTimelineRanges(
    [overnight, closed, closed, closed, closed, closed, closed],
    1,
  );
  assert.equal(tail.left, 0);
  assert.ok(Math.abs(tail.width - 100 / 12) < 0.001);
  assert.equal(summarizeDraftDay(overnight, 'es'), '20:00–02:00 (+1)');
  const equal = { ...single, fields: ['09:00', '09:00', '', ''] };
  assert.deepEqual(timelineRanges(equal), []);
  assert.equal(summarizeDraftDay(equal, 'en'), 'Incomplete');
  assert.deepEqual(timelineRanges({ ...split, fields: ['09:00', '13:00', '12:00', '20:00'] }), []);
});

test('natural weekly summary groups matching weekdays, identifies closed days, and remains localized in all six languages', () => {
  const week = [split, split, split, split, split, single, closed];
  assert.equal(
    summarizeSettingsWeek(week, 'es'),
    'Lun.–Vie. 09:00–12:00 / 16:00–20:00 · Sáb. 09:00–12:00 · Dom. Cerrado',
  );
  assert.equal(
    summarizeSettingsWeek([single, single, single, single, single, closed, closed], 'es'),
    'Lun.–Vie. 09:00–12:00 · fin de semana cerrado',
  );
  const labels = hoursVariants('Cerrado toda la semana');
  assert.equal(new Set(Object.values(labels)).size, 6);
  for (const language of ['es', 'ca', 'en', 'fr', 'de', 'nl'] as const) {
    assert.equal(summarizeSettingsWeek(Array(7).fill(closed), language), labels[language]);
    assert.match(summarizeSettingsWeek(week, language), /09:00–12:00/);
  }
  assert.match(summarizeSettingsWeek(week, 'en'), /Mon–Fri.*Sun Closed/);
});

test('visual weekly editor and exception cards preserve real inputs and existing validation, and add no demo entries', () => {
  const hours = {
    ...defaultStoreHours(),
    mon: {
      closed: false,
      first: { start: '09:00', end: '12:00' },
      second: { start: '16:00', end: '20:00' },
    },
  };
  const rendered = renderStoreHours(hours, true, true);
  assert.equal((rendered.match(/data-week-line="/g) ?? []).length, 7);
  assert.equal((rendered.match(/data-hour-day="/g) ?? []).length, 7);
  assert.match(rendered, /data-copy-all[^>]+>Copiar lunes a todos/);
  assert.match(rendered, /name="hours_mon_first_start" value="09:00"/);
  assert.doesNotMatch(renderStoreHours(hours, true), /data-week-line=|data-copy-all/);
  const exceptions = renderExceptions([], true);
  assert.match(exceptions, /data-exception-empty[^>]+>Sin excepciones registradas/);
  assert.match(exceptions, /<div data-exception-list><\/div>/);
  assert.match(
    renderExceptions(
      [
        {
          from: '2027-01-03',
          to: '2027-01-05',
          closed: true,
          start: '',
          end: '',
          note: '<script>test</script>',
        },
      ],
      true,
    ),
    /value="&lt;script&gt;test&lt;\/script&gt;"/,
  );
  const form = new URLSearchParams(
    Object.keys(defaultStoreHours()).map((day) => ['hours_' + day + '_mode', 'closed']),
  );
  form.set('hours_mon_mode', 'open');
  form.set('hours_mon_first_start', '20:00');
  form.set('hours_mon_first_end', '02:00');
  assert.equal(parseStoreHours(form).ok, true);
  form.set('hours_mon_first_end', '20:00');
  assert.equal(parseStoreHours(form).ok, false);
  const special = new URLSearchParams({
    exception_present: '1',
    exception_from: '2027-01-03',
    exception_to: '2027-01-03',
    exception_mode: 'open',
    exception_start: '20:00',
    exception_end: '02:00',
    exception_note: '',
  });
  assert.equal(parseExceptions(special).error, undefined);
  special.set('exception_end', '20:00');
  assert.match(parseExceptions(special).error ?? '', /distintos/);
});
