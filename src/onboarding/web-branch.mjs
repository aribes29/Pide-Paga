// A chain menu can declare its selected branch without visible contact details.
// Read only the bounded literal emitted by the reviewed CMS, never execute a script.
const slug = (s) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

// Tokenize bounded input without joining fragments after removing markup. Comments,
// raw-text elements, and inert templates cannot manufacture an identity tag.
const rawTextTags = new Set([
  'script',
  'style',
  'noscript',
  'textarea',
  'title',
  'xmp',
  'iframe',
  'noembed',
  'noframes',
]);
// A linear quote-aware scan: unlike a filtering regexp, malformed tags
// cannot join fragments or make backtracking expand with input size.
function tagEnd(html, start) {
  let quote = '';
  for (let i = start; i < html.length; i++) {
    const char = html[i];
    if (quote) {
      if (char === quote) quote = '';
    } else if (char === '"' || char === "'") quote = char;
    else if (char === '>') return i + 1;
    else if (char === '<') return -1;
  }
  return -1;
}
function identityTokens(html) {
  if (typeof html !== 'string' || html.length > 1024 * 1024) return null;
  const tokens = [];
  const tagPattern = /<(\/?)([a-z][\w:-]*)(?=[\t\n\f\r />])/iy;
  const declarationPattern = /<!doctype(?=[\t\n\f\r >])/iy;
  const commentClose = /--!?>/g;
  let pos = 0;
  let templateDepth = 0;
  let steps = 0;
  while (pos < html.length) {
    if (++steps > 100000) return null;
    if (html[pos] !== '<') {
      const next = html.indexOf('<', pos);
      const end = next < 0 ? html.length : next;
      if (!templateDepth) tokens.push({ text: html.slice(pos, end) });
      pos = end;
      continue;
    }
    if (html.startsWith('<!--', pos)) {
      commentClose.lastIndex = pos + 4;
      if (!commentClose.exec(html)) return null;
      pos = commentClose.lastIndex;
      continue;
    }
    declarationPattern.lastIndex = pos;
    if (declarationPattern.exec(html)) {
      pos = tagEnd(html, declarationPattern.lastIndex);
      if (pos < 0) return null;
      continue;
    }
    tagPattern.lastIndex = pos;
    const tag = tagPattern.exec(html);
    if (!tag) return null;
    const start = pos;
    pos = tagEnd(html, tagPattern.lastIndex);
    if (pos < 0) return null;
    const raw = html.slice(start, pos);
    const name = tag[2].toLowerCase();
    const closing = Boolean(tag[1]);
    if (name === 'plaintext') return null;
    if (!closing && rawTextTags.has(name)) {
      // HTML raw-text end tags also terminate when they have whitespace or
      // attributes after the name; never inspect apparent tags inside the body.
      const endTag = new RegExp('</' + name + '(?=[\\t\\n\\f\\r />])', 'gi');
      endTag.lastIndex = pos;
      const end = endTag.exec(html);
      if (!end) return null;
      if (!templateDepth && name === 'script')
        tokens.push({ name, raw, scriptBody: html.slice(pos, end.index) });
      pos = tagEnd(html, endTag.lastIndex);
      if (pos < 0) return null;
      continue;
    }
    if (name === 'template') {
      if (closing) {
        if (!templateDepth) return null;
        templateDepth--;
      } else if (++templateDepth > 64) return null;
      continue;
    }
    if (!templateDepth) tokens.push({ name, closing, raw });
  }
  return templateDepth ? null : tokens;
}

export function piemontesaBranch(html, source) {
  const u = new URL(source);
  if (u.hostname !== 'lapiemontesa.com' || u.pathname !== '/carta/') return null;
  const branch = u.searchParams.get('restaurante');
  if (!branch || !/^[a-z0-9_-]{1,60}$/.test(branch)) return null;
  const tokens = identityTokens(html);
  if (!tokens) return null;
  const declarations = tokens
    .filter((token) => token.raw === '<script>' && token.scriptBody !== undefined)
    .map((token) =>
      /^window\.dataLayer=window\.dataLayer\|\|\[\];dataLayer\.push\(\{restaurante:"([^"<>\\]{1,120})",restaurante_id:\d{1,8}\}\);$/.exec(
        token.scriptBody,
      ),
    )
    .filter(Boolean);
  if (declarations.length !== 1) return null;
  const name = declarations[0][1].trim();
  const id = slug(name);
  if (!id.startsWith('la-piemontesa-') || id.slice('la-piemontesa-'.length) !== slug(branch))
    return null;
  return { name, url: new URL('/restaurantes/' + id + '/', u.origin).href };
}

const decode = (s) =>
  s.replace(
    /&(?:amp|quot|apos|nbsp|#038|#39);/g,
    (m) =>
      ({
        '&amp;': '&',
        '&quot;': '"',
        '&apos;': "'",
        '&nbsp;': ' ',
        '&#038;': '&',
        '&#39;': "'",
      })[m] || '',
  );
const attrs = (tag) => {
  const result = Object.create(null);
  const name = /^<\/?[a-z][\w:-]*/i.exec(tag);
  if (!name) return null;
  const attribute = /\s+([^\s"'=<>`/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/y;
  let offset = name[0].length;
  while (offset < tag.length - 1) {
    const space = /\s*/y;
    space.lastIndex = offset;
    space.exec(tag);
    if (
      tag[space.lastIndex] === '>' ||
      (space.lastIndex === tag.length - 2 && tag[space.lastIndex] === '/')
    )
      break;
    attribute.lastIndex = offset;
    const m = attribute.exec(tag);
    if (!m) return null;
    offset = attribute.lastIndex;
    const key = m[1].toLowerCase();
    if (Object.hasOwn(result, key)) return null;
    result[key] = decode(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return result;
};
const own = (raw, source) => {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  try {
    const u = new URL(raw, source);
    if (
      u.protocol === 'https:' &&
      u.hostname === new URL(source).hostname &&
      !u.username &&
      !u.password &&
      !u.port &&
      !u.search &&
      !u.hash
    )
      return u.href;
  } catch {}
  return '';
};

export function piemontesaIdentity(html, branch) {
  const tokens = identityTokens(html);
  if (!tokens) return null;
  const tags = (name) =>
    tokens
      .filter((token) => token.name === name && !token.closing)
      .map((token) => attrs(token.raw));
  const links = tags('link');
  const meta = tags('meta');
  if (links.some((a) => a === null) || meta.some((a) => a === null)) return null;
  const canonicals = links.filter((a) => a.rel === 'canonical');
  const titles = meta.filter((a) => a.property === 'og:title').map((a) => a.content);
  if (
    canonicals.length !== 1 ||
    canonicals[0].href !== branch.url ||
    titles.length !== 1 ||
    !titles[0]?.startsWith(branch.name + ' | ')
  )
    return null;
  // Related restaurant cards are separate branches. Never adopt their addresses.
  const addresses = new Set();
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.closing || !token.raw) continue;
    const a = attrs(token.raw);
    if (!a) {
      if (['div', 'span', 'p'].includes(token.name)) return null;
      continue;
    }
    if (
      token.name === 'div' &&
      a['data-elementor-type'] === 'loop-item' &&
      a.class?.split(/\s+/).includes('type-restaurantes')
    )
      break;
    if (!['span', 'p'].includes(token.name)) continue;
    const content = tokens[i + 1];
    const following = tokens[i + 2];
    if (
      content?.text === undefined ||
      content.text.length > 240 ||
      !following?.closing ||
      following.name !== token.name
    )
      continue;
    const val = decode(content.text).trim();
    if (
      a.class?.split(/\s+/).includes('elementor-heading-title') &&
      /^(?:Passeig|Carrer|Rambla|Avinguda|Calle|Paseo|Avenida|Plaza|Plaça)\s.+,\s*\d+[\w\s.-]*\s*·\s*\d{5}\s+[^·]+\s*·\s*[^·]+$/iu.test(
        val,
      )
    )
      addresses.add(val);
  }
  const cover = meta
    .filter((a) => a.property === 'og:image')
    .map((a) => own(a.content, branch.url))
    .filter(Boolean);
  const logos = tags('img')
    .filter(Boolean)
    .filter(
      (a) =>
        a.alt === 'La Piemontesa' &&
        /\/la-piemontesa-logo\.(?:svg|png|webp|jpe?g)$/i.test(a.src || ''),
    )
    .map((a) => own(a.src, branch.url))
    .filter(Boolean);
  return {
    tienda: {
      nombre: branch.name,
      tipo: /\brestaurante\b/i.test(titles[0].split(' | ')[1]) ? 'restaurante' : 'otro',
      direccion: addresses.size === 1 ? [...addresses][0] : '',
    },
    identity: {
      ...(new Set(logos).size === 1 ? { logo: logos[0] } : {}),
      ...(new Set(cover).size === 1 ? { cabecera: cover[0] } : {}),
    },
  };
}
