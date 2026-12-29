/** Civil time intervals on the date on which the opening begins (Europe/Madrid). */
export type TimeRange = Readonly<{ start: string; end: string }>;
export const minutesPerDay = 24 * 60;
export const isLocalTime = (value: string) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
export const clockMinutes = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const validRange = (range: TimeRange) =>
  isLocalTime(range.start) && isLocalTime(range.end) && range.start !== range.end;
export const overnight = (range: TimeRange) => validRange(range) && range.end < range.start;
export const rangeEndMinutes = (range: TimeRange) =>
  clockMinutes(range.end) + (overnight(range) ? minutesPerDay : 0);

/** Starts in both slots belong to the same calendar date; a first overnight slot must be last. */
export const rangesOverlap = (first: TimeRange, second: TimeRange) =>
  rangeEndMinutes(first) > clockMinutes(second.start);

/** Returns the following opening-day index whose start overlaps the previous day's tail. */
export function overlappingWeeklyStart(days: readonly (readonly TimeRange[])[]) {
  for (let index = 0; index < days.length; index++) {
    const previous = days[(index + days.length - 1) % days.length].at(-1);
    const first = days[index][0];
    if (
      previous &&
      first &&
      validRange(previous) &&
      validRange(first) &&
      overnight(previous) &&
      clockMinutes(previous.end) > clockMinutes(first.start)
    )
      return index;
  }
  return -1;
}

export const rangeLabel = (range: TimeRange) =>
  range.start + '–' + range.end + (overnight(range) ? ' (+1)' : '');

export type DatedHours = TimeRange & { from: string; to: string; closed: boolean };
/**
 * A date exception overrides all openings starting there, including a tail from a different
 * opening rule. Only the last overnight opening of an exceptional range can collide with
 * an ordinary following date; checking that boundary avoids expanding arbitrarily long ranges.
 */
export function overlappingExceptionTail(
  rows: readonly DatedHours[],
  days: readonly (readonly TimeRange[])[],
): number {
  for (const [index, row] of rows.entries()) {
    if (row.closed || !overnight(row) || clockMinutes(row.end) === 0) continue;
    const end = new Date((row.to || row.from) + 'T00:00:00Z');
    if (!Number.isFinite(end.valueOf())) continue;
    const next = new Date(end.valueOf() + 86_400_000);
    const date = next.toISOString().slice(0, 10);
    if (rows.some((other) => other.from <= date && date <= (other.to || other.from))) continue;
    const nextDayIndex = end.getUTCDay(); // Last date Sunday=0 -> next date Monday=0.
    const first = days[nextDayIndex]?.[0];
    if (first && validRange(first) && clockMinutes(row.end) > clockMinutes(first.start))
      return index;
  }
  return -1;
}

/** Text used by the progressive review: no inferred 24-hour openings or unknown formats. */
export function parseReviewedHourStrings(
  values: readonly unknown[],
): { ok: true; days: TimeRange[][] } | { ok: false; day: number } {
  const days: TimeRange[][] = [];
  for (let index = 0; index < 7; index++) {
    const value = values[index];
    const raw = typeof value === 'string' ? value.trim() : '';
    const closed = raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    if (!raw || /^(?:cerrado|tancat|closed|ferme|geschlossen|gesloten)$/.test(closed)) {
      days.push([]);
      continue;
    }
    const parts = raw.split(/\s*(?:,|;|\/|·)\s*/).filter(Boolean);
    const slots: TimeRange[] = [];
    for (const part of parts) {
      const match = /^(\d\d?:\d\d)\s*[-–—]\s*(\d\d?:\d\d)$/.exec(part);
      if (!match) return { ok: false, day: index };
      const slot = { start: match[1].padStart(5, '0'), end: match[2].padStart(5, '0') };
      if (!validRange(slot)) return { ok: false, day: index };
      slots.push(slot);
    }
    if (
      !slots.length ||
      slots.length > 2 ||
      (slots.length === 2 && rangesOverlap(slots[0], slots[1]))
    )
      return { ok: false, day: index };
    days.push(slots);
  }
  const overlap = overlappingWeeklyStart(days);
  return overlap < 0 ? { ok: true, days } : { ok: false, day: overlap };
}
