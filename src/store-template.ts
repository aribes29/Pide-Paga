/** Reusable, identity-free starter palettes. Existing custom import colors take precedence. */
export type CategoryProfile = Readonly<{
  key: TemplateMotif;
  label: string;
  color: string;
  background: string;
  radius: number;
}>;
const profiles: Record<string, CategoryProfile> = {
  'Otros comercios': {
    key: 'general',
    label: 'TIENDA · PIDE-PAGA',
    color: '#21594B',
    background: '#EAF3ED',
    radius: 14,
  },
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
export type TemplateMotif =
  | 'cafe'
  | 'restaurant'
  | 'restaurantv2'
  | 'pastry'
  | 'noctiva'
  | 'brasa'
  | 'cocktail'
  | 'general';
export const templateArt = (key: TemplateMotif): string => {
  const paths: Record<TemplateMotif, string> = {
    cafe: '<path d="M38 43h80v28a30 30 0 0 1-30 30H68a30 30 0 0 1-30-30Z"/><path d="M118 51h12a15 15 0 0 1 0 30h-12M28 115h112M60 30q-10-10 0-20M82 30q-10-10 0-20"/>',
    restaurant:
      '<circle cx="88" cy="72" r="47"/><circle cx="88" cy="72" r="33"/><path d="M18 20v40m10-40v40m10-40v40M18 50q10 20 20 0M28 60v65M151 20q-15 18-15 42h15v63"/>',
    restaurantv2:
      '<ellipse cx="88" cy="72" rx="64" ry="53"/><ellipse cx="88" cy="72" rx="44" ry="34"/><path d="M58 76q32-45 60-8M58 89q35-25 62-4M76 48l-8 12m34-15 9 10"/>',
    pastry:
      '<path d="M34 79h112v39H34zM34 96h112M46 79q5-17 26-19 18-23 42 0 19 2 20 19M90 53V30M90 30q-15-13 0-24 15 11 0 24"/>',
    noctiva:
      '<path d="M48 51h80l-15 68H63zM48 51a20 20 0 0 1 12-29 30 30 0 0 1 52 0 20 20 0 0 1 16 29M60 72h56M75 91h28"/><path d="M134 30l9-15m-4 30 14-7"/>',
    cocktail:
      '<path d="M34 30h108L88 91 34 30Zm54 61v32m-28 0h56M49 49h78M113 12l-17 37"/><circle cx="129" cy="24" r="16"/><path d="M129 8v16l12 9M65 41h.1m13 15h.1"/>',
    brasa: '',
    general: '',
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
  otro: 'Otros comercios',
};
export function categoryFromOnboarding(type: string): string | null {
  return Object.hasOwn(onboardingCategories, type) ? onboardingCategories[type] : null;
}

export function motifProfile(
  motif: string | null | undefined,
  category?: string | null,
): CategoryProfile | null {
  if (motif === 'restaurantv2' && category === 'Restaurantes')
    return {
      key: 'restaurantv2',
      label: 'RESTAURANTE',
      color: '#43283d',
      background: '#fff4e5',
      radius: 8,
    };
  // Historical generic snapshots keep their original fallback style.
  if (motif === 'general' && category !== 'Otros comercios') return null;
  return Object.values(profiles).find((p) => p.key === motif) ?? null;
}

/** Identity-neutral styling extracted from the storefront components, not business-specific copy. */
export const templateStructureCss = `
.commerce-ui.imported-shop.template-noctiva{--surface:#fff6e9;--ink:#30243c;--muted:#655971;--line:#ddccbf;--soft:#f4ebf6}
.commerce-ui.imported-shop.template-noctiva .client-categories{background:#f2e7d8;border-radius:20px}
.commerce-ui.imported-shop.template-noctiva .client-categories a[aria-current]{background:var(--accent);color:var(--action-text)}
.commerce-ui.imported-shop.template-noctiva .catalog-grid>li{background:#fff6e9;border-color:#ddccbf;border-radius:20px}
.commerce-ui.imported-shop.template-noctiva .catalog-caption{display:flex;flex-direction:column;align-items:flex-start;gap:.32rem;color:#30243c}
.commerce-ui.imported-shop.template-noctiva .catalog-caption>strong{font-weight:650;line-height:1.21;overflow-wrap:anywhere}
.commerce-ui.imported-shop.template-noctiva .catalog-price{color:#815018;font-weight:700}
.commerce-ui.imported-shop.template-noctiva .catalog-grid .client-description{display:block;-webkit-line-clamp:unset;overflow:visible;color:#584861;line-height:1.34;font-weight:450;overflow-wrap:anywhere}
.commerce-ui.imported-shop.template-noctiva .catalog-grid :is(img,.catalog-no-photo){background:#f6ead8;border-radius:18px 18px 0 0}
.commerce-ui.imported-shop.template-noctiva .client-quick button:not([disabled]),.commerce-ui.imported-shop.template-noctiva .client-add-item{background:#5f8f5a;color:#0d1a0b;font-weight:700;border-radius:2rem}
.commerce-ui.imported-shop.template-brasa{--surface:#fffdf8;--ink:#202a24;--line:#dcded4;--soft:#e6efe6}
.commerce-ui.imported-shop.template-brasa .catalog-grid>li{border-radius:11px;background:#fff0d9}
.commerce-ui.imported-shop.template-brasa .catalog-grid img{object-fit:cover}
.commerce-ui.imported-shop.template-cocktail .catalog-grid>li{border-radius:16px;background:#fffaf0}
/* An independent editorial master; only shops whose own snapshot selects V2 use it. */
html:has(body.template-restaurantv2.menu-style-v1){background:#fff4e5;color-scheme:only light}
html[data-platform-theme="night"]:has(body.template-restaurantv2.menu-style-v1){background:#261a2a}
.template-restaurantv2.menu-style-v1.commerce-ui:not([data-menu-palette="olive"]):not([data-menu-palette="woodland"]){--menu-action:#526b45}.template-restaurantv2.menu-style-v1.commerce-ui{color-scheme:only light;--menu-bg:#fff4e5;--menu-ink:#43283d;--menu-muted:#58454c;--menu-card:#fffaf0;--menu-card-ink:#43283d;--menu-card-muted:#58454c;--menu-line:#bda797;--menu-action-ink:#fff}
html[data-platform-theme="night"] .template-restaurantv2.menu-style-v1.commerce-ui,.asistente-noche .template-restaurantv2.menu-style-v1.commerce-ui{--menu-bg:#261a2a;--menu-ink:#fff4e5;--menu-muted:#e0c3ac;--menu-card:#f8ead9;--menu-line:#a88980}
@media(prefers-color-scheme:dark){html:not([data-platform-theme="day"]) body.template-restaurantv2.menu-style-v1.commerce-ui{--menu-bg:#261a2a;--menu-ink:#fff4e5;--menu-muted:#e0c3ac;--menu-card:#f8ead9;--menu-line:#a88980}}
.template-restaurantv2.menu-style-v1.commerce-ui .client-hero,.template-restaurantv2.menu-style-v1.commerce-ui .commerce-masthead .client-hero{min-height:clamp(170px,24vw,280px);background:#43283d;color:#fff4e5;isolation:isolate;border-radius:0}
.template-restaurantv2.menu-style-v1.commerce-ui .client-hero .store-identity,.template-restaurantv2.menu-style-v1.commerce-ui .client-hero:has(.imported-cover) .store-identity{background:#43283d;color:#fff4e5;border-radius:0;padding:14px 18px;position:relative;max-width:min(100%,620px)}
.template-restaurantv2.menu-style-v1.commerce-ui .client-hero .client-shop-name{font-family:Georgia,serif;font-weight:800;font-size:clamp(2rem,6vw,4rem);line-height:1;letter-spacing:-.04em;color:#fff5e4;text-shadow:1px 2px 0 #43283d;overflow-wrap:anywhere}
.template-restaurantv2.menu-style-v1.commerce-ui .client-hero :is(.client-eyebrow,.store-subtitle),.template-restaurantv2.menu-style-v1.commerce-ui .client-hero:has(.imported-cover) .store-identity :is(.client-eyebrow,.store-subtitle){color:#f5cf94}
.template-restaurantv2.menu-style-v1.commerce-ui .client-hero-art{inset:0;display:grid;place-items:center;opacity:.7;color:#e4b46f}
.template-restaurantv2.menu-style-v1.commerce-ui .client-hero-art:has(.imported-cover){opacity:1}
.template-restaurantv2.menu-style-v1.commerce-ui .client-section-head h2{font-family:Georgia,serif;font-size:clamp(1.5rem,3vw,2.4rem)}
.template-restaurantv2.menu-style-v1.commerce-ui .client-categories :is(a,button){border-radius:8px}
.template-restaurantv2.menu-style-v1.commerce-ui .catalog-grid>li{border-radius:8px;border-block-start:3px solid #bf805f}
.template-restaurantv2.menu-style-v1.commerce-ui .catalog-caption>strong{font-family:Georgia,serif;font-size:1.15rem}
.template-restaurantv2.menu-style-v1.commerce-ui .catalog-price{color:#8b4e30;font-weight:750}
.template-restaurantv2.menu-style-v1.commerce-ui .catalog-grid>li.noctiva-unavailable{opacity:.86}
.template-restaurantv2.menu-style-v1.commerce-ui .menu-search input{background:#fffaf0;color:var(--menu-card-ink);border-color:#bda797}
.template-restaurantv2.menu-style-v1.commerce-ui .client-dock{background:var(--menu-card);color:var(--menu-card-ink);border-color:#bda797}
.template-restaurantv2.menu-style-v1.commerce-ui .client-dock .back-link{color:var(--menu-card-ink)}
.template-restaurantv2.menu-style-v1.commerce-ui .client-ingredients{grid-column:1/-1;color:var(--menu-card-muted);font-size:.82rem;display:block;overflow-wrap:anywhere}
.template-restaurantv2.menu-style-v1.commerce-ui .editorial-allergen-note{font-size:.88rem;color:var(--menu-ink);margin:8px 0 16px}
.template-restaurantv2.menu-style-v1.commerce-ui .client-store-info-trigger{color:inherit}
.template-restaurantv2.menu-style-v1.commerce-ui .client-store-info-trigger .client-eyebrow{color:#f5cf94}
.store-designed .client-layout:focus-within>section:focus-within,.store-designed .client-layout>.client-catalog-sidebar:focus-within{z-index:20!important}
.store-designed .client-dock{z-index:90}
.store-designed{overflow-x:clip}
`;
