import type { Database } from './d1.js';
import { brandWordmark } from './brand.js';
import { platformThemeButton } from './platform-theme.js';
import { categoryOptions, escape, type DirectoryCard } from './store-directory.js';
import { languageSelector } from './language.js';
import { zone } from './store-hours-exceptions.js';

const icon = (path: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${path}</svg>`;
const glyph = {
  shop: icon(
    '<path d="M4 10v10h16V10M3 9l2-5h14l2 5v1a3 3 0 0 1-4.5 2.6 3 3 0 0 1-4.5 0 3 3 0 0 1-4.5 0A3 3 0 0 1 3 10V9Zm6 11v-4h6v4M8 9l1-5m7 5-1-5"/>',
  ),
  search: icon('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>'),
  grid: icon(
    '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" fill="currentColor" stroke="none"/>',
  ),
  pin: icon(
    '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" fill="currentColor" stroke="none"/><circle cx="12" cy="10" r="2" fill="var(--ml-card)" stroke="none"/>',
  ),
  bag: icon('<path d="M5 8h14l2 13H3L5 8Zm4 3V6a3 3 0 0 1 6 0v5"/>'),
  arrow: icon('<path d="M4 12h15m-6-6 6 6-6 6"/>'),
  plus: icon('<path d="M12 5v14M5 12h14"/>'),
  person: icon(
    '<circle cx="12" cy="8" r="4" fill="currentColor" stroke="none"/><path d="M3 23v-2a9 9 0 0 1 18 0v2Z" fill="currentColor" stroke="none"/>',
  ),
  moon: icon(
    '<path d="M14 3a9 9 0 1 0 7 12A9 9 0 0 1 14 3Z" fill="currentColor" stroke="none"/><path d="M19 3v4m-2-2h4M16 9l.1.1"/>',
  ),
  cocktail: icon('<path d="M3 4h18l-9 10L3 4Zm9 10v7m-5 0h10M6 7h12M16 1l-4 6"/>'),
  burger: icon(
    '<path d="M3 10h18a9 7 0 0 0-18 0Zm0 4h18M4 17h16v1a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2ZM9 7h.1m3-1h.1m3 1h.1"/>',
  ),
  cake: icon('<path d="M4 13h16v7H4zM4 16h16M8 13c0-3 2-4 4-6 2 2 4 3 4 6m-4-7V3"/>'),
  coffee: icon(
    '<path d="M4 8h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5Zm12 1h3a2 2 0 0 1 0 4h-3M3 21h16M9 5V3m4 2V3"/>',
  ),
  ice: icon('<path d="m6 11 6 10 6-10M6 11a6 6 0 1 1 12 0H6Z"/>'),
  dots: icon(
    '<circle cx="5" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="19" cy="12" r="1" fill="currentColor"/>',
  ),
  down: icon('<path d="m6 9 6 6 6-6"/>'),
};
const fmt = new Intl.NumberFormat('es-ES');
const localDay = new Intl.DateTimeFormat('sv-SE', {
  timeZone: zone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
// Find the first instant of the local calendar day, including 23/25-hour days.
export function merchantDirectoryDayStart(now: number) {
  const day = localDay.format(now);
  let before = now - 2 * 86_400_000,
    from = now;
  while (from - before > 1) {
    const mid = Math.floor((from + before) / 2);
    if (localDay.format(mid) < day) before = mid;
    else from = mid;
  }
  return from;
}
export async function merchantDirectoryOrders(db: Database, slugs: readonly string[], now: number) {
  if (!slugs.length) return new Map<string, number>();
  const { results } = await db
    .prepare(
      `SELECT store_slug,COUNT(*) AS total FROM customer_orders
    WHERE store_slug IN (SELECT value FROM json_each(?))
      AND created_at>=? AND created_at<=? AND merchant_trashed_at IS NULL GROUP BY store_slug`,
    )
    .bind(JSON.stringify(slugs), merchantDirectoryDayStart(now), now)
    .all<{ store_slug: string; total: number }>();
  const counts = new Map(slugs.map((slug) => [slug, 0]));
  for (const row of results) counts.set(row.store_slug, row.total);
  return counts;
}
const motif = (s: { slug: string; category: string }) =>
  s.slug === 'noctiva' || s.category === 'Fermentos'
    ? 'moon'
    : s.category === 'Bar / coctelería'
      ? 'cocktail'
      : s.category === 'Hamburgueserías'
        ? 'burger'
        : s.category === 'Pastelerías'
          ? 'cake'
          : s.category === 'Cafeterías'
            ? 'coffee'
            : s.category === 'Heladerías'
              ? 'ice'
              : 'shop';
const shortCategory = (s: DirectoryCard) =>
  (
    ({
      Hamburgueserías: 'Hamburguesería',
      Pastelerías: 'Pastelería',
      Cafeterías: 'Cafetería',
      Heladerías: 'Heladería',
      Restaurantes: 'Restaurante',
    }) as Record<string, string>
  )[s.category] ?? s.category;

function merchantRow(s: DirectoryCard, count: number | undefined) {
  const name = escape(s.name),
    slug = encodeURIComponent(s.slug),
    type = motif(s);
  const state = s.status === 'Abierto' ? 'open' : s.status === 'Cerrado' ? 'closed' : 'unknown';
  const stateLabel =
    state === 'open' ? 'Abierta ahora' : state === 'closed' ? 'Cerrada' : 'Sin horario';
  return `<li class="directory-card ml-row" data-directory-store="${escape(s.slug)}" data-name="${name}" data-category="${escape(s.category)}" data-locality="${escape(s.locality)}">
    <div class="ml-name"><span class="ml-motif" data-motif="${type}">${glyph[type]}</span><div><strong>${name}</strong><small data-i18n="${escape(shortCategory(s))}">${escape(shortCategory(s))}</small></div></div>
    <div class="ml-kind" data-i18n="${escape(shortCategory(s))}">${escape(shortCategory(s))}</div>
    <div class="ml-city">${glyph.pin}<span>${s.locality ? escape(s.locality) : 'Sin ubicación'}</span></div>
    <div class="ml-state"><span class="ml-pill" data-state="${state}">${escape(stateLabel)}</span></div>
    <div class="ml-orders">${count === undefined ? '<span class="ml-no-count" aria-label="Pedidos no visibles para este perfil">—</span>' : `<span class="ml-pill" data-empty="${count === 0}">${glyph.bag}${fmt.format(count)} ${count === 1 ? 'pedido' : 'pedidos'}</span>`}</div>
    <div class="ml-row-actions"><a class="ml-enter" href="/tiendas/${slug}" aria-label="Entrar en ${name}">Entrar ${glyph.arrow}</a>
      <details class="ml-more"><summary aria-label="Más opciones para ${name}">${glyph.dots}</summary><div class="ml-popover"><a href="/comprar/${slug}">Ver carta de ${name}</a></div></details>
    </div>
  </li>`;
}

function merchantListingHeader(isAdmin: boolean, logout: string, templates = false) {
  const active = templates ? 'Mis plantillas' : 'Mis tiendas';
  const destination = templates ? '/mis-tiendas?vista=plantillas' : '/mis-tiendas';
  const text = (value: string) =>
    templates ? `<span data-i18n="${escape(value)}">${escape(value)}</span>` : escape(value);
  return `<header class="ml-top">
    <a class="ml-brand" href="/" aria-label="Pide-Paga, inicio">${brandWordmark}</a>
    <a class="ml-tab" href="${destination}" aria-current="page">${templates ? glyph.grid : glyph.shop}<span${templates ? ' data-i18n="Mis plantillas"' : ''}>${active}</span></a>
    <div class="ml-user">
      ${templates ? languageSelector : ''}
      <details class="ml-account"><summary aria-label="Mi cuenta"${templates ? ' data-i18n-aria-label="Mi cuenta"' : ''}><span class="ml-avatar">${glyph.person}</span><span class="ml-account-text"><b>${text('Mi cuenta')}</b>${isAdmin ? '<small>' + text('Administración') + '</small>' : ''}</span>${glyph.down}</summary><div class="ml-popover">${templates ? '<a href="/mis-tiendas" data-i18n="Mis tiendas">Mis tiendas</a>' : ''}${isAdmin ? '<a href="/mis-tiendas/pide-paga">Panel Admin</a>' : ''}${isAdmin ? '<a href="/mis-tiendas?vista=plantillas" data-design-copy="Plantillas">Plantillas</a>' : ''}${templates ? logout.replace('>Cerrar sesión<', ' data-i18n="Cerrar sesión">Cerrar sesión<') : logout}</div></details>
      ${platformThemeButton}
    </div>
  </header>`;
}

export function merchantDirectoryView(
  directory: readonly DirectoryCard[],
  counts: ReadonlyMap<string, number>,
  canCreate: boolean,
  isAdmin: boolean,
  teamNotice: string,
  logout: string,
) {
  const stat = (value: number, label: string, symbol: string) =>
    `<div>${symbol}<span><b>${fmt.format(value)}</b><small>${label}</small></span></div>`;
  const count = [...counts.values()].reduce((sum, n) => sum + n, 0);
  return `<script type="module" src="/editor-plantillas.js"></script><div class="merchant-listing">
  ${merchantListingHeader(isAdmin, logout)}
  <div class="ml-content">
    <div class="ml-head"><div><h1>Mis tiendas</h1><p>Gestiona tus locales, consulta sus pedidos y entra a cada panel.</p></div>
      <div class="ml-stats" aria-label="Resumen de tiendas">
        ${stat(directory.length, 'Tiendas totales', glyph.shop)}
        ${stat(directory.filter((s) => s.status === 'Abierto').length, 'Abiertas ahora', '<i class="ml-dot" aria-hidden="true"></i>')}
        ${counts.size ? stat(count, counts.size < directory.length ? 'Pedidos hoy con acceso' : 'Pedidos hoy', glyph.bag) : ''}
      </div>
    </div>
    ${teamNotice}
    <section class="ml-directory" data-directory data-directory-page-size="4">
      <div class="ml-tools">
        <label class="ml-search">${glyph.search}<span class="ml-hidden-label">Buscar por nombre</span><input type="search" autocomplete="off" data-directory-query aria-controls="merchant-directory-results" placeholder="Buscar tienda por nombre"></label>
        <label class="ml-filter">${glyph.grid}<span class="ml-hidden-label">Categoría</span><select data-directory-category><option value="">Todas</option>${categoryOptions()}</select></label>
        ${canCreate ? `<a class="ml-create create-store-link" href="/mis-tiendas/nueva/importar" data-full-navigation>${glyph.plus} <span>Crear tienda</span></a>` : ''}
      </div>
      <p data-directory-notice role="status">${directory.length ? '' : canCreate ? 'Todav\u00eda no tienes tiendas. Puedes crear la primera.' : 'Tu cuenta ya no tiene acceso a ninguna tienda.'}</p>
      ${
        directory.length
          ? `<div class="ml-table">
        <div class="ml-columns" aria-hidden="true"><span>Tienda</span><span>Categoría</span><span>Ubicación</span><span>Estado</span><span>Pedidos</span><span>Acción</span></div>
        <ul id="merchant-directory-results" class="directory-list ml-list" aria-label="Tiendas disponibles">${directory.map((s) => merchantRow(s, counts.get(s.slug))).join('')}</ul>
        </div>`
          : '<ul id="merchant-directory-results" class="directory-list ml-list" aria-label="Tiendas disponibles"></ul>'
      }
      <div class="ml-bottom"><p data-directory-count aria-live="polite"></p><nav data-directory-pages aria-label="Páginas de tiendas"></nav></div>
    </section>
  </div></div>`;
}

export type MerchantTemplateCard = {
  id: string;
  version: number;
  name: string;
  category: string;
  motif: keyof typeof glyph;
};
export function merchantTemplateDirectoryView(
  templates: readonly MerchantTemplateCard[],
  logout: string,
) {
  const i18n = (value: string) => `<span data-i18n="${escape(value)}">${escape(value)}</span>`;
  return `<script type="module" src="/editor-plantillas.js"></script><div class="merchant-listing ml-templates">
  ${merchantListingHeader(true, logout, true)}
  <div class="ml-content">
    <div class="ml-head"><div><h1 data-i18n="Mis plantillas">Mis plantillas</h1><p data-i18n="Los cambios publicados solo se aplicarán a nuevas tiendas.">Los cambios publicados solo se aplicarán a nuevas tiendas.</p></div><a class="ml-return" href="/mis-tiendas" data-i18n="Mis tiendas">Mis tiendas</a></div>
    <section class="ml-directory" data-directory data-directory-templates data-directory-page-size="4">
      <div class="ml-tools">
        <label class="ml-search">${glyph.search}<span class="ml-hidden-label" data-i18n="Buscar por nombre">Buscar por nombre</span><input type="search" autocomplete="off" data-directory-query aria-controls="merchant-template-results" placeholder="Buscar plantilla por nombre" data-i18n-placeholder="Buscar plantilla por nombre"></label>
        <label class="ml-filter">${glyph.grid}<span class="ml-hidden-label" data-i18n="Categoría">Categoría</span><select data-directory-category><option value="" data-i18n="Todas">Todas</option>${[...new Set(templates.map((t) => t.category))].map((category) => `<option value="${escape(category)}" data-i18n="${escape(category)}">${escape(category)}</option>`).join('')}</select></label>
      </div>
      <p data-directory-notice role="status"></p>
      <ul class="directory-list ml-template-list" id="merchant-template-results" aria-label="Mis plantillas" data-i18n-aria-label="Mis plantillas">${templates.map((t) => `<li data-directory-store="${escape(t.id)}" data-name="${escape(t.name + ' ' + t.category)}" data-category="${escape(t.category)}" data-locality=""><a class="ml-template-card" href="/mis-tiendas/plantillas/${encodeURIComponent(t.id)}"><span class="ml-motif" data-motif="${t.motif}">${glyph[t.motif]}</span><span class="ml-template-copy"><strong>${i18n(t.name)}</strong>${t.name === t.category ? '' : `<small>${i18n(t.category)}</small>`}</span><span class="ml-pill ml-template-version" aria-label="v${t.version}">v${t.version}</span>${glyph.arrow}</a></li>`).join('')}</ul>
      <div class="ml-bottom"><p data-directory-count aria-live="polite"></p><nav data-directory-pages aria-label="Páginas de plantillas" data-i18n-aria-label="Páginas de plantillas"></nav></div>
    </section>
  </div></div>`;
}
