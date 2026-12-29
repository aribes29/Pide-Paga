import { DELIVERY_RADIUS_CEILING } from './platform-delivery-policy.js';
import { categoryOptions, categoryOf, validCategory } from './store-directory.js';
import { categoryProfile } from './store-template.js';
import type { Database } from './d1.js';
import { emptyContact, parseContact, renderContact, renderTeam } from './noctiva-team-view.js';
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
};
type Feedback = ({ error: string } & DraftFields) | { saved: true };
const leads = [0, 1, 2, 4, 8, 12, 24, 48, 72];
export function parseStoreSettings(
  form: URLSearchParams,
  noctiva = false,
  sharedContact = false,
  radiusLimit = DELIVERY_RADIUS_CEILING,
): { data: Settings; error?: string } & DraftFields {
  const badDuplicates = ['address', 'latitude', 'longitude', 'home_delivery', 'radius_km'].some(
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
  const exceptions = noctiva ? parseExceptions(form) : { raw: null };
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
    if (
      form.getAll('pickup_enabled').length > 1 ||
      (pickup !== null && pickup !== '0' && pickup !== '1') ||
      [...moneyNames, 'lead_hours'].some((field) => form.getAll(field).length > 1)
    )
      return { data, draft, error: 'No se pudieron leer los métodos y costes de entrega.' };
    if (!data.home_delivery && !data.pickup_enabled)
      return { data, draft, error: 'Deja activado al menos un método de entrega.' };
    if ([shipping, free, minimum].some((value) => value === null))
      return {
        data,
        draft,
        error: 'Introduce importes en euros sin negativos y con un máximo de dos decimales.',
      };
    if (!leads.includes(lead)) return { data, draft, error: 'Selecciona una antelación válida.' };
  }
  if (
    form.getAll('directory_category').length > 1 ||
    form.getAll('directory_locality').length > 1 ||
    (category !== null && !validCategory(category)) ||
    (locality !== null && locality.length > 100)
  )
    return { data, draft, error: 'Revisa la categoría y localidad pública.' };
  if (badDuplicates || (check !== null && check !== '1'))
    return { data, draft, error: 'No se pudieron leer los ajustes.' };
  if (address.length > 240)
    return { data, draft, error: 'La dirección admite hasta 240 caracteres.' };
  if ((inputLat || inputLng) && (latitude === null || longitude === null))
    return { data, draft, error: 'Introduce una latitud y una longitud válidas.' };
  if (data.home_delivery && (!address || latitude === null || longitude === null))
    return {
      data,
      draft,
      error:
        'Para activar el reparto, indica la dirección y sitúa la tienda en el mapa o introduce sus coordenadas.',
    };
  if (!validRadius)
    return { data, draft, error: `El radio debe estar entre 1 y ${radiusLimit} km.` };
  if (!parsedHours.ok) return { data, ...draftFields, error: parsedHours.error };
  if (Object.keys(contact.errors).length)
    return { data, ...draftFields, error: 'Corrige los datos de contacto.' };
  if (payment.error) return { data, ...draftFields, error: payment.error };
  if (exceptions.error) return { data, ...draftFields, error: exceptions.error };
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
  },
  shared?: { template: string; color: string; review: string },
  radiusLimit = DELIVERY_RADIUS_CEILING,
): string {
  const { address, latitude, longitude, home_delivery: enabled, hours } = data;
  const radius = Math.min(data.radius_km, radiusLimit);
  const mapQuery =
    latitude !== null && longitude !== null ? latitude + ',' + longitude : address.trim();
  const googleHref =
    'https://www.google.com/maps/search/?' +
    new URLSearchParams({ api: '1', query: mapQuery || 'Reus' });
  const notice = feedback
    ? 'error' in feedback
      ? `<p class="notice error" role="alert" tabindex="-1">${escape(feedback.error)}</p>`
      : '<p class="notice success" role="status" data-notice-query="guardado">Ajustes guardados.</p>'
    : '';
  const directoryFields = `<div class="store-directory-fields"><label>Categoría pública <select name="directory_category">${categoryOptions(categoryOf(base.split('/').pop() ?? '', data.directory_category ?? null, shared?.template))}</select></label><label>Ciudad o CP público <input name="directory_locality" maxlength="100" value="${escape(data.directory_locality ?? (aside ? 'Reus' : ''))}" placeholder="Ciudad y código postal"></label></div>`;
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
  const coordinateFields = `<div class="store-coordinates">
      <label>Latitud <input type="text" inputmode="decimal" maxlength="14" name="latitude" value="${latitude ?? ''}" placeholder="41,1498"></label>
      <label>Longitud <input type="text" inputmode="decimal" maxlength="14" name="longitude" value="${longitude ?? ''}" placeholder="1,1055"></label>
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
      ${control}<span class="settings-method-icon" aria-hidden="true">${icon}</span><strong>${title}</strong>
      <small>${description}</small><span class="settings-state">${state}</span></label>`;
    const methodCount = enabled + Number(data.pickup_enabled && aside.pointCount > 0);
    const section = (
      n: number,
      title: string,
      help: string,
      content: string,
      open = false,
      meta = '',
    ) => `<details class="settings-fold" data-settings-fold="${n}" name="noctiva-settings"${open ? ' open' : ''}>
      <summary aria-expanded="${open}" aria-controls="settings-fold-${n}"><span class="settings-number">${n}</span>
      <span><strong>${title}</strong><small>${help}</small></span>${meta}<span class="settings-chevron" aria-hidden="true"><svg viewBox="0 0 20 20" fill="none" focusable="false"><path d="M3 7l7 7 7-7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span></summary>
      <div id="settings-fold-${n}" class="settings-fold-inner">${content}</div></details>`;
    const openHours = hoursInfo.weekly;
    const money = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
    const euro = (cents: number) => money.format(cents / 100);
    return `<section class="merchant-settings store-operating noctiva-settings" aria-label="Ubicación, reparto y horario">
      <form method="post" action="${escape(base + '/ajustes')}" data-store-settings data-noctiva-settings data-pickup-count="${aside.pointCount}" data-settings-today="${hoursInfo.today}">
        <div class="settings-main">${notice}${section(
          1,
          'Cómo entregas',
          'Elige los métodos disponibles para tus clientes en Reus.',
          `
          <div class="settings-methods">
            ${card('⌂', 'Entrega a domicilio', 'Llevamos tu pedido a casa en Reus dentro del radio configurado.', `<input type="checkbox" name="home_delivery" value="1" aria-label="Reparto a domicilio"${enabled ? ' checked' : ''}>`, enabled ? 'Activo' : 'Desactivado', 'data-method-home')}
            <div class="settings-method" data-method-pickup${data.pickup_enabled ? ' data-active' : ''}><label class="settings-method-label">
              <input type="checkbox" data-pickup-toggle aria-label="Puntos concertados"${data.pickup_enabled ? ' checked' : ''} hidden>
              <select name="pickup_enabled" aria-label="Puntos concertados"><option value="1"${data.pickup_enabled ? ' selected' : ''}>Activados</option><option value="0"${!data.pickup_enabled ? ' selected' : ''}>Desactivados</option></select>
              <span class="settings-method-icon" aria-hidden="true">⌖</span><strong>Puntos concertados</strong>
              <small>Recogida en puntos de entrega acordados contigo.</small>
              <span class="settings-state">${data.pickup_enabled ? (aside.pointCount ? 'Activo' : 'Sin puntos registrados') : 'Desactivado'}</span>
            </label></div>
            ${card('▤', 'Recogida en tienda física', 'NOCTIVA es online. No ofrecemos venta ni recogida en tienda.', '<input type="checkbox" aria-label="Recogida en tienda física" disabled>', 'No disponible', 'data-method-disabled')}
          </div>
          <p data-delivery-method-error class="settings-error" role="alert" hidden>Deja activado al menos un método de entrega.</p>
          <div class="settings-location"><div>${addressField.replace('Dirección <input', '<strong>Dirección de la tienda</strong><small>Centro logístico y de reparto</small> <input aria-label="Dirección"')}
            <small>La dirección se usa como centro del reparto aunque no haya recogida en tienda. No se muestra al cliente.</small>${coordinateFields}${radiusField}
          </div><div class="settings-map">${mapField}<button type="button" class="settings-find" data-map-find hidden>Buscar dirección</button></div></div>
          <div class="settings-costs">${field('shipping_cents', 'Gastos de envío', 'Por pedido a domicilio', data.shipping_cents)}
            ${field('free_shipping_cents', 'Envío gratis desde', 'Vacío o 0: no se ofrece', data.free_shipping_cents)}
            ${field('minimum_order_cents', 'Pedido mínimo', 'Importe mínimo por pedido', data.minimum_order_cents)}
            <label class="settings-cost"><strong>Antelación mínima</strong><small>Antes de la entrega</small><select name="lead_hours">${leads.map((hour) => `<option value="${hour}"${hour === data.lead_hours ? ' selected' : ''}>${hour === 0 ? 'Sin mínimo' : hour + ' h'}</option>`).join('')}</select></label>
          </div>
          <details class="settings-directory-extra"><summary>Datos para el listado de tiendas</summary>${directoryFields}</details>
        `,
          !failed?.paymentDraft &&
            !failed?.exceptionDraft &&
            !Object.keys(failed?.contactErrors ?? {}).length,
          '<span class="settings-method-count" data-method-count>' +
            methodCount +
            (methodCount === 1 ? ' método activo' : ' métodos activos') +
            '</span>',
        )}
        ${section(
          2,
          'Contacto y gestión de personal',
          'Cómo pueden contactarte y quién puede gestionar tu tienda.',
          renderContact(data, failed?.contactErrors) +
            (aside.team ? renderTeam(aside.team, aside.now) : ''),
          !!Object.keys(failed?.contactErrors ?? {}).length,
          smallBadge('data-team-heading', 'Encargado y empleados · roles'),
        )}
        ${section(3, 'Métodos de pago', 'Cómo pueden pagarte al hacer el pedido.', renderPayments(data.payment_json, failed?.paymentDraft), !!failed?.paymentDraft, smallBadge('data-payment-heading', paymentLabel || 'Sin configurar'))}
        ${section(4, 'Horario semanal', 'Horario de atención de la tienda.', renderStoreHours(hours, true) + renderExceptions(exceptions), !!failed?.exceptionDraft && !failed?.paymentDraft, smallBadge('data-hours-heading', hoursInfo.weekly || 'Sin horario abierto'))}
        ${section(5, 'Apariencia de la tienda', 'Cómo se ve tu tienda para el cliente.', renderAppearance(aside.appearance.appearance, aside.appearance.revision), false, smallBadge('data-appearance-heading', appearanceSummary(aside.appearance.appearance)))}</div>
        <aside class="settings-aside" aria-label="Resumen y avisos">
          <section class="settings-preview" aria-labelledby="settings-preview-title">
            <header><div><h3 id="settings-preview-title">Resumen para el cliente</h3><small>Así lo verá el cliente en tu tienda</small></div><span class="settings-preview-badge">Vista previa</span></header>
            <div class="settings-preview-cover" data-appearance-cover><img data-appearance-summary-image alt="" src="/tiendas/noctiva/noche.webp"><strong>${escape(aside.appearance.appearance.name)}</strong><span>${escape(aside.appearance.appearance.tagline)}</span></div>
            <ul><li data-summary-home${enabled ? '' : ' hidden'}><strong>Entrega a domicilio en Reus</strong><small data-preview-delivery>Radio de ${radius} km · ${euro(data.shipping_cents)}${data.free_shipping_cents ? ' · Gratis desde ' + euro(data.free_shipping_cents) : ''}</small></li>
            <li data-summary-pickup${data.pickup_enabled && aside.pointCount ? '' : ' hidden'}><strong>Puntos concertados</strong><small>Elige tu punto al pagar.</small></li>
            <li><strong>Sin recogida en tienda</strong><small>No hay recogida en una tienda física.</small></li>
            <li><strong>Horario</strong><small data-preview-hours>${escape(openHours || 'Cerrado toda la semana')}</small><small data-preview-exception${hoursInfo.exception ? '' : ' hidden'}>${hoursInfo.exception ? escape((hoursInfo.exception.closed ? 'Hoy: cerrado' : 'Hoy: horario especial ' + hoursInfo.exception.start + '–' + hoursInfo.exception.end) + (hoursInfo.exception.note ? ' · ' + hoursInfo.exception.note : '')) : ''}</small></li></ul>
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
      </form></section>`;
  }
  if (shared) {
    const block = (n: number, title: string, contents: string) =>
      `<details class="settings-fold" name="shared-shop-settings"${n === 1 ? ' open' : ''}><summary><strong>${n}. ${title}</strong></summary><div class="settings-fold-inner">${contents}</div></details>`;
    return `<section class="merchant-settings store-operating" aria-label="Ajustes de la tienda">
      <form method="post" action="${escape(base + '/ajustes')}" data-store-settings>${notice}
      ${block(1, 'Cómo entregas', directoryFields + addressField + `<label class="store-delivery-switch"><input type="checkbox" name="home_delivery" value="1"${enabled ? ' checked' : ''}> Reparto a domicilio</label>` + coordinateFields + radiusField + mapField)}
      ${block(2, 'Contacto y equipo', renderContact(data, feedback && 'error' in feedback ? feedback.contactErrors : undefined))}
      ${block(3, 'Métodos de pago', '<p>Las preferencias importadas no activan métodos de pago ni cobros.</p>')}
      ${block(4, 'Horario semanal', renderStoreHours(hours, true))}
      ${block(5, 'Apariencia de la tienda', `<p>Plantilla: ${escape(shared.template === 'noctiva' ? 'NOCTIVA' : shared.template === 'brasa' ? 'Brasa & Barrio' : (categoryProfile(data.directory_category)?.label ?? 'General'))} · ${escape(shared.color)}</p><a href="${escape(base.replace('/tiendas/', '/comprar/'))}">Ver como cliente</a>`)}
      ${shared.review}<button type="submit" class="store-settings-save">Guardar ajustes</button></form></section>`;
  }
  return `<section class="merchant-settings store-operating" aria-labelledby="operating-heading">
  <h2 id="operating-heading">Ubicación, reparto y horario</h2>
  <form method="post" action="${escape(base + '/ajustes')}" data-store-settings>${notice}
    ${directoryFields}${addressField}
    <div class="store-location-options">
      <label class="store-delivery-switch"><input type="checkbox" name="home_delivery" value="1"${enabled ? ' checked' : ''}> Reparto a domicilio</label>
      ${radiusField}
    </div>
    ${mapField}
    ${coordinateFields}
    ${renderStoreHours(hours)}
    <button class="store-settings-save" type="submit">Guardar ajustes</button>
  </form></section>`;
}
export const settingsCss =
  `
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
.settings-directory-extra{margin-top:8px}.settings-directory-extra>summary{min-height:44px;font-size:.85rem;padding:6px;list-style:revert;display:list-item;align-content:center}
.settings-fold>summary{display:flex;align-items:center;gap:10px;padding:12px;min-height:48px;cursor:pointer;list-style:none}
.settings-fold>summary::-webkit-details-marker{display:none}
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
