export const templateIds = [
  'noctiva',
  'brasa',
  'cocktail',
  'cafe',
  'restaurant',
  'restaurantv2',
  'pastry',
  'general',
] as const;
export type DesignTemplateId = (typeof templateIds)[number];
export const designBlocks = ['identity', 'categories', 'catalog'] as const;
export type DesignBlock = (typeof designBlocks)[number];
type Offset = { x: number; y: number; layer: number };
export const elementTypes = [
  'button',
  'text',
  'input',
  'image',
  'select',
  'checkbox',
  'radio',
  'date',
] as const;
export type DesignElementType = (typeof elementTypes)[number];
export type ElementGeometry = {
  x: number;
  y: number;
  width: number;
  height: number;
  layer: number;
};
export type DesignElement = {
  id: string;
  type: DesignElementType;
  label: string;
  desktop: ElementGeometry;
  mobile: ElementGeometry;
};
export const menuPalettes = ['sage', 'olive', 'woodland'] as const;
export type MenuPalette = (typeof menuPalettes)[number];
export type MenuStyle = { palette: MenuPalette; categories?: string[] };
export type DesignLayout = {
  blocks: Partial<Record<DesignBlock, { desktop: Offset; mobile: Offset }>>;
  elements?: DesignElement[];
  subtitle: string;
  catalogTitle: string;
  menuStyle?: MenuStyle;
};
export const defaultDesign = (): DesignLayout => ({ blocks: {}, subtitle: '', catalogTitle: '' });
export const templateId = (value: string): value is DesignTemplateId =>
  (templateIds as readonly string[]).includes(value);
const obj = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === 'object' && !Array.isArray(x);
const text = (x: unknown, max: number): x is string =>
  typeof x === 'string' && x.length <= max && !/[\x00-\x1f\x7f]/.test(x);
function offset(v: unknown): Offset | null {
  if (!obj(v) || !Number.isInteger(v.x) || !Number.isInteger(v.y) || !Number.isInteger(v.layer))
    return null;
  const { x, y, layer } = v as Offset;
  if (Math.abs(x) > 40 || Math.abs(y) > 200 || layer < 0 || layer > 8) return null;
  return { x, y, layer };
}
function elementGeometry(value: unknown): ElementGeometry | null {
  if (!obj(value)) return null;
  const { x, y, width, height, layer } = value as ElementGeometry;
  if (![x, y, width, height, layer].every(Number.isInteger)) return null;
  if (
    x < 0 ||
    width < 8 ||
    x + width > 100 ||
    y < 0 ||
    y > 1600 ||
    height < 32 ||
    height > 480 ||
    layer < 0 ||
    layer > 24
  )
    return null;
  return { x, y, width, height, layer };
}
function validateElements(value: unknown): DesignElement[] | null {
  if (!Array.isArray(value) || value.length > 24) return null;
  const elements: DesignElement[] = [];
  const ids = new Set<string>();
  for (const element of value) {
    if (
      !obj(element) ||
      typeof element.id !== 'string' ||
      !/^element-[a-z0-9]{1,32}$/.test(element.id) ||
      ids.has(element.id) ||
      !(elementTypes as readonly unknown[]).includes(element.type) ||
      !text(element.label, 120) ||
      !element.label.trim()
    )
      return null;
    const desktop = elementGeometry(element.desktop);
    const mobile = elementGeometry(element.mobile);
    if (!desktop || !mobile) return null;
    ids.add(element.id);
    // Only allowed plain-text and numeric properties are persisted.
    elements.push({
      id: element.id,
      type: element.type as DesignElementType,
      label: element.label,
      desktop,
      mobile,
    });
  }
  return elements;
}
function validateMenuStyle(value: unknown): MenuStyle | null {
  if (!obj(value) || !(menuPalettes as readonly unknown[]).includes(value.palette)) return null;
  let categories: string[] | undefined;
  if (value.categories !== undefined) {
    if (
      !Array.isArray(value.categories) ||
      value.categories.length === 0 ||
      value.categories.length > 8
    )
      return null;
    categories = [];
    for (const label of value.categories) {
      if (!text(label, 60) || !label.trim()) return null;
      const clean = label.trim();
      if (categories.some((existing) => existing.toLowerCase() === clean.toLowerCase()))
        return null;
      categories.push(clean);
    }
  }
  return { palette: value.palette as MenuPalette, ...(categories ? { categories } : {}) };
}
export function validateDesign(v: unknown): DesignLayout | null {
  if (!obj(v) || !obj(v.blocks) || !text(v.subtitle, 160) || !text(v.catalogTitle, 80)) return null;
  const blocks: DesignLayout['blocks'] = {};
  for (const [key, val] of Object.entries(v.blocks)) {
    if (!(designBlocks as readonly string[]).includes(key) || !obj(val)) return null;
    const desktop = offset(val.desktop),
      mobile = offset(val.mobile);
    if (!desktop || !mobile) return null;
    blocks[key as DesignBlock] = { desktop, mobile };
  }
  const elements = v.elements === undefined ? undefined : validateElements(v.elements);
  const menuStyle = v.menuStyle === undefined ? undefined : validateMenuStyle(v.menuStyle);
  if (elements === null || menuStyle === null) return null;
  return {
    blocks,
    subtitle: v.subtitle,
    catalogTitle: v.catalogTitle,
    ...(elements ? { elements } : {}),
    ...(menuStyle ? { menuStyle } : {}),
  };
}
export function readDesign(raw: string | null | undefined): DesignLayout {
  try {
    return validateDesign(JSON.parse(raw ?? 'null')) ?? defaultDesign();
  } catch {
    return defaultDesign();
  }
}
const selectors: Record<DesignBlock, string> = {
  identity: '.client-hero .store-identity',
  categories: '.client-layout>.client-catalog-sidebar',
  catalog: '.client-layout>section',
};
export function layoutCss(layout: DesignLayout): string {
  return (['desktop', 'mobile'] as const)
    .map((mode) => {
      const rules = Object.entries(layout.blocks)
        .map(([key, val]) => {
          const o = val[mode];
          return (
            '.store-designed ' +
            selectors[key as DesignBlock] +
            '{position:relative;transform:translate(' +
            o.x +
            '%,' +
            o.y +
            'px);z-index:' +
            o.layer +
            '}'
          );
        })
        .join('');
      // Public catalog fallback is mobile-specific; ordering interactions remain native.
      return (
        '@media ' +
        (mode === 'desktop' ? '(min-width:601px)' : '(max-width:600px)') +
        '{' +
        rules +
        '}'
      );
    })
    .join('');
}
