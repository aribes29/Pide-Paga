import type { Database } from './d1.js';
import { readBody } from './read-body.js';
import { imageType, maxPhotoBytes } from './application/product.js';
import {
  defaultAppearance,
  normalizeAppearance,
  warnings,
  themeModes,
  profileVariables,
} from './noctiva-theme-model.js';
import { noctivaThemeCss } from './noctiva-theme-css.js';
import type { Appearance, ThemeMode } from './noctiva-theme-model.js';

export const appearanceLink =
  '<link rel="stylesheet" data-noctiva-theme-sheet href="/noctiva-apariencia.css">';
export const appearanceSlug = 'noctiva';
const savePath = '/tiendas/noctiva/ajustes/apariencia';
type Saved = { appearance: Appearance; revision: number };
type RecordRow = { theme_json: string; revision: number };
type Photo = { bytes: ArrayBuffer; mime: string };
type Scope = { tokenHash: string; now: number };

export async function storedAppearance(db: Database): Promise<Saved> {
  const row = await db
    .prepare("SELECT theme_json,revision FROM store_appearance WHERE store_slug='noctiva'")
    .bind()
    .first<RecordRow>();
  if (!row) return { appearance: defaultAppearance(), revision: 0 };
  try {
    return {
      appearance: normalizeAppearance(JSON.parse(row.theme_json)) ?? defaultAppearance(),
      revision: row.revision,
    };
  } catch {
    return { appearance: defaultAppearance(), revision: row.revision };
  }
}
const json = (value: object, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'",
      'Referrer-Policy': 'no-referrer',
    },
  });
export async function appearanceEndpoint(
  req: Request,
  db: Database,
  scope: Scope,
): Promise<Response> {
  const url = new URL(req.url);
  if (req.method !== 'POST') return json({ error: 'Método no permitido.' }, 405);
  const same = req.headers.get('Sec-Fetch-Site');
  if (req.headers.get('Origin') !== url.origin || (same !== null && same !== 'same-origin'))
    return json({ error: 'No se pudo autorizar la solicitud.' }, 403);
  const isOwner = await db
    .prepare(
      "SELECT 1 AS allowed FROM merchant_account_sessions a JOIN store_memberships m ON m.google_subject=a.google_subject WHERE m.store_slug='noctiva' AND m.access_role='owner' AND a.token_hash=? AND a.idle>? AND a.absolute>?",
    )
    .bind(scope.tokenHash, scope.now, scope.now)
    .first<{ allowed: number }>();
  if (!isOwner) return json({ error: 'Solo el encargado puede modificar la apariencia.' }, 403);
  const type = req.headers.get('Content-Type');
  if (!type?.startsWith('multipart/form-data;'))
    return json({ error: 'Formato de guardado no válido.' }, 415);
  const raw = await readBody(req, 2 * maxPhotoBytes + 24_000);
  if (typeof raw === 'number')
    return json({ error: 'No se pudo leer el formulario o las imágenes pesan demasiado.' }, raw);
  const form = await new Response(raw, { headers: { 'Content-Type': type } })
    .formData()
    .catch(() => null);
  if (!form) return json({ error: 'No se pudo leer la apariencia.' }, 422);
  const field = (key: string) => (form.getAll(key).length === 1 ? form.get(key) : null);
  const rawTheme = field('appearance'),
    revisionText = field('revision');
  if (
    typeof rawTheme !== 'string' ||
    rawTheme.length > 16000 ||
    typeof revisionText !== 'string' ||
    !/^\d{1,12}$/.test(revisionText)
  )
    return json({ error: 'El formulario no es válido.' }, 422);
  let draft: Appearance | null = null;
  try {
    draft = normalizeAppearance(JSON.parse(rawTheme));
  } catch {
    /* Invalid fields never reach CSS. */
  }
  if (!draft)
    return json(
      { error: 'Comprueba los colores hexadecimales, el encuadre y los datos de identidad.' },
      422,
    );
  const last = await storedAppearance(db),
    revision = Number(revisionText);
  if (last.revision !== revision)
    return json({ error: 'Los ajustes cambiaron en otra pestaña. Recarga antes de guardar.' }, 409);
  const photos: Partial<Record<ThemeMode, Photo>> = {};
  for (const mode of themeModes) {
    const p = draft[mode],
      old = last.appearance[mode];
    if (
      warnings(p, mode).length &&
      JSON.stringify(p.colors) !== JSON.stringify(old.colors) &&
      field('contrast_' + mode) !== '1'
    )
      return json(
        {
          error:
            'Confirma expresamente el aviso de contraste del modo ' +
            (mode === 'night' ? 'oscuro' : 'claro') +
            '.',
          field: 'contrast',
          mode,
        },
        422,
      );
    const files = form.getAll('photo_' + mode);
    if (files.length > 1)
      return json({ error: 'Solo se admite una foto por modo.', field: 'photo', mode }, 422);
    const file = files[0];
    if (file !== undefined) {
      if (
        typeof file === 'string' ||
        !file.size ||
        file.size > maxPhotoBytes ||
        p.image !== 'custom'
      )
        return json(
          { error: 'La cabecera debe ser una imagen de hasta 1,5 MB.', field: 'photo', mode },
          422,
        );
      const bytes = await file.arrayBuffer(),
        mime = imageType(new Uint8Array(bytes));
      if (!mime || mime !== file.type)
        return json(
          { error: 'Usa un JPEG, PNG o WebP válido para la cabecera.', field: 'photo', mode },
          422,
        );
      photos[mode] = { bytes, mime };
    } else if (p.image === 'custom' && old.image !== 'custom')
      return json(
        { error: 'Selecciona una imagen para la cabecera personalizada.', field: 'photo', mode },
        422,
      );
  }
  const dark = photos.night,
    light = photos.day;
  const row = await db
    .prepare(
      `INSERT INTO store_appearance(store_slug,theme_json,revision,night_photo,night_type,day_photo,day_type)
    SELECT 'noctiva',?,1,?,?,?,? WHERE EXISTS (
      SELECT 1 FROM merchant_account_sessions a JOIN store_memberships m ON m.google_subject=a.google_subject
      WHERE m.store_slug='noctiva' AND m.access_role='owner' AND a.token_hash=? AND a.idle>? AND a.absolute>?
    ) AND (?=0 OR EXISTS (SELECT 1 FROM store_appearance WHERE store_slug='noctiva' AND revision=?))
    ON CONFLICT(store_slug) DO UPDATE SET theme_json=excluded.theme_json,revision=store_appearance.revision+1,
      night_photo=CASE WHEN ?='custom' THEN COALESCE(excluded.night_photo,store_appearance.night_photo) END,
      night_type=CASE WHEN ?='custom' THEN COALESCE(excluded.night_type,store_appearance.night_type) END,
      day_photo=CASE WHEN ?='custom' THEN COALESCE(excluded.day_photo,store_appearance.day_photo) END,
      day_type=CASE WHEN ?='custom' THEN COALESCE(excluded.day_type,store_appearance.day_type) END
    WHERE store_appearance.revision=? RETURNING revision`,
    )
    .bind(
      JSON.stringify(draft),
      dark?.bytes ?? null,
      dark?.mime ?? null,
      light?.bytes ?? null,
      light?.mime ?? null,
      scope.tokenHash,
      scope.now,
      scope.now,
      revision,
      revision,
      draft.night.image,
      draft.night.image,
      draft.day.image,
      draft.day.image,
      revision,
    )
    .first<{ revision: number }>();
  return row
    ? json({ appearance: draft, revision: row.revision })
    : json({ error: 'No se pudo guardar. Comprueba los permisos o recarga la página.' }, 409);
}
export const isAppearanceSave = (path: string) => path === savePath;
export const publicAppearance = (saved: Saved) =>
  json({
    name: saved.appearance.name,
    tagline: saved.appearance.tagline,
    revision: saved.revision,
    appearance: saved.appearance,
  });

export async function customCover(
  db: Database,
  mode: ThemeMode,
): Promise<{ bytes: ArrayBuffer | Uint8Array; type: string } | null> {
  const { appearance } = await storedAppearance(db);
  if (appearance[mode].image === 'builtin') return null;
  if (appearance[mode].image === 'none')
    return {
      bytes: Uint8Array.from(
        atob(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNgYAAAAAMAASsJTYQAAAAASUVORK5CYII=',
        ),
        (c) => c.charCodeAt(0),
      ),
      type: 'image/png',
    };
  const row =
    mode === 'night'
      ? await db
          .prepare(
            "SELECT night_photo AS bytes,night_type AS type FROM store_appearance WHERE store_slug='noctiva'",
          )
          .bind()
          .first<{ bytes: ArrayBuffer | Uint8Array; type: string }>()
      : await db
          .prepare(
            "SELECT day_photo AS bytes,day_type AS type FROM store_appearance WHERE store_slug='noctiva'",
          )
          .bind()
          .first<{ bytes: ArrayBuffer | Uint8Array; type: string }>();
  return row?.bytes && ['image/jpeg', 'image/png', 'image/webp'].includes(row.type) ? row : null;
}
export const appearanceCoverHeaders = (type: string) => ({
  'Content-Type': type,
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; sandbox",
  'Cross-Origin-Resource-Policy': 'same-origin',
});

/** Both modes always receive a complete palette, even before the first save. */
export function appliedAppearance(appearance: Appearance): string {
  const aliases = {
    '--bg': 'bg',
    '--surface': 'shell',
    '--ink': 'bg-text',
    '--muted': 'bg-text',
    '--line': 'border',
    '--soft': 'field',
    '--accent': 'accent-on-bg',
    '--noctiva-cream': 'card',
    '--noctiva-ink': 'text',
    '--noctiva-sage': 'confirm',
    '--noctiva-honey': 'accent',
    '--merchant-cream': 'card',
    '--merchant-ink': 'text',
    '--merchant-muted': 'muted',
    '--merchant-edge': 'border',
    '--merchant-soft': 'field',
    '--merchant-sage': 'confirm',
    '--merchant-gold': 'accent',
    '--utility-paper': 'card',
    '--utility-field': 'field',
    '--utility-line': 'border',
    '--utility-ink': 'text',
    '--utility-sage': 'confirm',
    '--utility-action-ink': 'confirm-text',
    '--utility-danger': 'error-ink',
    '--utility-danger-paper': 'negative-soft',
    '--utility-radius': 'card-radius',
    '--hero': 'bg',
  };
  return (
    themeModes
      .map((mode) => {
        const profile = appearance[mode],
          s = 'body.commerce-ui.noctiva-ui' + (mode === 'day' ? '.light' : ':not(.light)');
        const properties = Object.entries(profileVariables(profile)).map(([k, v]) => k + ':' + v);
        for (const [k, v] of Object.entries(aliases))
          properties.push(k + ':var(--n-custom-' + v + ')');
        const removeArt =
          profile.image === 'none' ? s + ' .client-hero-art{display:none!important}' : '';
        return s + '{' + properties.join(';') + '}\n' + removeArt;
      })
      .join('\n') + noctivaThemeCss
  );
}
