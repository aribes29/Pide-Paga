export function robotsAllowsRender(raw, url) {
  if (typeof raw !== 'string' || raw.length > 64 * 1024) return false;
  const path = url.pathname + url.search;
  let agents = [],
    sawRules = false;
  for (const line of raw.split(/\r?\n/)) {
    const parts = line.split('#')[0].trim();
    if (!parts) continue;
    const agent = /^user-agent\s*:\s*(.*?)\s*$/i.exec(parts);
    if (agent) {
      if (sawRules) agents = [];
      agents.push(agent[1].toLowerCase());
      sawRules = false;
      continue;
    }
    sawRules = true;
    const applies =
      !agents.length ||
      agents.some(
        (a) =>
          a === '*' ||
          a === 'pide-paga-webimport' ||
          'pide-paga-webimport'.startsWith(a) ||
          a.startsWith('cloudflare'),
      );
    if (!applies) continue;
    // Reject crawl-delay because Quick Actions can issue concurrent requests.
    if (
      /^crawl-delay\s*:\s*(?:[1-9]|0\.\d*[1-9])/i.test(parts) ||
      /^content-signal\s*:/i.test(parts)
    )
      return false;
    const match = /^disallow\s*:\s*(.*?)\s*$/i.exec(parts);
    if (!match || !match[1]) continue;
    try {
      const pattern = match[1];
      if (!pattern.startsWith('/')) return false;
      const end = pattern.endsWith('$');
      const escaped = (end ? pattern.slice(0, -1) : pattern)
        .split('*')
        .map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('.*');
      if (new RegExp('^' + escaped + (end ? '$' : '')).test(path)) return false;
    } catch {
      return false;
    }
  }
  return true;
}
