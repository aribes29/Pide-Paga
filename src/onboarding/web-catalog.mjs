import { normalizar, clave } from './catalogo.mjs';
import { tablaCarta, unirCartaHtml, htmlSemantico, horarioDeclarado } from './web-table.mjs';

// Only parse bounded, inert JSON-LD script blocks. Never dereference an @id,
// fetch images, execute scripts, or use embedded markup as HTML.
const values = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]);
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const types = (v) =>
  values(v?.['@type'])
    .filter((x) => typeof x === 'string')
    .map((x) => x.split('/').pop());
const businessType = new Map([
  ['Restaurant', 'restaurante'],
  ['CafeOrCoffeeShop', 'cafeteria'],
  ['IceCreamShop', 'heladeria'],
  ['Bakery', 'pasteleria'],
  ['FastFoodRestaurant', 'hamburgueseria'],
  ['BarOrPub', 'cocteleria'],
  ['FoodEstablishment', 'otro'],
  ['LocalBusiness', 'otro'],
]);
const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
function walk(v, visit, depth = 0, budget = { n: 4000 }) {
  if (!v || typeof v !== 'object' || depth > 16 || budget.n-- <= 0) return;
  if (Array.isArray(v)) {
    for (const item of v) walk(item, visit, depth + 1, budget);
    return;
  }
  visit(v);
  for (const key of Object.keys(v)) walk(v[key], visit, depth + 1, budget);
}
/** Propuestas de identidad, nunca descargadas ni renderizadas desde el HTML externo. */
function candidatoPropio(v, fuente) {
  let base;
  try {
    base = new URL(fuente);
  } catch {
    return '';
  }
  if (base.protocol !== 'https:') return '';
  const text = typeof v === 'string' ? v : str(v?.contentUrl) || str(v?.url);
  if (!text || text.length > 1500) return '';
  try {
    const url = new URL(text, base);
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.port ||
      url.hash ||
      url.hostname.replace(/^www\./u, '') !== base.hostname.replace(/^www\./u, '')
    )
      return '';
    return url.href;
  } catch {
    return '';
  }
}
function candidatoProducto(o, fuente) {
  const declaradas = values(o.image);
  // Never pick a favourite among multiple declared URLs, including external ones.
  const urls = declaradas.map((v) => candidatoPropio(v, fuente));
  return urls.length && urls.every(Boolean) && new Set(urls).size === 1 ? urls[0] : '';
}
function identidadWeb(html, comercio, fuente) {
  let base;
  try {
    base = new URL(fuente);
  } catch {
    return {};
  }
  if (base.protocol !== 'https:') return {};
  const candidato = (v) => {
    const text = typeof v === 'string' ? v : str(v?.contentUrl) || str(v?.url);
    if (!text || text.length > 1500) return '';
    try {
      const url = new URL(text, base);
      if (
        url.protocol !== 'https:' ||
        url.username ||
        url.password ||
        url.port ||
        url.hash ||
        url.hostname.replace(/^www\./u, '') !== base.hostname.replace(/^www\./u, '')
      )
        return '';
      return url.href;
    } catch {
      return '';
    }
  };
  const limpio = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)\s*>/gi, '');
  const atributos = (tag) =>
    Object.fromEntries(
      [...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map((m) => [
        m[1].toLowerCase(),
        m[2] ?? m[3] ?? m[4],
      ]),
    );
  let color = '',
    portada = '';
  for (const tag of limpio.matchAll(/<meta\b[^>]*>/gi)) {
    const a = atributos(tag[0]);
    if (
      !color &&
      str(a.name).toLowerCase() === 'theme-color' &&
      /^#[a-f0-9]{6}$/i.test(str(a.content))
    )
      color = a.content.toUpperCase();
    if (!portada && str(a.property).toLowerCase() === 'og:image') portada = candidato(a.content);
  }
  const logo = values(comercio.logo).map(candidato).find(Boolean) || '';
  const cabecera = portada || values(comercio.image).map(candidato).find(Boolean) || '';
  return Object.fromEntries(Object.entries({ color, logo, cabecera }).filter(([, v]) => v));
}

export function extraerCatalogoWeb(html, fuente) {
  if (typeof html !== 'string' || html.length > 1024 * 1024)
    throw new Error('HTML demasiado grande o no disponible.');
  const objetos = [];
  const script = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
  for (const match of html.matchAll(script)) {
    if (
      !/(?:^|\s)type\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json'|application\/ld\+json)(?=\s|$)/i.test(
        match[1],
      )
    )
      continue;
    if (match[2].length > 256 * 1024 || objetos.length >= 20) continue;
    try {
      objetos.push(JSON.parse(match[2]));
    } catch {}
  }
  const comercios = [];
  for (const obj of objetos)
    walk(obj, (o) => {
      if (types(o).some((t) => businessType.has(t))) comercios.push(o);
    });
  const tiendas = comercios.filter((o) => str(o.name));
  const comercio = tiendas[0] ?? comercios[0] ?? {};
  const dudas = [];
  if (!comercios.length)
    dudas.push(
      'No se encontraron datos estructurados de comercio. Completa los datos con tu carta.',
    );
  if (tiendas.length > 1) dudas.push('Hay varios comercios en la web. Confirma la identidad.');
  const direccion =
    typeof comercio.address === 'string'
      ? comercio.address
      : [
          comercio.address?.streetAddress,
          comercio.address?.postalCode,
          comercio.address?.addressLocality,
          comercio.address?.addressRegion,
        ]
          .map(str)
          .filter(Boolean)
          .join(', ');
  const horario = days.map(() => []);
  for (const h of values(comercio.openingHoursSpecification)) {
    if (!/^\d{2}:\d{2}$/.test(str(h?.opens)) || !/^\d{2}:\d{2}$/.test(str(h?.closes))) continue;
    for (const d of values(h.dayOfWeek)) {
      if (typeof d !== 'string') continue;
      const i = days.indexOf(d.split('/').pop());
      if (i !== -1) horario[i].push(h.opens + '-' + h.closes);
    }
  }
  const productos = [];
  function menu(o, categoria = '', depth = 0) {
    if (!o || typeof o !== 'object' || depth > 10 || productos.length >= 200) return;
    if (Array.isArray(o)) {
      for (const item of o) menu(item, categoria, depth + 1);
      return;
    }
    if (types(o).includes('MenuSection')) categoria = str(o.name) || categoria;
    if (types(o).includes('MenuItem')) {
      const nombre = str(o.name);
      if (!nombre) return;
      const ofertas = values(o.offers).filter((p) => p && typeof p === 'object');
      const euros = ofertas
        .filter((p) => p.priceCurrency === 'EUR' && ['number', 'string'].includes(typeof p.price))
        .map((p) => String(p.price));
      const candidatos = [...new Set(euros)].filter((p) => /^\d{1,5}(?:[.,]\d{1,2})?$/.test(p));
      const precio =
        candidatos.length === 1 && ofertas.length === 1 ? candidatos[0].replace('.', ',') : '';
      if (!precio) dudas.push('Precio o moneda por confirmar: ' + nombre);
      productos.push({
        nombre,
        precio,
        sinPrecioWeb: ofertas.length === 0,
        precioOriginal: ofertas
          .map((p) =>
            [p.price, p.priceCurrency]
              .filter((x) => typeof x === 'string' || typeof x === 'number')
              .join(' '),
          )
          .join(' / '),
        categoria,
        descripcion: str(o.description),
        ingredientes: '',
        extras: [],
        cita: nombre + (precio ? ' ' + precio + ' EUR' : ''),
        revisar: true,
        webFotoUrl: candidatoProducto(o, fuente),
      });
      return;
    }
    for (const k of ['hasMenu', 'menu', 'hasMenuSection', 'hasMenuItem'])
      menu(o[k], categoria, depth + 1);
  }
  menu(comercio);
  const tabla = tablaCarta(html, (url) => candidatoPropio(url, fuente));
  dudas.push(...tabla.dudas);
  unirCartaHtml(productos, tabla.productos, dudas);
  if (!productos.length)
    dudas.push('No se encontró una carta estructurada. Puedes subir la carta actualizada.');
  const sem = htmlSemantico(html, (url) => candidatoPropio(url, fuente), fuente);
  dudas.push(...sem.dudas);
  unirCartaHtml(productos, sem.productos, dudas);
  const horarioTexto = horarioDeclarado(comercio.openingHours);
  const tienda = {
    nombre: str(comercio.name),
    tipo:
      types(comercio)
        .map((t) => businessType.get(t))
        .find((t) => t && t !== 'otro') ?? 'otro',
    descripcion: str(comercio.description),
    direccion,
    telefono: str(comercio.telephone),
    email: str(comercio.email),
    horario: horario.map((h, i) => h.join(', ') || horarioTexto[i] || ''),
  };
  for (const [field, value] of Object.entries(sem.tienda)) {
    if (!value || value === 'otro') continue;
    if (!tienda[field] || tienda[field] === 'otro') tienda[field] = value;
    else if (clave(tienda[field]) !== clave(value)) {
      tienda[field] = field === 'tipo' ? 'otro' : '';
      dudas.push('Datos estructurados y HTML discrepan en ' + field + '.');
    }
  }
  tienda.horario = tienda.horario.map((h, i) => {
    const otro = sem.horario[i] || '';
    if (h && otro && h !== otro) {
      dudas.push('Horarios estructurados y HTML discrepan en ' + days[i] + '.');
      return '';
    }
    return h || otro;
  });
  const lectura = normalizar(
    {
      tienda,
      productos,
      dudas,
    },
    fuente,
  );
  const webIdentity = identidadWeb(html, comercio, fuente);
  const usos = new Map();
  for (const p of productos)
    if (p.webFotoUrl) usos.set(p.webFotoUrl, (usos.get(p.webFotoUrl) || 0) + 1);
  const reservados = new Set([webIdentity.logo, webIdentity.cabecera]);
  // A shared image is a placeholder or ambiguous: do not propose it for any dish.
  lectura.productos = lectura.productos.map((p) => {
    const { webFotoUrl, ...resto } = p;
    return {
      ...resto,
      origenWeb: true,
      ...(webFotoUrl && usos.get(webFotoUrl) === 1 && !reservados.has(webFotoUrl)
        ? { webFotoUrl, webFotoSource: fuente }
        : {}),
    };
  });
  if (Object.keys(webIdentity).length) lectura.webIdentity = webIdentity;
  if (sem.horarioFuente?.length) lectura.horarioFuente = sem.horarioFuente;
  return lectura;
}
