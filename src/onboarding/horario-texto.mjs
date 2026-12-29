import { parseReviewedHourStrings } from '../domain/hours-range.ts';
import { acotar, dias } from './catalogo.mjs';

// Only explicit day labels are evidence for the opening schedule. The compact
// Spanish sequence L, M, X, J, V, S, D avoids the ambiguous M/M abbreviation.
const aliases = [
  'l lu lun lunes monday mon dilluns dl lundi montag mo maandag',
  'm ma mar martes tuesday tue dimarts dt mardi dienstag di dinsdag',
  'x mi mie mier miercoles wednesday wed dimecres dc mercredi mittwoch woensdag',
  'j ju jue jueves thursday thu dijous dj jeudi donnerstag donderdag',
  'v vi vie viernes friday fri divendres dv vendredi freitag vrijdag',
  's sa sab sabado saturday sat dissabte ds samedi sam samstag zaterdag',
  'd dom domingo sunday sun diumenge dg dimanche dim sonntag zondag',
].map((row) => new Set(row.split(' ')));
const dayIndex = (word) => aliases.findIndex((row) => row.has(word.replace(/\.$/u, '')));
const fold = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const label =
  /^(?:horario(?:s| de apertura)?|horari|opening hours|hours|horaires|offnungszeiten|openingstijden)\s*:\s*/u;
const closed = /^(?:cerrado|tancat|closed|ferme|geschlossen|gesloten)$/u;
const clause =
  /^([a-z]+\.?)(?:\s*(?:[-–—−]|\s+a\s+|\s+to\s+)\s*([a-z]+\.?))?(?:\s*(:)\s*|\s+)(.+)$/u;
const interval = /^(\d{1,2})(?::(\d{2}))?\s*[-–—−]\s*(\d{1,2})(?::(\d{2}))?$/u;
const time = (hour, minute) => hour.padStart(2, '0') + ':' + (minute ?? '00');

function canonical(value) {
  if (closed.test(value.trim())) return 'Cerrado';
  const ranges = value.split(/\s*[,;/·]\s*/u);
  const slots = ranges.map((range) => {
    const m = interval.exec(range.trim());
    return m ? time(m[1], m[2]) + '-' + time(m[3], m[4]) : null;
  });
  if (slots.some((slot) => slot === null) || slots.length > 2) return null;
  const normalized = slots.join(', ');
  return parseReviewedHourStrings([normalized]).ok ? normalized : null;
}

/** Read opening-hour declarations without turning ordinary menu rows into hours. */
export function createTextHoursReader(horario, dudas) {
  const conflicts = new Set();
  const doubt = (message) => dudas.push(acotar(message, 280));
  const clear = (index) => {
    horario[index] = null;
    conflicts.add(index);
  };
  return {
    read(line) {
      const normalized = fold(line);
      const explicit = label.test(normalized);
      const body = normalized.replace(label, '').trim();
      // The comma/semicolon separates a new day expression only when it is
      // followed by letters. Numeric split shifts stay within the same day.
      const parts = body.split(/\s*[,;]\s*(?=[a-z])/u);
      const first = clause.exec(parts[0]);
      const firstDay = first ? dayIndex(first[1]) : -1;
      if (!explicit) {
        if (firstDay < 0 || /[€$£¥]|\b(?:eur|usd|gbp|chf|jpy)\b/u.test(normalized)) return false;
        // A short label like "M 3.50" can be a menu item, not a weekday.
        if (
          !first[2] &&
          !first[3] &&
          !/^\d{1,2}(?::\d{1,2})?\s*[-–—−]/u.test(first[4]) &&
          !closed.test(first[4].trim())
        )
          return false;
      }
      for (const part of parts) {
        const match = clause.exec(part.trim());
        const start = match ? dayIndex(match[1]) : -1;
        const end = match?.[2] ? dayIndex(match[2]) : start;
        if (!match || start < 0 || end < start) {
          doubt('Horario pendiente de revisar (día o rango ambiguo): ' + line);
          continue;
        }
        const value = canonical(match[4]);
        if (value === null) {
          doubt('Horario pendiente de revisar (franja inválida o ambigua): ' + line);
          for (let i = start; i <= end; i++) clear(i);
          continue;
        }
        for (let i = start; i <= end; i++) {
          if (conflicts.has(i)) continue;
          if (!horario[i]) horario[i] = value;
          else if (horario[i] !== value) {
            doubt('Horario contradictorio para ' + dias[i] + ': ' + horario[i] + ' / ' + line);
            clear(i);
          }
        }
      }
      return true;
    },
    finish() {
      // The core review parser validates overnight boundaries across adjacent
      // days, including Sunday/Monday. Keep both conflicting days in evidence;
      // neither declaration can be selected automatically.
      while (true) {
        const checked = parseReviewedHourStrings(horario);
        if (checked.ok) break;
        const day = checked.day;
        const previous = (day + dias.length - 1) % dias.length;
        doubt(
          'Horario solapado para ' +
            dias[previous] +
            ' / ' +
            dias[day] +
            ': ' +
            (horario[previous] ?? '') +
            ' / ' +
            (horario[day] ?? ''),
        );
        clear(previous);
        clear(day);
      }
      return [...conflicts].sort((a, b) => a - b);
    },
  };
}
