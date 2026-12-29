import {
  renderInvitationLinkPanel,
  invitationLinkOwnerCss,
} from './noctiva-team-invitation-view.js';
import type { Database } from './d1.js';
import { escapeTeam as esc, roles, teamPath, isTeamRole } from './noctiva-team.js';
import type { TeamView, Role, Contact } from './noctiva-team.js';
import { describeHours, readExceptions } from './store-hours-exceptions.js';
import { defaultStoreHours } from './store-hours.js';
import { readBody } from './read-body.js';

export const contactNames = ['contact_phone', 'contact_email', 'contact_whatsapp'] as const;
export type ContactName = (typeof contactNames)[number];
export const emptyContact: Record<ContactName, string> = {
  contact_phone: '',
  contact_email: '',
  contact_whatsapp: '',
};
export function parseContact(form: URLSearchParams) {
  const values = { ...emptyContact },
    errors: Partial<Record<ContactName, string>> = {};
  for (const field of contactNames) {
    const value = (form.get(field) ?? '').trim();
    values[field] = value.slice(0, field === 'contact_email' ? 254 : 32);
    if (form.getAll(field).length > 1) {
      errors[field] = 'Campo duplicado.';
      continue;
    }
    if (!value) continue;
    if (field === 'contact_email') {
      if (value.length > 254 || !/^[^\s@<>]+@[^\s@<>.]+(?:\.[^\s@<>.]+)+$/.test(value))
        errors[field] = 'Introduce un email válido.';
    } else if (
      value.length > 32 ||
      !/^\+?[0-9 ()-]+$/.test(value) ||
      !/^\+?\d{7,15}$/.test(value.replace(/[ ()-]/g, ''))
    )
      errors[field] = 'Introduce un teléfono válido (7 a 15 cifras).';
  }
  return { values, errors, provided: contactNames.some((k) => form.has(k)) };
}
const copy = (source: string) => '<span data-i18n="' + esc(source) + '">' + esc(source) + '</span>';

export function renderContact(
  c: Record<ContactName, string>,
  errors?: Partial<Record<ContactName, string>>,
  expanded = false,
) {
  const field = (
    k: ContactName,
    label: string,
    help: string,
  ) => `<div class="team-contact-field"${k === 'contact_whatsapp' ? ' data-whatsapp-field' : ''}>
    <div class="team-contact-copy"><label for="${k}" data-i18n="${esc(label)}">${label}</label><small id="${k}-help" data-i18n="${esc(help)}">${help}</small></div>
    <div class="team-contact-value"><input id="${k}" type="${k === 'contact_email' ? 'email' : 'tel'}" name="${k}"
      maxlength="${k === 'contact_email' ? 254 : 32}" value="${esc(c[k])}"${expanded ? ` placeholder="${k === 'contact_email' ? 'nombre@ejemplo.es' : '+34 612 345 678'}" autocomplete="${k === 'contact_email' ? 'email' : 'tel'}"` : ''} aria-describedby="${k}-help ${k}-error"${errors?.[k] ? ' aria-invalid="true"' : ''}>
    ${k === 'contact_whatsapp' ? '<span data-i18n="Recomendado" data-whatsapp-recommended' + (c[k] ? '' : ' hidden') + '>Recomendado</span>' : ''}
    <small class="settings-error" id="${k}-error" data-contact-error${errors?.[k] ? '' : ' hidden'}>${esc(errors?.[k] ?? '')}</small></div></div>`;
  const same =
    !!c.contact_phone.trim() &&
    c.contact_phone.trim() === c.contact_whatsapp.trim() &&
    !errors?.contact_phone &&
    !errors?.contact_whatsapp;
  const toggle = expanded
    ? `<label class="team-same-whatsapp" data-same-whatsapp-option hidden><input type="checkbox" data-same-whatsapp aria-expanded="${!same}" aria-controls="contact-whatsapp-entry"${same ? ' checked' : ''}><strong>${copy('Usar el mismo número para WhatsApp')}</strong></label>`
    : '';
  const fields =
    '<div class="team-contact-grid">' +
    field('contact_phone', 'Teléfono de la tienda', 'Se mostrará en pedidos y avisos.') +
    (expanded
      ? '<small class="team-contact-prefix">' +
        copy('Puedes usar un prefijo internacional, por ejemplo +34.') +
        '</small>'
      : '') +
    field('contact_email', 'Email de la tienda', 'Contacto para avisos de pedidos.') +
    toggle +
    field('contact_whatsapp', 'WhatsApp', 'Número principal para clientes.').replace(
      'data-whatsapp-field>',
      'data-whatsapp-field id="contact-whatsapp-entry">',
    ) +
    '</div>';
  return expanded
    ? `<section class="team-contact-card" aria-labelledby="team-contact-heading"><header><h3 id="team-contact-heading" data-i18n="Contacto de la tienda">Contacto de la tienda</h3><span data-i18n="Se guarda con «Guardar ajustes».">Se guarda con «Guardar ajustes».</span></header>${fields}</section>`
    : fields;
}

/** One logical summary row; wrap rather than hiding real contact information on mobile. */
export function renderContactTeamSummary(c: Record<ContactName, string>, team?: TeamView) {
  const labels = {
    contact_phone: 'Teléfono',
    contact_email: 'Email',
    contact_whatsapp: 'WhatsApp',
  } as const;
  const active = (team?.people.filter((person) => person.status === 'active').length ?? 0) + 1;
  const invites = team?.people.filter((person) => person.status === 'pending').length ?? 0;
  return `<span class="settings-method-count contact-team-summary" data-team-heading>${contactNames
    .map(
      (name) =>
        `<span class="contact-summary-item" data-team-contact-summary="${name}"${c[name] ? '' : ' hidden'}>${copy(labels[name])}: <span data-team-summary-value>${esc(c[name])}</span></span>`,
    )
    .join(
      '',
    )}<span data-team-contact-empty${contactNames.some((name) => c[name]) ? ' hidden' : ''}>${copy('Contacto sin configurar')}</span>
    ${
      team
        ? `<span class="contact-summary-item">${copy('Equipo')}: <span data-team-active-count>${active}</span> <span data-team-active-label data-i18n="${active === 1 ? 'persona activa' : 'personas activas'}">${active === 1 ? 'persona activa' : 'personas activas'}</span></span>
    <span class="contact-summary-item" data-team-invites-summary${invites ? '' : ' hidden'}><span data-team-invite-count>${invites}</span> <span data-team-invite-label data-i18n="${invites === 1 ? 'invitación' : 'invitaciones'}">${invites === 1 ? 'invitación' : 'invitaciones'}</span></span>`
        : ''
    }</span>`;
}

export async function publicContact(db: Database, slug: string): Promise<Contact | null> {
  return slug === 'noctiva'
    ? db
        .prepare(
          `SELECT contact_phone AS phone,contact_email AS email,contact_whatsapp AS whatsapp
    FROM store_operating_settings WHERE store_slug='noctiva'`,
        )
        .bind()
        .first<Contact>()
    : null;
}
export function contactDisplay(contact: Contact | null) {
  if (!contact) return '';
  const row = [
    ['Teléfono', contact.phone],
    ['Email', contact.email],
    ['WhatsApp', contact.whatsapp],
  ]
    .filter(([, v]) => v)
    .map(
      ([label, v]) =>
        `<span><strong data-i18n="${esc(label)}:">${label}:</strong> ${esc(v)}</span>`,
    )
    .join('');
  return row
    ? '<section class="shop-public-contact inventory" aria-label="Contacto de la tienda" data-i18n-aria-label="Contacto de la tienda"><h2 data-i18n="Contacto">Contacto</h2>' +
        row +
        '</section>'
    : '';
}
const roleOptions = (current: Role = 'kitchen') =>
  Object.entries(roles)
    .map(
      ([key, r]) =>
        `<option value="${key}" data-team-summary="${esc(r.summary)}" data-i18n="${esc(r.label)}"${key === current ? ' selected' : ''}>${r.label}</option>`,
    )
    .join('');
const initials = (email: string) => email.slice(0, 2).toUpperCase();
export function renderTeam(view: TeamView, now: number) {
  return `<section class="team-panel" data-team data-team-endpoint="${teamPath}">
    <header class="team-panel-heading"><h3 data-i18n="Equipo de la tienda">Equipo de la tienda</h3><span class="team-immediate" data-i18n="Se aplica al instante.">Se aplica al instante.</span></header>
    <p data-i18n="Gestiona quién puede ver y gestionar los pedidos.">Gestiona quién puede ver y gestionar los pedidos.</p>
    <div class="team-members-heading" aria-hidden="true">${copy('Persona y permisos')}${copy('Rol')}${copy('Estado')}${copy('Acciones')}</div>
    <div class="team-owner"><span class="team-avatar" aria-hidden="true">${esc(initials(view.owner) || 'EN')}</span>
      <div><strong>${view.owner ? esc(view.owner) : copy('Tu cuenta de Google')}</strong><small>${copy('Encargado')}</small></div>
      <span class="team-owner-role">${copy('Encargado')}</span>
      <span class="team-status team-active" data-i18n="Activo">Activo</span>
      <button type="button" data-i18n="Transferir encargado" data-team-owner-transfer${view.pending || !view.people.some((p) => p.status === 'active') ? ' hidden' : ''}>Transferir encargado</button>
    </div>
    <div data-team-transfer-controls${view.pending ? '' : ' hidden'}><p data-team-transfer-text>${view.pending ? copy('Pendiente de aceptación por') + ' ' + esc(view.pending) : ''}</p><button type="button" data-team-action="cancel-transfer" data-i18n="Cancelar transferencia">Cancelar transferencia</button></div>
    <div data-team-transfer-editor hidden><label>${copy('Empleado activo')}<select data-team-target>${view.people
      .filter((p) => p.status === 'active')
      .map((p) => `<option>${esc(p.email)}</option>`)
      .join('')}</select></label>
      <label>${copy('Tu rol tras la transferencia')}<select data-team-demotion>${roleOptions()}</select></label>
      <button type="button" data-team-action="transfer" data-i18n="Solicitar transferencia">Solicitar transferencia</button></div>
    <div data-team-people>${view.people
      .map((p) => {
        const status =
          p.status === 'active'
            ? 'Activo'
            : p.expires_at > now
              ? 'Invitación pendiente'
              : 'Invitación caducada';
        const remove = p.status === 'active' ? 'Quitar' : 'Cancelar invitación';
        return `<div class="team-person" data-team-email="${esc(p.email)}">
        <span class="team-avatar" aria-hidden="true">${esc(initials(p.email))}</span>
        <div><strong>${esc(p.email)}</strong><small data-contact-permissions>${copy('Permisos:')} ${copy(roles[p.role].summary)}</small></div>
        <select aria-label="Rol de ${esc(p.email)}" data-team-role>${roleOptions(p.role)}</select>
        <span class="team-status${p.status === 'active' ? ' team-active' : ''}" data-i18n="${status}">${status}</span>
        <div class="team-actions">
          ${p.status === 'active' ? '<button type="button" data-team-select-target data-i18n="Hacer encargado"' + (view.pending ? ' hidden' : '') + '>Hacer encargado</button>' : '<button type="button" data-team-action="resend" data-i18n="Renovar invitación">Renovar invitación</button>'}
          <button type="button" class="danger-button" data-team-action="remove" data-i18n="${remove}">${remove}</button>
        </div></div>`;
      })
      .join('')}</div>
    <div class="team-invite"><label>${copy('Email del empleado')}<input type="email" placeholder="empleado@ejemplo.es" maxlength="254" data-team-invite-email
      aria-describedby="team-invite-error"><small id="team-invite-error" role="alert" data-inline-only hidden></small></label>
      <label>${copy('Rol')}<select data-team-invite-role>${roleOptions()}</select></label>
      <button type="button" data-team-action="invite" data-i18n="Añadir empleado · Enviar invitación">Añadir empleado · Enviar invitación</button></div>
    <p class="settings-note" data-i18n="Solo el encargado puede añadir empleados, cambiar roles o transferir el cargo. Las invitaciones se muestran al iniciar sesión con Google durante 7 días; no se envía un correo.">Solo el encargado puede añadir empleados, cambiar roles o transferir el cargo. Las invitaciones se muestran al iniciar sesión con Google durante 7 días; no se envía un correo.</p>
    <p class="settings-error" data-team-error role="alert" data-inline-only hidden></p>
    ${renderInvitationLinkPanel()}
  </section>`;
}
export function invitationPanel(pending: boolean, incoming: boolean) {
  return (
    (pending
      ? '<section><h2>Invitación a NOCTIVA</h2><p>Acepta la invitación para entrar como empleado.</p><form method="post" action="' +
        teamPath +
        '"><input type="hidden" name="action" value="accept"><button>Aceptar invitación</button></form></section>'
      : '') +
    (incoming
      ? '<section><h2>Transferencia de NOCTIVA</h2><p>Al aceptar serás el encargado. Se cerrará el acceso actual a NOCTIVA y tendrás que volver a iniciar sesión.</p><form method="post" action="' +
        teamPath +
        '"><input type="hidden" name="action" value="accept-transfer"><label><input type="checkbox" name="confirm" value="1" required> Confirmo que acepto ser encargado</label><button>Aceptar el cargo</button></form></section>'
      : '')
  );
}
const scopedTeam = `EXISTS(SELECT 1 FROM merchant_account_sessions a JOIN noctiva_team_people p ON p.subject=a.google_subject
    JOIN store_memberships m ON m.google_subject=a.google_subject AND m.store_slug='noctiva' AND m.access_role='staff'
    WHERE a.token_hash=? AND a.idle>? AND a.absolute>? AND p.status='active' AND p.role=?
    AND NOT EXISTS(SELECT 1 FROM noctiva_revoked_merchant_sessions r WHERE r.token_hash=a.token_hash))`;
export async function staffPanel(db: Database, role: Role, token: string, now: number) {
  const auth = [token, now, now] as const;
  const renderItems = (rows: { name: string }[]) =>
    rows.length
      ? '<ul>' + rows.map((r) => '<li>' + esc(r.name) + '</li>').join('') + '</ul>'
      : '<p>No hay elementos.</p>';
  const allowOrders = role === 'kitchen' || role === 'waiter';
  const [products, orders, points, extras, hours] = await Promise.all([
    allowOrders
      ? db
          .prepare(
            `SELECT id,name,stock_units,sale_units FROM store_products WHERE store_slug='noctiva'
     AND deleted_at IS NULL AND ${scopedTeam} ORDER BY name LIMIT 100`,
          )
          .bind(...auth, role)
          .all<{ id: string; name: string; stock_units: number; sale_units: number }>()
      : null,
    allowOrders
      ? db
          .prepare(
            `SELECT o.id,l.name,l.units,l.extras_label FROM customer_orders o JOIN customer_order_lines l ON o.id=l.order_id
     WHERE o.store_slug='noctiva' AND o.merchant_trashed_at IS NULL AND o.merchant_purged_at IS NULL AND ${scopedTeam}
     ORDER BY o.created_at DESC,o.id,l.name LIMIT 100`,
          )
          .bind(...auth, role)
          .all<{ id: string; name: string; units: number; extras_label: string }>()
      : null,
    role === 'waiter' || role === 'courier'
      ? db
          .prepare(
            `SELECT COALESCE(name,code) AS name FROM delivery_points
     WHERE store_slug='noctiva' AND active=1 AND ${scopedTeam} ORDER BY name LIMIT 60`,
          )
          .bind(...auth, role)
          .all<{ name: string }>()
      : null,
    role === 'kitchen'
      ? db
          .prepare(
            `SELECT name FROM store_extras WHERE store_slug='noctiva' AND active=1 AND sold_out=0 AND ${scopedTeam} ORDER BY name LIMIT 100`,
          )
          .bind(...auth, role)
          .all<{ name: string }>()
      : null,
    role === 'cleaning'
      ? db
          .prepare(
            `SELECT hours_json,exceptions_json FROM store_operating_settings WHERE store_slug='noctiva' AND ${scopedTeam}`,
          )
          .bind(...auth, role)
          .first<{ hours_json: string; exceptions_json: string }>()
      : null,
  ]);
  let schedule = '';
  if (role === 'cleaning') {
    const info = describeHours(
      hours ? { ...defaultStoreHours(), ...JSON.parse(hours.hours_json) } : defaultStoreHours(),
      readExceptions(hours?.exceptions_json ?? null),
      now,
    );
    schedule =
      '<section class="inventory"><h2>Horario semanal</h2><p>' +
      esc(info.weekly || 'Sin horario configurado') +
      '</p></section>';
  }
  const headings = new Map<string, string[]>();
  for (const line of orders?.results ?? []) {
    if (!headings.has(line.id)) headings.set(line.id, []);
    headings
      .get(line.id)!
      .push(
        esc(line.name) +
          ' × ' +
          line.units +
          (line.extras_label ? ' · ' + esc(line.extras_label) : ''),
      );
  }
  const orderList = orders
    ? '<section class="inventory"><h2>Pedidos</h2>' +
      (headings.size
        ? [...headings]
            .map(
              ([id, items]) =>
                '<article><h3>Pedido ' +
                esc(id.slice(0, 8).toUpperCase()) +
                '</h3><ul>' +
                items.map((x) => '<li>' + x + '</li>').join('') +
                '</ul></article>',
            )
            .join('')
        : '<p>No hay pedidos.</p>') +
      '</section>'
    : '';
  const productList = products
    ? '<section class="inventory"><h2>Productos' +
      (role === 'kitchen' ? ' e inventario' : '') +
      '</h2>' +
      products.results
        .map((p) =>
          role === 'kitchen'
            ? `<form class="team-stock compact-form" method="post" action="${teamPath}/inventario">
      <strong>${esc(p.name)}</strong><input type="hidden" name="id" value="${esc(p.id)}"><input type="hidden" name="previous-stock" value="${p.stock_units}"><input type="hidden" name="previous-sale" value="${p.sale_units}">
      <label>Existencias <input type="number" name="stock" value="${p.stock_units}" required min="0"></label>
      <label>A la venta <input type="number" name="sale" value="${p.sale_units}" required min="0"></label><button>Guardar inventario</button></form>`
            : '<p>' + esc(p.name) + '</p>',
        )
        .join('') +
      '</section>'
    : '';
  return (
    '<section class="team-staff"><h2>Área de ' +
    roles[role].label +
    '</h2><p>' +
    roles[role].summary +
    '</p>' +
    (role === 'courier'
      ? '<p>La asignación y la confirmación de entregas aún no están disponibles.</p>'
      : '') +
    orderList +
    productList +
    (extras
      ? '<section class="inventory"><h2>Extras disponibles</h2>' +
        renderItems(extras.results) +
        '</section>'
      : '') +
    (points
      ? '<section class="inventory"><h2>Puntos concertados</h2>' +
        renderItems(points.results) +
        '</section>'
      : '') +
    schedule +
    '</section>'
  );
}
export async function staffInventory(req: Request, db: Database, token: string, now: number) {
  const url = new URL(req.url),
    site = req.headers.get('Sec-Fetch-Site');
  if (
    req.method !== 'POST' ||
    req.headers.get('Origin') !== url.origin ||
    (site !== null && site !== 'same-origin')
  )
    return new Response(null, { status: 403 });
  if (req.headers.get('Content-Type')?.split(';')[0] !== 'application/x-www-form-urlencoded')
    return new Response(null, { status: 415 });
  const body = await readBody(req, 1024);
  if (typeof body === 'number') return new Response(null, { status: body });
  const data = new URLSearchParams(await body.text());
  const id = data.get('id') ?? '',
    a = data.get('stock') ?? '',
    b = data.get('sale') ?? '',
    stock = Number(a),
    sale = Number(b);
  const oldStock = data.get('previous-stock') ?? '',
    oldSale = data.get('previous-sale') ?? '';
  let badFields = false;
  data.forEach((_, k) => {
    if (
      !['id', 'stock', 'sale', 'previous-stock', 'previous-sale'].includes(k) ||
      data.getAll(k).length !== 1
    )
      badFields = true;
  });
  if (
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id) ||
    badFields ||
    ![a, b, oldStock, oldSale].every((v) => /^\d{1,6}$/.test(v)) ||
    sale > stock
  )
    return new Response('Revisa las existencias y las unidades a la venta.', { status: 422 });
  const ok = await db
    .prepare(
      `UPDATE store_products SET stock_units=?,sale_units=? WHERE store_slug='noctiva' AND deleted_at IS NULL
    AND id=? AND stock_units=? AND sale_units=? AND ${scopedTeam} RETURNING id`,
    )
    .bind(stock, sale, id, Number(oldStock), Number(oldSale), token, now, now, 'kitchen')
    .first();
  return ok
    ? new Response(null, { status: 303, headers: { Location: '/tiendas/noctiva' } })
    : new Response(null, { status: 403 });
}
export const teamCss = `
.noctiva-settings .team-panel{padding:.75rem;margin:.75rem 0 0;border:1px solid var(--n-custom-border,#d8bfa5);border-radius:var(--n-custom-card-radius,14px)}
.team-contact-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:.5rem}
.team-invite{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:start;gap:.55rem}
.noctiva-settings .team-panel h3,.noctiva-settings .team-panel p{margin:.25rem 0}
.team-contact-field{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.35fr);align-items:center;gap:.35rem 1rem;min-width:0}
.noctiva-settings .team-contact-copy label{margin:0}
.noctiva-settings .team-contact-copy small{margin:.12rem 0 0;color:var(--n-custom-muted,#5a455d)}
.team-contact-value{display:grid;gap:.2rem;min-width:0}
.team-contact-field small,.team-person small,.team-owner small{display:block}
.team-contact-field [data-whatsapp-recommended]{font-size:.76rem;color:var(--n-custom-success-ink,#166534)}
.team-panel [hidden],.team-contact-field [hidden]{display:none!important}
.team-person,.team-owner{display:grid;grid-template-columns:32px minmax(0,1.15fr) minmax(0,.64fr) minmax(0,.4fr) minmax(0,.8fr);gap:.5rem;align-items:center;padding:.5rem .3rem;border-bottom:1px solid var(--n-custom-border,#d8bfa5);overflow-wrap:anywhere}
.team-owner{grid-template-columns:32px minmax(0,1fr) max-content max-content}
.team-avatar{display:grid;place-items:center;min-height:32px;border-radius:50%;background:var(--n-custom-field,#fff5e8);color:var(--n-custom-text,#2b1d3a);font-size:.8rem;font-weight:650}
.team-owner small,.team-person small{font-size:.78rem}
.team-status{padding:.18rem .34rem;border-radius:12px;background:var(--n-custom-accent-soft,#f1d8a9);font-size:.76rem}
.team-status.team-active{background:var(--n-custom-positive-soft,#dce7d1)}
.team-actions{display:flex;flex-wrap:wrap;gap:.25rem}
.team-panel button{min-height:44px}
.team-invite{margin-top:.7rem;align-items:end}
.team-invite button{background:var(--n-custom-confirm,#5f8f5a);color:var(--n-custom-confirm-text,#16101a)}
.team-stock{display:flex;gap:.45rem;align-items:end;flex-wrap:wrap;margin:.6rem 0}
.shop-public-contact{display:flex;flex-wrap:wrap;gap:.4rem 1rem;align-items:baseline;overflow-wrap:anywhere}
.shop-public-contact h2{flex-basis:100%;margin:0;font-size:1.04rem}
@media(max-width:850px){.team-person,.team-owner{grid-template-columns:32px minmax(0,1fr);align-items:start}
 .team-person>:nth-child(n+3),.team-owner>:nth-child(n+3){grid-column:2}
 .team-invite{grid-template-columns:minmax(0,1fr);gap:.6rem}}
@media(max-width:480px){.team-contact-field{column-gap:.6rem}}

/* Compact cream cards preserve the actual settings form; the checkbox has no name. */
.noctiva-settings .team-contact-card,.noctiva-settings .team-panel{background:var(--settings-paper,#f4e3cd);border:1px solid var(--settings-line,#d8bfa5);border-radius:14px;padding:12px}
.noctiva-settings .team-contact-card header,.noctiva-settings .team-panel-heading{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px 12px;margin-bottom:12px}
.noctiva-settings .team-contact-card h3,.noctiva-settings .team-panel h3{margin:0;font:700 1.15rem/1.2 Georgia,serif}
.noctiva-settings .team-contact-card header>span,.noctiva-settings .team-immediate{font-size:.77rem;line-height:1.35;color:#315b38;background:#e6eadb;padding:4px 8px;border-radius:8px}
.noctiva-settings .team-contact-field{grid-template-columns:minmax(0,1fr);align-items:start;gap:6px}
.noctiva-settings .team-contact-copy{display:grid;gap:2px}
.noctiva-settings .team-contact-copy label{font-weight:650}
.noctiva-settings .team-contact-copy small,.noctiva-settings .team-contact-prefix{font-size:.78rem;color:#5a455d}
.noctiva-settings .team-contact-field input{width:100%;max-width:none;min-width:0}
.noctiva-settings .team-contact-grid{gap:12px}
.noctiva-settings .team-contact-prefix{margin-top:-8px}
.noctiva-settings label.team-same-whatsapp{display:flex;align-items:center;gap:10px;justify-content:space-between;padding:10px 0;border-top:1px solid var(--settings-line);text-align:left;cursor:pointer}
.noctiva-settings .team-same-whatsapp input{order:2;appearance:none;width:46px;height:26px;flex:none;margin:0;border:1px solid #927c68;background:#e5d6c3;border-radius:20px;position:relative;cursor:pointer}
.noctiva-settings .team-same-whatsapp input::before{content:'';position:absolute;inset:2px auto 2px 2px;width:20px;background:#fff9ed;border:1px solid #a48f78;border-radius:50%;box-sizing:border-box}
.noctiva-settings .team-same-whatsapp input:checked{background:#436d40;border-color:#436d40}
.noctiva-settings .team-same-whatsapp input:checked::before{left:calc(100% - 22px);border-color:#436d40}
.noctiva-settings [data-settings-fold="2"]>summary{display:grid;grid-template-columns:29px minmax(0,1fr) 29px;grid-template-areas:"number main chevron" "number meta chevron";gap:3px 8px;align-items:center}
.noctiva-settings [data-settings-fold="2"]>summary>.settings-number{grid-area:number}
.noctiva-settings [data-settings-fold="2"]>summary>span:nth-child(2){grid-area:main;min-width:0}
.noctiva-settings [data-settings-fold="2"]>summary>.contact-team-summary{grid-area:meta;display:flex;flex-wrap:wrap;gap:3px 14px;max-width:none;margin:0;text-align:left;min-width:0;line-height:1.3}
.noctiva-settings [data-settings-fold="2"]>summary>.settings-chevron{grid-area:chevron}
.contact-summary-item{min-width:0;overflow-wrap:anywhere}
.noctiva-settings .team-members-heading{display:grid;grid-template-columns:32px minmax(0,1.15fr) minmax(0,.64fr) minmax(0,.4fr) minmax(0,.8fr);gap:.5rem;padding:8px 5px;background:#e6eadb;color:#315b38;border-radius:8px 8px 0 0;font-size:.75rem;font-weight:650}
.team-members-heading>:first-child{grid-column:1/3}
.noctiva-settings .team-person,.noctiva-settings .team-owner{grid-template-columns:32px minmax(0,1.15fr) minmax(0,.64fr) minmax(0,.4fr) minmax(0,.8fr);gap:.5rem;padding:10px 4px;align-items:start}
.noctiva-settings .team-person .team-actions button,.noctiva-settings .team-owner button{max-width:100%;white-space:normal;overflow-wrap:anywhere}
.noctiva-settings .team-person select{min-width:0}
.noctiva-settings .team-status{justify-self:start;line-height:1.3;color:#402533}
.noctiva-settings .team-status.team-active{color:#315b38}
.noctiva-settings .team-owner-role{font-size:.82rem}
.noctiva-settings .team-invite{border-top:1px solid var(--settings-line);padding-top:12px}
@media(max-width:1100px){
  .noctiva-settings .team-members-heading{display:none}
  .noctiva-settings .team-person,.noctiva-settings .team-owner{grid-template-columns:32px minmax(0,1fr) max-content;gap:6px 8px}
  .noctiva-settings .team-person>:nth-child(2),.noctiva-settings .team-owner>:nth-child(2){grid-column:2/4}
  .noctiva-settings .team-person>:nth-child(3),.noctiva-settings .team-owner>:nth-child(3){grid-column:2}
  .noctiva-settings .team-person>:nth-child(4),.noctiva-settings .team-owner>:nth-child(4){grid-column:3;max-width:10ch}
  .noctiva-settings .team-person>:nth-child(5),.noctiva-settings .team-owner>:nth-child(5){grid-column:2/4}
}
@media(max-width:400px){
  .noctiva-settings .team-person,.noctiva-settings .team-owner{grid-template-columns:28px minmax(0,1fr)}
  .noctiva-settings .team-person>:nth-child(n+2),.noctiva-settings .team-owner>:nth-child(n+2){grid-column:2}
  .noctiva-settings .team-person>:nth-child(4),.noctiva-settings .team-owner>:nth-child(4){max-width:none}
}
${invitationLinkOwnerCss}
`;
