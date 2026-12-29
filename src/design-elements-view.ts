import type { DesignLayout, DesignElement } from './domain/store-design.js';

const escape = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!,
  );

export function elementContent(element: DesignElement): string {
  const label = escape(element.label);
  switch (element.type) {
    case 'button':
      return `<button type="button" disabled title="Sin acción configurada" data-i18n-title="Sin acción configurada">${label}</button>`;
    case 'text':
      return `<span>${label}</span>`;
    case 'input':
      return `<input type="text" aria-label="${label}" placeholder="${label}" autocomplete="off" maxlength="120">`;
    case 'select':
      return `<select aria-label="${label}"><option data-i18n="Opción 1">Opción 1</option><option data-i18n="Opción 2">Opción 2</option></select>`;
    case 'checkbox':
      return `<label class="design-choice"><input type="checkbox" autocomplete="off"><span>${label}</span></label>`;
    case 'radio':
      return `<div class="design-radio" role="group" aria-label="${label}"><label><input type="radio" name="${element.id}" form="design-sample-no-form"><span data-i18n="Opción 1">Opción 1</span></label><label><input type="radio" name="${element.id}" form="design-sample-no-form"><span data-i18n="Opción 2">Opción 2</span></label></div>`;
    case 'date':
      return `<input type="date" aria-label="${label}" autocomplete="off">`;
    case 'image':
      // First phase: a visual placeholder, not a remote URL or an upload.
      return `<span class="design-image-placeholder" role="img" aria-label="${label}">▧ <span>${label}</span></span>`;
  }
}
export function elementGeometryProperties(element: DesignElement): Record<string, string> {
  const values: Record<string, string> = {};
  for (const mode of ['desktop', 'mobile'] as const) {
    const pos = element[mode];
    Object.assign(values, {
      ['--x-' + mode]: pos.x + '%',
      ['--y-' + mode]: pos.y + 'px',
      ['--w-' + mode]: pos.width + '%',
      ['--h-' + mode]: pos.height + 'px',
      ['--z-' + mode]: String(pos.layer),
    });
  }
  return values;
}
export function designExtentProperties(layout: DesignLayout): Record<string, string> {
  const extent = (mode: 'desktop' | 'mobile') =>
    Math.max(0, ...(layout.elements ?? []).map((e) => e[mode].y + e[mode].height)) + 12;
  return {
    '--extent-desktop': extent('desktop') + 'px',
    '--extent-mobile': extent('mobile') + 'px',
  };
}
const declarations = (properties: Record<string, string>) =>
  Object.entries(properties)
    .map(([key, value]) => key + ':' + value + ';')
    .join('');
/** Public positions are in the same-origin stylesheet, compatible with style-src self. */
export function designElementLayoutCss(layout: DesignLayout): string {
  if (!layout.elements?.length) return '';
  return (
    '.store-designed:has(.custom-design-layer){' +
    declarations(designExtentProperties(layout)) +
    '}' +
    layout.elements
      .map(
        (e) =>
          '.custom-design-element[data-custom-element="' +
          e.id +
          '"]{' +
          declarations(elementGeometryProperties(e)) +
          '}',
      )
      .join('')
  );
}
export function designElementsMarkup(layout: DesignLayout): string {
  if (!layout.elements?.length) return '';
  return (
    '<div class="custom-design-layer">' +
    layout.elements
      .map(
        (element) =>
          `<div class="custom-design-element" data-custom-element="${element.id}" data-type="${element.type}">${elementContent(element)}</div>`,
      )
      .join('') +
    '</div>'
  );
}
export const designElementsCss = `
.store-designed:has(.custom-design-layer){position:relative;min-height:max(580px,var(--extent-desktop,0px))}
.custom-design-layer{position:absolute;inset:0 auto auto 50%;transform:translateX(-50%);width:min(100%,1160px);height:var(--extent-desktop,0px);z-index:10;pointer-events:none}
.custom-design-element{box-sizing:border-box;position:absolute;left:var(--x-desktop);top:var(--y-desktop);width:var(--w-desktop);height:var(--h-desktop);z-index:var(--z-desktop);display:grid;place-items:stretch;min-width:0;pointer-events:none}
.custom-design-element>span,.custom-design-element>button,.custom-design-element>input,.custom-design-element>select,.custom-design-element>.design-choice,.custom-design-element>.design-radio{display:flex;align-items:center;justify-content:center;box-sizing:border-box;width:100%;height:100%;min-width:0;min-height:0;margin:0;padding:6px;overflow:hidden;text-overflow:ellipsis;overflow-wrap:anywhere;font:inherit;border-radius:8px}
.custom-design-element[data-type=text]>span{background:var(--surface,#fff);color:var(--ink,#222)}
.custom-design-element>button{pointer-events:auto;background:var(--accent,#21594b);color:var(--action-text,#fff);border:1px solid currentColor}
.custom-design-element>input,.custom-design-element>select,.custom-design-element>.design-choice,.custom-design-element>.design-radio{pointer-events:auto;background:var(--surface,#fff);color:var(--ink,#222);border:1px solid currentColor}
.custom-design-element .design-image-placeholder{background:var(--surface,#fff);color:var(--muted,#526157);border:1px dashed currentColor;gap:.4em;font-size:.85em}
.custom-design-element>.design-choice,.custom-design-element>.design-radio{gap:6px;justify-content:flex-start;overflow:auto}
.custom-design-element>.design-radio{flex-direction:column;align-items:flex-start}
.custom-design-element .design-radio label{display:flex;align-items:center;gap:4px;margin:0}
.custom-design-element input[type=checkbox],.custom-design-element input[type=radio]{width:auto;min-width:16px;min-height:16px;margin:0;accent-color:var(--accent,#21594b)}
.custom-design-element>input:focus,.custom-design-element>select:focus,.custom-design-element input:focus-visible{outline:2px solid currentColor;outline-offset:2px}
@media(max-width:600px){
 .store-designed:has(.custom-design-layer){min-height:max(580px,var(--extent-mobile,0px))}
 .custom-design-layer{height:var(--extent-mobile,0px)}
 .custom-design-element{left:var(--x-mobile);top:var(--y-mobile);width:var(--w-mobile);height:var(--h-mobile);z-index:var(--z-mobile)}
}
.editor-preview:not(.mobile):has(.custom-design-layer){min-height:max(580px,var(--extent-desktop,0px))}
.editor-preview.mobile:has(.custom-design-layer){min-height:max(580px,var(--extent-mobile,0px))}
.editor-preview:not(.mobile) .custom-design-layer{height:var(--extent-desktop,0px)}
.editor-preview:not(.mobile) .custom-design-element{left:var(--x-desktop);top:var(--y-desktop);width:var(--w-desktop);height:var(--h-desktop);z-index:var(--z-desktop)}
.editor-preview.mobile .custom-design-layer{height:var(--extent-mobile,0px)}
.editor-preview.mobile .custom-design-element{left:var(--x-mobile);top:var(--y-mobile);width:var(--w-mobile);height:var(--h-mobile);z-index:var(--z-mobile)}
@container(max-width:600px){
 .progressive-preview .store-designed:has(.custom-design-layer){min-height:max(580px,var(--extent-mobile,0px))}
 .progressive-preview .custom-design-layer{height:var(--extent-mobile,0px)}
 .progressive-preview .custom-design-element{left:var(--x-mobile);top:var(--y-mobile);width:var(--w-mobile);height:var(--h-mobile);z-index:var(--z-mobile)}
}
`;
