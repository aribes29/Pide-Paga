import { configuredCatalogTranslator } from './adapters/google-catalog-translator.js';
import { runCatalogTranslationJobs } from './adapters/d1-catalog-translation-jobs.js';
import { brandIcon } from './brand.js';
import { observeRequest } from './request-log.js';
import { keepReleaseSbom } from './platform-sbom.js';
import { collectPlatformRequest } from './platform-ops.js';
import type { Database } from './d1.js';
import { page, style } from './page.js';
import { platformThemeScript } from './platform-theme-browser.js';
import { script } from './browser-asset.js';
import { collectUserRequest, merchantRoute } from './store-auth.js';
import type { StoreEnv } from './store-auth.js';
type Role = 'client' | 'store';
type Row = { role: Role; remembered: number; idle: number; absolute: number };
const day = 86_400_000,
  hour = 3_600_000;
const policy = {
  remembered: [8 * day, 30 * day],
  client: [2 * hour, day],
  store: [hour / 2, 8 * hour],
} as const;
const key = '__Host-noctiva-session',
  csrfKey = '__Host-noctiva-csrf';
const fresh = () =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
const valid = (value: string | null | undefined): value is string =>
  !!value && /^[A-Za-z0-9_-]{43}$/.test(value);
const digest = async (value: string) =>
  Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))),
    (b) => b.toString(16).padStart(2, '0'),
  ).join('');
const cookie = (k: string, value: string, age?: number) =>
  k +
  '=' +
  value +
  '; Path=/; Secure; HttpOnly; SameSite=Lax' +
  (age === undefined ? '' : '; Max-Age=' + age);
const read = (req: Request, k: string) => {
  const values = (req.headers.get('Cookie') ?? '')
    .split(';')
    .map((x) => x.trim())
    .filter((x) => x.startsWith(k + '='));
  const v = values[0]?.slice(k.length + 1);
  return values.length === 1 && valid(v) ? v : undefined;
};
const headers = () =>
  new Headers({
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy':
      "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
  });
function send(body: string, type: string, status = 200, cookies: string[] = []) {
  const h = headers();
  h.set('Content-Type', type + '; charset=utf-8');
  for (const c of cookies) h.append('Set-Cookie', c);
  return new Response(body, { status, headers: h });
}
const json = (data: unknown, status = 200, cookies: string[] = []) =>
  send(JSON.stringify(data), 'application/json', status, cookies);
const error = (status: number) => json({ error: 'No se pudo completar la solicitud.' }, status);
const view = (row: Row | null) =>
  row && {
    role: row.role,
    remembered: !!row.remembered,
    idleExpiresAt: row.idle,
    absoluteExpiresAt: row.absolute,
  };
const setSession = (value: string, row: Row, now: number) =>
  cookie(key, value, row.remembered ? Math.max(0, Math.floor((row.idle - now) / 1000)) : undefined);
async function fields(req: Request): Promise<Record<string, unknown> | null> {
  const reader = req.body?.getReader();
  if (!reader) return null;
  let str = '',
    size = 0;
  const decoder = new TextDecoder('utf-8', { fatal: true });
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 2048) {
        void reader.cancel();
        return null;
      }
      str += decoder.decode(value, { stream: true });
    }
    const data: unknown = JSON.parse(str + decoder.decode());
    return data !== null && typeof data === 'object' && !Array.isArray(data)
      ? Object.fromEntries(Object.entries(data))
      : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}
export async function route(req: Request, db: Database, now = Date.now()): Promise<Response> {
  const url = new URL(req.url),
    path = url.pathname,
    method = req.method;
  if (path === '/favicon.svg' && (method === 'GET' || method === 'HEAD')) {
    const h = headers();
    h.set('Content-Type', 'image/svg+xml; charset=utf-8');
    h.set('Cache-Control', 'public, max-age=86400');
    return new Response(method === 'HEAD' ? null : brandIcon, { headers: h });
  }
  if (method === 'GET') {
    if (path === '/')
      return send(
        url.searchParams.get('sesion') === 'finalizada'
          ? page.replace(
              '<main class="platform-entry">',
              '<main class="platform-entry"><p role="status">Tu sesión ya no está activa.</p>',
            )
          : page,
        'text/html',
      );
    if (path === '/demo.css') return send(style, 'text/css');
    if (path === '/demo.js') return send(script, 'text/javascript');
    if (path === '/tema-plataforma.js') return send(platformThemeScript, 'text/javascript');
  }
  if (!['/api/session', '/api/login', '/api/logout', '/api/activity', '/api/forget'].includes(path))
    return error(404);
  const targetMethod = path === '/api/session' ? 'GET' : 'POST';
  if (method !== targetMethod) return error(405);
  const fetchSite = req.headers.get('Sec-Fetch-Site');
  if (fetchSite !== null && fetchSite !== 'same-origin') return error(403);
  const csrf = read(req, csrfKey);
  const token = read(req, key),
    id = token ? await digest(token) : '';
  if (method === 'GET') {
    const row = id
      ? await db
          .prepare(
            'SELECT role, remembered, idle, absolute FROM demo_sessions WHERE token_hash=? AND idle>? AND absolute>?',
          )
          .bind(id, now, now)
          .first<Row>()
      : null;
    const c = csrf ?? fresh();
    return json({ csrfToken: c, session: view(row) }, 200, csrf ? [] : [cookie(csrfKey, c)]);
  }
  const supplied = req.headers.get('X-CSRF-Token');
  if (
    req.headers.get('Origin') !== url.origin ||
    !csrf ||
    !valid(supplied) ||
    (await digest(supplied)) !== (await digest(csrf))
  )
    return error(403);
  if (req.headers.get('Content-Type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json')
    return error(415);
  const input = await fields(req);
  if (!input) return error(400);
  if (path === '/api/login') {
    if (
      Object.keys(input).some((k) => k !== 'role' && k !== 'remember') ||
      input.role !== 'client' ||
      typeof input.remember !== 'boolean'
    )
      return error(400);
    const role = input.role,
      remembered = role === 'client' && input.remember ? 1 : 0,
      [idle, absolute] = policy[remembered ? 'remembered' : role];
    const row: Row = { role, remembered, idle: now + idle, absolute: now + absolute };
    const value = fresh(),
      nextCsrf = fresh();
    await db.batch([
      db.prepare('DELETE FROM demo_sessions WHERE token_hash=? OR idle<=?').bind(id, now),
      db
        .prepare(
          'INSERT INTO demo_sessions (token_hash,role,remembered,idle,absolute) VALUES (?,?,?,?,?)',
        )
        .bind(await digest(value), role, remembered, row.idle, row.absolute),
    ]);
    return json({ csrfToken: nextCsrf, session: view(row) }, 200, [
      setSession(value, row, now),
      cookie(csrfKey, nextCsrf),
    ]);
  }
  if (Object.keys(input).length) return error(400);
  if (path === '/api/logout') {
    if (id) await db.batch([db.prepare('DELETE FROM demo_sessions WHERE token_hash=?').bind(id)]);
    const c = fresh();
    return json({ csrfToken: c, session: null }, 200, [cookie(key, '', 0), cookie(csrfKey, c)]);
  }
  if (!id) return json({ csrfToken: csrf, session: null }, 401);
  const value = fresh(),
    next = await digest(value);
  let row: Row | null;
  if (path === '/api/forget') {
    row = await db
      .prepare(
        'UPDATE demo_sessions SET token_hash=?, remembered=0, idle=min(absolute, ?), absolute=min(absolute,?) WHERE token_hash=? AND idle>? AND absolute>? AND remembered=1 RETURNING role, remembered, idle, absolute',
      )
      .bind(next, now + policy.client[0], now + policy.client[1], id, now, now)
      .first<Row>();
  } else {
    row = await db
      .prepare(
        "UPDATE demo_sessions SET token_hash=?, idle=max(idle,min(absolute,?+CASE WHEN remembered=1 THEN ? WHEN role='store' THEN ? ELSE ? END)) WHERE token_hash=? AND idle>? AND absolute>? RETURNING role, remembered, idle, absolute",
      )
      .bind(next, now, policy.remembered[0], policy.store[0], policy.client[0], id, now, now)
      .first<Row>();
  }
  return row
    ? json({ csrfToken: csrf, session: view(row) }, 200, [setSession(value, row, now)])
    : json({ csrfToken: csrf, session: null }, 401);
}
export default {
  fetch(
    req: Request,
    env: StoreEnv,
    ctx?: { waitUntil(p: Promise<unknown>): void },
  ): Promise<Response> {
    return observeRequest(
      req,
      async () => {
        const response = (await merchantRoute(req, env)) ?? (await route(req, env.DB));
        // Only a successful authenticated write wakes the worker. Reads, language
        // changes, stock edits and orders never send catalogue data to a provider.
        if (ctx && req.method === 'POST' && response.status >= 200 && response.status < 400) {
          const path = new URL(req.url).pathname;
          const merchant =
            /^\/tiendas\/([a-z0-9-]+)\/(?:productos\/(?:nuevo|[0-9a-f-]+\/editar)|extras\/(?:nuevo|_[a-z0-9_-]+)|traducciones)$/.exec(
              path,
            );
          const isImport = path === '/mis-tiendas/nueva/importar/publicar';
          if (merchant || isImport) {
            const provider = configuredCatalogTranslator(env);
            if (provider)
              ctx.waitUntil(
                runCatalogTranslationJobs(env.DB, provider, Date.now(), merchant?.[1] ?? null),
              );
          }
        }
        return response;
      },
      () => error(500),
      undefined,
      (event) => {
        const recording = collectPlatformRequest(env.DB, event);
        if (ctx) {
          ctx.waitUntil(recording);
          ctx.waitUntil(keepReleaseSbom(env.DB));
          ctx.waitUntil(collectUserRequest(env.DB, req, event));
        }
      },
    );
  },
  scheduled(_event: unknown, env: StoreEnv, ctx: { waitUntil(p: Promise<unknown>): void }) {
    const provider = configuredCatalogTranslator(env);
    if (provider) ctx.waitUntil(runCatalogTranslationJobs(env.DB, provider));
  },
};

export { merchantRoute };
export { runCatalogTranslationJobs };
export { FakeCatalogTranslator, TranslationFailure } from './application/catalog-translation.js';
export {
  GoogleCatalogTranslator,
  configuredCatalogTranslator,
} from './adapters/google-catalog-translator.js';

export { D1ApiSpend } from './adapters/d1-api-spending.js';
export { executeMeteredApi, ApiSpendLimit } from './application/api-spending.js';

export { transcribeVoice, voiceAudioMs } from './voice-transcription.js';
