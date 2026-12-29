import type { Database } from './d1.js';
import { d1DeliveryPoints, type DeliveryPoint } from './adapters/d1-delivery-points.js';
import { merchantNewPointUrl, merchantPointsUrl } from './delivery-paths.js';
import { serviceLabel } from './service-modes-copy.js';

export type ServiceScope = { slug: string; tokenHash: string; now: number };
export type ServiceSettings = {
  order_mode: string;
  table_orders_enabled: number;
  takeaway_enabled: number;
  takeaway_point_id: string | null;
  tables: DeliveryPoint[];
  pickups: DeliveryPoint[];
  counter: DeliveryPoint | null;
};
const owner = `EXISTS(SELECT 1 FROM merchant_account_sessions a JOIN store_memberships m ON m.google_subject=a.google_subject
  WHERE m.store_slug=stores.slug AND m.access_role='owner' AND a.token_hash=? AND a.idle>? AND a.absolute>?)`;
const auth = (scope: ServiceScope) => [scope.tokenHash, scope.now, scope.now] as const;
export async function readServiceSettings(
  db: Database,
  scope: ServiceScope,
): Promise<ServiceSettings | null> {
  const row = await db
    .prepare(
      `SELECT order_mode,table_orders_enabled,takeaway_enabled,takeaway_point_id FROM stores WHERE slug=? AND platform_trashed_at IS NULL AND ${owner}`,
    )
    .bind(scope.slug, ...auth(scope))
    .first<Omit<ServiceSettings, 'tables' | 'pickups' | 'counter'>>();
  if (!row) return null;
  const points = await d1DeliveryPoints(db).list(scope);
  const pickups = points.filter((p) => p.kind === 'pickup');
  return {
    ...row,
    tables: points.filter((p) => p.kind === 'table'),
    pickups,
    counter: pickups.find((p) => p.id === row.takeaway_point_id) ?? null,
  };
}
export function otherDeliveryConfigured(settings: ServiceSettings | null | undefined) {
  return (
    Number(!!settings?.table_orders_enabled && !!settings.tables.length) +
    Number(!!settings?.takeaway_enabled && !!settings.counter)
  );
}
export async function saveTakeaway(
  db: Database,
  scope: ServiceScope,
  enabled: boolean,
  pointId: string | null,
) {
  // Selecting a point, including when paused, reserves its identity. Disabling without
  // picking another point preserves the prior selection. Cross-shop/archived points fail atomically.
  return db
    .prepare(
      `UPDATE stores SET takeaway_enabled=?,takeaway_point_id=COALESCE(?,takeaway_point_id)
     WHERE slug=? AND platform_trashed_at IS NULL AND ${owner}
     AND ((? IS NULL AND ?=0) OR EXISTS(SELECT 1 FROM delivery_points p WHERE p.store_slug=stores.slug AND p.kind='pickup' AND p.active=1 AND p.id=?)) RETURNING slug`,
    )
    .bind(Number(enabled), pointId, scope.slug, ...auth(scope), pointId, Number(enabled), pointId)
    .first<{ slug: string }>();
}
const escape = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );
export function serviceSettingsCards(base: string, settings: ServiceSettings | null | undefined) {
  if (!settings) return '';
  const slug = base.split('/').pop() ?? '';
  const tableState =
    !settings.table_orders_enabled || settings.order_mode === 'catalog'
      ? 'disabled'
      : settings.tables.length
        ? 'active'
        : 'setup';
  const counterState =
    !settings.takeaway_enabled || settings.order_mode === 'catalog'
      ? 'disabled'
      : settings.counter
        ? 'active'
        : 'setup';
  return `<div class="service-settings-cards" data-service-settings>
    <section class="settings-subcard service-settings-card" data-table-service>${serviceHead('table', tableState)}
      <p>${serviceLabel('tableHelp')}</p><p>${serviceLabel('tableCount')} <strong>${settings.tables.length}</strong></p>
      ${settings.tables.length ? '' : `<p>${serviceLabel('noTable')}</p>`}
      <div class="service-settings-actions"><a class="settings-action-link" href="${escape(base)}/modalidad-pedidos#service-table">${serviceLabel('configure')}</a><a class="settings-action-link" href="${escape(merchantPointsUrl(slug))}">${serviceLabel('points')}</a></div>
    </section>
    <section class="settings-subcard service-settings-card" data-takeaway-service>${serviceHead('takeaway', counterState)}
      <p>${serviceLabel('takeawayHelp')}</p>${settings.counter ? `<p>${serviceLabel('counter')}: <strong>${escape(settings.counter.name ?? settings.counter.code)}</strong> · ${escape(settings.counter.code)}</p>` : `<p>${serviceLabel(settings.pickups.length ? 'selectCounter' : 'noCounter')}</p>`}
      <div class="service-settings-actions"><a class="settings-action-link" href="${escape(base)}/modalidad-pedidos#service-takeaway">${serviceLabel('configure')}</a><a class="settings-action-link" href="${escape(settings.pickups.length ? merchantPointsUrl(slug) : merchantNewPointUrl(slug))}">${serviceLabel(settings.pickups.length ? 'points' : 'create')}</a></div>
    </section></div>`;
}
function serviceHead(name: 'table' | 'takeaway', state: 'active' | 'disabled' | 'setup') {
  return `<header><h3>${serviceLabel(name)}</h3><span class="service-settings-state" data-state="${state}">${serviceLabel(state)}</span></header>`;
}
