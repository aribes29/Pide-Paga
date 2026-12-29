import { demoMenu, sampleCategories, menuCopies, menuText, menuVariants } from './demo-menu.js';
import { menuStyleCss } from './menu-style.js';
import { templateList } from './store-list.js';
import type { MerchantTemplateCard } from './merchant-listing.js';
import { designRequestScript } from './design-request-browser.js';
import { elementEditorScript } from './design-elements-editor.js';
import { designElementsCss } from './design-elements-view.js';
import { languageAssets, languageSelector, chooseLanguage } from './language.js';
import { translations } from './language-dictionary.js';
import { extraTranslations } from './language-extra-dictionary.js';
import { platformThemeButton, platformThemeLink } from './platform-theme.js';
import type { Database } from './d1.js';
import { readBody } from './read-body.js';
import {
  designForTemplate,
  designForStore,
  initializeExistingDesign,
  existingDesignPreview,
  saveDesign,
  type DesignRow,
} from './adapters/d1-store-design.js';
import {
  designBlocks,
  layoutCss,
  readDesign,
  templateId,
  templateIds,
  validateDesign,
  type DesignTemplateId,
} from './domain/store-design.js';
import { commerceCover, commerceHeader } from './commerce-frame.js';
import { categoryProfile, motifProfile, templateStructureCss } from './store-template.js';
import { customerCss } from './customer-style.js';
import { templatePaletteCss } from './imported-store-style.js';
const esc = (x: string) =>
  x.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
export const designLibraryPath = '/mis-tiendas/plantillas';
export const storeDesignPath = /^\/tiendas\/([a-z0-9]+(?:-[a-z0-9]+)*)\/diseno$/;
export const masterDesignPath = /^\/mis-tiendas\/plantillas\/([a-z0-9]+)$/;
export const designAsset = '/editor-plantillas.js';
export const designEditorCss = '/editor-plantillas.css';
type Reply = (body: BodyInit | null, status?: number, extra?: Record<string, string>) => Response;
const labels: Record<DesignTemplateId, string> = {
  noctiva: 'NOCTIVA · Heladerías y fermentos',
  brasa: 'Brasa & Barrio · Hamburgueserías',
  cocktail: 'Bar / coctelería',
  cafe: 'Cafeterías',
  restaurant: 'Restaurante V1',
  restaurantv2: 'Restaurante V2',
  pastry: 'Pastelerías',
  general: 'General',
};
const categories: Record<DesignTemplateId, string> = {
  noctiva: 'Heladerías',
  brasa: 'Hamburgueserías',
  cocktail: 'Bar / coctelería',
  cafe: 'Cafeterías',
  restaurant: 'Restaurantes',
  restaurantv2: 'Restaurantes',
  pastry: 'Pastelerías',
  general: 'Otros comercios',
};
const tr = (value: string) => `<span data-i18n="${esc(value)}">${esc(value)}</span>`;
const html = { 'Content-Type': 'text/html; charset=utf-8' };
const page = (title: string, body: string) =>
  `<!doctype html><html lang="es" class="platform-skin"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title data-i18n="${esc(title)} · Pide-Paga">${esc(title)} · Pide-Paga</title>${languageAssets}${platformThemeLink}<link rel="stylesheet" href="/comercio-productos.css"><link rel="stylesheet" href="/carta-cliente.css"><link rel="stylesheet" href="${designEditorCss}"><script type="module" src="${designAsset}"></script><main class="design-editor"><header class="design-preferences">${languageSelector}${platformThemeButton}</header>${body}</main></html>`;
export async function designLibrary(db: Database, reply: Reply) {
  const rows = await db
    .prepare('SELECT id,version FROM design_templates ORDER BY id')
    .bind()
    .all<{ id: DesignTemplateId; version: number }>();
  const templateCards: Record<DesignTemplateId, Omit<MerchantTemplateCard, 'id' | 'version'>> = {
    brasa: { name: 'Brasa & Barrio', category: 'Hamburgueserías', motif: 'burger' },
    cafe: { name: 'Cafeterías', category: 'Cafeterías', motif: 'coffee' },
    cocktail: { name: 'Bar / coctelería', category: 'Bar / coctelería', motif: 'cocktail' },
    general: { name: 'General', category: 'Otros comercios', motif: 'grid' },
    noctiva: { name: 'NOCTIVA', category: 'Heladerías y fermentos', motif: 'ice' },
    pastry: { name: 'Pastelerías', category: 'Pastelerías', motif: 'cake' },
    restaurant: { name: 'Restaurante V1', category: 'Restaurantes', motif: 'shop' },
    restaurantv2: { name: 'Restaurante V2', category: 'Restaurantes', motif: 'shop' },
  };
  return reply(
    templateList(
      rows.results
        .filter((r) => templateId(r.id))
        .map((r) => ({ id: r.id, version: r.version, ...templateCards[r.id] })),
    ),
    200,
    html,
  );
}
function editor(
  row: DesignRow,
  name: string,
  endpoint: string,
  master: boolean,
  message = '',
  recovery?: string,
) {
  const layout = readDesign(row.draft_json);
  const motif =
    motifProfile(row.template_id, categories[row.template_id]) ??
    categoryProfile(categories[row.template_id]);
  const coverName = master ? name.split(' · ')[0] : name;
  const cover = commerceCover(
    coverName,
    motif?.label ?? 'PIDE-PAGA',
    true,
    undefined,
    layout.subtitle || 'Vista previa del comercio',
    motif?.key,
  );
  const data = esc(JSON.stringify(layout));
  const demo = layout.menuStyle ? demoMenu(row.template_id, layout.menuStyle) : '';
  const menuControls =
    demo && layout.menuStyle
      ? `<label>${menuText(menuCopies.palette)} <select data-menu-palette-control>${(['sage', 'olive', 'woodland'] as const).map((value) => `<option value="${value}" data-i18n-variants="${esc(JSON.stringify(menuVariants(menuCopies[value])))}"${layout.menuStyle?.palette === value ? ' selected' : ''}>${esc(menuCopies[value][0])}</option>`).join('')}</select></label>${master ? `<label>${menuText(menuCopies.category)} <textarea data-menu-categories rows="3" maxlength="488">${esc((layout.menuStyle.categories ?? sampleCategories(row.template_id)).join('\n'))}</textarea></label>` : ''}`
      : '';
  const previewCover = cover.replace(
    '<p class="store-subtitle">Vista previa del comercio</p>',
    layout.subtitle
      ? '<p class="store-subtitle">Vista previa del comercio</p>'
      : '<p class="store-subtitle" data-i18n="Vista previa del comercio">Vista previa del comercio</p>',
  );
  const previewHeader = commerceHeader('cliente', '/comprar', false, previewCover)
    .replace(
      languageSelector,
      languageSelector.replace(
        '<select data-language-picker',
        '<select disabled tabindex="-1" data-language-picker',
      ),
    )
    .replace(
      '<h1 class="client-shop-name">' + esc(coverName) + '</h1>',
      master
        ? '<h1 class="client-shop-name" data-i18n="' +
            esc(coverName) +
            '">' +
            esc(coverName) +
            '</h1>'
        : '<h1 class="client-shop-name">' + esc(coverName) + '</h1>',
    );
  return page(
    'Editor de diseño',
    `<a href="${master ? '/mis-tiendas?vista=plantillas' : '/tiendas/' + endpoint.split('/')[2]}">← ${tr('Volver')}</a><h1>${master ? tr(name) : esc(name)}</h1><p>${tr('Plantilla')} ${tr(labels[row.template_id])} · ${tr('versión')} ${row.template_version}</p>
  ${recovery ? `<details><summary><span data-design-copy="Copia de cambios sin guardar">Copia de cambios sin guardar</span></summary><p><span data-design-copy="El diseño actual no se ha sobrescrito. Descarga o copia tus cambios antes de revisarlo.">El diseño actual no se ha sobrescrito. Descarga o copia tus cambios antes de revisarlo.</span></p><label><span data-design-copy="Copia recuperable del diseño">Copia recuperable del diseño</span><textarea readonly rows="6" data-recovery-layout>${esc(recovery)}</textarea></label><button type="button" data-download-recovery><span data-design-copy="Descargar copia JSON">Descargar copia JSON</span></button></details>` : ''}<form method="post" action="${esc(endpoint)}" data-design-form><input type="hidden" name="revision" value="${row.draft_revision}"><input type="hidden" name="layout" value="${data}">
  <div class="editor-toolbar">${master ? `<a class="action-link" href="/mis-tiendas/nueva/importar?plantilla=${row.template_id}">${tr('Usar plantilla')}</a>` : ''}<button type="button" data-pin aria-pressed="true" aria-label="Desanclar diseño" data-i18n-aria-label="Desanclar diseño"><span data-pin-icon aria-hidden="true">📌</span> ${tr('Desanclar')}</button><button type="button" data-toolbox-toggle disabled aria-expanded="false" aria-controls="design-toolbox">🛠 ${tr('Herramientas')}</button><label>${tr('Vista')} <select data-viewport><option value="desktop" data-i18n="Escritorio">Escritorio</option><option value="mobile" data-i18n="Móvil">Móvil</option></select></label><button name="action" value="draft">${tr('Guardar borrador')}</button><button name="action" value="publish">${tr('Publicar diseño')}</button></div><p class="pin-edit-hint">${menuText(menuCopies.pin)}</p>
  <section id="design-toolbox" class="design-toolbox" data-toolbox hidden><h2>${tr('Herramientas')}</h2><p>${tr('Añade elementos y arrástralos. Redimensiona desde las esquinas.')}</p><div class="element-tools">
<button type="button" data-add-element="button">${tr('Botón')}</button><button type="button" data-add-element="text">${tr('Texto')}</button><button type="button" data-add-element="input">${tr('Campo de entrada')}</button><button type="button" data-add-element="image">${tr('Imagen')}</button><button type="button" data-add-element="select">${tr('Desplegable')}</button><button type="button" data-add-element="checkbox">${tr('Casilla de verificación')}</button><button type="button" data-add-element="radio">${tr('Selección única')}</button><button type="button" data-add-element="date">${tr('Fecha')}</button><button type="button" data-element-duplicate disabled>${tr('Duplicar elemento')}</button><button type="button" data-element-undo disabled>↶ ${tr('Deshacer')}</button></div><div class="element-tools"><label>${tr('Elemento')} <select data-element-select></select></label><label>${tr('Etiqueta')} <input data-element-label maxlength="120" disabled></label><button type="button" data-custom-layer="-1">${tr('Enviar atrás')}</button><button type="button" data-custom-layer="1">${tr('Traer delante')}</button></div><div class="element-tools"><label><input type="checkbox" data-design-guides checked> ${tr('Guías de alineación')}</label><label><input type="checkbox" data-design-snap> ${tr('Ajustar a guías')}</label></div><div class="element-tools" data-placement-tools hidden><button type="button" data-place-element>${tr('Colocar elemento')}</button><button type="button" data-cancel-placement>${tr('Cancelar colocación')}</button></div><p role="status" data-toolbox-status></p><p role="status" data-overlap-status></p><small>${tr('Controles de muestra: no guardan ni envían datos.')}</small><small>${tr('Los botones sin acción y las imágenes sin archivo son marcadores de posición.')}</small></section>
  <p role="status" data-editor-status data-i18n="${esc(message || 'Borrador editable. Publicar aplica el diseño. Los datos de la vista son ficticios.')}">${esc(message || 'Borrador editable. Publicar aplica el diseño. Los datos de la vista son ficticios.')}</p>
  <fieldset data-edit-controls disabled><legend>${tr('Editar bloque')}</legend><label>${tr('Bloque')} <select data-block>${designBlocks.map((key, i) => `<option value="${key}" data-i18n="${['Cabecera', 'Categorías', 'Catálogo'][i]}">${['Cabecera', 'Categorías', 'Catálogo'][i]}</option>`).join('')}</select></label><button type="button" data-move="left" aria-label="Mover a la izquierda" data-i18n-aria-label="Mover a la izquierda">←</button><button type="button" data-move="right" aria-label="Mover a la derecha" data-i18n-aria-label="Mover a la derecha">→</button><button type="button" data-move="up" aria-label="Mover arriba" data-i18n-aria-label="Mover arriba">↑</button><button type="button" data-move="down" aria-label="Mover abajo" data-i18n-aria-label="Mover abajo">↓</button><button type="button" data-layer="-1">${tr('Enviar atrás')}</button><button type="button" data-layer="1">${tr('Traer delante')}</button><button type="button" data-reset>${tr('Restablecer posición')}</button>
  <label>${tr('Subtítulo')} <input data-subtitle maxlength="160" value="${esc(layout.subtitle)}"></label><label>${tr('Título del catálogo')} <input data-catalog-title maxlength="80" value="${esc(layout.catalogTitle)}"></label>${menuControls}</fieldset>
  <div class="editor-preview store-designed commerce-ui imported-shop template-${row.template_id}${demo ? ' menu-style-v1' : ''}"${demo ? ` data-menu-palette="${layout.menuStyle?.palette}"` : ''} data-layout-canvas data-motif="${row.template_id}">${previewHeader}<div class="client-shell">${demo ? demo.replace('<h2 data-preview-title data-i18n="La carta">La carta</h2>', `<h2 data-preview-title${layout.catalogTitle ? '' : ' data-i18n="La carta"'}>${esc(layout.catalogTitle || 'La carta')}</h2>`) : `<div class="client-layout"><aside class="client-catalog-sidebar"><header class="client-section-head"><h2 data-preview-title${layout.catalogTitle ? '' : ' data-i18n="La carta"'}>${esc(layout.catalogTitle || 'La carta')}</h2></header><nav class="client-categories"><a>${tr('Todas')}</a><a>${tr('Ejemplo')}</a></nav></aside><section aria-label="Catálogo" data-i18n-aria-label="Catálogo"><ul class="catalog-grid"><li><div class="catalog-no-photo"></div><span class="catalog-caption"><strong>${tr('Producto de ejemplo')}</strong><span>4,50 €</span></span><div class="client-quick"><button type="button" disabled>${tr('Añadir al pedido')}</button></div></li><li><div class="catalog-no-photo"></div><span class="catalog-caption"><strong>${tr('Segundo producto')}</strong><span>5,50 €</span></span></li></ul></section></div>`}</div></div>
  <dialog class="design-request-dialog" data-improvement-dialog aria-labelledby="design-request-title"><h2 id="design-request-title">${tr('Solicitar mejora de elemento')}</h2><p data-improvement-element></p><label>${tr('Describe qué debe hacer este elemento.')}<textarea maxlength="2000" rows="5" data-improvement-text></textarea></label><p>${tr('Se conserva solo el texto confirmado. El audio se procesa temporalmente y se elimina.')}</p><label><input type="checkbox" data-voice-consent> ${tr('Autorizo enviar el audio a Cloudflare para transcribirlo.')}</label><div class="element-tools"><button type="button" data-voice-record disabled>🎙 ${tr('Grabar voz')}</button><button type="button" data-voice-stop disabled>${tr('Detener grabación')}</button><button type="button" data-voice-transcribe disabled>${tr('Transcribir voz')}</button></div><p role="status" data-improvement-status></p><div class="element-tools"><button type="button" data-improvement-send>${tr('Enviar solicitud')}</button><button type="button" data-improvement-close>${tr('Cerrar')}</button></div></dialog>
  </form>`,
  );
}
export async function designEndpoint(
  req: Request,
  db: Database,
  reply: Reply,
  target: { kind: 'store'; slug: string; name: string } | { kind: 'master'; id: DesignTemplateId },
  path: string,
  token: string,
  now: number,
) {
  const master = target.kind === 'master';
  const read = () => (master ? designForTemplate(db, target.id) : designForStore(db, target.slug));
  let row = await read();
  // Only an explicit edit POST initializes an old shop; GET renders neutral defaults first.
  if (!row && !master) row = await existingDesignPreview(db, target.slug);
  if (!row) return reply(null, 404);
  const name = master ? labels[target.id] : target.name;
  if (req.method === 'GET') return reply(editor(row, name, path, master), 200, html);
  if (req.method !== 'POST') return reply(null, 405, { Allow: 'GET, POST' });
  const body = await readBody(req, 48000);
  if (typeof body === 'number') return reply(null, body);
  const params = new URLSearchParams(await body.text());
  if (['revision', 'layout', 'action'].some((k) => params.getAll(k).length !== 1))
    return reply(null, 422);
  const revision = Number(params.get('revision')),
    action = params.get('action');
  let layout;
  try {
    layout = validateDesign(JSON.parse(params.get('layout') ?? ''));
  } catch {
    return reply(null, 422);
  }
  if (
    !Number.isSafeInteger(revision) ||
    revision < 1 ||
    !layout ||
    (action !== 'draft' && action !== 'publish')
  )
    return reply(null, 422);
  if (!master && !(await initializeExistingDesign(db, target.slug, token, now)))
    return reply(null, 403);
  if (!(await saveDesign(db, target, revision, layout, action === 'publish', token, now)))
    return reply(
      editor(
        (await read())!,
        name,
        path,
        master,
        'El diseño cambió en otro dispositivo. Revisa la versión actual antes de volver a guardar.',
        JSON.stringify(layout),
      ),
      409,
      html,
    );
  return reply(
    editor(
      (await read())!,
      name,
      path,
      master,
      action === 'publish' ? 'Diseño publicado.' : 'Borrador guardado.',
    ),
    200,
    html,
  );
}
const previewPalettes = templateIds
  .map((id) => {
    const p = motifProfile(id, categories[id]) ?? categoryProfile(categories[id]);
    return templatePaletteCss(p?.color ?? '#21594B', p?.background ?? '#EAF3ED', p?.radius ?? 14)
      .replaceAll('.commerce-ui.imported-shop', '.commerce-ui.imported-shop.template-' + id)
      .replaceAll(
        '.merchant-category-shop',
        '.editor-preview[data-motif="' + id + '"] .merchant-category-shop',
      );
  })
  .join('');
export const designEditorStyles =
  customerCss +
  previewPalettes +
  templateStructureCss +
  designElementsCss +
  `
.design-editor{max-width:1180px;margin:auto;padding:16px;font:16px system-ui;color:var(--platform-page-ink,#222);background:var(--platform-background,#fff)}.design-preferences{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap}.design-editor button,.design-editor select,.design-editor input{font:inherit;padding:8px;min-height:44px}.editor-toolbar,[data-edit-controls]{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:12px 0}.editor-preview{border:2px solid #ccc;position:relative;overflow:hidden;margin:auto;min-height:580px}.editor-preview.mobile{max-width:390px}.editor-preview{--surface:#fffdf8;--ink:#202a24;--muted:#526157;--line:#dcded4;--shadow:0 12px 30px #23352812;--gap:clamp(14px,4vw,36px);background:var(--bg);color:var(--ink)}.editor-preview.unlocked [data-drag]{outline:2px dashed #008578;cursor:grab;touch-action:none}.editor-preview.unlocked [data-selected]{outline:3px solid #b05d36}.editor-preview .client-layout{display:grid;grid-template-columns: minmax(100px,174px) 1fr}.editor-preview.mobile .client-layout{grid-template-columns:100px 1fr}.editor-preview.mobile .catalog-grid{grid-template-columns:1fr}.editor-preview .client-top{pointer-events:none}.editor-preview.unlocked .client-top .store-identity{pointer-events:auto}.template-library li{margin:12px;padding:8px}.editor-preview .client-hero .store-identity{position:relative}.editor-preview .client-catalog-sidebar{position:relative;top:auto}.editor-preview .client-layout>section{position:relative}

main.design-editor{width:min(1440px,100%);max-width:1440px;box-sizing:border-box}
.design-editor [data-design-form]{width:100%;max-width:none;box-sizing:border-box;padding:12px}
.design-editor [data-edit-controls]:disabled{display:none}
@media(min-width:1000px){
 .design-editor [data-design-form]{display:grid;grid-template-columns:minmax(0,1fr) minmax(280px,320px);grid-template-areas:"toolbar toolbar" "status status" "canvas toolbox" "canvas controls";grid-template-rows:auto auto auto 1fr;column-gap:16px;align-items:start}
 .design-editor .editor-toolbar{grid-area:toolbar;margin:0}
 .design-editor [data-editor-status]{grid-area:status;margin:5px 0 12px}
 .design-editor .editor-preview{grid-area:canvas;width:100%;margin:0 auto}
 .design-editor .design-toolbox{grid-area:toolbox;margin:0 0 10px}
 .design-editor [data-edit-controls]{grid-area:controls;margin:0;min-width:0}
 .design-editor [data-edit-controls] label,.design-toolbox label{min-width:0;width:100%}
 .design-toolbox label input,.design-toolbox label select,.design-editor [data-edit-controls] label input{width:100%;box-sizing:border-box}
}
.design-toolbox{border:1px solid currentColor;border-radius:12px;padding:12px;margin:12px 0}.design-toolbox h2{margin:0 0 6px;font-size:1.15rem}.element-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:8px 0}.element-tools input,.element-tools select{max-width:100%}.design-toolbox[hidden]{display:none}
.editor-preview.unlocked .custom-design-element{pointer-events:auto;cursor:grab;outline:2px dashed #008578;touch-action:none}.editor-preview.unlocked .custom-design-element>button:disabled{opacity:1}.editor-preview.unlocked .custom-design-element>*:not(.element-handle):not(.element-trash):not(.element-request){pointer-events:none}.editor-preview.unlocked .custom-design-element[data-custom-selected]{outline:3px solid #b05d36}.editor-preview .element-handle,.editor-preview .element-trash,.editor-preview .element-request{display:none;position:absolute;z-index:1;min-width:0;min-height:0;padding:0;line-height:1}.editor-preview.unlocked [data-custom-selected] .element-handle,.editor-preview.unlocked [data-custom-selected] .element-trash,.editor-preview.unlocked [data-custom-selected] .element-request{display:block}.editor-preview .element-handle{width:18px;height:18px;border:2px solid white;background:#008578;border-radius:4px;touch-action:none}.element-handle.nw{top:-8px;left:-8px;cursor:nwse-resize}.element-handle.ne{top:-8px;right:-8px;cursor:nesw-resize}.element-handle.sw{bottom:-8px;left:-8px;cursor:nesw-resize}.element-handle.se{bottom:-8px;right:-8px;cursor:nwse-resize}.editor-preview .element-trash{right:12px;top:3px;width:32px;height:32px;background:#fff;color:#8b2030;border:1px solid currentColor;border-radius:7px}.editor-preview .custom-design-element>button:not(.element-handle):not(.element-trash),.editor-preview .custom-design-element>input{min-height:0;padding:6px}
.editor-preview .element-request{right:50px;top:3px;width:32px;height:32px;background:#fff;color:#21594b;border:1px solid currentColor;border-radius:7px}
.editor-preview .custom-design-element>select,.editor-preview .custom-design-element input[type=checkbox],.editor-preview .custom-design-element input[type=radio]{min-height:0;padding:4px}
.editor-preview .custom-design-layer [data-design-ghost]{position:absolute;display:grid;place-items:center;pointer-events:none;border:2px dashed #008578;background:#00857833;box-sizing:border-box;z-index:26;color:var(--ink);font-weight:bold}
.editor-preview .custom-design-layer [data-design-guide]{position:absolute;pointer-events:none;z-index:27;background:#008578}
.editor-preview .custom-design-layer [data-design-guide=x]{width:1px;top:0;bottom:0}
.editor-preview .custom-design-layer [data-design-guide=y]{height:1px;left:0;right:0}
.editor-preview [data-custom-overlap]{outline-color:#b05d36}
[data-placement-tools][hidden]{display:none}
.design-toolbox input[type=checkbox]{min-height:auto;width:auto}
.design-request-dialog{box-sizing:border-box;max-width:min(580px,calc(100vw - 24px));width:100%;border:1px solid currentColor;border-radius:16px;padding:20px;background:var(--platform-surface,#fff);color:var(--platform-text,#222)}.design-request-dialog::backdrop{background:#0008}.design-request-dialog textarea{display:block;width:100%;box-sizing:border-box;resize:vertical;font:inherit;padding:8px}.design-request-dialog input[type=checkbox]{min-height:0;width:auto}.design-request-dialog label:has(input[type=checkbox]){display:flex;align-items:flex-start;gap:8px}.design-request-dialog p{overflow-wrap:anywhere}
.pin-edit-hint{margin:4px 0 12px;font-size:.9rem}.design-editor [data-menu-categories]{display:block;width:min(280px,100%);font:inherit;padding:8px;resize:vertical}
` +
  menuStyleCss;
const designNavCopies = {
  'Copia de cambios sin guardar': {
    es: 'Copia de cambios sin guardar',
    ca: 'Còpia de canvis sense desar',
    en: 'Copy of unsaved changes',
    fr: 'Copie des modifications non enregistrées',
    de: 'Kopie ungespeicherter Änderungen',
    nl: 'Kopie van niet-opgeslagen wijzigingen',
  },
  'El diseño actual no se ha sobrescrito. Descarga o copia tus cambios antes de revisarlo.': {
    es: 'El diseño actual no se ha sobrescrito. Descarga o copia tus cambios antes de revisarlo.',
    ca: 'El disseny actual no s’ha sobreescrit. Descarrega o copia els canvis abans de revisar-lo.',
    en: 'The current design was not overwritten. Download or copy your changes before reviewing it.',
    fr: 'Le design actuel n’a pas été écrasé. Téléchargez ou copiez vos modifications avant de le revoir.',
    de: 'Das aktuelle Design wurde nicht überschrieben. Laden Sie Ihre Änderungen herunter oder kopieren Sie sie vor der Prüfung.',
    nl: 'Het huidige ontwerp is niet overschreven. Download of kopieer je wijzigingen voordat je het bekijkt.',
  },
  'Copia recuperable del diseño': {
    es: 'Copia recuperable del diseño',
    ca: 'Còpia recuperable del disseny',
    en: 'Recoverable design copy',
    fr: 'Copie récupérable du design',
    de: 'Wiederherstellbare Designkopie',
    nl: 'Herstelbare ontwerpkopie',
  },
  'Descargar copia JSON': {
    es: 'Descargar copia JSON',
    ca: 'Descarrega una còpia JSON',
    en: 'Download JSON copy',
    fr: 'Télécharger la copie JSON',
    de: 'JSON-Kopie herunterladen',
    nl: 'JSON-kopie downloaden',
  },
  Diseño: { ...translations.Diseño, ...extraTranslations.Diseño },
  Plantillas: { ...translations.Plantillas, ...extraTranslations.Plantillas },
};
export const designEditorScript = String.raw`
const designNavigationCopies=${JSON.stringify(designNavCopies)};
const designLanguage=${chooseLanguage.toString()};
function translateDesignNavigation(){
 let preference;try{preference=localStorage.getItem('pide-paga:idioma');}catch{}
 const lang=designLanguage(navigator.languages||[navigator.language],preference);
 for(const node of document.querySelectorAll('[data-design-copy],[data-design-aria],[data-design-title]')){
   const copy=key=>designNavigationCopies[key]?.[lang]??key;
   if(node.hasAttribute('data-design-copy'))node.textContent=copy(node.getAttribute('data-design-copy'));
   for(const [marker,attr] of [['data-design-aria','aria-label'],['data-design-title','title']])if(node.hasAttribute(marker))node.setAttribute(attr,copy(node.getAttribute(marker)));
 }
}
translateDesignNavigation();
document.addEventListener('pide-paga:language-changed',translateDesignNavigation);
document.addEventListener('pide-paga:workspace-changed',translateDesignNavigation);

const form=document.querySelector('[data-design-form]');
if(form){
const field=form.elements.layout, canvas=form.querySelector('[data-layout-canvas]'), pin=form.querySelector('[data-pin]'), controls=form.querySelector('[data-edit-controls]'), block=form.querySelector('[data-block]'), viewport=form.querySelector('[data-viewport]'), status=form.querySelector('[data-editor-status]');
const recoveryDownload=document.querySelector('[data-download-recovery]');
if(recoveryDownload)recoveryDownload.onclick=()=>{
 const recovery=document.querySelector('[data-recovery-layout]');
 if(!recovery)return;
 const url=URL.createObjectURL(new Blob([recovery.value],{type:'application/json'}));
 const link=document.createElement('a');link.href=url;link.download='pide-paga-diseno-recuperacion.json';link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
};
const layout=JSON.parse(field.value), nodes={identity:canvas.querySelector('.store-identity'),categories:canvas.querySelector('.client-catalog-sidebar'),catalog:canvas.querySelector('.client-layout>section')};
const neutral=()=>({x:0,y:0,layer:1});
let unlocked=false, drag=null;
function offset(){return (layout.blocks[block.value]??={desktop:neutral(),mobile:neutral()})[viewport.value]}
function paintCopy(node,source){if(node.getAttribute('data-i18n')===source)return;node.setAttribute('data-i18n',source);node.textContent=source;document.dispatchEvent(new Event('pide-paga:workspace-changed'));}
function repaint(initial=false){
canvas.classList.toggle('mobile',viewport.value==='mobile');
for(const [id,node] of Object.entries(nodes)){const o=layout.blocks[id]?.[viewport.value]??neutral();node.style.transform='translate('+o.x+'%,'+o.y+'px)';node.style.zIndex=String(o.layer);node.toggleAttribute('data-selected',id===block.value);}
const rects=Object.values(nodes).map(n=>n.getBoundingClientRect());const overlap=rects.some((a,i)=>rects.slice(i+1).some(b=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top));
if(!initial)paintCopy(status,overlap?'Hay bloques superpuestos. Puedes seleccionar otro bloque y recolocarlo.':'Diseño en edición. Guarda el borrador o publica para aplicar.');
field.value=JSON.stringify(layout);
}
function change(dx,dy){const o=offset();o.x=Math.max(-40,Math.min(40,Math.round(o.x+dx)));o.y=Math.max(-200,Math.min(200,Math.round(o.y+dy)));repaint();}
for(const [id,node] of Object.entries(nodes)){node.dataset.drag=id;node.addEventListener('pointerdown',e=>{if(!unlocked)return;e.preventDefault();block.value=id;drag={x:e.clientX,y:e.clientY,node,width:Math.max(1,node.offsetWidth)};node.setPointerCapture(e.pointerId);repaint();});node.addEventListener('pointermove',e=>{if(!drag||drag.node!==node)return;const dx=(e.clientX-drag.x)*100/drag.width,dy=e.clientY-drag.y;if(Math.abs(dx)>=1||Math.abs(dy)>=1){change(dx,dy);drag.x=e.clientX;drag.y=e.clientY;}});for(const evt of ['pointerup','pointercancel'])node.addEventListener(evt,()=>{drag=null;});}
pin.onclick=()=>{unlocked=!unlocked;controls.disabled=!unlocked;canvas.classList.toggle('unlocked',unlocked);pin.setAttribute('aria-pressed',String(!unlocked));pin.setAttribute('data-i18n-aria-label',unlocked?'Fijar diseño':'Desanclar diseño');pin.querySelector('[data-pin-icon]').textContent=unlocked?'📍':'📌';paintCopy(pin.querySelector('[data-i18n]'),unlocked?'Fijar diseño':'Desanclar');};
viewport.onchange=block.onchange=()=>repaint();
for(const btn of controls.querySelectorAll('[data-move]'))btn.onclick=()=>{const d=btn.dataset.move;change(d==='left'?-2:d==='right'?2:0,d==='up'?-10:d==='down'?10:0);};
for(const btn of controls.querySelectorAll('[data-layer]'))btn.onclick=()=>{const o=offset();o.layer=Math.max(0,Math.min(8,o.layer+Number(btn.dataset.layer)));repaint();};
controls.querySelector('[data-reset]').onclick=()=>{layout.blocks[block.value]??={desktop:neutral(),mobile:neutral()};layout.blocks[block.value][viewport.value]=neutral();repaint();};
controls.querySelector('[data-subtitle]').oninput=e=>{layout.subtitle=e.target.value;let p=nodes.identity.querySelector('.store-subtitle');if(!p){p=document.createElement('p');p.className='store-subtitle';nodes.identity.append(p);}p.removeAttribute('data-i18n');p.textContent=layout.subtitle;repaint();};
controls.querySelector('[data-catalog-title]').oninput=e=>{layout.catalogTitle=e.target.value;const title=canvas.querySelector('[data-preview-title]');if(layout.catalogTitle){title.removeAttribute('data-i18n');title.textContent=layout.catalogTitle;}else paintCopy(title,'La carta');repaint();};
if(layout.menuStyle && canvas.querySelector('[data-demo-categories]')){
 const nav=canvas.querySelector('[data-demo-categories]'), search=canvas.querySelector('[data-demo-search]'), rows=[...canvas.querySelectorAll('[data-demo-product]')], empty=canvas.querySelector('[data-demo-empty]');
 const palette=controls.querySelector('[data-menu-palette-control]'), categoryInput=controls.querySelector('[data-menu-categories]');
 let chosen=-1;
 const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const filter=()=>{const q=normalize(search.value.trim());let count=0;for(const row of rows){const slot=Math.min(Number(row.dataset.demoProduct),nav.children.length-2);const visible=(chosen===-1||chosen===slot)&&(!q||normalize(row.textContent).includes(q));row.hidden=!visible;if(visible)count++;}empty.hidden=count!==0;};
 nav.addEventListener('click',e=>{const btn=e.target.closest('[data-demo-category]');if(!btn||unlocked)return;chosen=Number(btn.dataset.demoCategory);for(const n of nav.children){if(n===btn)n.setAttribute('aria-current','true');else n.removeAttribute('aria-current');}filter();});
 search.addEventListener('input',filter);
 search.addEventListener('keydown',e=>{if(e.key==='Enter')e.preventDefault();});
 document.addEventListener('pide-paga:language-changed',()=>setTimeout(filter,0));
 palette.onchange=()=>{layout.menuStyle.palette=palette.value;canvas.dataset.menuPalette=palette.value;repaint();};
 if(categoryInput)categoryInput.oninput=()=>{const labels=categoryInput.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);const ok=labels.length>=1&&labels.length<=8&&labels.every(x=>x.length<=60)&&new Set(labels.map(x=>x.toLowerCase())).size===labels.length;const messages=${JSON.stringify(menuVariants(menuCopies.categoryInvalid))};categoryInput.setCustomValidity(ok?'':(messages[document.documentElement.lang]||messages.es));if(!ok)return;
 layout.menuStyle.categories=labels;
 while(nav.children.length>1)nav.lastElementChild.remove();
 for(const [i,label] of labels.entries()){const btn=document.createElement('button');btn.type='button';btn.dataset.demoCategory=String(i);btn.textContent=label;nav.append(btn);}
 chosen=-1;nav.firstElementChild.setAttribute('aria-current','true');filter();repaint();};
}
canvas.querySelectorAll('a,button').forEach(n=>n.addEventListener('click',e=>e.preventDefault()));
repaint(true);
${elementEditorScript}
${designRequestScript}
}
`;
