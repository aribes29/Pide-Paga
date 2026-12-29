import type { SettingsErrorField } from './settings-focus.js';
import type { StoreHours } from './store-hours.js';
import {
  isLocalTime,
  clockMinutes,
  minutesPerDay,
  overnight,
  rangeEndMinutes,
  rangeLabel,
  validRange,
  overlappingExceptionTail,
  type TimeRange,
} from './domain/hours-range.ts';
import { hoursSpan, hoursVariantAttr } from './settings-hours-presentation.ts';

export type Exception = {
  from: string;
  to: string;
  closed: boolean;
  start: string;
  end: string;
  note: string;
};
export const zone = 'Europe/Madrid';
export const weekdays = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
const days = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const validDay = (s: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s + 'T00:00:00Z')) &&
  new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );

export function readExceptions(raw: string | null): Exception[] {
  try {
    const x = JSON.parse(raw ?? '[]');
    return Array.isArray(x) ? x : [];
  } catch {
    return [];
  }
}
export const emptyException: Exception = {
  from: '',
  to: '',
  closed: true,
  start: '',
  end: '',
  note: '',
};
export function parseExceptions(
  form: URLSearchParams,
  hours?: StoreHours,
): {
  raw: string | null;
  draft?: Exception[];
  error?: string;
  field?: SettingsErrorField;
} {
  if (form.get('exception_present') !== '1') return { raw: null };
  const from = form.getAll('exception_from'),
    to = form.getAll('exception_to'),
    mode = form.getAll('exception_mode'),
    start = form.getAll('exception_start'),
    end = form.getAll('exception_end'),
    note = form.getAll('exception_note');
  const draft = from.slice(0, 20).map((day, i) => ({
    from: day,
    to: to[i] ?? '',
    closed: mode[i] !== 'open',
    start: start[i] ?? '',
    end: end[i] ?? '',
    note: note[i] ?? '',
  }));
  if (from.length > 20 || [to, mode, start, end, note].some((x) => x.length !== from.length))
    return { raw: null, draft, error: 'Se admiten hasta veinte excepciones con todos sus campos.' };
  for (const [i, row] of draft.entries()) {
    if (!validDay(row.from) || (row.to && !validDay(row.to)) || (row.to && row.from > row.to))
      return {
        raw: null,
        draft,
        error: 'Excepción ' + (i + 1) + ': indica un rango de fechas válido.',
        field: { name: !validDay(row.from) ? 'exception_from' : 'exception_to', index: i },
      };
    if (!['closed', 'open'].includes(mode[i]) || (!row.closed && !validRange(row)))
      return {
        raw: null,
        draft,
        error: 'Excepción ' + (i + 1) + ': indica apertura y cierre válidos y distintos.',
        field: {
          name: !['closed', 'open'].includes(mode[i])
            ? 'exception_mode'
            : !isLocalTime(row.start)
              ? 'exception_start'
              : 'exception_end',
          index: i,
        },
      };
    if (row.note.length > 100)
      return {
        raw: null,
        draft,
        error: 'El motivo admite hasta 100 caracteres.',
        field: { name: 'exception_note', index: i },
      };
  }
  const clean = draft
    .map((row, index) => ({
      ...row,
      index,
      to: row.to || row.from,
      start: row.closed ? '' : row.start,
      end: row.closed ? '' : row.end,
      note: row.note.trim(),
    }))
    .sort((a, b) => a.from.localeCompare(b.from));
  const overlapping = clean.find((row, i) => i > 0 && row.from <= clean[i - 1].to);
  if (overlapping)
    return {
      raw: null,
      draft,
      error: 'Las excepciones no pueden solaparse.',
      field: { name: 'exception_from', index: overlapping.index },
    };
  if (hours) {
    const ordered = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
    const conflict = overlappingExceptionTail(
      clean,
      ordered.map((day) => {
        const row = hours[day];
        return !row || row.closed
          ? []
          : [row.first, row.second].filter((slot): slot is TimeRange => !!slot && validRange(slot));
      }),
    );
    if (conflict !== -1)
      return {
        raw: null,
        draft,
        error: 'El cierre de la excepción se solapa con la apertura del día siguiente.',
        field: { name: 'exception_end', index: clean[conflict].index },
      };
  }
  return { raw: JSON.stringify(clean.map(({ index, ...row }) => row)), draft };
}
function dayAt(date: string) {
  return new Date(date + 'T00:00:00Z').getUTCDay();
}
function exceptionAt(date: string, exceptions: Exception[]) {
  return exceptions.find((row) => row.from <= date && row.to >= date);
}
const addDay = (date: string, by: number) =>
  new Date(Date.parse(date + 'T00:00:00Z') + by * 86_400_000).toISOString().slice(0, 10);
export function describeHours(hours: StoreHours, exceptions: Exception[], now: number) {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const part = (kind: string) => parts.find((p) => p.type === kind)?.value ?? '';
  const date = part('year') + '-' + part('month') + '-' + part('day'),
    localTime = part('hour') + ':' + part('minute');
  const openings = (day: string): TimeRange[] => {
    const special = exceptionAt(day, exceptions);
    if (special) return special.closed || !validRange(special) ? [] : [special];
    const row = hours[weekdays[dayAt(day)]];
    return row && !row.closed
      ? [row.first, row.second].filter((slot): slot is TimeRange => !!slot && validRange(slot))
      : [];
  };
  // A multi-date exception is one rule: its own overnight opening may continue to
  // the next day in the same range. A different date exception takes priority at midnight.
  const tailAllowed = (openingDate: string, nextDate: string) => {
    const nextRule = exceptionAt(nextDate, exceptions);
    return !nextRule || nextRule === exceptionAt(openingDate, exceptions);
  };
  const tomorrow = addDay(date, 1);
  const yesterday = addDay(date, -1);
  const currentMinute = clockMinutes(localTime);
  const todayOpenings = openings(date);
  const intervals = todayOpenings.map((slot) => {
    const until = rangeEndMinutes(slot);
    const cut = overnight(slot) && !tailAllowed(date, tomorrow);
    return {
      begin: clockMinutes(slot.start),
      until: cut ? minutesPerDay : until,
      closeTime: cut ? '00:00' : slot.end,
      closeDate: overnight(slot) ? tomorrow : date,
    };
  });
  if (tailAllowed(yesterday, date))
    for (const slot of openings(yesterday))
      if (overnight(slot) && clockMinutes(slot.end) > 0)
        intervals.unshift({
          begin: clockMinutes(slot.start) - minutesPerDay,
          until: clockMinutes(slot.end),
          closeTime: slot.end,
          closeDate: date,
        });
  // Continue across the day boundary when an adjacent opening starts
  // immediately at the end of today's overnight range.
  for (let offset = 1; offset <= 42; offset++) {
    const openingDate = addDay(date, offset);
    const nextDate = addDay(openingDate, 1);
    for (const slot of openings(openingDate)) {
      const cut = overnight(slot) && !tailAllowed(openingDate, nextDate);
      intervals.push({
        begin: offset * minutesPerDay + clockMinutes(slot.start),
        until: offset * minutesPerDay + (cut ? minutesPerDay : rangeEndMinutes(slot)),
        closeTime: cut ? '00:00' : slot.end,
        closeDate: overnight(slot) ? nextDate : openingDate,
      });
    }
  }
  intervals.sort((a, b) => a.begin - b.begin);
  const merged: typeof intervals = [];
  for (const interval of intervals) {
    const previous = merged.at(-1);
    if (previous && interval.begin <= previous.until) {
      if (interval.until > previous.until)
        Object.assign(previous, {
          until: interval.until,
          closeTime: interval.closeTime,
          closeDate: interval.closeDate,
        });
    } else merged.push({ ...interval });
  }
  const open = merged.find((slot) => slot.begin <= currentMinute && currentMinute < slot.until);
  const knownClose = open && open.until < 43 * minutesPerDay ? open : undefined;
  let upcoming: string | undefined;
  let nextOpening: { date: string; time: string } | undefined;
  if (!open) {
    let target = date;
    for (let i = 0; i < 42; i++) {
      const next = openings(target).find((s) => target !== date || s.start > localTime);
      if (next) {
        nextOpening = { date: target, time: next.start };
        upcoming =
          (target === date
            ? 'hoy'
            : target === tomorrow
              ? 'mañana'
              : days[dayAt(target)] + ' ' + target.split('-').reverse().join('/')) +
          ' a las ' +
          next.start;
        break;
      }
      const special = exceptionAt(target, exceptions);
      target = special?.closed ? addDay(special.to, 1) : addDay(target, 1);
    }
  }
  const ordered = weekdays.slice(1).concat('sun');
  const short = ['Lun.', 'Mar.', 'Mié.', 'Jue.', 'Vie.', 'Sáb.', 'Dom.'];
  const slotsByDay = ordered.map((key) => {
    const row = hours[key];
    if (!row || row.closed || !row.first || !validRange(row.first)) return '';
    return [row.first, row.second]
      .filter((slot): slot is TimeRange => !!slot && validRange(slot))
      .map(rangeLabel)
      .join(' / ');
  });
  const groups: string[] = [];
  const weeklyGroups: { first: number; last: number; hours: string }[] = [];
  for (let i = 0; i < slotsByDay.length; ) {
    const first = i,
      slot = slotsByDay[i++];
    while (i < slotsByDay.length && slotsByDay[i] === slot) i++;
    if (slot) {
      groups.push(short[first] + (i - first > 1 ? '–' + short[i - 1] : '') + ' ' + slot);
      weeklyGroups.push({ first, last: i - 1, hours: slot });
    }
  }
  const friday = hours.fri;
  const fridayTail =
    !friday.closed &&
    [friday.first, friday.second].some(
      (slot) => !!slot && overnight(slot) && clockMinutes(slot.end) > 0,
    );
  const weekendClosed = groups.length > 0 && hours.sat.closed && hours.sun.closed && !fridayTail;
  if (weekendClosed) groups.push('fin de semana cerrado');
  const weekly = groups.join(' · ');
  return {
    open: !!open,
    weekly,
    caption: open
      ? knownClose
        ? 'Abierto hasta las ' +
          knownClose.closeTime +
          (knownClose.closeDate === date
            ? ''
            : knownClose.closeDate === tomorrow
              ? ' de mañana'
              : ' del ' + knownClose.closeDate.split('-').reverse().join('/'))
        : 'Abierto ahora.'
      : upcoming
        ? 'Cerrado ahora. Abre ' + upcoming + '.'
        : 'Cerrado ahora. Sin próxima apertura indicada.',
    exception: exceptionAt(date, exceptions),
    today: date,
    closesAt: knownClose?.closeTime,
    closesDate: knownClose?.closeDate,
    closesTomorrow: knownClose?.closeDate === tomorrow,
    nextOpening,
    weeklyGroups,
    weekendClosed,
  };
}
const row = (x: Exception, visual: boolean) => {
  const label = (source: string) => (visual ? hoursSpan(source) : source);
  const tr = (source: string) => (visual ? ' ' + hoursVariantAttr(source) : '');
  return `<fieldset class="settings-exception" data-exception-row><legend${tr('Día especial')}>Día especial</legend>
  ${visual ? `<div class="settings-exception-heading"><strong data-exception-date>${esc(x.from || 'Nueva excepción')}${x.to && x.to !== x.from ? ' – ' + esc(x.to) : ''}</strong><span data-exception-state>${x.closed ? 'Cerrado todo el día' : 'Horario especial'}</span></div>` : ''}
  <label>${label('Desde')} <input type="date" name="exception_from" value="${esc(x.from)}"></label>
  <label>${label('Hasta (opcional)')} <input type="date" name="exception_to" value="${esc(x.to)}"></label>
  <label>${label('Estado')} <select name="exception_mode"><option value="closed"${x.closed ? ' selected' : ''}${tr('Cerrado todo el día')}>Cerrado todo el día</option><option value="open"${!x.closed ? ' selected' : ''}${tr('Horario especial')}>Horario especial</option></select></label>
  <label data-special-time>${label('Apertura')} <input type="text" inputmode="text" placeholder="HH:MM" maxlength="5" pattern="(?:[01][0-9]|2[0-3]):[0-5][0-9]" data-time-24h name="exception_start" value="${esc(x.start)}"></label>
  <label data-special-time>${label('Cierre')} <input type="text" inputmode="text" placeholder="HH:MM" maxlength="5" pattern="(?:[01][0-9]|2[0-3]):[0-5][0-9]" data-time-24h name="exception_end" value="${esc(x.end)}"></label>
  <label>${label('Motivo visible (opcional)')} <input name="exception_note" maxlength="100" value="${esc(x.note)}"></label>
  <button type="button" data-remove-exception${tr('Quitar excepción')}>Quitar excepción</button><small class="settings-error" data-exception-error hidden></small></fieldset>`;
};

export const renderExceptions = (exceptions: Exception[], visual = false) => {
  const tr = (source: string) => (visual ? ' ' + hoursVariantAttr(source) : '');
  return `<section class="settings-exceptions"><h3${tr('Días especiales / vacaciones')}>Días especiales / vacaciones</h3>
  <p${tr('Estas fechas tienen prioridad sobre el horario semanal.')}>Estas fechas tienen prioridad sobre el horario semanal.</p>
  ${visual ? `<p data-exception-empty${exceptions.length ? ' hidden' : ''}${tr('Sin excepciones registradas')}>Sin excepciones registradas</p>` : ''}
  <input type="hidden" name="exception_present" value="1">
  <div data-exception-list>${exceptions.map((entry) => row(entry, visual)).join('')}</div>
  <template data-exception-template>${row(emptyException, visual)}</template>
  <button type="button" data-add-exception${tr('Añadir excepción')}>Añadir excepción</button></section>`;
};
