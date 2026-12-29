import type { Database } from './d1.js';
import { appearanceCoverHeaders } from './noctiva-appearance.js';
import { inkOn } from './noctiva-theme-model.js';
import { categoryProfile } from './store-template.js';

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
        'SELECT i.template,i.color,i.crop_x,i.crop_y,o.directory_category FROM stores s LEFT JOIN store_menu_imports i ON i.slug=s.slug LEFT JOIN store_operating_settings o ON o.store_slug=s.slug WHERE s.slug=? AND s.platform_trashed_at IS NULL',
      )
      .bind(slug)
      .first<{
        template: string | null;
        color: string | null;
        crop_x: number | null;
        crop_y: number | null;
        directory_category: string | null;
      }>();
    if (!profile) return new Response(null, { status: 404 });
    const { template } = profile;
    const category = categoryProfile(profile.directory_category);
    if (!category && !profile.color) return new Response(null, { status: 404 });
    const color =
      profile.color && /^#[\da-f]{6}$/i.test(profile.color)
        ? profile.color
        : (category?.color ?? '#21594B');
    const x = profile.crop_x ?? 50,
      y = profile.crop_y ?? 50;
    const background =
      category?.background ??
      (template === 'noctiva' ? '#FFF6E9' : template === 'brasa' ? '#FFF0D9' : '#EAF3ED');
    const ink = inkOn(color),
      radius = category?.radius ?? (template === 'noctiva' ? 20 : template === 'brasa' ? 10 : 14);
    const css = `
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
    return new Response(css, {
      headers: {
        'Content-Type': 'text/css; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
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
