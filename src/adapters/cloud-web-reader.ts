import { piemontesaBranch, piemontesaIdentity } from '../onboarding/web-branch.mjs';
import { candidateUrl } from '../onboarding/web-identity.js';
import { enlacesCarta, enlacesRelevantes } from '../onboarding/web-table.mjs';
import { menuVariant } from '../onboarding/web-source-url.mjs';
import { robotsAllowsRender } from '../onboarding/robots-policy.mjs';
import { readBody } from '../read-body.js';

// Sites has HTTP egress, not the pinned DNS/TLS sockets used by the local reader.
// This adapter is intentionally limited to explicitly reviewed exact hostnames.
// DNS checks are an additional safeguard, NOT protection from an attacker controlling DNS.
export type CloudWebEnv = { ONBOARDING_CLOUD_WEB_HOSTS?: string };
const maxBytes = 1024 * 1024;
const blocked =
  /(?:^|\/)(?:admin|wp-admin|wp-json|api|login|signin|logout|register|account|cart|checkout|basket|order|orders|pedido|pedidos|reserva|reservas|book|booking|download|uploads|payments?|pay|purchase)(?:\/|$)/i;
const bytes = (s: string) => new TextEncoder().encode(s).length;
export class CloudWebError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}
function fail(code: string): never {
  throw new CloudWebError(code);
}

export function cloudWebHosts(env: CloudWebEnv): Set<string> {
  const raw = env.ONBOARDING_CLOUD_WEB_HOSTS ?? '';
  if (raw.length > 1000) return new Set();
  const hosts = new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
  if (hosts.size > 10) return new Set();
  try {
    for (const host of hosts)
      if (candidateUrl('https://' + host + '/').hostname !== host) return new Set();
  } catch {
    return new Set();
  }
  return hosts;
}

function allowed(raw: string, hosts: Set<string>, branch = true) {
  let u: URL, path: string;
  try {
    u = candidateUrl(raw);
    path = decodeURIComponent(u.pathname);
  } catch {
    return fail('web-url');
  }
  if (!hosts.has(u.hostname)) fail('web-host');
  if (
    blocked.test(path) ||
    /[%\\\u0000-\u0020]/u.test(path) ||
    /\.(?!html?(?:\/|$))[a-z0-9]{2,6}(?:\/|$)/i.test(path)
  )
    fail('web-url');
  const keys: string[] = [];
  u.searchParams.forEach((_value, key) => keys.push(key));
  for (const key of keys) {
    if (/^(?:utm_|mc_)/i.test(key) || /^(?:gclid|fbclid|dclid|msclkid)$/i.test(key))
      u.searchParams.delete(key);
  }
  if (u.search && (!branch || !menuVariant(u))) fail('web-url');
  return u;
}
function publicV4(address: string) {
  if (!/^(?:\d{1,3}\.){3}\d{1,3}$/.test(address)) return false;
  const arr = address.split('.').map(Number);
  if (arr.some((n) => n > 255)) return false;
  const [a, b, c] = arr;
  return !(
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113)
  );
}
function publicV6(address: string) {
  try {
    const host = new URL('https://[' + address + ']/').hostname.slice(1, -1);
    // Global unicast only; exclude special-purpose, documentation and mapped addresses.
    return (
      /^[23][a-f0-9]{3}:/i.test(host) &&
      !/^(?:2001:(?:[0-9a-f]{1,2}|1[0-9a-f]{2}):|2001:db8:|2002:|3fff:)/i.test(host)
    );
  } catch {
    return false;
  }
}
type Page = { url: string; html: string };
export class CloudWebReader {
  constructor(
    private hosts: Set<string>,
    private transport: typeof fetch = fetch,
  ) {
    // Cloudflare Workers' native fetch checks the receiver. Calling it as a
    // property of this class causes Illegal invocation even though Node accepts it.
    this.transport = transport.bind(globalThis);
  }

  private async request(url: URL, signal: AbortSignal, accept: string) {
    try {
      return await this.transport(url.href, {
        method: 'GET',
        redirect: 'manual',
        signal,
        headers: {
          Accept: accept,
          'User-Agent': 'Pide-Paga-WebImport/1.0',
          'Cache-Control': 'no-store',
        },
      });
    } catch (e) {
      return fail(
        signal.aborted || (e instanceof Error && ['AbortError', 'TimeoutError'].includes(e.name))
          ? 'web-timeout'
          : 'web-network',
      );
    }
  }

  private async verifyDns(host: string, signal: AbortSignal) {
    // Query only a fixed public resolver, and only for an allowlisted hostname.
    if (!this.hosts.has(host)) fail('web-host');
    let found = false;
    for (const type of ['A', 'AAAA']) {
      const dns = new URL('https://cloudflare-dns.com/dns-query');
      dns.searchParams.set('name', host);
      dns.searchParams.set('type', type);
      const response = await this.request(dns, signal, 'application/dns-json');
      if (!response.ok) fail('web-dns');
      const raw = await readBody(response, 16384);
      if (typeof raw === 'number') fail('web-dns');
      let answer: { Status?: number; Answer?: { type: number; data: string }[] };
      try {
        answer = JSON.parse(await raw.text());
      } catch {
        return fail('web-dns');
      }
      if (answer?.Status !== 0 || (answer.Answer !== undefined && !Array.isArray(answer.Answer)))
        fail('web-dns');
      for (const item of answer.Answer ?? []) {
        if (item.type === 1 || item.type === 28) {
          if (!(item.type === 1 ? publicV4(item.data) : publicV6(item.data))) fail('web-dns');
          found = true;
        } else if (item.type !== 5) fail('web-dns');
      }
    }
    if (!found) fail('web-dns');
  }

  private async text(url: URL, signal: AbortSignal, limit: number, robots = false) {
    const r = await this.request(
      url,
      signal,
      robots ? 'text/plain' : 'text/html, application/xhtml+xml',
    );
    if (robots && [404, 410].includes(r.status)) {
      await r.body?.cancel();
      return '';
    }
    if (r.status >= 300 && r.status < 400) {
      await r.body?.cancel();
      fail('web-redirect');
    }
    if (r.status !== 200) {
      await r.body?.cancel();
      fail('web-http');
    }
    const media = (r.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
    if (!(robots ? ['text/plain'] : ['text/html', 'application/xhtml+xml']).includes(media)) {
      await r.body?.cancel();
      fail('web-format');
    }
    const result = await readBody(r, limit);
    if (typeof result === 'number')
      fail(result === 413 ? 'web-limit' : signal.aborted ? 'web-timeout' : 'web-network');
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(await result.arrayBuffer());
    } catch {
      return fail('web-format');
    }
  }

  async readImage(raw: string, source: string, max: number, allowSvg = false) {
    const page = allowed(source, this.hosts);
    const image = candidateUrl(raw);
    const path = decodeURIComponent(image.pathname);
    if (
      image.hostname !== page.hostname ||
      !this.hosts.has(image.hostname) ||
      image.search ||
      /[%\\\u0000-\u0020]/u.test(path) ||
      blocked.test(path.replace(/\/wp-content\/uploads\//, '/assets/')) ||
      !(allowSvg ? /\.(?:jpe?g|png|webp|svg)$/i : /\.(?:jpe?g|png|webp)$/i).test(path)
    )
      fail('web-url');
    const signal = AbortSignal.timeout(10_000);
    await this.verifyDns(image.hostname, signal);
    const rules = await this.text(new URL('/robots.txt', image.origin), signal, 64 * 1024, true);
    if (!robotsAllowsRender(rules, image)) fail('web-http');
    const r = await this.request(
      image,
      signal,
      'image/jpeg,image/png,image/webp' + (allowSvg ? ',image/svg+xml' : ''),
    );
    const mime = (r.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
    if (
      r.status !== 200 ||
      !['image/jpeg', 'image/png', 'image/webp', ...(allowSvg ? ['image/svg+xml'] : [])].includes(
        mime,
      )
    ) {
      await r.body?.cancel();
      fail('web-format');
    }
    const result = await readBody(r, max);
    if (typeof result === 'number') fail('web-limit');
    return { mime, bytes: await result.arrayBuffer() };
  }

  async read(raw: string) {
    const root = allowed(raw, this.hosts),
      signal = AbortSignal.timeout(12_000);
    await this.verifyDns(root.hostname, signal);
    const rules = await this.text(new URL('/robots.txt', root.origin), signal, 64 * 1024, true);
    const fetchPage = async (u: URL, limit: number): Promise<Page> => {
      if (u.hostname !== root.hostname || !robotsAllowsRender(rules, u)) fail('web-http');
      // No automatic redirects, scripts, remote assets, cookies or credentials.
      const html = await this.text(u, signal, limit);
      if (/<meta\b[^>]*http-equiv\s*=\s*["']?refresh/i.test(html)) fail('web-redirect');
      return { url: u.href, html };
    };
    const first = await fetchPage(root, maxBytes);
    const pages: Page[] = [],
      warnings: { url: string; code: string }[] = [];
    if (menuVariant(root)) {
      // The exact selected branch has a separate contact page. This is metadata
      // only, bounded to one additional 512 KiB page; never merge its menu.
      const branch = piemontesaBranch(first.html, root.href);
      let branchIdentity: ReturnType<typeof piemontesaIdentity> = null;
      let branchSource: string | undefined;
      if (branch) {
        try {
          const page = await fetchPage(allowed(branch.url, this.hosts, false), 512 * 1024);
          branchIdentity = piemontesaIdentity(page.html, branch);
          if (branchIdentity) branchSource = page.url;
          else warnings.push({ url: branch.url, code: 'web-format' });
        } catch (e) {
          warnings.push({
            url: branch.url,
            code: e instanceof CloudWebError ? e.code : 'web-network',
          });
        }
      }
      return {
        ...first,
        pages,
        warnings,
        limited: warnings.length > 0,
        branchIdentity,
        branchSource,
      };
    }
    let remaining = maxBytes - bytes(first.html),
      attempts = 1,
      limited = false;
    const visited = new Set([root.href]);
    const queue: { url: URL; depth: number }[] = [];
    const enqueue = (page: Page, depth: number) => {
      const validate = (rawUrl: string) => {
        try {
          const u = allowed(rawUrl, this.hosts, false);
          return u.hostname === root.hostname ? u.href : '';
        } catch {
          return '';
        }
      };
      for (const link of new Set([
        ...enlacesCarta(page.html, page.url, validate, 32),
        ...enlacesRelevantes(page.html, page.url, validate),
      ])) {
        if (!link || visited.has(link) || queue.some((item) => item.url.href === link)) continue;
        if (depth > 2) limited = true;
        else queue.push({ url: new URL(link), depth });
      }
    };
    enqueue(first, 1);
    while (queue.length && attempts < 4 && remaining > 0 && !signal.aborted) {
      const { url, depth } = queue.shift()!;
      if (visited.has(url.href)) continue;
      visited.add(url.href);
      attempts++;
      const allowance = Math.min(remaining, 384 * 1024);
      try {
        const page = await fetchPage(url, allowance);
        remaining -= bytes(page.html);
        pages.push(page);
        enqueue(page, depth + 1);
      } catch (e) {
        remaining -= allowance;
        warnings.push({ url: url.href, code: e instanceof CloudWebError ? e.code : 'web-network' });
      }
    }
    return {
      ...first,
      pages,
      warnings,
      limited: limited || queue.length > 0 || signal.aborted,
      branchIdentity: null,
      branchSource: undefined,
    };
  }
}
