import type { Database } from './d1.js';
import { readBody } from './read-body.js';
import {
  catalogLanguages,
  escapeCatalog as e,
  readCatalogCopy,
  missingCatalogSchema,
  normalizeNoctivaIngredients,
  type CatalogField,
  type CatalogValues,
} from './catalog-copy.js';
import type { Language } from './language.js';

type Scope = { slug: string; tokenHash: string; now: number };
type Reply = (body: BodyInit | null, status?: number, headers?: Record<string, string>) => Response;
type Target = {
  kind: 'product' | 'extra' | 'product_extra';
  id: string;
  fields: Partial<Record<CatalogField, string>>;
  productExtras?: readonly { id: string; name: string }[];
};
const labels = {
  name: 'Nombre',
  label: 'Nombre corto',
  description: 'Descripción',
  ingredients: 'Ingredientes',
  summary: 'Resumen',
};
const languageNames = {
  es: 'Español',
  ca: 'Català',
  en: 'English',
  fr: 'Français',
  de: 'Deutsch',
  nl: 'Nederlands',
};
const owned = `EXISTS (SELECT 1 FROM merchant_account_sessions a JOIN store_memberships m ON m.google_subject=a.google_subject
  WHERE m.store_slug=?1 AND m.access_role='owner' AND a.token_hash=?2 AND a.idle>?3 AND a.absolute>?3)`;
const html = { 'Content-Type': 'text/html; charset=utf-8', 'Referrer-Policy': 'same-origin' };
export async function catalogTranslationEditor(
  req: Request,
  db: Database,
  scope: Scope,
  target: Target,
  reply: Reply,
  wrap: (body: string) => string,
) {
  const url = new URL(req.url);
  const requested = url.searchParams.get('idioma') ?? 'en';
  if (!catalogLanguages.includes(requested as Language)) return reply(null, 400);
  const lang = requested as Language;
  const extra = url.searchParams.get('extra');
  const query = (language: Language) =>
    new URLSearchParams({ idioma: language, ...(extra ? { extra } : {}) }).toString();
  const { slug, tokenHash, now } = scope;
  const fields = Object.entries(target.fields) as [CatalogField, string][];
  const snapshot = JSON.stringify(target.fields);
  const copy = await readCatalogCopy(db, slug, [target.id]);
  const max = (field: CatalogField) => (field === 'name' ? 120 : field === 'label' ? 80 : 1000);
  const render = (error = '', status = 200) =>
    reply(
      wrap(`<section class="extras-manager"><h3>Traducciones de la carta</h3>
    <p><a href="/tiendas/${e(slug)}/traducciones">Traducción automática de la tienda</a></p>
    <p>Selecciona un idioma. Revisa las traducciones, especialmente los ingredientes. Si un campo queda vacío se muestra el texto original. Si cambias el texto original, se deberá revisar de nuevo.</p>
    ${error ? '<p class="notice error" role="alert">' + e(error) + '</p>' : ''}
    ${url.searchParams.get('guardado') === '1' ? '<p class="notice success" role="status">Traducciones guardadas.</p>' : ''}
    <nav aria-label="Idiomas">${catalogLanguages.map((l) => `<a href="?${e(query(l))}"${lang === l ? ' aria-current="true"' : ''}>${languageNames[l]}</a> · `).join('')}</nav>
    <form method="post" class="extras-editor" action="?${e(query(lang))}"><input type="hidden" name="source" value="${e(snapshot)}">
    ${fields
      .map(([field, source]) => {
        const fallback =
          slug === 'noctiva' && field === 'ingredients'
            ? normalizeNoctivaIngredients(source)
            : source;
        const value = copy.variants(target.kind, target.id, field, source, fallback)[lang];
        const state = copy.reviewState(target.kind, target.id, field, source, lang);
        const status =
          state === 'stale-manual'
            ? 'Traducción manual anterior desactualizada: revisa la nueva versión.'
            : state === 'automatic'
              ? 'Traducción automática sin revisión.'
              : '';
        return `<label>${labels[field]}<small>Original: ${e(source)}</small>${status ? '<small>' + e(status) + '</small>' : ''}<textarea name="${field}" rows="2" maxlength="${max(field)}">${e(value === fallback ? '' : value)}</textarea></label>`;
      })
      .join('')}
    <label><input type="checkbox" name="reviewed" value="1" required> He revisado las traducciones.</label>
    <button type="submit">Guardar traducciones</button> <a href="${e(extra ? url.pathname + '?idioma=' + lang : url.pathname.replace(/\/traducciones$/, ''))}">Volver</a>
    </form>
    ${target.productExtras?.length ? '<h3>Extras de este producto</h3><ul>' + target.productExtras.map((x) => '<li><a href="?' + e(new URLSearchParams({ idioma: lang, extra: x.id }).toString()) + '">' + e(x.name) + '</a></li>').join('') + '</ul>' : ''}
    </section>`),
      status,
      html,
    );
  if (req.method === 'GET') return render();
  if (req.method !== 'POST') return reply(null, 405, { Allow: 'GET, POST' });
  const site = req.headers.get('Sec-Fetch-Site');
  if (req.headers.get('Origin') !== url.origin || (site !== null && site !== 'same-origin'))
    return reply(null, 403);
  if (
    req.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !==
    'application/x-www-form-urlencoded'
  )
    return reply(null, 415);
  const body = await readBody(req, 48 * 1024);
  if (typeof body === 'number') return reply(null, body);
  const form = new URLSearchParams(await body.text());
  if (form.getAll('source').length !== 1 || form.get('source') !== snapshot)
    return render('El texto original ha cambiado. Revisa los datos antes de guardar.', 409);
  if (form.getAll('reviewed').length !== 1 || form.get('reviewed') !== '1')
    return render('Confirma que has revisado las traducciones.', 422);
  const values: CatalogValues = {};
  for (const [field, source] of fields) {
    const v = form.getAll(field);
    if (v.length !== 1 || v[0].length > max(field))
      return render('Revisa la longitud de los campos.', 422);
    values[field] = { source, value: v[0].trim() };
  }
  // SQL checks current owner AND exact source in the same statement as the write.
  const args = [slug, tokenHash, now, target.id, lang, JSON.stringify(values)] as const;
  try {
    const result =
      target.kind === 'product'
        ? await db
            .prepare(
              `INSERT INTO store_catalog_translations(store_slug,entity_kind,entity_id,language,data)
        SELECT ?1,'product',?4,?5,?6 WHERE ${owned}
        AND EXISTS(SELECT 1 FROM store_products WHERE store_slug=?1 AND id=?4 AND deleted_at IS NULL
          AND name=?7 AND description=?8 AND coalesce(ingredients,'')=?9)
        ON CONFLICT(store_slug,entity_kind,entity_id,language) DO UPDATE SET data=excluded.data RETURNING entity_id`,
            )
            .bind(
              ...args,
              target.fields.name ?? '',
              target.fields.description ?? '',
              target.fields.ingredients ?? '',
            )
            .first<{ entity_id: string }>()
        : target.kind === 'extra'
          ? await db
              .prepare(
                `INSERT INTO store_catalog_translations(store_slug,entity_kind,entity_id,language,data)
          SELECT ?1,'extra',?4,?5,?6 WHERE ${owned}
          AND EXISTS(SELECT 1 FROM store_extras WHERE store_slug=?1 AND id=?4 AND name=?7 AND label=?8)
          ON CONFLICT(store_slug,entity_kind,entity_id,language) DO UPDATE SET data=excluded.data RETURNING entity_id`,
              )
              .bind(...args, target.fields.name ?? '', target.fields.label ?? '')
              .first<{ entity_id: string }>()
          : await db
              .prepare(
                `INSERT INTO store_catalog_translations(store_slug,entity_kind,entity_id,language,data)
          SELECT ?1,'product_extra',?4,?5,?6 WHERE ${owned}
          AND EXISTS(SELECT 1 FROM store_product_extras x JOIN store_products p ON p.id=x.product_id WHERE p.store_slug=?1 AND p.id||':'||x.id=?4 AND p.deleted_at IS NULL AND x.name=?7)
          ON CONFLICT(store_slug,entity_kind,entity_id,language) DO UPDATE SET data=excluded.data RETURNING entity_id`,
              )
              .bind(...args, target.fields.name ?? '')
              .first<{ entity_id: string }>();
    if (!result) return render('El texto original o los permisos han cambiado.', 409);
  } catch (error) {
    if (!missingCatalogSchema(error)) throw error;
    return render('Las traducciones requieren actualizar primero la base de datos.', 503);
  }
  return reply(null, 303, { Location: url.pathname + '?' + query(lang) + '&guardado=1' });
}
