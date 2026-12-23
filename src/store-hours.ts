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
type TimeRange = Readonly<{ start: string; end: string }>;
type DayHours = Readonly<{ closed: boolean; first: TimeRange | null; second: TimeRange | null }>;
export type StoreHours = Readonly<Record<Day, DayHours>>;
const keys = Object.keys(days) as Day[];
const slots = ['first', 'second'] as const;
const isoTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
export function defaultStoreHours(): StoreHours {
  return Object.fromEntries(
    keys.map((day) => [day, { closed: true, first: null, second: null }]),
  ) as StoreHours;
}
type ParseResult = { ok: true; hours: StoreHours } | { ok: false; error: string };

export function parseStoreHours(form: URLSearchParams): ParseResult {
  const hours = { ...defaultStoreHours() };
  for (const day of keys) {
    const field = 'hours_' + day;
    const mode = form.getAll(field + '_mode');
    const invalid = (detail: string): ParseResult => ({
      ok: false,
      error: days[day] + ': ' + detail,
    });
    if (mode.length !== 1 || !['open', 'closed'].includes(mode[0]))
      return invalid('indica si está abierto o cerrado.');
    if (mode[0] === 'closed') continue;
    const ranges: (TimeRange | null)[] = [];
    for (const slot of slots) {
      const starts = form.getAll(field + '_' + slot + '_start');
      const ends = form.getAll(field + '_' + slot + '_end');
      if (starts.length > 1 || ends.length > 1) return invalid('hay horas duplicadas.');
      const [start = ''] = starts,
        [end = ''] = ends;
      if (!start && !end) {
        ranges.push(null);
        continue;
      }
      if (!isoTime.test(start) || !isoTime.test(end))
        return invalid('completa las dos horas de cada franja.');
      if (start >= end)
        return invalid(
          'la hora de cierre debe ser posterior a la de apertura. No se puede cruzar medianoche.',
        );
      ranges.push({ start, end });
    }
    const [first, second] = ranges;
    if (!first) return invalid('indica la primera franja de apertura.');
    if (second && first.end > second.start)
      return invalid('la segunda franja debe empezar al terminar la primera o más tarde.');
    hours[day] = { closed: false, first, second };
  }
  return { ok: true, hours };
}

export function renderStoreHours(hours: StoreHours, noctiva = false): string {
  const safeTime = (time?: string) => (time && isoTime.test(time) ? time : '');
  return (
    '<fieldset class="store-hours" data-weekly-hours><legend>Horario semanal</legend>' +
    (noctiva
      ? '<p class="store-hours-policy">Puedes recibir pedidos fuera del horario. No se programan automáticamente: la tienda confirma cuándo puede atenderlos.</p>'
      : '<p>Horas locales. Las franjas no pueden cruzar medianoche.</p>') +
    '<div class="store-hours-overview"><p class="store-hours-week-summary" data-hours-week-summary></p>' +
    '<div class="store-hours-tools" hidden><button type="button" data-copy-monday aria-describedby="copy-monday-explainer">Copiar lunes a laborables</button><small id="copy-monday-explainer">Sustituye el horario de martes a viernes.</small><span data-copy-notice role="status"></span></div></div>' +
    keys
      .map((day) => {
        const field = 'hours_' + day;
        const row = hours[day];
        const summary = row.closed
          ? 'Cerrado'
          : [row.first, row.second]
              .filter(Boolean)
              .map((slot) => safeTime(slot?.start) + '–' + safeTime(slot?.end))
              .join(' · ');
        return (
          `<fieldset class="store-hours-day" data-hour-day="${day}"><legend>${days[day]}</legend>
        <div class="store-hours-head"><span class="store-hours-day-name" aria-hidden="true">${days[day]}</span>
        <label data-hour-fallback>Estado <select name="${field}_mode"><option value="closed"${row.closed ? ' selected' : ''}>Cerrado</option><option value="open"${row.closed ? '' : ' selected'}>Abierto</option></select></label>
        <label class="store-hours-switch" hidden><input type="checkbox" role="switch" aria-label="Abrir el ${days[day].toLowerCase()}" data-hour-switch${row.closed ? '' : ' checked'}> <span data-hour-state></span></label>
        <span class="store-hours-summary" data-hour-summary>${summary}</span></div>` +
          `<div class="store-hours-ranges" data-hour-ranges>` +
          slots
            .map(
              (slot, i) =>
                `<div class="store-hours-slot" data-hour-slot="${slot}"><label>Apertura ${i + 1} <input type="text" inputmode="text" placeholder="HH:MM" maxlength="5" pattern="(?:[01][0-9]|2[0-3]):[0-5][0-9]" data-time-24h name="${field}_${slot}_start" value="${safeTime(row[slot]?.start)}"></label><label>Cierre ${i + 1} <input type="text" inputmode="text" placeholder="HH:MM" maxlength="5" pattern="(?:[01][0-9]|2[0-3]):[0-5][0-9]" data-time-24h name="${field}_${slot}_end" value="${safeTime(row[slot]?.end)}"></label></div>`,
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
      ? '<p class="store-hours-zone">Horas locales: Europe/Madrid. Las franjas no pueden cruzar medianoche.</p>'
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
