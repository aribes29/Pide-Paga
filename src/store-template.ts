/** Reusable, identity-free starter palettes. Existing custom import colors take precedence. */
export type CategoryProfile = Readonly<{
  key: TemplateMotif;
  label: string;
  color: string;
  background: string;
  radius: number;
}>;
const profiles: Record<string, CategoryProfile> = {
  Cafeterías: {
    key: 'cafe',
    label: 'CAFETERÍA',
    color: '#70513B',
    background: '#F6EBDD',
    radius: 16,
  },
  Restaurantes: {
    key: 'restaurant',
    label: 'RESTAURANTE',
    color: '#344D40',
    background: '#F1EEE4',
    radius: 12,
  },
  Pastelerías: {
    key: 'pastry',
    label: 'PASTELERÍA',
    color: '#92576A',
    background: '#FCEEF0',
    radius: 20,
  },
  Heladerías: {
    key: 'noctiva',
    label: 'HELADERÍA',
    color: '#563756',
    background: '#FFF6E9',
    radius: 20,
  },
  Fermentos: {
    key: 'noctiva',
    label: 'FERMENTOS LÁCTICOS',
    color: '#563756',
    background: '#FFF6E9',
    radius: 20,
  },
  'Bar / coctelería': {
    key: 'cocktail',
    label: 'BAR / COCTELERÍA',
    color: '#124E51',
    background: '#F6EFE3',
    radius: 16,
  },
  Hamburgueserías: {
    key: 'brasa',
    label: 'FAST FOOD · HAMBURGUESERÍA',
    color: '#19362A',
    background: '#FFF0D9',
    radius: 10,
  },
};
export type TemplateMotif = 'cafe' | 'restaurant' | 'pastry' | 'noctiva' | 'brasa' | 'cocktail';
export const templateArt = (key: TemplateMotif): string => {
  const paths: Record<TemplateMotif, string> = {
    cafe: '<path d="M38 43h80v28a30 30 0 0 1-30 30H68a30 30 0 0 1-30-30Z"/><path d="M118 51h12a15 15 0 0 1 0 30h-12M28 115h112M60 30q-10-10 0-20M82 30q-10-10 0-20"/>',
    restaurant:
      '<circle cx="88" cy="72" r="47"/><circle cx="88" cy="72" r="33"/><path d="M18 20v40m10-40v40m10-40v40M18 50q10 20 20 0M28 60v65M151 20q-15 18-15 42h15v63"/>',
    pastry:
      '<path d="M34 79h112v39H34zM34 96h112M46 79q5-17 26-19 18-23 42 0 19 2 20 19M90 53V30M90 30q-15-13 0-24 15 11 0 24"/>',
    noctiva:
      '<path d="M48 51h80l-15 68H63zM48 51a20 20 0 0 1 12-29 30 30 0 0 1 52 0 20 20 0 0 1 16 29M60 72h56M75 91h28"/><path d="M134 30l9-15m-4 30 14-7"/>',
    cocktail:
      '<path d="M34 30h108L88 91 34 30Zm54 61v32m-28 0h56M49 49h78M113 12l-17 37"/><circle cx="129" cy="24" r="16"/><path d="M129 8v16l12 9M65 41h.1m13 15h.1"/>',
    brasa: '',
  };
  return `<svg viewBox="0 0 176 144" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${paths[key]}</svg>`;
};
export function categoryProfile(category: string | null | undefined): CategoryProfile | null {
  return category && Object.hasOwn(profiles, category) ? profiles[category] : null;
}
const onboardingCategories: Record<string, string> = {
  cafeteria: 'Cafeterías',
  restaurante: 'Restaurantes',
  pasteleria: 'Pastelerías',
  heladeria: 'Heladerías',
  fermentos: 'Fermentos',
  hamburgueseria: 'Hamburgueserías',
  cocteleria: 'Bar / coctelería',
};
export function categoryFromOnboarding(type: string): string | null {
  return Object.hasOwn(onboardingCategories, type) ? onboardingCategories[type] : null;
}
