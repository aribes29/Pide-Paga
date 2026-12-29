// Only static geometry, never scripts, links, CSS, filters, external references,
// XML entities or foreign markup. SVG is transient and rasterized before storage.
const tags = new Set([
  'svg',
  'g',
  'path',
  'defs',
  'clipPath',
  'rect',
  'circle',
  'ellipse',
  'polygon',
  'polyline',
  'line',
]);
const numeric = /^-?\d+(?:\.\d+)?$/;
const attrs = new Set([
  'width',
  'height',
  'viewBox',
  'fill',
  'stroke',
  'stroke-width',
  'd',
  'points',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'id',
  'clip-path',
  'fill-rule',
  'clip-rule',
  'opacity',
  'transform',
  'xmlns',
]);
export function safeLogoSvg(text) {
  if (
    typeof text !== 'string' ||
    text.length > 180000 ||
    /[&\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(text)
  )
    return false;
  const stack = [];
  let pos = 0,
    count = 0,
    roots = 0;
  while (pos < text.length) {
    const start = text.indexOf('<', pos);
    if (start < 0) break;
    if (text.slice(pos, start).trim() || ++count > 3000) return false;
    const end = text.indexOf('>', start + 1);
    if (end < 0 || text.slice(start + 1, end).includes('<')) return false;
    const content = text.slice(start + 1, end).trimEnd();
    const self = content.endsWith('/');
    if (self && text[end - 1] !== '/') return false;
    const tag = /^(\/?)([A-Za-z][A-Za-z0-9]*)([\s\S]*)$/.exec(
      self ? content.slice(0, -1) : content,
    );
    pos = end + 1;
    if (!tag || !tags.has(tag[2])) return false;
    const [, closing, name, raw] = tag;
    if (closing) {
      if (raw.trim() || self || stack.pop() !== name) return false;
      continue;
    }
    if (!stack.length && (++roots !== 1 || name !== 'svg')) return false;
    if (stack.length && name === 'svg') return false;
    const values = {};
    let offset = 0;
    const attribute = /\s+([A-Za-z][A-Za-z0-9-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/y;
    while (offset < raw.length) {
      attribute.lastIndex = offset;
      const a = attribute.exec(raw);
      if (!a) {
        if (raw.slice(offset).trim()) return false;
        break;
      }
      if (raw.slice(offset, a.index).trim() || !attrs.has(a[1]) || Object.hasOwn(values, a[1]))
        return false;
      offset = a.index + a[0].length;
      const key = a[1],
        v = a[2] ?? a[3];
      if (
        key === 'xmlns'
          ? v !== 'http://www.w3.org/2000/svg' || name !== 'svg'
          : key === 'fill' || key === 'stroke'
            ? !/^(?:none|#[a-f0-9]{3,8}|[a-z]{3,20})$/i.test(v)
            : key === 'clip-path'
              ? !/^url\(#[\w-]{1,80}\)$/.test(v)
              : key === 'id'
                ? !/^[\w-]{1,80}$/.test(v)
                : key === 'd'
                  ? !/^[MmLlHhVvCcSsQqTtAaZz0-9eE+.,\s-]+$/.test(v)
                  : key === 'viewBox' || key === 'points'
                    ? !/^[0-9eE+.,\s-]+$/.test(v)
                    : key === 'transform'
                      ? !/^(?:(?:matrix|translate|scale|rotate|skewX|skewY)\([0-9eE+.,\s-]+\)\s*)+$/.test(
                          v,
                        )
                      : key === 'fill-rule' || key === 'clip-rule'
                        ? !/^(?:evenodd|nonzero)$/.test(v)
                        : !numeric.test(v)
      )
        return false;
      values[key] = v;
    }
    if (raw.slice(offset).trim()) return false;
    if (
      name === 'svg' &&
      (values.xmlns !== 'http://www.w3.org/2000/svg' ||
        !numeric.test(values.width || '') ||
        !numeric.test(values.height || '') ||
        +values.width <= 0 ||
        +values.height <= 0 ||
        +values.width > 1024 ||
        +values.height > 1024)
    )
      return false;
    if (!self) stack.push(name);
    if (stack.length > 32) return false;
  }
  return roots === 1 && stack.length === 0 && !text.slice(pos).trim();
}
