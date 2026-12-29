import { languageAssets, languageSelector } from './language.js';
import { platformThemeLink, platformThemeButton } from './platform-theme.js';
import type { Database } from './d1.js';
import { readBody } from './read-body.js';
import {
  readTableLayout,
  saveTableLayout,
  type TableActor,
  type TableLayout,
} from './adapters/d1-table-layouts.js';
import { parseTableLayout } from './domain/table-layout.js';
import { escape } from './store-directory.js';
import { merchantNewPointUrl } from './delivery-paths.js';

function planMarkup(layout: TableLayout, slug: string): string {
  return `${languageAssets}${platformThemeLink}<section class="table-layout-panel" data-table-layout data-plan="${escape(JSON.stringify(layout))}">
    <header class="table-layout-heading">
      <div><h2 data-mesas="title">Gestión de mesas</h2><p data-mesas="intro">Organiza el plano y vincula las mesas a sus QR existentes.</p></div>
      <div class="table-layout-tools">${languageSelector}${platformThemeButton}<button type="button" class="table-layout-add" data-mesas-add data-mesas="add">Añadir mesa</button></div>
    </header>
    <div class="table-layout-grid">
      <div><div class="table-layout-floor"><div data-floor-area aria-label="Plano de mesas"></div></div>
      <p data-mesas="move">Arrastra las mesas o mueve la seleccionada con las flechas del teclado.</p></div>
      <section class="table-layout-inspector">
        <h3 data-mesas="detail">Mesa seleccionada</h3>
        <p data-table-empty data-mesas="select">Selecciona una mesa del plano.</p>
        <div data-table-fields hidden>
          <label><span data-mesas="number">Número</span><input data-table-number type="number" min="1" max="9999" step="1"></label>
          <label><span data-mesas="capacity">Capacidad</span><input data-table-capacity type="number" min="1" max="100" step="1"></label>
          <label><span data-mesas="qr">Punto de entrega / QR</span><select data-table-qr></select></label>
          <p data-table-qr-note></p>
          <button type="button" data-mesas-remove data-mesas="remove">Quitar del plano</button>
        </div>
        <p><a href="${merchantNewPointUrl(slug)}" data-mesas="newQr">Crear un punto de entrega / QR</a></p>
      </section>
    </div>
    <footer class="table-layout-footer">
      <button type="button" data-mesas-save data-mesas="save" disabled>Guardar plano</button>
      <span data-mesas-status role="status" aria-live="polite"></span>
    </footer>
    <p data-mesas="note">Quitar una mesa del plano no modifica su QR ni sus pedidos.</p>
  </section>`;
}

export async function merchantTableRoute(
  req: Request,
  db: Database,
  actor: TableActor,
  availability: boolean,
  respond: (body: BodyInit | null, status?: number, headers?: Record<string, string>) => Response,
  page: (body: string) => string,
): Promise<Response> {
  const noStore = { 'Cache-Control': 'no-store' };
  const json = (body: object, status: number) =>
    respond(JSON.stringify(body), status, {
      ...noStore,
      'Content-Type': 'application/json; charset=utf-8',
    });
  if (availability && req.method !== 'GET') return respond(null, 405, { Allow: 'GET' });
  if (req.method !== 'GET' && req.method !== 'POST')
    return respond(null, 405, { Allow: 'GET, POST' });
  if (
    req.method === 'POST' &&
    (req.headers.get('Origin') !== new URL(req.url).origin ||
      (req.headers.has('Sec-Fetch-Site') && req.headers.get('Sec-Fetch-Site') !== 'same-origin'))
  )
    return respond(null, 403, noStore);
  const layout = await readTableLayout(db, actor);
  if (!layout) return respond(null, 404, noStore);
  if (availability) return respond(null, 204, noStore);
  if (req.method === 'GET')
    return respond(page(planMarkup(layout, actor.slug)), 200, {
      ...noStore,
      'Content-Type': 'text/html; charset=utf-8',
      'Referrer-Policy': 'same-origin',
    });
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers.get('Content-Type') || ''))
    return json({ error: 'body' }, 415);
  const body = await readBody(req, 48000);
  if (typeof body === 'number') return json({ error: 'body' }, body);
  let input: unknown;
  try {
    input = JSON.parse(await body.text());
  } catch {
    return json({ error: 'body' }, 400);
  }
  const update = parseTableLayout(input);
  if (!update) return json({ error: 'invalid' }, 422);
  if (update.revision !== layout.revision) return json({ error: 'conflict' }, 409);
  const active = new Set(layout.points.map((point) => point.id));
  if (update.tables.some((table) => table.pointId !== null && !active.has(table.pointId)))
    return json({ error: 'qr' }, 422);
  const revision = await saveTableLayout(db, actor, update);
  if (revision === null) return json({ error: 'conflict' }, 409);
  return json({ revision }, 200);
}

export const mesasCss = `
.table-layout-panel{max-width:76rem;margin:0 auto;padding:clamp(.65rem,2vw,1.4rem);color:var(--ink,#172321);background:var(--surface,#fff);border:1px solid var(--line,#d5ddd6);border-radius:16px}
.table-layout-panel [hidden]{display:none!important}.table-layout-panel h2,.table-layout-panel h3{margin:.2rem 0}.table-layout-panel p{margin:.45rem 0;font-size:.88rem;line-height:1.45}
.table-layout-heading,.table-layout-footer{display:flex;align-items:center;justify-content:space-between;gap:.75rem;flex-wrap:wrap;margin-bottom:1rem}
.table-layout-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(13rem,18rem);gap:1rem}
.table-layout-floor{height:clamp(290px,49vw,480px);position:relative;background:var(--soft,#edf3ef);border:1px solid var(--line,#d5ddd6);border-radius:13px;background-image:radial-gradient(var(--line,#d5ddd6) 1px,transparent 1px);background-size:18px 18px;overflow:hidden}
.table-layout-floor [data-floor-area]{position:absolute;inset:8px 76px 76px 8px}
.table-layout-floor button{position:absolute;width:68px;height:68px;min-width:0;margin:0;padding:3px;display:grid;place-content:center;gap:3px;text-align:center;overflow:hidden;touch-action:none;cursor:grab;color:#173b32;background:#e8f5ed;border:2px solid #38845f;border-radius:20px;box-shadow:0 2px 6px #0002;font-weight:700}
.table-layout-floor button[aria-pressed=true]{color:white;background:#155a48;outline:2px solid #e6a824;outline-offset:2px;z-index:1}
.table-layout-floor button:active{cursor:grabbing}.table-layout-floor button small{font-size:.68rem;line-height:1.25}.table-layout-floor button>span{display:block;max-width:60px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.table-layout-floor button[data-linked=false]{border-style:dashed}
.table-layout-panel button:focus-visible,.table-layout-panel a:focus-visible,.table-layout-panel input:focus-visible,.table-layout-panel select:focus-visible{outline:2px solid #d39212;outline-offset:2px}
.table-layout-inspector{border:1px solid var(--line,#d5ddd6);border-radius:12px;padding:1rem;overflow-wrap:anywhere}
.table-layout-inspector label{display:grid;gap:.3rem;margin:.75rem 0;font-size:.88rem}
.table-layout-inspector input,.table-layout-inspector select{box-sizing:border-box;width:100%;margin:0;min-height:44px;background:var(--surface,#fff);color:var(--ink,#172321);border:1px solid var(--line,#a4b7aa);border-radius:8px;padding:.5rem}
.table-layout-panel button:not([data-table-id]):not([data-platform-theme-toggle]){min-height:44px;padding:.55rem .85rem;border:1px solid var(--line,#9ab0a5);border-radius:9px;color:var(--ink,#172321);background:var(--surface,#fff);cursor:pointer}
.table-layout-panel button[data-mesas-add],.table-layout-panel button[data-mesas-save]{color:#fff;background:#155a48;border-color:#155a48}
.table-layout-panel button[data-mesas-remove]{color:#a72935;background:#fff0ee;border-color:#d79798}.table-layout-panel button:disabled{opacity:.55;cursor:default}
.table-layout-panel a{color:inherit;text-decoration:underline}.table-layout-footer{justify-content:flex-start;margin:1rem 0 0}.table-layout-footer span{font-size:.9rem}
html[data-platform-theme=night] .table-layout-panel,.noctiva-ui:not(.light) .table-layout-panel,.commerce-ui:not(.light) .table-layout-panel{--surface:#222c29;--soft:#182220;--ink:#f3f8f6;--line:#485d57}
html[data-platform-theme=day] .table-layout-panel{--surface:#fff;--soft:#edf3ef;--ink:#172321;--line:#d5ddd6}.table-layout-tools{display:flex;align-items:center;gap:.45rem;flex-wrap:wrap}
@media(max-width:720px){.table-layout-grid{grid-template-columns:minmax(0,1fr)}.table-layout-floor{height:320px}.table-layout-panel{margin-inline:0}.table-layout-inspector{padding:.75rem}}
`;
