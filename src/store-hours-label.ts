import type { Database } from './d1.js';
import { validRange, rangeLabel } from './domain/hours-range.ts';
import { pickupHoursVariants } from './language-store-info.js';
import type { LocalizedVariants, PublishedDay } from './language-store-info.js';

const labels: Readonly<Record<string, string>> = {
  mon: 'lun',
  tue: 'mar',
  wed: 'mié',
  thu: 'jue',
  fri: 'vie',
  sat: 'sáb',
  sun: 'dom',
};

/** This is the shop's published weekly schedule, not the pickup partner's hours. */
export async function configuredShopHoursLabels(
  db: Database,
  slug: string,
): Promise<LocalizedVariants | undefined> {
  const row = await db
    .prepare('SELECT hours_json FROM store_operating_settings WHERE store_slug=?')
    .bind(slug)
    .first<{ hours_json: string }>();
  if (!row) return;
  let schedule: unknown;
  try {
    schedule = JSON.parse(row.hours_json);
  } catch {
    return;
  }
  if (!schedule || typeof schedule !== 'object') return;
  const active: PublishedDay[] = [];
  for (const [index, key] of Object.keys(labels).entries()) {
    const day = (schedule as Record<string, unknown>)[key];
    if (!day || typeof day !== 'object' || !('closed' in day) || day.closed !== false) continue;
    const valid = (slot: unknown) => {
      if (
        !slot ||
        typeof slot !== 'object' ||
        !('start' in slot) ||
        !('end' in slot) ||
        typeof slot.start !== 'string' ||
        typeof slot.end !== 'string' ||
        !validRange({ start: slot.start, end: slot.end })
      )
        return '';
      return rangeLabel({ start: slot.start, end: slot.end });
    };
    const first = 'first' in day ? valid(day.first) : '';
    const second = 'second' in day ? valid(day.second) : '';
    if (first) active.push({ index, first, second });
  }
  return active.length ? pickupHoursVariants(active) : undefined;
}

/** Backward-compatible Spanish label. */
export async function configuredShopHoursLabel(
  db: Database,
  slug: string,
): Promise<string | undefined> {
  return (await configuredShopHoursLabels(db, slug))?.es;
}
