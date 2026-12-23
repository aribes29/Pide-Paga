import { catalogTranslationEditor } from './catalog-translation-editor.js';
import type { Database } from './d1.js';
import { imageType, maxPhotoBytes } from './application/product.js';
import { readBody } from './read-body.js';
import {
  readTrashConfirmation,
  trashConfirmDialog,
  trashConfirmPage,
  trashConfirmTrigger,
} from './trash-confirm.js';

export const extraIdPattern = '_[a-z0-9][a-z0-9_-]{0,30}';
export const merchantExtrasPath = new RegExp(
  '^/tiendas/([a-z0-9]+(?:-[a-z0-9]+)*)/extras(?:/(nuevo|' +
    extraIdPattern +
    ')(?:/(foto|eliminar|traducciones))?)?$',
);
export const customerExtraPhotoPath = new RegExp(
  '^/comprar/([a-z0-9]+(?:-[a-z0-9]+)*)/extras/(' + extraIdPattern + ')/foto$',
);
type Scope = { slug: string; tokenHash: string; now: number };
type Reply = (body: BodyInit | null, status?: number, headers?: Record<string, string>) => Response;
type ExtraRow = {
  id: string;
  name: string;
  label: string;
  price_cents: number;
  active: number;
  sold_out: number;
  has_photo: number;
  photo_revision: number;
};
type PhotoRow = { photo: Uint8Array | number[] | ArrayBuffer; photo_type: string };
const fields =
  'id,name,label,price_cents,active,sold_out,photo_type IS NOT NULL AS has_photo,photo_revision';
const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );
const price = (n: number) =>
  new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n / 100);
const owned = `EXISTS (SELECT 1 FROM merchant_account_sessions a JOIN store_memberships m ON m.google_subject=a.google_subject
 WHERE m.store_slug=?1 AND m.access_role='owner' AND a.token_hash=?2 AND a.idle>?3 AND a.absolute>?3)`;

export const extraPhoto = (src: string, name: string, revision: number) =>
  `<img class="extra-photo" src="${escape(src + '?v=' + revision)}" alt="" width="44" height="44" loading="lazy" decoding="async" title="${escape(name)}">`;
export const extraPlaceholder =
  '<span class="extra-photo extra-placeholder" aria-hidden="true">+</span>';
export async function extraPhotoResponse(
  db: Database,
  slug: string,
  id: string,
  reply: Reply,
  scope?: Scope,
) {
  const sql =
    'SELECT photo,photo_type FROM store_extras WHERE store_slug=?1 AND id=?' +
    (scope ? '4' : '2') +
    ' AND photo_type IS NOT NULL AND ' +
    (scope ? owned : 'active=1 AND sold_out=0');
  const stmt = db.prepare(sql);
  const image = await (
    scope ? stmt.bind(slug, scope.tokenHash, scope.now, id) : stmt.bind(slug, id)
  ).first<PhotoRow>();
  if (!image) return reply(null, 404);
  const bytes =
    image.photo instanceof ArrayBuffer ? new Uint8Array(image.photo) : Uint8Array.from(image.photo);
  return reply(bytes, 200, {
    'Content-Type': image.photo_type,
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'Cross-Origin-Resource-Policy': 'same-origin',
  });
}

export async function merchantExtras(
  req: Request,
  db: Database,
  scope: Scope,
  match: RegExpExecArray,
  reply: Reply,
  wrap: (body: string) => string,
) {
  const { slug, tokenHash, now } = scope,
    url = new URL(req.url),
    base = '/tiendas/' + slug + '/extras',
    key = match[2];
  const html = { 'Content-Type': 'text/html; charset=utf-8', 'Referrer-Policy': 'same-origin' };
  const json = { 'Content-Type': 'application/json; charset=utf-8' };
  const enhanced =
    req.method === 'POST' &&
    (req.headers.get('Accept') ?? '').split(',').some((t) => t.trim() === 'application/json');
  if (match[3] === 'foto')
    return key && key !== 'nuevo' && req.method === 'GET'
      ? extraPhotoResponse(db, slug, key, reply, scope)
      : reply(null, 404);
  const render = (body: string, status = 200) => reply(wrap(body), status, html);
  if (!key) {
    if (req.method !== 'GET') return reply(null, 405, { Allow: 'GET' });
    const { results } = await db
      .prepare(
        `SELECT ${fields} FROM store_extras WHERE store_slug=?1 AND ${owned} ORDER BY label COLLATE NOCASE,id`,
      )
      .bind(slug, tokenHash, now)
      .all<ExtraRow>();
    const rows = results
      .map((row) => {
        const purge = {
          action: base + '/' + row.id + '/eliminar',
          dialogId: 'extra-purge-' + row.id,
          label: row.name,
          title: 'Eliminar extra',
          warning: 'Se eliminará «' + row.name + '» definitivamente y no irá a la papelera.',
          icon: 'bin' as const,
        };
        return `<li>${row.has_photo ? extraPhoto(base + '/' + row.id + '/foto', row.name, row.photo_revision) : extraPlaceholder}
        <span class="extra-description"><strong title="${escape(row.name)}">${escape(row.name)}</strong><small class="extra-meta"><span class="extra-list-price">${price(row.price_cents)}</span><span class="extra-state"${slug === 'noctiva' ? ` data-state="${row.active && !row.sold_out ? 'active' : 'inactive'}"` : ''}><span class="extra-inline-separator" aria-hidden="true"> · </span>${row.active ? (row.sold_out ? 'Agotado' : 'Activo') : row.sold_out ? 'Desactivado · Agotado' : slug === 'noctiva' ? 'No activo' : 'Desactivado'}</span></small></span>
        <div class="extra-row-actions"><a href="${base}/${row.id}" aria-label="Editar ${escape(row.name)}"${slug === 'noctiva' ? ' class="extra-edit-link"' : ''}>${slug === 'noctiva' ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 20l4.8-1 11-11a1.8 1.8 0 0 0 0-2.6l-1.2-1.2a1.8 1.8 0 0 0-2.6 0l-11 11z M14.5 5.8l3.7 3.7"/></svg>' : ''}Editar</a>${trashConfirmTrigger(purge)}</div>
        ${trashConfirmDialog(purge)}</li>`;
      })
      .join('');
    return render(`<section class="extras-manager">
    ${url.searchParams.get('guardado') === '1' ? '<p class="notice success" role="status" data-notice-query="guardado">Extra guardado.</p>' : ''}
    <div class="extras-list-layout">
      <a class="action-link extras-new" href="${base}/nuevo">+ Nuevo extra</a>
      ${rows ? `<ul>${rows}</ul>` : '<p>No hay extras todavía.</p>'}
    </div></section>`);
  }
  const editing = key !== 'nuevo';
  const record = editing
    ? await db
        .prepare(`SELECT ${fields} FROM store_extras WHERE store_slug=?1 AND id=?4 AND ${owned}`)
        .bind(slug, tokenHash, now, key)
        .first<ExtraRow>()
    : null;
  if (editing && !record) return reply(null, 404);
  if (match[3] === 'traducciones') {
    if (!record || !editing) return reply(null, 404);
    return catalogTranslationEditor(
      req,
      db,
      scope,
      { kind: 'extra', id: record.id, fields: { name: record.name, label: record.label } },
      reply,
      wrap,
    );
  }
  if (match[3] === 'eliminar') {
    if (!record) return reply(null, 404);
    const action = base + '/' + key + '/eliminar';
    if (req.method === 'GET')
      return render(
        trashConfirmPage(
          action,
          base,
          'Se eliminará «' + record.name + '» definitivamente y no irá a la papelera.',
        ),
      );
    if (req.method !== 'POST') return reply(null, 405, { Allow: 'GET, POST' });
    const site = req.headers.get('Sec-Fetch-Site');
    if (req.headers.get('Origin') !== url.origin || (site !== null && site !== 'same-origin'))
      return reply(null, 403);
    const invalid = await readTrashConfirmation(req);
    if (invalid) return reply(null, invalid);
    const removed = await db
      .prepare(`DELETE FROM store_extras WHERE store_slug=?1 AND id=?4 AND ${owned} RETURNING id`)
      .bind(slug, tokenHash, now, key)
      .first<{ id: string }>();
    return removed ? reply(null, 303, { Location: base }) : reply(null, 404);
  }
  const defaults = {
    name: record?.name ?? '',
    label: record?.label ?? '',
    price: record ? (record.price_cents / 100).toFixed(2).replace('.', ',') : '',
    active: record?.active ?? 1,
    soldOut: record?.sold_out ?? 0,
  };
  const desktopEdit = slug === 'noctiva';
  const photoPicker = desktopEdit
    ? '<label class="extra-desktop-file-label"><span id="extra-photo-label">Foto (opcional)</span><span class="extra-file-control"><input name="photo" type="file" accept="image/jpeg,image/png,image/webp" aria-labelledby="extra-photo-label"><span class="extra-file-button" aria-hidden="true">Cambiar foto</span><span class="extra-file-name" data-extra-file-name aria-hidden="true">Sin archivo nuevo</span></span></label>'
    : '<label>Foto (opcional) <input name="photo" type="file" accept="image/jpeg,image/png,image/webp"></label>';
  const formPage = (draft = defaults, error?: string, status = error ? 422 : 200) =>
    enhanced && error
      ? reply(JSON.stringify({ error }), status, json)
      : render(
          `<section class="extras-manager extras-edit${desktopEdit ? ' noctiva-extra-edit' : ''}"><h3>${editing ? 'Editar extra' : 'Nuevo extra'}</h3>
    <form class="extras-editor" method="post" action="${base}/${key}" enctype="multipart/form-data" data-extra-form>
    ${error ? `<p class="notice error" role="alert" data-notice-only tabindex="-1">${escape(error)}</p>` : ''}
    <label>Nombre <input name="name" required maxlength="80" value="${escape(draft.name)}"></label>
    <label>Nombre corto <input name="label" maxlength="24" placeholder="Ej. Calabaza" value="${escape(draft.label)}"></label>
    <div class="extras-price-field"><label for="extra-unit-price">Precio por unidad</label>
      <span class="extras-price-line"><input id="extra-unit-price" name="price" inputmode="decimal" aria-describedby="extra-price-unit" required maxlength="9" value="${escape(draft.price)}"><span id="extra-price-unit">(€)</span></span></div>
    <div class="extras-detail-row">
    <div class="extras-photo-field">
      ${photoPicker}
      <small aria-live="polite" data-extra-photo-status></small>
      <div data-extra-preview>${record?.has_photo ? extraPhoto(base + '/' + key + '/foto', record.name, record.photo_revision) : extraPlaceholder}</div>
    </div>
    <div class="extras-toggles">
      <label class="extras-switch"><input name="active" type="checkbox" value="1"${draft.active ? ' checked' : ''}> Activo en todos los productos</label>
      <label class="extras-switch"><input name="sold_out" type="checkbox" value="1"${draft.soldOut ? ' checked' : ''}> Producto agotado</label>
      ${editing ? `<a href="${base}/${key}/traducciones" data-i18n="Traducciones">Traducciones</a>` : ''}
    </div>
    </div>
    <div class="extras-actions"><button type="submit">Guardar extra</button><a href="${base}">Cancelar</a></div>
    </form></section>`,
          status,
        );
  if (req.method === 'GET') return formPage();
  if (req.method !== 'POST') return reply(null, 405, { Allow: 'GET, POST' });
  const site = req.headers.get('Sec-Fetch-Site'),
    type = req.headers.get('Content-Type');
  if (req.headers.get('Origin') !== url.origin || (site !== null && site !== 'same-origin'))
    return reply(null, 403);
  if (!type || !/^multipart\/form-data\s*;/i.test(type)) return reply(null, 415);
  const body = await readBody(req, maxPhotoBytes + 8192);
  if (typeof body === 'number')
    return body === 413
      ? formPage(defaults, 'La foto preparada supera el límite de 1,5 MB.', 413)
      : reply(null, body);
  let form: FormData;
  try {
    form = await new Response(body, { headers: { 'Content-Type': type } }).formData();
  } catch {
    return formPage(defaults, 'No se pudo leer el formulario. Selecciona de nuevo la foto.', 400);
  }
  const string = (name: string) => {
    const a = form.getAll(name);
    return a.length === 1 && typeof a[0] === 'string' ? a[0].trim() : '';
  };
  const draft = {
    name: string('name').slice(0, 81),
    label: string('label').slice(0, 25),
    price: string('price').slice(0, 10),
    active: Number(string('active') === '1'),
    soldOut: Number(string('sold_out') === '1'),
  };
  if (
    !draft.name ||
    draft.name.length > 80 ||
    draft.label.length > 24 ||
    ['name', 'label', 'price', 'active', 'sold_out', 'photo'].some((k) => form.getAll(k).length > 1)
  )
    return formPage(draft, 'Introduce un nombre válido para el extra.');
  const label = draft.label || draft.name;
  if (label.length > 24) return formPage(draft, 'Escribe un nombre corto de hasta 24 caracteres.');
  const decimal = /^(\d{1,6})(?:[,.](\d{1,2}))?$/.exec(draft.price);
  if (!decimal)
    return formPage(draft, 'Indica un precio a partir de 0 €, con hasta dos decimales.');
  const cents = Number(decimal[1]) * 100 + Number((decimal[2] ?? '').padEnd(2, '0'));
  const file = form.get('photo');
  if (typeof file === 'string' && file) return formPage(draft, 'Selecciona una foto válida.');
  const photo = file && typeof file !== 'string' && file.size ? await file.arrayBuffer() : null;
  const mime = photo ? imageType(new Uint8Array(photo)) : null;
  if (
    photo &&
    (photo.byteLength > maxPhotoBytes ||
      !mime ||
      mime !== (typeof file === 'string' ? null : file?.type))
  )
    return formPage(draft, 'Usa una foto válida en JPEG, PNG o WebP de hasta 1,5 MB.');
  // The write checks the current merchant role again and is scoped to the store.
  const id = editing ? key : '_' + crypto.randomUUID().replace(/-/g, '').slice(0, 29);
  const write = editing
    ? `UPDATE store_extras SET name=?5,label=?6,price_cents=?7,active=?8,sold_out=?11,photo=coalesce(?9,photo),photo_type=coalesce(?10,photo_type)
      WHERE store_slug=?1 AND id=?4 AND ${owned} RETURNING id`
    : `INSERT INTO store_extras(store_slug,id,name,label,price_cents,active,photo,photo_type,sold_out)
      SELECT ?1,?4,?5,?6,?7,?8,?9,?10,?11 WHERE ${owned} RETURNING id`;
  const result = await db
    .prepare(write)
    .bind(
      slug,
      tokenHash,
      now,
      id,
      draft.name,
      label,
      cents,
      draft.active,
      photo,
      mime ?? null,
      draft.soldOut,
    )
    .first<{ id: string }>();
  if (!result) return reply(null, 403);
  const location = base + '?guardado=1';
  return enhanced
    ? reply(JSON.stringify({ location }), editing ? 200 : 201, json)
    : reply(null, 303, { Location: location });
}

export const merchantExtrasCss = `
.extras-manager{max-width:42rem;margin:0 auto 1rem}
.extras-manager li,.extras-actions{display:flex;align-items:center;gap:.8rem}
.extras-list-layout{display:grid;grid-template-columns:minmax(0,1fr) max-content;gap:clamp(.4rem,2vw,1rem);align-items:start}
.extras-list-layout>:is(ul,p){grid-area:1/1;margin:0}
.merchant-ui .extras-list-layout .extras-new{grid-area:1/2;min-height:44px;margin:6px 0 0;padding:.45rem .7rem;justify-content:center;text-align:center;text-decoration:none;font-weight:750}
.extras-manager li>span:not(.extra-photo){min-width:0;overflow-wrap:anywhere}
/* Keep the create action above the cards on narrow screens so it never reserves a side column. */
@media(max-width:799px){
  .extras-list-layout{grid-template-columns:minmax(0,1fr)}
  .extras-list-layout>:is(ul,p){grid-area:2/1}
  .merchant-ui .extras-list-layout .extras-new{grid-area:1/1;justify-self:end;margin:0}
}
@media(max-width:480px){
  .merchant-ui .extras-list-layout .extras-new{font-size:.875rem}
  .extras-list-layout li{display:grid;grid-template-columns:36px minmax(0,1fr);column-gap:.45rem;row-gap:0;padding:.45rem}
  .extras-list-layout li>.extra-photo{height:36px;width:36px}
  .extras-list-layout .extra-row-actions{grid-column:1/-1}
}
.extras-manager ul{list-style:none;padding:0;display:grid;gap:.45rem}
.extras-manager li{padding:.5rem .7rem;border:1px solid var(--line,#ddd);border-radius:12px}
.extras-manager li small{display:block}
.extra-list-price{white-space:nowrap;font-variant-numeric:tabular-nums}
@media(min-width:800px){
  .extras-manager:has(.extras-list-layout){max-width:54rem}
  .extras-list-layout li{background:var(--surface,#fff)}
  .extras-list-layout .extra-description{display:grid;grid-template-columns:minmax(0,1fr) 8.5rem 4.65rem;flex:1;align-items:center;column-gap:.6rem}
  .extras-list-layout .extra-description strong{min-width:0;overflow-wrap:anywhere}
  .extras-list-layout li .extra-meta{display:contents}
  .extra-list-price{grid-column:3;grid-row:1;font-size:.95rem;font-weight:650;text-align:end}
  .extra-state{grid-column:2;grid-row:1;font-size:.85rem;white-space:nowrap;justify-self:end;text-align:end}
  .extra-inline-separator{display:none}
}
.extra-row-actions{display:flex;align-items:center;gap:.45rem;margin-inline-start:auto;flex:none}
.extra-row-actions a{padding:.45rem}
.extra-row-actions .trash-purge{min-width:44px;min-height:44px}
.extras-manager .extra-row-actions .trash-purge svg{width:26px;height:26px}
.extras-toggles{display:flex;align-items:center;flex-wrap:wrap;gap:.25rem 1rem}

.extras-manager form{display:grid;gap:.75rem}
.extras-detail-row{display:contents}
.extras-manager [data-extra-photo-status]:empty{display:none}
.extras-price-line{display:flex;gap:.45rem;align-items:center}
.extras-price-line>input{width:5.5rem;max-width:calc(100% - 2.15rem);min-width:0;min-height:44px;box-sizing:border-box;text-align:center}
.extras-price-line>span{white-space:nowrap}
.extras-price-line>span{font-weight:700}
.extras-photo-field{display:grid;grid-template-columns:minmax(0,1fr) 44px;grid-template-areas:'photo preview' 'status preview';align-items:end;column-gap:clamp(.65rem,2vw,2rem);min-width:0}
.extras-photo-field label{grid-area:photo;min-width:0}
.extras-photo-field label>input{width:100%;min-width:0}
.extras-photo-field [data-extra-preview]{grid-area:preview;align-self:end;height:44px}
.extras-photo-field [data-extra-photo-status]{grid-area:status;margin:0}
.extras-editor .extras-toggles{display:grid;gap:.12rem;justify-content:start}
.extras-editor .extras-switch{min-height:36px}
.extras-editor .extras-actions{justify-content:center;flex-wrap:wrap;gap:clamp(1rem,7vw,7rem);padding-top:.35rem}
.extras-editor .extras-actions button,.extras-editor .extras-actions a{min-height:44px}
.extras-editor .extras-actions a{display:inline-flex;align-items:center}
@media(min-width:800px){
  .extras-edit{max-width:48rem}
  .extras-edit h3{margin:0 0 .45rem}
  .extras-edit .extras-editor{grid-template-columns:minmax(0,1.8fr) minmax(0,1fr) minmax(8.5rem,.75fr);gap:clamp(.7rem,2vh,1.35rem) .85rem;padding:.75rem 1rem}
  .extras-editor label{margin:0;min-width:0}
  .extras-editor>label,.extras-price-field{display:flex;flex-direction:column;justify-content:space-between;gap:.35rem}
  .extras-editor label>input:not([type=checkbox]){min-height:44px}
  .extras-editor .notice,.extras-editor .extras-actions{grid-column:1/-1}
  .extras-editor .notice{margin:0}
  .extras-editor .extras-photo-field{grid-column:1;padding-inline-end:.65rem}
  .extras-editor .extras-toggles{grid-column:2/-1;border-inline-start:1px solid var(--line);padding-inline-start:clamp(.6rem,1.4vw,1.15rem);align-content:center}
  .extras-editor .extras-actions{padding-top:clamp(.35rem,1.8vh,1rem)}
}

.extras-manager .extras-switch{display:flex;align-items:center;gap:.45rem}
.extras-manager .extras-switch input{width:auto;min-height:0;margin:0}
.extra-photo{display:inline-grid;place-items:center;flex:none;width:44px;height:44px;object-fit:cover;border-radius:50%;background:var(--soft,#eee)}
.extra-placeholder{font-size:1.15rem;border:1px solid var(--line,#ddd)}
`;
