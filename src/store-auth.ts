import { productCategoryRoute } from './product-category-http.js';
import { automaticTranslationSettings } from './catalog-translation-settings.js';
import {
  catalogTranslationIsConfigured,
  type TranslationEnv,
} from './adapters/google-catalog-translator.js';
import { languageScript, languageCss } from './language.js';
import { renderImportedAsset } from './imported-store-style.js';
import { merchantDirectoryOrders } from './merchant-listing.js';
import { platformDeliveryRadius, parseDeliveryRadiusLimit } from './platform-delivery-policy.js';
import {
  directoryRows,
  publicDirectory,
  directoryScript,
  initialCategory,
} from './store-directory.js';
import { merchantExtras, merchantExtrasCss, merchantExtrasPath } from './store-extras.js';
import { readTrashConfirmation } from './trash-confirm.js';
import { noticeAssets, noticeCss } from './platform-notices.js';
import {
  appliedAppearance,
  appearanceCoverHeaders,
  appearanceEndpoint,
  customCover,
  isAppearanceSave,
  publicAppearance,
  storedAppearance,
} from './noctiva-appearance.js';
import { noticesScript, storeSettingsScript, storeMapScript } from './browser-asset.js';
import {
  loadStoreSettings,
  mapsBrowserKey,
  parseStoreSettings,
  saveStoreSettings,
  settingsCss,
  storeSettingsForm,
} from './store-settings.js';
import { readBody } from './read-body.js';
import { accountForSession, consumeBudget, retryHeaders } from './request-limits.js';
import { teamActor, teamEndpoint, teamPath, teamView, lockedTeamMember } from './noctiva-team.js';
import { invitationPanel, staffInventory, staffPanel, teamCss } from './noctiva-team-view.js';
import { faviconLink } from './brand.js';
import { backLink, backLinkCss } from './back-link.js';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { d1Orders, validOrderId } from './adapters/d1-orders.js';
import { ManageMerchantOrder } from './application/manage-merchant-order.ts';
import { d1DeliveryPoints } from './adapters/d1-delivery-points.js';
import { deliveryPath, merchantTrashUrl, pointCartPath, pointStorePath } from './delivery-paths.js';
import { deliveryCss, merchantPoints } from './delivery-http.js';
import {
  liveOrderTools,
  merchantOrderPage,
  merchantOrderPath,
  merchantOrderStatusPath,
  orderPurgePage,
  orderStatus,
} from './order-view.js';
import {
  customerAvailabilityPath,
  customerCartReconcilePath,
  customerRoute,
} from './customer-http.js';
import { customerCss, customerCartCss, customerAvailabilityCss } from './customer-style.js';
import { interRegular, interBold } from './noctiva-font-assets.js';
import { merchantPage, merchantCss } from './showcase.js';
import { merchantNavCss } from './merchant-nav.js';
import { dayImage, nightImage, showcaseScript } from './showcase-assets.js';
import type { Database } from './d1.js';
import { openMerchantSession } from './application/open-merchant-session.js';
import type { VerifiedIdentity } from './application/open-merchant-session.js';
import { d1MerchantSessions } from './adapters/d1-merchant-sessions.js';
import {
  lookupPlatformUser,
  normalEmail,
  recordPlatformUse,
  registerPlatformIdentity,
  revokePlatformUser,
  sessionAlive,
} from './platform-users.js';
import { revocationStream, sessionWatchScript } from './session-watch.js';
import { storeIsArchived } from './store-trash.js';
import {
  createStoreForm,
  storeList,
  storeDeletionPage,
  storeInspectionPage,
} from './store-list.js';
import { platformPanel, ownershipPanel, platformCentre } from './platform-panel.js';
import { platformApiUsage } from './platform-api-usage.js';
import { sbomDownload, sbomId, sbomSummary } from './platform-sbom.js';
import { platformPanelCss, platformPanelScript } from './platform-assets.js';
import { platformTheme, platformThemeCss, readPalette } from './platform-theme.js';
import {
  acceptOwner,
  invitationsFor,
  platformReport,
  updatePlatform,
  saveOrderFee,
  storedOrderFee,
  saveDeliveryRadiusLimit,
  saveApiBudget,
} from './platform-ops.js';
import { d1StoreCreators } from './adapters/d1-store-creators.js';
import { parseOrderFee, formatOrderFee } from './application/platform-fee.js';
import { newStore } from './application/create-store.js';
import { merchantOnboarding, onboardingPath, importReview } from './onboarding-import.js';
import { catalogForShop, productPath, productRoute } from './product-http.js';
import {
  productScript,
  orderScript,
  customerScript,
  deliveryScript,
  workspaceScript,
} from './browser-asset.js';
import { catalogCss, productCss } from './product-view.js';

type Credentials = { id: string; secret: string; owner?: string; returnUri: string };
export type StoreEnv = TranslationEnv & {
  DB: Database;
  APP_ORIGIN?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  NOCTIVA_OWNER_EMAIL?: string;
  STORE_CREATOR_EMAIL?: string;
  GOOGLE_MAPS_BROWSER_KEY?: string;
  GOOGLE_MAPS_GEOCODING_KEY?: string;
  ONBOARDING_WINDOWS_OCR_KEY?: string;
  CLOUDFLARE_BROWSER_RUN_FREE_VERIFIED?: string;
  CLOUDFLARE_BROWSER_RUN_ACCOUNT_ID?: string;
  CLOUDFLARE_BROWSER_RUN_TOKEN?: string;
  CLOUDFLARE_BROWSER_RUN_HOSTS?: string;
  PLATFORM_SESSION_SSE?: string;
};
type Flow = { state: string; nonce: string; verifier: string };
type AccessMode = 'store' | 'customer' | 'remembered_customer';
export type Exchange = (
  code: string,
  flow: Flow,
  credentials: Credentials,
) => Promise<VerifiedIdentity>;
function configuredOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      url.search ||
      url.hash
    )
      return null;
    return url.origin;
  } catch {
    return null;
  }
}
const flowCookie = '__Host-noctiva-login-flow';
const sessionCookie = '__Host-noctiva-merchant';
const customerCookie = '__Host-pide-paga-customer';
const loginBudgetCookie = '__Host-pide-paga-login-budget';
const jwks = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const minute = 60_000;
const day = 1440 * minute;
const encoding = new TextEncoder();
const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
const hash = async (value: string) =>
  base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', encoding.encode(value))));
const cook = (key: string, value: string, max?: number) =>
  key +
  '=' +
  value +
  '; Path=/; Secure; HttpOnly; SameSite=Lax' +
  (max === undefined ? '' : '; Max-Age=' + max);
const fromCookie = (req: Request, key: string) => {
  const values = (req.headers.get('Cookie') ?? '')
    .split(';')
    .map((x) => x.trim())
    .filter((x) => x.startsWith(key + '='));
  const v = values[0]?.slice(key.length + 1);
  return values.length === 1 && /^[A-Za-z0-9_-]{43}$/.test(v ?? '') ? v : undefined;
};
const clearFlow = cook(flowCookie, '', 0);
export async function collectUserRequest(
  db: Database,
  req: Request,
  event: { route: string; status: number },
  now = Date.now(),
) {
  const mode = /^\/comprar(?:\/|$)/.test(event.route)
    ? 'customer'
    : /^\/(?:tiendas|mis-tiendas)(?:\/|$)/.test(event.route)
      ? 'merchant'
      : null;
  if (!mode || event.status < 200 || event.status >= 300) return;
  const token = fromCookie(req, mode === 'customer' ? customerCookie : sessionCookie);
  if (token) await recordPlatformUse(db, await hash(token), mode, event.route, now);
}
const credentials = (e: StoreEnv, returnUri: string): Credentials | null => {
  const id = e.GOOGLE_CLIENT_ID?.trim(),
    secret = e.GOOGLE_CLIENT_SECRET?.trim(),
    owner = e.NOCTIVA_OWNER_EMAIL?.trim().toLowerCase();
  return id && secret
    ? { id, secret, returnUri, owner: owner?.endsWith('@gmail.com') ? owner : undefined }
    : null;
};
function respond(
  body: BodyInit | null,
  status = 200,
  extra: Record<string, string> = {},
  cookies: string[] = [],
) {
  const h = new Headers({
    'Cache-Control': 'no-store',
    'Content-Security-Policy':
      "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; frame-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    ...extra,
  });
  for (const c of cookies) h.append('Set-Cookie', c);
  return new Response(body, { status, headers: h });
}
const redirect = (path: string, cookies: string[] = []) =>
  respond(null, 303, { Location: path }, cookies);
function message(
  text: string,
  status: number,
  cookies: string[] = [],
  extra: Record<string, string> = {},
): Response {
  return respond(
    '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Acceso a Pide-Paga</title>' +
      faviconLink +
      noticeAssets +
      '<link rel="stylesheet" href="/demo.css"><main><h1>Acceso a Pide-Paga</h1><p role="alert">' +
      text +
      '</p><p><a href="/">Volver</a></p></main>',
    status,
    { 'Content-Type': 'text/html; charset=utf-8', ...extra },
    cookies,
  );
}
const denied = () =>
  message('Esta cuenta no está autorizada para entrar en la tienda.', 403, [clearFlow]);
type Failure =
  | 'return_incomplete'
  | 'flow_missing'
  | 'transport_error'
  | 'client_rejected'
  | 'grant_rejected'
  | 'exchange_rejected'
  | 'id_token_missing'
  | 'id_token_invalid'
  | 'claims_invalid';
class GoogleExchangeError extends Error {
  constructor(
    readonly phase: Extract<
      Failure,
      | 'transport_error'
      | 'client_rejected'
      | 'grant_rejected'
      | 'exchange_rejected'
      | 'id_token_missing'
      | 'id_token_invalid'
      | 'claims_invalid'
    >,
  ) {
    super(phase);
  }
}
function invalid(phase: Failure): Response {
  // Never log provider payloads, cookies, credentials, codes, subject or email.
  console.warn('pide-paga.oauth.callback.' + phase);
  const retry =
    phase === 'flow_missing' || phase === 'return_incomplete' || phase === 'grant_rejected';
  const hint = retry
    ? 'No se pudo completar el acceso. Vuelve a empezar desde la página principal en la misma ventana.'
    : 'No se pudo completar el acceso con Google. No necesitas cambiar tu contraseña.';
  return message(hint, 400, [clearFlow]);
}

export const exchangeGoogle: Exchange = async (code, flow, cfg) => {
  const form = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    code_verifier: flow.verifier,
    client_id: cfg.id,
    client_secret: cfg.secret,
    redirect_uri: cfg.returnUri,
  });
  let token: Response;
  try {
    // Older Workers profiles support manual redirect handling. Never forward the client secret.
    token = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(7000),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
  } catch {
    throw new GoogleExchangeError('transport_error');
  }
  if (token.status >= 300 && token.status < 400) throw new GoogleExchangeError('exchange_rejected');
  const response: unknown = await token.json().catch(() => null);
  if (!token.ok) {
    const reason =
      response && typeof response === 'object' && 'error' in response ? response.error : null;
    if (reason === 'invalid_client' || reason === 'unauthorized_client' || token.status === 401)
      throw new GoogleExchangeError('client_rejected');
    if (reason === 'invalid_grant') throw new GoogleExchangeError('grant_rejected');
    throw new GoogleExchangeError('exchange_rejected');
  }
  if (
    !response ||
    typeof response !== 'object' ||
    !('id_token' in response) ||
    typeof response.id_token !== 'string'
  )
    throw new GoogleExchangeError('id_token_missing');
  const verified = await jwtVerify(response.id_token, jwks, {
    issuer: 'https://accounts.google.com',
    audience: cfg.id,
    algorithms: ['RS256'],
    requiredClaims: ['exp', 'iat', 'sub', 'nonce', 'email', 'email_verified'],
    maxTokenAge: '10 minutes',
    clockTolerance: 5,
  }).catch(() => {
    throw new GoogleExchangeError('id_token_invalid');
  });
  const payload = verified.payload;
  if (
    payload.nonce !== flow.nonce ||
    payload.email_verified !== true ||
    typeof payload.email !== 'string' ||
    typeof payload.sub !== 'string' ||
    !payload.sub ||
    (payload.azp !== undefined && payload.azp !== cfg.id)
  )
    throw new GoogleExchangeError('claims_invalid');
  return { subject: payload.sub, email: payload.email.trim().toLowerCase() };
};

export async function merchantRoute(
  req: Request,
  env: StoreEnv,
  now = Date.now(),
  exchange: Exchange = exchangeGoogle,
): Promise<Response | null> {
  const url = new URL(req.url),
    path = url.pathname,
    db = env.DB;
  if (path === '/idiomas.js' && req.method === 'GET')
    return respond(languageScript, 200, { 'Content-Type': 'text/javascript; charset=utf-8' });
  if (path === '/idiomas.css' && req.method === 'GET')
    return respond(languageCss, 200, { 'Content-Type': 'text/css; charset=utf-8' });
  if (path === '/listado-tiendas.js' && req.method === 'GET')
    return respond(directoryScript, 200, { 'Content-Type': 'text/javascript; charset=utf-8' });
  if (path === '/vigilancia-sesion.js' && req.method === 'GET')
    return respond(sessionWatchScript, 200, { 'Content-Type': 'text/javascript; charset=utf-8' });
  if (path === '/sesion/estado' || path === '/sesion/eventos') {
    if (req.method !== 'GET') return respond(null, 405, { Allow: 'GET' });
    const mode = url.searchParams.get('modo');
    if (
      url.origin !== configuredOrigin(env.APP_ORIGIN) ||
      req.headers.get('Sec-Fetch-Site') === 'cross-site'
    )
      return respond(null, 403);
    if (url.searchParams.getAll('modo').length !== 1 || (mode !== 'cliente' && mode !== 'tienda'))
      return respond(null, 422);
    const cookie = mode === 'cliente' ? customerCookie : sessionCookie;
    const token = fromCookie(req, cookie),
      tokenHash = token ? await hash(token) : '';
    const auth = mode === 'cliente' ? 'customer' : 'merchant';
    if (!tokenHash || !(await sessionAlive(db, tokenHash, auth, now)))
      return respond(null, 401, {}, [cook(cookie, '', 0)]);
    const enabled = env.PLATFORM_SESSION_SSE === '1';
    if (path === '/sesion/estado')
      return respond(null, 204, { 'X-Session-SSE': enabled ? '1' : '0' });
    if (!enabled) return respond(null, 503);
    return respond(
      revocationStream(() => sessionAlive(db, tokenHash, auth, Date.now())),
      200,
      {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store, no-transform',
        'X-Accel-Buffering': 'no',
      },
    );
  }
  // Paint an opaque same-origin image so Auto Dark cannot recolor the document canvas.
  const backgroundPaint = /^\/apariencia-plataforma\/fondo\/([0-9A-Fa-f]{6})\.svg$/.exec(path);
  if (backgroundPaint && req.method === 'GET') {
    return respond(
      '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="800"><rect width="100%" height="100%" fill="#' +
        backgroundPaint[1] +
        '"/></svg>',
      200,
      {
        'Content-Type': 'image/svg+xml',
        'Cache-Control': 'public, max-age=86400',
      },
    );
  }
  if (path === '/apariencia-plataforma.css' && req.method === 'GET') {
    return respond(platformThemeCss(await platformTheme(db)) + platformPanelCss, 200, {
      'Content-Type': 'text/css; charset=utf-8',
    });
  }
  if (path === '/administracion-plataforma.js' && req.method === 'GET') {
    return respond(platformPanelScript, 200, { 'Content-Type': 'text/javascript; charset=utf-8' });
  }
  if (path === '/noctiva-apariencia.css' && req.method === 'GET') {
    if (await storeIsArchived(db, 'noctiva')) return respond(null, 404);
    return respond(appliedAppearance((await storedAppearance(db)).appearance), 200, {
      'Content-Type': 'text/css; charset=utf-8',
      'Cache-Control': 'no-store',
    });
  }
  if (path === '/noctiva-identidad.json' && req.method === 'GET') {
    if (await storeIsArchived(db, 'noctiva')) return respond(null, 404);
    return publicAppearance(await storedAppearance(db));
  }
  if (isAppearanceSave(path)) {
    const token = fromCookie(req, sessionCookie);
    if (!token) return respond(null, 401);
    const tokenHash = await hash(token);
    const access = await d1MerchantSessions(db).listBySession(tokenHash, now);
    if (!access?.some((s) => s.slug === 'noctiva' && s.accessRole === 'owner'))
      return respond(null, 403);
    return appearanceEndpoint(req, db, { tokenHash, now });
  }
  if (path === '/ajustes-tienda.js' && req.method === 'GET')
    return respond(storeSettingsScript, 200, { 'Content-Type': 'text/javascript; charset=utf-8' });
  if (path === '/mapa-ajustes.js' && req.method === 'GET')
    return respond(storeMapScript, 200, {
      'Content-Type': 'text/javascript; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
    });
  if (path === '/mapa-ajustes.css' && req.method === 'GET')
    return respond('html,body,#store-map{height:100%;margin:0}body{font:16px system-ui}', 200, {
      'Content-Type': 'text/css; charset=utf-8',
    });
  if (path === '/mapa-ajustes' && req.method === 'GET') {
    const key = mapsBrowserKey(env.GOOGLE_MAPS_BROWSER_KEY),
      expected = configuredOrigin(env.APP_ORIGIN);
    if (!key || url.origin !== expected) return respond(null, 404);
    const slug = url.searchParams.get('tienda') ?? 'noctiva',
      token = fromCookie(req, sessionCookie);
    if (url.searchParams.getAll('tienda').length > 1 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))
      return respond(null, 400);
    if (!token) return respond(null, 401);
    const access = await d1MerchantSessions(db).listBySession(await hash(token), now);
    if (!access?.some((store) => store.slug === slug && store.accessRole === 'owner'))
      return respond(null, 403);
    // Keep Google scripts in a sandboxed document, never in the merchant workspace.
    // The private Sites proxy can reject a module request from the opaque iframe origin.
    // Inline only the built-in bootstrap, with its exact CSP hash, keeping the iframe isolated.
    const mapBootstrap = storeMapScript
      .replace(/<\/script/gi, '<\\/script')
      .replace(/\r\n?/g, '\n');
    const digest = new Uint8Array(
      await crypto.subtle.digest('SHA-256', encoding.encode(mapBootstrap)),
    );
    const allowBootstrap = "'sha256-" + btoa(String.fromCharCode(...digest)) + "'";
    const mapPolicy =
      "default-src 'none'; sandbox allow-scripts; script-src " +
      allowBootstrap +
      " https://maps.googleapis.com https://maps.gstatic.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https://*.googleapis.com https://*.gstatic.com https://*.google.com https://*.googleusercontent.com; font-src https://fonts.gstatic.com; connect-src https://*.googleapis.com https://*.gstatic.com https://*.google.com; worker-src blob:; frame-ancestors 'self'; form-action 'none'; base-uri 'none'";
    return respond(
      `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mapa de la tienda</title><style>html,body,#store-map{height:100%;margin:0}body{font:16px system-ui}</style><main id="store-map" data-google-map="${key}"></main><script type="module">${mapBootstrap}</script></html>`,
      200,
      {
        'Content-Type': 'text/html; charset=utf-8',
        'Referrer-Policy': 'origin',
        'Content-Security-Policy': mapPolicy,
      },
    );
  }
  if (path === '/avisos.css' && req.method === 'GET')
    return respond(noticeCss, 200, { 'Content-Type': 'text/css; charset=utf-8' });
  if (path === '/avisos.js' && req.method === 'GET')
    return respond(noticesScript, 200, { 'Content-Type': 'text/javascript; charset=utf-8' });
  if (path === '/puntos-entrega.css' && req.method === 'GET')
    return respond(deliveryCss, 200, { 'Content-Type': 'text/css; charset=utf-8' });
  if (path === '/espacio-dinamico.js' && req.method === 'GET')
    return respond(workspaceScript, 200, { 'Content-Type': 'text/javascript; charset=utf-8' });
  if (path === '/puntos-entrega.js' && req.method === 'GET')
    return respond(deliveryScript, 200, { 'Content-Type': 'text/javascript; charset=utf-8' });
  if (path === '/comercio-productos.js' && req.method === 'GET')
    return respond(productScript, 200, { 'Content-Type': 'text/javascript; charset=utf-8' });
  if (path === '/pedidos-en-directo.js' && req.method === 'GET')
    return respond(orderScript, 200, { 'Content-Type': 'text/javascript; charset=utf-8' });
  if (path === '/comercio-productos.css' && req.method === 'GET')
    return respond(
      productCss +
        catalogCss +
        backLinkCss +
        merchantNavCss +
        merchantExtrasCss +
        settingsCss +
        teamCss,
      200,
      { 'Content-Type': 'text/css; charset=utf-8' },
    );
  if (path === '/carta-cliente.js' && req.method === 'GET')
    return respond(customerScript, 200, { 'Content-Type': 'text/javascript; charset=utf-8' });
  if (path === '/panel-tienda.css' && req.method === 'GET')
    return respond(customerCss + merchantCss + merchantExtrasCss, 200, {
      'Content-Type': 'text/css; charset=utf-8',
    });
  if (path === '/carta-cliente.css' && req.method === 'GET')
    return respond(customerCss + customerCartCss + customerAvailabilityCss, 200, {
      'Content-Type': 'text/css; charset=utf-8',
    });
  if (
    (path === '/inter-noctiva-400.woff' || path === '/inter-noctiva-700.woff') &&
    (req.method === 'GET' || req.method === 'HEAD')
  ) {
    const encoded = path.includes('-400.') ? interRegular : interBold;
    return respond(
      req.method === 'HEAD' ? null : Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)),
      200,
      {
        'Content-Type': 'font/woff',
        'Cache-Control': 'public, max-age=86400',
        'Cross-Origin-Resource-Policy': 'same-origin',
      },
    );
  }
  const createStorePath = path === '/mis-tiendas/nueva';
  const importPath = path === onboardingPath || path.startsWith(onboardingPath + '/');
  const adminPath = path === '/mis-tiendas/pide-paga';
  const customerPath =
    path === '/comprar' || path.startsWith('/comprar/') || path === '/cliente/salir';
  if (
    !customerPath &&
    !path.startsWith('/auth/google') &&
    !path.startsWith('/tiendas/') &&
    path !== '/mis-tiendas' &&
    !createStorePath &&
    !adminPath &&
    !importPath
  )
    return null;
  const sessions = d1MerchantSessions(db);
  const origin = configuredOrigin(env.APP_ORIGIN);
  if (!origin) return message('Este entorno aún no tiene un origen HTTPS configurado.', 503);
  if (url.origin !== origin)
    return message('Este acceso solo está disponible en el sitio privado de NOCTIVA.', 421);
  // Covers stale links, open carts, QR destinations, images and merchant subroutes.
  const scopedSlug = /^\/(?:comprar|tiendas)\/([a-z0-9]+(?:-[a-z0-9]+)*)(?:\/|$)/.exec(path)?.[1];
  if (scopedSlug && (await storeIsArchived(db, scopedSlug)))
    return req.method === 'GET' && pointStorePath.test(path) && url.searchParams.has('punto')
      ? message(
          'Este punto de entrega ya no está disponible. Pide un QR actualizado en la tienda.',
          404,
        )
      : respond(null, 404);
  if (path === '/auth/google/salir' || path === '/cliente/salir') {
    if (req.method !== 'POST') return respond(null, 405, { Allow: 'POST' });
    const site = req.headers.get('Sec-Fetch-Site');
    if (req.headers.get('Origin') !== origin || (site !== null && site !== 'same-origin'))
      return denied();
    // Log out of Pide-Paga in this browser (both roles), leaving Google's own session alone.
    const merchant = fromCookie(req, sessionCookie),
      customer = fromCookie(req, customerCookie),
      flow = fromCookie(req, flowCookie);
    const statements = [];
    if (merchant)
      statements.push(
        db
          .prepare('DELETE FROM merchant_account_sessions WHERE token_hash=?')
          .bind(await hash(merchant)),
      );
    if (customer)
      statements.push(
        db.prepare('DELETE FROM customer_sessions WHERE token_hash=?').bind(await hash(customer)),
      );
    if (flow)
      statements.push(
        db.prepare('DELETE FROM store_login_flows WHERE flow_hash=?').bind(await hash(flow)),
      );
    if (statements.length) await db.batch(statements);
    return redirect('/', [cook(sessionCookie, '', 0), cook(customerCookie, '', 0), clearFlow]);
  }
  if (customerPath) {
    const t = fromCookie(req, customerCookie),
      tokenHash = t ? await hash(t) : undefined;
    const site = req.headers.get('Sec-Fetch-Site');
    if (
      req.method === 'POST' &&
      (req.headers.get('Origin') !== origin || (site !== null && site !== 'same-origin'))
    )
      return respond(null, 403);
    if (customerAvailabilityPath.test(path) || customerCartReconcilePath.test(path)) {
      const method = customerCartReconcilePath.test(path) ? 'POST' : 'GET';
      if (req.method !== method) return respond(null, 405, { Allow: method });
      const active =
        tokenHash &&
        (await db
          .prepare(
            'SELECT 1 AS active FROM customer_sessions WHERE token_hash=? AND idle>? AND absolute>?',
          )
          .bind(tokenHash, now, now)
          .first<{ active: number }>());
      // Passive refresh must never extend the lifetime of an unattended login.
      return active && tokenHash
        ? customerRoute(req, db, tokenHash, now, respond, env.GOOGLE_MAPS_GEOCODING_KEY)
        : respond(null, 401);
    }
    const session = tokenHash
      ? await db
          .prepare(
            `UPDATE customer_sessions SET idle=max(idle,min(absolute,?+CASE WHEN remembered=1 THEN ? ELSE ? END))
      WHERE token_hash=? AND idle>? AND absolute>? RETURNING remembered`,
          )
          .bind(now, 8 * day, 120 * minute, tokenHash, now, now)
          .first<{ remembered: number }>()
      : null;
    if (!session || !tokenHash) {
      if (req.method !== 'GET' || path.endsWith('/foto')) return respond(null, 401);
      const pointSlug = pointStorePath.exec(path)?.[1],
        point = url.searchParams.get('punto');
      if (
        pointSlug &&
        point !== null &&
        (url.searchParams.getAll('punto').length !== 1 ||
          !validOrderId.test(point) ||
          !(await d1DeliveryPoints(db).publicPoint(pointSlug, point)))
      )
        return message(
          'Este punto de entrega ya no está disponible. Pide un QR actualizado en la tienda.',
          404,
        );
      const query = new URLSearchParams({ modo: 'cliente' });
      if (pointSlug && point) query.set('punto', point);
      return redirect('/auth/google?' + query.toString(), t ? [cook(customerCookie, '', 0)] : []);
    }
    return customerRoute(req, db, tokenHash, now, respond, env.GOOGLE_MAPS_GEOCODING_KEY);
  }
  const teamAction = path === teamPath,
    teamStock = path === teamPath + '/inventario';
  const catalog = productPath.exec(path),
    orderPage = merchantOrderPath.exec(path),
    orderCheck = merchantOrderStatusPath.exec(path),
    points = deliveryPath.exec(path);
  const extras = merchantExtrasPath.exec(path);
  const operatingPath = /^\/tiendas\/([a-z0-9]+(?:-[a-z0-9]+)*)\/ajustes$/.exec(path);
  const categoryPath = /^\/tiendas\/([a-z0-9]+(?:-[a-z0-9]+)*)\/categorias-productos$/.exec(path);
  const translationPath = /^\/tiendas\/([a-z0-9]+(?:-[a-z0-9]+)*)\/traducciones$/.exec(path);
  if (
    req.method !== 'GET' &&
    path !== '/mis-tiendas' &&
    !catalog &&
    !points &&
    !orderPage?.[3] &&
    !createStorePath &&
    !adminPath &&
    !operatingPath &&
    !translationPath &&
    !categoryPath &&
    !extras &&
    !teamAction &&
    !teamStock &&
    !importPath
  )
    return respond(null, 405, { Allow: 'GET' });
  const cfg = credentials(env, origin + '/auth/google/callback');
  if (path === '/auth/google' || path === '/auth/google/callback') {
    if (!cfg)
      return message('El inicio de sesión con Google todavía no está activado.', 503, [clearFlow]);
    if (path === '/auth/google') {
      const existingBrowser = fromCookie(req, loginBudgetCookie),
        browser = existingBrowser ?? random();
      const customerToken = fromCookie(req, customerCookie),
        sessionForLogin = customerToken ?? fromCookie(req, sessionCookie);
      const actor = sessionForLogin
        ? await accountForSession(
            db,
            await hash(sessionForLogin),
            customerToken ? 'customer' : 'merchant',
            now,
          )
        : null;
      const scope = actor
        ? { kind: 'account' as const, id: actor.google_subject }
        : { kind: 'browser' as const, id: browser };
      const budgetCookie = existingBrowser ? [] : [cook(loginBudgetCookie, browser, 86_400)];
      const limited = await consumeBudget(db, 'google-login', scope, now);
      if (!limited.allowed)
        return message(limited.message, limited.status, budgetCookie, retryHeaders(limited));
      const token = random(),
        state = random(),
        nonce = random(),
        verifier = random();
      const accessMode: AccessMode =
        url.searchParams.get('modo') === 'cliente'
          ? url.searchParams.get('recordar') === '1'
            ? 'remembered_customer'
            : 'customer'
          : 'store';
      const candidatePoint = accessMode === 'store' ? null : url.searchParams.get('punto');
      const point =
        candidatePoint !== null &&
        (url.searchParams.getAll('punto').length !== 1 || !validOrderId.test(candidatePoint))
          ? null
          : candidatePoint
            ? await d1DeliveryPoints(db).publicById(candidatePoint)
            : null;
      if (candidatePoint !== null && !point)
        return message(
          'Este punto de entrega ya no está disponible. Pide un QR actualizado en la tienda.',
          404,
        );
      await db.batch([
        db.prepare('DELETE FROM store_login_flows WHERE expires<=?').bind(now),
        db
          .prepare(
            'INSERT INTO store_login_flows(flow_hash,state,nonce,verifier,expires,access_mode,delivery_point_id) VALUES (?,?,?,?,?,?,?)',
          )
          .bind(
            await hash(token),
            state,
            nonce,
            verifier,
            now + 10 * minute,
            accessMode,
            point?.id ?? null,
          ),
      ]);
      const q = new URLSearchParams({
        client_id: cfg.id,
        redirect_uri: cfg.returnUri,
        response_type: 'code',
        scope: 'openid email',
        prompt: 'select_account',
        state,
        nonce,
        code_challenge: await hash(verifier),
        code_challenge_method: 'S256',
      });
      return redirect('https://accounts.google.com/o/oauth2/v2/auth?' + q.toString(), [
        cook(flowCookie, token, 600),
        ...budgetCookie,
      ]);
    }
    const token = fromCookie(req, flowCookie),
      code = url.searchParams.get('code'),
      state = url.searchParams.get('state');
    if (
      !token ||
      !code ||
      !state ||
      url.searchParams.getAll('code').length !== 1 ||
      url.searchParams.getAll('state').length !== 1
    )
      return invalid('return_incomplete');
    const flow = await db
      .prepare(
        'DELETE FROM store_login_flows WHERE flow_hash=? AND state=? AND expires>? RETURNING state,nonce,verifier,access_mode,delivery_point_id',
      )
      .bind(await hash(token), state, now)
      .first<Flow & { access_mode: AccessMode; delivery_point_id: string | null }>();
    if (!flow) return invalid('flow_missing');
    let visitor: VerifiedIdentity;
    try {
      visitor = await exchange(code, flow, cfg);
    } catch (error) {
      return invalid(error instanceof GoogleExchangeError ? error.phase : 'exchange_rejected');
    }
    const verifiedEmail = normalEmail(visitor.email);
    if (
      !verifiedEmail ||
      !(await registerPlatformIdentity(
        db,
        visitor.subject,
        verifiedEmail,
        flow.access_mode === 'store' ? 'merchant' : 'customer',
        now,
      ))
    )
      return message('No se puede iniciar sesión con esta cuenta.', 403, [clearFlow]);
    if (flow.access_mode !== 'store') {
      const previous = fromCookie(req, customerCookie),
        value = random();
      const remembered = flow.access_mode === 'remembered_customer';
      const previousHash = previous ? await hash(previous) : '';
      const statements = [
        db.prepare('DELETE FROM customer_sessions WHERE idle<=? OR absolute<=?').bind(now, now),
      ];
      if (previousHash)
        statements.push(
          db.prepare('DELETE FROM customer_sessions WHERE token_hash=?').bind(previousHash),
        );
      const newHash = await hash(value);
      statements.push(
        db
          .prepare(
            'INSERT INTO customer_sessions(token_hash,google_subject,remembered,idle,absolute) VALUES (?,?,?,?,?)',
          )
          .bind(
            newHash,
            visitor.subject,
            Number(remembered),
            now + (remembered ? 8 * day : 120 * minute),
            now + (remembered ? 30 * day : day),
          ),
      );
      await db.batch(statements);
      if (!(await sessionAlive(db, newHash, 'customer', now)))
        return message('No se puede iniciar sesión con esta cuenta.', 403, [clearFlow]);
      const point = flow.delivery_point_id
        ? await d1DeliveryPoints(db).publicById(flow.delivery_point_id)
        : null;
      return redirect(point ? pointCartPath(point.store_slug, point.id) : '/comprar', [
        clearFlow,
        cook(customerCookie, value, remembered ? (30 * day) / 1000 : undefined),
      ]);
    }
    const previous = fromCookie(req, sessionCookie);
    const result = await openMerchantSession(
      {
        identity: visitor,
        ownerEmail: cfg.owner,
        creatorEmail: env.STORE_CREATOR_EMAIL?.trim().toLowerCase(),
        pilotStoreSlug: 'noctiva',
        now,
      },
      {
        sessions,
        tokens: {
          async issue() {
            const value = random();
            return { value, hash: await hash(value) };
          },
          async hashPrevious() {
            return previous ? hash(previous) : undefined;
          },
        },
      },
    );
    if (result.status === 'denied') return denied();
    return redirect('/mis-tiendas', [clearFlow, cook(sessionCookie, result.token)]);
  }
  const asset = (
    {
      '/tiendas/noctiva/portada.css': 'css',
      '/tiendas/noctiva/portada.js': 'js',
      '/tiendas/noctiva/dia.webp': 'day',
      '/tiendas/noctiva/noche.webp': 'night',
    } as Record<string, string>
  )[path];
  const templateAsset = /^\/tiendas\/([a-z0-9]+(?:-[a-z0-9]+)*)\/tema\.css$/.exec(path)?.[1];
  const storeSlug = /^\/tiendas\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(path)?.[1];
  if (
    !asset &&
    !templateAsset &&
    !storeSlug &&
    !operatingPath &&
    !translationPath &&
    !categoryPath &&
    !extras &&
    !catalog &&
    !orderPage &&
    !orderCheck &&
    !points &&
    !teamAction &&
    !teamStock &&
    path !== '/mis-tiendas' &&
    !createStorePath &&
    !adminPath &&
    !importPath
  )
    return respond(null, 404);
  if (!cfg) return message('El inicio de sesión con Google todavía no está activado.', 503);
  const t = fromCookie(req, sessionCookie);
  const tokenHash = t ? await hash(t) : undefined;
  const stores = tokenHash ? await sessions.listBySession(tokenHash, now) : null;
  if (!stores) {
    if (
      orderCheck ||
      (importPath && path !== onboardingPath) ||
      ((createStorePath ||
        adminPath ||
        orderPage ||
        operatingPath ||
        translationPath ||
        categoryPath ||
        extras) &&
        req.method !== 'GET')
    )
      return respond(null, 401);
    if (
      asset ||
      extras?.[3] ||
      catalog?.[4] === 'foto' ||
      points?.[3] === 'qr' ||
      points?.[3] === 'qr-png'
    )
      return respond(null, 401);
    if ((catalog || points) && req.method !== 'GET')
      return message(
        'Tu sesión de tienda ha caducado. Vuelve a entrar para guardar el producto.',
        401,
      );
    return redirect('/auth/google', t ? [cook(sessionCookie, '', 0)] : []);
  }
  if (templateAsset)
    return req.method === 'GET' && stores.some((s) => s.slug === templateAsset)
      ? renderImportedAsset(db, templateAsset, 'tema.css')
      : respond(null, 404);
  if (importPath)
    return tokenHash
      ? merchantOnboarding(req, db, tokenHash, now, env.ONBOARDING_WINDOWS_OCR_KEY, respond, env)
      : respond(null, 401);
  if (teamAction || teamStock) {
    if (!tokenHash || !stores) return respond(null, 401);
    if (teamStock) {
      if (!stores.some((s) => s.slug === 'noctiva' && s.accessRole === 'staff'))
        return respond(null, 403);
      return staffInventory(req, db, tokenHash, now);
    }
    const result = await teamEndpoint(req, db, tokenHash, now);
    if (result.ok && !req.headers.get('Accept')?.includes('application/json')) {
      const action = (await result.clone().json()) as { relogin?: boolean };
      return redirect(action.relogin ? '/auth/google' : '/mis-tiendas');
    }
    return result;
  }
  if (path === '/mis-tiendas' || createStorePath || adminPath) {
    if (!tokenHash) return respond(null, 401);
    const creators = d1StoreCreators(db);
    const canCreate = await creators.canCreate(tokenHash, now);
    // Same-origin form posts keep their Origin header in Chromium.
    const html = { 'Content-Type': 'text/html; charset=utf-8', 'Referrer-Policy': 'same-origin' };
    const isAdmin = canCreate && (await creators.isAdmin(tokenHash, now));
    if (!createStorePath && !adminPath && req.method === 'GET') {
      const team = (await storeIsArchived(db, 'noctiva'))
        ? null
        : await teamActor(db, tokenHash, now);
      const pending = await invitationsFor(db, tokenHash, now);
      const flash =
        url.searchParams.get('encargo') === 'aceptado' ? 'Ya puedes gestionar la tienda.' : '';
      const directory = publicDirectory(
        (await directoryRows(db)).filter(
          (s) => isAdmin || stores.some((allowed) => allowed.slug === s.slug),
        ),
        now,
      );
      const counts = await merchantDirectoryOrders(
        db,
        directory
          .filter(
            (s) =>
              isAdmin ||
              stores.some((allowed) => allowed.slug === s.slug && allowed.accessRole === 'owner'),
          )
          .map((s) => s.slug),
        now,
      );
      return respond(
        storeList(
          canCreate,
          isAdmin,
          (team
            ? invitationPanel(
                team.status === 'pending' && (team.inviteExpires ?? 0) > now,
                !!team.incoming,
              )
            : '') + ownershipPanel(pending.results, flash),
          directory,
          counts,
        ),
        200,
        html,
      );
    }
    if (adminPath && !isAdmin) return respond(null, 403);
    const renderPanel = async (
      selected: string | null,
      section: number,
      notice = '',
      status = 200,
      feeDraft?: string,
      userEmail?: string,
      radiusDraft?: string,
    ) => {
      const pageText = url.searchParams.get('sbom-pagina') ?? '1';
      const inventoryPage = /^[1-9][0-9]{0,3}$/.test(pageText) ? Number(pageText) : 1;
      const trashText = url.searchParams.get('papelera') ?? '1';
      const trashPage = /^[1-9][0-9]{0,3}$/.test(trashText) ? Number(trashText) : 1;
      const [overview, access, report, theme, fee, sbom, trash, maxRadius] = await Promise.all([
        creators.overview(),
        creators.accessList(),
        platformReport(db, now),
        platformTheme(db),
        storedOrderFee(db),
        sbomSummary(db, inventoryPage),
        creators.trash(tokenHash, now, trashPage),
        platformDeliveryRadius(db),
      ]);
      return respond(
        platformPanel(
          overview,
          access,
          report,
          theme,
          selected,
          section,
          notice,
          status >= 400,
          feeDraft ?? formatOrderFee(fee),
          feeDraft !== undefined,
          sbom,
          trash,
          userEmail ? await lookupPlatformUser(db, userEmail, now) : undefined,
          maxRadius,
          radiusDraft,
          await platformApiUsage(db, env, now),
        ),
        status,
        html,
      );
    };
    if (adminPath && req.method === 'GET') {
      if (url.searchParams.get('api-consumo') === '1') {
        if (
          req.headers.get('Sec-Fetch-Site') &&
          req.headers.get('Sec-Fetch-Site') !== 'same-origin'
        )
          return respond(null, 403);
        return respond(JSON.stringify(await platformApiUsage(db, env, now)), 200, {
          'Content-Type': 'application/json; charset=utf-8',
        });
      }
      if (url.searchParams.get('consumo') === '1')
        return renderPanel(
          null,
          6,
          url.searchParams.get('guardado') === 'presupuesto'
            ? 'Presupuesto mensual actualizado. No se han activado servicios de pago.'
            : '',
        );
      if (url.searchParams.has('sbom')) {
        const id = url.searchParams.get('sbom') ?? '',
          scope = url.searchParams.get('alcance');
        if (
          !sbomId(id) ||
          (scope !== 'runtime' && scope !== 'complete') ||
          url.searchParams.getAll('sbom').length !== 1 ||
          url.searchParams.getAll('alcance').length !== 1
        )
          return respond(null, 422);
        const file = await sbomDownload(db, id, scope);
        if (!file) return respond(null, 404);
        const safeRelease = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,69}$/.test(file.release)
          ? file.release
          : 'local';
        return respond(file.json, 200, {
          'Content-Type': 'application/vnd.cyclonedx+json; charset=utf-8',
          'Content-Disposition':
            'attachment; filename="pide-paga-' + safeRelease + '-' + scope + '.cdx.json"',
          'X-SBOM-SHA256': file.sha256,
        });
      }
      if (url.searchParams.has('sbom-pagina')) return renderPanel(null, 2);
      if (url.searchParams.has('borrar')) {
        const slug = url.searchParams.get('borrar') ?? '';
        if (slug === 'pide-paga') return respond(null, 403);
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 60) return respond(null, 422);
        const shop = await creators.deletionTarget(slug, tokenHash, now);
        return shop ? respond(storeDeletionPage(shop), 200, html) : respond(null, 404);
      }
      const selected = url.searchParams.get('tienda');
      if (url.searchParams.get('tarifa') === 'guardada')
        return renderPanel(selected, 3, 'Tarifa actualizada');
      const saved = url.searchParams.get('guardado');
      if (saved === 'radio') return renderPanel(selected, 3, 'Límite de reparto guardado.');
      if (url.searchParams.has('papelera'))
        return renderPanel(
          selected,
          3,
          saved === 'archivada'
            ? 'Tienda enviada a la papelera.'
            : saved === 'recuperada'
              ? 'Tienda recuperada.'
              : '',
        );
      return renderPanel(
        selected,
        saved === 'apariencia' ? 5 : selected ? 3 : 1,
        saved === 'apariencia'
          ? 'Apariencia guardada.'
          : saved === 'invitacion'
            ? 'Invitación disponible para ese correo de Google.'
            : saved === 'retirada'
              ? 'Invitación retirada.'
              : '',
      );
    }
    if (createStorePath && !canCreate) return respond(null, 403);
    if (req.method === 'GET') return respond(createStoreForm(), 200, html);
    if (req.method !== 'POST') return respond(null, 405, { Allow: 'GET, POST' });
    const site = req.headers.get('Sec-Fetch-Site');
    if (req.headers.get('Origin') !== origin || (site !== null && site !== 'same-origin'))
      return respond(null, 403);
    if (
      req.headers.get('Content-Type')?.split(';')[0]?.toLowerCase() !==
      'application/x-www-form-urlencoded'
    )
      return respond(null, 415);
    const reader = req.body?.getReader();
    if (!reader) return respond(null, 400);
    let bytes = 0,
      text = '';
    const decoder = new TextDecoder('utf-8', { fatal: true });
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        bytes += value.length;
        if (bytes > 2048) {
          void reader.cancel();
          return respond(null, 413);
        }
        text += decoder.decode(value, { stream: true });
      }
      text += decoder.decode();
    } catch {
      return respond(null, 400);
    } finally {
      reader.releaseLock();
    }
    const form = new URLSearchParams(text);
    if (path === '/mis-tiendas') {
      const slug = form.get('store') ?? '';
      if (
        form.get('action') !== 'accept-owner' ||
        form.size !== 2 ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
        slug.length > 60
      )
        return respond(null, 422);
      if (!(await acceptOwner(db, slug, tokenHash, now)))
        return message('La invitación ya no está disponible para esta cuenta.', 409);
      return redirect('/mis-tiendas?encargo=aceptado');
    }
    if (adminPath) {
      const slug = form.get('store') ?? '',
        email = (form.get('email') ?? '').trim().toLowerCase(),
        action = form.get('action');
      if (action === 'lookup-user' || action === 'revoke-user') {
        const requested = normalEmail(email);
        if (!requested || form.getAll('action').length !== 1 || form.getAll('email').length !== 1)
          return respond(null, 422);
        if (action === 'lookup-user') return renderPanel(null, 2, '', 200, undefined, requested);
        const confirm = normalEmail(form.get('confirm_email') ?? '');
        if (form.size !== 3 || !confirm || confirm !== requested)
          return renderPanel(
            null,
            2,
            'Escribe el mismo correo para confirmar la revocación.',
            422,
            undefined,
            requested,
          );
        const account = await lookupPlatformUser(db, requested, now);
        if (account.protected)
          return renderPanel(
            null,
            2,
            'La cuenta de administración de plataforma está protegida.',
            403,
            undefined,
            requested,
          );
        if (!(await revokePlatformUser(db, requested, tokenHash, now)))
          return renderPanel(
            null,
            2,
            'No se ha cambiado el acceso de esta cuenta.',
            409,
            undefined,
            requested,
          );
        return renderPanel(
          null,
          2,
          'Acceso revocado y sesiones cerradas.',
          200,
          undefined,
          requested,
        );
      }
      if (action === 'set-api-budget') {
        const cents =
          form.size === 2 && form.getAll('budget').length === 1
            ? parseOrderFee(form.get('budget') ?? '')
            : null;
        if (cents === null)
          return renderPanel(
            null,
            6,
            'Introduce un presupuesto válido en euros, con hasta dos decimales.',
            422,
          );
        if (!(await saveApiBudget(db, tokenHash, now, cents)))
          return renderPanel(null, 6, 'No se ha podido guardar el presupuesto.', 409);
        return redirect(platformCentre + '?consumo=1&guardado=presupuesto#seccion-6');
      }
      if (action === 'set-delivery-radius') {
        const submitted = form.get('max_km') ?? '';
        const km =
          form.size === 2 && form.getAll('max_km').length === 1
            ? parseDeliveryRadiusLimit(submitted)
            : null;
        if (km === null)
          return renderPanel(
            null,
            3,
            'Introduce un radio válido, sin decimales.',
            422,
            undefined,
            undefined,
            submitted.slice(0, 8),
          );
        if (!(await saveDeliveryRadiusLimit(db, tokenHash, now, km)))
          return renderPanel(
            null,
            3,
            'No se guardó el límite. Comprueba que ninguna tienda tenga un radio mayor.',
            409,
            undefined,
            undefined,
            submitted,
          );
        return redirect(platformCentre + '?guardado=radio#limite-de-reparto');
      }
      if (action === 'set-order-fee') {
        const submitted = form.get('fee') ?? '';
        const fee =
          form.size === 2 && form.getAll('fee').length === 1 ? parseOrderFee(submitted) : null;
        if (fee === null)
          return renderPanel(null, 3, 'No se ha cambiado la tarifa.', 422, submitted.slice(0, 12));
        await saveOrderFee(db, tokenHash, now, fee);
        return redirect(platformCentre + '?tarifa=guardada');
      }
      if (action === 'theme') {
        const palette = form.getAll('action').length === 1 ? readPalette(form) : null;
        if (!palette)
          return renderPanel(
            null,
            5,
            'Revisa el contraste de Texto de ficha y Acento sobre la Ficha en ambos modos.',
            422,
          );
        await updatePlatform(db, tokenHash, now, 'theme', '', '', palette);
        return redirect(platformCentre + '?guardado=apariencia');
      }
      if (action === 'invite-owner' || action === 'cancel-owner') {
        if (
          !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
          slug.length > 60 ||
          form.getAll('store').length !== 1 ||
          form.getAll('action').length !== 1 ||
          (action === 'invite-owner' &&
            (form.getAll('email').length !== 1 ||
              email.length > 254 ||
              !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)))
        )
          return respond(null, 422);
        if (slug === 'pide-paga') return respond(null, 403);
        if (!(await creators.deletionTarget(slug, tokenHash, now))) return respond(null, 404);
        await updatePlatform(
          db,
          tokenHash,
          now,
          action === 'invite-owner' ? 'invite' : 'cancel',
          slug,
          email,
        );
        return redirect(
          platformCentre +
            '?' +
            new URLSearchParams({
              tienda: slug,
              guardado: action === 'invite-owner' ? 'invitacion' : 'retirada',
            }),
        );
      }
      if (action === 'restore-store') {
        const when = form.get('archived_at') ?? '';
        if (
          form.size !== 3 ||
          form.getAll('store').length !== 1 ||
          form.getAll('action').length !== 1 ||
          !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
          slug.length > 60 ||
          !/^[0-9]{1,15}$/.test(when)
        )
          return respond(null, 422);
        if (slug === 'pide-paga') return respond(null, 403);
        if (!(await creators.restoreStore(slug, Number(when), tokenHash, now)))
          return renderPanel(
            null,
            3,
            'No se ha recuperado la tienda. La papelera ha cambiado; revisa la lista.',
            409,
          );
        return redirect(platformCentre + '?papelera=1&guardado=recuperada#papelera-tiendas');
      }
      if (action === 'delete') {
        if (
          !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
          slug.length > 60 ||
          ['store', 'confirmation', 'action'].some((key) => form.getAll(key).length !== 1)
        )
          return respond(null, 422);
        if (slug === 'pide-paga') return respond(null, 403);
        const shop = await creators.deletionTarget(slug, tokenHash, now);
        if (!shop) return respond(null, 404);
        if (form.get('confirmation') !== shop.name)
          return respond(
            storeDeletionPage(shop, 'El nombre escrito no coincide. No se ha borrado la tienda.'),
            422,
            html,
          );
        if (!(await creators.archiveStore(slug, shop.name, tokenHash, now)))
          return respond(null, 409);
        return redirect(platformCentre + '?papelera=1&guardado=archivada#papelera-tiendas');
      }
      if (
        ['store', 'email', 'action'].some((key) => form.getAll(key).length !== 1) ||
        !/^[-a-z0-9]{1,60}$/.test(slug) ||
        email.length > 254 ||
        !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ||
        (action !== 'grant' && action !== 'revoke')
      )
        return respond(null, 422);
      if (slug === 'pide-paga') return respond(null, 403);
      if (!(await creators.deletionTarget(slug, tokenHash, now))) return respond(null, 404);
      if (action === 'grant') await creators.grant(slug, email, tokenHash, now);
      else await creators.revoke(slug, email, tokenHash, now);
      return redirect(platformCentre + '?' + new URLSearchParams({ tienda: slug }));
    }
    const names = form.getAll('name');
    const candidate = names.length === 1 ? newStore(names[0]) : null;
    if (!candidate || candidate.slug === 'pide-paga')
      return respond(
        createStoreForm(names[0]?.slice(0, 80), 'Escribe un nombre válido para la tienda.'),
        422,
        html,
      );
    const values = form.getAll('category');
    const category = values.length === 0 ? null : values[0];
    if (values.length > 1 || (category !== null && !initialCategory(category)))
      return respond(
        createStoreForm(candidate.name, 'Selecciona un tipo de tienda disponible.'),
        422,
        html,
      );
    if (!(await creators.create(candidate, tokenHash, now, category))) {
      if (!(await creators.canCreate(tokenHash, now))) return respond(null, 403);
      return respond(
        createStoreForm(
          candidate.name,
          'Ya existe una tienda con esa dirección. Prueba otro nombre.',
          category ?? undefined,
        ),
        409,
        html,
      );
    }
    return redirect('/tiendas/' + encodeURIComponent(candidate.slug));
  }
  const selected = stores.find(
    (store) =>
      store.slug ===
      (asset
        ? 'noctiva'
        : (catalog?.[1] ??
          orderPage?.[1] ??
          orderCheck?.[1] ??
          points?.[1] ??
          operatingPath?.[1] ??
          translationPath?.[1] ??
          categoryPath?.[1] ??
          extras?.[1] ??
          storeSlug)),
  );
  // Cross-store inspection is only for platform admins, and never grants membership or shop writes.
  if (!selected && storeSlug && tokenHash && req.method === 'GET') {
    const requestedPage = url.searchParams.get('pagina') ?? '1';
    if (!/^\d{1,5}$/.test(requestedPage)) return respond(null, 404);
    const number = Math.max(1, Number(requestedPage));
    const view = await d1StoreCreators(db).inspect(storeSlug, tokenHash, now, number);
    if (view)
      return respond(storeInspectionPage(view, number), 200, {
        'Content-Type': 'text/html; charset=utf-8',
      });
  }
  if (!selected || !tokenHash) return respond(null, 404);
  if (!asset && selected.slug === 'noctiva' && selected.accessRole === 'staff') {
    const person = await lockedTeamMember(db, tokenHash, now);
    if (person) {
      if (path !== '/tiendas/noctiva' || url.searchParams.has('vista') || req.method !== 'GET')
        return respond(null, 403);
      const content = await staffPanel(db, person.role, tokenHash, now);
      return respond(
        merchantPage(selected.name, 'Área del equipo', content, {
          quietHeading: true,
          nav: { slug: selected.slug, active: 'products', canManage: false },
        }),
        200,
        {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'Referrer-Policy': 'same-origin',
        },
      );
    }
  }
  if (categoryPath) {
    if (selected.accessRole !== 'owner') return respond(null, 403);
    return productCategoryRoute(req, db, { slug: selected.slug, tokenHash, now }, respond, (body) =>
      merchantPage(selected.name, 'Categorías de productos', body, {
        nav: { slug: selected.slug, active: 'settings', canManage: true },
      }),
    );
  }
  if (translationPath) {
    if (selected.accessRole !== 'owner') return respond(null, 403);
    return automaticTranslationSettings(
      req,
      db,
      { slug: selected.slug, tokenHash, now },
      catalogTranslationIsConfigured(env),
      respond,
      (body) =>
        merchantPage(selected.name, 'Traducciones', body, {
          nav: { slug: selected.slug, active: 'settings', canManage: true },
        }),
    );
  }
  if (orderCheck) {
    if (req.method !== 'GET') return respond(null, 405, { Allow: 'GET' });
    if (selected.accessRole !== 'owner') return respond(null, 403);
    return respond(
      JSON.stringify(await orderStatus(req, db, { slug: selected.slug, tokenHash, now })),
      200,
      { 'Content-Type': 'application/json; charset=utf-8' },
    );
  }
  if (orderPage) {
    if (selected.accessRole !== 'owner') return respond(null, 403);
    const id = orderPage[2],
      action = orderPage[3],
      allowed = action === 'eliminar' ? ['GET', 'POST'] : action ? ['POST'] : ['GET'];
    if (!allowed.includes(req.method)) return respond(null, 405, { Allow: allowed.join(', ') });
    const scope = { slug: selected.slug, tokenHash, now };
    const manageOrder = new ManageMerchantOrder(d1Orders(db));
    if (action === 'eliminar' && req.method === 'GET') {
      return (await manageOrder.canPurge(scope, id))
        ? respond(orderPurgePage(selected.slug, selected.name, id), 200, {
            'Content-Type': 'text/html; charset=utf-8',
            'Referrer-Policy': 'same-origin',
          })
        : respond(null, 404);
    }
    if (action) {
      const site = req.headers.get('Sec-Fetch-Site');
      if (req.headers.get('Origin') !== url.origin || (site !== null && site !== 'same-origin'))
        return respond(null, 403);
      if (action === 'eliminar') {
        const invalid = await readTrashConfirmation(req);
        if (invalid) return respond(null, invalid);
      }
      const result = await manageOrder.execute(
        scope,
        id,
        action === 'eliminar'
          ? 'purge'
          : action === 'aceptar-envio'
            ? 'accept-delivery'
            : action === 'borrar'
              ? 'trash'
              : 'restore',
      );
      if (result.status === 'unavailable') return respond(null, 404);
      switch (result.action) {
        case 'purge':
          return redirect(merchantTrashUrl(selected.slug));
        case 'accept-delivery':
          return redirect('/tiendas/' + encodeURIComponent(selected.slug) + '/pedidos/' + id);
        case 'trash':
          return redirect(
            '/tiendas/' + encodeURIComponent(selected.slug) + '/pedidos?pedido=borrado',
          );
        case 'restore':
          return redirect(merchantTrashUrl(selected.slug) + '?pedido=recuperado');
      }
    }
    const page = await merchantOrderPage(req, db, scope, selected.name, orderPage[2]);
    return page
      ? respond(page, 200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Referrer-Policy': 'same-origin',
        })
      : respond(null, 404);
  }
  if (extras) {
    if (selected.accessRole !== 'owner') return respond(null, 403);
    return merchantExtras(
      req,
      db,
      { slug: selected.slug, tokenHash, now },
      extras,
      respond,
      (body) =>
        merchantPage(selected.name, 'Extras', body, {
          quietHeading: true,
          nav: { slug: selected.slug, active: 'extras', canManage: true },
        }),
    );
  }
  if (points) return merchantPoints(req, db, selected, tokenHash, now, points, respond);
  if (catalog) return productRoute(req, db, selected, tokenHash, now, catalog, respond);
  if (!asset) {
    const canManage = selected.accessRole === 'owner';
    const settings = !!operatingPath || url.searchParams.get('vista') === 'ajustes';
    if (settings && !canManage) return respond(null, 403);
    if (operatingPath && req.method !== 'POST') return respond(null, 405, { Allow: 'POST' });
    if (!operatingPath && req.method !== 'GET') return respond(null, 405, { Allow: 'GET' });
    const base = '/tiendas/' + encodeURIComponent(selected.slug);
    const imported =
      settings && selected.slug !== 'noctiva'
        ? await db
            .prepare('SELECT template,color,review_json FROM store_menu_imports WHERE slug=?')
            .bind(selected.slug)
            .first<{ template: string; color: string; review_json: string }>()
        : null;
    let radiusLimit = settings ? await platformDeliveryRadius(db) : undefined;
    let parsed: ReturnType<typeof parseStoreSettings> | undefined;
    if (operatingPath) {
      const site = req.headers.get('Sec-Fetch-Site');
      if (req.headers.get('Origin') !== url.origin || (site !== null && site !== 'same-origin'))
        return respond(null, 403);
      if (
        req.headers.get('Content-Type')?.split(';')[0]?.toLowerCase() !==
        'application/x-www-form-urlencoded'
      )
        return respond(null, 415);
      const body = await readBody(req, selected.slug === 'noctiva' ? 12_288 : 4096);
      if (typeof body === 'number') return respond(null, body);
      parsed = parseStoreSettings(
        new URLSearchParams(await body.text()),
        selected.slug === 'noctiva',
        !!imported,
        radiusLimit,
      );
      if (!parsed.error) {
        if (
          await saveStoreSettings(
            db,
            { slug: selected.slug, tokenHash, now },
            parsed.data,
            parsed.contactProvided,
          )
        )
          return redirect(base + '?vista=ajustes&guardado=1');
        radiusLimit = await platformDeliveryRadius(db);
        if (parsed.data.radius_km <= radiusLimit) return respond(null, 403);
        parsed.error = `El límite de reparto ha cambiado. Elige un radio de hasta ${radiusLimit} km.`;
      }
    }
    const [products, orders, operating, pickup, appearance, team] = await Promise.all([
      settings ? '' : catalogForShop(url, db, selected.slug, tokenHash, now, canManage),
      canManage ? d1Orders(db).count({ slug: selected.slug, tokenHash, now }) : null,
      settings ? (parsed?.data ?? loadStoreSettings(db, selected.slug)) : null,
      settings && selected.slug === 'noctiva'
        ? d1DeliveryPoints(db).pickupPoints(selected.slug)
        : [],
      settings && selected.slug === 'noctiva' ? storedAppearance(db) : null,
      settings && selected.slug === 'noctiva' ? teamView(db, tokenHash, now, cfg.owner) : undefined,
    ]);
    const count = canManage ? (orders?.count ?? 0) : undefined;
    const tools =
      count === undefined
        ? ''
        : liveOrderTools(base, count, {
            settings,
            lifetime: orders?.lifetime,
            revision: orders?.revision,
          });
    const feedback = parsed?.error
      ? {
          error: parsed.error,
          draft: parsed.draft,
          paymentDraft: parsed.paymentDraft,
          exceptionDraft: parsed.exceptionDraft,
        }
      : url.searchParams.get('guardado') === '1'
        ? { saved: true as const }
        : undefined;
    const noctivaSettings = appearance
      ? { pointCount: pickup.length, tools, name: selected.name, now, appearance, team }
      : undefined;
    const body = operating
      ? (noctivaSettings
          ? ''
          : `<section class="merchant-settings" aria-label="Ajustes de avisos"><h2>Avisos de pedidos</h2>${tools}</section>`) +
        storeSettingsForm(
          base,
          operating,
          !!mapsBrowserKey(env.GOOGLE_MAPS_BROWSER_KEY),
          feedback,
          noctivaSettings,
          imported ? { ...imported, review: importReview(imported.review_json) } : undefined,
          radiusLimit,
        ) +
        '<section class="merchant-settings"><h2 data-i18n="Categorías de productos">Categorías de productos</h2><a href="' +
        base +
        '/categorias-productos" data-i18n="Gestionar categorías">Gestionar categorías</a></section>' +
        '<section class="merchant-settings"><h2>Idiomas de la carta</h2><a href="' +
        base +
        '/traducciones">Traducción automática</a></section>'
      : tools + products;
    return respond(
      merchantPage(selected.name, selected.name, body, {
        dashboard: true,
        nav: { slug: selected.slug, active: settings ? 'settings' : 'products', canManage, count },
      }),
      parsed?.error ? 422 : 200,
      { 'Content-Type': 'text/html; charset=utf-8', 'Referrer-Policy': 'same-origin' },
    );
  }
  if (asset === 'css')
    return respond(customerCss + merchantCss + merchantExtrasCss, 200, {
      'Content-Type': 'text/css; charset=utf-8',
    });
  if (asset === 'js')
    return respond(showcaseScript, 200, {
      'Content-Type': 'application/javascript; charset=utf-8',
    });
  const mode = asset === 'day' ? 'day' : 'night';
  const uploaded = url.searchParams.get('original') === '1' ? null : await customCover(db, mode);
  return uploaded
    ? respond(
        Uint8Array.from(new Uint8Array(uploaded.bytes)),
        200,
        appearanceCoverHeaders(uploaded.type),
      )
    : respond(
        Uint8Array.from(atob(mode === 'day' ? dayImage : nightImage), (c) => c.charCodeAt(0)),
        200,
        appearanceCoverHeaders('image/webp'),
      );
}
