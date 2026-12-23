import { noctivaVariety } from './noctiva-variety.js';
import { readable } from './noctiva-theme-model.js';

export const defaultBadgeColor = '#7654AD';
const colors = {
  premium: '#A46A17',
  helveticus: '#7654AD',
  shirota: '#48749F',
  gasseri: '#4D7848',
  reuteri: '#A25C29',
} as const;
export const isBadgeColor = (v: unknown): v is string =>
  typeof v === 'string' && /^#[a-f0-9]{6}$/i.test(v);
type Badge = { label: string; color: string; tone?: keyof typeof colors };
type BadgeFields = { name: string; short_name: string | null; badge_color: string | null };

export function productBadge(item: BadgeFields, noctiva: boolean): Badge | null {
  const legacy = noctiva ? noctivaVariety(item.name) : null;
  // Empty means the merchant explicitly removed the label. NULL is a legacy row.
  const label = item.short_name ?? legacy?.label;
  if (!label) return null;
  return {
    label,
    color: isBadgeColor(item.badge_color)
      ? item.badge_color
      : legacy
        ? colors[legacy.tone]
        : defaultBadgeColor,
    tone: legacy?.tone,
  };
}

export function badgeMarkup(badge: Badge | null, escape: (plain: string) => string): string {
  return badge
    ? `<span class="noctiva-culture" data-product-badge-color="${escape(badge.color)}"${badge.tone ? ` data-culture="${badge.tone}"` : ''}>${escape(badge.label)}</span>`
    : '';
}

export function paintBadgeColor(element: HTMLElement, value: unknown) {
  if (!isBadgeColor(value)) return;
  // Assignment via CSSOM preserves the site's policy against inline stylesheet markup.
  element.style.setProperty('background-color', value, 'important');
  element.style.setProperty(
    'color',
    readable('#FFFFFF', value) ? '#FFFFFF' : '#11101A',
    'important',
  );
}
export function paintProductBadges() {
  document
    .querySelectorAll<HTMLElement>('[data-product-badge-color]')
    .forEach((badge) => paintBadgeColor(badge, badge.dataset.productBadgeColor));
}
