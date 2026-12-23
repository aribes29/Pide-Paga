import type { StoreHours } from './store-hours.js';

export type Exception = {
  from: string;
  to: string;
  closed: boolean;
  start: string;
  end: string;
  note: string;
};
const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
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
export function parseExceptions(form: URLSearchParams): {
  raw: string | null;
  draft?: Exception[];
  error?: string;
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
      };
    if (
      !['closed', 'open'].includes(mode[i]) ||
      (!row.closed && (!time.test(row.start) || !time.test(row.end) || row.start >= row.end))
    )
      return {
        raw: null,
        draft,
        error:
          'Excepción ' + (i + 1) + ': indica apertura y cierre válidos, sin cruzar medianoche.',
      };
    if (row.note.length > 100)
      return { raw: null, draft, error: 'El motivo admite hasta 100 caracteres.' };
  }
  const clean = draft
    .map((row) => ({
      ...row,
      to: row.to || row.from,
      start: row.closed ? '' : row.start,
      end: row.closed ? '' : row.end,
      note: row.note.trim(),
    }))
    .sort((a, b) => a.from.localeCompare(b.from));
  if (clean.some((row, i) => i > 0 && row.from <= clean[i - 1].to))
    return { raw: null, draft, error: 'Las excepciones no pueden solaparse.' };
  return { raw: JSON.stringify(clean), draft };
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
  const slots = (day: string): { start: string; end: string }[] => {
    const special = exceptionAt(day, exceptions);
    if (special) return special.closed ? [] : [{ start: special.start, end: special.end }];
    const row = hours[weekdays[dayAt(day)]];
    return row && !row.closed
      ? [row.first, row.second].filter(
          (s): s is { start: string; end: string } =>
            s !== null && time.test(s.start) && time.test(s.end),
        )
      : [];
  };
  const morning = slots(date),
    open = morning.find((s) => s.start <= localTime && localTime < s.end);
  let upcoming: string | undefined;
  let nextOpening: { date: string; time: string } | undefined;
  if (!open) {
    let target = date;
    for (let i = 0; i < 42; i++) {
      const next = slots(target).find((s) => target !== date || s.start > localTime);
      if (next) {
        nextOpening = { date: target, time: next.start };
        upcoming =
          (target === date
            ? 'hoy'
            : target === addDay(date, 1)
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
    if (
      !row ||
      row.closed ||
      !row.first ||
      !time.test(row.first.start) ||
      !time.test(row.first.end)
    )
      return '';
    return [row.first, row.second]
      .filter(Boolean)
      .map((s) => s!.start + '–' + s!.end)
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
  const weekendClosed = groups.length > 0 && hours.sat.closed && hours.sun.closed;
  if (weekendClosed) groups.push('fin de semana cerrado');
  const weekly = groups.join(' · ');
  return {
    open: !!open,
    weekly,
    caption: open
      ? 'Abierto hasta las ' + open.end
      : upcoming
        ? 'Cerrado ahora. Abre ' + upcoming + '.'
        : 'Cerrado ahora. Sin próxima apertura indicada.',
    exception: exceptionAt(date, exceptions),
    today: date,
    closesAt: open?.end,
    nextOpening,
    weeklyGroups,
    weekendClosed,
  };
}
const row = (
  x: Exception,
) => `<fieldset class="settings-exception" data-exception-row><legend>Día especial</legend>
  <label>Desde <input type="date" name="exception_from" value="${esc(x.from)}"></label>
  <label>Hasta (opcional) <input type="date" name="exception_to" value="${esc(x.to)}"></label>
  <label>Estado <select name="exception_mode"><option value="closed"${x.closed ? ' selected' : ''}>Cerrado todo el día</option><option value="open"${!x.closed ? ' selected' : ''}>Horario especial</option></select></label>
  <label data-special-time>Apertura <input type="text" inputmode="text" placeholder="HH:MM" maxlength="5" pattern="(?:[01][0-9]|2[0-3]):[0-5][0-9]" data-time-24h name="exception_start" value="${esc(x.start)}"></label>
  <label data-special-time>Cierre <input type="text" inputmode="text" placeholder="HH:MM" maxlength="5" pattern="(?:[01][0-9]|2[0-3]):[0-5][0-9]" data-time-24h name="exception_end" value="${esc(x.end)}"></label>
  <label>Motivo visible (opcional) <input name="exception_note" maxlength="100" value="${esc(x.note)}"></label>
  <button type="button" data-remove-exception>Quitar excepción</button><small class="settings-error" data-exception-error hidden></small></fieldset>`;
export const renderExceptions = (
  exceptions: Exception[],
) => `<section class="settings-exceptions"><h3>Días especiales / vacaciones</h3>
  <p>Estas fechas tienen prioridad sobre el horario semanal.</p>
  <input type="hidden" name="exception_present" value="1">
  <div data-exception-list>${exceptions.map(row).join('')}</div>
  <template data-exception-template>${row(emptyException)}</template>
  <button type="button" data-add-exception>Añadir excepción</button></section>`;
