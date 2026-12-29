import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { merchantRoute } from '../dist/server/index.js';

export const origin = 'https://pide-paga.example';
export const owner = 'owner@gmail.com';
export const photo = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf5sAAAAASUVORK5CYII=',
  'base64',
);
export function setup(
  configured = true,
  restaurantVariant = true,
  siteOrigin = origin,
  sessionPolicy = true,
) {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys=ON;');
  for (const name of [
    '0001_noctiva_auth',
    '0002_merchant_account_sessions',
    '0003_store_products',
    '0004_optional_product_fields',
    '0005_store_products_trash',
    '0006_store_product_stock',
    '0007_store_product_sale_units',
    '0008_customer_carts',
    '0009_customer_orders',
    '0010_cart_product_names',
    '0011_catalog_categories',
    '0013_customer_variants',
    '0016_delivery_points',
    '0017_store_creation',
    '0018_platform_fee',
    '0019_delivery_point_trash',
    '0020_merchant_order_trash',
    '0021_merchant_order_purge',
    '0022_store_operating_settings',
    '0023_customer_home_delivery',
    '0024_store_extras',
    '0028_extra_photo_revision',
    '0029_extra_sold_out',
    '0032_customer_availability',
    '0033_delivery_preferences',
    '0034_noctiva_payments_scheduling',
    '0035_store_appearance',
    '0036_noctiva_team',
    '0037_order_delivery_quote',
    '0038_product_badges',
    '0039_store_menu_import',
    '0040_platform_console',
    '0041_platform_release_sbom',
    '0042_platform_store_trash',
    '0043_platform_user_access',
    '0044_platform_rate_limits',
    '0045_store_directory',
    '0046_platform_delivery_policy',
    '0047_catalog_translations',
    '0048_catalog_translation_jobs',
    '0049_browser_run_budget',
    '0050_platform_api_budget',
    '0051_store_product_categories',
    '0052_onboarding_account_drafts',
    '0053_onboarding_pending_products',
    '0054_store_designs',
    '0056_store_order_modes',
    '0057_voice_transcription',
    '0058_design_improvement_requests',
    '0059_whisper_api_spending',
    '0060_store_table_layouts',
    '0063_table_orders_pause',
    '0064_team_invitation_links',
    '0065_takeaway_settings',
    '0066_provisional_product_prices',
    ...(restaurantVariant ? ['0067_restaurant_template_variant'] : []),
    '0068_cart_appearance',
    ...(sessionPolicy ? ['0069_platform_session_policies'] : []),
  ])
    raw.exec(readFileSync(new URL('../drizzle/' + name + '.sql', import.meta.url), 'utf8'));
  const prepare = (sql) => ({
    bind(...values) {
      const args = values.map((value) =>
        value instanceof ArrayBuffer ? new Uint8Array(value) : value,
      );
      const s = raw.prepare(sql);
      return {
        first: async () => s.get(...args) ?? null,
        all: () => ({ results: s.all(...args) }),
        run: () => s.run(...args),
      };
    },
  });
  const DB = {
    prepare,
    batch: async (stmts) => {
      raw.exec('BEGIN');
      try {
        const results = [];
        for (const s of stmts) results.push(s.all());
        raw.exec('COMMIT');
        return results;
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
  };
  const env = {
    DB,
    APP_ORIGIN: siteOrigin,
    ...(configured
      ? {
          GOOGLE_CLIENT_ID: 'test-client',
          GOOGLE_CLIENT_SECRET: 'fixture',
          NOCTIVA_OWNER_EMAIL: owner,
        }
      : {}),
  };
  const request = async (path, options = {}, now = 1_000_000, exchange) => {
    // A real HTTP request arrives as bytes. Buffer fixture forms so early rejections
    // don't leave Node's synthetic multipart stream producing chunks after cancellation.
    if (options.body instanceof FormData) {
      const encoded = new Response(options.body);
      const headers = new Headers(options.headers);
      if (!headers.has('content-type'))
        headers.set('content-type', encoded.headers.get('content-type'));
      options = { ...options, headers, body: await encoded.arrayBuffer() };
    }
    return merchantRoute(new Request(siteOrigin + path, options), env, now, exchange);
  };
  return { request, raw, env };
}
export function productForm(overrides = {}) {
  const form = new FormData();
  const values = {
    name: 'Fermentado de prueba',
    category: 'Fermentos lácticos',
    description: 'Descripción de prueba',
    ingredients: 'Leche',
    quantity: '250',
    unit: 'g',
    price: '3,50',
    photo: new File([photo], 'test.png', { type: 'image/png' }),
    ...overrides,
  };
  for (const [k, v] of Object.entries(values)) form.set(k, v);
  return form;
}
