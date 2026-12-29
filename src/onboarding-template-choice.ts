import { categoryFromOnboarding, categoryProfile } from './store-template.js';

/** Only masters with an explicit publishable business-category mapping may be chosen. */
export const selectableTemplateIds = [
  'noctiva',
  'brasa',
  'cocktail',
  'cafe',
  'restaurant',
  'restaurantv2',
  'pastry',
  'general',
] as const;
export type OnboardingTemplateId = (typeof selectableTemplateIds)[number];
export function selectableTemplateId(value: unknown): value is OnboardingTemplateId {
  return typeof value === 'string' && (selectableTemplateIds as readonly string[]).includes(value);
}
export function templateForBusinessType(type: unknown): OnboardingTemplateId | null {
  const motif =
    typeof type === 'string' ? categoryProfile(categoryFromOnboarding(type))?.key : null;
  return selectableTemplateId(motif) ? motif : null;
}

/** Variants share a business category; the default remains the original master. */
export function templateMatchesType(id: unknown, type: unknown): boolean {
  const preferred = templateForBusinessType(type);
  return (
    selectableTemplateId(id) &&
    (id === preferred || (preferred === 'restaurant' && id === 'restaurantv2'))
  );
}
