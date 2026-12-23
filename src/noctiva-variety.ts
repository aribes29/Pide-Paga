const noctivaVarieties = {
  mixto: {
    tone: 'premium',
    label: '4 cultivos',
    summary:
      'Mezcla de los cuatro cultivos: Original, Shirota, Gasseri y Helveticus, 100 g de cada uno.',
  },
  reuteri: {
    tone: 'reuteri',
    label: 'Reuteri',
    summary: 'Fermento lácteo artesano con dos cepas de L. reuteri.',
  },
  gasseri: {
    tone: 'gasseri',
    label: 'Gasseri',
    summary: 'Fermento lácteo artesano con cultivo Gasseri.',
  },
  shirota: {
    tone: 'shirota',
    label: 'Shirota',
    summary: 'Fermento lácteo artesano con cultivo Shirota.',
  },
  helveticus: {
    tone: 'helveticus',
    label: 'Helveticus',
    summary: 'Fermento lácteo artesano con cultivos Helveticus y B. longum.',
  },
} as const;
export function noctivaVariety(name: string) {
  const match =
    /^yocool\s+(mixto|premium|original(?: reuteri)?|gastrus|gasseri|shirota|helveticus)$/i.exec(
      name.trim(),
    );
  if (!match) return null;
  const variant = match[1].toLowerCase().replace(/^premium$/, 'mixto');
  const key =
    /^(original|gastrus)$/.test(variant) || variant === 'original reuteri'
      ? 'reuteri'
      : (variant as keyof typeof noctivaVarieties);
  return noctivaVarieties[key];
}
