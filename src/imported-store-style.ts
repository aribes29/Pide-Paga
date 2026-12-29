import { menuStyleCss } from './menu-style.js';
import { merchantMenuStyleCss } from './merchant-menu-style.js';
import { designElementsCss, designElementLayoutCss } from './design-elements-view.js';
import { publishedStoreDesign } from './adapters/d1-store-design.js';
import { layoutCss } from './domain/store-design.js';
import type { Database } from './d1.js';
import { appearanceCoverHeaders } from './noctiva-appearance.js';
import { inkOn, readable } from './noctiva-theme-model.js';
import { categoryProfile, motifProfile, templateStructureCss } from './store-template.js';

export function templatePaletteCss(
  color: string,
  background: string,
  radius: number,
  x = 50,
  y = 50,
): string {
  const ink = inkOn(color);
  return `
      .commerce-ui.imported-shop{--accent:${color};--soft:${background};--hero:${color};--bg:${background};--action-text:${ink}}
      .commerce-ui.imported-shop .client-hero{color:${ink};background:${color};border-radius:${radius}px}
      .commerce-ui.imported-shop .client-hero-art:has(.brasa-art),.commerce-ui.imported-shop .brasa-art{position:absolute;inset:0 0 0 55%;display:grid;place-items:center;opacity:.72}
      .commerce-ui.imported-shop .template-art{position:absolute;inset:0 0 0 50%;display:grid;place-items:center;opacity:.40}
      .commerce-ui.imported-shop .template-art svg{width:min(70%,245px);height:80%;max-height:180px}
      .commerce-ui.imported-shop .template-art::after{display:none}
      .commerce-ui.imported-shop .brasa-art svg{width:min(90%,320px);height:100%;max-height:210px}
      .commerce-ui.imported-shop .client-hero-art::after{background:linear-gradient(90deg,${color},transparent 55%)}
      .merchant-category-shop{--accent:${color};--soft:${background};--bg:${background};--action-text:${ink};background:${background}}
      .merchant-category-shop .merchant-template-banner{background:${color};color:${ink};padding:1rem 1.4rem;border-radius:${radius}px;margin-bottom:1rem}
      .merchant-category-shop .merchant-template-banner h1{color:inherit;margin:0}
      .commerce-ui.imported-shop .client-hero .client-eyebrow{color:inherit}
      .commerce-ui.imported-shop .imported-cover{width:100%;height:100%;object-fit:cover;object-position:${x}% ${y}%}
      .commerce-ui.imported-shop .client-hero:has(.imported-cover) .store-identity{background:${color};padding:.5rem .85rem;border-radius:${radius}px}
      .commerce-ui.imported-shop .imported-logo{height:3rem;max-width:8rem;object-fit:contain;display:block;margin-bottom:.3rem}
      .commerce-ui.imported-shop .catalog-grid>li{background:${background};border-radius:${radius}px}
      .commerce-ui.imported-shop .client-quick button:not([disabled]),.commerce-ui.imported-shop .client-add-item{background:${color};color:${ink}}
    `;
}

// The selected color is a per-shop background, not a change to the master.
function storeBackgroundCss(color: string): string {
  const ink = readable('#000000', color) ? '#000000' : '#FFFFFF';
  return `
    html:has(body.commerce-ui.imported-shop),html[data-platform-theme]:has(body.commerce-ui.imported-shop.template-restaurantv2){background:${color};color-scheme:only light}
    html body.commerce-ui.imported-shop,html body.commerce-ui.imported-shop.template-restaurantv2.menu-style-v1{--bg:${color};--menu-bg:${color};--menu-ink:${ink};--menu-muted:${ink};--menu-line:${ink};background:${color};color:${ink};color-scheme:only light}
    html body.commerce-ui.imported-shop .client-section-head{color:${ink}}
    html body.commerce-ui.imported-shop .client-section-head :is(h2,.client-eyebrow,.muted){color:${ink}}
    html body.commerce-ui.imported-shop:not(.menu-style-v1) .client-shell{background:transparent}
  `;
}

export const importedAssetPath =
  /^\/comprar\/([a-z0-9]+(?:-[a-z0-9]+)*)\/marca\/(tema\.css|logo|cabecera)$/;
export async function renderImportedAsset(
  db: Database,
  slug: string,
  asset: string,
): Promise<Response> {
  if (asset === 'tema.css') {
    const profile = await db
      .prepare(
        `SELECT i.template,i.color,i.crop_x,i.crop_y,CASE WHEN json_valid(i.review_json) THEN json_extract(i.review_json,'$.backgroundColor') END AS background_color,CASE WHEN i.logo IS NOT NULL AND i.logo_type IN ('image/jpeg','image/png','image/webp') THEN 1 ELSE 0 END AS has_logo,CASE WHEN i.cover IS NOT NULL AND i.cover_type IN ('image/jpeg','image/png','image/webp') THEN 1 ELSE 0 END AS has_cover,o.directory_category,CASE WHEN d.uses_template=1 THEN d.template_id END AS design_template FROM stores s LEFT JOIN store_menu_imports i ON i.slug=s.slug LEFT JOIN store_operating_settings o ON o.store_slug=s.slug LEFT JOIN store_designs d ON d.store_slug=s.slug WHERE s.slug=? AND s.platform_trashed_at IS NULL`,
      )
      .bind(slug)
      .first<{
        template: string | null;
        color: string | null;
        background_color: string | null;
        crop_x: number | null;
        crop_y: number | null;
        has_logo: number;
        has_cover: number;
        directory_category: string | null;
        design_template: string | null;
      }>();
    if (!profile) return new Response(null, { status: 404 });
    const { template } = profile;
    const category = profile.design_template
      ? motifProfile(profile.design_template, profile.directory_category)
      : categoryProfile(profile.directory_category);
    const design = await publishedStoreDesign(db, slug);
    if (!category && !profile.color && !design) return new Response(null, { status: 404 });
    const color =
      profile.color && /^#[\da-f]{6}$/i.test(profile.color)
        ? profile.color
        : (category?.color ?? '#21594B');
    const x = profile.crop_x ?? 50,
      y = profile.crop_y ?? 50;
    const background =
      category?.background ??
      (template === 'noctiva' ? '#FFF6E9' : template === 'brasa' ? '#FFF0D9' : '#EAF3ED');
    const radius =
      category?.radius ?? (template === 'noctiva' ? 20 : template === 'brasa' ? 10 : 14);
    const css = templatePaletteCss(color, background, radius, x, y);
    const chosenBackground =
      typeof profile.background_color === 'string' &&
      /^#[\da-f]{6}$/i.test(profile.background_color)
        ? storeBackgroundCss(profile.background_color)
        : '';
    const customerCover = profile.has_cover
      ? `body.commerce-ui.imported-shop .commerce-masthead .client-hero-art:has(.imported-cover){inset:0;width:100%;opacity:1}body.commerce-ui.imported-shop .commerce-masthead .client-hero-art:has(.imported-cover)::after{display:none}`
      : '';
    const mediaBase = '/comprar/' + encodeURIComponent(slug) + '/marca/';
    const merchantIdentity = [
      profile.has_cover
        ? `body.merchant-category-shop .merchant-template-banner{background-image:url("${mediaBase}cabecera");background-size:cover;background-position:${x}% ${y}%;min-height:clamp(110px,20vw,210px);display:flex;align-items:flex-end}body.merchant-category-shop .merchant-template-banner h1{background:var(--merchant-paper,#fffdf8);color:var(--merchant-ink,#321e38);border-radius:12px;padding:8px 14px;max-width:100%;width:fit-content}`
        : '',
      profile.has_logo
        ? `body.merchant-category-shop .merchant-template-banner h1::before{content:"";display:inline-block;width:clamp(36px,8vw,60px);height:clamp(36px,8vw,60px);vertical-align:middle;margin-inline-end:10px;background:center/contain no-repeat url("${mediaBase}logo")}`
        : '',
    ].join('');
    return new Response(
      (category || profile.color || profile.design_template ? css : '') +
        (design
          ? templateStructureCss +
            layoutCss(design) +
            designElementsCss +
            designElementLayoutCss(design) +
            (design.menuStyle ? menuStyleCss + merchantMenuStyleCss : '')
          : '') +
        merchantIdentity +
        customerCover +
        chosenBackground,
      {
        headers: {
          'Content-Type': 'text/css; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      },
    );
  }
  const query =
    asset === 'logo'
      ? 'SELECT logo AS bytes,logo_type AS type FROM store_menu_imports WHERE slug=?'
      : 'SELECT cover AS bytes,cover_type AS type FROM store_menu_imports WHERE slug=?';
  const picture = await db
    .prepare(query)
    .bind(slug)
    .first<{ bytes: ArrayBuffer | null; type: string | null }>();
  if (!picture?.bytes || !picture.type || !/^image\/(webp|jpeg|png)$/.test(picture.type))
    return new Response(null, { status: 404 });
  return new Response(Uint8Array.from(new Uint8Array(picture.bytes)), {
    headers: appearanceCoverHeaders(picture.type),
  });
}
