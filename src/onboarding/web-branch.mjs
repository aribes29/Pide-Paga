// A chain menu can declare its selected branch without visible contact details.
// Read only the bounded literal emitted by the reviewed CMS, never execute a script.
const slug = (s) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export function piemontesaBranch(html, source) {
  const u = new URL(source);
  if (u.hostname !== 'lapiemontesa.com' || u.pathname !== '/carta/') return null;
  const branch = u.searchParams.get('restaurante');
  if (!branch || !/^[a-z0-9_-]{1,60}$/.test(branch)) return null;
  const declarations = [
    ...html.matchAll(
      /<script>window\.dataLayer=window\.dataLayer\|\|\[\];dataLayer\.push\(\{restaurante:"([^"<>\\]{1,120})",restaurante_id:\d{1,8}\}\);<\/script>/g,
    ),
  ];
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
  for (const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    const key = m[1].toLowerCase();
    if (Object.hasOwn(result, key)) return {};
    result[key] = decode(m[2] ?? m[3]);
  }
  return result;
};
const own = (raw, source) => {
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
  const clean = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(
      /<(?:script|style|template|noscript)\b[^>]*>[\s\S]*?<\/(?:script|style|template|noscript)\s*>/gi,
      '',
    );
  const canonicals = [...clean.matchAll(/<link\b[^>]*>/gi)]
    .map((m) => attrs(m[0]))
    .filter((a) => a.rel === 'canonical');
  const meta = [...clean.matchAll(/<meta\b[^>]*>/gi)].map((m) => attrs(m[0]));
  const titles = meta.filter((a) => a.property === 'og:title').map((a) => a.content);
  if (
    canonicals.length !== 1 ||
    canonicals[0].href !== branch.url ||
    titles.length !== 1 ||
    !titles[0]?.startsWith(branch.name + ' | ')
  )
    return null;
  // Related restaurant cards are separate branches. Never adopt their addresses.
  const related = clean.search(
    /<div\b[^>]*data-elementor-type="loop-item"[^>]*class="[^"]*\btype-restaurantes\b[^"]*"/i,
  );
  const primary = related < 0 ? clean : clean.slice(0, related);
  const addresses = new Set();
  for (const m of primary.matchAll(/<(?:span|p)\b([^>]*)>([^<>]{1,240})<\/(?:span|p)>/gi)) {
    const a = attrs(m[1]),
      val = decode(m[2]).trim();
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
  const logos = [...clean.matchAll(/<img\b[^>]*>/gi)]
    .map((m) => attrs(m[0]))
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
