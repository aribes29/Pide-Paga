import type { SettingsErrorField } from './settings-focus.js';
import {
  isLocalTime,
  overlappingWeeklyStart,
  rangeLabel,
  rangesOverlap,
  type TimeRange,
} from './domain/hours-range.ts';
import {
  hoursSlotSpan,
  hoursSpan,
  hoursVariantAttr,
  renderWeeklyTimeline,
  summarizeSettingsWeek,
} from './settings-hours-presentation.ts';

const days = {
  mon: 'Lunes',
  tue: 'Martes',
  wed: 'Miércoles',
  thu: 'Jueves',
  fri: 'Viernes',
  sat: 'Sábado',
  sun: 'Domingo',
} as const;
type Day = keyof typeof days;
type DayHours = Readonly<{ closed: boolean; first: TimeRange | null; second: TimeRange | null }>;
export type StoreHours = Readonly<Record<Day, DayHours>>;
const keys = Object.keys(days) as Day[];
const slots = ['first', 'second'] as const;

export function defaultStoreHours(): StoreHours {
  return Object.fromEntries(
    keys.map((day) => [day, { closed: true, first: null, second: null }]),
  ) as StoreHours;
}
type ParseResult =
  | { ok: true; hours: StoreHours }
  | { ok: false; error: string; field: SettingsErrorField };

export function parseStoreHours(form: URLSearchParams): ParseResult {
  const hours = { ...defaultStoreHours() };
  for (const day of keys) {
    const field = 'hours_' + day;
    const mode = form.getAll(field + '_mode');
    const invalid = (detail: string, suffix: string): ParseResult => ({
      ok: false,
      error: days[day] + ': ' + detail,
      field: { name: field + '_' + suffix },
    });
    if (mode.length !== 1 || !['open', 'closed'].includes(mode[0]))
      return invalid('indica si está abierto o cerrado.', 'mode');
    if (mode[0] === 'closed') continue;
    const ranges: (TimeRange | null)[] = [];
    for (const slot of slots) {
      const starts = form.getAll(field + '_' + slot + '_start');
      const ends = form.getAll(field + '_' + slot + '_end');
      if (starts.length > 1 || ends.length > 1)
        return invalid('hay horas duplicadas.', slot + (starts.length > 1 ? '_start' : '_end'));
      const [start = ''] = starts,
        [end = ''] = ends;
      if (!start && !end) {
        ranges.push(null);
        continue;
      }
      if (!isLocalTime(start) || !isLocalTime(end))
        return invalid(
          'completa las dos horas de cada franja.',
          slot + (!isLocalTime(start) ? '_start' : '_end'),
        );
      if (start === end) return invalid('apertura y cierre no pueden coincidir.', slot + '_end');
      ranges.push({ start, end });
    }
    const [first, second] = ranges;
    if (!first) return invalid('indica la primera franja de apertura.', 'first_start');
    if (second && rangesOverlap(first, second))
      return invalid(
        'la segunda franja debe empezar al terminar la primera o más tarde.',
        'second_start',
      );
    hours[day] = { closed: false, first, second };
  }
  const overlap = overlappingWeeklyStart(
    keys.map((day) => {
      const row = hours[day];
      return row.closed ? [] : [row.first, row.second].filter((slot): slot is TimeRange => !!slot);
    }),
  );
  if (overlap !== -1)
    return {
      ok: false,
      error: days[keys[overlap]] + ': la primera franja se solapa con el cierre del día anterior.',
      field: { name: 'hours_' + keys[overlap] + '_first_start' },
    };
  return { ok: true, hours };
}

export function renderStoreHours(hours: StoreHours, noctiva = false, visual = false): string {
  const safeTime = (time?: string) => (time && isLocalTime(time) ? time : '');
  const label = (source: string) => (visual ? hoursSpan(source) : source);
  const tr = (source: string) => (visual ? ' ' + hoursVariantAttr(source) : '');
  const draft = keys.map((day) => {
    const row = hours[day];
    return {
      open: !row.closed,
      second: !!row.second,
      fields: [
        safeTime(row.first?.start),
        safeTime(row.first?.end),
        safeTime(row.second?.start),
        safeTime(row.second?.end),
      ],
    };
  });
  return (
    '<fieldset class="store-hours" data-weekly-hours><legend' +
    tr('Horario semanal') +
    '>Horario semanal</legend>' +
    (noctiva
      ? '<p class="store-hours-policy"' +
        tr(
          'Puedes recibir pedidos fuera del horario. No se programan automáticamente: la tienda confirma cuándo puede atenderlos.',
        ) +
        '>Puedes recibir pedidos fuera del horario. No se programan automáticamente: la tienda confirma cuándo puede atenderlos.</p>'
      : '<p>Horas locales. Si el cierre es anterior a la apertura, termina el día siguiente (+1). Un día cerrado no inicia nuevas franjas; puede continuar la del día anterior.</p>') +
    (visual ? renderWeeklyTimeline(draft) : '') +
    '<div class="store-hours-overview">' +
    (visual
      ? '<div class="settings-week-summary-card"><strong' +
        tr('Resumen del horario') +
        '>Resumen del horario</strong><p class="store-hours-week-summary" data-hours-week-summary>' +
        summarizeSettingsWeek(draft, 'es') +
        '</p><small' +
        tr('Las excepciones tienen prioridad en las fechas indicadas.') +
        '>Las excepciones tienen prioridad en las fechas indicadas.</small></div>'
      : '<p class="store-hours-week-summary" data-hours-week-summary></p>') +
    '<div class="store-hours-tools" hidden>' +
    (visual ? '<div class="store-hours-copy">' : '') +
    '<button type="button" data-copy-monday aria-describedby="copy-monday-explainer"' +
    tr('Copiar lunes a laborables') +
    '>Copiar lunes a laborables</button><small id="copy-monday-explainer"' +
    tr('Sustituye el horario de martes a viernes.') +
    '>Sustituye el horario de martes a viernes.</small>' +
    (visual
      ? '</div><div class="store-hours-copy"><button type="button" data-copy-all aria-describedby="copy-all-explainer"' +
        tr('Copiar lunes a todos') +
        '>Copiar lunes a todos</button><small id="copy-all-explainer"' +
        tr('Sustituye el horario de martes a domingo.') +
        '>Sustituye el horario de martes a domingo.</small></div>'
      : '') +
    '<span data-copy-notice role="status"></span></div></div>' +
    (visual
      ? '<h3 class="settings-hours-editor-title"' +
        tr('Edita las franjas de cada día') +
        '>Edita las franjas de cada día</h3>'
      : '') +
    keys
      .map((day) => {
        const field = 'hours_' + day;
        const row = hours[day];
        const summary = row.closed
          ? 'Cerrado'
          : [row.first, row.second]
              .filter(Boolean)
              .map((slot) => rangeLabel({ start: safeTime(slot?.start), end: safeTime(slot?.end) }))
              .join(' · ');
        return (
          `<fieldset class="store-hours-day" data-hour-day="${day}"><legend${tr(days[day])}>${days[day]}</legend>
        <div class="store-hours-head"><span class="store-hours-day-name" aria-hidden="true"${tr(days[day])}>${days[day]}</span>
        <label data-hour-fallback>${label('Estado')} <select name="${field}_mode"><option value="closed"${row.closed ? ' selected' : ''}${tr('Cerrado')}>Cerrado</option><option value="open"${row.closed ? '' : ' selected'}${tr('Abierto')}>Abierto</option></select></label>
        <label class="store-hours-switch" hidden><input type="checkbox" role="switch" aria-label="Abrir el ${days[day].toLowerCase()}" data-hour-switch${row.closed ? '' : ' checked'}> <span data-hour-state></span></label>
        <span class="store-hours-summary" data-hour-summary>${summary}</span></div>` +
          `<div class="store-hours-ranges" data-hour-ranges>` +
          slots
            .map(
              (slot, i) =>
                `<div class="store-hours-slot" data-hour-slot="${slot}"><label>${visual ? hoursSlotSpan('Apertura', i + 1) : 'Apertura ' + (i + 1)} <input type="text" inputmode="text" placeholder="HH:MM" maxlength="5" pattern="(?:[01][0-9]|2[0-3]):[0-5][0-9]" data-time-24h name="${field}_${slot}_start" value="${safeTime(row[slot]?.start)}"></label><label>${visual ? hoursSlotSpan('Cierre', i + 1) : 'Cierre ' + (i + 1)} <input type="text" inputmode="text" placeholder="HH:MM" maxlength="5" pattern="(?:[01][0-9]|2[0-3]):[0-5][0-9]" data-time-24h name="${field}_${slot}_end" value="${safeTime(row[slot]?.end)}"></label></div>`,
            )
            .join('') +
          '<button type="button" data-hour-second hidden>Añadir segunda franja</button></div>' +
          (noctiva
            ? '<button type="button" class="store-hours-open" data-hour-open hidden>Abrir<span class="sr-only"> ' +
              days[day].toLowerCase() +
              '</span></button><small id="' +
              field +
              '_error" class="settings-error" data-hour-error hidden></small>'
            : '') +
          '</fieldset>'
        );
      })
      .join('') +
    (noctiva
      ? '<p class="store-hours-zone"' +
        tr(
          'Horas locales: Europe/Madrid. Un cierre anterior a la apertura termina al día siguiente (+1). Un día cerrado no inicia nuevas franjas; puede continuar la del día anterior.',
        ) +
        '>Horas locales: Europe/Madrid. Un cierre anterior a la apertura termina al día siguiente (+1). Un día cerrado no inicia nuevas franjas; puede continuar la del día anterior.</p>'
      : '') +
    '</fieldset>'
  );
}
export const noctivaHoursCss = `
/* NOCTIVA weekly schedule: form semantics stay unchanged without scripts. */
.noctiva-settings [data-settings-fold="4"]{
  container-type:inline-size;overflow-anchor:none;
}
.noctiva-settings [data-settings-fold="4"] .store-hours{
  min-inline-size:0;padding:0.65rem 0;border:0;margin:0;
}
.noctiva-settings [data-settings-fold="4"] .store-hours>legend{
  position:absolute;inline-size:1px;block-size:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;
}
.noctiva-settings [data-settings-fold="4"] .store-hours-policy,
.noctiva-settings [data-settings-fold="4"] .store-hours-zone{color:var(--n-custom-muted,var(--settings-ink))}
.noctiva-settings [data-settings-fold="4"] .store-hours-zone{margin:.65rem 0 0}
.noctiva-settings .store-hours-overview{
  display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:.45rem 1rem;margin:.75rem 0;
}
.noctiva-settings .store-hours-overview .store-hours-week-summary{
  padding:.42rem .65rem;margin:0;font-weight:650;
  background:var(--n-custom-positive-soft,var(--settings-paper));border-radius:8px;
}
.noctiva-settings .store-hours-overview .store-hours-tools{
  display:grid;justify-items:start;gap:.2rem;margin:0;
}
.noctiva-settings [data-hours-ready] .store-hours-day{
  display:grid;grid-template-columns:1fr;gap:6px;align-items:center;
  min-inline-size:0;margin:.25rem 0;padding:.3rem .55rem;
  color:var(--n-custom-text,var(--settings-ink));
  background:var(--n-custom-field,var(--settings-paper));
  border:1px solid var(--n-custom-border,var(--settings-line));border-radius:8px;
}
.noctiva-settings [data-hours-ready] .store-hours-day[data-hour-state=closed]{
  background:color-mix(in srgb,var(--n-custom-card,var(--settings-paper)),var(--n-custom-text,var(--settings-ink)) 6%);
}
.noctiva-settings [data-hours-ready] .store-hours-head{
  grid-template-columns:minmax(0,1fr) max-content;gap:5px 8px;
}
.noctiva-settings [data-hours-ready] .store-hours-summary{grid-column:1/-1;color:var(--n-custom-muted,var(--settings-ink))}
.noctiva-settings [data-hours-ready] .store-hours-ranges{
  display:grid;grid-template-columns:minmax(0,1fr);align-content:center;align-items:center;gap:4px;
}
.noctiva-settings [data-hours-ready] .store-hours-day[data-hour-state=closed] .store-hours-ranges{display:grid}
.noctiva-settings [data-hours-ready] .store-hours-slot{
  grid-template-columns:repeat(2,minmax(0,1fr));align-items:end;
}
.noctiva-settings [data-hours-ready] .store-hours-slot>label{margin:0;font-size:.82rem}
.noctiva-settings [data-hours-ready] .store-hours-slot input[data-time-24h]{
  box-sizing:border-box;min-inline-size:0;width:100%;max-inline-size:7rem;min-height:44px;
  margin:.16rem 0 0;padding:.2rem .35rem;font-size:.875rem;
}
.noctiva-settings [data-hours-ready] .store-hours-slot input[data-time-24h]:disabled{opacity:.52}
.noctiva-settings [data-hours-ready] .store-hours-switch{
  flex-direction:column;justify-content:center;align-items:center;justify-self:center;gap:3px;
  min-inline-size:50px;cursor:pointer;white-space:nowrap;text-align:center;font-size:.77rem;line-height:1.15;
}
.noctiva-settings [data-hours-ready] .store-hours-switch input[data-hour-switch]{
  box-sizing:border-box;inline-size:36px!important;block-size:20px!important;min-inline-size:36px!important;min-block-size:20px!important;padding:0!important;
  background:var(--n-custom-field,var(--settings-paper));border:1px solid currentColor;
  color:var(--n-custom-text,var(--settings-ink));cursor:pointer;
}
.noctiva-settings [data-hours-ready] .store-hours-switch input[data-hour-switch]::before{
  box-sizing:border-box;inset:2px auto auto 2px;width:14px;height:14px;border:0;
}
.noctiva-settings [data-hours-ready] .store-hours-switch input[data-hour-switch]:checked::before{left:auto;right:2px}
.noctiva-settings [data-hours-ready] .store-hours-switch input[data-hour-switch]:checked{
  background:var(--n-custom-confirm,var(--settings-sage));border-color:var(--n-custom-confirm,var(--settings-sage));
  color:var(--n-custom-confirm-text,#fff);
}
.noctiva-settings [data-hours-ready] [data-hour-second],
.noctiva-settings [data-hours-ready] [data-hour-open],
.noctiva-settings [data-copy-monday],
.noctiva-settings .settings-exceptions [data-add-exception]{
  min-height:44px;justify-self:start;max-width:100%;
  color:var(--n-custom-text,var(--settings-ink));
  background:var(--n-custom-field,var(--settings-paper));
  border:1px solid var(--n-custom-border,var(--settings-line));font-size:.82rem;padding:.3rem .6rem;
}
.noctiva-settings [data-hours-ready] [data-hour-error]{grid-column:1/-1}
.noctiva-settings .settings-exceptions label,.noctiva-settings .settings-exceptions fieldset,
.noctiva-settings .settings-exceptions :is(input,select){min-inline-size:0;max-inline-size:100%}
/* The timeline is purely presentational; all submitted fields and validation remain in the editor. */
.noctiva-settings .settings-week-visual{
  background:#fff7e9;color:#2b1d3a;border:1px solid #d8bfa5;border-radius:12px;padding:12px;
}
.noctiva-settings .settings-week-visual h3,.noctiva-settings .settings-hours-editor-title{margin:0 0 .6rem;font-size:1.04rem;line-height:1.3}
.noctiva-settings .settings-week-axis{
  display:flex;justify-content:space-between;margin:0 8.25rem 3px 3rem;
  font-size:.69rem;color:#615063;font-variant-numeric:tabular-nums;
}
.noctiva-settings .settings-week-lines{list-style:none;padding:0;margin:0;display:grid;gap:6px}
.noctiva-settings .settings-week-lines li{
  display:grid;grid-template-columns:2.6rem minmax(0,1fr) 8rem;gap:6px;align-items:center;
}
.noctiva-settings .settings-week-day{font-weight:650;font-size:.81rem}
.noctiva-settings .settings-week-track{
  position:relative;height:12px;border-radius:4px;background:repeating-linear-gradient(90deg,#e9e1d5 0,#e9e1d5 calc(25% - 1px),#d2c2ad calc(25% - 1px),#d2c2ad 25%);overflow:hidden;
}
.noctiva-settings .settings-week-track>span{position:absolute;height:100%;border-radius:3px;background:#52734e}
.noctiva-settings .settings-week-range{font-size:.76rem;overflow-wrap:normal;font-variant-numeric:tabular-nums;text-align:right}
.noctiva-settings .settings-week-summary-card{
  min-width:0;width:100%;display:grid;gap:4px;padding:.65rem .8rem;border:1px solid #809b73;
  background:#e6eadb;color:#294632;border-radius:10px;
}
.noctiva-settings .settings-week-summary-card .store-hours-week-summary{padding:0;background:transparent;overflow-wrap:anywhere;line-height:1.4}
.noctiva-settings .settings-week-summary-card small{font-size:.77rem;line-height:1.4}
.noctiva-settings .store-hours-overview .store-hours-tools{
  width:100%;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;align-items:start;
}
.noctiva-settings .store-hours-copy{display:grid;gap:4px;min-width:0;font-size:.78rem}
.noctiva-settings .store-hours-copy button{
  display:block;width:100%;min-height:44px;background:#e6eadb;color:#315b38;text-align:left;border:1px solid #6f8d68;border-radius:9px;
  padding:.42rem .65rem;font-weight:650;overflow-wrap:break-word;
}
.noctiva-settings .store-hours-tools [data-copy-notice]{grid-column:1/-1}
.noctiva-settings [data-settings-fold="4"] .settings-exception{
  border-radius:11px;background:#fff7e9;color:#2b1d3a;padding:10px;overflow-wrap:anywhere;
}
.noctiva-settings [data-settings-fold="4"] .settings-exception-heading{
  grid-column:1/-1;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;align-items:start;
  padding-block:4px 8px;border-bottom:1px solid #d8bfa5;line-height:1.35;
}
.noctiva-settings [data-settings-fold="4"] .settings-exception-heading strong{min-width:0;font-size:.93rem}
.noctiva-settings [data-settings-fold="4"] .settings-exception-heading span{
  font-size:.75rem;color:#553b49;background:#eaded6;padding:4px 7px;border-radius:8px;
}
.noctiva-settings [data-settings-fold="4"] .settings-exception [data-remove-exception]{min-height:44px}
.noctiva-settings [data-settings-fold="4"] [data-exception-empty]{margin:0;padding:10px;background:#fff7e9;border-radius:8px}
@container(max-width:410px){
  .noctiva-settings .settings-week-axis{margin-inline:2.65rem 0}
  .noctiva-settings .settings-week-lines li{grid-template-columns:2.25rem minmax(0,1fr);gap:3px 6px}
  .noctiva-settings .settings-week-range{grid-column:2;text-align:left}
  .noctiva-settings .store-hours-overview .store-hours-tools{grid-template-columns:1fr}
  .noctiva-settings [data-settings-fold="4"] .settings-exception-heading{grid-template-columns:1fr}
  .noctiva-settings [data-settings-fold="4"] .settings-exception-heading span{justify-self:start}
}
@container (min-width: 470px){
  .noctiva-settings [data-hours-ready] .store-hours-ranges{
    grid-template-columns:repeat(2,minmax(0,14.5rem)) max-content;
    justify-content:start;column-gap:.8rem;
  }
  .noctiva-settings [data-hours-ready] .store-hours-slot{gap:.35rem}
  .noctiva-settings [data-hours-ready] .store-hours-slot[data-hour-slot=first]{grid-area:1/1}
  .noctiva-settings [data-hours-ready] .store-hours-slot[data-hour-slot=second]{grid-area:1/2}
  .noctiva-settings [data-hours-ready] .store-hours-slot input[data-time-24h]{min-height:34px}
  .noctiva-settings [data-hours-ready] [data-hour-second]{
    grid-area:1/3;align-self:end;width:34px;min-width:34px;height:34px;min-height:34px;
    padding:0;font-size:0;line-height:1;
  }
  .noctiva-settings [data-hours-ready] [data-hour-second]::after{content:'+';font-size:1.15rem}
  .noctiva-settings [data-hours-ready] [data-hour-second][aria-expanded=true]::after{content:'−'}
  .noctiva-settings [data-hours-ready] .store-hours-day[data-hour-state=closed]{position:relative}
  .noctiva-settings [data-hours-ready] .store-hours-day[data-hour-state=closed] .store-hours-ranges{padding-inline-end:4.7rem}
  .noctiva-settings [data-hours-ready] [data-hour-open]{position:absolute;inset:auto .55rem .3rem auto}
}
@container (min-width: 610px){
  .noctiva-settings [data-hours-ready] .store-hours-day{grid-template-columns:9.4rem minmax(0,1fr);gap:.8rem;align-items:start}
  .noctiva-settings [data-hours-ready] .store-hours-summary{display:none}
}

`;
