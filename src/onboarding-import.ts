import { categoryName, isNewCategory } from './application/product-category.js';
import { DELIVERY_RADIUS_CEILING } from './platform-delivery-policy.js';

import type { Database, SqlValue } from './d1.js';
import { newStore } from './application/create-store.js';
import { categoryFromOnboarding, categoryProfile } from './store-template.js';
import { imageType } from './application/product.js';
import { readBody } from './read-body.js';
import { consumeBudget, retryHeaders } from './request-limits.js';
import { defaultStoreHours, parseStoreHours } from './store-hours.js';
import { combinar, centimos, clave } from './onboarding/catalogo.mjs';
import { ejemplo, leerTexto } from './onboarding/texto.mjs';
import { interpretarImagen } from './onboarding/ocr-interpretar.mjs';

import { extraerSitioWeb } from './onboarding/web-site.mjs';
import {
  browserRunConfig,
  allowedRenderURL,
  CloudflareBrowserRenderer,
  type BrowserRenderEnv,
} from './adapters/cloudflare-browser-renderer.js';
import { D1BrowserRunBudget } from './adapters/d1-browser-run-budget.js';
import { RenderMenu } from './application/browser-render.js';
import { authorizeRender, verifyRender } from './onboarding/web-render-auth.js';
import {
  authorizeCandidate,
  verifyCandidate,
  ownCandidate,
  candidateUrl,
  safeImageDimensions,
  validImageKind,
  validProductImageId,
} from './onboarding/web-identity.js';
import { onboardingHtml, onboardingCss, onboardingScript } from './browser-asset.js';

export const onboardingPath = '/mis-tiendas/nueva/importar';
export const windowsOcrAddress = 'http://127.0.0.1:4181/ocr';
const maxUpload = 10 * 1024 * 1024;
type Reply = (body: BodyInit | null, status?: number, headers?: Record<string, string>) => Response;
type Bag = Record<string, unknown>;
const bag = (x: unknown): Bag =>
  x !== null && typeof x === 'object' && !Array.isArray(x) ? (x as Bag) : {};
const clean = (value: unknown, max: number) => {
  const t = typeof value === 'string' ? value.trim() : '';
  if (t.length > max || /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/u.test(t))
    throw new Error('Un campo supera la longitud permitida o contiene caracteres no admitidos.');
  return t;
};
const list = (x: unknown, max: number) => {
  if (!Array.isArray(x) || x.length > max) throw new Error('Hay demasiadas filas en el borrador.');
  return x;
};
const validColor = (x: unknown): x is string => typeof x === 'string' && /^#[a-f\d]{6}$/i.test(x);
const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const secureJson = { 'Content-Type': 'application/json; charset=utf-8' };
const profileColors = { noctiva: '#563756', brasa: '#7C2D12', general: '#21594B' };
const photo = (value: unknown, max: number): [ArrayBuffer | null, string | null] => {
  if (!value) return [null, null];
  if (typeof value !== 'string' || value.length > Math.ceil(max / 3) * 4 + 40)
    throw new Error('Reduce el tamaño de la foto antes de crear la tienda.');
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) throw new Error('Selecciona una imagen válida.');
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = Uint8Array.from(atob(match[2]), (c) => c.charCodeAt(0));
  } catch {
    throw new Error('Selecciona una imagen válida.');
  }
  if (bytes.length > max || imageType(bytes) !== match[1])
    throw new Error('La imagen no coincide con su formato o es demasiado grande.');
  return [bytes.buffer, match[1]];
};
function parsedHours(values: unknown) {
  const spans = new URLSearchParams();
  for (const [i, day] of ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].entries()) {
    const raw = Array.isArray(values) ? clean(values[i], 80) : '';
    const ranges = raw.split(/\s*(?:,|;|\/|·)\s*/).filter(Boolean);
    const parsed = ranges.map((x) => /^(\d\d?:\d\d)\s*[-–—]\s*(\d\d?:\d\d)$/.exec(x));
    const valid = parsed.length >= 1 && parsed.length <= 2 && parsed.every(Boolean);
    spans.set('hours_' + day + '_mode', valid ? 'open' : 'closed');
    if (valid)
      parsed.forEach((range, j) => {
        const part = 'hours_' + day + '_' + (j ? 'second' : 'first');
        spans.set(part + '_start', range![1].padStart(5, '0'));
        spans.set(part + '_end', range![2].padStart(5, '0'));
      });
  }
  const parsed = parseStoreHours(spans);
  return JSON.stringify(parsed.ok ? parsed.hours : defaultStoreHours());
}
const activeCreator = `FROM merchant_account_sessions a JOIN store_creators c ON c.google_subject=a.google_subject AND c.enabled=1
  WHERE a.token_hash=? AND a.idle>? AND a.absolute>?`;

async function publish(
  raw: unknown,
  db: Database,
  scope: { subject: string; token: string; now: number },
) {
  const data = bag(raw),
    shop = bag(data.tienda),
    brand = bag(data.apariencia),
    draftId = data.importId;
  if (typeof draftId !== 'string' || !uuid.test(draftId) || data.confirmados !== true)
    throw new Error('Confirma que has revisado la carta antes de crear la tienda.');
  const store = newStore(clean(shop.nombre, 80));
  if (!store || store.slug === 'pide-paga')
    throw new Error('Indica un nombre válido para la tienda.');
  const template =
    typeof data.plantilla === 'string' && Object.hasOwn(profileColors, data.plantilla)
      ? (data.plantilla as keyof typeof profileColors)
      : 'general';
  const directoryCategory = categoryFromOnboarding(clean(shop.tipo, 40));
  if (!directoryCategory) throw new Error('Selecciona uno de los tipos de tienda disponibles.');
  const color = validColor(brand.color)
    ? brand.color
    : (categoryProfile(directoryCategory)?.color ?? profileColors[template]);
  const crop = (n: unknown) =>
    typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 100 ? n : 50;
  const [logo, lt] = photo(brand.logo, 180_000),
    [cover, ct] = photo(brand.cabecera, 600_000);
  const tagline = clean(shop.descripcion, 240),
    address = clean(shop.direccion, 240);
  const phone = clean(shop.telefono, 40),
    email = clean(shop.email, 150),
    whatsapp = clean(shop.whatsapp, 40);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new Error('Comprueba el correo de contacto.');
  const reviewedHours = Array.isArray(data.horario)
    ? data.horario.slice(0, 7).map((x) => clean(x, 80))
    : [];
  const intentions = bag(data.servicio),
    pay = bag(data.pagos);
  const review = JSON.stringify({
    hours: reviewedHours,
    type: clean(shop.tipo, 40),
    bookingContact: clean(shop.reservaContacto, 160),
    services: Object.fromEntries(
      ['domicilio', 'recogida', 'mesas', 'puntos', 'reservas'].map((k) => [
        k,
        typeof intentions[k] === 'boolean' ? intentions[k] : null,
      ]),
    ),
    options: Object.fromEntries(
      ['zona', 'radio', 'gastos', 'envioGratis', 'minimo', 'antelacion'].map((k) => [
        k,
        clean(intentions[k], 120),
      ]),
    ),
    payments: Object.keys(pay).filter(
      (k) => ['bizum', 'tarjeta', 'efectivo', 'transferencia'].includes(k) && pay[k] === true,
    ),
  });
  const extras = (x: unknown, max: number) =>
    list(x, max).map((e) => {
      const a = bag(e),
        name = clean(a.nombre, 80),
        price = centimos(a.precio, true);
      if (!name || price === null)
        throw new Error('Todos los extras deben tener nombre y precio confirmado.');
      return { name, price };
    });
  const seen = new Set<string>();
  const entries = list(data.productos, 60).map((p) => {
    const row = bag(p),
      name = clean(row.nombre, 120),
      category = clean(row.categoria, 100),
      price = centimos(row.precio);
    if (!name || price === null)
      throw new Error('Confirma los nombres y los precios en euros de todos los productos.');
    const key = clave(category) + '|' + clave(name);
    if (seen.has(key)) throw new Error('Hay productos duplicados en la misma categoría.');
    seen.add(key);
    return {
      id: crypto.randomUUID(),
      name,
      category,
      price,
      description: clean(row.descripcion, 1000) || name,
      ingredients: clean(row.ingredientes, 1000) || null,
      originalPrice: clean(row.precioOriginal, 80),
      photo: photo(row.foto, 500_000),
      extras: extras(row.extras, 8),
    };
  });
  if (!entries.length) throw new Error('Añade al menos un producto o usa la creación manual.');
  if (entries.some((p) => !categoryName(p.category) || !isNewCategory(p.category)))
    throw new Error('Confirma la categoría de todos los productos.');
  const global = extras(data.extrasGlobales, 24);
  if (entries.length + entries.reduce((n, x) => n + x.extras.length, 0) + global.length > 90)
    throw new Error('Importa hasta 90 filas de productos y extras por alta.');
  const attempt = crypto.randomUUID();
  const gate = 'EXISTS(SELECT 1 FROM store_menu_imports WHERE id=? AND attempt=?)';
  const gated = (sql: string, ...args: SqlValue[]) =>
    db.prepare(sql + ' WHERE ' + gate).bind(...args, draftId, attempt);
  await db.batch([
    db
      .prepare(
        `INSERT INTO store_menu_imports(id,attempt,slug,creator,template,color,tagline,crop_x,crop_y,logo,logo_type,cover,cover_type,review_json)
      SELECT ?,?,?,a.google_subject,?,?,?,?,?,?,?,?,?,? ${activeCreator} AND NOT EXISTS(SELECT 1 FROM stores WHERE slug=?)
      ON CONFLICT DO NOTHING`,
      )
      .bind(
        draftId,
        attempt,
        store.slug,
        template,
        color,
        tagline,
        crop(brand.x),
        crop(brand.y),
        logo,
        lt,
        cover,
        ct,
        review,
        scope.token,
        scope.now,
        scope.now,
        store.slug,
      ),
    gated(
      'INSERT INTO store_creations(slug,name,google_subject) SELECT ?,?,?',
      store.slug,
      store.name,
      scope.subject,
    ),
    gated(
      `INSERT INTO store_operating_settings(store_slug,address,hours_json,contact_phone,contact_email,contact_whatsapp,directory_category,radius_km) SELECT ?,?,?,?,?,?,?,MIN(3,COALESCE((SELECT max_km FROM platform_delivery_policy WHERE id=1),?))`,
      store.slug,
      address,
      parsedHours(reviewedHours),
      phone,
      email,
      whatsapp,
      directoryCategory,
      DELIVERY_RADIUS_CEILING,
    ),
    ...entries.flatMap((p, i) => [
      gated(
        `INSERT INTO store_products(id,store_slug,name,description,ingredients,price_cents,created_at,catalog_category,import_price_text,photo,photo_type,stock_units,sale_units,catalog_visible)
        SELECT ?,?,?,?,?,?,?,?,?,?,?,0,0,0`,
        p.id,
        store.slug,
        p.name,
        p.description,
        p.ingredients,
        p.price,
        scope.now - i,
        p.category || null,
        p.originalPrice || null,
        ...p.photo,
      ),
      ...p.extras.map((x, j) =>
        gated(
          'INSERT INTO store_product_extras(product_id,id,name,price_cents) SELECT ?,?,?,?',
          p.id,
          'import-' + j,
          x.name,
          x.price,
        ),
      ),
    ]),
    ...global.map((x, j) =>
      gated(
        'INSERT INTO store_extras(store_slug,id,name,label,price_cents) SELECT ?,?,?,?,?',
        store.slug,
        '_import-' + j,
        x.name,
        x.name.slice(0, 24),
        x.price,
      ),
    ),
  ]);
  return await db
    .prepare('SELECT slug FROM store_menu_imports WHERE id=? AND creator=?')
    .bind(draftId, scope.subject)
    .first<{ slug: string }>();
}

export function importReview(value: string) {
  const review = bag(JSON.parse(value)),
    options = bag(review.options),
    services = bag(review.services);
  const esc = (t: string) =>
    t.replace(
      /[&<>"']/g,
      (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x] ?? x,
    );
  const labels: Record<string, string> = {
    zona: 'Zona',
    radio: 'Radio',
    gastos: 'Gastos',
    envioGratis: 'Envío gratis desde',
    minimo: 'Mínimo',
    antelacion: 'Antelación',
    domicilio: 'Reparto',
    recogida: 'Recogida',
    puntos: 'Puntos concertados',
    mesas: 'Mesas',
    reservas: 'Reservas',
  };
  const values = Object.entries({ ...options, ...services }).flatMap(([k, v]) =>
    Object.hasOwn(labels, k) && (typeof v === 'boolean' || (typeof v === 'string' && v))
      ? ['<li>' + labels[k] + ': ' + esc(typeof v === 'boolean' ? (v ? 'Sí' : 'No') : v) + '</li>']
      : [],
  );
  if (Array.isArray(review.payments) && review.payments.length)
    values.push(
      '<li>Métodos de pago propuestos: ' +
        review.payments
          .filter((x): x is string => typeof x === 'string')
          .map(esc)
          .join(', ') +
        '</li>',
    );
  if (Array.isArray(review.hours))
    review.hours.slice(0, 7).forEach((v, i) => {
      if (typeof v === 'string' && v)
        values.push(
          '<li>' +
            ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'][i] +
            ': ' +
            esc(v) +
            '</li>',
        );
    });
  return values.length
    ? '<details><summary>Preferencias de la carta pendientes de confirmar</summary><ul>' +
        values.join('') +
        '</ul></details>'
    : '';
}
export async function merchantOnboarding(
  req: Request,
  db: Database,
  token: string,
  now: number,
  relayKey: string | undefined,
  reply: Reply,
  env: BrowserRenderEnv = {},
) {
  const url = new URL(req.url),
    path = url.pathname.slice(onboardingPath.length);
  const actor = await db
    .prepare('SELECT a.google_subject ' + activeCreator)
    .bind(token, now, now)
    .first<{ google_subject: string }>();
  if (!actor) return reply(null, 403);
  const local = url.origin === 'https://localhost:8787';
  const localOcr = Boolean(relayKey && /^[a-f\d]{64}$/i.test(relayKey) && local);
  const renderConfig = localOcr ? browserRunConfig(env) : null;
  let webRenderAvailable = false;
  // Wrangler no admite redirect:error por defecto. No seguimos redirecciones ni
  // reenviamos la clave; ambos puntos solo aceptan su respuesta de exito.
  let pdfAvailable = false;
  let webImageAvailable = false;
  let webProductImageAvailable = false;
  const ocrHealth = async () => {
    if (!local) return 'unavailable';
    if (!localOcr) return 'not-configured';
    try {
      const response = await fetch(new URL('/estado', windowsOcrAddress), {
        headers: { Authorization: 'Bearer ' + relayKey },
        signal: AbortSignal.timeout(2000),
        redirect: 'manual',
      });
      webRenderAvailable =
        response.status === 204 && response.headers.get('X-Onboarding-Web-Render-Check') === '1';
      pdfAvailable = response.status === 204 && response.headers.get('X-Onboarding-PDF') === '1';
      webImageAvailable =
        response.status === 204 && response.headers.get('X-Onboarding-Web-Image') === '1';
      webProductImageAvailable =
        response.status === 204 && response.headers.get('X-Onboarding-Web-Product-Image') === '1';
      return response.status === 204 ? 'ready' : 'offline';
    } catch {
      return 'offline';
    }
  };
  const json = (data: unknown, status = 200) => reply(JSON.stringify(data), status, secureJson);
  if (req.method === 'GET') {
    if (path === '')
      return reply(onboardingHtml, 200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy':
          "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
      });
    if (path === '/estilos.css')
      return reply(onboardingCss, 200, { 'Content-Type': 'text/css; charset=utf-8' });
    if (path === '/app.js')
      return reply(onboardingScript, 200, { 'Content-Type': 'text/javascript; charset=utf-8' });
    if (path === '/ejemplo')
      return reply(ejemplo, 200, { 'Content-Type': 'text/plain; charset=utf-8' });
    if (path === '/modo') {
      const input = new TextEncoder().encode('pide-paga-draft\n' + actor.google_subject);
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', input));
      const ocrStatus = await ocrHealth();
      return json({
        modo: 'local',
        imagenes: ocrStatus === 'ready',
        web: localOcr && ocrStatus === 'ready',
        webImage: localOcr && webImageAvailable,
        webProductImage: localOcr && webProductImageAvailable,
        webRender: Boolean(renderConfig && webRenderAvailable),
        ocrStatus,
        pdf: pdfAvailable,
        draftKey: Array.from(digest, (x) => x.toString(16).padStart(2, '0')).join(''),
      });
    }
    return reply(null, 404);
  }
  if (
    req.method !== 'POST' ||
    !['/analizar', '/publicar', '/web', '/web-imagen', '/web-render'].includes(path)
  )
    return reply(null, 405);
  const site = req.headers.get('Sec-Fetch-Site');
  if (req.headers.get('Origin') !== url.origin || (site !== null && site !== 'same-origin'))
    return reply(null, 403);
  if ((path === '/web' || path === '/web-imagen') && !localOcr)
    return json(
      {
        error: 'La lectura de webs solo está disponible con el conector local de desarrollo.',
        errorCode: 'web-connector',
      },
      503,
    );
  if (path === '/web-render' && !renderConfig)
    return json({ errorCode: 'web-render-disabled' }, 503);
  const expected = path === '/analizar' ? 'multipart/form-data' : 'application/json';
  const content = req.headers.get('Content-Type') ?? '';
  if (content.split(';')[0].trim().toLowerCase() !== expected) return reply(null, 415);
  const limit = await consumeBudget(
    db,
    path === '/publicar' ? 'menu-publish' : 'menu-import',
    { kind: 'account', id: actor.google_subject },
    now,
  );
  if (!limit.allowed)
    return reply(JSON.stringify({ error: limit.message }), limit.status, {
      ...secureJson,
      ...retryHeaders(limit),
    });
  const body = await readBody(
    req,
    path === '/web-imagen'
      ? 8192
      : ['/web', '/web-render'].includes(path)
        ? 4096
        : maxUpload + 150_000,
  );
  if (typeof body === 'number')
    return json(
      {
        error:
          body === 413 ? 'El lote supera el tamaño permitido.' : 'No se pudo leer el formulario.',
      },
      body,
    );
  if (path === '/web') {
    // Solo el conector local autenticado realiza la conexión HTTPS; nunca desde el Worker público.
    // El comercio confirma expresamente que desea importar su propia web.
    try {
      const input = bag(JSON.parse(await body.text()));
      if (
        input.confirmed !== true ||
        typeof input.url !== 'string' ||
        input.url.length > 2000 ||
        Object.keys(input).some((k) => k !== 'confirmed' && k !== 'url')
      )
        return json(
          {
            error: 'Indica la URL de tu comercio y confirma la importación.',
            errorCode: 'web-url',
          },
          422,
        );
      let target: URL;
      try {
        target = candidateUrl(input.url);
      } catch {
        return json(
          { error: 'Indica una URL HTTPS pública de tu comercio.', errorCode: 'web-url' },
          422,
        );
      }
      let response: Response;
      try {
        response = await fetch(new URL('/web', windowsOcrAddress), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + relayKey },
          body: JSON.stringify({ url: target.href, confirmed: true }),
          redirect: 'manual',
          signal: AbortSignal.timeout(15_000),
        });
      } catch {
        return json(
          { error: 'El lector local no respondió correctamente.', errorCode: 'web-connector' },
          422,
        );
      }
      if (
        response.status !== 200 ||
        response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !==
          'application/json'
      ) {
        let errorCode =
          response.status === 429
            ? 'web-busy'
            : [403, 404, 503].includes(response.status)
              ? 'web-connector'
              : 'web-network';
        if (response.status === 422) {
          const detail = await readBody(response, 1024);
          if (typeof detail !== 'number')
            try {
              const code = bag(JSON.parse(await detail.text())).errorCode;
              if (
                typeof code === 'string' &&
                [
                  'web-url',
                  'web-dns',
                  'web-timeout',
                  'web-http',
                  'web-format',
                  'web-limit',
                  'web-redirect',
                  'web-network',
                ].includes(code)
              )
                errorCode = code;
            } catch {
              /* Older connector does not expose a diagnostic. */
            }
        }
        return json(
          { error: 'No se pudo analizar la web. Comprueba la URL o sube tu carta.', errorCode },
          422,
        );
      }
      const raw = await readBody(response, 2 * 1024 * 1024);
      if (typeof raw === 'number')
        return json(
          {
            error: 'Documento demasiado grande o ilegible. Sube la carta.',
            errorCode: 'web-limit',
          },
          422,
        );
      const result = bag(JSON.parse(await raw.text()));
      if (
        typeof result.url !== 'string' ||
        typeof result.html !== 'string' ||
        result.html.length > 1024 * 1024
      )
        return json(
          { error: 'La respuesta de la web no es válida.', errorCode: 'web-format' },
          422,
        );
      const final = new URL(result.url);
      if (
        final.protocol !== 'https:' ||
        final.username ||
        final.password ||
        final.port ||
        final.hash ||
        final.hostname.replace(/^www\./u, '') !== target.hostname.replace(/^www\./u, '')
      )
        return json(
          {
            error: 'La web redirige a otro dominio. Introduce la URL final.',
            errorCode: 'web-redirect',
          },
          422,
        );
      // Solo se devuelve un borrador de datos; nunca el HTML remoto ni la clave del conector.
      const sitio = extraerSitioWeb(result, final.href, (link: string) => candidateUrl(link).href);
      const draft = sitio.draft;
      const identity = bag(bag(draft).webIdentity);
      const webImageAuth: Record<string, string> = {};
      for (const kind of ['logo', 'cabecera'] as const) {
        const candidate = identity[kind];
        if (typeof candidate !== 'string') continue;
        try {
          webImageAuth[kind] = await authorizeCandidate(
            relayKey!,
            actor.google_subject,
            kind,
            final.href,
            candidate,
            now,
          );
        } catch {
          /* Invalid candidate is not authorized. */
        }
      }
      // Product identities are server-generated and bind each exact candidate to one draft row.
      const usos = new Map<string, number>();
      for (const item of draft.productos) {
        const c = bag(item).webFotoUrl;
        if (typeof c === 'string') usos.set(c, (usos.get(c) || 0) + 1);
      }
      for (const item of draft.productos) {
        const product = bag(item),
          candidate = product.webFotoUrl;
        if (typeof candidate !== 'string') continue;
        if (
          usos.get(candidate) !== 1 ||
          candidate === identity.logo ||
          candidate === identity.cabecera
        ) {
          delete product.webFotoUrl;
          delete product.webFotoSource;
          continue;
        }
        try {
          const source =
            typeof product.webFotoSource === 'string' ? product.webFotoSource : final.href;
          if (!sitio.webPages.includes(source)) throw Error('Origen no verificado');
          const productId = crypto.randomUUID();
          product.webFoto = {
            productId,
            source,
            authorization: await authorizeCandidate(
              relayKey!,
              actor.google_subject,
              'producto',
              source,
              candidate,
              now,
              productId,
            ),
          };
        } catch {
          delete product.webFotoUrl;
        }
      }
      const renderAuth =
        renderConfig && !draft.productos.length && allowedRenderURL(renderConfig, final.href)
          ? await authorizeRender(relayKey!, actor.google_subject, final.href, now)
          : undefined;
      return json({
        ...draft,
        webRenderAuth: renderAuth,
        webRenderSource: renderAuth ? final.href : undefined,
        webSource: final.href,
        webImageAuth,
        webMenuLinks: sitio.webMenuLinks,
        webMenuPdfs: sitio.webMenuPdfs,
        webCatalogStatus: sitio.webCatalogStatus,
        webPages: sitio.webPages,
        webWarnings: sitio.webWarnings,
        webLimited: sitio.webLimited,
        webEvidence: sitio.webEvidence,
      });
    } catch {
      return json(
        {
          error:
            'No se pudo analizar la web. Puedes subir la carta o introducir los productos manualmente.',
          errorCode: 'web-format',
        },
        422,
      );
    }
  }
  if (path === '/web-render') {
    // Only the exact previously authorised public source, and only in verified local Free config.
    if (!renderConfig) return json({ errorCode: 'web-render-disabled' }, 503);
    try {
      const input = bag(JSON.parse(await body.text()));
      if (
        input.confirmed !== true ||
        typeof input.url !== 'string' ||
        Object.keys(input).some((k) => !['url', 'authorization', 'confirmed'].includes(k))
      )
        return json({ errorCode: 'web-render-auth' }, 422);
      const target = allowedRenderURL(renderConfig, input.url);
      if (
        !target ||
        !(await verifyRender(
          relayKey!,
          actor.google_subject,
          target.href,
          now,
          input.authorization,
        ))
      )
        return json({ errorCode: 'web-render-auth' }, 403);
      const useCase = new RenderMenu(
        new D1BrowserRunBudget(db),
        new CloudflareBrowserRenderer(renderConfig),
        async (checked) => {
          try {
            const check = await fetch(new URL('/web-render-check', windowsOcrAddress), {
              method: 'POST',
              redirect: 'manual',
              signal: AbortSignal.timeout(10_000),
              headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + relayKey },
              body: JSON.stringify({ url: checked.href, confirmed: true }),
            });
            if (
              !check.ok ||
              check.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !==
                'application/json'
            )
              return false;
            const returned = await readBody(check, 4096);
            if (typeof returned === 'number') return false;
            const result = bag(JSON.parse(await returned.text()));
            return result.allowed === true && result.url === checked.href;
          } catch {
            return false;
          }
        },
      );
      const result = await useCase.execute(renderConfig.accountID, target, now);
      if (!result.ok)
        return json(
          { errorCode: result.code, retryAt: 'retryAt' in result ? result.retryAt : undefined },
          result.code === 'web-render-quota' || result.code === 'web-render-busy' ? 429 : 422,
        );
      // The returned HTML is untrusted data. No browser assets, remote links, images or new permissions.
      const site = extraerSitioWeb(
        { url: target.href, html: result.html },
        target.href,
        (link: string) => candidateUrl(link).href,
      );
      if (!site.draft.productos.length) return json({ errorCode: 'web-render-empty' }, 422);
      const draft = combinar([
        { ...combinar([]), productos: site.draft.productos, dudas: site.draft.dudas },
      ]);
      for (const row of draft.productos) {
        const product = bag(row);
        delete product.webFotoUrl;
        delete product.webFotoSource;
        delete product.webFoto;
      }
      return json({
        ...draft,
        webSource: target.href,
        webCatalogStatus: 'ready',
        webPages: [target.href],
        webRenderedSource: target.href,
      });
    } catch {
      return json({ errorCode: 'web-render-network' }, 422);
    }
  }
  if (path === '/web-imagen') {
    // Solo candidatos vinculados criptograficamente a la web ya importada por esta cuenta.
    try {
      const input = bag(JSON.parse(await body.text()));
      if (
        input.confirmed !== true ||
        !validImageKind(input.kind) ||
        (input.kind === 'producto'
          ? !validProductImageId(input.productId)
          : input.productId !== undefined) ||
        typeof input.source !== 'string' ||
        typeof input.url !== 'string' ||
        Object.keys(input).some(
          (k) => !['confirmed', 'kind', 'source', 'url', 'authorization', 'productId'].includes(k),
        )
      )
        return json({ error: 'Confirma los derechos sobre la imagen de tu web.' }, 422);
      const { image, page } = ownCandidate(input.url, input.source);
      if (
        !(await verifyCandidate(
          relayKey!,
          actor.google_subject,
          input.kind,
          page.href,
          image.href,
          input.authorization,
          now,
          input.productId,
        ))
      )
        return json(
          {
            error:
              'La propuesta de imagen ha caducado o no pertenece a esta importacion. Vuelve a analizar tu web o sube una imagen propia.',
          },
          422,
        );
      const payload = JSON.stringify({
        confirmed: true,
        kind: input.kind,
        source: page.href,
        url: image.href,
      });
      if (new TextEncoder().encode(payload).length > 4096)
        return json({ error: 'La URL de la imagen es demasiado larga.' }, 422);
      const max = input.kind === 'logo' ? 180_000 : input.kind === 'producto' ? 500_000 : 600_000;
      const response = await fetch(new URL('/web-imagen', windowsOcrAddress), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + relayKey },
        body: payload,
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
      });
      if (
        response.status !== 200 ||
        response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !==
          'application/json'
      )
        return json(
          { error: 'No se pudo importar la imagen. Puedes subirla desde tu equipo.' },
          422,
        );
      const raw = await readBody(response, Math.ceil(max / 3) * 4 + 1024);
      if (typeof raw === 'number')
        return json({ error: 'La imagen supera el limite permitido.' }, 422);
      const result = bag(JSON.parse(await raw.text()));
      if (
        typeof result.mime !== 'string' ||
        typeof result.base64 !== 'string' ||
        !['image/jpeg', 'image/png', 'image/webp'].includes(result.mime)
      )
        return json({ error: 'Formato de imagen no admitido.' }, 422);
      const data = 'data:' + result.mime + ';base64,' + result.base64;
      const [bytes, mime] = photo(data, max);
      if (!bytes || !mime || !safeImageDimensions(bytes, mime))
        return json(
          { error: 'La imagen no es valida o sus dimensiones son demasiado grandes.' },
          422,
        );
      return reply(JSON.stringify({ imagen: data }), 200, {
        ...secureJson,
        'Cache-Control': 'no-store',
      });
    } catch {
      return json({ error: 'No se pudo importar esta imagen de forma segura.' }, 422);
    }
  }
  if (path === '/publicar') {
    let data: unknown;
    try {
      data = JSON.parse(await body.text());
    } catch {
      return json({ error: 'No se pudo leer el borrador.' }, 400);
    }
    let result: { slug: string } | null;
    try {
      result = await publish(data, db, { subject: actor.google_subject, token, now });
    } catch (error) {
      return json(
        {
          error:
            error instanceof Error &&
            /^((Confirma|Indica|Reduce|Selecciona|Hay|Añade|Importa|Un campo|Todos|Comprueba) )/.test(
              error.message,
            )
              ? error.message
              : 'No se pudo crear la tienda. No se guardó parcialmente.',
        },
        422,
      );
    }
    return result
      ? json({ location: '/tiendas/' + result.slug }, 201)
      : json({ error: 'Ya existe una tienda con ese nombre. Elige otro.' }, 409);
  }
  try {
    const form = await new Response(body, { headers: { 'Content-Type': content } }).formData();
    const text = clean(form.get('texto'), 20_000),
      files = form.getAll('cartas').filter((x): x is File => typeof x !== 'string' && x.size > 0);
    if (files.length > 5 || files.reduce((n, f) => n + f.size, 0) > maxUpload)
      return json({ error: 'Sube como máximo cinco archivos y 10 MB por lote.' }, 413);
    const readings: unknown[] = text ? [leerTexto(text, 'Texto pegado')] : [],
      issues: string[] = [];
    let imageStatus: Awaited<ReturnType<typeof ocrHealth>> | undefined;
    for (const f of files) {
      const name = f.name.slice(0, 120),
        bytes = new Uint8Array(await f.arrayBuffer());
      try {
        const type = imageType(bytes);
        if (/\.txt$/i.test(name) && bytes.length <= 80_000 && !type) {
          readings.push(
            leerTexto(clean(new TextDecoder('utf-8', { fatal: true }).decode(bytes), 20_000), name),
          );
        } else if (bytes.length >= 5 && new TextDecoder().decode(bytes.slice(0, 5)) === '%PDF-') {
          imageStatus ??= await ocrHealth();
          if (imageStatus !== 'ready') continue;
          if (!pdfAvailable) {
            issues.push(
              name +
                ': el lector local de PDF no está disponible. Sube imágenes de las páginas o pega el texto.',
            );
            continue;
          }
          const pdfResponse = await fetch(new URL('/pdf', windowsOcrAddress), {
            method: 'POST',
            headers: { 'Content-Type': 'application/pdf', Authorization: 'Bearer ' + relayKey },
            body: bytes,
            redirect: 'manual',
            signal: AbortSignal.timeout(160_000),
          });
          if (pdfResponse.status !== 200) throw Error('PDF no válido');
          const payload = await readBody(pdfResponse, 4 * 1024 * 1024);
          if (typeof payload === 'number') throw Error('PDF demasiado grande');
          const pdf = bag(JSON.parse(await payload.text()));
          if (!Array.isArray(pdf.pages) || !pdf.pages.length || pdf.pages.length > 5)
            throw Error('Páginas no válidas');
          for (const page of pdf.pages) {
            const row = bag(page);
            if (
              typeof row.page !== 'number' ||
              !Number.isInteger(row.page) ||
              row.page < 1 ||
              row.page > 5
            )
              throw Error('Página no válida');
            readings.push(interpretarImagen(row.data, name + ' · página ' + row.page));
          }
        } else if (type) {
          imageStatus ??= await ocrHealth();
          if (imageStatus !== 'ready') continue;
          const res = await fetch(windowsOcrAddress, {
            method: 'POST',
            headers: { 'Content-Type': type, Authorization: 'Bearer ' + relayKey },
            body: bytes,
            redirect: 'manual',
            signal: AbortSignal.timeout(27_000),
          });
          if (!res.ok) throw new Error();
          readings.push(interpretarImagen(await res.json(), name));
        } else
          issues.push(
            name +
              ': no se ha leído texto. Pega la transcripción o añade los productos manualmente.',
          );
      } catch {
        issues.push(name + ': no se pudo leer. Prueba con una captura nítida o pega el texto.');
      }
    }
    const result = combinar(readings);
    const ocrWarning =
      imageStatus === 'offline'
        ? 'No está disponible el lector de Windows. Arranca npm run onboarding:ocr y pulsa Preparar borrador de nuevo.'
        : imageStatus === 'not-configured'
          ? 'El servidor local no tiene cargada la configuración de OCR. Reinicia Wrangler y comprueba que el lector de Windows esté abierto.'
          : imageStatus === 'unavailable'
            ? 'Este entorno no tiene lector de imágenes. Puedes pegar el texto o utilizar los recortes para asignar fotos.'
            : '';
    result.dudas.push(...(ocrWarning ? [ocrWarning] : []), ...issues);
    return json({ ...result, ocrWarning });
  } catch {
    return json(
      { error: 'No se pudo interpretar el lote. Comprueba los archivos y el texto.' },
      422,
    );
  }
}
