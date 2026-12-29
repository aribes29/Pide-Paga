import { brandWordmark, faviconLink } from './brand.js';
import { noticeAssets } from './platform-notices.js';
import { paletteLabels, platformThemeLink } from './platform-theme.js';
import type { PlatformUser } from './platform-users.js';
import type { ArchivedStore } from './store-trash.js';
import type { sbomSummary } from './platform-sbom.js';
import type { PlatformTheme } from './platform-theme.js';
import type { OwnerInvite, platformReport } from './platform-ops.js';
import type { ApiUsageReport } from './platform-api-usage.js';
import { sessionPolicyBounds, type SessionPolicy } from './platform-session-policy.js';
const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );
export const platformCentre = '/mis-tiendas/pide-paga';
const date = new Intl.DateTimeFormat('es-ES', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Europe/Madrid',
});
import { DELIVERY_RADIUS_CEILING } from './platform-delivery-policy.js';

const hidden = (key: string, value: string) =>
  `<input type="hidden" name="${key}" value="${esc(value)}">`;
const part = (n: number, name: string, small: string, body: string, open: number) =>
  `<details name="platform-sections" class="platform-section" id="seccion-${n}"${n === open ? ' open' : ''}><summary><span class="platform-number">${n}</span><span><strong>${name}</strong><small>${small}</small></span><i aria-hidden="true"></i></summary><div class="platform-section-body">${body}</div></details>`;
const table = (heads: string[], rows: string[][]) =>
  `<div class="platform-table"><table><thead><tr>${heads.map((h) => '<th scope="col">' + h + '</th>').join('')}</tr></thead><tbody>${rows.map((row) => '<tr>' + row.map((value) => '<td>' + value + '</td>').join('') + '</tr>').join('')}</tbody></table></div>`;
const ms = (value: number) =>
  value > 30000 ? 'Más de 30 s' : '≤ ' + new Intl.NumberFormat('es-ES').format(value) + ' ms';
export function ownershipPanel(invitations: readonly OwnerInvite[], notice = '') {
  return (
    (notice ? `<p data-notice-only role="status">${esc(notice)}</p>` : '') +
    invitations
      .map(
        (i) =>
          `<section class="ownership-invite"><h2>Encargo de ${esc(i.name)}</h2><p>Al aceptar, sustituirás al encargado anterior. La invitación vence el ${date.format(i.expires_at)}.</p><form method="post" action="/mis-tiendas" data-full-navigation>${hidden('action', 'accept-owner')}${hidden('store', i.slug)}<button>Aceptar el encargo</button></form></section>`,
      )
      .join('')
  );
}
type Shop = { slug: string; name: string; products: number; orders: number };
export type PlatformPanelFeedback = {
  field: string;
  draft?: string;
  rowDraft?: Record<string, string>;
  themeDraft?: PlatformTheme;
};
export function platformPanel(
  stores: readonly Shop[],
  grants: readonly { slug: string; email: string }[],
  report: Awaited<ReturnType<typeof platformReport>>,
  theme: PlatformTheme,
  selected: string | null,
  open: number,
  notice = '',
  error = false,
  fee = '',
  feeError = false,
  sbom?: Awaited<ReturnType<typeof sbomSummary>>,
  trash?: { stores: ArchivedStore[]; page: number; next: boolean },
  user?: PlatformUser,
  maxRadius = DELIVERY_RADIUS_CEILING,
  radiusDraft?: string,
  apiUsage?: ApiUsageReport,
  feedback?: PlatformPanelFeedback,
  improvementHtml = '',
  sessionPolicies: readonly SessionPolicy[] = [],
  merchantSse = false,
) {
  const value = (id: string, original = '') =>
    feedback?.rowDraft?.[id] ?? (feedback?.field === id ? (feedback.draft ?? original) : original);
  const fieldAttrs = (id: string, help = '') => {
    const invalid = feedback?.field === id;
    const described = [help, invalid ? 'admin-error-' + id : ''].filter(Boolean).join(' ');
    return (
      (invalid ? ' data-admin-error-focus aria-invalid="true" autofocus' : '') +
      (described ? ' aria-describedby="' + esc(described) + '"' : '')
    );
  };
  const fieldError = (id: string, text = notice) =>
    feedback?.field === id
      ? `<small class="platform-field-error" id="admin-error-${esc(id)}">${esc(text)}</small>`
      : '';
  const shownTheme = feedback?.themeDraft ?? theme;
  const shops = stores.filter((s) => s.slug !== 'pide-paga');
  const current = shops.find((s) => s.slug === selected) ?? shops[0];
  const pending = current && report.pending.find((i) => i.slug === current.slug);
  const owner = current && report.owners.find((i) => i.slug === current.slug);
  const form = (action: string, body: string) =>
    `<form method="post" action="${platformCentre}">${hidden('action', action)}${hidden('store', current?.slug ?? '')}${body}</form>`;
  const shopList = shops.length
    ? `<form method="get" action="${platformCentre}" data-platform-picker><label for="platform-shop">Tienda</label><div class="platform-form-row"><select id="platform-shop" name="tienda">${shops.map((s) => `<option value="${esc(s.slug)}"${s === current ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select><button>Ver tienda seleccionada</button></div></form>`
    : '<p>Todavía no hay tiendas comerciales.</p>';
  const people = grants.filter((g) => g.slug === current?.slug);
  const tools = current
    ? `<div class="platform-shop-actions"><p><strong>${esc(current.name)}</strong> · ${current.products} productos · ${current.orders} pedidos</p>
  <a href="/tiendas/${encodeURIComponent(current.slug)}">Entrar en ${esc(current.name)}</a>
  <p>Encargado actual: ${owner?.email ? esc(owner.email) : owner ? 'Correo aún no verificado' : 'Sin encargado asignado'}.</p>
  ${pending ? `<p>Invitación pendiente: ${esc(pending.email)} · vence el ${date.format(pending.expires_at)}.</p>${form('cancel-owner', '<button>Retirar invitación</button>')}` : ''}
  ${form('invite-owner', '<label for="owner-email">Correo de Google del nuevo encargado</label><div class="platform-form-row"><input id="owner-email" type="email" name="email" maxlength="254" required value="' + esc(value('owner-email')) + '"' + fieldAttrs('owner-email') + '><button>Preparar invitación</button></div>' + fieldError('owner-email') + '<small>No se envía un correo. El destinatario verá la invitación en Mis tiendas al iniciar sesión y debe aceptarla. Hasta entonces, el encargado actual conserva el acceso.</small>')}
  ${people.length ? `<h3>Accesos de personal del panel anterior</h3><ul>${people.map((g) => `<li>${form('revoke', hidden('email', g.email) + esc(g.email) + ' <button>Retirar permiso</button>')}</li>`).join('')}</ul>` : ''}
  <p><a class="platform-danger" href="${platformCentre}?borrar=${encodeURIComponent(current.slug)}">Borrar tienda</a></p></div>`
    : '';
  const storeTrash = trash
    ? `<section class="platform-shop-actions" id="papelera-tiendas"><h3>Papelera de tiendas</h3>
    <p>Las tiendas de la papelera están ocultas y no aceptan pedidos. Al recuperarlas vuelven a estar disponibles con sus datos y enlaces.</p>
    ${
      trash.stores.length
        ? table(
            ['Tienda', 'Enviada a la papelera', 'Acción'],
            trash.stores.map((s) => [
              esc(s.name),
              date.format(s.platform_trashed_at),
              `<form method="post" action="${platformCentre}">${hidden('action', 'restore-store')}${hidden('store', s.slug)}${hidden('archived_at', String(s.platform_trashed_at))}
      <button aria-label="Recuperar ${esc(s.name)}">Recuperar</button></form>`,
            ]),
          )
        : '<p>No hay tiendas en la papelera.</p>'
    }
    <nav aria-label="Páginas de la papelera">${trash.page > 1 ? `<a href="${platformCentre}?papelera=${trash.page - 1}#papelera-tiendas">← Más recientes</a> ` : ''}
    ${trash.next ? `<a href="${platformCentre}?papelera=${trash.page + 1}#papelera-tiendas">Más antiguas →</a>` : ''}</nav></section>`
    : '';
  const feeForm = `<form class="platform-shop-actions" method="post" action="${platformCentre}">
    ${hidden('action', 'set-order-fee')}<label for="order-fee">Tarifa de referencia por pedido (€)</label>
    <div class="platform-form-row"><input id="order-fee" name="fee" inputmode="decimal" maxlength="9" value="${esc(fee)}" required${fieldAttrs('order-fee')}${feeError && !feedback ? ' aria-invalid="true" aria-describedby="fee-error"' : ''}><button>Guardar tarifa</button></div>
    ${feeError ? (feedback ? fieldError('order-fee', 'Introduce un importe válido en euros, con un máximo de dos decimales.') : '<small id="fee-error" class="platform-field-error">Introduce un importe válido en euros, con un máximo de dos decimales.</small>') : ''}
    <small>Solo se guarda como referencia. No se cobra ni modifica los precios o pedidos.</small></form>`;
  const radiusForm = `<form class="platform-shop-actions" method="post" action="${platformCentre}" id="limite-de-reparto">
    ${hidden('action', 'set-delivery-radius')}<label for="platform-radius">Radio máximo de reparto (km)</label>
    <div class="platform-form-row"><input id="platform-radius" name="max_km" type="number" inputmode="numeric" min="1" max="${DELIVERY_RADIUS_CEILING}" step="1" required
      value="${esc(radiusDraft ?? String(maxRadius))}"${fieldAttrs('platform-radius', 'platform-radius-help')}><button>Guardar límite</button></div>
    ${fieldError('platform-radius')}
    <small id="platform-radius-help">Límite general de 1 a ${DELIVERY_RADIUS_CEILING} km. No modifica radios guardados ni pedidos. Si alguna tienda ya supera el nuevo límite, ajusta antes su radio.</small></form>`;
  const sessionLabels = {
    customer: 'Cliente normal',
    remembered: 'Cliente · Recordarme',
    merchant: 'Tienda · Empleados y administradores',
  };
  const durationTip =
    'La duración por inactividad y la duración máxima se aplican solo a nuevos inicios de sesión.';
  const intervalTip =
    'Se actualiza en la siguiente comprobación. Las comprobaciones pasivas no prolongan la sesión.';
  const returnTip =
    'También se comprueba al volver a la pestaña; cada pedido se valida en el servidor.';
  const sessionTip = (id: string, title: string, message: string) =>
    '<span class="session-tip"><button class="session-tip-trigger" type="button" aria-label="Información: ' +
    esc(title) +
    '" aria-describedby="' +
    id +
    '" aria-controls="' +
    id +
    '" aria-expanded="false" data-session-tip="' +
    id +
    '">ⓘ</button>' +
    '<span class="session-tooltip" id="' +
    id +
    '" role="tooltip" popover="manual" hidden><strong>' +
    esc(title) +
    ':</strong> ' +
    esc(message) +
    '</span></span>';
  const sessionIcons = {
    customer:
      '<circle cx="12" cy="8" r="3" fill="currentColor"/><path d="M5 19v-2a7 7 0 0 1 14 0v2Z" fill="currentColor"/>',
    remembered:
      '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 6v6l4 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    merchant:
      '<circle cx="12" cy="8" r="3" fill="currentColor"/><circle cx="5" cy="10" r="2" fill="currentColor"/><circle cx="19" cy="10" r="2" fill="currentColor"/><path d="M7 19v-2a5 5 0 0 1 10 0v2ZM2 19v-2a4 4 0 0 1 4-4v6ZM18 19v-6a4 4 0 0 1 4 4v2Z" fill="currentColor"/>',
  };
  const sessions =
    '<table class="session-policy-table" aria-label="Políticas de sesión"><thead><tr>' +
    '<th scope="col" class="session-mode-heading">Modo</th>' +
    '<th scope="col">Inactividad (min)' +
    sessionTip('session-tip-duration', 'Duración e inactividad', durationTip) +
    '</th>' +
    '<th scope="col">Máximo total (min)</th>' +
    '<th scope="col">Consulta (s)' +
    sessionTip('session-tip-interval', 'Intervalo de consulta', intervalTip) +
    '</th>' +
    '<th scope="col" class="session-save-heading" aria-label="Acciones"></th></tr></thead><tbody>' +
    sessionPolicies
      .map((policy) => {
        const bounds = sessionPolicyBounds(policy.kind);
        const formId = 'session-form-' + policy.kind;
        const input = (
          field: 'idle_minutes' | 'absolute_minutes' | 'poll_seconds',
          label: string,
          min: number,
          max: number,
        ) => {
          const id = 'session-' + policy.kind + '-' + field;
          return (
            '<td class="session-policy-value"><label class="session-sr-only" for="' +
            id +
            '">' +
            esc(sessionLabels[policy.kind] + ' · ' + label) +
            '</label><input type="number" inputmode="numeric" id="' +
            id +
            '" name="' +
            field +
            '" form="' +
            formId +
            '" min="' +
            min +
            '" max="' +
            max +
            '" step="1" required value="' +
            esc(value(id, String(policy[field]))) +
            '"' +
            fieldAttrs(id) +
            '>' +
            fieldError(id) +
            '</td>'
          );
        };
        const rowTip =
          policy.kind === 'merchant'
            ? sessionTip(
                'session-tip-merchant',
                'Tienda',
                merchantSse
                  ? 'SSE activo (cada 3 s); el intervalo de consulta se usa como respaldo.'
                  : 'Consulta periódica; SSE no está habilitado en este entorno.',
              )
            : sessionTip('session-tip-' + policy.kind, 'Al volver a la pestaña', returnTip);
        return (
          '<tr class="session-policy-row" data-session-policy="' +
          policy.kind +
          '">' +
          '<th scope="row" class="session-policy-mode"><span class="session-mode-content"><span class="session-mode-icon session-mode-' +
          policy.kind +
          '"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
          sessionIcons[policy.kind] +
          '</svg></span><span class="session-mode-label">' +
          (policy.kind === 'merchant'
            ? 'Tienda · Empleados y <span class="session-mode-tail">administradores' +
              rowTip +
              '</span>'
            : esc(sessionLabels[policy.kind]) + rowTip) +
          '</span></span></th>' +
          input('idle_minutes', 'Inactividad (min)', 1, bounds.maxMinutes) +
          input('absolute_minutes', 'Máximo total (min)', 1, bounds.maxMinutes) +
          input('poll_seconds', 'Consulta (s)', bounds.minPoll, bounds.maxPoll) +
          '<td class="session-policy-save"><form id="' +
          formId +
          '" method="post" action="' +
          platformCentre +
          '">' +
          hidden('action', 'set-session-policy') +
          hidden('kind', policy.kind) +
          '<button class="session-save-button" type="submit">Guardar</button></form></td></tr>'
        );
      })
      .join('') +
    '</tbody></table>';
  const health = report.health.length
    ? table(
        ['Pantalla o ruta', 'Solicitudes', 'Mediana', 'p95', 'Errores 5xx'],
        report.health.map((r) => [
          esc(r.route),
          String(r.hits),
          ms(r.p50),
          ms(r.p95),
          String(r.errors),
        ]),
      )
    : '<p>Aún no hay mediciones. Empezarán a aparecer al usar la plataforma.</p>';
  const security = report.security.length
    ? table(
        ['Ruta', 'Respuesta', 'Veces'],
        report.security.map((r) => [
          esc(r.route),
          r.status === 401
            ? '401 · Sin sesión'
            : r.status === 403
              ? '403 · Acceso denegado'
              : '429 · Límite alcanzado',
          String(r.hits),
        ]),
      )
    : '<p>No se han registrado respuestas 401, 403 ni 429 en este periodo.</p>';
  const who = user
    ? `<div class="platform-shop-actions">
    ${
      !user.known
        ? '<p>No hay una cuenta ni una invitación registrada para este correo.</p>'
        : `
    <p><strong>${esc(user.email)}</strong> · ${user.blockedAt !== null ? 'Acceso revocado' : 'Cuenta sin bloqueo global'}</p>
    <p>Sesiones vigentes: ${user.clientSessions} de cliente · ${user.merchantSessions} de tienda.</p>
    ${
      user.roles.length
        ? table(
            ['Rol asignado', 'Tienda'],
            user.roles.map((r) => [esc(r.role), r.store ? esc(r.store) : '—']),
          )
        : '<p>Sin rol de tienda registrado.</p>'
    }
    <p>Última autenticación con Google: cliente ${user.customerLogin === null ? 'sin registro' : date.format(user.customerLogin)} · tienda ${user.merchantLogin === null ? 'sin registro' : date.format(user.merchantLogin)}.</p>
    <h4>Actividad reciente</h4>
    ${
      user.activity.length
        ? table(
            ['Fecha', 'Modo', 'Ruta general'],
            user.activity.map((a) => [
              date.format(a.seen_at),
              a.mode === 'customer' ? 'Cliente' : 'Tienda',
              esc(a.route),
            ]),
          )
        : '<p>No hay actividad reciente registrada.</p>'
    }
    ${
      user.protected
        ? '<p>La cuenta de administración de plataforma está protegida.</p>'
        : user.blockedAt === null
          ? `
      <form method="post" action="${platformCentre}#usuarios-plataforma">${hidden('action', 'revoke-user')}${hidden('email', user.email)}
        <label for="confirm-revoke-email">Escribe el correo para revocar el acceso</label>
        <div class="platform-form-row"><input id="confirm-revoke-email" name="confirm_email" type="email" required maxlength="254" autocomplete="off" value="${esc(value('confirm-revoke-email'))}"${fieldAttrs('confirm-revoke-email')}>
        <button class="platform-danger">Revocar acceso y cerrar sesiones</button></div>${fieldError('confirm-revoke-email')}
        <small>Bloquea nuevos inicios de sesión en todos los modos. No borra pedidos ni datos de las tiendas.</small>
      </form>`
          : ''
    }`
    }</div>`
    : '';
  const users = `<section class="platform-shop-actions" id="usuarios-plataforma"><h3>Usuarios y accesos</h3>
    <form method="post" action="${platformCentre}#usuarios-plataforma">${hidden('action', 'lookup-user')}
      <label for="lookup-user-email">Correo del usuario</label><div class="platform-form-row">
      <input id="lookup-user-email" name="email" type="email" maxlength="254" value="${esc(value('lookup-user-email', user?.email ?? ''))}" required autocomplete="off"${fieldAttrs('lookup-user-email')}><button>Consultar usuario</button>
      </div>${fieldError('lookup-user-email')}</form>${who}</section>`;
  const inventories = sbom
    ? `<section class="platform-shop-actions" id="inventario-sbom"><h3>Inventario de dependencias (SBOM)</h3>
    <p>Descarga el inventario npm en CycloneDX. «Completo» incluye también las herramientas de desarrollo y compilación.</p>
    ${table(
      ['Versión', 'Commit', 'Generado', 'Descargar JSON'],
      [sbom.active, ...sbom.history].map((r, i) => {
        const href = platformCentre + '?sbom=' + encodeURIComponent(r.id);
        return [
          esc(r.release) + (i === 0 ? ' <strong>· Actual</strong>' : ''),
          r.commit_sha
            ? `<code title="${esc(r.commit_sha)}">${esc(r.commit_sha.slice(0, 12))}</code>`
            : 'Sin commit verificable',
          date.format(Date.parse(r.generated_at)),
          `<a href="${href}&amp;alcance=runtime" download>Ejecución (${r.runtime_count})</a> · <a href="${href}&amp;alcance=complete" download>Completo (${r.complete_count})</a>`,
        ];
      }),
    )}
    ${sbom.history.length ? '' : '<p>Aún no se han archivado versiones anteriores en este entorno.</p>'}
    <nav aria-label="Páginas del inventario">${sbom.page > 1 ? `<a href="${platformCentre}?sbom-pagina=${sbom.page - 1}#inventario-sbom">← Más recientes</a> ` : ''}
    ${sbom.next ? `<a href="${platformCentre}?sbom-pagina=${sbom.page + 1}#inventario-sbom">Más antiguas →</a>` : ''}</nav></section>`
    : '';
  const audit = report.audit.length
    ? table(
        ['Fecha', 'Quién', 'Acción', 'Destino', 'Resultado'],
        report.audit.map((r) => [
          date.format(r.happened_at),
          esc(r.actor),
          esc(r.action),
          esc(r.target),
          esc(r.result),
        ]),
      )
    : '<p>Todavía no se han registrado cambios de administración.</p>';
  const usage = apiUsage
    ? `<p>Consumo registrado por Pide-Paga; los usos en otros entornos o aplicaciones de la misma cuenta no se incluyen. Cloudflare reserva tiempo antes de solicitar y Google reserva caracteres antes de traducir. La cuota del proveedor no equivale al margen disponible de esta plataforma.</p>
  <div class="platform-table"><table><thead><tr>${['API', 'Consumo local', 'Cuota gratuita de referencia', 'Límite Pide-Paga', 'Disponible local', 'Reinicio local', 'Estado', 'Coste facturado'].map((h) => '<th scope="col">' + h + '</th>').join('')}</tr></thead><tbody>${apiUsage.rows.map((r) => '<tr data-api-usage="' + esc(r.id) + '">' + r.cells.map((c) => '<td>' + esc(c) + '</td>').join('') + '</tr>').join('')}</tbody></table></div>
  <form method="post" action="${platformCentre}" class="platform-shop-actions">${hidden('action', 'set-api-budget')}<label for="api-budget">Presupuesto global mensual (€)</label><div class="platform-form-row"><input id="api-budget" name="budget" inputmode="decimal" maxlength="9" value="${esc(value('api-budget', apiUsage.budgetCents === null ? '' : (apiUsage.budgetCents / 100).toFixed(2)))}" required${fieldAttrs('api-budget')}><button>Guardar presupuesto</button></div>${fieldError('api-budget')}<small>El presupuesto no activa proveedores ni planes de pago. Cero permite las cuotas gratuitas verificadas.</small></form><p data-api-spend-summary>${esc(apiUsage.spendSummary)}</p><p><strong>Total facturado (mes): no disponible.</strong> Las reservas son límites preventivos de gasto, no facturas. Los servicios de facturación no están conectados.</p>
  <small data-api-updated>Última lectura: ${esc(apiUsage.updatedAt)} · se actualiza cada 15 s mientras esta sección esté abierta.</small><button type="button" data-api-refresh>Actualizar consumo</button>`
    : '<p>Contadores no disponibles.</p>';
  const appearance = `<p>Solo cambia el inicio de sesión, los dos listados de tiendas y este panel. Cada comercio conserva su propia apariencia.</p><form method="post" action="${platformCentre}" data-platform-theme>${hidden('action', 'theme')}
  <div class="platform-palettes">${(['night', 'day'] as const)
    .map(
      (
        mode,
      ) => `<fieldset data-palette><legend>${mode === 'night' ? 'Modo noche' : 'Modo claro'}</legend>
  <div class="platform-swatches">${(Object.keys(paletteLabels) as Array<keyof typeof paletteLabels>).map((key) => `<label>${paletteLabels[key]} <input id="${mode}-${key}" type="color" name="${mode}-${key}" data-swatch="${key}" value="${esc(shownTheme[mode][key])}"${fieldAttrs(mode + '-' + key)}>${fieldError(mode + '-' + key)}</label>`).join('')}</div>
  <div class="platform-preview" data-platform-preview><div><strong>Pide-Paga</strong><small>Acceso y listados</small><span>Continuar</span></div></div></fieldset>`,
    )
    .join('')}</div><button>Guardar apariencia</button></form>`;
  return `<!doctype html><html lang="es" class="platform-skin platform-admin"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Administración · Pide-Paga</title>${faviconLink}${noticeAssets}${platformThemeLink}<script type="module" src="/administracion-plataforma.js"></script></head><body>
  <main class="platform-dashboard"><header class="platform-dashboard-head"><div>${brandWordmark}<p class="platform-kicker">Administración privada</p><h1>Administración de Pide-Paga</h1></div>
  <a class="platform-trash-shortcut" href="${platformCentre}?papelera=1#papelera-tiendas"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V3h8v3m3 0-1 15H6L5 6m5 4v7m4-7v7"/></svg>Papelera de tiendas</a></header>
  ${notice === 'Tarifa actualizada' ? '<p role="status">Tarifa actualizada</p>' : notice ? `<p ${error ? 'role="alert"' : 'role="status"'} data-notice-only>${esc(notice)}</p>` : ''}
  ${part(1, 'Rendimiento', 'Tiempos de respuesta y errores técnicos', '<p>Últimas 24 franjas horarias. La mediana y el p95 son límites aproximados del tiempo de servidor.</p>' + health, open)}
  ${part(2, 'Seguridad', 'Accesos rechazados y límites', '<p>Últimas 24 franjas horarias. Un rechazo aislado no demuestra un ataque. Se agrupan rutas y códigos HTTP sin guardar IP, consultas ni datos de pedidos.</p>' + security + users + inventories, open)}
  ${part(3, 'Tiendas', 'Acceso, encargado y borrado', shopList + tools + '<p>Pide-Paga · Administración está protegida y no se puede borrar ni reasignar desde aquí.</p>' + radiusForm + storeTrash + feeForm, open)}
  ${part(4, 'Auditoría', 'Quién cambió qué y cuándo', audit, open)}
  ${part(5, 'Apariencia de la plataforma', 'Paletas para el inicio, listados y administración', appearance, open)}
  ${part(6, 'Consumo de API', 'Cuotas gratuitas, consumo, reinicio y coste', usage, open)}
  ${part(7, 'Solicitudes de mejora', 'Peticiones de los comercios y estado', improvementHtml, open)}
  ${part(8, 'Sesiones', 'Duración, inactividad y comprobación', sessions, open)}
  <footer><a href="/mis-tiendas">← Volver a Mis tiendas</a><form method="post" action="/auth/google/salir"><button>Cerrar sesión</button></form></footer>
  </main></body></html>`;
}
