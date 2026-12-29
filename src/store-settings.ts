import { cartIconChoices, cartIconSettingsForm, storeCartIcon } from './cart-icons.js';
import type { SettingsErrorField } from './settings-focus.js';
import { orderModeLink } from './order-mode-http.js';
import {
  otherDeliveryConfigured,
  serviceSettingsCards,
  type ServiceSettings,
} from './service-modes.js';
import { serviceLabel } from './service-modes-copy.js';
import { merchantNewPointUrl, merchantPointsUrl } from './delivery-paths.js';
import { DELIVERY_RADIUS_CEILING } from './platform-delivery-policy.js';
import { rangeLabel } from './domain/hours-range.ts';
import { categoryOptions, categoryOf, validCategory } from './store-directory.js';
import { categoryProfile } from './store-template.js';
import type { Database } from './d1.js';
import {
  emptyContact,
  parseContact,
  renderContact,
  renderContactTeamSummary,
  renderTeam,
} from './noctiva-team-view.js';
import type { ContactName } from './noctiva-team-view.js';
import type { TeamView } from './noctiva-team.js';
import {
  defaultStoreHours,
  parseStoreHours,
  renderStoreHours,
  noctivaHoursCss,
} from './store-hours.js';
import type { StoreHours } from './store-hours.js';
import type { Appearance } from './noctiva-theme-model.js';
import {
  renderAppearance,
  appearanceSummary,
  appearanceEditorCss,
} from './noctiva-appearance-view.js';
import {
  parsePayments,
  readPayments,
  renderPayments,
  paymentName,
  paymentEditorCss,
} from './store-payments.js';
import type { PaymentDraft } from './store-payments.js';
import {
  describeHours,
  parseExceptions,
  readExceptions,
  renderExceptions,
} from './store-hours-exceptions.js';
import type { Exception } from './store-hours-exceptions.js';

type Scope = { slug: string; tokenHash: string; now: number };
export type Settings = {
  address: string;
  latitude: number | null;
  longitude: number | null;
  home_delivery: 0 | 1;
  radius_km: number;
  hours: StoreHours;
  pickup_enabled: 0 | 1;
  shipping_cents: number;
  free_shipping_cents: number | null;
  minimum_order_cents: number;
  lead_hours: number;
  payment_json: string | null;
  exceptions_json: string | null;
  directory_category?: string | null;
  directory_locality?: string | null;
} & Record<ContactName, string>;
type Row = Omit<Settings, 'hours'> & { hours_json: string };
const blank = (): Settings => ({
  address: '',
  latitude: null,
  longitude: null,
  home_delivery: 0,
  radius_km: 3,
  hours: defaultStoreHours(),
  pickup_enabled: 1,
  shipping_cents: 0,
  free_shipping_cents: null,
  minimum_order_cents: 0,
  lead_hours: 0,
  payment_json: null,
  exceptions_json: null,
  ...emptyContact,
});
const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );

export async function loadStoreSettings(db: Database, slug: string): Promise<Settings> {
  const row = await db
    .prepare(
      'SELECT address,latitude,longitude,home_delivery,radius_km,hours_json,pickup_enabled,shipping_cents,free_shipping_cents,minimum_order_cents,lead_hours,payment_json,exceptions_json,contact_phone,contact_email,contact_whatsapp,directory_category,directory_locality FROM store_operating_settings WHERE store_slug=?',
    )
    .bind(slug)
    .first<Row>();
  if (!row) return blank();
  const { hours_json, ...columns } = row;
  return {
    ...columns,
    hours: { ...defaultStoreHours(), ...(JSON.parse(hours_json) as Partial<StoreHours>) },
  };
}
const moneyNames = ['shipping_cents', 'free_shipping_cents', 'minimum_order_cents'] as const;
type Draft = Partial<Record<(typeof moneyNames)[number] | 'lead_hours', string>>;
type DraftFields = {
  draft?: Draft;
  paymentDraft?: PaymentDraft;
  exceptionDraft?: Exception[];
  contactErrors?: Partial<Record<ContactName, string>>;
  contactProvided?: boolean;
  field?: SettingsErrorField;
  coordinatesDraft?: { latitude: string; longitude: string };
};
type Feedback = ({ error: string } & DraftFields) | { saved: true };
const leads = [0, 1, 2, 4, 8, 12, 24, 48, 72];
export function parseStoreSettings(
  form: URLSearchParams,
  noctiva = false,
  sharedContact = false,
  radiusLimit = DELIVERY_RADIUS_CEILING,
  otherServiceConfigured = false,
): { data: Settings; error?: string } & DraftFields {
  const badDuplicates = ['address', 'latitude', 'longitude', 'home_delivery', 'radius_km'].find(
    (k) => form.getAll(k).length > 1,
  );
  const decimal = (s: string, limit: number) =>
    /^-?\d{1,3}(?:[.,]\d{1,8})?$/.test(s)
      ? Math.abs(Number(s.replace(',', '.'))) <= limit
        ? Number(s.replace(',', '.'))
        : null
      : null;
  const address = (form.get('address') ?? '').trim();
  const inputLat = (form.get('latitude') ?? '').trim(),
    inputLng = (form.get('longitude') ?? '').trim();
  const latitude = decimal(inputLat, 90),
    longitude = decimal(inputLng, 180);
  const check = form.get('home_delivery');
  const radiusText = form.get('radius_km') ?? String(Math.min(3, radiusLimit));
  const radius = Number(radiusText),
    validRadius = /^\d{1,3}$/.test(radiusText) && radius >= 1 && radius <= radiusLimit;
  const pickup = form.get('pickup_enabled');
  const category = form.get('directory_category'),
    locality = form.get('directory_locality');
  const draft: Draft = {};
  if (noctiva)
    for (const field of [...moneyNames, 'lead_hours'] as const) {
      const value = form.get(field);
      if (value !== null) draft[field] = value.slice(0, 32);
    }
  const parseMoney = (value: string | undefined) =>
    value === undefined || value.trim() === ''
      ? 0
      : /^\d{1,5}(?:[.,]\d{1,2})?$/.test(value.trim())
        ? Math.round(Number(value.trim().replace(',', '.')) * 100)
        : null;
  const [shipping, free, minimum] = moneyNames.map((k) => parseMoney(draft[k]));
  const lead = Number(draft.lead_hours ?? 0);
  const parsedHours = parseStoreHours(form);
  const payment = noctiva ? parsePayments(form) : { raw: null };
  const exceptions = noctiva
    ? parseExceptions(form, parsedHours.ok ? parsedHours.hours : undefined)
    : { raw: null };
  const contact =
    noctiva || sharedContact
      ? parseContact(form)
      : { values: emptyContact, errors: {}, provided: false };
  const draftFields = {
    draft,
    paymentDraft: payment.error ? payment.draft : undefined,
    exceptionDraft: exceptions.error ? exceptions.draft : undefined,
    contactErrors: contact.errors,
    contactProvided: contact.provided,
    coordinatesDraft: { latitude: inputLat.slice(0, 14), longitude: inputLng.slice(0, 14) },
  };
  const data: Settings = {
    address: address.slice(0, 240),
    latitude,
    longitude,
    home_delivery: check === '1' ? 1 : 0,
    radius_km: validRadius ? radius : Math.min(3, radiusLimit),
    hours: parsedHours.ok ? parsedHours.hours : readHoursDraft(form),
    pickup_enabled: noctiva && pickup === '0' ? 0 : 1,
    shipping_cents: shipping ?? 0,
    free_shipping_cents: free || null,
    minimum_order_cents: minimum ?? 0,
    lead_hours: leads.includes(lead) ? lead : 0,
    payment_json: payment.raw,
    exceptions_json: exceptions.raw,
    directory_category: category,
    directory_locality: locality?.trim() ?? null,
    ...contact.values,
  };
  if (noctiva) {
    const duplicate = [...moneyNames, 'lead_hours'].find((field) => form.getAll(field).length > 1);
    if (
      form.getAll('pickup_enabled').length > 1 ||
      (pickup !== null && pickup !== '0' && pickup !== '1') ||
      duplicate
    )
      return {
        data,
        ...draftFields,
        error: 'No se pudieron leer los métodos y costes de entrega.',
        field: { name: duplicate ?? 'pickup_enabled' },
      };
    if (!data.home_delivery && !data.pickup_enabled && !otherServiceConfigured)
      return {
        data,
        ...draftFields,
        error: 'Deja activado al menos un método de entrega.',
        field: { name: 'home_delivery' },
      };
    if ([shipping, free, minimum].some((value) => value === null))
      return {
        data,
        ...draftFields,
        error: 'Introduce importes en euros sin negativos y con un máximo de dos decimales.',
        field: { name: moneyNames[[shipping, free, minimum].findIndex((value) => value === null)] },
      };
    if (!leads.includes(lead))
      return {
        data,
        ...draftFields,
        error: 'Selecciona una antelación válida.',
        field: { name: 'lead_hours' },
      };
  }
  if (
    form.getAll('directory_category').length > 1 ||
    form.getAll('directory_locality').length > 1 ||
    (category !== null && !validCategory(category)) ||
    (locality !== null && locality.length > 100)
  )
    return {
      data,
      ...draftFields,
      error: 'Revisa la categoría y localidad pública.',
      field: {
        name:
          form.getAll('directory_category').length > 1 ||
          (category !== null && !validCategory(category))
            ? 'directory_category'
            : 'directory_locality',
      },
    };
  if (badDuplicates || (check !== null && check !== '1'))
    return {
      data,
      ...draftFields,
      error: 'No se pudieron leer los ajustes.',
      field: { name: badDuplicates ?? 'home_delivery' },
    };
  if (address.length > 240)
    return {
      data,
      ...draftFields,
      error: 'La dirección admite hasta 240 caracteres.',
      field: { name: 'address' },
    };
  if ((inputLat || inputLng) && (latitude === null || longitude === null))
    return {
      data,
      ...draftFields,
      error: 'Introduce una latitud y una longitud válidas.',
      field: { name: latitude === null ? 'latitude' : 'longitude' },
    };
  if (data.home_delivery && (!address || latitude === null || longitude === null))
    return {
      data,
      ...draftFields,
      error:
        'Para activar el reparto, indica la dirección y sitúa la tienda en el mapa o introduce sus coordenadas.',
      field: { name: !address ? 'address' : latitude === null ? 'latitude' : 'longitude' },
    };
  if (!validRadius)
    return {
      data,
      ...draftFields,
      error: `El radio debe estar entre 1 y ${radiusLimit} km.`,
      field: { name: 'radius_km' },
    };
  if (!parsedHours.ok)
    return { data, ...draftFields, error: parsedHours.error, field: parsedHours.field };
  if (Object.keys(contact.errors).length)
    return {
      data,
      ...draftFields,
      error: 'Corrige los datos de contacto.',
      field: { name: Object.keys(contact.errors)[0] },
    };
  if (payment.error) return { data, ...draftFields, error: payment.error, field: payment.field };
  if (exceptions.error)
    return { data, ...draftFields, error: exceptions.error, field: exceptions.field };
  return { data, contactProvided: contact.provided };
}
function readHoursDraft(form: URLSearchParams): StoreHours {
  const data = { ...defaultStoreHours() };
  for (const day of Object.keys(data) as (keyof StoreHours)[]) {
    const key = 'hours_' + day;
    const slot = (part: string) => ({
      start: form.get(key + '_' + part + '_start') ?? '',
      end: form.get(key + '_' + part + '_end') ?? '',
    });
    data[day] = {
      closed: form.get(key + '_mode') !== 'open',
      first: slot('first'),
      second: slot('second'),
    };
  }
  return data;
}
export async function saveStoreSettings(
  db: Database,
  scope: Scope,
  s: Settings,
  contactProvided = false,
): Promise<boolean> {
  const { slug, tokenHash, now } = scope;
  return (
    (await db
      .prepare(
        `INSERT INTO store_operating_settings(store_slug,address,latitude,longitude,home_delivery,radius_km,hours_json,pickup_enabled,shipping_cents,free_shipping_cents,minimum_order_cents,lead_hours,payment_json,exceptions_json,contact_phone,contact_email,contact_whatsapp,directory_category,directory_locality)
    SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,COALESCE(?,'[]'),?,?,?,?,? WHERE EXISTS (
      SELECT 1 FROM merchant_account_sessions a JOIN store_memberships m ON m.google_subject=a.google_subject
      WHERE m.store_slug=? AND m.access_role='owner' AND a.token_hash=? AND a.idle>? AND a.absolute>?
      AND (m.store_slug<>'noctiva' OR NOT EXISTS(SELECT 1 FROM noctiva_revoked_merchant_sessions r WHERE r.token_hash=a.token_hash))
    ) AND ?<=COALESCE((SELECT max_km FROM platform_delivery_policy WHERE id=1),?) ON CONFLICT(store_slug) DO UPDATE SET address=excluded.address,latitude=excluded.latitude,longitude=excluded.longitude,
    home_delivery=excluded.home_delivery,radius_km=excluded.radius_km,hours_json=excluded.hours_json,pickup_enabled=excluded.pickup_enabled,
    shipping_cents=excluded.shipping_cents,free_shipping_cents=excluded.free_shipping_cents,
    minimum_order_cents=excluded.minimum_order_cents,lead_hours=excluded.lead_hours,
    payment_json=COALESCE(excluded.payment_json,store_operating_settings.payment_json),
    exceptions_json=COALESCE(?,store_operating_settings.exceptions_json),
    contact_phone=COALESCE(?,store_operating_settings.contact_phone),contact_email=COALESCE(?,store_operating_settings.contact_email),
    contact_whatsapp=COALESCE(?,store_operating_settings.contact_whatsapp),
    directory_category=COALESCE(excluded.directory_category,store_operating_settings.directory_category),directory_locality=COALESCE(excluded.directory_locality,store_operating_settings.directory_locality) RETURNING store_slug`,
      )
      .bind(
        slug,
        s.address,
        s.latitude,
        s.longitude,
        s.home_delivery,
        s.radius_km,
        JSON.stringify(s.hours),
        s.pickup_enabled,
        s.shipping_cents,
        s.free_shipping_cents,
        s.minimum_order_cents,
        s.lead_hours,
        s.payment_json,
        s.exceptions_json,
        s.contact_phone,
        s.contact_email,
        s.contact_whatsapp,
        s.directory_category ?? null,
        s.directory_locality ?? null,
        slug,
        tokenHash,
        now,
        now,
        s.radius_km,
        DELIVERY_RADIUS_CEILING,
        s.exceptions_json,
        contactProvided ? s.contact_phone : null,
        contactProvided ? s.contact_email : null,
        contactProvided ? s.contact_whatsapp : null,
      )
      .first<{ store_slug: string }>()) !== null
  );
}

export const mapsBrowserKey = (key: string | undefined) =>
  /^[a-zA-Z0-9_-]{20,128}$/.test(key?.trim() ?? '') ? key!.trim() : null;
export function storeSettingsForm(
  base: string,
  data: Settings,
  mapEnabled: boolean,
  feedback?: Feedback,
  aside?: {
    pointCount: number;
    tools: string;
    name: string;
    now: number;
    appearance: { appearance: Appearance; revision: number };
    team?: TeamView;
    categories: { name: string; products: number }[];
    translation: { enabled: number; source_language: string } | null;
    translationConfigured: boolean;
  },
  shared?: { template: string; color: string; review: string },
  radiusLimit = DELIVERY_RADIUS_CEILING,
  services?: ServiceSettings | null,
  icon?: string | null,
  cartIconSaved = false,
): string {
  const { address, latitude, longitude, home_delivery: enabled, hours } = data;
  const iconChoice = cartIconChoices(storeCartIcon(base.split('/').at(-1) ?? '', icon));
  const iconForm = cartIconSettingsForm(base);
  const serviceCards = serviceSettingsCards(base, services);
  const otherMethods = otherDeliveryConfigured(services);
  const tableActive =
    services?.order_mode !== 'catalog' &&
    !!services?.table_orders_enabled &&
    !!services.tables.length;
  const takeawayActive =
    services?.order_mode !== 'catalog' && !!services?.takeaway_enabled && !!services.counter;
  const radius = Math.min(data.radius_km, radiusLimit);
  const mapQuery =
    latitude !== null && longitude !== null ? latitude + ',' + longitude : address.trim();
  const googleHref =
    'https://www.google.com/maps/search/?' +
    new URLSearchParams({ api: '1', query: mapQuery || 'Reus' });
  const notice = feedback
    ? 'error' in feedback
      ? `<p id="settings-server-error" class="notice error" role="alert" tabindex="-1">${escape(feedback.error)}</p>`
      : '<p class="notice success" role="status" data-notice-query="guardado">Ajustes guardados.</p>'
    : '';
  const focusField =
    feedback && 'error' in feedback && feedback.field
      ? ` data-settings-error-field="${escape(feedback.field.name)}" data-settings-error-index="${feedback.field.index ?? 0}"`
      : '';
  const directoryFields = `<div class="store-directory-fields"><label><span data-i18n="Categoría pública">Categoría pública</span> <select name="directory_category">${categoryOptions(categoryOf(base.split('/').pop() ?? '', data.directory_category ?? null, shared?.template))}</select></label><label><span data-i18n="Ciudad o CP público">Ciudad o CP público</span> <input data-i18n-placeholder="Ciudad y código postal" name="directory_locality" maxlength="100" value="${escape(data.directory_locality ?? (aside ? 'Reus' : ''))}" placeholder="Ciudad y código postal"></label></div>`;
  const addressField = `<label class="store-address">Dirección <input type="text" name="address" maxlength="240" autocomplete="street-address" value="${escape(address)}" placeholder="Calle, número, código postal y localidad"></label>`;
  const radiusField = `<div class="store-radius${aside ? ' store-radius-editable' : ''}"><label for="store-radius">Radio de reparto</label>
        ${aside ? `<span class="store-radius-value"><input type="number" data-radius-number min="1" max="${radiusLimit}" step="1" required inputmode="numeric" aria-label="Kilómetros de reparto" aria-describedby="store-radius-error" value="${radius}"><span aria-hidden="true">km</span></span>` : ''}
        <output for="store-radius"${aside ? ' class="sr-only"' : ''}>${radius} km</output>
        <input id="store-radius" name="radius_km" type="range" min="1" max="${radiusLimit}" step="1" value="${radius}">
        ${aside ? `<small id="store-radius-error" class="settings-error" data-radius-error hidden>Introduce entre 1 y ${radiusLimit} km, sin decimales.</small>` : ''}
      </div>`;
  const mapField = `<div class="store-map-tools">
      ${mapEnabled ? '<button type="button" data-load-store-map' + (aside ? ' hidden' : '') + '>Cargar Google Maps</button><small>Toca el mapa para situar la tienda.</small>' : '<small>El mapa interactivo aún no está configurado. Puedes indicar las coordenadas manualmente.</small>'}
      <a data-store-map-link href="${escape(googleHref)}" target="_blank" rel="noopener noreferrer">Abrir en Google Maps</a>
    </div>
    <div class="store-map-stage">
      <figure class="store-map-schematic" data-map-schematic>
        <svg viewBox="0 0 300 180" role="img" aria-label="Esquema de cobertura sin mapa de calles">
          <path d="M0 30H300M0 60H300M0 90H300M0 120H300M0 150H300M30 0V180M60 0V180M90 0V180M120 0V180M150 0V180M180 0V180M210 0V180M240 0V180M270 0V180" class="store-map-grid"/>
          <circle class="store-map-radius" cx="150" cy="90" r="${Math.min(83, Math.max(3, radius * 2.6))}"/><circle class="store-map-point" cx="150" cy="90" r="5"/>
        </svg><figcaption>Esquema del radio · vista orientativa sin calles</figcaption>
      </figure>
    </div>
    ${mapEnabled ? '<p class="store-map-feedback" data-store-map-feedback role="status" data-inline-only></p>' : ''}`;
  const coordinatesDraft = feedback && 'error' in feedback ? feedback.coordinatesDraft : undefined;
  const coordinateFields = `<div class="store-coordinates">
      <label>Latitud <input type="text" inputmode="decimal" maxlength="14" name="latitude" value="${escape(coordinatesDraft?.latitude ?? String(latitude ?? ''))}" placeholder="41,1498"></label>
      <label>Longitud <input type="text" inputmode="decimal" maxlength="14" name="longitude" value="${escape(coordinatesDraft?.longitude ?? String(longitude ?? ''))}" placeholder="1,1055"></label>
    </div>`;

  if (aside) {
    const failed = feedback && 'error' in feedback ? feedback : undefined;
    const draft = failed?.draft;
    const exceptions = failed?.exceptionDraft ?? readExceptions(data.exceptions_json);
    const hoursInfo = describeHours(hours, exceptions, aside.now);
    const paymentLabel = readPayments(data.payment_json)
      .map((method) => paymentName(method.id))
      .join(' · ');
    const smallBadge = (hook: string, content: string) =>
      '<span class="settings-method-count" ' + hook + '>' + escape(content) + '</span>';
    const field = (
      key: (typeof moneyNames)[number],
      label: string,
      help: string,
      cents: number | null,
    ) => `<label class="settings-cost">
      <strong>${label}</strong><small>${help}</small><span><input name="${key}" inputmode="decimal" maxlength="8" value="${escape(draft?.[key] ?? (cents === null ? '' : (cents / 100).toFixed(2).replace('.', ',')))}" aria-describedby="hint-${key}"> €</span>
      <small id="hint-${key}" data-delivery-error hidden></small></label>`;
    const card = (
      icon: string,
      title: string,
      description: string,
      control: string,
      state: string,
      attrs = '',
    ) => `<label class="settings-method" ${attrs}>
      ${control}<span class="settings-method-icon" aria-hidden="true">${icon}</span><strong data-i18n="${escape(title)}">${title}</strong>
      <small data-i18n="${escape(description)}">${description}</small><span class="settings-state" data-i18n="${escape(state)}">${state}</span></label>`;
    const methodCount =
      enabled + Number(data.pickup_enabled && aside.pointCount > 0) + otherMethods;
    const pickupNeedsSetup = data.pickup_enabled && aside.pointCount === 0;
    const slug = base.split('/').pop() ?? '';
    const pickupState = data.pickup_enabled
      ? aside.pointCount
        ? 'Activo'
        : 'Falta configurar'
      : 'Desactivado';
    const deliveryState = enabled ? 'Activo' : 'Desactivado';
    const publicListing = `<section class="settings-subcard settings-public-listing"><h3 data-i18n="Ficha pública">Ficha pública</h3>${directoryFields}</section>`;
    const deliveryConfiguration = `<details class="settings-delivery-config" data-delivery-config${enabled ? ' open' : ''}><summary data-i18n="Configurar reparto a domicilio">Configurar reparto a domicilio</summary>
      <div class="settings-location"><div>${addressField.replace('Dirección <input', '<strong>Dirección de la tienda</strong><small>Centro logístico y de reparto</small> <input aria-label="Dirección"')}
      <small>La dirección se usa como centro del reparto aunque no haya recogida en tienda. No se muestra al cliente.</small>
      <details class="settings-coordinates-extra"${!mapEnabled ? ' open' : ''}><summary data-i18n="Avanzado: coordenadas">Avanzado: coordenadas</summary>${coordinateFields}</details>${radiusField}
      </div><div class="settings-map">${mapField}<button type="button" class="settings-find" data-map-find hidden>Buscar dirección</button></div></div>
      <div class="settings-costs">${field('shipping_cents', 'Gastos de envío', 'Por pedido a domicilio', data.shipping_cents)}
      ${field('free_shipping_cents', 'Envío gratis desde', 'Vacío o 0: no se ofrece', data.free_shipping_cents)}
      ${field('minimum_order_cents', 'Pedido mínimo', 'Importe mínimo por pedido', data.minimum_order_cents)}
      <label class="settings-cost"><strong>Antelación mínima</strong><small>Antes de la entrega</small><select name="lead_hours">${leads.map((hour) => `<option value="${hour}"${hour === data.lead_hours ? ' selected' : ''}>${hour === 0 ? 'Sin mínimo' : hour + ' h'}</option>`).join('')}</select></label></div></details>`;
    const section = (
      n: number,
      title: string,
      help: string,
      content: string,
      open = false,
      meta = '',
    ) => `<details class="settings-fold" data-settings-fold="${n}" name="noctiva-settings"${open ? ' open' : ''}>
      <summary aria-expanded="${open}" aria-controls="settings-fold-${n}"><span class="settings-number">${n}</span>
      <span><strong data-i18n="${escape(title)}">${title}</strong><small data-i18n="${escape(help)}">${help}</small></span>${meta}<span class="settings-chevron" aria-hidden="true"><svg viewBox="0 0 20 20" fill="none" focusable="false"><path d="M3 7l7 7 7-7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span></summary>
      <div id="settings-fold-${n}" class="settings-fold-inner">${content}</div></details>`;
    const categoryCount = aside.categories.length;
    const categoryUnit = categoryCount === 1 ? 'categoría' : 'categorías';
    const translationState = aside.translation?.enabled
      ? aside.translationConfigured
        ? 'Autorizada'
        : 'Pendiente del servicio'
      : 'Desactivada';
    const originalNames: Record<string, string> = {
      es: 'Español',
      ca: 'Català',
      en: 'English',
      fr: 'Français',
      de: 'Deutsch',
      nl: 'Nederlands',
    };
    const source = originalNames[aside.translation?.source_language ?? 'es'] ?? 'Español';
    const categoryLabels = aside.categories
      .slice(0, 8)
      .map(
        ({ name, products }) =>
          `<li><strong>${escape(name)}</strong><small>${products} <span data-i18n="${products === 1 ? 'producto asignado' : 'productos asignados'}">${products === 1 ? 'producto asignado' : 'productos asignados'}</span></small></li>`,
      )
      .join('');
    const catalogSettings = `<section class="settings-subcard" aria-labelledby="catalog-categories-heading"><header><h3 id="catalog-categories-heading" data-i18n="Categorías de productos">Categorías de productos</h3><span class="settings-subcard-meta">${categoryCount} <span data-i18n="${categoryUnit}">${categoryUnit}</span></span></header>${categoryLabels ? `<ul class="settings-catalog-categories">${categoryLabels}</ul>` : '<p data-i18n="Sin categorías">Sin categorías</p>'}
      <a class="settings-action-link" href="${escape(base)}/categorias-productos" data-i18n="Gestionar categorías">Gestionar categorías</a></section>
      <section class="settings-subcard" aria-labelledby="catalog-languages-heading"><header><h3 id="catalog-languages-heading" data-i18n="Idiomas de la carta">Idiomas de la carta</h3><span class="settings-subcard-meta" data-i18n="${translationState}">${translationState}</span></header><p><span data-i18n="Idioma original">Idioma original</span>: <strong>${source}</strong></p><p data-i18n="Configura el idioma original y revisa la traducción automática de la carta.">Configura el idioma original y revisa la traducción automática de la carta.</p><a class="settings-action-link" href="${escape(base)}/traducciones" data-i18n="Traducción automática">Traducción automática</a></section>
      <a class="settings-action-link" href="${escape(base.replace('/tiendas/', '/comprar/'))}" data-i18n="Ver carta como cliente">Ver carta como cliente</a>`;
    const openHours = hoursInfo.weekly;
    const money = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
    const euro = (cents: number) => money.format(cents / 100);
    return `<section class="merchant-settings store-operating noctiva-settings" aria-label="Ubicación, reparto y horario">
      <form method="post" action="${escape(base + '/ajustes')}" data-store-settings${focusField} data-noctiva-settings data-pickup-count="${aside.pointCount}" data-other-method-count="${otherMethods}" data-settings-today="${hoursInfo.today}">
        <div class="settings-main">${notice}${section(
          1,
          'Pedidos y entrega',
          'Elige cómo pueden recibir sus pedidos tus clientes.',
          `
          <div class="settings-methods settings-delivery-methods">
            <div class="settings-method" data-method-pickup${data.pickup_enabled && aside.pointCount ? ' data-active' : ''}${pickupNeedsSetup ? ' data-needs-setup' : ''}><label class="settings-method-label">
              <input type="checkbox" data-pickup-toggle aria-label="Puntos concertados"${data.pickup_enabled ? ' checked' : ''} hidden>
              <select name="pickup_enabled" aria-label="Puntos concertados"><option value="1"${data.pickup_enabled ? ' selected' : ''}>Activados</option><option value="0"${!data.pickup_enabled ? ' selected' : ''}>Desactivados</option></select>
              <span class="settings-method-icon" aria-hidden="true">⌖</span><strong data-i18n="Puntos concertados">Puntos concertados</strong>
              <small data-i18n="Recogida en puntos de entrega acordados contigo.">Recogida en puntos de entrega acordados contigo.</small>
              <span class="settings-state" data-i18n="${pickupState}">${pickupState}</span>
            </label><div class="settings-point-actions" data-pickup-config${data.pickup_enabled ? '' : ' hidden'}><p><strong>${aside.pointCount}</strong> <span data-i18n="${aside.pointCount === 1 ? 'punto activo' : 'puntos activos'}">${aside.pointCount === 1 ? 'punto activo' : 'puntos activos'}</span></p><a class="settings-action-link" href="${escape(merchantPointsUrl(slug))}" data-i18n="Ver puntos">Ver puntos</a><a class="settings-action-link settings-create-point" href="${escape(merchantNewPointUrl(slug))}" data-i18n="Crear punto">Crear punto</a></div></div>
            ${takeawayActive ? '' : card('▤', 'Recogida en tienda física', 'NOCTIVA es online. No ofrecemos venta ni recogida en tienda.', '<input type="checkbox" aria-label="Recogida en tienda física" disabled>', 'No disponible', 'data-method-disabled')}
            ${card('⌂', 'Entrega a domicilio', 'Llevamos tu pedido a casa en Reus dentro del radio configurado.', `<input type="checkbox" name="home_delivery" value="1" aria-label="Reparto a domicilio"${enabled ? ' checked' : ''}>`, deliveryState, 'data-method-home')}
          </div>
          <p data-delivery-method-error class="settings-error" role="alert" hidden>Deja activado al menos un método de entrega.</p>
          ${serviceCards}
          ${deliveryConfiguration}
          <section class="settings-subcard" aria-labelledby="settings-order-mode-heading"><h3 id="settings-order-mode-heading" data-i18n="Modalidad de pedidos">Modalidad de pedidos</h3><p data-i18n="Configura cómo pueden hacer pedidos tus clientes.">Configura cómo pueden hacer pedidos tus clientes.</p>${orderModeLink(base)}</section>
        `,
          !cartIconSaved &&
            !failed?.paymentDraft &&
            !failed?.exceptionDraft &&
            !Object.keys(failed?.contactErrors ?? {}).length,
          '<span class="settings-method-count" data-method-count>' +
            (pickupNeedsSetup
              ? '<span data-i18n="Falta configurar">Falta configurar</span>'
              : `${methodCount} <span data-i18n="${methodCount === 1 ? 'método activo' : 'métodos activos'}">${methodCount === 1 ? 'método activo' : 'métodos activos'}</span>`) +
            '</span>',
        )}
        ${section(
          2,
          'Contacto y equipo',
          'Cómo pueden contactarte y quién puede gestionar tu tienda.',
          renderContact(data, failed?.contactErrors, true) +
            (aside.team ? renderTeam(aside.team, aside.now) : ''),
          !!Object.keys(failed?.contactErrors ?? {}).length,
          renderContactTeamSummary(data, aside.team),
        )}
        ${section(3, 'Métodos de pago', 'Cómo pueden pagarte al hacer el pedido.', renderPayments(data.payment_json, failed?.paymentDraft), !!failed?.paymentDraft, smallBadge('data-payment-heading', paymentLabel || 'Sin configurar'))}
        ${section(4, 'Horario semanal', 'Horario de atención de la tienda.', renderStoreHours(hours, true, true) + renderExceptions(exceptions, true), !!failed?.exceptionDraft && !failed?.paymentDraft, smallBadge('data-hours-heading', hoursInfo.weekly || 'Sin horario abierto'))}
        ${section(5, 'Apariencia de la tienda', 'Cómo se ve tu tienda para el cliente.', publicListing + `<section class="settings-subcard"><h3 data-i18n="Diseño de la tienda">Diseño de la tienda</h3><a class="settings-action-link" href="${escape(base)}/diseno" data-i18n="Abrir editor de diseño">Abrir editor de diseño</a></section>` + iconChoice + renderAppearance(aside.appearance.appearance, aside.appearance.revision), cartIconSaved, smallBadge('data-appearance-heading', appearanceSummary(aside.appearance.appearance)))}
        ${section(6, 'Carta y catálogo', 'Categorías e idiomas de la carta.', catalogSettings, false, `<span class="settings-method-count settings-catalog-meta">${categoryCount} <span data-i18n="${categoryUnit}">${categoryUnit}</span> · <span data-i18n="${translationState}">${translationState}</span></span>`)}</div>
        <aside class="settings-aside" aria-label="Resumen y avisos">
          <section class="settings-preview" aria-labelledby="settings-preview-title">
            <header><div><h3 id="settings-preview-title">Resumen para el cliente</h3><small>Así lo verá el cliente en tu tienda</small></div><span class="settings-preview-badge">Vista previa</span></header>
            <div class="settings-preview-cover" data-appearance-cover><img data-appearance-summary-image alt="" src="/tiendas/noctiva/noche.webp"><strong>${escape(aside.appearance.appearance.name)}</strong><span>${escape(aside.appearance.appearance.tagline)}</span></div>
            <ul><li data-summary-home${enabled ? '' : ' hidden'}><strong>Entrega a domicilio en Reus</strong><small data-preview-delivery>Radio de ${radius} km · ${euro(data.shipping_cents)}${data.free_shipping_cents ? ' · Gratis desde ' + euro(data.free_shipping_cents) : ''}</small></li>
            <li data-summary-pickup${data.pickup_enabled && aside.pointCount ? '' : ' hidden'}><strong>Puntos concertados</strong><small>Elige tu punto al pagar.</small></li>
            ${tableActive ? `<li><strong>${serviceLabel('table')}</strong><small>${serviceLabel('tableCount')} ${services?.tables.length}</small></li>` : ''}${takeawayActive ? `<li><strong>${serviceLabel('takeaway')}</strong><small>${escape(services?.counter?.name ?? services?.counter?.code ?? '')}</small></li>` : '<li><strong>Sin recogida en tienda</strong><small>No hay recogida en una tienda física.</small></li>'}
            <li><strong>Horario</strong><small data-preview-hours>${escape(openHours || 'Cerrado toda la semana')}</small><small data-preview-exception${hoursInfo.exception ? '' : ' hidden'}>${hoursInfo.exception ? escape((hoursInfo.exception.closed ? 'Hoy: cerrado' : 'Hoy: horario especial ' + rangeLabel(hoursInfo.exception)) + (hoursInfo.exception.note ? ' · ' + hoursInfo.exception.note : '')) : ''}</small></li></ul>
            <ul data-contact-preview>${(
              [
                ['contact_phone', 'Teléfono'],
                ['contact_email', 'Email'],
                ['contact_whatsapp', 'WhatsApp'],
              ] as const
            )
              .map(
                ([field, label]) =>
                  `<li data-contact-line="${field}"${data[field] ? '' : ' hidden'}><strong>${label}</strong><small>${escape(data[field])}</small></li>`,
              )
              .join('')}</ul>
            <p class="settings-payment-preview" data-preview-payments>${paymentLabel ? escape('Pago: ' + paymentLabel) : 'Pago: sin métodos configurados'}</p>
            <small>Vista previa en vivo. La dirección interna no aparece en la ficha.</small>
          </section>
          <section class="merchant-settings settings-alerts" aria-label="Ajustes de avisos"><h3>Avisos de pedidos</h3>${aside.tools}</section>
          <button class="store-settings-save" type="submit">Guardar ajustes</button><small data-settings-dirty hidden>Cambios sin guardar</small>
        </aside>
      </form>${iconForm}</section>`;
  }
  if (shared) {
    const block = (n: number, title: string, contents: string) =>
      `<details class="settings-fold" name="shared-shop-settings"${(cartIconSaved ? n === 5 : n === 1) ? ' open' : ''}><summary><strong>${n}. ${title}</strong></summary><div class="settings-fold-inner">${contents}</div></details>`;
    return `<section class="merchant-settings store-operating" aria-label="Ajustes de la tienda">
      <form method="post" action="${escape(base + '/ajustes')}" data-store-settings${focusField}>${notice}
      ${block(1, 'Cómo entregas', directoryFields + addressField + `<label class="store-delivery-switch"><input type="checkbox" name="home_delivery" value="1"${enabled ? ' checked' : ''}> Reparto a domicilio</label>` + coordinateFields + radiusField + mapField + serviceCards)}
      ${block(2, 'Contacto y equipo', renderContact(data, feedback && 'error' in feedback ? feedback.contactErrors : undefined))}
      ${block(3, 'Métodos de pago', '<p>Las preferencias importadas no activan métodos de pago ni cobros.</p>')}
      ${block(4, 'Horario semanal', renderStoreHours(hours, true))}
      ${block(5, 'Apariencia de la tienda', `<p>Plantilla: ${escape(shared.template === 'noctiva' ? 'NOCTIVA' : shared.template === 'brasa' ? 'Brasa & Barrio' : (categoryProfile(data.directory_category)?.label ?? 'General'))} · ${escape(shared.color)}</p><a href="${escape(base.replace('/tiendas/', '/comprar/'))}">Ver como cliente</a>` + iconChoice)}
      ${shared.review}<button type="submit" class="store-settings-save">Guardar ajustes</button></form>${iconForm}</section>`;
  }
  return `<section class="merchant-settings store-operating" aria-labelledby="operating-heading">
  <h2 id="operating-heading">Ubicación, reparto y horario</h2>
  <form method="post" action="${escape(base + '/ajustes')}" data-store-settings${focusField}>${notice}
    ${directoryFields}${addressField}
    <div class="store-location-options">
      <label class="store-delivery-switch"><input type="checkbox" name="home_delivery" value="1"${enabled ? ' checked' : ''}> Reparto a domicilio</label>
      ${radiusField}
    </div>
    ${mapField}
    ${coordinateFields}
    ${serviceCards}
    ${renderStoreHours(hours)}
    <details class="settings-fold"${cartIconSaved ? ' open' : ''}><summary data-i18n="Apariencia de la tienda">Apariencia de la tienda</summary><div class="settings-fold-inner">${iconChoice}</div></details>
    <button class="store-settings-save" type="submit">Guardar ajustes</button>
  </form>${iconForm}</section>`;
}
export const settingsCss =
  `
.settings-cart-icons .cart-icon-options{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,100px),1fr));gap:.5rem;padding:.5rem;border:1px solid var(--line);border-radius:8px}
.settings-cart-icons .cart-icon-options label{position:relative;display:grid;place-items:center;gap:.35rem;min-height:84px;padding:.5rem .3rem;border:1px solid var(--line);border-radius:8px;cursor:pointer;text-align:center;font-size:.82rem}
.settings-cart-icons .cart-icon-options label:has(input:checked){outline:2px solid currentColor;outline-offset:-2px;background:var(--soft)}
.settings-cart-icons .cart-icon-options label:has(input:focus-visible){outline:3px solid var(--accent);outline-offset:2px}
.settings-cart-icons .cart-icon-options input[type=radio]{position:absolute;inset:.3rem auto auto .3rem;width:16px;min-height:16px;height:16px;accent-color:var(--accent);margin:0;padding:0}
.settings-cart-icons .client-cart-icon{width:38px;height:38px;color:inherit}
.settings-cart-icons button{margin-top:.65rem}

.store-operating{margin-block:14px;padding:clamp(12px,2.4vw,25px);border:1px solid var(--line,#d5ddd6);border-radius:16px;background:var(--surface,#fff)}
.store-operating h2{margin:0 0 .65rem}
.store-operating [data-store-settings]{display:grid;gap:12px}
.store-operating label{display:grid;gap:4px}
.store-operating :is(input:not([type=checkbox],[type=range]),select){width:100%;max-width:none;min-height:44px;background:var(--surface,#fff);color:var(--ink,#172321);border:1px solid var(--line,#b8c5bb);border-radius:8px;padding:.32rem .55rem;font:inherit}
.store-operating :is(fieldset,figure){margin:0;min-width:0}
.store-operating input[type=checkbox]{height:1.2rem;width:1.2rem;accent-color:var(--accent,#155a48)}
.store-operating .store-delivery-switch{display:flex;align-items:center;gap:8px;min-height:44px}
.store-operating .store-radius{display:grid;grid-template-columns:1fr auto;gap:6px;max-width:32rem}
.store-operating .store-radius input,.store-operating .store-radius small{grid-column:1/-1}
.store-operating .store-radius input{width:100%;accent-color:var(--accent,#155a48)}
.store-operating form:not(:has([name=home_delivery]:checked)) :is(.store-radius,.store-map-radius){display:none}
.store-operating .store-map-tools{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.store-operating .store-map-tools small{flex:1;min-width:min(100%,14rem)}
.store-map-stage :is(iframe,svg){display:block;width:100%;height:clamp(220px,32vw,370px);border:1px solid var(--line,#b8c5bb);border-radius:12px}
.store-map-stage{position:relative}
@media(min-width:800px){
  .store-operating .store-map-stage{width:50%}
  .store-operating .store-map-stage :is(iframe,svg){height:clamp(220px,19vw,270px)}
}
.store-map-stage iframe[data-map-loading]{position:absolute;inset:0 auto auto 0;visibility:hidden;pointer-events:none}
.store-map-feedback{min-block-size:1.4em;margin:-.35rem 0 0;font-size:.86rem;color:var(--muted,#526157)}
.store-map-schematic svg{background:var(--soft,#edf5ef)}
.store-map-grid{fill:none;stroke:var(--muted,#526157);opacity:.28;stroke-width:.7}
.store-map-radius{fill:#4a89e743;stroke:#2776cd;stroke-width:1.25}
.store-map-point{fill:var(--accent,#155a48);stroke:var(--surface,#fff);stroke-width:1.5}
.store-map-schematic figcaption{font-size:.82rem;padding:.3rem 0;color:var(--muted,#526157)}
.store-coordinates{display:grid;grid-template-columns:repeat(2,minmax(0,10rem));gap:8px}
.store-hours{border:1px solid var(--line,#b8c5bb);border-radius:12px;padding:8px 12px}
.store-hours p{margin:0 0 8px;font-size:.86rem}
.store-hours [hidden]{display:none!important}
.store-hours-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px}
.store-hours-day{border:0;border-top:1px solid var(--line,#b8c5bb);padding:6px 0}
.store-hours-day legend{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.store-hours-head{display:grid;grid-template-columns:7rem 7rem minmax(0,1fr);align-items:center;gap:8px}
.store-hours-day-name{font-weight:650}
.store-operating .store-hours-switch{display:inline-flex;align-items:center;gap:6px;min-height:44px}
.store-operating .store-hours-switch input{appearance:none;box-sizing:border-box;position:relative;flex:none;width:2.25rem;height:1.3rem;margin:0;border-radius:20px;border:1px solid currentColor;background:var(--surface,#fff);color:var(--ink,#172321)}
.store-hours-switch input::before{content:'';position:absolute;inset:.19rem auto .19rem .19rem;aspect-ratio:1;border-radius:50%;background:currentColor}
.store-hours-switch input:checked{background:var(--accent,#155a48);color:#fff;border-color:var(--accent,#155a48)}
.store-hours-switch input:checked::before{left:auto;right:.19rem}
.store-hours-summary,.store-hours-tools [role=status]{font-size:.875rem}
.store-hours-ranges{display:flex;align-items:end;gap:8px;flex-wrap:wrap}
.store-hours-slot{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;min-width:0}
.store-hours-day:has(option[value=closed]:checked) .store-hours-ranges{display:none}
.store-hours-ranges button,.store-hours-tools button{min-height:44px}
.store-settings-save{justify-self:start}
@media(max-width:680px){
  .store-hours-head{grid-template-columns:minmax(0,1fr) auto;gap:4px 8px}
  .store-hours-summary{grid-column:1/-1}
  .store-hours-ranges{display:grid;grid-template-columns:minmax(0,1fr)}
  .store-hours-slot{grid-template-columns:repeat(2,minmax(0,1fr))}
  .store-hours-ranges button{justify-self:start}
  .store-coordinates{grid-template-columns:repeat(2,minmax(0,1fr))}
}

.noctiva-settings{margin-inline:auto;max-width:85rem;border:0;background:#1b1226;color:#fff4ea;padding:clamp(10px,2vw,24px);--settings-paper:#f4e3cd;--settings-ink:#2b1d3a;--settings-sage:#5f8f5a;--settings-line:#d8bfa5}
.noctiva-settings [data-store-settings]{display:grid;grid-template-columns:minmax(0,2.4fr) minmax(16rem,1fr);align-items:start;gap:14px}
.settings-title h2{color:#fff3e5;font:700 clamp(1.7rem,3vw,2.4rem)/1.12 Georgia,serif}
.settings-title p{color:#ddc8e3;margin:.25rem 0 1rem}
.settings-main,.settings-aside{display:grid;gap:10px;min-width:0}
.settings-aside{position:sticky;top:12px}
.settings-fold,.settings-preview{background:var(--settings-paper);color:var(--settings-ink);border:1px solid var(--settings-line);border-radius:16px;min-width:0}
.service-settings-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-block:8px}.service-settings-card{margin:0;min-width:0;align-content:start}.service-settings-card p{overflow-wrap:anywhere}.service-settings-state{border-radius:14px;padding:3px 8px;font-size:.78rem;color:#2b1d3a;background:#ded4cd}.service-settings-state[data-state=active]{background:#d7e4d0;color:#315b38}.service-settings-state[data-state=setup]{background:#f3d9a5;color:#654018}.service-settings-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.service-settings-actions a{margin:0}.service-mode-config .service-settings-actions{margin-block:8px}.service-mode-config>a{display:inline-block;margin:5px 12px 5px 0}.service-config-form{display:grid;gap:8px;min-width:0}.service-config-form label{display:grid;gap:4px;min-width:0}.service-config-form select{min-width:0;max-width:100%;width:100%;min-height:44px}.service-config-form button{justify-self:start;min-height:44px}.service-mode-config{scroll-margin-top:12px}.service-mode-config h3{margin-top:0}
@media(max-width:680px){.service-settings-cards{grid-template-columns:minmax(0,1fr)}.service-settings-actions a{flex:1 1 8rem}}
.settings-directory-extra{margin-top:8px}.settings-directory-extra>summary{min-height:44px;font-size:.85rem;padding:6px;list-style:revert;display:list-item;align-content:center}
.settings-fold>summary{display:flex;align-items:center;gap:10px;padding:12px;min-height:48px;cursor:pointer;list-style:none}
.settings-fold>summary::-webkit-details-marker{display:none}
.settings-fold>summary>span:nth-child(2){min-width:0;overflow-wrap:anywhere}
.settings-fold>summary>.settings-method-count{min-width:0;overflow-wrap:anywhere}
.settings-fold summary:focus-visible,.noctiva-settings :is(button,input,select,a):focus-visible{outline:2px solid #8658a1;outline-offset:3px}
.settings-fold summary strong,.settings-preview h3{display:block;font:700 1.17rem/1.2 Georgia,serif}
.settings-fold summary small,.settings-preview small,.settings-note,.settings-cost small,.settings-location small{display:block;font-size:.81rem;line-height:1.35;color:#5a455d}
.settings-number,.settings-chevron{display:grid;place-items:center;flex:none;width:29px;height:29px;border-radius:50%}
.settings-number{background:#402044;color:#fff5e8}.settings-chevron{margin-left:auto;background:#eddbc3;color:#402044;transition:rotate 1s ease}
.settings-chevron svg{display:block;width:20px;height:20px}
.settings-fold[open] .settings-chevron{rotate:180deg}
.settings-method-count{margin-left:auto;color:#35603e;font-size:.8rem;text-align:right}
.settings-method-count+.settings-chevron{margin-left:0}
.settings-fold::details-content{content-visibility:hidden;block-size:0;opacity:0;overflow:clip;transition:content-visibility 1s allow-discrete,block-size 1s ease,opacity 1s ease}
.settings-fold[open]::details-content{content-visibility:visible;block-size:auto;opacity:1}
@supports(interpolate-size:allow-keywords){.settings-fold{interpolate-size:allow-keywords}}
.settings-fold-inner{padding:0 12px 12px;min-width:0}
.settings-subcard{display:grid;gap:8px;margin-block:10px;padding:12px;border:1px solid var(--settings-line);border-radius:12px;background:var(--settings-paper);color:var(--settings-ink)}
.settings-subcard header{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.settings-subcard h3,.settings-subcard p{margin:0;line-height:1.35}
.settings-subcard-meta,.settings-catalog-meta{color:#35603e;font-size:.8rem;overflow-wrap:anywhere}
.settings-catalog-categories{list-style:none;padding:0;margin:0}
.settings-catalog-categories li{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--settings-line)}
.settings-catalog-categories li strong{min-width:0;overflow-wrap:anywhere}
.settings-catalog-categories li small{flex:none}
.settings-action-link,.settings-subcard>a{display:flex;align-items:center;justify-content:center;min-height:44px;padding:8px 12px;border:1px solid #6f8d68;border-radius:10px;font-weight:650;color:#315b38;text-decoration:none;text-align:center;background:#e6eadb}
.settings-action-link:hover,.settings-subcard>a:hover{background:#d7e2cc}
@media(max-width:580px){
  .noctiva-settings [data-settings-fold="6"]>summary{display:grid;grid-template-columns:29px minmax(0,1fr) 29px;grid-template-areas:"number main chevron" "number meta chevron";gap:3px 8px;align-items:center}
  .noctiva-settings [data-settings-fold="6"]>summary>.settings-number{grid-area:number}
  .noctiva-settings [data-settings-fold="6"]>summary>span:nth-child(2){grid-area:main;min-width:0}
  .noctiva-settings [data-settings-fold="6"]>summary>.settings-catalog-meta{grid-area:meta;max-width:none;margin:0;text-align:left;overflow-wrap:normal}
  .noctiva-settings [data-settings-fold="6"]>summary>.settings-chevron{grid-area:chevron}
  .settings-catalog-categories li{display:grid;grid-template-columns:minmax(0,1fr);gap:3px}
  .settings-catalog-categories li strong{overflow-wrap:break-word}
}
@media(max-width:450px){body.commerce-ui.merchant-ui .client-top-inner .language-picker>span{display:none}body.commerce-ui.merchant-ui .client-top-inner .language-picker select{max-width:82px}}

.settings-methods{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.settings-methods:not(.settings-payment-methods){grid-auto-rows:1fr;align-items:stretch}
.noctiva-settings .settings-methods:not(.settings-payment-methods)>.settings-method{align-self:stretch;margin:0;box-sizing:border-box;min-width:0;-webkit-user-select:none;user-select:none}
.noctiva-settings .settings-methods .settings-method-label{margin:0}
.noctiva-settings .settings-method{position:relative;display:grid;justify-items:center;align-content:center;gap:4px;padding:12px 8px;min-width:0;text-align:center;border:1px solid #c9ab91;border-radius:12px;background:#fff0df;color:var(--settings-ink)}
.settings-method-label{width:100%;justify-items:center}
.settings-method:has(input:checked),.settings-method[data-active]{border-color:#432345;box-shadow:inset 0 0 0 1px #432345}
.settings-method:has(input:checked)::after,.settings-method[data-active]::after{content:'✓';position:absolute;top:8px;right:9px;color:#32603b;font-weight:700}
.settings-method[data-method-disabled]{background:#e8d8c3;border-style:dashed}
.settings-method-icon{display:grid;place-items:center;background:#d6d9bb;border-radius:50%;width:41px;height:41px;font-size:1.45rem;color:var(--settings-ink)}
.settings-method[data-method-pickup] .settings-method-icon{background:#e9bf9f}
.settings-method .settings-state{background:#e5d6c3;border-radius:10px;padding:2px 6px;font-size:.77rem}
.settings-method:has(input:checked) .settings-state,.settings-method[data-active] .settings-state{background:#c9dcbb;color:#243b24}
.settings-method input{position:absolute;left:8px;top:9px;margin:0}
.noctiva-settings .settings-method select{order:5;min-height:36px;width:auto;max-width:100%;font-size:.77rem}
.settings-location{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.08fr);align-items:start;gap:12px;margin:12px 0;background:#faecdc;padding:10px;border-radius:12px}
.noctiva-settings .store-map-stage{width:100%}.noctiva-settings .store-map-stage :is(svg,iframe){height:clamp(180px,23vw,245px)}
.noctiva-settings .store-map-tools{margin-bottom:5px}.noctiva-settings .store-map-feedback{margin:0;color:#563e55;min-height:0}
.noctiva-settings .store-map-grid{stroke:#6f5f69}
.noctiva-settings .store-map-radius{fill:#78996844;stroke:#628254}.noctiva-settings .store-map-point{fill:#432345}
.noctiva-settings .store-map-schematic svg{background:#ecdbc5}.noctiva-settings .store-map-schematic figcaption{color:#5a455d}
.noctiva-settings .store-coordinates{margin-top:8px}.noctiva-settings .store-radius{max-width:none;margin-bottom:12px}.noctiva-settings .settings-location .store-radius{margin:8px 0 0}
.noctiva-settings .store-radius input,.noctiva-settings input[type=checkbox]{accent-color:#527f50}
.noctiva-settings .store-radius-editable{grid-template-columns:max-content minmax(0,1fr);align-items:center;column-gap:.6rem}
.noctiva-settings .store-radius-editable>label{margin:0}
.noctiva-settings .store-radius-value{display:inline-flex;align-items:center;gap:.3rem}
.noctiva-settings .store-radius-value input{width:3.85rem;min-height:44px;margin:0;text-align:center;padding-inline:.35rem}
.noctiva-settings .store-radius-editable>input[type=range]{width:100%;min-width:0;max-width:none;margin-inline:0}
.noctiva-settings .settings-find:not([hidden]){display:block;width:fit-content;margin:.85rem auto 0}
.noctiva-settings :is(input:not([type=checkbox],[type=range]),select){box-sizing:border-box;background:#fff5e8;color:var(--settings-ink);border-color:#bd9d84}
.noctiva-settings .store-hours{border-color:var(--settings-line)}.noctiva-settings .store-hours-day{border-top-color:var(--settings-line)}
.settings-costs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px}
.settings-cost span{display:flex;align-items:center;gap:4px}
.noctiva-settings .settings-costs .settings-cost :is(input,select){justify-self:start;align-self:start;min-width:0;margin-inline:0}
.noctiva-settings .settings-costs .settings-cost input{width:min(6.25rem,calc(100% - 1rem))}
.noctiva-settings .settings-costs .settings-cost select{width:min(7rem,100%)}
.noctiva-settings .settings-costs :is(input[name=shipping_cents],input[name=minimum_order_cents],select[name=lead_hours]){text-align:center;text-align-last:center}
@media (min-width:800px){.noctiva-settings .settings-costs .settings-cost :is(input,select){min-height:40px}}
.settings-error,.settings-cost [data-delivery-error]{color:#8e2239}
.settings-preview{padding:12px}.settings-preview header{display:flex;justify-content:space-between;align-items:start;gap:6px;margin-bottom:8px}
.settings-preview h3,.settings-alerts h3{margin:0}
.settings-preview-badge,.settings-payment-preview{border-radius:8px;padding:5px 8px;background:#e8d2b8;font-size:.77rem}
.settings-preview-cover{min-height:125px;display:grid;align-content:end;gap:2px;border-radius:10px;padding:10px;color:#fff6e9;background:linear-gradient(0deg,#241329ef,#2a183050),url('/tiendas/noctiva/noche.webp') center 38%/cover}
.settings-preview-cover strong{font:700 1.6rem/1.1 Georgia,serif}.settings-preview-cover span{font-size:.86rem}
.settings-preview ul{margin:.5rem 0;padding:0;list-style:none}.settings-preview li{padding:6px 0;border-bottom:1px solid var(--settings-line)}
.settings-preview li strong{font-size:.89rem}.settings-payment-preview{background:#482649;color:#fff5e7;margin:.5rem 0}
.noctiva-settings .settings-alerts{background:#321c41;color:#fff5e7;border:1px solid #694873;padding:12px;border-radius:16px;margin:0}
.noctiva-settings .store-settings-save{justify-self:stretch;background:#436d40;color:#fff;border-color:#436d40;min-height:48px;border-radius:13px;font-weight:700}
.noctiva-settings [hidden]{display:none!important}.noctiva-settings [data-settings-dirty]{color:#f3cb98}
@media(max-width:850px){.noctiva-settings [data-store-settings]{grid-template-columns:minmax(0,1fr)}.settings-aside{position:static}}
@media(max-width:580px){.settings-location,.settings-methods{grid-template-columns:minmax(0,1fr)}.settings-costs{grid-template-columns:repeat(2,minmax(0,1fr))}.settings-method-count{max-width:6ch}.settings-fold summary{padding:9px}}
@media(prefers-reduced-motion:reduce){.settings-fold::details-content,.settings-chevron{transition:none}}


.noctiva-settings .settings-delivery-methods{grid-template-columns:1fr;grid-auto-rows:auto;gap:8px}
.noctiva-settings .settings-delivery-methods>.settings-method,.noctiva-settings .settings-delivery-methods .settings-method-label{display:grid;grid-template-columns:42px minmax(0,1fr) auto 42px;grid-template-areas:"icon title state toggle" "icon desc desc desc";text-align:left;justify-items:start;align-items:center;gap:4px 8px;padding:10px 12px;min-height:60px}
.noctiva-settings .settings-delivery-methods>.settings-method[data-method-pickup]{display:block;padding:0}
.noctiva-settings .settings-delivery-methods .settings-method-icon{grid-area:icon;border-radius:10px;background:#d6d9bb;color:#2b1d3a}
.noctiva-settings .settings-delivery-methods .settings-method strong{grid-area:title;overflow-wrap:anywhere;line-height:1.2}
.noctiva-settings .settings-delivery-methods .settings-method small{grid-area:desc;line-height:1.35;color:#5a455d}
.noctiva-settings .settings-delivery-methods .settings-state{grid-area:state;white-space:normal;line-height:1.25;color:#2b1d3a}
.noctiva-settings .settings-delivery-methods .settings-method input[type=checkbox]{grid-area:toggle;justify-self:end;align-self:start}
.noctiva-settings .settings-delivery-methods .settings-method select{grid-column:2/-1;min-width:0}
/* Retain native checkbox semantics, submission, label activation and focus; only draw a switch. */
.noctiva-settings .settings-methods .settings-method input[type=checkbox]{appearance:none;box-sizing:border-box;position:relative;inset:auto;flex:none;width:42px;height:26px;min-width:42px;min-height:26px;max-width:none;margin:0;padding:0;border-radius:20px;border:1px solid #796c73;background:#d9cec7;color:#fffaf3;cursor:pointer;isolation:isolate}
.noctiva-settings .settings-methods .settings-method input[type=checkbox]::before{content:'';position:absolute;top:3px;left:4px;width:18px;height:18px;box-sizing:border-box;border:1px solid #796c73;border-radius:50%;background:currentColor;pointer-events:none}
.noctiva-settings .settings-methods .settings-method input[type=checkbox]:checked{background:#55784d;border-color:#44623f;color:#fffaf3}
.noctiva-settings .settings-methods .settings-method input[type=checkbox]:checked::before{left:auto;right:4px;border-color:#fffaf3}
.noctiva-settings .settings-methods .settings-method input[type=checkbox]:disabled{border-style:dashed;border-color:#777173;background:repeating-linear-gradient(135deg,#d9d4d0 0 4px,#c7c0bd 4px 8px);color:#756d70;cursor:not-allowed}
.noctiva-settings .settings-methods .settings-method input[type=checkbox]:disabled::before{border-color:#756d70}
.noctiva-settings .settings-methods .settings-method input[type=checkbox]:focus-visible{outline:2px solid var(--n-custom-focus,#8658a1);outline-offset:3px}
@media(forced-colors:active){.noctiva-settings .settings-methods .settings-method input[type=checkbox]{appearance:auto;background:Canvas;border:1px solid ButtonText;color:ButtonText;forced-color-adjust:auto}.noctiva-settings .settings-methods .settings-method input[type=checkbox]::before{content:none}}
.noctiva-settings .settings-delivery-methods .settings-method:has(input:checked)::after,.noctiva-settings .settings-delivery-methods .settings-method[data-active]::after{content:none}
.noctiva-settings .settings-delivery-methods .settings-method[data-needs-setup]{border-color:#a66a2b;box-shadow:none}
.noctiva-settings .settings-delivery-methods .settings-method[data-needs-setup] .settings-state{background:#f3d9a5;color:#654018}
.settings-point-actions{display:grid;grid-template-columns:1fr auto;align-items:center;gap:8px;padding:10px 12px;border-top:1px solid var(--settings-line)}
.settings-point-actions p{margin:0;font-size:.86rem}.settings-point-actions .settings-create-point{grid-column:1/-1;background:#d8e4d0}
.settings-delivery-config,.settings-coordinates-extra{margin-top:10px;border:1px solid var(--settings-line);border-radius:10px;padding:8px;background:var(--n-custom-field,#fff0df);color:var(--settings-ink)}
.settings-delivery-config>summary,.settings-coordinates-extra>summary{cursor:pointer;min-height:40px;line-height:1.3;align-content:center;font-weight:650}
.settings-delivery-config .settings-location{margin-top:4px}
.noctiva-settings [data-settings-fold="1"]>summary>.settings-method-count{max-width:12ch;overflow-wrap:anywhere}
@media(max-width:580px){
  .noctiva-settings [data-settings-fold="1"]>summary{display:grid;grid-template-columns:29px minmax(0,1fr) 29px;grid-template-areas:"number title chevron" "number count chevron";gap:3px 8px;align-items:center}
  .noctiva-settings [data-settings-fold="1"]>summary>.settings-number{grid-area:number}
  .noctiva-settings [data-settings-fold="1"]>summary>span:nth-child(2){grid-area:title;min-width:0}
  .noctiva-settings [data-settings-fold="1"]>summary>.settings-method-count{grid-area:count;max-width:none!important;margin:0;text-align:left;overflow-wrap:normal}
  .noctiva-settings [data-settings-fold="1"]>summary>.settings-chevron{grid-area:chevron}
}
@media(max-width:580px){.noctiva-settings .settings-delivery-methods>.settings-method,.noctiva-settings .settings-delivery-methods .settings-method-label{grid-template-columns:38px minmax(0,1fr) 42px;grid-template-areas:"icon title toggle" "icon state toggle" "desc desc desc";gap:4px 7px}.noctiva-settings .settings-delivery-methods .settings-method-icon{width:38px;height:38px}.noctiva-settings [data-settings-fold="1"]>summary>.settings-method-count{max-width:9ch}.settings-point-actions{grid-template-columns:1fr}.settings-point-actions .settings-create-point{grid-column:auto}}

@media(max-width:420px){
  .noctiva-settings .settings-delivery-methods>.settings-method,.noctiva-settings .settings-delivery-methods .settings-method-label{grid-template-columns:28px minmax(0,1fr) 42px;gap:4px 6px;padding:9px 10px}
  .noctiva-settings .settings-delivery-methods .settings-method-icon{width:28px;height:28px;font-size:1.15rem}
  .noctiva-settings .settings-delivery-methods .settings-method strong{font-size:.94rem}
  .noctiva-settings .settings-delivery-methods .settings-method small{font-weight:400}
}
.settings-payment-methods{grid-template-columns:repeat(4,minmax(0,1fr))}
.settings-payment-methods .settings-method:has(input:checked):not([data-active]){border-color:#b08b65;box-shadow:none}
.settings-payment-methods .settings-method:has(input:checked):not([data-active])::after{content:none}
.settings-payment-methods .settings-method:has(input:checked):not([data-active]) .settings-state{background:#e5d6c3}
.settings-payment-fields,.settings-exceptions{background:#faecdc;padding:10px;border:1px solid var(--settings-line);border-radius:12px;margin-top:8px;display:grid;gap:8px}
.settings-payment-fields textarea{width:100%;box-sizing:border-box;font:inherit;color:#2b1d3a;background:#fff5e8;border:1px solid #bd9d84;border-radius:8px;padding:8px;resize:vertical}
.noctiva-settings .settings-check{display:flex;align-items:center}
.settings-exceptions h3,.settings-exceptions p{margin:0}.settings-exceptions :is([data-add-exception],[data-remove-exception]){justify-self:start}
.settings-exception{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;border:1px solid var(--settings-line);border-radius:9px;padding:8px;margin-bottom:8px!important}
.settings-exception legend{font-weight:650}.settings-exception [data-exception-error]{grid-column:1/-1}
.noctiva-settings .store-hours-day{padding:5px}
.noctiva-settings .store-hours-day [data-hour-error]{display:block;margin-top:4px}
@media(min-width:1080px){.noctiva-settings .store-hours-day{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1.6fr);align-items:start;gap:6px}.noctiva-settings .store-hours-head{grid-template-columns:minmax(0,1fr) auto}.noctiva-settings [data-hour-summary]{grid-column:1/-1}.noctiva-settings .store-hours-day [data-hour-error]{grid-column:1/-1}}
@media(max-width:580px){.settings-payment-methods,.settings-exception{grid-template-columns:minmax(0,1fr)}.settings-fold [data-payment-heading],.settings-fold [data-hours-heading]{max-width:10ch;overflow-wrap:anywhere}}
` +
  noctivaHoursCss +
  appearanceEditorCss +
  paymentEditorCss;
