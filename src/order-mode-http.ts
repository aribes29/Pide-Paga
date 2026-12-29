import type { Database } from './d1.js';
import { readBody } from './read-body.js';
import { orderMode } from './order-mode.js';
import { readServiceSettings, saveTakeaway } from './service-modes.js';
import { serviceCopies, serviceLabel } from './service-modes-copy.js';
import { merchantNewPointUrl, merchantPointsUrl } from './delivery-paths.js';
import { validOrderId } from './domain/order-id.ts';
import { variantAttr, type LocalizedVariants } from './language-store-info.js';
const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );
type Scope = { slug: string; tokenHash: string; now: number };
type Reply = (body: BodyInit | null, status?: number, headers?: Record<string, string>) => Response;
const owner = `EXISTS(SELECT 1 FROM merchant_account_sessions a JOIN store_memberships m ON m.google_subject=a.google_subject
WHERE m.store_slug=? AND m.access_role='owner' AND a.token_hash=? AND a.idle>? AND a.absolute>?)`;
const titles: Record<string, LocalizedVariants> = {
  title: {
    es: 'Modalidad de pedidos',
    ca: 'Modalitat de comandes',
    en: 'Ordering mode',
    fr: 'Mode de commande',
    de: 'Bestellmodus',
    nl: 'Bestelmodus',
  },
  catalog: {
    es: 'Solo carta digital',
    ca: 'Només carta digital',
    en: 'Digital menu only',
    fr: 'Carte numérique uniquement',
    de: 'Nur digitale Speisekarte',
    nl: 'Alleen digitale menukaart',
  },
  full: {
    es: 'Carta y pedidos',
    ca: 'Carta i comandes',
    en: 'Menu and orders',
    fr: 'Carte et commandes',
    de: 'Speisekarte und Bestellungen',
    nl: 'Menu en bestellingen',
  },
  partial: {
    es: 'Pedidos parciales',
    ca: 'Comandes parcials',
    en: 'Partial ordering',
    fr: 'Commandes partielles',
    de: 'Teilweise Bestellungen',
    nl: 'Gedeeltelijk bestellen',
  },
  qr: {
    es: 'Pedidos mediante QR de mesa',
    ca: 'Comandes mitjançant QR de taula',
    en: 'Table QR ordering',
    fr: 'Commandes par QR à table',
    de: 'Bestellungen per Tisch-QR',
    nl: 'Bestellingen via tafel-QR',
  },
  qrEnabled: {
    es: 'Permitir pedidos por QR',
    ca: 'Permetre comandes per QR',
    en: 'Allow QR orders',
    fr: 'Autoriser les commandes par QR',
    de: 'QR-Bestellungen zulassen',
    nl: 'QR-bestellingen toestaan',
  },
  qrPaused: {
    es: 'Pausar pedidos: mostrar solo la carta',
    ca: 'Pausar comandes: mostrar només la carta',
    en: 'Pause orders: show menu only',
    fr: 'Suspendre les commandes : afficher la carte uniquement',
    de: 'Bestellungen pausieren: nur Speisekarte anzeigen',
    nl: 'Bestellingen pauzeren: alleen menu tonen',
  },
  qrHelp: {
    es: 'Los QR de mesa siguen funcionando. La pausa no modifica pedidos anteriores ni la recogida o el reparto.',
    ca: 'Els QR de taula continuen funcionant. La pausa no modifica comandes anteriors ni la recollida o el repartiment.',
    en: 'Table QR codes still work. Pausing does not affect existing orders, pickup or delivery.',
    fr: 'Les QR de table restent utilisables. La pause ne modifie pas les commandes précédentes, le retrait ou la livraison.',
    de: 'Tisch-QR-Codes bleiben gültig. Die Pause betrifft weder bestehende Bestellungen noch Abholung oder Lieferung.',
    nl: 'Tafel-QR-codes blijven werken. Pauzeren verandert eerdere bestellingen, afhalen en bezorgen niet.',
  },
  yes: {
    es: 'Pedido digital',
    ca: 'Comanda digital',
    en: 'Digital order',
    fr: 'Commande numérique',
    de: 'Digitale Bestellung',
    nl: 'Digitale bestelling',
  },
  no: {
    es: 'Pedir al camarero',
    ca: 'Demanar al cambrer',
    en: 'Order with the waiter',
    fr: 'Commander auprès du serveur',
    de: 'Beim Servicepersonal bestellen',
    nl: 'Bestel bij de bediening',
  },
};
const label = (key: string) => `<span ${variantAttr(titles[key])}>${titles[key].es}</span>`;
export const orderModeLink = (base: string, id?: string) =>
  `<a href="${base}/modalidad-pedidos${id ? '?producto=' + encodeURIComponent(id) : ''}">${label('title')}</a>`;
export async function orderModeRoute(
  req: Request,
  db: Database,
  scope: Scope,
  reply: Reply,
  page: (body: string) => string,
) {
  const base = '/tiendas/' + encodeURIComponent(scope.slug),
    path = base + '/modalidad-pedidos',
    url = new URL(req.url);
  const auth = [scope.slug, scope.tokenHash, scope.now, scope.now] as const;
  const product = url.searchParams.get('producto');
  const rawPage = url.searchParams.get('pagina') ?? '1';
  const n = /^[1-9][0-9]{0,3}$/.test(rawPage) ? Number(rawPage) : 1;
  const action =
    path + (product ? '?producto=' + encodeURIComponent(product) : n > 1 ? '?pagina=' + n : '');
  if (product !== null && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(product))
    return reply(null, 404);
  let counterError = false;
  let counterDraft: { enabled: boolean; id: string | null } | undefined;
  if (req.method === 'POST') {
    const site = req.headers.get('Sec-Fetch-Site');
    if (req.headers.get('Origin') !== url.origin || (site !== null && site !== 'same-origin'))
      return reply(null, 403);
    if (
      req.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/x-www-form-urlencoded'
    )
      return reply(null, 415);
    const body = await readBody(req, 2048);
    if (typeof body === 'number') return reply(null, body);
    const form = new URLSearchParams(await body.text());
    const one = (key: string) => (form.getAll(key).length === 1 ? form.get(key) : null);
    const mode = orderMode(one('mode')),
      flag = one('digital'),
      id = one('product'),
      category = one('category');
    if (one('action') === 'mode' && mode) {
      const changed = await db
        .prepare(
          `UPDATE stores SET order_mode=? WHERE slug=? AND platform_trashed_at IS NULL AND ${owner} RETURNING slug`,
        )
        .bind(mode, scope.slug, ...auth)
        .first();
      if (!changed) return reply(null, 403);
    } else if (one('action') === 'table-orders' && !product && (flag === '1' || flag === '0')) {
      const changed = await db
        .prepare(
          `UPDATE stores SET table_orders_enabled=? WHERE slug=? AND platform_trashed_at IS NULL AND ${owner} RETURNING slug`,
        )
        .bind(Number(flag), scope.slug, ...auth)
        .first();
      if (!changed) return reply(null, 403);
    } else if (one('action') === 'takeaway' && !product && (flag === '1' || flag === '0')) {
      const point = one('counter') || null;
      if (form.getAll('counter').length > 1 || (point !== null && !validOrderId.test(point)))
        return reply(null, 422);
      counterDraft = { enabled: flag === '1', id: point };
      if (!(await saveTakeaway(db, scope, flag === '1', point))) counterError = true;
      else return reply(null, 303, { Location: path + '#service-takeaway' });
    } else if (
      one('action') === 'product' &&
      id &&
      /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) &&
      (flag === '1' || flag === '0')
    ) {
      const changed = await db
        .prepare(
          `UPDATE store_products SET digital_orderable=? WHERE store_slug=? AND id=? AND deleted_at IS NULL AND ${owner} RETURNING id`,
        )
        .bind(Number(flag), scope.slug, id, ...auth)
        .first();
      if (!changed) return reply(null, 404);
    } else if (
      one('action') === 'category' &&
      category &&
      category.length <= 100 &&
      (flag === '1' || flag === '0')
    ) {
      const changed = await db
        .prepare(
          `UPDATE store_products SET digital_orderable=? WHERE store_slug=? AND catalog_category=? AND deleted_at IS NULL AND ${owner} RETURNING id`,
        )
        .bind(Number(flag), scope.slug, category, ...auth)
        .first();
      if (!changed) return reply(null, 404);
    } else return reply(null, 422);
    if (!counterError)
      return reply(null, 303, {
        Location: action,
      });
  }
  if (req.method !== 'GET' && !counterError) return reply(null, 405, { Allow: 'GET, POST' });
  const row = await readServiceSettings(db, scope);
  if (!row) return reply(null, 403);
  const { results } = await db
    .prepare(
      `SELECT id,name,catalog_category,digital_orderable FROM store_products WHERE store_slug=? AND deleted_at IS NULL AND (? IS NULL OR id=?) AND ${owner} ORDER BY name,id LIMIT 25 OFFSET ?`,
    )
    .bind(scope.slug, product, product, ...auth, (n - 1) * 24)
    .all<{
      id: string;
      name: string;
      catalog_category: string | null;
      digital_orderable: number;
    }>();
  const { results: categories } = await db
    .prepare(
      `SELECT catalog_category AS name,CASE WHEN min(digital_orderable)=max(digital_orderable) THEN min(digital_orderable) ELSE -1 END AS digital FROM store_products WHERE store_slug=? AND deleted_at IS NULL AND catalog_category IS NOT NULL AND ${owner} GROUP BY catalog_category ORDER BY name`,
    )
    .bind(scope.slug, ...auth)
    .all<{ name: string; digital: number }>();
  if (product && !results.length) return reply(null, 404);
  const select = (value: number) =>
    `<select name="digital" required>${value === -1 ? '<option value="" selected disabled>—</option>' : ''}<option value="1" ${value === 1 ? 'selected' : ''} ${variantAttr(titles.yes)}>${titles.yes.es}</option><option value="0" ${value === 0 ? 'selected' : ''} ${variantAttr(titles.no)}>${titles.no.es}</option></select>`;
  const modeSelect = Object.keys(titles)
    .filter((k) => ['catalog', 'full', 'partial'].includes(k))
    .map(
      (k) =>
        `<option value="${k}" ${row.order_mode === k ? 'selected' : ''} ${variantAttr(titles[k])}>${titles[k].es}</option>`,
    )
    .join('');
  const rows = results
    .slice(0, 24)
    .map(
      (p) =>
        `<li><form method="post" action="${action}" class="compact-form"><input type="hidden" name="product" value="${p.id}"><label>${escape(p.name)} ${select(p.digital_orderable)}</label><button name="action" value="product" data-i18n="Guardar">Guardar</button></form></li>`,
    )
    .join('');
  const bulk = product
    ? ''
    : categories
        .map(
          (c) =>
            `<li><form method="post" action="${path}" class="compact-form"><input type="hidden" name="category" value="${escape(c.name)}"><label>${escape(c.name)} ${select(c.digital)}</label><button name="action" value="category" data-i18n="Guardar">Guardar</button></form></li>`,
        )
        .join('');
  const pages = product
    ? ''
    : `<nav>${n > 1 ? `<a href="${path}?pagina=${n - 1}">‹</a>` : ''} ${n} ${results.length > 24 ? `<a href="${path}?pagina=${n + 1}">›</a>` : ''}</nav>`;
  const qrSettings = product
    ? ''
    : `<section id="service-table" class="merchant-settings service-mode-config" aria-labelledby="table-orders-title"><h3 id="table-orders-title">${serviceLabel('table')}</h3><p>${serviceLabel('tableHelp')}</p><p>${serviceLabel('tableCount')} <strong>${row.tables.length}</strong></p>${row.tables.length ? '' : `<p>${serviceLabel('noTable')}</p>`}<a href="${merchantPointsUrl(scope.slug)}">${serviceLabel('points')}</a><a href="${merchantNewPointUrl(scope.slug)}">${serviceLabel('create')}</a><form method="post" action="${path}"><label>${label('qr')} <select name="digital"><option value="1" ${row.table_orders_enabled === 1 ? 'selected' : ''} ${variantAttr(titles.qrEnabled)}>${titles.qrEnabled.es}</option><option value="0" ${row.table_orders_enabled === 0 ? 'selected' : ''} ${variantAttr(titles.qrPaused)}>${titles.qrPaused.es}</option></select></label><button name="action" value="table-orders" data-i18n="Guardar">Guardar</button></form></section>`;
  const selectedCounter = counterDraft ? (counterDraft.id ?? '') : (row.counter?.id ?? '');
  const takeawayEnabled = counterDraft?.enabled ?? row.takeaway_enabled === 1;
  const takeawaySettings = product
    ? ''
    : `<section id="service-takeaway" class="merchant-settings service-mode-config" aria-labelledby="takeaway-title"><h3 id="takeaway-title">${serviceLabel('takeaway')}</h3><p>${serviceLabel('takeawayHelp')}</p><p>${serviceLabel('reservedHelp')}</p>
    ${row.pickups.length ? '' : `<p class="notice">${serviceLabel('noCounter')}</p>`}<div class="service-settings-actions"><a href="${merchantPointsUrl(scope.slug)}">${serviceLabel('points')}</a><a href="${merchantNewPointUrl(scope.slug)}">${serviceLabel('create')}</a></div>
    <form method="post" action="${path}" class="service-config-form"><label>${serviceLabel('takeaway')} <select name="digital"><option value="0"${takeawayEnabled ? '' : ' selected'} ${variantAttr(serviceCopies.disabled)}>${serviceCopies.disabled.es}</option><option value="1"${takeawayEnabled ? ' selected' : ''}${!row.pickups.length ? ' disabled' : ''} ${variantAttr(serviceCopies.enabled)}>${serviceCopies.enabled.es}</option></select></label>
    <label>${serviceLabel('counter')}<select name="counter"${counterError ? ' aria-invalid="true" autofocus aria-describedby="counter-error"' : ''}><option value="" ${variantAttr(serviceCopies.selectCounter)}>${serviceCopies.selectCounter.es}</option>${row.pickups.map((p) => `<option value="${escape(p.id)}"${selectedCounter === p.id ? ' selected' : ''}>${escape(p.name ?? p.code)} · ${escape(p.code)}</option>`).join('')}</select></label>${counterError ? `<p id="counter-error" class="notice error" role="alert">${serviceLabel('invalidCounter')}</p>` : ''}<button name="action" value="takeaway" data-i18n="Guardar">Guardar</button></form></section>`;
  return reply(
    page(
      `<section class="merchant-settings"><a href="${base}?vista=ajustes" data-i18n="Volver a ajustes">Volver a ajustes</a><h2>${label('title')}</h2><form method="post" action="${action}"><label>${label('title')} <select name="mode">${modeSelect}</select></label><button name="action" value="mode" data-i18n="Guardar">Guardar</button></form>${qrSettings}${takeawaySettings}<p>${label('partial')}</p><ul class="recent">${bulk}</ul><ul class="recent">${rows}</ul>${pages}</section>`,
    ),
    counterError ? 422 : 200,
    {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'same-origin',
    },
  );
}
