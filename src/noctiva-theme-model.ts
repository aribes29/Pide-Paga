export const themeModes = ['night', 'day'] as const;
export type ThemeMode = (typeof themeModes)[number];
export const themeColors = {
  bg: 'Fondo',
  card: 'Interior de ficha',
  accent: 'Acento y precio',
  summaryBg: 'Fondo del Resumen para el cliente',
  navBg: 'Fondo del menú de opciones',
  tab: 'Pestaña',
  tabHover: 'Pestaña hover',
  tabSelectedHover: 'Pestaña sel. hover',
  confirm: 'Botón confirmación',
  confirmHover: 'Botón conf. hover',
  confirmPressed: 'Botón conf. presionado',
  trash: 'Botón papelera',
  trashHover: 'Papelera hover',
  trashPressed: 'Papelera presionada',
  text: 'Texto principal en ficha',
  muted: 'Texto secundario en ficha',
  border: 'Borde de campos',
  focus: 'Foco de teclado',
  error: 'Error',
  success: 'Éxito',
} as const;
export type ThemeColor = keyof typeof themeColors;
export const colorKeys = Object.keys(themeColors) as ThemeColor[];
export const shapes = ['rounded', 'soft', 'square'] as const;
type Shape = (typeof shapes)[number];
export type Palette = Record<ThemeColor, string>;
export type ThemeProfile = {
  colors: Palette;
  buttons: Shape;
  cards: Shape;
  buttonShapeEdited?: boolean;
  cardShapeEdited?: boolean;
  image: 'builtin' | 'custom' | 'none';
  x: number;
  y: number;
};
export type Appearance = { name: string; tagline: string; night: ThemeProfile; day: ThemeProfile };
const sharedPalette: Omit<
  Palette,
  'bg' | 'card' | 'summaryBg' | 'tabHover' | 'confirmHover' | 'trash'
> = {
  navBg: '#2F2042',
  confirm: '#5F8F5A',
  confirmPressed: '#3E633A',
  tabSelectedHover: '#DCC7ED',
  trashHover: '#F2C6C9',
  trashPressed: '#EAA9AF',
  accent: '#D9903F',
  tab: '#E9DCF4',
  text: '#2B1D3A',
  muted: '#584861',
  border: '#D8BFA5',
  focus: '#5F8F5A',
  error: '#991B1B',
  success: '#166534',
};
export const defaultAppearance = (): Appearance => ({
  name: 'NOCTIVA',
  tagline: 'Yocool · Fermentos lácteos artesanos',
  night: {
    colors: {
      ...sharedPalette,
      bg: '#1B1226',
      card: '#F4E3CD',
      summaryBg: '#F4E3CD',
      tabHover: '#38264D',
      confirmHover: '#38264D',
      trash: '#E9CBB8',
    },
    buttons: 'rounded',
    cards: 'rounded',
    image: 'builtin',
    x: 72,
    y: 52,
  },
  day: {
    colors: {
      ...sharedPalette,
      bg: '#FFFDF9',
      card: '#FFFBF5',
      summaryBg: '#FFFBF5',
      tabHover: '#F7EFF8',
      confirmHover: '#F7EFF8',
      trash: '#F3E0D7',
    },
    buttons: 'rounded',
    cards: 'rounded',
    image: 'builtin',
    x: 72,
    y: 38,
  },
});
export const isHex = (s: unknown): s is string =>
  typeof s === 'string' && /^#[a-fA-F0-9]{6}$/.test(s);
const luminance = (value: string) => {
  const rgb = [1, 3, 5]
    .map((i) => parseInt(value.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
};
const ratio = (a: string, b: string) => {
  const u = luminance(a),
    v = luminance(b);
  return (Math.max(u, v) + 0.05) / (Math.min(u, v) + 0.05);
};
export const inkOn = (background: string) =>
  ratio(background, '#11101A') >= ratio(background, '#FFFFFF') ? '#11101A' : '#FFFFFF';
export const readable = (color: string, on: string) => ratio(color, on) >= 4.5;
export function warnings(profile: ThemeProfile, mode: ThemeMode): string[] {
  const c = profile.colors,
    d = defaultAppearance()[mode].colors,
    out: string[] = [];
  if (!readable(c.text, c.card)) out.push('el texto principal y la ficha');
  if (!readable(c.muted, c.card)) out.push('el texto secundario y la ficha');
  if ((c.error !== d.error || c.card !== d.card) && !readable(c.error, c.card))
    out.push('el aviso de error y la ficha');
  if ((c.success !== d.success || c.card !== d.card) && !readable(c.success, c.card))
    out.push('el aviso de éxito y la ficha');
  if ((c.focus !== d.focus || c.card !== d.card) && ratio(c.focus, c.card) < 3)
    out.push('el indicador de foco y la ficha');
  return out;
}
export function normalizeAppearance(value: unknown): Appearance | null {
  const fallback = defaultAppearance();
  if (!value || typeof value !== 'object') return null;
  const src = value as Record<string, unknown>;
  const normalizeText = (txt: unknown, max: number) =>
    typeof txt === 'string' && txt.length <= max && !/[\x00-\x1f\x7f]/.test(txt)
      ? txt.trim()
      : null;
  const name = normalizeText(src.name, 64),
    tagline = normalizeText(src.tagline, 100);
  if (!name || tagline === null) return null;
  for (const mode of themeModes) {
    const value = src[mode] as Partial<ThemeProfile> | undefined;
    if (
      !value ||
      !value.colors ||
      !shapes.includes(value.buttons as Shape) ||
      !shapes.includes(value.cards as Shape) ||
      !['builtin', 'custom', 'none'].includes(String(value.image)) ||
      !Number.isInteger(value.x) ||
      !Number.isInteger(value.y) ||
      Number(value.x) < 0 ||
      Number(value.x) > 100 ||
      Number(value.y) < 0 ||
      Number(value.y) > 100
    )
      return null;
    const c = {} as Palette;
    for (const key of colorKeys) {
      const stored = value.colors[key];
      // Existing themes retain their choices; the former shared hover seeds confirmation hover.
      if (stored === undefined && key === 'confirmHover' && isHex(value.colors.tabHover))
        c[key] = value.colors.tabHover.toUpperCase();
      else if (stored === undefined && key === 'summaryBg' && isHex(value.colors.card))
        c[key] = value.colors.card.toUpperCase();
      else if (
        stored === undefined &&
        (
          [
            'navBg',
            'tab',
            'tabHover',
            'tabSelectedHover',
            'confirmHover',
            'confirmPressed',
            'trash',
            'trashHover',
            'trashPressed',
          ] as ThemeColor[]
        ).includes(key)
      )
        c[key] = fallback[mode].colors[key];
      else if (isHex(stored)) c[key] = stored.toUpperCase();
      else return null;
    }
    fallback[mode] = {
      colors: c,
      buttons: value.buttons!,
      cards: value.cards!,
      image: value.image!,
      x: value.x!,
      y: value.y!,
      ...(value.buttonShapeEdited === true ? { buttonShapeEdited: true } : {}),
      ...(value.cardShapeEdited === true ? { cardShapeEdited: true } : {}),
    };
  }
  return { ...fallback, name, tagline };
}
export const buttonRadiuses: Record<Shape, string> = {
  rounded: '32px',
  soft: '12px',
  square: '0px',
};
export const cardRadiuses: Record<Shape, string> = { rounded: '20px', soft: '12px', square: '0px' };
const mix = (base: string, tint: string, weight: number) =>
  '#' +
  [1, 3, 5]
    .map((i) => {
      const a = parseInt(base.slice(i, i + 2), 16),
        b = parseInt(tint.slice(i, i + 2), 16);
      return Math.round(a * (1 - weight) + b * weight)
        .toString(16)
        .padStart(2, '0');
    })
    .join('');
const accessibleAccent = (tone: string, surface: string) => {
  const fallback = inkOn(surface);
  for (let i = 0; i < 10; i++) {
    const color = mix(tone, fallback, i / 10);
    if (readable(color, surface)) return color;
  }
  return fallback;
};
export const profileVariables = (profile: ThemeProfile) => {
  const { bg, card, text, accent, error, success } = profile.colors;
  const field = mix(card, inkOn(card) === '#FFFFFF' ? '#11101A' : '#FFFFFF', 0.55);
  const negative = mix(card, error, 0.12),
    positive = mix(card, success, 0.12),
    accentSoft = mix(card, accent, 0.19);
  return {
    ...Object.fromEntries(colorKeys.map((k) => ['--n-custom-' + k, profile.colors[k]])),
    ...Object.fromEntries(
      (
        [
          'confirm',
          'confirmHover',
          'confirmPressed',
          'tab',
          'tabHover',
          'tabSelectedHover',
          'trash',
          'trashHover',
          'trashPressed',
        ] as const
      ).map((k) => ['--n-custom-' + k + '-text', inkOn(profile.colors[k])]),
    ),
    '--n-custom-navBg-text': inkOn(profile.colors.navBg),
    '--n-custom-summary-text': accessibleAccent(text, profile.colors.summaryBg),
    '--n-custom-summary-muted': accessibleAccent(profile.colors.muted, profile.colors.summaryBg),
    '--n-custom-bg-text': inkOn(profile.colors.bg),
    '--n-custom-price': accessibleAccent(accent, accentSoft),
    '--n-custom-field': field,
    '--n-custom-shell': mix(bg, card, 0.08),
    '--n-custom-shell-line': mix(bg, inkOn(bg), 0.24),
    '--n-custom-accent-text': inkOn(accent),
    '--n-custom-accent-on-bg': accessibleAccent(accent, bg),
    '--n-custom-accent-soft': accentSoft,
    '--n-custom-negative-soft': negative,
    '--n-custom-positive-soft': positive,
    '--n-custom-error-ink': accessibleAccent(error, negative),
    '--n-custom-success-ink': accessibleAccent(success, positive),
    '--n-custom-success-text': inkOn(success),
    '--n-custom-text-on-field': readable(text, field) ? text : inkOn(field),
    '--n-custom-button-radius': buttonRadiuses[profile.buttons],
    '--n-custom-card-radius': cardRadiuses[profile.cards],
    '--n-custom-picture-x': profile.x + '%',
    '--n-custom-picture-y': profile.y + '%',
  };
};
