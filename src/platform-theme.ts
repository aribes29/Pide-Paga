import type { Database } from './d1.js';

const defaults = {
  night: {
    background: '#1B1226',
    surface: '#F4E3CD',
    text: '#2B1D3A',
    primary: '#5F8F5A',
    accent: '#663E21',
  },
  day: {
    background: '#F5EBDD',
    surface: '#FFFDF7',
    text: '#2B1D3A',
    primary: '#5F8F5A',
    accent: '#663E21',
  },
};
export const paletteLabels = {
  background: 'Fondo',
  surface: 'Ficha',
  text: 'Texto de ficha',
  primary: 'Botón principal',
  accent: 'Acento',
} as const;
type Key = keyof typeof paletteLabels;
export type PlatformTheme = typeof defaults;
const keys = Object.keys(paletteLabels) as Key[];
const modes = ['night', 'day'] as const;
const hex = /^#[0-9A-Fa-f]{6}$/;
function lightness(color: string) {
  const rgb = color
    .slice(1)
    .match(/../g)!
    .map((x) => parseInt(x, 16) / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}
function contrast(a: string, b: string) {
  const x = lightness(a),
    y = lightness(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
const ink = (c: string) => (contrast('#FFFFFF', c) >= 4.5 ? '#FFFFFF' : '#000000');
function primaryOnDark(c: string) {
  const rgb = c
    .slice(1)
    .match(/../g)!
    .map((x) => parseInt(x, 16));
  for (let amount = 1; amount > 0; amount -= 0.04) {
    const shade =
      '#' +
      rgb
        .map((ch) =>
          Math.round(ch * amount)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('');
    if (contrast('#FFFFFF', shade) >= 4.5) return shade;
  }
  return '#000000';
}
// A draft may have insufficient contrast, but only validated HEX colors
// reach controls and the preview. Published palettes retain the old checks.
export function readPaletteResult(input: URLSearchParams, fallback: PlatformTheme = defaults) {
  const result = structuredClone(fallback);
  let field: string | undefined;
  let error: 'color' | 'contrast' | undefined;
  for (const mode of modes) {
    for (const key of keys) {
      const name = mode + '-' + key;
      const values = input.getAll(name);
      if (values.length !== 1 || !hex.test(values[0])) {
        if (!field) {
          field = name;
          error = 'color';
        }
      } else result[mode][key] = values[0].toUpperCase();
    }
    const p = result[mode];
    if (!field) {
      if (contrast(p.text, p.surface) < 4.5) field = mode + '-text';
      else if (contrast(p.accent, p.surface) < 4.5) field = mode + '-accent';
      if (field) error = 'contrast';
    }
  }
  return { palette: field ? null : result, draft: result, field, error };
}
export function readPalette(input: URLSearchParams): PlatformTheme | null {
  return readPaletteResult(input).palette;
}
export async function platformTheme(db: Database): Promise<PlatformTheme> {
  try {
    const row = await db
      .prepare('SELECT palette FROM platform_theme WHERE singleton=1')
      .bind()
      .first<{ palette: string }>();
    if (row) return readPalette(new URLSearchParams(JSON.parse(row.palette))) ?? defaults;
  } catch {
    /* No published palette before migration. */
  }
  return defaults;
}
export const serialisePalette = (p: PlatformTheme) =>
  JSON.stringify(modes.flatMap((mode) => keys.map((key) => [mode + '-' + key, p[mode][key]])));
export function platformThemeCss(theme: PlatformTheme) {
  const vars = (p: PlatformTheme['night']) =>
    keys.map((key) => '--platform-' + key + ':' + p[key]).join(';') +
    ';--platform-primary-white-ink:' +
    primaryOnDark(p.primary) +
    ';--platform-honey:#D9903F;--platform-page-ink:' +
    ink(p.background) +
    ';--platform-button-ink:' +
    ink(p.primary) +
    ';--platform-background-paint:url("/apariencia-plataforma/fondo/' +
    p.background.slice(1) +
    '.svg")';
  return `html.platform-skin{color-scheme:only light;background-color:var(--platform-background);${vars(theme.day)}}@media(prefers-color-scheme:dark){html.platform-skin:not([data-platform-theme="day"]){color-scheme:only dark;${vars(theme.night)}}}html.platform-skin[data-platform-theme="night"],html.platform-admin{color-scheme:only dark;${vars(theme.night)}}.platform-theme-toggle{display:inline-flex;align-items:center;justify-content:center;flex:none;min-height:48px;min-width:48px;padding:4px 10px;border:1px solid #80536d50;border-radius:11px;background:#fff8eff0;color:#30243c;white-space:nowrap;font-size:1.1rem;cursor:pointer}@media(prefers-color-scheme:dark){html:not([data-platform-theme="day"]) .platform-theme-toggle{background:#24192cd9;color:#fff8fc;border-color:#ffffff47}}html[data-platform-theme="night"] .platform-theme-toggle{background:#24192cd9;color:#fff8fc;border-color:#ffffff47}.platform-theme-toggle:focus-visible{outline:2px solid currentColor;outline-offset:3px}@media(max-width:450px){.platform-theme-toggle{padding:4px;min-width:44px}}`;
}
export const platformThemeLink =
  '<link rel="stylesheet" href="/apariencia-plataforma.css"><script type="module" src="/tema-plataforma.js"></script>';
export const platformThemeButton =
  '<button type="button" class="platform-theme-toggle" data-platform-theme-toggle aria-label="Modo claro" aria-pressed="false"><span aria-hidden="true">\u{1f319}</span></button>';
