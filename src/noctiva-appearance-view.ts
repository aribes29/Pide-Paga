import { themeColors, defaultAppearance } from './noctiva-theme-model.js';
import type { Appearance, ThemeColor } from './noctiva-theme-model.js';
import {
  appearanceLabel as label,
  appearanceLabelAttr as labelAttr,
} from './noctiva-appearance-labels.js';

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );
const shapes = [
  ['rounded', 'Redondeadas'],
  ['soft', 'Suaves'],
  ['square', 'Rectas'],
] as const;
const shapeOptions = shapes
  .map(([id, text]) => `<option value="${id}" ${labelAttr(text)}>${text}</option>`)
  .join('');
export const appearanceSummary = (a: Appearance) =>
  a.night.colors.bg === defaultAppearance().night.colors.bg
    ? 'Modo oscuro · Noche ciruela'
    : 'Modo oscuro · Personalizado';
const appearanceExampleLabel = label;
const stateColors = [
  'tab',
  'tabHover',
  'tabSelectedHover',
  'confirm',
  'confirmHover',
  'confirmPressed',
  'trash',
  'trashHover',
  'trashPressed',
] as const;
const sampleStates = (
  keys: readonly (typeof stateColors)[number][],
  names: readonly string[],
  label: string,
) =>
  keys
    .map(
      (key, i) =>
        `<span class="palette-demo-state"><span data-palette-sample="${key}">${label.startsWith('<svg') ? label : appearanceExampleLabel(label)}</span><small>${appearanceExampleLabel(names[i])}</small></span>`,
    )
    .join('');
const bin =
  '<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 6h18M9 6V3h6v3m4 0-1 14H6L5 6m5 4v6m4-6v6"/></svg>';
const paletteGroups = [
  [
    'Superficies',
    [
      ['bg', 'Fondo'],
      ['card', 'Ficha'],
      ['accent', 'Acento'],
    ],
    `<div class="palette-demo-surface">${label('Tienda')}<div>Yocool <b>6,50 €</b></div></div>`,
  ],
  [
    'Pestañas de navegación',
    [
      ['tab', 'Activa'],
      ['tabHover', 'Hover'],
      ['tabSelectedHover', 'Act. + hover'],
    ],
    sampleStates(
      ['tab', 'tabHover', 'tabSelectedHover'],
      ['Activa', 'Hover', 'Act. + hover'],
      'Pedidos',
    ),
  ],
  [
    'Botones de confirmación',
    [
      ['confirm', 'Normal'],
      ['confirmHover', 'Hover'],
      ['confirmPressed', 'Pulsado'],
    ],
    sampleStates(
      ['confirm', 'confirmHover', 'confirmPressed'],
      ['Normal', 'Hover', 'Presionado'],
      'Guardar',
    ),
  ],
  [
    'Botones de papelera',
    [
      ['trash', 'Normal'],
      ['trashHover', 'Hover'],
      ['trashPressed', 'Pulsado'],
    ],
    sampleStates(['trash', 'trashHover', 'trashPressed'], ['Normal', 'Hover', 'Presionado'], bin),
  ],
  [
    'Fondos del menú y del resumen',
    [
      ['navBg', 'Menú'],
      ['summaryBg', 'Resumen'],
    ],
    `<div class="palette-demo-nav">${label('Productos')} · ${label('Pedidos')}</div><div class="palette-demo-summary">${label('Resumen para el cliente')}</div>`,
  ],
  [
    'Textos',
    [
      ['text', 'Principal'],
      ['muted', 'Secundario'],
    ],
    '<div class="palette-demo-ink"><strong>Yocool PREMIUM</strong><small>Fermentos lácteos artesanos</small></div>',
  ],
  [
    'Campos y foco',
    [
      ['border', 'Borde'],
      ['focus', 'Foco'],
    ],
    `<div class="palette-demo-fields"><span ${labelAttr('Dirección')}>Dirección</span><span ${labelAttr('Localidad')}>Localidad</span></div>`,
  ],
  [
    'Avisos',
    [
      ['error', 'Error'],
      ['success', 'Éxito'],
    ],
    `<div class="palette-demo-notices"><span ${labelAttr('Revisa este campo')}>Revisa este campo</span><span ${labelAttr('Cambios guardados')}>Cambios guardados</span></div>`,
  ],
] as const satisfies readonly (readonly [
  string,
  readonly (readonly [ThemeColor, string])[],
  string,
])[];
const renderPalette = (saved: Appearance) =>
  paletteGroups
    .map(
      ([name, entries, preview]) =>
        `<fieldset class="appearance-color-group"><legend>${label(name)}</legend><div class="appearance-color-row"><div class="appearance-color-fields" data-color-count="${entries.length}">${entries
          .map(
            ([key, label]) => `<div class="appearance-color">
      <span class="appearance-color-title" title="${themeColors[key]}" ${labelAttr(label)}>${label}</span>
      <input type="color" aria-label="Elegir color: ${themeColors[key]}" data-palette-picker="${key}" value="${saved.night.colors[key]}">
      <input aria-label="${themeColors[key]}" data-palette-text="${key}" type="text" inputmode="text" maxlength="7" spellcheck="false" value="${saved.night.colors[key]}">
    </div>`,
          )
          .join(
            '',
          )}</div><div class="palette-demo" aria-label="${name}: ejemplos"><div class="palette-demo-content">${preview}</div></div></div></fieldset>`,
    )
    .join('');
// A smaller and wider layout sample respond to the same draft CSS variables as
// the detailed examples and the real customer summary in the settings sidebar.
const layoutExample = (
  kind: 'mobile' | 'desktop',
) => `<figure class="appearance-layout-example" data-appearance-viewport="${kind}">
  <figcaption>${label(kind === 'mobile' ? 'Móvil' : 'Escritorio')}</figcaption>
  <div class="appearance-layout-screen" aria-hidden="true">
    <strong>${label('Tienda')}</strong>
    <div class="appearance-layout-nav">${label('Productos')} · ${label('Pedidos')}</div>
    <div class="appearance-layout-products">${Array.from(
      { length: 2 },
      () => `<div class="appearance-layout-product">
      <span class="appearance-layout-photo"></span><span>${label('Producto de ejemplo')}</span>
      <span class="appearance-layout-price">6,50 €</span><span class="appearance-layout-button">${label('Comprar')}</span>
    </div>`,
    ).join('')}</div>
  </div>
</figure>`;

export function renderAppearance(saved: Appearance, revision: number) {
  return `<section class="appearance-editor" data-appearance-editor data-appearance-saved="${esc(JSON.stringify(saved))}" data-appearance-revision="${revision}">
    <section class="appearance-panel appearance-mode-panel" aria-labelledby="appearance-mode-title">
      <h3 id="appearance-mode-title">${label('Tema de la tienda')}</h3>
      <p>${label('Edita cada modo por separado. El selector superior cambia el modo del panel, no estos valores.')}</p>
      <div class="appearance-mode-controls" role="group" aria-labelledby="appearance-mode-title">
        <button type="button" aria-pressed="true" data-appearance-mode="night"><span class="appearance-mode-mini dark" aria-hidden="true"><span>☾</span><i></i><i></i><b></b></span>${label('Modo oscuro')}</button>
        <button type="button" aria-pressed="false" data-appearance-mode="day"><span class="appearance-mode-mini light" aria-hidden="true"><span>☀</span><i></i><i></i><b></b></span>${label('Modo claro')}</button>
      </div>
    </section>
    <section class="appearance-panel appearance-identity-panel">
      <h3>${label('Identidad visible')}</h3>
      <div class="appearance-identity"><label>${label('Nombre de la tienda')}<input data-appearance-identity="name" maxlength="64" value="${esc(saved.name)}"></label>
      <label>${label('Lema')}<input data-appearance-identity="tagline" maxlength="100" value="${esc(saved.tagline)}"></label></div>
    </section>
    <section class="appearance-panel appearance-preview-panel" aria-labelledby="appearance-preview-title">
      <h3 id="appearance-preview-title">${label('Vista previa en vivo')}</h3>
      <p>${label('Muestra ilustrativa de los colores y las formas del modo seleccionado. No es una ficha real ni publica cambios.')}</p>
      <div class="appearance-layout-examples">${layoutExample('mobile')}${layoutExample('desktop')}</div>
    </section>
    <section class="appearance-panel appearance-palette-panel">
      <h3>${label('Colores')}</h3>
      <p>${label('Paleta completa para el modo seleccionado. La vista previa se aplica a la tienda al guardar.')}</p>
      <div class="appearance-palette">
        <div class="appearance-colors">
          <div class="appearance-examples-heading"><h4>${label('Ejemplos')}</h4></div>
          ${renderPalette(saved)}
        </div>
      </div>
      <small>${label('El contraste se comprueba antes de guardar.')}</small>
      <p class="settings-error" data-theme-warning role="status" data-inline-only hidden></p>
      <label class="appearance-confirm-contrast" data-theme-confirm-label hidden><input type="checkbox" data-theme-confirm> ${label('Confirmo que quiero conservar este contraste.')}</label>
    </section>
    <section class="appearance-panel">
      <h3>${label('Formas')}</h3>
      <p>${label('Personaliza las esquinas de los botones y las tarjetas.')}</p>
      <div class="appearance-shapes">
        <label>${label('Forma de botones')} <select data-theme-value="buttons">${shapeOptions}</select></label>
        <label>${label('Forma de tarjetas')} <select data-theme-value="cards">${shapeOptions}</select></label>
        <label>${label('Color de la ficha')} <input type="color" data-palette-picker="card" value="${saved.night.colors.card}"></label>
      </div>
    </section>
    <section class="appearance-panel appearance-header-panel">
      <h3>${label('Imagen de cabecera')}</h3>
      <figure class="appearance-header-sample"><img alt="" data-appearance-image src="/tiendas/noctiva/noche.webp">
        <figcaption data-appearance-image-state>Imagen actual</figcaption><strong data-appearance-cover-name>${esc(saved.name)}</strong></figure>
      <div class="appearance-tools"><label class="appearance-file">${label('Cambiar imagen')}<input type="file" accept="image/jpeg,image/png,image/webp" data-appearance-file></label>
        <button type="button" data-appearance-builtin>${label('Usar imagen original')}</button>
        <button type="button" data-appearance-none>${label('Quitar imagen')}</button></div>
      <small>${label('Solo se muestra la imagen del modo seleccionado.')}</small>
      <div class="appearance-focal"><label>${label('Encuadre horizontal')} <input type="range" min="0" max="100" step="1" aria-describedby="appearance-focal-info" data-theme-value="x" value="${saved.night.x}"></label>
        <label>${label('Encuadre vertical')} <input type="range" min="0" max="100" step="1" data-theme-value="y" value="${saved.night.y}"></label></div>
      <small id="appearance-focal-info">${label('El encuadre horizontal se aprecia donde sobra imagen a los lados, como en la vista estrecha del resumen.')}</small>
    </section>
    <div class="appearance-panel appearance-discard-panel">
      <button type="button" data-appearance-discard>${label('Descartar cambios de apariencia')}</button>
      <small>${label('Recupera el último diseño guardado, no una plantilla distinta.')}</small>
      <p class="settings-error" data-appearance-error role="alert" data-inline-only hidden></p>
    </div>
  </section>`;
}

export const appearanceEditorCss = `
.appearance-editor{min-width:0;display:grid;gap:10px;color:#2b1d3a}
.appearance-panel{display:grid;min-width:0;gap:8px;padding:12px;border:1px solid #d6bda5;border-radius:12px;background:#fff8ee;color:#2b1d3a;overflow-wrap:anywhere}
.appearance-panel>p,.appearance-panel>small{font-size:.84rem;line-height:1.45;color:#584861}
.appearance-panel>h3{font-size:1.08rem}
.appearance-palette-panel{padding-inline:7px}
.appearance-mode-controls{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));align-items:stretch}
.appearance-mode-controls button{display:grid;gap:7px;min-width:0;text-align:center;align-content:space-between;font-size:.86rem;font-weight:650}
.appearance-mode-mini{height:clamp(54px,8vw,82px);padding:7px 8px;display:grid;grid-template-rows:auto 1fr 1fr 1fr;gap:4px;text-align:left;background:#2e1d35;color:#fff4e5;border-radius:8px;position:relative;overflow:hidden}
.appearance-mode-mini.light{background:#fffcf4;color:#46354d}
.appearance-mode-mini>i{height:3px;border-radius:4px;background:currentColor;opacity:.5;width:65%}
.appearance-mode-mini>i+i{width:45%;opacity:.25}
.appearance-mode-mini>b{height:9px;border-radius:8px;background:#8fae8b;width:33%;justify-self:end}
.appearance-mode-controls button[aria-pressed=true] .appearance-mode-mini::after{content:'✓';position:absolute;top:5px;right:5px;width:19px;height:19px;border-radius:50%;display:grid;place-items:center;background:#56774f;color:#fff;font-size:.77rem}
.appearance-layout-examples{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);align-items:end;gap:8px}
.appearance-layout-example{min-width:0;margin:0;display:grid;gap:5px;align-content:start}
.appearance-layout-example figcaption{font-size:.77rem;font-weight:700}
.appearance-layout-screen{display:grid;gap:5px;background:var(--n-custom-bg);color:var(--n-custom-bg-text);border:1px solid var(--n-custom-shell-line);border-radius:8px;padding:6px;min-width:0;font-size:.72rem}
.appearance-layout-nav{padding:3px 4px;background:var(--n-custom-navBg);color:var(--n-custom-navBg-text);border-radius:var(--n-custom-card-radius);font-size:.66rem}
.appearance-layout-products{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}
.appearance-layout-example[data-appearance-viewport=mobile] .appearance-layout-products{grid-template-columns:1fr}
.appearance-layout-product{display:grid;gap:3px;padding:4px;background:var(--n-custom-card);color:var(--n-custom-text);border-radius:var(--n-custom-card-radius);min-width:0;line-height:1.25}
.appearance-layout-photo{height:15px;background:var(--n-custom-accent-soft);border-radius:var(--n-custom-card-radius)}
.appearance-layout-price{color:var(--n-custom-price);font-weight:bold;font-size:.7rem}
.appearance-layout-button{background:var(--n-custom-confirm);color:var(--n-custom-confirm-text);border-radius:var(--n-custom-button-radius);padding:3px;display:block;text-align:center;font-weight:650;font-size:.68rem}
.appearance-discard-panel{text-align:center}
.appearance-discard-panel button{width:100%;font-weight:650}
@media(max-width:450px){.appearance-layout-examples{grid-template-columns:minmax(0,1fr) minmax(0,1.5fr)}.appearance-layout-screen{padding:4px}.appearance-layout-products{gap:2px}.appearance-panel{padding-inline:7px}.appearance-palette-panel{padding-inline:0;border-inline:0;background:transparent}}

.appearance-editor h3,.appearance-editor p{margin:0}
.appearance-editor [hidden],.settings-preview-cover [hidden]{display:none!important}
.appearance-tools,.appearance-focal{display:flex!important;gap:8px;align-items:center;flex-wrap:wrap}
.appearance-focal label{flex:1;min-width:min(100%,10rem)}
.appearance-mode-controls button,.appearance-tools :is(button,label),.appearance-editor [data-appearance-discard]{min-height:44px;background:#f1ddc2;color:#2b1d3a;border:1px solid #bc9e87;border-radius:12px;padding:.45rem .65rem}
.noctiva-settings .appearance-mode-controls button{border:2px solid transparent}
.noctiva-settings .appearance-mode-controls button[aria-pressed=true]{
  background:var(--n-custom-shell);color:var(--n-custom-bg-text);border-color:#fff;box-shadow:inset 0 2px 6px var(--n-custom-bg),inset 0 -2px #fff6;
}
.appearance-file{position:relative;display:grid!important;place-items:center;overflow:hidden}
.appearance-file input{position:absolute;inset:0;opacity:0;cursor:pointer}
.appearance-file:focus-within{outline:2px solid #694682;outline-offset:2px}
.appearance-header-sample,.settings-preview-cover{position:relative;isolation:isolate;overflow:hidden}
.appearance-header-sample{min-height:clamp(92px,12vw,170px);border-radius:14px;background:var(--n-custom-bg,#1b1226);color:var(--n-custom-bg-text,#fff);padding:10px;display:grid;align-content:space-between}
.appearance-header-sample :is(img,canvas),.settings-preview-cover :is([data-appearance-summary-image],canvas){position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:-1;object-position:var(--n-custom-picture-x,72%) var(--n-custom-picture-y,52%)}
.appearance-header-sample:has(:is(img,canvas):not([hidden]))::before,.settings-preview-cover:has(:is(img,canvas):not([hidden]))::before{content:'';position:absolute;inset:0;background:color-mix(in srgb,var(--n-custom-bg) 32%,transparent);z-index:0;pointer-events:none}
.appearance-header-sample :is(figcaption,strong),.settings-preview-cover :is(strong,span){position:relative;z-index:1}
.appearance-header-sample figcaption{justify-self:end;padding:2px 6px;background:#241628cf;color:#fff6e9;border-radius:7px}
.settings-preview-cover[data-appearance-cover]{background:var(--n-custom-bg,#1b1226);color:var(--n-custom-bg-text,#fff6e9)}
.settings-preview-cover[data-appearance-cover]:has(:is(img,canvas):not([hidden])){aspect-ratio:4/3;color:#fff6e9}
.appearance-palette{min-width:0}
.appearance-colors{display:grid;gap:8px;container-type:inline-size;min-width:0;--palette-example-width:12.5rem;--palette-column-gap:.7rem}
.appearance-examples-heading{padding-inline:8px}
.appearance-examples-heading h4{margin:0;font-size:1rem;font-weight:750;text-decoration:underline;text-underline-offset:.18em}
.appearance-color-row{display:grid;gap:8px;min-width:0}
@container (min-width:555px){
  .appearance-color-row,.appearance-examples-heading{display:grid;grid-template-columns:minmax(0,1fr) var(--palette-example-width);column-gap:var(--palette-column-gap)}
  .appearance-examples-heading h4{grid-column:2;padding-inline-start:10px}
  .appearance-color-row .palette-demo{border-top:0;border-inline-start:1px solid var(--n-custom-border);padding:0 0 0 9px;align-content:center}
}
.appearance-shapes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:start;gap:8px;
  padding:8px;border:1px solid var(--n-custom-border);border-radius:var(--n-custom-card-radius);background:var(--n-custom-field);color:var(--n-custom-text-on-field)}
.appearance-shapes label{font-size:.85rem;font-weight:650;min-width:0}
.noctiva-settings .appearance-shapes input[type=color]{display:block;max-width:5rem;margin-top:4px}
.appearance-color-group{min-width:0;margin:0;padding:7px;border:1px solid var(--n-custom-border);border-radius:12px}
.appearance-color-group legend{padding:0 6px;font-size:.85rem;font-weight:700;color:var(--n-custom-text)}
.appearance-color-fields{display:grid;grid-template-columns:repeat(2,minmax(0,8.5rem));gap:5px;align-items:stretch;min-width:0}
.appearance-color-fields[data-color-count="3"]{grid-template-columns:repeat(3,minmax(0,8.5rem))}
.appearance-color{display:grid;grid-template-columns:minmax(0,1fr);justify-items:center;align-content:end;gap:3px;min-width:0;border:1px solid #d6bda5;border-radius:10px;padding:4px 3px}
.appearance-color-title{grid-column:1/-1;font-size:.73rem;font-weight:650;line-height:1.2;text-align:center;overflow-wrap:anywhere}
.appearance-editor input[type=color]{padding:4px;cursor:pointer;min-height:44px}
.noctiva-settings .appearance-color :is([data-palette-picker],[data-palette-text]){box-sizing:border-box;width:100%;min-width:0;min-height:36px;margin:0;padding:2px;border-radius:8px!important}
.noctiva-settings .appearance-color [data-palette-picker]{max-width:38px}
.noctiva-settings .appearance-color [data-palette-text]{max-width:5.3rem;font:600 .75rem/1.2 ui-monospace,monospace;text-align:center}
@container (min-width:440px){
  .appearance-color{grid-template-columns:32px minmax(0,1fr);justify-items:stretch;column-gap:4px;padding-inline:4px}
}
.palette-demo{display:grid;min-width:0;align-content:start;gap:4px;border-top:1px solid var(--n-custom-border);padding-top:7px}
.palette-demo small{font-size:.72rem;line-height:1.2}
.palette-demo-content,.palette-demo-state{display:flex;flex-wrap:wrap;align-items:center;gap:5px}
.palette-demo-content:has(> .palette-demo-state){display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:start;gap:3px}
.palette-demo-state{flex-direction:column;gap:3px;min-width:0;text-align:center}
.palette-demo-state small{font-size:.68rem;overflow-wrap:anywhere}
.palette-demo-content .palette-demo-state [data-palette-sample]{max-width:100%;padding-inline:4px;white-space:normal;overflow-wrap:anywhere;font-size:.72rem}
.palette-demo [data-palette-sample]{display:grid;place-items:center;min-height:28px;padding:3px 6px;font-size:.76rem;font-weight:700;border-radius:var(--n-custom-button-radius)}
${stateColors.map((key) => '.palette-demo [data-palette-sample=' + key + ']{background:var(--n-custom-' + key + ');color:var(--n-custom-' + key + '-text)}').join('')}
.palette-demo :is(.palette-demo-surface,.palette-demo-nav,.palette-demo-summary,.palette-demo-ink,.palette-demo-fields>span,.palette-demo-notices>span){padding:4px 7px;border-radius:8px;font-size:.75rem;line-height:1.25;max-width:100%;overflow-wrap:anywhere}
.palette-demo-surface{display:grid;gap:3px;background:var(--n-custom-bg);color:var(--n-custom-bg-text)}
.palette-demo-surface div,.palette-demo-ink{background:var(--n-custom-card);color:var(--n-custom-text);border-radius:var(--n-custom-card-radius);padding:3px 5px}
.palette-demo-surface b{display:inline-block;padding:2px 4px;background:var(--n-custom-accent);color:var(--n-custom-accent-text);border-radius:4px}
.palette-demo-nav{background:var(--n-custom-navBg);color:var(--n-custom-navBg-text)}
.palette-demo-summary{background:var(--n-custom-summaryBg);color:var(--n-custom-summary-text)}
.palette-demo-ink small{display:block;color:var(--n-custom-muted)}
.palette-demo-fields,.palette-demo-notices{display:flex;flex-wrap:wrap;gap:6px;padding:2px}
.palette-demo-fields span{background:var(--n-custom-field);color:var(--n-custom-text-on-field);border:1px solid var(--n-custom-border)}
.palette-demo-fields span+span{outline:2px solid var(--n-custom-focus);outline-offset:1px}
.palette-demo-notices span{background:var(--n-custom-negative-soft);color:var(--n-custom-error-ink);border:1px solid var(--n-custom-error)}
.palette-demo-notices span+span{background:var(--n-custom-positive-soft);color:var(--n-custom-success-ink);border-color:var(--n-custom-success)}
@container (max-width:350px){.noctiva-settings .appearance-color :is([data-palette-picker],[data-palette-text]){min-height:40px}}
.appearance-identity{background:#faecdc;border:1px solid #d6bda5;border-radius:12px;padding:8px;min-width:0;display:grid;align-content:start;gap:7px}
.appearance-identity{grid-template-columns:repeat(2,minmax(0,1fr))}.appearance-identity h3{grid-column:1/-1}
@media(max-width:700px){.appearance-shapes,.appearance-identity{grid-template-columns:minmax(0,1fr)}}
`;
