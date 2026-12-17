const days = {
  mon:'Lunes', tue:'Martes', wed:'Miércoles', thu:'Jueves',
  fri:'Viernes', sat:'Sábado', sun:'Domingo',
} as const;
type Day = keyof typeof days;
type TimeRange = Readonly<{start:string; end:string}>;
type DayHours = Readonly<{closed:boolean; first:TimeRange|null; second:TimeRange|null}>;
export type StoreHours = Readonly<Record<Day, DayHours>>;
const keys = Object.keys(days) as Day[];
const slots = ['first','second'] as const;
const isoTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
export function defaultStoreHours():StoreHours {
  return Object.fromEntries(keys.map(day => [day,{closed:true,first:null,second:null}])) as StoreHours;
}
type ParseResult = {ok:true; hours:StoreHours}|{ok:false; error:string};

export function parseStoreHours(form:URLSearchParams):ParseResult {
  const hours = {...defaultStoreHours()};
  for (const day of keys) {
    const field = 'hours_'+day;
    const mode = form.getAll(field+'_mode');
    const invalid = (detail:string):ParseResult => ({ok:false,error:days[day]+': '+detail});
    if (mode.length!==1 || !['open','closed'].includes(mode[0])) return invalid('indica si está abierto o cerrado.');
    if (mode[0]==='closed') continue;
    const ranges:(TimeRange|null)[] = [];
    for (const slot of slots) {
      const starts = form.getAll(field+'_'+slot+'_start');
      const ends = form.getAll(field+'_'+slot+'_end');
      if (starts.length>1 || ends.length>1) return invalid('hay horas duplicadas.');
      const [start=''] = starts, [end=''] = ends;
      if (!start && !end) {ranges.push(null);continue;}
      if (!isoTime.test(start) || !isoTime.test(end)) return invalid('completa las dos horas de cada franja.');
      if (start>=end) return invalid('la hora de cierre debe ser posterior a la de apertura. No se puede cruzar medianoche.');
      ranges.push({start,end});
    }
    const [first,second] = ranges;
    if (!first) return invalid('indica la primera franja de apertura.');
    if (second && first.end>second.start) return invalid('la segunda franja debe empezar al terminar la primera o más tarde.');
    hours[day] = {closed:false,first,second};
  }
  return {ok:true,hours};
}

export function renderStoreHours(hours:StoreHours,noctiva=false):string {
  const safeTime = (time?:string) => time && isoTime.test(time) ? time : '';
  return '<fieldset class="store-hours" data-weekly-hours><legend>Horario semanal</legend>'
    + (noctiva?'<p>Horas locales: Europe/Madrid. Las franjas no pueden cruzar medianoche.</p><p>Los pedidos se pueden enviar fuera de horario. La tienda confirmará cuándo puede atenderlos.</p>':'<p>Horas locales. Las franjas no pueden cruzar medianoche.</p>')
    + '<p class="store-hours-week-summary" data-hours-week-summary></p>'
    + '<div class="store-hours-tools" hidden><button type="button" data-copy-monday aria-describedby="copy-monday-explainer">Copiar lunes a laborables</button><small id="copy-monday-explainer">Sustituye el horario de martes a viernes.</small><span data-copy-notice role="status"></span></div>'
    + keys.map(day => {
      const field = 'hours_'+day;
      const row = hours[day];
      const summary = row.closed ? 'Cerrado' : [row.first, row.second].filter(Boolean).map(slot => safeTime(slot?.start)+'–'+safeTime(slot?.end)).join(' · ');
      return `<fieldset class="store-hours-day" data-hour-day="${day}"><legend>${days[day]}</legend>
        <div class="store-hours-head"><span class="store-hours-day-name" aria-hidden="true">${days[day]}</span>
        <label data-hour-fallback>Estado <select name="${field}_mode"><option value="closed"${row.closed?' selected':''}>Cerrado</option><option value="open"${row.closed?'':' selected'}>Abierto</option></select></label>
        <label class="store-hours-switch" hidden><input type="checkbox" role="switch" aria-label="Abrir el ${days[day].toLowerCase()}" data-hour-switch${row.closed?'':' checked'}> <span data-hour-state></span></label>
        <span class="store-hours-summary" data-hour-summary>${summary}</span></div>`
        + `<div class="store-hours-ranges" data-hour-ranges>`
        + slots.map((slot,i)=>`<div class="store-hours-slot" data-hour-slot="${slot}"><label>Apertura ${i+1} <input type="time" name="${field}_${slot}_start" value="${safeTime(row[slot]?.start)}"></label><label>Cierre ${i+1} <input type="time" name="${field}_${slot}_end" value="${safeTime(row[slot]?.end)}"></label></div>`).join('')
        + '<button type="button" data-hour-second hidden>Añadir segunda franja</button></div>'+(noctiva?'<small class="settings-error" data-hour-error hidden></small>':'')+'</fieldset>';
    }).join('') + '</fieldset>';
}
