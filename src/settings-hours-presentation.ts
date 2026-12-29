import type { Language } from './language.js';
import {
  clockMinutes,
  minutesPerDay,
  overnight,
  rangeEndMinutes,
  rangeLabel,
  rangesOverlap,
  validRange,
} from './domain/hours-range.ts';

const languages: Language[] = ['es', 'ca', 'en', 'fr', 'de', 'nl'];
const copies = {
  'Horario semanal': [
    'Horari setmanal',
    'Weekly hours',
    'Horaires hebdomadaires',
    'Wochenöffnungszeiten',
    'Openingstijden',
  ],
  'Horario de atención de la tienda.': [
    'Horari d’atenció de la botiga.',
    'Shop opening hours.',
    'Horaires d’ouverture du commerce.',
    'Öffnungszeiten des Geschäfts.',
    'Openingstijden van de winkel.',
  ],
  'Puedes recibir pedidos fuera del horario. No se programan automáticamente: la tienda confirma cuándo puede atenderlos.':
    [
      'Pots rebre comandes fora de l’horari. No es programen automàticament: la botiga confirma quan pot atendre-les.',
      'You can receive orders outside opening hours. They are not scheduled automatically: the shop confirms when it can fulfil them.',
      'Vous pouvez recevoir des commandes hors des horaires. Elles ne sont pas planifiées automatiquement : le commerce confirme quand il peut les traiter.',
      'Bestellungen sind auch außerhalb der Öffnungszeiten möglich. Sie werden nicht automatisch geplant: Das Geschäft bestätigt, wann es sie bearbeiten kann.',
      'Je kunt buiten openingstijden bestellingen ontvangen. Deze worden niet automatisch ingepland: de winkel bevestigt wanneer ze kunnen worden uitgevoerd.',
    ],
  'Vista semanal': [
    'Vista setmanal',
    'Weekly overview',
    'Vue hebdomadaire',
    'Wochenübersicht',
    'Weekoverzicht',
  ],
  'Edita las franjas de cada día': [
    'Edita les franges de cada dia',
    'Edit each day’s time slots',
    'Modifiez les créneaux de chaque jour',
    'Zeitfenster für jeden Tag bearbeiten',
    'Bewerk de tijdvakken per dag',
  ],
  'Resumen del horario': [
    'Resum de l’horari',
    'Hours summary',
    'Résumé des horaires',
    'Zusammenfassung der Öffnungszeiten',
    'Overzicht openingstijden',
  ],
  'Las excepciones tienen prioridad en las fechas indicadas.': [
    'Les excepcions tenen prioritat en les dates indicades.',
    'Exceptions take priority on the specified dates.',
    'Les exceptions sont prioritaires aux dates indiquées.',
    'Ausnahmen haben an den angegebenen Tagen Vorrang.',
    'Uitzonderingen hebben voorrang op de opgegeven datums.',
  ],
  'Copiar lunes a laborables': [
    'Copia dilluns als feiners',
    'Copy Monday to weekdays',
    'Copier lundi aux jours ouvrés',
    'Montag auf Werktage kopieren',
    'Maandag naar werkdagen kopiëren',
  ],
  'Copiar lunes a todos': [
    'Copia dilluns a tots els dies',
    'Copy Monday to all days',
    'Copier lundi à tous les jours',
    'Montag auf alle Tage kopieren',
    'Maandag naar alle dagen kopiëren',
  ],
  'Sustituye el horario de martes a viernes.': [
    'Substitueix l’horari de dimarts a divendres.',
    'Replaces Tuesday through Friday.',
    'Remplace les horaires du mardi au vendredi.',
    'Ersetzt die Zeiten von Dienstag bis Freitag.',
    'Vervangt de tijden van dinsdag t/m vrijdag.',
  ],
  'Sustituye el horario de martes a domingo.': [
    'Substitueix l’horari de dimarts a diumenge.',
    'Replaces Tuesday through Sunday.',
    'Remplace les horaires du mardi au dimanche.',
    'Ersetzt die Zeiten von Dienstag bis Sonntag.',
    'Vervangt de tijden van dinsdag t/m zondag.',
  ],
  'Se sustituirá el horario de martes a viernes. ¿Continuar?': [
    'Se substituirà l’horari de dimarts a divendres. Vols continuar?',
    'Tuesday through Friday will be replaced. Continue?',
    'Les horaires du mardi au vendredi seront remplacés. Continuer ?',
    'Dienstag bis Freitag werden ersetzt. Fortfahren?',
    'Dinsdag t/m vrijdag worden vervangen. Doorgaan?',
  ],
  'Se sustituirá el horario de martes a domingo. ¿Continuar?': [
    'Se substituirà l’horari de dimarts a diumenge. Vols continuar?',
    'Tuesday through Sunday will be replaced. Continue?',
    'Les horaires du mardi au dimanche seront remplacés. Continuer ?',
    'Dienstag bis Sonntag werden ersetzt. Fortfahren?',
    'Dinsdag t/m zondag worden vervangen. Doorgaan?',
  ],
  'Horario del lunes copiado de martes a viernes.': [
    'Horari de dilluns copiat de dimarts a divendres.',
    'Monday’s hours copied to Tuesday through Friday.',
    'Horaires du lundi copiés du mardi au vendredi.',
    'Montagszeiten auf Dienstag bis Freitag kopiert.',
    'Maandag gekopieerd naar dinsdag t/m vrijdag.',
  ],
  'Horario del lunes copiado de martes a domingo.': [
    'Horari de dilluns copiat de dimarts a diumenge.',
    'Monday’s hours copied to Tuesday through Sunday.',
    'Horaires du lundi copiés du mardi au dimanche.',
    'Montagszeiten auf Dienstag bis Sonntag kopiert.',
    'Maandag gekopieerd naar dinsdag t/m zondag.',
  ],
  Lunes: ['Dilluns', 'Monday', 'Lundi', 'Montag', 'Maandag'],
  Martes: ['Dimarts', 'Tuesday', 'Mardi', 'Dienstag', 'Dinsdag'],
  Miércoles: ['Dimecres', 'Wednesday', 'Mercredi', 'Mittwoch', 'Woensdag'],
  Jueves: ['Dijous', 'Thursday', 'Jeudi', 'Donnerstag', 'Donderdag'],
  Viernes: ['Divendres', 'Friday', 'Vendredi', 'Freitag', 'Vrijdag'],
  Sábado: ['Dissabte', 'Saturday', 'Samedi', 'Samstag', 'Zaterdag'],
  Domingo: ['Diumenge', 'Sunday', 'Dimanche', 'Sonntag', 'Zondag'],
  Estado: ['Estat', 'Status', 'État', 'Status', 'Status'],
  Abierto: ['Obert', 'Open', 'Ouvert', 'Geöffnet', 'Open'],
  Cerrado: ['Tancat', 'Closed', 'Fermé', 'Geschlossen', 'Gesloten'],
  'Por completar': ['Per completar', 'Incomplete', 'À compléter', 'Unvollständig', 'Onvolledig'],
  'Cerrado toda la semana': [
    'Tancat tota la setmana',
    'Closed all week',
    'Fermé toute la semaine',
    'Die ganze Woche geschlossen',
    'De hele week gesloten',
  ],
  'fin de semana cerrado': [
    'cap de setmana tancat',
    'closed on weekends',
    'fermé le week-end',
    'am Wochenende geschlossen',
    'in het weekend gesloten',
  ],
  Apertura: ['Obertura', 'Opening', 'Ouverture', 'Öffnung', 'Opening'],
  Cierre: ['Tancament', 'Closing', 'Fermeture', 'Schließung', 'Sluiting'],
  Abrir: ['Obre', 'Open', 'Ouvrir', 'Öffnen', 'Openen'],
  'Añadir segunda franja': [
    'Afegeix una segona franja',
    'Add second time slot',
    'Ajouter un deuxième créneau',
    'Zweites Zeitfenster hinzufügen',
    'Tweede tijdvak toevoegen',
  ],
  'Quitar segunda franja': [
    'Treu la segona franja',
    'Remove second time slot',
    'Retirer le deuxième créneau',
    'Zweites Zeitfenster entfernen',
    'Tweede tijdvak verwijderen',
  ],
  'Horas locales: Europe/Madrid. Un cierre anterior a la apertura termina al día siguiente (+1). Un día cerrado no inicia nuevas franjas; puede continuar la del día anterior.':
    [
      'Hores locals: Europe/Madrid. Un tancament anterior a l’obertura acaba l’endemà (+1). Un dia tancat no inicia noves franges; pot continuar la del dia anterior.',
      'Local time: Europe/Madrid. A closing time earlier than opening ends the next day (+1). A closed day has no new openings; the previous day’s slot can continue.',
      'Heure locale : Europe/Madrid. Une fermeture antérieure à l’ouverture se termine le lendemain (+1). Un jour fermé ne débute pas de nouveaux créneaux ; celui de la veille peut continuer.',
      'Ortszeit: Europe/Madrid. Eine frühere Schließzeit als Öffnungszeit endet am Folgetag (+1). An einem geschlossenen Tag beginnt kein neues Zeitfenster; das vom Vortag kann weiterlaufen.',
      'Lokale tijd: Europe/Madrid. Een sluitingstijd vóór de opening eindigt de volgende dag (+1). Op een gesloten dag beginnen geen nieuwe tijdvakken; het tijdvak van de vorige dag kan doorgaan.',
    ],
  'Desde el día anterior': [
    'Des del dia anterior',
    'From the previous day',
    'Depuis la veille',
    'Vom Vortag',
    'Vanaf de vorige dag',
  ],
  'Cerrado (sin nuevas aperturas)': [
    'Tancat (sense noves obertures)',
    'Closed (no new openings)',
    'Fermé (pas de nouvelles ouvertures)',
    'Geschlossen (keine neue Öffnung)',
    'Gesloten (geen nieuwe openingen)',
  ],
  'Días especiales / vacaciones': [
    'Dies especials / vacances',
    'Special days / holidays',
    'Jours spéciaux / vacances',
    'Besondere Tage / Urlaub',
    'Speciale dagen / vakantie',
  ],
  'Estas fechas tienen prioridad sobre el horario semanal.': [
    'Aquestes dates tenen prioritat sobre l’horari setmanal.',
    'These dates override the weekly hours.',
    'Ces dates sont prioritaires sur les horaires hebdomadaires.',
    'Diese Termine haben Vorrang vor den Wochenöffnungszeiten.',
    'Deze datums hebben voorrang op de wekelijkse openingstijden.',
  ],
  'Día especial': ['Dia especial', 'Special day', 'Jour spécial', 'Besonderer Tag', 'Speciale dag'],
  'Nueva excepción': [
    'Nova excepció',
    'New exception',
    'Nouvelle exception',
    'Neue Ausnahme',
    'Nieuwe uitzondering',
  ],
  'Sin excepciones registradas': [
    'Sense excepcions registrades',
    'No exceptions recorded',
    'Aucune exception enregistrée',
    'Keine Ausnahmen eingetragen',
    'Geen uitzonderingen geregistreerd',
  ],
  Desde: ['Des de', 'From', 'Du', 'Von', 'Van'],
  'Hasta (opcional)': [
    'Fins a (opcional)',
    'Until (optional)',
    'Au (facultatif)',
    'Bis (optional)',
    'Tot (optioneel)',
  ],
  'Cerrado todo el día': [
    'Tancat tot el dia',
    'Closed all day',
    'Fermé toute la journée',
    'Ganztägig geschlossen',
    'Hele dag gesloten',
  ],
  'Horario especial': [
    'Horari especial',
    'Special hours',
    'Horaires spéciaux',
    'Besondere Öffnungszeiten',
    'Speciale openingstijden',
  ],
  'Motivo visible (opcional)': [
    'Motiu visible (opcional)',
    'Visible reason (optional)',
    'Motif visible (facultatif)',
    'Sichtbarer Grund (optional)',
    'Zichtbare reden (optioneel)',
  ],
  'Quitar excepción': [
    'Treu l’excepció',
    'Remove exception',
    'Retirer l’exception',
    'Ausnahme entfernen',
    'Uitzondering verwijderen',
  ],
  'Añadir excepción': [
    'Afegeix una excepció',
    'Add exception',
    'Ajouter une exception',
    'Ausnahme hinzufügen',
    'Uitzondering toevoegen',
  ],
  'Indica la primera franja, con apertura y cierre distintos.': [
    'Indica la primera franja, amb obertura i tancament diferents.',
    'Enter the first time slot with different opening and closing times.',
    'Indiquez le premier créneau avec une ouverture et une fermeture distinctes.',
    'Gib das erste Zeitfenster mit unterschiedlichen Öffnungs- und Schließzeiten an.',
    'Vul het eerste tijdvak in met verschillende openings- en sluitingstijden.',
  ],
  'Completa la segunda franja sin solapar la primera.': [
    'Completa la segona franja sense solapar la primera.',
    'Complete the second slot without overlapping the first.',
    'Complétez le deuxième créneau sans chevaucher le premier.',
    'Vervollständige das zweite Zeitfenster ohne Überschneidung.',
    'Voltooi het tweede tijdvak zonder het eerste te overlappen.',
  ],
  'La primera franja se solapa con el cierre del día anterior.': [
    'La primera franja se solapa amb el tancament del dia anterior.',
    'The first slot overlaps the previous day’s closing time.',
    'Le premier créneau chevauche la fermeture de la veille.',
    'Das erste Zeitfenster überschneidet sich mit der Schließzeit des Vortags.',
    'Het eerste tijdvak overlapt de sluitingstijd van de vorige dag.',
  ],
  'El cierre de la excepción se solapa con la apertura del día siguiente.': [
    'El tancament de l’excepció se solapa amb l’obertura de l’endemà.',
    'The exception’s closing time overlaps the following day’s opening.',
    'La fermeture exceptionnelle chevauche l’ouverture du lendemain.',
    'Die Schließzeit der Ausnahme überschneidet sich mit der Öffnung des Folgetags.',
    'De sluitingstijd van de uitzondering overlapt de opening van de volgende dag.',
  ],
  'Introduce un rango de fechas válido.': [
    'Introdueix un interval de dates vàlid.',
    'Enter a valid date range.',
    'Saisissez une période valide.',
    'Gib einen gültigen Datumsbereich ein.',
    'Voer een geldig datumbereik in.',
  ],
  'El horario especial necesita apertura y cierre válidos.': [
    'L’horari especial necessita una obertura i un tancament vàlids.',
    'Enter valid opening and closing times for the special hours.',
    'Les horaires spéciaux nécessitent une ouverture et une fermeture valides.',
    'Besondere Öffnungszeiten benötigen gültige Öffnungs- und Schließzeiten.',
    'Speciale openingstijden vereisen geldige openings- en sluitingstijden.',
  ],
  'Este rango coincide con otra excepción.': [
    'Aquest interval coincideix amb una altra excepció.',
    'This date range overlaps another exception.',
    'Cette période chevauche une autre exception.',
    'Dieser Datumsbereich überschneidet sich mit einer anderen Ausnahme.',
    'Dit datumbereik overlapt een andere uitzondering.',
  ],
  'Hoy: cerrado': [
    'Avui: tancat',
    'Today: closed',
    'Aujourd’hui : fermé',
    'Heute: geschlossen',
    'Vandaag: gesloten',
  ],
  'Hoy: horario especial': [
    'Avui: horari especial',
    'Today: special hours',
    'Aujourd’hui : horaires spéciaux',
    'Heute: besondere Öffnungszeiten',
    'Vandaag: speciale openingstijden',
  ],
} satisfies Record<string, readonly string[]>;

export function hoursText(source: string, language: Language): string {
  return language === 'es'
    ? source
    : ((copies as Record<string, readonly string[]>)[source]?.[languages.indexOf(language) - 1] ??
        source);
}
export function hoursVariants(source: string): Record<Language, string> {
  return Object.fromEntries(languages.map((lang) => [lang, hoursText(source, lang)])) as Record<
    Language,
    string
  >;
}
const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!,
  );
export function hoursVariantAttr(source: string) {
  return 'data-i18n-variants="' + escape(JSON.stringify(hoursVariants(source))) + '"';
}
export function hoursSpan(source: string) {
  return '<span ' + hoursVariantAttr(source) + '>' + escape(source) + '</span>';
}
export function hoursSlotSpan(source: 'Apertura' | 'Cierre', number: number) {
  const values = Object.fromEntries(
    languages.map((language) => [language, hoursText(source, language) + ' ' + number]),
  );
  return (
    '<span data-i18n-variants="' +
    escape(JSON.stringify(values)) +
    '">' +
    source +
    ' ' +
    number +
    '</span>'
  );
}

export const hoursDays = [
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo',
] as const;
const shortDays: Record<Language, readonly string[]> = {
  es: ['Lun.', 'Mar.', 'Mié.', 'Jue.', 'Vie.', 'Sáb.', 'Dom.'],
  ca: ['Dl.', 'Dt.', 'Dc.', 'Dj.', 'Dv.', 'Ds.', 'Dg.'],
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  fr: ['Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.', 'Dim.'],
  de: ['Mo.', 'Di.', 'Mi.', 'Do.', 'Fr.', 'Sa.', 'So.'],
  nl: ['Ma.', 'Di.', 'Wo.', 'Do.', 'Vr.', 'Za.', 'Zo.'],
};
export type HoursDraftDay = { open: boolean; fields: string[]; second: boolean };
export function hourRanges(day: HoursDraftDay) {
  if (!day.open) return [];
  const [a, b, c, d] = day.fields;
  const first = { start: a, end: b };
  const second = { start: c, end: d };
  if (!validRange(first)) return null;
  if (day.second && (!validRange(second) || rangesOverlap(first, second))) return null;
  return [first, ...(day.second ? [second] : [])];
}
const trackInterval = (start: number, end: number) => ({
  left: (start / minutesPerDay) * 100,
  width: ((end - start) / minutesPerDay) * 100,
});
/** Opening-day portion only. The remainder is rendered on the next calendar-day line. */
export function timelineRanges(day: HoursDraftDay): { left: number; width: number }[] {
  return (hourRanges(day) ?? []).map((slot) =>
    trackInterval(clockMinutes(slot.start), Math.min(minutesPerDay, rangeEndMinutes(slot))),
  );
}
function previousTail(days: readonly HoursDraftDay[], index: number) {
  const prior = hourRanges(days[(index + days.length - 1) % days.length]);
  const slot = prior?.at(-1);
  return slot && overnight(slot) && clockMinutes(slot.end) > 0 ? slot : undefined;
}
export function calendarTimelineRanges(days: readonly HoursDraftDay[], index: number) {
  const tail = previousTail(days, index);
  return [
    ...(tail ? [trackInterval(0, clockMinutes(tail.end))] : []),
    ...timelineRanges(days[index]),
  ];
}
function calendarDaySummary(days: readonly HoursDraftDay[], index: number, language: Language) {
  const tail = previousTail(days, index);
  const own = summarizeDraftDay(days[index], language);
  return tail
    ? '00:00–' +
        tail.end +
        ' (' +
        hoursText('Desde el día anterior', language) +
        ')' +
        (days[index].open ? ' · ' + own : '')
    : own;
}
export function summarizeDraftDay(day: HoursDraftDay, language: Language) {
  const ranges = hourRanges(day);
  return ranges === null
    ? hoursText('Por completar', language)
    : ranges.length === 0
      ? hoursText('Cerrado', language)
      : ranges.map(rangeLabel).join(' / ');
}
export function summarizeSettingsWeek(days: readonly HoursDraftDay[], language: Language): string {
  if (days.every((day) => !day.open)) return hoursText('Cerrado toda la semana', language);
  const values = days.map((day, index) =>
    !day.open && previousTail(days, index)
      ? hoursText('Cerrado (sin nuevas aperturas)', language)
      : summarizeDraftDay(day, language),
  );
  const names = shortDays[language];
  const closedWeekend =
    days.length === 7 && !days[5].open && !days[6].open && !previousTail(days, 5);
  const entries: string[] = [];
  const limit = closedWeekend ? 5 : days.length;
  for (let i = 0; i < limit; ) {
    const first = i;
    const label = values[i++];
    while (i < limit && values[i] === label) i++;
    entries.push(names[first] + (i - first > 1 ? '–' + names[i - 1] : '') + ' ' + label);
  }
  if (closedWeekend) entries.push(hoursText('fin de semana cerrado', language));
  return entries.join(' · ');
}

export function renderWeeklyTimeline(days: readonly HoursDraftDay[]) {
  const heading = hoursText('Vista semanal', 'es');
  return `<section class="settings-week-visual" aria-labelledby="settings-week-heading"><h3 id="settings-week-heading" ${hoursVariantAttr(heading)}>${heading}</h3>
    <div class="settings-week-axis" aria-hidden="true"><span>00h</span><span>06h</span><span>12h</span><span>18h</span><span>24h</span></div>
    <ul class="settings-week-lines">${hoursDays
      .map(
        (day, index) =>
          `<li data-week-line="${index}"><span class="settings-week-day" title="${day}">${shortDays.es[index]}</span><span class="settings-week-track" aria-hidden="true">${calendarTimelineRanges(
            days,
            index,
          )
            .map(({ left, width }) => `<span style="left:${left}%;width:${width}%"></span>`)
            .join(
              '',
            )}</span><span class="settings-week-range">${calendarDaySummary(days, index, 'es')}</span></li>`,
      )
      .join('')}</ul></section>`;
}
export const currentHoursLanguage = (): Language =>
  languages.includes(document.documentElement.lang as Language)
    ? (document.documentElement.lang as Language)
    : 'es';

function localizedDate(date: string, language: Language) {
  const instant = new Date(date + 'T00:00:00Z');
  return Number.isNaN(instant.valueOf())
    ? ''
    : new Intl.DateTimeFormat(language, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(instant);
}

export function setupHoursVisual(form: HTMLFormElement, options: AddEventListenerOptions) {
  const schedule = form.querySelector<HTMLElement>('[data-weekly-hours]');
  if (!schedule?.querySelector('[data-week-line]')) return;
  const rows = Array.from(schedule.querySelectorAll<HTMLElement>('[data-hour-day]'));
  const lines = Array.from(schedule.querySelectorAll<HTMLElement>('[data-week-line]'));
  const errors = Array.from(Object.keys(copies));
  const errorSource = (text: string) =>
    errors.find((original) => languages.some((language) => hoursText(original, language) === text));
  function refresh() {
    const language = currentHoursLanguage();
    const days = rows.map(
      (row): HoursDraftDay => ({
        open: row.querySelector('select')?.value === 'open',
        fields: Array.from(row.querySelectorAll<HTMLInputElement>('input[data-time-24h]')).map(
          (input) => input.value,
        ),
        second: row.dataset.secondExpanded === 'true',
      }),
    );
    for (const [index, day] of days.entries()) {
      const row = rows[index];
      const line = lines[index];
      const title = line.querySelector<HTMLElement>('.settings-week-day')!;
      title.textContent = shortDays[language][index];
      title.title = hoursText(hoursDays[index], language);
      const track = line.querySelector<HTMLElement>('.settings-week-track')!;
      track.replaceChildren(
        ...calendarTimelineRanges(days, index).map(({ left, width }) => {
          const bar = document.createElement('span');
          bar.style.left = left + '%';
          bar.style.width = width + '%';
          return bar;
        }),
      );
      const summary = summarizeDraftDay(day, language);
      line.querySelector<HTMLElement>('.settings-week-range')!.textContent = calendarDaySummary(
        days,
        index,
        language,
      );
      row.querySelector<HTMLElement>('[data-hour-summary]')!.textContent = summary;
      row.querySelector<HTMLElement>('[data-hour-state]')!.textContent = hoursText(
        day.open ? 'Abierto' : 'Cerrado',
        language,
      );
      const second = row.querySelector<HTMLButtonElement>('[data-hour-second]')!;
      const secondLabel = hoursText(
        day.second ? 'Quitar segunda franja' : 'Añadir segunda franja',
        language,
      );
      second.textContent = secondLabel;
      second.title = secondLabel;
      const dayName = hoursText(hoursDays[index], language).toLocaleLowerCase(language);
      const toggle = row.querySelector<HTMLInputElement>('[data-hour-switch]')!;
      const label =
        {
          es: 'Abrir el ',
          ca: 'Obre el ',
          en: 'Open on ',
          fr: 'Ouvrir le ',
          de: 'Öffnen am ',
          nl: 'Open op ',
        }[language] + dayName;
      toggle.setAttribute('aria-label', label);
      const openButton = row.querySelector<HTMLButtonElement>('[data-hour-open]');
      if (openButton) {
        openButton.setAttribute('aria-label', hoursText('Abrir', language) + ' ' + dayName);
        if (openButton.firstChild?.nodeType === Node.TEXT_NODE)
          openButton.firstChild.nodeValue = hoursText('Abrir', language);
      }
    }
    const weekly = summarizeSettingsWeek(days, language);
    for (const element of Array.from(
      form.querySelectorAll<HTMLElement>(
        '[data-hours-week-summary],[data-hours-heading],[data-preview-hours]',
      ),
    ))
      element.textContent = weekly;
    const exceptionRows = Array.from(form.querySelectorAll<HTMLElement>('[data-exception-row]'));
    form
      .querySelector('[data-exception-empty]')
      ?.toggleAttribute('hidden', exceptionRows.length > 0);
    for (const entry of exceptionRows) {
      const val = (name: string) =>
        entry.querySelector<HTMLInputElement | HTMLSelectElement>('[name=' + name + ']')?.value ??
        '';
      const from = val('exception_from');
      const to = val('exception_to');
      const open = val('exception_mode') === 'open';
      const start = val('exception_start'),
        end = val('exception_end');
      const dateLabel = entry.querySelector<HTMLElement>('[data-exception-date]');
      if (dateLabel)
        dateLabel.textContent = from
          ? localizedDate(from, language) +
            (to && to !== from ? ' – ' + localizedDate(to, language) : '')
          : hoursText('Nueva excepción', language);
      const stateLabel = entry.querySelector<HTMLElement>('[data-exception-state]');
      if (stateLabel)
        stateLabel.textContent = open
          ? hoursText('Horario especial', language) +
            (validRange({ start, end }) ? ' · ' + rangeLabel({ start, end }) : '')
          : hoursText('Cerrado todo el día', language);
    }
    const today = form.dataset.settingsToday ?? '';
    const preview = form.querySelector<HTMLElement>('[data-preview-exception]');
    const active = exceptionRows.find((entry) => {
      const from = entry.querySelector<HTMLInputElement>('[name=exception_from]')?.value ?? '';
      const to = entry.querySelector<HTMLInputElement>('[name=exception_to]')?.value || from;
      return !!from && from <= today && to >= today;
    });
    if (preview && active) {
      const open =
        active.querySelector<HTMLSelectElement>('[name=exception_mode]')?.value === 'open';
      const start = active.querySelector<HTMLInputElement>('[name=exception_start]')?.value ?? '';
      const end = active.querySelector<HTMLInputElement>('[name=exception_end]')?.value ?? '';
      const note = active.querySelector<HTMLInputElement>('[name=exception_note]')?.value ?? '';
      preview.textContent =
        hoursText(open ? 'Hoy: horario especial' : 'Hoy: cerrado', language) +
        (open ? ' ' + rangeLabel({ start, end }) : '') +
        (note ? ' · ' + note : '');
    }
    for (const error of Array.from(
      form.querySelectorAll<HTMLElement>('[data-hour-error],[data-exception-error]'),
    )) {
      const source = errorSource(error.textContent ?? '');
      if (source) error.textContent = hoursText(source, language);
    }
    const notice = form.querySelector<HTMLElement>('[data-copy-notice]');
    if (notice) {
      const source = errorSource(notice.textContent ?? '');
      if (source) notice.textContent = hoursText(source, language);
    }
  }
  for (const event of ['input', 'change', 'click'] as const)
    form.addEventListener(event, refresh, options);
  document.addEventListener('pide-paga:language-changed', refresh, options);
  document.addEventListener(
    'submit',
    (event) => {
      if (event.target === form)
        queueMicrotask(() => {
          if (!options.signal?.aborted) refresh();
        });
    },
    { ...options, capture: true },
  );
  form.addEventListener('pide-paga:hours-validated', refresh, options);
  refresh();
}
