import { readCartIcon, saveCartIcon } from './cart-appearance.js';
import { validCartIcon } from './cart-icons.js';
import {
  submitImprovement,
  renderImprovementRequests,
  changeImprovementStatus,
} from './design-improvement.js';
import { transcribeVoice, type VoiceTranscriptionEnv } from './voice-transcription.js';
import { merchantTableRoute, mesasCss } from './mesas-http.js';
import { mesasScript } from './mesas-browser.js';
import { orderModeRoute, orderModeLink } from './order-mode-http.js';
import { readServiceSettings, otherDeliveryConfigured } from './service-modes.js';
import {
  designLibraryPath,
  storeDesignPath,
  masterDesignPath,
  designAsset,
  designEditorCss,
  designEditorScript,
  designEditorStyles,
  designLibrary,
  designEndpoint,
} from './design-editor.js';
import { templateId } from './domain/store-design.js';
import { productCategoryRoute } from './product-category-http.js';
import { ProductCategories } from './adapters/d1-product-categories.js';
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
import {
  invitationOwnerPath,
  invitationRecipientPath,
  invitationRecipientScriptPath,
  invitationRecipientStylePath,
  invitationProofCookie,
  invitationProofSeconds,
  invitationOwnerEndpoint,
  invitationRedemption,
  readInvitationProof,
  issueInvitationProof,
} from './noctiva-team-invitation-links.js';
import {
  invitationRecipientPage,
  invitationRecipientScript,
  invitationRecipientCss,
} from './noctiva-team-invitation-view.js';

import { invitationPanel, staffInventory, staffPanel, teamCss } from './noctiva-team-view.js';
import { faviconLink } from './brand.js';
import { backLink, backLinkCss } from './back-link.js';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { d1Orders, validOrderId } from './adapters/d1-orders.js';
import { ManageMerchantOrder } from './application/manage-merchant-order.ts';
import { d1DeliveryPoints } from './adapters/d1-delivery-points.js';
import {
  deliveryPath,
  merchantTrashUrl,
  pointCartPath,
  pointStorePath,
  customerReturnSlug,
  customerReturnQuery,
  customerReturnPath,
  customerReturnFromState,
} from './delivery-paths.js';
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
import {
  platformSessionPolicy,
  platformSessionPolicies,
  isSessionKind,
  validSessionPolicy,
} from './platform-session-policy.js';
import { storeIsArchived } from './store-trash.js';
import {
  legacyStoreError,
  storeList,
  storeDeletionPage,
  storeInspectionPage,
} from './store-list.js';
import {
  platformPanel,
  ownershipPanel,
  platformCentre,
  type PlatformPanelFeedback,
} from './platform-panel.js';
import { platformApiUsage } from './platform-api-usage.js';
import { sbomDownload, sbomId, sbomSummary } from './platform-sbom.js';
import { platformPanelCss, platformPanelScript } from './platform-assets.js';
import { platformTheme, platformThemeCss, readPaletteResult } from './platform-theme.js';
import {
  acceptOwner,
  invitationsFor,
  platformReport,
  updatePlatform,
  saveOrderFee,
  storedOrderFee,
  saveDeliveryRadiusLimit,
  saveApiBudget,
  saveSessionPolicy,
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
export type StoreEnv = TranslationEnv &
  VoiceTranscriptionEnv & {
    DB: Database;
    APP_ORIGIN?: string;
    GOOGLE_CLIENT_ID?: string;
    GOOGLE_CLIENT_SECRET?: string;
    NOCTIVA_OWNER_EMAIL?: string;
    STORE_CREATOR_EMAIL?: string;
    GOOGLE_MAPS_BROWSER_KEY?: string;
    GOOGLE_MAPS_GEOCODING_KEY?: string;
    ONBOARDING_WINDOWS_OCR_KEY?: string;
    ONBOARDING_CLOUD_WEB_HOSTS?: string;
    CLOUDFLARE_BROWSER_RUN_FREE_VERIFIED?: string;
    CLOUDFLARE_BROWSER_RUN_ACCOUNT_ID?: string;
    CLOUDFLARE_BROWSER_RUN_TOKEN?: string;
    CLOUDFLARE_BROWSER_RUN_HOSTS?: string;
    PLATFORM_SESSION_SSE?: string;
    PIDE_PAGA_SITES_TEST_ADMIN_EMAIL?: string;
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
async function merchantSessionDurations(db: Database) {
  const policy = await platformSessionPolicy(db, 'merchant');
  return { idleMinutes: policy.idle_minutes, absoluteMinutes: policy.absolute_minutes };
}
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
  const response = await merchantRouteInternal(req, env, now, exchange);
  const url = new URL(req.url);
  // Only successful, user-initiated merchant actions extend new sessions.
  // Read-only status, passive polling, assets and failed actions never do.
  const navigation =
    req.method === 'GET' &&
    response?.status === 200 &&
    response.headers.get('Content-Type')?.startsWith('text/html') &&
    (req.headers.get('Sec-Fetch-Dest') === 'document' ||
      req.headers.get('Accept')?.includes('text/html')) &&
    req.headers.get('Sec-Fetch-Site') !== 'cross-site';
  const mutation =
    req.method === 'POST' &&
    response &&
    response.status >= 200 &&
    response.status < 400 &&
    req.headers.get('Origin') === configuredOrigin(env.APP_ORIGIN) &&
    [null, 'same-origin'].includes(req.headers.get('Sec-Fetch-Site'));
  if (/^\/(?:tiendas|mis-tiendas)(?:\/|$)/.test(url.pathname) && (navigation || mutation)) {
    const token = fromCookie(req, sessionCookie);
    if (token) {
      try {
        await env.DB.prepare(
          'UPDATE merchant_account_sessions SET idle=max(idle,min(absolute,?+idle_duration_ms)) WHERE token_hash=? AND idle>? AND absolute>? AND idle_duration_ms IS NOT NULL RETURNING token_hash',
        )
          .bind(now, await hash(token), now, now)
          .first();
      } catch {
        // Renewal is optional after authorization: keep the old expiry and original
        // response, particularly when a business mutation already committed.
      }
    }
  }
  return response;
}
async function merchantRouteInternal(
  req: Request,
  env: StoreEnv,
  now: number,
  exchange: Exchange,
): Promise<Response | null> {
  const wallStart = Date.now();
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
    const active = tokenHash
      ? await db
          .prepare(
            mode === 'cliente'
              ? 'SELECT remembered FROM customer_sessions WHERE token_hash=? AND idle>? AND absolute>?'
              : 'SELECT 0 AS remembered FROM merchant_account_sessions WHERE token_hash=? AND idle>? AND absolute>?',
          )
          .bind(tokenHash, now, now)
          .first<{ remembered: number }>()
      : null;
    if (!active) return respond(null, 401, {}, [cook(cookie, '', 0)]);
    const enabled = mode === 'tienda' && env.PLATFORM_SESSION_SSE === '1';
    if (path === '/sesion/estado') {
      const policy = await platformSessionPolicy(
        db,
        mode === 'tienda' ? 'merchant' : active.remembered ? 'remembered' : 'customer',
      );
      return respond(null, 204, {
        'X-Session-SSE': enabled ? '1' : '0',
        'X-Session-Poll-Seconds': String(policy.poll_seconds),
      });
    }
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
  if (path === '/mesas.js' && req.method === 'GET')
    return respond(mesasScript, 200, { 'Content-Type': 'text/javascript; charset=utf-8' });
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
        mesasCss +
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
  if (path === designAsset || path === designEditorCss)
    return req.method === 'GET'
      ? respond(path === designAsset ? designEditorScript : designEditorStyles, 200, {
          'Content-Type':
            path === designAsset ? 'text/javascript; charset=utf-8' : 'text/css; charset=utf-8',
        })
      : respond(null, 405);
  const designAction = /\/(solicitud|transcribir)$/.exec(path)?.[1];
  const designBase = designAction ? path.slice(0, -designAction.length - 1) : path;
  const designMaster = masterDesignPath.exec(designBase);
  const designShop = storeDesignPath.exec(designBase);
  const designPath = path === designLibraryPath || !!designMaster || !!designShop;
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
    !designPath &&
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
  if (path === invitationRecipientScriptPath || path === invitationRecipientStylePath)
    return req.method === 'GET'
      ? respond(
          path === invitationRecipientScriptPath
            ? invitationRecipientScript
            : invitationRecipientCss,
          200,
          {
            'Content-Type':
              path === invitationRecipientScriptPath
                ? 'text/javascript; charset=utf-8'
                : 'text/css; charset=utf-8',
          },
        )
      : respond(null, 405, { Allow: 'GET' });
  if (path === invitationRecipientPath) {
    // The owner-private Sites adapter intentionally cannot authenticate a real recipient.
    // No bypass, proof cookie, or simulated recipient is introduced in that environment.
    const testOnly = !!env.PIDE_PAGA_SITES_TEST_ADMIN_EMAIL;
    const configured = !!credentials(env, origin + '/auth/google/callback');
    const proof = fromCookie(req, invitationProofCookie);
    const proofHash = proof ? await hash(proof) : '';
    const identity =
      !testOnly && configured && proofHash ? await readInvitationProof(db, proofHash, now) : null;
    if (req.method === 'GET')
      return respond(
        invitationRecipientPage(
          identity?.email ?? '',
          testOnly,
          !configured,
          identity ? await hash('invitation-page:' + proofHash) : '',
        ),
        200,
        {
          'Content-Type': 'text/html; charset=utf-8',
        },
      );
    if (req.method !== 'POST') return respond(null, 405, { Allow: 'GET, POST' });
    if (testOnly || !configured) return respond(null, 503);
    const result = await invitationRedemption(req, db, proofHash, now);
    if ('response' in result) return result.response;
    const previous = fromCookie(req, sessionCookie);
    // Membership was created by the atomic link transition, so the existing
    // merchant-session use case can now authorize this actual Google identity.
    const session = await openMerchantSession(
      {
        identity: result.accepted,
        pilotStoreSlug: 'noctiva',
        now,
        ...(await merchantSessionDurations(db)),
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
    const cookies = [cook(invitationProofCookie, '', 0)];
    if (session.status === 'opened') cookies.push(cook(sessionCookie, session.token));
    return respond(
      JSON.stringify({
        accepted: true,
        destination: session.status === 'opened' ? '/mis-tiendas' : '/auth/google',
      }),
      200,
      { 'Content-Type': 'application/json; charset=utf-8' },
      cookies,
    );
  }
  if (path === '/auth/google/salir' || path === '/cliente/salir') {
    if (req.method !== 'POST') return respond(null, 405, { Allow: 'POST' });
    const site = req.headers.get('Sec-Fetch-Site');
    if (req.headers.get('Origin') !== origin || (site !== null && site !== 'same-origin'))
      return denied();
    // Log out of Pide-Paga in this browser (both roles), leaving Google's own session alone.
    const merchant = fromCookie(req, sessionCookie),
      customer = fromCookie(req, customerCookie),
      flow = fromCookie(req, flowCookie),
      invitationProof = fromCookie(req, invitationProofCookie);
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
    if (invitationProof)
      statements.push(
        db
          .prepare('DELETE FROM noctiva_team_invitation_auth WHERE token_hash=?')
          .bind(await hash(invitationProof)),
      );
    if (statements.length) await db.batch(statements);
    return redirect('/', [
      cook(sessionCookie, '', 0),
      cook(customerCookie, '', 0),
      clearFlow,
      ...(invitationProof ? [cook(invitationProofCookie, '', 0)] : []),
    ]);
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
    if (
      customerAvailabilityPath.test(path) ||
      customerCartReconcilePath.test(path) ||
      /\/(?:foto|[^/]+\.(?:js|css|webp|png|jpg|svg))$/.test(path)
    ) {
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
            `UPDATE customer_sessions SET idle=max(idle,min(absolute,?+COALESCE(idle_duration_ms,CASE WHEN remembered=1 THEN ? ELSE ? END)))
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
      else {
        const returnSlug = customerReturnSlug(pointSlug);
        if (returnSlug) query.set('tienda', returnSlug);
      }
      return redirect('/auth/google?' + query.toString(), t ? [cook(customerCookie, '', 0)] : []);
    }
    return customerRoute(req, db, tokenHash, now, respond, env.GOOGLE_MAPS_GEOCODING_KEY);
  }
  const teamAction = path === teamPath,
    teamStock = path === teamPath + '/inventario',
    teamLinksAction = path === invitationOwnerPath;
  const catalog = productPath.exec(path),
    orderPage = merchantOrderPath.exec(path),
    orderCheck = merchantOrderStatusPath.exec(path),
    points = deliveryPath.exec(path);
  const extras = merchantExtrasPath.exec(path);
  const operatingPath = /^\/tiendas\/([a-z0-9]+(?:-[a-z0-9]+)*)\/ajustes$/.exec(path);
  const categoryPath = /^\/tiendas\/([a-z0-9]+(?:-[a-z0-9]+)*)\/categorias-productos$/.exec(path);
  const tableLayoutPath = /^\/tiendas\/([a-z0-9]+(?:-[a-z0-9]+)*)\/mesas(?:\/(disponible))?$/.exec(
    path,
  );
  const orderModePath = /^\/tiendas\/([a-z0-9]+(?:-[a-z0-9]+)*)\/modalidad-pedidos$/.exec(path);
  const translationPath = /^\/tiendas\/([a-z0-9]+(?:-[a-z0-9]+)*)\/traducciones$/.exec(path);
  if (
    req.method !== 'GET' &&
    path !== '/mis-tiendas' &&
    !catalog &&
    !points &&
    !orderPage?.[3] &&
    !designPath &&
    !createStorePath &&
    !adminPath &&
    !operatingPath &&
    !translationPath &&
    !categoryPath &&
    !orderModePath &&
    !tableLayoutPath &&
    !extras &&
    !teamAction &&
    !teamStock &&
    !teamLinksAction &&
    !importPath
  )
    return respond(null, 405, { Allow: 'GET' });
  const cfg = credentials(env, origin + '/auth/google/callback');
  if (path === '/auth/google' || path === '/auth/google/callback') {
    if (!cfg)
      return message('El inicio de sesión con Google todavía no está activado.', 503, [clearFlow]);
    if (path === '/auth/google') {
      const teamInvitation = url.searchParams.has('equipo');
      if (
        teamInvitation &&
        (url.searchParams.toString() !== 'equipo=1' || env.PIDE_PAGA_SITES_TEST_ADMIN_EMAIL)
      )
        return respond(null, 422);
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
        nonce = random(),
        verifier = random();
      const accessMode: AccessMode =
        url.searchParams.get('modo') === 'cliente'
          ? url.searchParams.get('recordar') === '1'
            ? 'remembered_customer'
            : 'customer'
          : 'store';
      const candidatePoint = accessMode === 'store' ? null : url.searchParams.get('punto');
      const returnSlug =
        accessMode !== 'store' && candidatePoint === null
          ? customerReturnQuery(url.searchParams)
          : null;
      const state = random() + (returnSlug ? '.' + returnSlug : '');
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
            'INSERT INTO store_login_flows(flow_hash,state,nonce,verifier,expires,access_mode,delivery_point_id,team_invitation) VALUES (?,?,?,?,?,?,?,?)',
          )
          .bind(
            await hash(token),
            state,
            nonce,
            verifier,
            now + 10 * minute,
            accessMode,
            point?.id ?? null,
            Number(teamInvitation),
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
        'DELETE FROM store_login_flows WHERE flow_hash=? AND state=? AND expires>? RETURNING state,nonce,verifier,access_mode,delivery_point_id,team_invitation',
      )
      .bind(await hash(token), state, now)
      .first<
        Flow & {
          access_mode: AccessMode;
          delivery_point_id: string | null;
          team_invitation: number;
        }
      >();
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
    if (flow.team_invitation === 1) {
      if (
        flow.access_mode !== 'store' ||
        flow.delivery_point_id !== null ||
        env.PIDE_PAGA_SITES_TEST_ADMIN_EMAIL
      )
        return denied();
      const previous = fromCookie(req, invitationProofCookie);
      const proof = await issueInvitationProof(
        db,
        { subject: visitor.subject, email: verifiedEmail },
        now,
        previous ? await hash(previous) : undefined,
      );
      return proof
        ? redirect(invitationRecipientPath, [
            clearFlow,
            cook(invitationProofCookie, proof, invitationProofSeconds),
          ])
        : denied();
    }
    if (flow.access_mode !== 'store') {
      const previous = fromCookie(req, customerCookie),
        value = random();
      const remembered = flow.access_mode === 'remembered_customer';
      const policy = await platformSessionPolicy(db, remembered ? 'remembered' : 'customer');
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
            'INSERT INTO customer_sessions(token_hash,google_subject,remembered,idle,absolute,idle_duration_ms) VALUES (?,?,?,?,?,?)',
          )
          .bind(
            newHash,
            visitor.subject,
            Number(remembered),
            now + policy.idle_minutes * minute,
            now + policy.absolute_minutes * minute,
            policy.idle_minutes * minute,
          ),
      );
      await db.batch(statements);
      if (!(await sessionAlive(db, newHash, 'customer', now)))
        return message('No se puede iniciar sesión con esta cuenta.', 403, [clearFlow]);
      const point = flow.delivery_point_id
        ? await d1DeliveryPoints(db).publicById(flow.delivery_point_id)
        : null;
      return redirect(
        point
          ? pointCartPath(point.store_slug, point.id)
          : customerReturnPath(customerReturnFromState(flow.state)),
        [
          clearFlow,
          cook(customerCookie, value, remembered ? policy.absolute_minutes * 60 : undefined),
        ],
      );
    }
    const previous = fromCookie(req, sessionCookie);
    const result = await openMerchantSession(
      {
        identity: visitor,
        ownerEmail: cfg.owner,
        creatorEmail: env.STORE_CREATOR_EMAIL?.trim().toLowerCase(),
        pilotStoreSlug: 'noctiva',
        now,
        ...(await merchantSessionDurations(db)),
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
    !orderModePath &&
    !tableLayoutPath &&
    !extras &&
    !catalog &&
    !orderPage &&
    !orderCheck &&
    !points &&
    !teamAction &&
    !teamStock &&
    !teamLinksAction &&
    path !== '/mis-tiendas' &&
    !designPath &&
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
    if (teamLinksAction) return respond(null, 401);
    if (
      (designPath && req.method !== 'GET') ||
      orderCheck ||
      tableLayoutPath?.[2] ||
      (importPath && path !== onboardingPath) ||
      ((createStorePath ||
        adminPath ||
        orderPage ||
        operatingPath ||
        translationPath ||
        categoryPath ||
        orderModePath ||
        tableLayoutPath ||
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
  if (designPath) {
    if (!tokenHash || !stores) return respond(null, 401);
    if (
      req.method === 'POST' &&
      (req.headers.get('Origin') !== origin ||
        ![null, 'same-origin'].includes(req.headers.get('Sec-Fetch-Site')))
    )
      return respond(null, 403);
    if (designAction) {
      if (req.method !== 'POST') return respond(null, 405);
      const target =
        designShop && stores.some((s) => s.slug === designShop[1] && s.accessRole === 'owner')
          ? { kind: 'store' as const, slug: designShop[1] }
          : designMaster &&
              templateId(designMaster[1]) &&
              (await d1StoreCreators(db).isAdmin(tokenHash, now))
            ? { kind: 'master' as const, id: designMaster[1] }
            : null;
      if (!target) return respond(null, 403);
      const actor = await accountForSession(db, tokenHash, 'merchant', now);
      if (!actor) return respond(null, 401);
      if (designAction === 'solicitud') {
        const limit = await consumeBudget(
          db,
          'design-improvement',
          { kind: 'account', id: actor.google_subject },
          now,
        );
        if (!limit.allowed) return respond(null, limit.status, retryHeaders(limit));
        return submitImprovement(req, db, target, tokenHash, now, respond);
      }
      if (
        req.headers.get('Content-Type')?.split(';')[0] !== 'audio/wav' ||
        req.headers.get('X-Voice-Consent') !== '1'
      )
        return respond(null, 415);
      const audio = await readBody(req, 960044);
      if (typeof audio === 'number') return respond(null, audio);
      const result = await transcribeVoice(
        db,
        env,
        await audio.arrayBuffer(),
        actor.google_subject,
        now,
        fetch,
        () => now + (Date.now() - wallStart),
      );
      const status = result.ok
        ? 200
        : result.code === 'invalid-audio'
          ? 422
          : result.code === 'quota' || result.code === 'rate-limit'
            ? 429
            : 503;
      return respond(JSON.stringify(result), status, {
        'Content-Type': 'application/json; charset=utf-8',
      });
    }
    if (designShop) {
      const shop = stores.find((s) => s.slug === designShop[1] && s.accessRole === 'owner');
      return shop
        ? designEndpoint(
            req,
            db,
            respond,
            { kind: 'store', slug: shop.slug, name: shop.name },
            path,
            tokenHash,
            now,
          )
        : respond(null, 403);
    }
    if (!(await d1StoreCreators(db).isAdmin(tokenHash, now))) return respond(null, 403);
    if (path === designLibraryPath)
      return req.method === 'GET' ? designLibrary(db, respond) : respond(null, 405);
    return designMaster && templateId(designMaster[1])
      ? designEndpoint(
          req,
          db,
          respond,
          { kind: 'master', id: designMaster[1] },
          path,
          tokenHash,
          now,
        )
      : respond(null, 404);
  }
  if (templateAsset)
    return req.method === 'GET' && stores.some((s) => s.slug === templateAsset)
      ? renderImportedAsset(db, templateAsset, 'tema.css')
      : respond(null, 404);
  if (importPath)
    return tokenHash
      ? merchantOnboarding(req, db, tokenHash, now, env.ONBOARDING_WINDOWS_OCR_KEY, respond, env)
      : respond(null, 401);
  if (teamLinksAction)
    return tokenHash
      ? invitationOwnerEndpoint(req, db, tokenHash, now, !!env.PIDE_PAGA_SITES_TEST_ADMIN_EMAIL)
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
      if (url.searchParams.get('vista') === 'plantillas')
        return isAdmin ? designLibrary(db, respond) : respond(null, 403);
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
      feedback?: PlatformPanelFeedback,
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
          feedback,
          await renderImprovementRequests(
            db,
            /^[1-9][0-9]{0,3}$/.test(url.searchParams.get('solicitudes') ?? '')
              ? Number(url.searchParams.get('solicitudes'))
              : 1,
          ),
          await platformSessionPolicies(db),
          env.PLATFORM_SESSION_SSE === '1',
        ),
        status,
        html,
      );
    };
    if (adminPath && req.method === 'GET') {
      if (url.searchParams.has('solicitudes')) return renderPanel(null, 7);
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
      if (saved === 'sesion') return renderPanel(null, 8, 'Política de sesión guardada.');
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
    if (req.method === 'GET') return redirect(onboardingPath);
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
        if (form.getAll('action').length !== 1 || form.getAll('email').length > 1)
          return respond(null, 422);
        if (!requested) {
          if (action !== 'lookup-user') return respond(null, 422);
          return renderPanel(
            null,
            2,
            'Introduce un correo válido.',
            422,
            undefined,
            undefined,
            undefined,
            { field: 'lookup-user-email', draft: (form.get('email') ?? '').slice(0, 254) },
          );
        }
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
            undefined,
            !confirm || confirm !== requested
              ? {
                  field: 'confirm-revoke-email',
                  draft: (form.get('confirm_email') ?? '').slice(0, 254),
                }
              : undefined,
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
      if (action === 'improvement-status') {
        if (
          form.size !== 3 ||
          form.getAll('request').length !== 1 ||
          form.getAll('status').length !== 1
        )
          return respond(null, 422);
        if (
          !(await changeImprovementStatus(
            db,
            form.get('request') ?? '',
            form.get('status') ?? '',
            tokenHash,
            now,
          ))
        )
          return respond(null, 422);
        return redirect(platformCentre + '?solicitudes=1#seccion-7');
      }
      if (action === 'set-session-policy') {
        const rawKind = form.get('kind') ?? '';
        if (
          !isSessionKind(rawKind) ||
          form.size !== 5 ||
          ['action', 'kind', 'idle_minutes', 'absolute_minutes', 'poll_seconds'].some(
            (key) => form.getAll(key).length !== 1,
          )
        )
          return renderPanel(null, 8, 'Solicitud de sesión no válida.', 422);
        const integer = (field: string) => {
          const value = form.get(field) ?? '';
          return /^[1-9][0-9]{0,4}$/.test(value) ? Number(value) : NaN;
        };
        const policy = {
          kind: rawKind,
          idle_minutes: integer('idle_minutes'),
          absolute_minutes: integer('absolute_minutes'),
          poll_seconds: integer('poll_seconds'),
        };
        if (!validSessionPolicy(policy)) {
          const field =
            !Number.isSafeInteger(policy.idle_minutes) ||
            policy.idle_minutes > policy.absolute_minutes
              ? 'idle_minutes'
              : !Number.isSafeInteger(policy.absolute_minutes) ||
                  policy.absolute_minutes >
                    (rawKind === 'merchant' ? 1440 : rawKind === 'customer' ? 10080 : 43200)
                ? 'absolute_minutes'
                : 'poll_seconds';
          return renderPanel(
            null,
            8,
            'Introduce valores enteros dentro de los límites indicados; la inactividad no puede superar la duración máxima.',
            422,
            undefined,
            undefined,
            undefined,
            {
              field: 'session-' + rawKind + '-' + field,
              draft: (form.get(field) ?? '').slice(0, 8),
              rowDraft: Object.fromEntries(
                ['idle_minutes', 'absolute_minutes', 'poll_seconds'].map((key) => [
                  'session-' + rawKind + '-' + key,
                  (form.get(key) ?? '').slice(0, 8),
                ]),
              ),
            },
          );
        }
        if (!(await saveSessionPolicy(db, tokenHash, now, policy)))
          return renderPanel(null, 8, 'No se pudo guardar la política de sesión.', 403);
        return redirect(platformCentre + '?guardado=sesion#seccion-8');
      }
      if (action === 'set-api-budget') {
        const submitted = form.get('budget') ?? '';
        const cents =
          form.size === 2 && form.getAll('budget').length === 1 ? parseOrderFee(submitted) : null;
        if (cents === null)
          return renderPanel(
            null,
            6,
            'Introduce un presupuesto válido en euros, con hasta dos decimales.',
            422,
            undefined,
            undefined,
            undefined,
            form.getAll('budget').length <= 1 && parseOrderFee(submitted) === null
              ? { field: 'api-budget', draft: submitted.slice(0, 12) }
              : undefined,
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
            form.getAll('max_km').length <= 1 && parseDeliveryRadiusLimit(submitted) === null
              ? { field: 'platform-radius' }
              : undefined,
          );
        if (!(await saveDeliveryRadiusLimit(db, tokenHash, now, km))) {
          // A failed write is not necessarily a field error; only identify the
          // radius when a conflicting store radius actually exists.
          const conflict = await db
            .prepare('SELECT 1 AS conflict FROM store_operating_settings WHERE radius_km>? LIMIT 1')
            .bind(km)
            .first<{ conflict: number }>();
          return renderPanel(
            null,
            3,
            'No se guardó el límite. Comprueba que ninguna tienda tenga un radio mayor.',
            409,
            undefined,
            undefined,
            submitted,
            conflict ? { field: 'platform-radius' } : undefined,
          );
        }
        return redirect(platformCentre + '?guardado=radio#limite-de-reparto');
      }
      if (action === 'set-order-fee') {
        const submitted = form.get('fee') ?? '';
        const fee =
          form.size === 2 && form.getAll('fee').length === 1 ? parseOrderFee(submitted) : null;
        if (fee === null)
          return renderPanel(
            null,
            3,
            'No se ha cambiado la tarifa.',
            422,
            submitted.slice(0, 12),
            undefined,
            undefined,
            form.getAll('fee').length <= 1 && parseOrderFee(submitted) === null
              ? { field: 'order-fee' }
              : undefined,
          );
        await saveOrderFee(db, tokenHash, now, fee);
        return redirect(platformCentre + '?tarifa=guardada');
      }
      if (action === 'theme') {
        const result =
          form.getAll('action').length === 1
            ? readPaletteResult(form, await platformTheme(db))
            : undefined;
        const palette = result?.palette;
        if (!palette)
          return renderPanel(
            null,
            5,
            result?.error === 'color'
              ? 'Selecciona un color hexadecimal válido.'
              : 'Revisa el contraste de Texto de ficha y Acento sobre la Ficha en ambos modos.',
            422,
            undefined,
            undefined,
            undefined,
            result?.field ? { field: result.field, themeDraft: result.draft } : undefined,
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
          (action === 'invite-owner' && form.getAll('email').length > 1)
        )
          return respond(null, 422);
        if (action === 'invite-owner' && !normalEmail(email)) {
          if (slug === 'pide-paga' || !(await creators.deletionTarget(slug, tokenHash, now)))
            return respond(null, 422);
          return renderPanel(
            slug,
            3,
            'Introduce un correo de Google válido.',
            422,
            undefined,
            undefined,
            undefined,
            { field: 'owner-email', draft: (form.get('email') ?? '').slice(0, 254) },
          );
        }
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
          ['store', 'action'].some((key) => form.getAll(key).length !== 1) ||
          form.getAll('confirmation').length > 1
        )
          return respond(null, 422);
        if (slug === 'pide-paga') return respond(null, 403);
        const shop = await creators.deletionTarget(slug, tokenHash, now);
        if (!shop) return respond(null, 404);
        if (form.get('confirmation') !== shop.name)
          return respond(
            storeDeletionPage(
              shop,
              'El nombre escrito no coincide. No se ha borrado la tienda.',
              (form.get('confirmation') ?? '').slice(0, 80),
            ),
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
      return respond(legacyStoreError('Escribe un nombre válido para la tienda.'), 422, html);
    const values = form.getAll('category');
    const category = values.length === 0 ? null : values[0];
    if (values.length > 1 || (category !== null && !initialCategory(category)))
      return respond(legacyStoreError('Selecciona un tipo de tienda disponible.'), 422, html);
    if (!(await creators.create(candidate, tokenHash, now, category))) {
      if (!(await creators.canCreate(tokenHash, now))) return respond(null, 403);
      return respond(
        legacyStoreError('Ya existe una tienda con esa dirección. Prueba otro nombre.'),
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
          orderModePath?.[1] ??
          tableLayoutPath?.[1] ??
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
  if (tableLayoutPath) {
    if (selected.accessRole !== 'owner') return respond(null, 403);
    return merchantTableRoute(
      req,
      db,
      { slug: selected.slug, tokenHash, now },
      !!tableLayoutPath[2],
      respond,
      (body) =>
        merchantPage(selected.name, 'Mesas', body, {
          quietHeading: true,
          nav: { slug: selected.slug, active: 'tables', canManage: true, canManageTables: true },
        }),
    );
  }
  if (orderModePath) {
    if (selected.accessRole !== 'owner') return respond(null, 403);
    return orderModeRoute(req, db, { slug: selected.slug, tokenHash, now }, respond, (body) =>
      merchantPage(selected.name, 'Modalidad de pedidos', body, {
        nav: { slug: selected.slug, active: 'settings', canManage: true },
      }),
    );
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
    const services = settings
      ? await readServiceSettings(db, { slug: selected.slug, tokenHash, now })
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
      const form = new URLSearchParams(await body.text());
      if (url.searchParams.get('carrito') === '1') {
        const icon = form.get('cart_icon');
        if (form.getAll('cart_icon').length !== 1 || !validCartIcon(icon))
          return respond(null, 422);
        return (await saveCartIcon(db, { slug: selected.slug, tokenHash, now }, icon))
          ? redirect(base + '?vista=ajustes&guardado=1&carrito=guardado')
          : respond(null, 403);
      }
      parsed = parseStoreSettings(
        form,
        selected.slug === 'noctiva',
        !!imported,
        radiusLimit,
        otherDeliveryConfigured(services) > 0,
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
        parsed.field = { name: 'radius_km' };
      }
    }
    const [products, orders, operating, pickup, appearance, team, categories, translation] =
      await Promise.all([
        settings ? '' : catalogForShop(url, db, selected.slug, tokenHash, now, canManage),
        canManage ? d1Orders(db).count({ slug: selected.slug, tokenHash, now }) : null,
        settings ? (parsed?.data ?? loadStoreSettings(db, selected.slug)) : null,
        settings && selected.slug === 'noctiva'
          ? (services?.pickups.filter((p) => p.id !== services.takeaway_point_id) ?? [])
          : [],
        settings && selected.slug === 'noctiva' ? storedAppearance(db) : null,
        settings && selected.slug === 'noctiva'
          ? teamView(db, tokenHash, now, cfg.owner)
          : undefined,
        settings && selected.slug === 'noctiva'
          ? new ProductCategories(db).list({ slug: selected.slug, tokenHash, now })
          : [],
        settings && selected.slug === 'noctiva'
          ? db
              .prepare(
                'SELECT enabled,source_language FROM store_catalog_translation_settings WHERE store_slug=?',
              )
              .bind(selected.slug)
              .first<{ enabled: number; source_language: string }>()
          : null,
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
          contactErrors: parsed.contactErrors,
          coordinatesDraft: parsed.coordinatesDraft,
          field: parsed.field,
        }
      : url.searchParams.get('guardado') === '1'
        ? { saved: true as const }
        : undefined;
    const noctivaSettings = appearance
      ? {
          pointCount: pickup.length,
          tools,
          name: selected.name,
          now,
          appearance,
          team,
          categories,
          translation,
          translationConfigured: catalogTranslationIsConfigured(env),
        }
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
          services,
          await readCartIcon(db, selected.slug),
          url.searchParams.get('carrito') === 'guardado',
        ) +
        (noctivaSettings
          ? ''
          : '<section class="merchant-settings">' +
            orderModeLink(base) +
            '</section>' +
            '<section class="merchant-settings"><h2 data-i18n="Categorías de productos">Categorías de productos</h2><a href="' +
            base +
            '/categorias-productos" data-i18n="Gestionar categorías">Gestionar categorías</a></section>' +
            '<section class="merchant-settings"><h2>Idiomas de la carta</h2><a href="' +
            base +
            '/traducciones">Traducción automática</a></section>')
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
