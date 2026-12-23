import type { BrowserRunBudget } from './browser-run-budget.js';

export type BrowserRenderError =
  | 'web-render-disabled'
  | 'web-render-auth'
  | 'web-render-blocked'
  | 'web-render-quota'
  | 'web-render-busy'
  | 'web-render-timeout'
  | 'web-render-invalid'
  | 'web-render-network'
  | 'web-render-empty';
export type RenderedPage =
  | { ok: true; html: string; usedMs?: number }
  | { ok: false; code: BrowserRenderError; retryAfter?: number };
export interface BrowserRenderer {
  render(url: URL): Promise<RenderedPage>;
}
export type BrowserRunResult =
  | RenderedPage
  | { ok: false; code: BrowserRenderError; retryAt: number };
export class RenderMenu {
  constructor(
    private budget: BrowserRunBudget,
    private renderer: BrowserRenderer,
    private validate: (url: URL) => Promise<boolean>,
  ) {}
  async execute(accountID: string, url: URL, now: number): Promise<BrowserRunResult> {
    const start = performance.now();
    if (!(await this.validate(url))) return { ok: false, code: 'web-render-blocked' };
    // Count elapsed preflight before reserving; the lease starts when the provider can be called.
    now += Math.ceil(performance.now() - start);
    const reservation = await this.budget.reserve(accountID, now);
    if (!reservation.ok)
      return {
        ok: false,
        code: reservation.reason === 'cooldown' ? 'web-render-busy' : 'web-render-quota',
        retryAt: reservation.retryAt,
      };
    const result = await this.renderer.render(url);
    if (result.ok && result.usedMs !== undefined)
      await this.budget.settle(reservation.reservationId, result.usedMs);
    if (!result.ok && result.code === 'web-render-quota') {
      await this.budget.block(accountID, now);
      return { ...result, retryAt: (Math.floor(now / 86400000) + 1) * 86400000 };
    }
    if (!result.ok && result.code === 'web-render-busy')
      return { ...result, retryAt: now + 60_000 };
    return result;
  }
}
