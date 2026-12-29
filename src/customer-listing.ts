import { languageSelector } from './language.js';
import { platformThemeButton } from './platform-theme.js';
import type { Database } from './d1.js';
import {
  categories,
  categoryLabel,
  categoryOptions,
  directoryRadiusChoices,
  directoryDefaultRadiusIndex,
  escape,
  type DirectoryCard,
} from './store-directory.js';
import { zone } from './store-hours-exceptions.js';

const icon = (body: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
const icons = {
  bag: icon('<path d="M4.5 8h15l2 13h-19l2-13Zm4 2V6a3.5 3.5 0 0 1 7 0v4"/>'),
  brand: icon(
    '<path d="M4 8h16l2 14H2L4 8Zm4 2V5a4 4 0 0 1 8 0v5"/><path d="M15.5 13.5c0 2.4-3.5 5.2-3.5 5.2s-3.5-2.8-3.5-5.2a3.5 3.5 0 0 1 7 0Z" fill="currentColor" stroke="none"/><circle cx="12" cy="13.4" r="1.3" fill="var(--cd-bg)" stroke="none"/>',
  ),
  search: icon('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>'),
  close: icon('<path d="m6 6 12 12M18 6 6 18"/>'),
  bell: icon('<path d="M6 17h12l-2-3V9a4 4 0 0 0-8 0v5l-2 3Zm4 3a2 2 0 0 0 4 0M12 5V3"/>'),
  home: icon(
    '<path d="m2 11 10-9 10 9h-3v10h-5v-6h-4v6H5V11Z" fill="currentColor" stroke="none"/>',
  ),
  user: icon('<circle cx="12" cy="7" r="4"/><path d="M4 22a8 8 0 0 1 16 0"/>'),
  pin: icon(
    '<path d="M19 9a7 7 0 0 1-1 4c-2 4-6 8-6 8s-4-4-6-8a7 7 0 1 1 13-4Z" fill="currentColor" stroke="none"/><circle cx="12" cy="9" r="2.4" fill="var(--cd-pin-hole,#fbf3dc)" stroke="none"/>',
  ),
  target: icon(
    '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2.3" fill="currentColor" stroke="none"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  ),
  grid: icon(
    '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" fill="currentColor" stroke="none"/>',
  ),
  cup: icon('<path d="M4 7h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5Zm12 1h2a2 2 0 0 1 0 4h-2M3 20h17"/>'),
  fork: icon('<path d="M5 3v6c0 3 6 3 6 0V3M8 3v18m10-18c-2 1-3 5-3 10h4m0-10v18"/>'),
  ice: icon('<path d="m6 11 6 11 6-11M6 11a6 6 0 1 1 12 0H6Z"/>'),
  cake: icon('<path d="M4 13h16v7H4zM4 16h16M8 13c0-3 2-4 4-6 2 2 4 3 4 6m-4-7V3"/>'),
  cocktail: icon('<path d="M3 4h18l-9 10L3 4Zm9 10v7m-5 0h10M6 7h12M16 1l-4 6"/>'),
  burger: icon(
    '<path d="M3 10h18a9 7 0 0 0-18 0Zm0 4h18M4 17h16v1a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z"/>',
  ),
  moon: icon(
    '<path d="M14 3a9 9 0 1 0 7 12A9 9 0 0 1 14 3Z" fill="currentColor" stroke="none"/><path d="M19 3v4m-2-2h4M16 9l.1.1"/>',
  ),
  shop: icon(
    '<path d="M4 10v10h16V10M3 9l2-5h14l2 5v1a3 3 0 0 1-4.5 2.6 3 3 0 0 1-4.5 0 3 3 0 0 1-4.5 0A3 3 0 0 1 3 10V9Zm6 11v-4h6v4"/>',
  ),
  heart: icon(
    '<path d="M20.2 5.9a4.8 4.8 0 0 0-6.8 0L12 7.3l-1.4-1.4a4.8 4.8 0 0 0-6.8 6.8l1.4 1.4L12 21l6.8-6.9 1.4-1.4a4.8 4.8 0 0 0 0-6.8z"/>',
  ),
  delivery: icon(
    '<circle cx="5" cy="17" r="3"/><circle cx="19" cy="17" r="3"/><path d="m5 17 4-7 4 7H5m8 0 4-8 2 8m-2-8-1-3h-3M7 10h4"/>',
  ),
  arrow: icon('<path d="M4 12h15m-6-6 6 6-6 6"/>'),
  info: icon(
    '<circle cx="12" cy="12" r="10" fill="currentColor" stroke="none"/><path d="M12 11v5m0-8v.1" stroke="var(--cd-gold)" stroke-width="2.4"/>',
  ),
};
const motif = (c: string) =>
  (
    ({
      Cafeterías: 'cup',
      Restaurantes: 'fork',
      Heladerías: 'ice',
      Pastelerías: 'cake',
      Hamburgueserías: 'burger',
      'Bar / coctelería': 'cocktail',
      Fermentos: 'moon',
    }) as Record<string, keyof typeof icons>
  )[c] ?? 'shop';
const category = (c: string) =>
  (
    ({
      Cafeterías: 'Cafetería',
      Restaurantes: 'Restaurante',
      Heladerías: 'Heladería',
      Pastelerías: 'Pastelería',
      Hamburgueserías: 'Hamburguesería',
    }) as Record<string, string>
  )[c] ?? c;
const card = (store: DirectoryCard) => {
  const name = escape(store.name),
    state = store.status === 'Abierto' ? 'open' : store.status === 'Cerrado' ? 'closed' : 'unknown';
  return `<li class="directory-card cd-card" data-directory-store="${escape(store.slug)}" data-name="${name}" data-category="${escape(store.category)}" data-locality="${escape(store.locality)}">
    <div class="cd-photo"><span aria-hidden="true" data-motif="${motif(store.category)}">${icons[motif(store.category)]}</span>${store.cover ? `<img class="directory-cover" src="${escape(store.cover)}" alt="" loading="lazy" decoding="async">` : ''}</div>
    <div class="cd-copy"><h2>${name}</h2><p><span data-i18n="${escape(category(store.category))}">${escape(category(store.category))}</span>${store.locality ? ' · ' + escape(store.locality) : ''}</p></div>
    <button class="cd-heart" type="button" data-directory-favorite aria-label="Favorita: ${name}" aria-pressed="false">${icons.heart}</button>
    <span class="cd-status" data-status="${state}" data-i18n="${escape(store.status)}">${escape(store.status)}</span>
    <span class="cd-distance" hidden>${icons.pin}<span data-distance></span></span>
    <div class="cd-delivery">${store.delivery ? `<span>${icons.delivery} <span data-i18n="Domicilio">Domicilio</span></span>` : ''}${store.pickup ? `<span>${icons.bag} <span data-i18n="Recogida">Recogida</span></span>` : ''}</div>
    <a class="cd-enter" href="/comprar/${encodeURIComponent(store.slug)}" aria-label="Ver tienda ${name}"><span data-i18n="Ver tienda">Ver tienda</span> ${icons.arrow}</a>
  </li>`;
};
const brand = `<a class="cd-brand" href="/" aria-label="Pide-Paga, inicio">${icons.brand}<span>Pide-<b>Paga</b></span></a>`;
export function customerDirectoryHeader(logout: string) {
  return `<header class="cd-header">${brand}<div class="cd-header-actions">${languageSelector}${platformThemeButton}<details class="cd-bell"><summary aria-label="Avisos de búsqueda" data-i18n-aria-label="Avisos de búsqueda">${icons.bell}</summary><div class="cd-popover"><strong data-i18n="Avisos de búsqueda">Avisos de búsqueda</strong><p data-directory-bell-status>La ubicación es opcional. Puedes buscar por nombre, categoría o ciudad.</p></div></details>
    <details class="cd-account cd-desktop-account"><summary aria-label="Cuenta" data-i18n-aria-label="Cuenta">${icons.user}</summary><div class="cd-popover"><strong data-i18n="Tu cuenta">Tu cuenta</strong><a href="/comprar?vista=pedidos" data-i18n="Mis pedidos">Mis pedidos</a>${logout}</div></details></div></header>`;
}
export function customerDirectoryDock(logout: string, orders = false) {
  return `<nav class="cd-dock" aria-label="Navegación de cliente" data-i18n-aria-label="Navegación de cliente">
  <a href="/">${icons.home}<span data-i18n="Inicio">Inicio</span></a>
  <a href="/comprar#buscar-tiendas"${orders ? '' : ' aria-current="page" data-directory-search-link'}>${icons.search}<span data-i18n="Buscar">Buscar</span></a>
  <a href="/comprar?vista=pedidos"${orders ? ' aria-current="page"' : ''}>${icons.bag}<span data-i18n="Pedidos">Pedidos</span></a>
  <details class="cd-account"><summary aria-label="Cuenta" data-i18n-aria-label="Cuenta">${icons.user}<span data-i18n="Cuenta">Cuenta</span></summary><div class="cd-popover"><strong data-i18n="Tu cuenta">Tu cuenta</strong>${logout}</div></details>
  </nav>`;
}
export function customerDirectory(stores: readonly DirectoryCard[], title: string) {
  const ticks = directoryRadiusChoices.map((km) => km.toLocaleString('es-ES'));
  const initialRadius = ticks[directoryDefaultRadiusIndex];
  return `<section class="directory cd-directory" data-directory data-customer-directory data-directory-page-size="6" id="buscar-tiendas">
  <div class="cd-intro">
  <div class="cd-head"><h1 data-i18n="${escape(title)}">${escape(title)}</h1><p data-i18n="Encuentra tus lugares favoritos y pide en minutos.">Encuentra tus lugares favoritos y pide en minutos.</p></div>
  <div class="cd-controls">
    <div class="cd-search">${icons.search}<label class="cd-hidden-label" for="cd-name" data-i18n="Buscar por nombre">Buscar por nombre</label><input id="cd-name" type="search" data-directory-query autocomplete="off" placeholder="Buscar por nombre" data-i18n-placeholder="Buscar por nombre" aria-controls="cd-stores"><button type="button" data-directory-clear aria-label="Borrar búsqueda" data-i18n-aria-label="Borrar búsqueda">${icons.close}</button></div>
    <div class="cd-select">${icons.grid}<label for="cd-category" data-i18n="Categoría">Categoría</label><select id="cd-category" data-directory-category aria-controls="cd-stores"><option value="" data-i18n="Todas">Todas</option><option value="@favoritas" selected data-i18n="Favoritas">Favoritas</option>${categoryOptions()}</select></div>
    <button type="button" class="cd-geo" data-directory-geo>${icons.target}<span data-i18n="Usar mi ubicación">Usar mi ubicación</span></button>
    <div class="cd-radius">
      <div class="cd-radius-head"><span class="cd-radius-pin">${icons.pin}</span><label for="cd-radio"><span data-i18n="Radio">Radio</span> <output for="cd-radio" data-directory-radius-output>${initialRadius} km</output></label>
        <details class="cd-locality"><summary><span data-directory-location-label data-i18n="A tu alrededor">A tu alrededor</span></summary><div class="cd-popover"><form class="cd-place-form" data-directory-place-form><label for="cd-city" data-i18n="Ciudad o código postal">Ciudad o código postal</label><div class="cd-place-search"><input id="cd-city" type="search" data-directory-locality autocomplete="off" maxlength="80" required placeholder="Ciudad o CP" data-i18n-placeholder="Ciudad o CP"><button type="submit" data-i18n="Buscar">Buscar</button></div><p data-directory-place-status role="status" data-inline-only></p><div data-directory-place-options></div><small><span data-i18n="Coordenadas aproximadas.">Coordenadas aproximadas.</span> <a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer">GeoNames</a></small></form></div></details>
      </div>
      <div class="cd-range"><input id="cd-radio" type="range" min="0" max="${ticks.length - 1}" step="1" value="${directoryDefaultRadiusIndex}" data-directory-radius aria-label="Radio de búsqueda" data-i18n-aria-label="Radio de búsqueda" aria-valuetext="${initialRadius} km">
      <div class="cd-ticks" aria-hidden="true">${ticks.map((tick, i) => `<span data-radius-tick="${i}"${i === directoryDefaultRadiusIndex ? ' data-current' : ''}${[0, 1, 5, 15, 25, 35, 50].includes(directoryRadiusChoices[i]) ? ' data-major' : ''}${i === 0 || i === ticks.length - 1 ? ' data-endpoint' : ''}>${tick}</span>`).join('')}</div></div>
      <p data-directory-geo-status aria-live="polite"></p>
    </div>
  </div>
  </div>
  <div class="cd-chips" aria-label="Filtrar por categoría" data-i18n-aria-label="Filtrar por categoría" role="group" hidden>
    <button type="button" data-directory-chip="" aria-pressed="false">${icons.grid} <span data-i18n="Todas">Todas</span></button>
    ${categories.map((c) => `<button type="button" data-directory-chip="${escape(c)}" aria-pressed="false">${icons[motif(c)]} <span data-i18n="${escape(categoryLabel(c))}">${escape(categoryLabel(c))}</span></button>`).join('')}
    <button type="button" data-directory-favorites aria-pressed="true">${icons.heart} <span data-i18n="Favoritas">Favoritas</span></button>
  </div>
  <div class="cd-notice">${icons.info}<p data-directory-notice role="status" data-inline-only></p></div>
  <ul id="cd-stores" class="directory-list customer-stores" aria-label="Tiendas disponibles" data-i18n-aria-label="Tiendas disponibles">${stores.map(card).join('')}</ul>
  <div class="cd-pagination"><p data-directory-count role="status" data-inline-only></p><nav aria-label="Páginas de tiendas" data-i18n-aria-label="Páginas de tiendas" data-directory-pages></nav></div>
  </section>`;
}
const dates = new Intl.DateTimeFormat('es-ES', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: zone,
});
const amount = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
export async function customerDirectoryOrders(db: Database, subject: string) {
  const { results } = await db
    .prepare(
      `SELECT o.id,o.created_at,o.total_cents,s.name FROM customer_orders o
    JOIN stores s ON s.slug=o.store_slug WHERE o.customer_subject=? ORDER BY o.created_at DESC,o.id DESC LIMIT 20`,
    )
    .bind(subject)
    .all<{ id: string; created_at: number; total_cents: number; name: string }>();
  return `<section class="cd-order-history" aria-label="Últimos pedidos" data-i18n-aria-label="Últimos pedidos">${results.length ? `<p data-i18n="Últimos pedidos de esta cuenta">Últimos pedidos de esta cuenta</p><ul>${results.map((o) => `<li><div><strong>${escape(o.name)}</strong><small>Pedido ${escape(o.id.slice(0, 8).toUpperCase())} · ${dates.format(o.created_at)}</small></div><b>${amount.format(o.total_cents / 100)}</b></li>`).join('')}</ul>` : '<p data-i18n="Todavía no has hecho ningún pedido.">Todavía no has hecho ningún pedido.</p>'}<a class="cd-enter" href="/comprar"><span data-i18n="Buscar tiendas">Buscar tiendas</span> ${icons.arrow}</a></section>`;
}
