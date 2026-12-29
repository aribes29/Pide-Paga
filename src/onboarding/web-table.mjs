import { clave, centimos } from './catalogo.mjs';

// Minimal, fail-closed tokenizer for explicitly marked menu tables. Not a browser:
// no script, stylesheet, network, DOM injection or resolution of URLs.
const voidTags = new Set(
  'area base br col embed hr img input link meta param source track wbr'.split(' '),
);
const ignored = new Set(
  'head script style template noscript nav footer aside form dialog iframe object svg canvas'.split(
    ' ',
  ),
);
const decode = (s) =>
  s.replace(/&(#x[\da-f]+|#\d+|amp|nbsp|euro|quot|apos|lt|gt);/gi, (m, k) => {
    const names = { amp: '&', nbsp: ' ', euro: '€', quot: '"', apos: "'", lt: '<', gt: '>' };
    if (k[0] !== '#') return names[k.toLowerCase()] ?? m;
    const cp = k[1].toLowerCase() === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
    return cp > 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff)
      ? String.fromCodePoint(cp)
      : '';
  });
function attrs(s, equalDuplicates = false) {
  const out = Object.create(null);
  for (const m of s.matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>\x60]+)))?/g)) {
    const key = m[1].toLowerCase();
    const value = decode(m[2] ?? m[3] ?? m[4] ?? '');
    if (Object.hasOwn(out, key) && (!equalDuplicates || out[key] !== value)) return null;
    out[key] = value;
  }
  return out;
}
function hidden(a) {
  return (
    Object.hasOwn(a, 'hidden') ||
    Object.hasOwn(a, 'inert') ||
    a['aria-hidden']?.toLowerCase() === 'true' ||
    /(?:^|\s)(?:hidden|d-none|sr-only|visually-hidden|is-hidden)(?:\s|$)/i.test(a.class ?? '') ||
    /(?:display\s*:\s*none|visibility\s*:\s*(?:hidden|collapse)|opacity\s*:\s*0(?:\s|;|$))/i.test(
      a.style ?? '',
    )
  );
}
// Keep literal strings intact; CSS comments only have meaning outside strings.
function withoutCssComments(block) {
  let css = '';
  let start = 0;
  let quote = '';
  for (let i = 0; i < block.length; i++) {
    const ch = block[i];
    if (ch === '\\') {
      i++;
    } else if (quote) {
      if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '/' && block[i + 1] === '*') {
      css += block.slice(start, i) + ' ';
      const end = block.indexOf('*/', i + 2);
      if (end < 0) return css;
      start = end + 2;
      i = end + 1;
    }
  }
  return css + block.slice(start);
}

// Yield structural tokens only, ignoring quoted and parenthesized values.
// A semicolon inside url(...) or a quoted content value is not a separator.
function* cssStructuralTokens(css) {
  let quote = '';
  let parentheses = 0;
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (ch === '\\') i++;
    else if (quote) {
      if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(') parentheses++;
    else if (ch === ')' && parentheses) parentheses--;
    else if (!parentheses) {
      const legacyDelimiter = css.startsWith('<!--', i)
        ? '<!--'
        : css.startsWith('-->', i)
          ? '-->'
          : '';
      if (legacyDelimiter) {
        yield [i, legacyDelimiter];
        i += legacyDelimiter.length - 1;
      } else if ('{};'.includes(ch)) {
        yield [i, ch];
      }
    }
  }
}

function cssDeclarations(css) {
  const declarations = [];
  let start = 0;
  for (const [i, ch] of cssStructuralTokens(css)) {
    if (ch !== ';') continue;
    declarations.push(css.slice(start, i));
    start = i + 1;
  }
  declarations.push(css.slice(start));
  return declarations;
}

function parse(html, links = false, styles = []) {
  const root = { tag: 'root', hide: false, children: [] },
    stack = [root];
  const token =
    /<!--[^]*?-->|<!doctype\s+[^>]*>|<\/?[a-z][\w:-]*(?:\s(?:"[^"]*"|'[^']*'|[^"'<>])*)?\/?>|[^<]+|</gi;
  let nodes = 0,
    match;
  while ((match = token.exec(html))) {
    const s = match[0],
      parent = stack.at(-1);
    if (++nodes > (links ? 25000 : 15000)) return null;
    if (s === '<') {
      if (links) continue;
      return null;
    }
    if (s.startsWith('<!--') || /^<!doctype/i.test(s)) continue;
    if (s[0] !== '<') {
      if (!parent.hide) parent.children.push(decode(s));
      continue;
    }
    const tag = /^<(\/?)([\w:-]+)/.exec(s);
    if (!tag) return null;
    const name = tag[2].toLowerCase();
    if (tag[1]) {
      if (voidTags.has(name)) continue;
      if (links) {
        const index = stack.findLastIndex((n) => n.tag === name);
        if (index > 0) stack.length = index;
      } else {
        if (stack.length === 1 || stack.at(-1).tag !== name) return null;
        stack.pop();
      }
      continue;
    }
    if (['script', 'style', 'textarea', 'title'].includes(name)) {
      const closing = new RegExp('</' + name + '\\s*>', 'gi');
      closing.lastIndex = token.lastIndex;
      const bodyStart = token.lastIndex;
      const close = closing.exec(html);
      if (!close) return null;
      if (
        name === 'style' &&
        stack.every((n) => !['template', 'noscript', 'iframe', 'object', 'svg'].includes(n.tag))
      )
        styles.push(html.slice(bodyStart, close.index));
      token.lastIndex = closing.lastIndex;
      continue;
    }
    const parsedAttrs = attrs(s.slice(tag[0].length, -1), links);
    // In the tolerant semantic/link reader, quarantine an ambiguous subtree.
    // The strict table parser still fails closed for the whole malformed document.
    if (!links && (!parsedAttrs || (!voidTags.has(name) && s.endsWith('/>')))) return null;
    const a = parsedAttrs ?? Object.create(null);
    const child = {
      tag: name,
      hide:
        parent.hide ||
        !parsedAttrs ||
        (ignored.has(name) && !(links && ['nav', 'footer', 'aside'].includes(name))) ||
        hidden(a),
      children: [],
      a,
    };
    if (!parent.hide) parent.children.push(child);
    if (!voidTags.has(name) && !s.endsWith('/>')) {
      if (stack.length > 64) return null;
      stack.push(child);
    }
  }
  return links || stack.length === 1 ? root : null;
}
const elements = (n) => n.children.filter((v) => typeof v !== 'string' && !v.hide);
const descend = (n, tag) => elements(n).flatMap((c) => (c.tag === tag ? [c] : descend(c, tag)));
const text = (n) =>
  n.hide
    ? ''
    : n.children
        .map((v) => (typeof v === 'string' ? v : v.tag === 'br' ? ' ' : text(v)))
        .join(' ')
        .replace(/\s+/gu, ' ')
        .trim();
// Only explicit menu labels; never infer by proximity or follow links.
const cartaLabels = new Set([
  'carta',
  'ver carta',
  'ver la carta',
  'nuestra carta',
  'menu',
  'ver menu',
  'ver el menu',
  'nuestro menu',
  'menu online',
  'carta online',
  'veure carta',
  'veure la carta',
  'la carta',
  'our menu',
  'view menu',
  'view the menu',
  'see menu',
  'menu en ligne',
  'voir le menu',
  'la carte',
  'voir la carte',
  'speisekarte',
  'speisekarte ansehen',
  'menukaart',
  'bekijk het menu',
  'bekijk de menukaart',
]);
const relevantLabels = new Set([
  ...cartaLabels,
  'contacto',
  'contact',
  'contact us',
  'contactar',
  'contacte',
  'contactez-nous',
  'kontakt',
  'contatti',
  'horario',
  'horarios',
  'opening hours',
  'hours',
  'horaires',
  'offnungszeiten',
  'openingstijden',
  'horari',
  'inicio',
  'home',
  'inici',
  'accueil',
  'startseite',
  'homepage',
  'informacion',
  'sobre nosotros',
  'about us',
  'about',
  'qui som',
  'a propos',
  'ubicacion',
  'location',
  'direccion',
  'como llegar',
  'on som',
  'find us',
]);
function enlacesEtiquetados(html, fuente, validar, etiquetas, limit, pdfDownload = false) {
  const root = parse(html, true);
  if (!root) return [];
  const urls = new Set();
  for (const a of descend(root, 'a')) {
    if (
      !etiquetas.has(clave(text(a))) ||
      !a.a.href ||
      a.a.href.length > 2000 ||
      (Object.hasOwn(a.a, 'download') && !(pdfDownload && /\.pdf(?:\?|$)/i.test(a.a.href)))
    )
      continue;
    try {
      const target = new URL(a.a.href, fuente);
      if (
        target.href === fuente ||
        target.hash ||
        target.protocol !== 'https:' ||
        target.username ||
        target.password ||
        target.port
      )
        continue;
      const validated = validar(target.href);
      if (validated) urls.add(validated);
      if (urls.size >= limit) break;
    } catch {
      /* Invalid/unsafe proposal never leaves parser. */
    }
  }
  return [...urls];
}
export function enlacesCarta(html, fuente, validar, limit = 4) {
  return enlacesEtiquetados(html, fuente, validar, cartaLabels, limit, true);
}
export function enlacesRelevantes(html, fuente, validar) {
  return enlacesEtiquetados(html, fuente, validar, relevantLabels, 32);
}
const headers = new Map(
  [
    ['nombre', 'nombre'],
    ['plato', 'nombre'],
    ['producto', 'nombre'],
    ['plat', 'nombre'],
    ['name', 'nombre'],
    ['dish', 'nombre'],
    ['item', 'nombre'],
    ['nom', 'nombre'],
    ['gericht', 'nombre'],
    ['naam', 'nombre'],
    ['precio', 'precio'],
    ['precio (€)', 'precio'],
    ['precio (eur)', 'precio'],
    ['preu', 'precio'],
    ['price', 'precio'],
    ['price (€)', 'precio'],
    ['prix', 'precio'],
    ['preis', 'precio'],
    ['prijs', 'precio'],
    ['categoria', 'categoria'],
    ['category', 'categoria'],
    ['categorie', 'categoria'],
    ['kategorie', 'categoria'],
    ['descripcion', 'descripcion'],
    ['descripcio', 'descripcion'],
    ['description', 'descripcion'],
    ['beschreibung', 'descripcion'],
    ['beschrijving', 'descripcion'],
    ['foto', 'imagen'],
    ['imagen', 'imagen'],
    ['image', 'imagen'],
    ['photo', 'imagen'],
    ['bild', 'imagen'],
    ['afbeelding', 'imagen'],
  ].map(([a, b]) => [clave(a), b]),
);
const validText = (s, max) =>
  s.length <= max &&
  !/[<>\u0000-\u001f]/u.test(s) &&
  !/(?:https?:\/\/|www\.|javascript:|data:)/i.test(s);
function euro(s) {
  const m = /^(?:€\s*(\d{1,5}(?:[.,]\d{1,2})?)|(\d{1,5}(?:[.,]\d{1,2})?)\s*(?:€|EUR))$/i.exec(s);
  return m ? (m[1] ?? m[2]).replace('.', ',') : '';
}
export function tablaCarta(html, candidato = () => '') {
  const root = parse(html);
  const productos = [],
    dudas = [];
  if (!root) return { productos, dudas };
  for (const table of descend(root, 'table')) {
    const caption = elements(table).find((n) => n.tag === 'caption');
    if (!caption || !/^(?:carta|menu|speisekarte|menukaart)(?:\s|$)/i.test(clave(text(caption))))
      continue;
    if (descend(table, 'table').length) continue;
    const rows = elements(table).flatMap((n) =>
      n.tag === 'tr'
        ? [n]
        : ['thead', 'tbody', 'tfoot'].includes(n.tag)
          ? elements(n).filter((c) => c.tag === 'tr')
          : [],
    );
    const h = rows[0] && elements(rows[0]);
    if (!h?.length || h.some((n) => n.tag !== 'th' || n.a.colspan || n.a.rowspan)) continue;
    const campos = h.map((n) => headers.get(clave(text(n))));
    if (
      !campos.includes('nombre') ||
      !campos.includes('precio') ||
      campos.some((x) => !x) ||
      new Set(campos).size !== campos.length
    )
      continue;
    for (const row of rows.slice(1)) {
      if (productos.length >= 200) {
        dudas.push('Carta HTML limitada a 200 productos.');
        return { productos, dudas };
      }
      const cells = elements(row);
      if (
        cells.length !== campos.length ||
        cells.some((n) => n.tag !== 'td' || n.a.colspan || n.a.rowspan || descend(n, 'a').length)
      ) {
        dudas.push('Fila de carta HTML ambigua; comprueba el documento original.');
        continue;
      }
      const data = Object.fromEntries(campos.map((k, i) => [k, text(cells[i])]));
      const nombre = data.nombre,
        precio = euro(data.precio),
        categoria = data.categoria ?? '',
        descripcion = data.descripcion ?? '';
      if (
        !nombre ||
        !validText(nombre, 120) ||
        !validText(categoria, 100) ||
        !validText(descripcion, 800) ||
        centimos(precio) === null
      ) {
        dudas.push(
          'Fila de carta HTML sin nombre o precio EUR inequívoco; revisa la carta original.',
        );
        continue;
      }
      const columna = campos.indexOf('imagen');
      const imagenes = columna < 0 ? [] : descend(cells[columna], 'img');
      const webFotoUrl =
        imagenes.length === 1 && !imagenes[0].a.srcset ? candidato(imagenes[0].a.src) : '';
      productos.push({
        ...(webFotoUrl ? { webFotoUrl } : {}),
        nombre,
        precio,
        precioOriginal: data.precio,
        categoria,
        descripcion,
        ingredientes: '',
        extras: [],
        cita: 'Tabla de carta: ' + nombre + ' ' + data.precio,
        revisar: true,
      });
    }
  }
  return { productos, dudas: [...new Set(dudas)].slice(0, 30) };
}
// JSON-LD takes precedence; conflicts are visible, never silently selected.
export function unirCartaHtml(estructurados, html, dudas) {
  for (const p of html) {
    const candidatos = estructurados.filter(
      (x) =>
        clave(x.nombre) === clave(p.nombre) &&
        (!x.categoria || !p.categoria || clave(x.categoria) === clave(p.categoria)),
    );
    if (candidatos.length > 1) {
      dudas.push('Coincidencia HTML ambigua: ' + p.nombre);
      continue;
    }
    if (candidatos.length === 1) {
      const x = candidatos[0];
      const a = centimos(x.precio),
        b = centimos(p.precio);
      const ausenciaA = x.sinPrecioWeb === true && !x.precioOriginal && !x.precioConflicto;
      const ausenciaB = p.sinPrecioWeb === true && !p.precioOriginal && !p.precioConflicto;
      if (ausenciaA && b !== null) {
        x.precio = p.precio;
        x.precioOriginal = p.precioOriginal;
        x.sinPrecioWeb = false;
      } else if (a !== b && !(ausenciaB && a !== null)) {
        x.precio = '';
        x.sinPrecioWeb = false;
        x.precioConflicto = true;
        x.precioOriginal = [x.precioOriginal, p.precioOriginal].filter(Boolean).join(' / ');
        dudas.push('Precios discrepantes en JSON-LD y carta HTML: ' + p.nombre);
      }
      if (x.descripcion && p.descripcion && clave(x.descripcion) !== clave(p.descripcion))
        dudas.push('Descripciones discrepantes en carta HTML: ' + p.nombre);
      if (x.webFotoAmbigua || (x.webFotoUrl && p.webFotoUrl && x.webFotoUrl !== p.webFotoUrl)) {
        delete x.webFotoUrl;
        x.webFotoAmbigua = true;
        dudas.push('Imagen discrepante en JSON-LD y carta HTML: ' + p.nombre);
      } else x.webFotoUrl ||= p.webFotoUrl;
      x.categoria ||= p.categoria;
      x.descripcion ||= p.descripcion;
      x.cita = [x.cita, p.cita].filter(Boolean).join(' / ');
      x.revisar = true;
    } else if (estructurados.length < 200) estructurados.push(p);
  }
}

// Explicit schema.org microdata and semantic menu cards; no generic text scraping.
const schema = (node, name) =>
  Object.hasOwn(node.a ?? {}, 'itemscope') &&
  (node.a.itemtype ?? '')
    .split(/\s+/)
    .some((t) => new RegExp('^https?://schema\\.org/' + name + '/?$', 'i').test(t));
const prop = (n, name) => (n.a?.itemprop ?? '').split(/\s+/).includes(name);
const cls = (n, re) => (n.a?.class ?? '').split(/\s+/).some((c) => re.test(c));
function within(node, predicate, stop = () => false) {
  const out = [];
  for (const n of elements(node)) {
    if (predicate(n)) out.push(n);
    else if (!stop(n)) out.push(...within(n, predicate, stop));
  }
  return out;
}
const one = (items) => (items.length === 1 ? items[0] : undefined);
const val = (n) => (n ? (n.a.content ?? n.a.datetime ?? text(n)).trim() : '');
function pval(node, name) {
  return val(
    one(
      within(
        node,
        (n) => prop(n, name),
        (n) => Object.hasOwn(n.a, 'itemscope'),
      ),
    ),
  );
}
const daysShort = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
export function horarioDeclarado(input) {
  const result = daysShort.map(() => []);
  for (const raw of Array.isArray(input) ? input : [input]) {
    if (typeof raw !== 'string') continue;
    const m =
      /^(Mo|Tu|We|Th|Fr|Sa|Su)(?:-(Mo|Tu|We|Th|Fr|Sa|Su))?\s+((?:[01]\d|2[0-3]):[0-5]\d)-(?:((?:[01]\d|2[0-3]):[0-5]\d))$/i.exec(
        raw.trim(),
      );
    if (!m) continue;
    const day = (s) => daysShort.findIndex((d) => d.toLowerCase() === s.toLowerCase());
    const a = day(m[1]),
      b = m[2] ? day(m[2]) : a;
    if (b < a || m[3] >= m[4]) continue;
    for (let i = a; i <= b; i++) result[i].push(m[3] + '-' + m[4]);
  }
  return result.map((h) => [...new Set(h)].slice(0, 2).join(', '));
}
function microHours(business) {
  const direct = within(business, (n) => prop(n, 'openingHours')).map(val);
  const out = horarioDeclarado(direct);
  const map = {
    Monday: 'Mo',
    Tuesday: 'Tu',
    Wednesday: 'We',
    Thursday: 'Th',
    Friday: 'Fr',
    Saturday: 'Sa',
    Sunday: 'Su',
  };
  const more = [];
  for (const spec of within(business, (n) => prop(n, 'openingHoursSpecification'))) {
    const starts = pval(spec, 'opens'),
      ends = pval(spec, 'closes');
    for (const d of within(spec, (n) => prop(n, 'dayOfWeek'))) {
      const full = (d.a.href ?? d.a.content ?? text(d)).split('/').pop();
      if (map[full]) more.push(map[full] + ' ' + starts + '-' + ends);
    }
  }
  const expanded = horarioDeclarado(more);
  return out.map((h, i) => (h && expanded[i] && h !== expanded[i] ? '' : h || expanded[i]));
}
const businessTypes = [
  ['Restaurant', 'restaurante'],
  ['CafeOrCoffeeShop', 'cafeteria'],
  ['IceCreamShop', 'heladeria'],
  ['Bakery', 'pasteleria'],
  ['FastFoodRestaurant', 'hamburgueseria'],
  ['BarOrPub', 'cocteleria'],
  ['FoodEstablishment', 'otro'],
  ['LocalBusiness', 'otro'],
];
const menuSection = (n) =>
  schema(n, 'MenuSection') ||
  (n.tag === 'section' &&
    cls(n, /^(?:menu-section|menu-category|carta-seccion|carta-categoria)$/i));
const menuCard = (n) =>
  schema(n, 'MenuItem') ||
  (n.tag === 'article' && cls(n, /^(?:menu-item|menu-card|carta-plato|dish-card)$/i));
function heading(n, allowed) {
  return text(one(elements(n).filter((c) => allowed.includes(c.tag))) ?? { children: [] });
}
export function htmlSemantico(html, candidato = () => '', fuente = '') {
  const styles = [];
  const root = parse(html, true, styles),
    tienda = {},
    dudas = [],
    productos = [],
    horarioFuente = [];
  if (!root) return { tienda, horario: [], horarioFuente, productos, dudas };
  const businesses = within(root, (n) => businessTypes.some(([t]) => schema(n, t)));
  let horario = [];
  if (businesses.length === 1) {
    const b = businesses[0];
    tienda.tipo = businessTypes.find(([t]) => schema(b, t))?.[1] ?? 'otro';
    for (const [field, p] of [
      ['nombre', 'name'],
      ['descripcion', 'description'],
      ['telefono', 'telephone'],
      ['email', 'email'],
    ]) {
      const value = pval(b, p);
      if (value && validText(value, 240)) tienda[field] = value;
    }
    const ad =
      one(
        within(
          b,
          (n) => prop(n, 'address'),
          (n) => Object.hasOwn(n.a, 'itemscope'),
        ),
      ) ?? one(descend(b, 'address'));
    if (ad) {
      const address =
        ['streetAddress', 'postalCode', 'addressLocality', 'addressRegion']
          .map((k) => pval(ad, k))
          .filter(Boolean)
          .join(', ') || val(ad);
      if (validText(address, 240)) tienda.direccion = address;
    }
    horario = microHours(b);
  } else if (businesses.length > 1)
    dudas.push('Varios comercios marcados en HTML. Confirma la identidad.');
  // Labelled address is unambiguous; a generic author address is not.
  if (!tienda.direccion && !businesses.length) {
    const labelled = within(root, (n) => ['p', 'li', 'address'].includes(n.tag))
      .map(text)
      .map(
        (s) =>
          /^(?:direcci[oó]n|adreça|adresse|address|anschrift|adres)\s*:\s*(.+)$/iu.exec(s)?.[1],
      )
      .filter((s) => s && validText(s, 240));
    if (new Set(labelled).size === 1) tienda.direccion = labelled[0];
  }
  // Explicit neighbouring label/value elements, not free-text proximity. The class stems must agree.
  const labelledFields = new Map([
    ['ubicacion', 'direccion'],
    ['direccion', 'direccion'],
    ['adreca', 'direccion'],
    ['address', 'direccion'],
    ['adresse', 'direccion'],
    ['anschrift', 'direccion'],
    ['adres', 'direccion'],
    ['telefono', 'telefono'],
    ['telefon', 'telefono'],
    ['phone', 'telefono'],
    ['telephone', 'telefono'],
    ['email', 'email'],
    ['correo electronico', 'email'],
  ]);
  const horariosLabels = new Set([
    'horario',
    'horarios',
    'horari',
    'opening hours',
    'hours',
    'horaires',
    'offnungszeiten',
    'openingstijden',
  ]);
  const campos = new Map(),
    schedules = [];
  function labelledPairs(node) {
    const children = elements(node);
    children.forEach((label, i) => {
      const value = children[i + 1];
      if (!value) return;
      const name = clave(text(label));
      const stem = (label.a.class ?? '')
        .split(/\s+/)
        .map((c) => /^(.*)-(?:label|title)$/i.exec(c)?.[1])
        .find(Boolean);
      if (!stem) return;
      const field = labelledFields.get(name);
      const classes = (value.a.class ?? '').split(/\s+/);
      if (
        field &&
        classes.some((c) => ['value', 'text', 'content'].some((s) => c === stem + '-' + s))
      ) {
        const v =
          field === 'telefono' && one(descend(value, 'a'))?.a.href?.startsWith('tel:')
            ? one(descend(value, 'a')).a.href.slice(4)
            : text(value);
        if (v && validText(v, 240)) {
          const arr = campos.get(field) ?? [];
          arr.push(v);
          campos.set(field, arr);
        }
      }
      if (horariosLabels.has(name) && ['ul', 'ol'].includes(value.tag)) schedules.push(value);
    });
    for (const child of children) labelledPairs(child);
  }
  labelledPairs(root);
  for (const [field, values] of campos) {
    const uniques = [...new Map(values.map((v) => [clave(v), v])).values()];
    if (uniques.length === 1) {
      const v = uniques[0];
      if (!tienda[field]) tienda[field] = v;
      else if (clave(tienda[field]) !== clave(v)) {
        tienda[field] = '';
        dudas.push('Valores HTML discrepantes en ' + field + '.');
      }
    } else {
      tienda[field] = '';
      dudas.push('Valores HTML discrepantes en ' + field + '.');
    }
  }
  // An explicit root-page title with a confirmed business contact is useful for review.
  try {
    if (
      !tienda.nombre &&
      tienda.direccion &&
      new URL(fuente).pathname === '/' &&
      enlacesCarta(html, fuente, (u) => u).length
    ) {
      const title = one(descend(root, 'h1'));
      if (title && (title.a.id || cls(title, /(?:^|-)title$/i))) {
        const value = text(title);
        if (value && validText(value, 120)) tienda.nombre = value;
      }
    }
  } catch {}
  const aliases = [
    'lunes lun monday mon dilluns dl lundi lun montag mo maandag',
    'martes mar tuesday tue dimarts dt mardi dienstag di dinsdag',
    'miercoles mie wednesday wed dimecres dc mercredi mit zwei mittwoch mi woensdag',
    'jueves jue thursday thu dijous dj jeudi donnerstag do donderdag',
    'viernes vie friday fri divendres dv vendredi freitag fr vrijdag',
    'sabado sab saturday sat dissabte ds samedi samstag sa zaterdag',
    'domingo dom sunday sun diumenge dg dimanche sonntag so zondag',
  ];
  const dayIndex = (s) =>
    aliases.findIndex((v) => v.split(' ').includes(clave(s).replace(/\.$/u, '')));
  const found = Array.from({ length: 7 }, () => []);
  for (const schedule of schedules)
    for (const li of elements(schedule).filter((n) => n.tag === 'li')) {
      const parts = elements(li);
      if (parts.length !== 2) continue;
      const label = text(parts[0]),
        value = text(parts[1]);
      const split = label.split(/\s*[-–—]\s*/u);
      const start = dayIndex(split[0]),
        end = split.length === 1 ? start : dayIndex(split[1]);
      if (split.length > 2 || start < 0 || end < start || !value || value.length > 80) continue;
      const normalized = value.replace(/[–—]/gu, '-').replace(/\s+/g, '');
      const slots = normalized.split(/[,;]/u),
        times = slots.map((s) =>
          /^((?:[01]\d|2[0-3]):[0-5]\d)-((?:[01]\d|2[0-3]):[0-5]\d)$/u.exec(s),
        );
      const valid =
        slots.length <= 2 &&
        times.every((t) => t && t[1] !== t[2]) &&
        (times.length < 2 || (times[0][1] < times[0][2] && times[0][2] <= times[1][1]));
      for (let i = start; i <= end; i++) {
        horarioFuente.push({ day: i, value });
        if (valid) found[i].push(slots.join(', '));
      }
      if (!valid && !/^(?:cerrado|tancat|closed|ferme|geschlossen|gesloten)$/i.test(clave(value)))
        dudas.push(
          'Horario declarado pendiente de revisar (franjas inválidas o solapadas): ' +
            label +
            ' ' +
            value +
            '.',
        );
    }
  if (schedules.length)
    horario = Array.from({ length: 7 }, (_, i) => {
      const values = [...new Set(found[i])];
      const anterior = horario[i] || '';
      if (values.length > 1 || (anterior && values.length === 1 && anterior !== values[0])) {
        dudas.push('Horarios HTML discrepantes. Confirma los horarios.');
        return '';
      }
      return anterior || values[0] || '';
    });
  // Read only CSS declarations attached to one typed CMS dish record and its
  // explicit photo container. No stylesheets are fetched or executed.
  const backgroundPhotos = new Map();
  for (const block of styles) {
    const css = withoutCssComments(block);
    const frames = [];
    let ruleStart = 0;
    let statementPossible = true;
    for (const [i, ch] of cssStructuralTokens(css)) {
      if (ch === '<!--' || ch === '-->') {
        // CSS ignores these legacy HTML delimiters between top-level rules.
        // Never strip them from a declaration, nested rule or selector prelude.
        if (!frames.length) {
          while (ruleStart < i && /\s/u.test(css[ruleStart])) ruleStart++;
          if (ruleStart === i) ruleStart = i + ch.length;
        }
        continue;
      }
      if (
        ch === ';' &&
        statementPossible &&
        (!frames.length || /^@(?:media|supports)\b/i.test(frames.at(-1).selector))
      ) {
        const statement = css.slice(ruleStart, i).trim();
        if (!statement || statement.startsWith('@')) {
          // Standalone at-rules do not own any later selector. No external
          // stylesheet is fetched, even when @import appears.
          ruleStart = i + 1;
        } else {
          // A malformed prelude remains invalid. Do not repeatedly scan it.
          statementPossible = false;
        }
        continue;
      }
      if (ch === '{') {
        const parent = frames.at(-1);
        const selector = css.slice(ruleStart, i).trim();
        if (parent) parent.nested = true;
        if (frames.length >= 64) break;
        // A responsive declaration is still a candidate, but conflicting
        // responsive URLs will remain ambiguous. Do not descend into unknown
        // at-rules such as keyframes or font-face.
        frames.push({
          selector,
          start: i + 1,
          nested: false,
          allowed: !parent || (parent.allowed && /^@(?:media|supports)\b/i.test(parent.selector)),
        });
        ruleStart = i + 1;
        statementPossible = true;
      } else if (ch === '}' && frames.length) {
        const frame = frames.pop();
        ruleStart = i + 1;
        statementPossible = true;
        if (frame.nested || !frame.allowed) continue;
        const { selector } = frame;
        const declarations = css.slice(frame.start, i);
        const photos = cssDeclarations(declarations)
          .map((d) =>
            /^\s*background-image\s*:\s*url\(\s*(?:"([^"\\]+)"|'([^'\\]+)')\s*\)\s*(?:!\s*important\s*)?$/i.exec(
              d,
            ),
          )
          .filter(Boolean);
        if (photos.length !== 1) continue;
        for (const part of selector.split(',')) {
          const match =
            /^\.e-loop-item-(\d+)\s+\.elementor-element\.elementor-element-([a-f0-9]+)(?::not\(\.placeholder\))?$/i.exec(
              part.trim(),
            );
          if (!match) continue;
          const key = match[1] + ':' + match[2];
          const urls = backgroundPhotos.get(key) || new Set();
          urls.add(candidato(photos[0][1] ?? photos[0][2]) || '');
          backgroundPhotos.set(key, urls);
        }
      }
    }
  }
  // Explicit CMS menu taxonomy, not generic H2/H3 scraping. A real catalogue
  // section owns typed dish records, each with a separate heading and text.
  function menuLoop(section) {
    if (section.tag !== 'div' || !cls(section, /^carta-seccion$/i) || !section.a.id) return false;
    let categoria = '';
    const records = [];
    // Category changes are only accepted from H2 inside the explicitly marked menu section.
    // The CMS dish record itself is indivisible: nested headings cannot change the category.
    function collect(node) {
      for (const n of elements(node)) {
        if (cls(n, /^carta-seccion$/i)) continue;
        if (n.tag === 'h2') {
          const value = text(n);
          categoria = validText(value, 100) ? value : '';
        } else if (
          n.tag === 'div' &&
          cls(n, /^type-carta-menu$/i) &&
          n.a['data-elementor-type'] === 'loop-item'
        ) {
          if (categoria) records.push({ card: n, categoria });
        } else collect(n);
      }
    }
    collect(section);
    if (!records.length) return false;
    for (const { card, categoria } of records) {
      if (productos.length >= 200) break;
      const body = one(within(card, (n) => cls(n, /^lp-plato-txt$/i)));
      const title = body && one(descend(body, 'h3'));
      const descriptions = body
        ? within(body, (n) => cls(n, /^elementor-widget-text-editor$/i))
        : [];
      const description = one(descriptions);
      const wrappers = within(card, (n) => cls(n, /^lp-precio-wrap$/i));
      const priceNodes = wrappers.length
        ? wrappers
        : within(card, (n) => cls(n, /^plato-precio$/i));
      if (
        !body ||
        !title ||
        descriptions.length > 1 ||
        descend(title, 'a').length ||
        (description && descend(description, 'a').length)
      )
        continue;
      const nombre = text(title),
        descripcion = description ? text(description) : '';
      const evidence = priceNodes.map(text).filter(Boolean).join(' / ');
      const raw = validText(evidence, 80) ? evidence : '';
      const precio = priceNodes.length === 1 ? euro(raw) : '';
      if (!nombre || !validText(nombre, 120) || !validText(descripcion, 800)) continue;
      const etiqueta = one(within(body, (n) => cls(n, /^plato-etiqueta$/i)));
      const label = etiqueta ? text(etiqueta) : '';
      const valid = centimos(precio) !== null;
      const photoContainer = one(within(card, (n) => cls(n, /^lp-plato-foto$/i)));
      const recordId = /(?:^|\s)e-loop-item-(\d+)(?:\s|$)/.exec(card.a.class || '')?.[1];
      const photoId = photoContainer?.a['data-id'];
      const candidates =
        recordId && photoId && cls(card, /^has-post-thumbnail$/i)
          ? backgroundPhotos.get(recordId + ':' + photoId)
          : null;
      const webFotoUrl = candidates?.size === 1 ? [...candidates][0] : '';
      productos.push({
        nombre,
        categoria,
        descripcion,
        precio: valid ? precio : '',
        precioOriginal: raw,
        sinPrecioWeb: !evidence,
        ...(webFotoUrl ? { webFotoUrl } : {}),
        ...(evidence && !raw ? { precioConflicto: true } : {}),
        ingredientes: '',
        extras: [],
        revisar: true,
        cita:
          'Ficha de carta: ' +
          nombre +
          (valid ? ' ' + raw : ' (precio no verificado)' + (raw ? ' / ' + raw : '')) +
          (label && validText(label, 100) ? ' / ' + label : ''),
      });
      if (!valid) dudas.push('Precio EUR pendiente de confirmar: ' + nombre);
    }
    return true;
  }
  function cards(node, category = '', inMenu = false) {
    if (productos.length >= 200) return;
    for (const n of elements(node)) {
      if (menuLoop(n)) continue;
      let cat = category,
        active = inMenu;
      if (menuSection(n)) {
        active = true;
        cat = schema(n, 'MenuSection') ? pval(n, 'name') : heading(n, ['h2', 'h3', 'h4']);
      }
      if (schema(n, 'Menu') || cls(n, /^(?:menu-carta|menu-catalog|restaurant-menu)$/i))
        active = true;
      if (menuCard(n) && (active || schema(n, 'MenuItem'))) {
        const structured = schema(n, 'MenuItem'),
          nombre = structured ? pval(n, 'name') : heading(n, ['h3', 'h4', 'h5']);
        const prices = within(
          n,
          (c) => prop(c, 'price') || cls(c, /^(?:price|menu-price|precio|dish-price)$/i),
        );
        const priceNode = one(prices),
          raw = val(priceNode),
          moneda = pval(n, 'priceCurrency') || val(one(within(n, (c) => prop(c, 'priceCurrency'))));
        const precio = euro(raw) || (moneda === 'EUR' ? euro(raw + ' EUR') : '');
        const descripcion = structured
          ? pval(n, 'description')
          : val(
              one(
                within(n, (c) =>
                  cls(c, /^(?:menu-description|description|descripcion|dish-description)$/i),
                ),
              ),
            );
        if (
          !nombre ||
          !validText(nombre, 120) ||
          !validText(cat, 100) ||
          !validText(descripcion, 800) ||
          (centimos(precio) === null && (!!raw || prices.length > 1 || !descripcion))
        ) {
          dudas.push('Tarjeta de carta sin nombre o precio EUR inequívoco; revisa la carta.');
          continue;
        }
        const images = within(
          n,
          (c) => c.tag === 'img' && (prop(c, 'image') || cls(c, /^(?:menu-image|dish-image)$/i)),
        );
        const pic = one(images);
        const webFotoUrl = pic && !pic.a.srcset ? candidato(pic.a.src) : '';
        productos.push({
          nombre,
          precio,
          precioOriginal: moneda === 'EUR' && raw && !euro(raw) ? raw + ' EUR' : raw,
          sinPrecioWeb: !raw && prices.length <= 1,
          categoria: cat,
          descripcion,
          ingredientes: '',
          extras: [],
          cita:
            'Tarjeta de carta: ' +
            nombre +
            (precio ? ' ' + precio + ' EUR' : ' (precio pendiente)'),
          revisar: true,
          ...(webFotoUrl ? { webFotoUrl } : {}),
        });
      } else cards(n, cat, active);
    }
  }
  cards(root);
  return { tienda, horario, horarioFuente, productos, dudas: [...new Set(dudas)].slice(0, 30) };
}
