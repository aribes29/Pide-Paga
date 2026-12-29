import type { Database } from './d1.js';
import { readBody } from './read-body.js';
import { catalogLanguages, escapeCatalog as e } from './catalog-copy.js';
import type { Language } from './language.js';
type Scope = { slug: string; tokenHash: string; now: number };
type Reply = (body: BodyInit | null, status?: number, headers?: Record<string, string>) => Response;
const owned = `EXISTS(SELECT 1 FROM merchant_account_sessions a JOIN store_memberships m ON m.google_subject=a.google_subject
 WHERE m.store_slug=?1 AND m.access_role='owner' AND a.token_hash=?2 AND a.idle>?3 AND a.absolute>?3)`;
const html = { 'Content-Type': 'text/html; charset=utf-8', 'Referrer-Policy': 'same-origin' };
const languageNames = {
  es: 'Español',
  ca: 'Català',
  en: 'English',
  fr: 'Français',
  de: 'Deutsch',
  nl: 'Nederlands',
};
type Settings = {
  enabled: number;
  source_language: Language;
  protected_terms: string;
  revision: number;
};
export async function automaticTranslationSettings(
  req: Request,
  db: Database,
  scope: Scope,
  configured: boolean,
  reply: Reply,
  wrap: (body: string) => string,
) {
  const url = new URL(req.url);
  const { slug, tokenHash, now } = scope;
  let settings: Settings | null, counts: { status: string; n: number }[];
  try {
    settings = await db
      .prepare(
        'SELECT enabled,source_language,protected_terms,revision FROM store_catalog_translation_settings WHERE store_slug=?',
      )
      .bind(slug)
      .first<Settings>();
    counts = (
      await db
        .prepare(
          `SELECT j.status,count(*) AS n FROM store_catalog_translation_jobs j
      JOIN store_catalog_translation_desired d ON d.store_slug=j.store_slug AND d.entity_kind=j.entity_kind AND d.entity_id=j.entity_id AND d.field=j.field AND d.language=j.language AND d.source_text=j.source_text AND d.revision=j.revision
      WHERE j.store_slug=? GROUP BY j.status`,
        )
        .bind(slug)
        .all<{ status: string; n: number }>()
    ).results;
  } catch (error) {
    if (!/no such (?:table|view):\s*(?:main\.)?store_catalog_translation_/i.test(String(error)))
      throw error;
    return reply(
      wrap(
        '<section><p>Actualiza primero la base de datos para activar traducción automática.</p></section>',
      ),
      503,
      html,
    );
  }
  const state = (status: string) => counts.find((x) => x.status === status)?.n ?? 0;
  const render = (error = '', status = 200, focus?: string, draft?: URLSearchParams) =>
    reply(
      wrap(`<section class="extras-manager"><h3>Traducción automática de la carta</h3>
    <p>${configured ? 'Servicio de traducción disponible.' : 'Servicio desactivado por la plataforma; no se enviarán textos a Google.'}</p>
    <p>La traducción se realiza en segundo plano al guardar tus productos y extras, y también para tu carta existente. No se envían datos de clientes, pagos, pedidos ni credenciales. Se conservan el texto original y las traducciones manuales. Revisa ingredientes y alérgenos antes de publicar cambios.</p>
    ${error ? '<p role="alert" class="notice error">' + e(error) + '</p>' : ''}
    ${url.searchParams.get('guardado') === '1' ? '<p class="notice success" role="status">Preferencias guardadas.</p>' : ''}
    <form method="post" class="extras-editor">
    <label>Idioma de los textos originales <select name="source_language"${focus === 'source_language' ? ' autofocus aria-invalid="true"' : ''}>${catalogLanguages.map((l) => `<option value="${l}"${(draft?.get('source_language') ?? settings?.source_language ?? 'es') === l ? ' selected' : ''}>${languageNames[l]}</option>`).join('')}</select></label>
    <label>Marcas y nombres que no deben traducirse (uno por línea)<textarea name="protected_terms" rows="5" maxlength="1600"${focus === 'protected_terms' ? ' autofocus aria-invalid="true"' : ''}>${e(draft?.get('protected_terms')?.slice(0, 1600) ?? (JSON.parse(settings?.protected_terms ?? '[]') as string[]).join('\n'))}</textarea></label>
    <label><input type="checkbox" name="enabled" value="1"${(draft ? draft.get('enabled') === '1' : settings?.enabled) ? ' checked' : ''}> Autorizo enviar los textos de mi carta que preparo para publicar, incluidos los borradores a Google Cloud Translation para traducirlos cuando la plataforma habilite el servicio.</label>
    <button type="submit" name="accion" value="guardar">Guardar preferencias</button>
    </form>
    <p>Cola: ${state('pending')} pendientes · ${state('processing')} en proceso · ${state('done')} resueltas · ${state('failed')} con incidencias.</p>
    ${settings?.enabled && state('failed') ? `<form method="post" class="extras-editor"><p>Las solicitudes inciertas no se repiten automáticamente: podrían haber generado coste.</p><label><input type="checkbox" name="confirm_retry" value="1" required${focus === 'confirm_retry' ? ' autofocus aria-invalid="true"' : ''}> Autorizo reintentar las solicitudes con incidencias, incluso si una anterior pudo generar coste.</label><button name="accion" value="reintentar" type="submit">Reintentar incidencias</button></form>` : ''}
    <a href="/tiendas/${e(slug)}?vista=ajustes">Volver a ajustes</a></section>`),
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
  const body = await readBody(req, 8000);
  if (typeof body === 'number') return reply(null, body);
  const form = new URLSearchParams(await body.text());
  if (form.getAll('accion').length !== 1) return render('Acción no válida.', 422);
  if (form.get('accion') === 'reintentar') {
    if (
      form.getAll('confirm_retry').length !== 1 ||
      form.get('confirm_retry') !== '1' ||
      !settings?.enabled
    )
      return render(
        'Debes confirmar el reintento.',
        422,
        settings?.enabled ? 'confirm_retry' : undefined,
      );
    await db
      .prepare(
        `UPDATE store_catalog_translation_jobs SET status='pending',reason=NULL,next_at=0,attempts=0 WHERE store_slug=?1 AND status='failed' AND ${owned}
      AND EXISTS(SELECT 1 FROM store_catalog_translation_settings g WHERE g.store_slug=?1 AND g.enabled=1 AND g.revision=store_catalog_translation_jobs.revision) RETURNING entity_id`,
      )
      .bind(slug, tokenHash, now)
      .all();
  } else {
    if (
      form.get('accion') !== 'guardar' ||
      form.getAll('source_language').length !== 1 ||
      form.getAll('protected_terms').length !== 1 ||
      form.getAll('enabled').length > 1
    )
      return render('Revisa los campos.', 422);
    const lang = form.get('source_language') as Language;
    const raw = form.get('protected_terms') ?? '';
    const terms = [
      ...new Set(
        raw
          .split(/\r?\n/)
          .map((x) => x.trim())
          .filter(Boolean),
      ),
    ];
    if (
      !catalogLanguages.includes(lang) ||
      raw.length > 1600 ||
      terms.length > 25 ||
      terms.some((x) => x.length > 80)
    )
      return render(
        'Elige un idioma válido y hasta 25 términos de 80 caracteres.',
        422,
        !catalogLanguages.includes(lang) ? 'source_language' : 'protected_terms',
        form,
      );
    const enabled = Number(form.get('enabled') === '1');
    const changed = await db
      .prepare(
        `INSERT INTO store_catalog_translation_settings(store_slug,enabled,source_language,protected_terms,updated_at)
      SELECT ?1,?4,?5,?6,?3 WHERE ${owned}
      ON CONFLICT(store_slug) DO UPDATE SET enabled=excluded.enabled,source_language=excluded.source_language,protected_terms=excluded.protected_terms,
        revision=store_catalog_translation_settings.revision+CASE WHEN store_catalog_translation_settings.source_language<>excluded.source_language OR store_catalog_translation_settings.protected_terms<>excluded.protected_terms THEN 1 ELSE 0 END,
        updated_at=excluded.updated_at RETURNING store_slug`,
      )
      .bind(slug, tokenHash, now, enabled, lang, JSON.stringify(terms))
      .first();
    if (!changed) return reply(null, 403);
  }
  return reply(null, 303, { Location: url.pathname + '?guardado=1' });
}
