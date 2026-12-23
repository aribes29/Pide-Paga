import type { BrowserRenderer, RenderedPage } from '../application/browser-render.js';
import { readBody } from '../read-body.js';
import { candidateUrl } from '../onboarding/web-identity.js';

export type BrowserRenderEnv = {
  CLOUDFLARE_BROWSER_RUN_FREE_VERIFIED?: string;
  CLOUDFLARE_BROWSER_RUN_ACCOUNT_ID?: string;
  CLOUDFLARE_BROWSER_RUN_TOKEN?: string;
  CLOUDFLARE_BROWSER_RUN_HOSTS?: string;
};
type Config = { accountID: string; token: string; hosts: Set<string> };

export function browserRunConfig(env: BrowserRenderEnv): Config | null {
  const accountID = env.CLOUDFLARE_BROWSER_RUN_ACCOUNT_ID ?? '',
    token = env.CLOUDFLARE_BROWSER_RUN_TOKEN ?? '',
    rawHosts = env.CLOUDFLARE_BROWSER_RUN_HOSTS ?? '';
  if (
    env.CLOUDFLARE_BROWSER_RUN_FREE_VERIFIED !== '1' ||
    !/^[a-f0-9]{32}$/i.test(accountID) ||
    !/^[A-Za-z0-9_-]{20,200}$/.test(token) ||
    rawHosts.length > 1000
  )
    return null;
  try {
    const hosts = new Set(
      rawHosts
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
    );
    if (!hosts.size || hosts.size > 10) return null;
    for (const host of hosts)
      if (candidateUrl('https://' + host + '/').hostname !== host) return null;
    return { accountID: accountID.toLowerCase(), token, hosts };
  } catch {
    return null;
  }
}
const operations =
  /\/(?:admin|wp-admin|wp-json|login|signin|logout|register|account|cart|checkout|basket|order|orders|pedido|pedidos|reserva|reservas|book|booking|download|uploads|payment|payments|pay|paywall|purchase)(?:\/|$)/i;
export function allowedRenderURL(config: Config, raw: unknown): URL | null {
  try {
    const url = candidateUrl(raw),
      path = decodeURIComponent(url.pathname);
    if (
      !config.hosts.has(url.hostname) ||
      url.search ||
      /[%\\\u0000-\u0020]/u.test(path) ||
      operations.test(path) ||
      /\.(?!html?$)[a-z0-9]{2,6}$/i.test(path)
    )
      return null;
    return url;
  } catch {
    return null;
  }
}
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export class CloudflareBrowserRenderer implements BrowserRenderer {
  constructor(
    private config: Config,
    private fetcher: typeof fetch = fetch,
  ) {}
  async render(url: URL): Promise<RenderedPage> {
    if (!allowedRenderURL(this.config, url.href)) return { ok: false, code: 'web-render-blocked' };
    try {
      const result = await this.fetcher(
        'https://api.cloudflare.com/client/v4/accounts/' +
          this.config.accountID +
          '/browser-run/content',
        {
          method: 'POST',
          redirect: 'manual',
          signal: AbortSignal.timeout(27_000),
          headers: {
            Authorization: 'Bearer ' + this.config.token,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            url: url.href,
            allowRequestPattern: ['^https://' + escapeRegex(url.hostname) + '(?:/|$)'],
            rejectRequestPattern: [
              '^[^h]|^http:',
              '/(?:admin|wp-admin|wp-json|login|signin|logout|register|account|cart|checkout|basket|orders?|pedidos?|reservas?|book|booking|download|uploads|payments?|pay|purchase)(?:/|[?#]|$)',
              '\\.(?:pdf|zip|exe|docx?|xlsx?|dmg|msi)(?:[?#]|$)',
            ],
            allowResourceTypes: ['document', 'stylesheet', 'script', 'xhr', 'fetch'],
            gotoOptions: { timeout: 12000, waitUntil: 'networkidle2' },
            actionTimeout: 20000,
            userAgent: 'Pide-Paga-WebImport/1.0',
          }),
        },
      );
      if (result.status === 429) {
        const raw = await readBody(result, 8192);
        if (typeof raw !== 'number') {
          try {
            const value = JSON.parse(await raw.text());
            if (
              value.success === false &&
              Array.isArray(value.errors) &&
              value.errors.length === 1 &&
              value.errors[0]?.code === 2001 &&
              value.errors[0].message === 'Rate limit exceeded'
            )
              return { ok: false, code: 'web-render-busy' };
          } catch {}
        }
        return { ok: false, code: 'web-render-quota' };
      }
      if (result.status === 403 || result.status === 401)
        return { ok: false, code: 'web-render-blocked' };
      if (
        result.status === 422 ||
        result.status === 408 ||
        result.status === 504 ||
        result.status === 524
      )
        return { ok: false, code: 'web-render-timeout' };
      if (!result.ok) return { ok: false, code: 'web-render-network' };
      if (
        result.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !==
        'application/json'
      )
        return { ok: false, code: 'web-render-invalid' };
      const body = await readBody(result, 2 * 1024 * 1024);
      if (typeof body === 'number') return { ok: false, code: 'web-render-invalid' };
      const json = JSON.parse(await body.text());
      if (
        json.success !== true ||
        json.meta?.finalUrl !== url.href ||
        json.meta?.status !== 200 ||
        json.meta?.redirectChain !== undefined ||
        typeof json.result !== 'string' ||
        new TextEncoder().encode(json.result).length > 1024 * 1024
      )
        return { ok: false, code: 'web-render-invalid' };
      const header = result.headers.get('X-Browser-Ms-Used') ?? '';
      const n = /^\d{1,8}$/.test(header) ? Number(header) : 0;
      // Do not refund on zero, missing, oversized or uncertain provider usage.
      return { ok: true, html: json.result, usedMs: n > 0 && n <= 60000 ? n : undefined };
    } catch (error) {
      return {
        ok: false,
        code:
          error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name)
            ? 'web-render-timeout'
            : 'web-render-network',
      };
    }
  }
}
