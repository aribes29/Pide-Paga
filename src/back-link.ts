const escape = (text: string): string =>
  text.replace(
    /[&<>"']/g,
    (char) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[char] ?? char,
  );

/** A normal navigation link; the optional cart hook enhances it without changing its destination. */
export function backLink(href: string, label: string, context: 'page' | 'cart' = 'page'): string {
  const close = context === 'cart' ? ' data-close-cart' : '';
  return `<p class="product-back"><a class="back-link" href="${escape(href)}"${close}>
    <svg aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12H4m7-7-7 7 7 7"/></svg><span${['Volver a tiendas', 'Volver a la carta', 'Volver a productos'].includes(label) ? ' data-i18n="' + escape(label) + '"' : ''}>${escape(label)}</span>
  </a></p>`;
}

export const backLinkCss = `
.product-back{margin:1.35rem 0 0;padding-top:.55rem;border-top:1px solid var(--line,#d5ddd6);text-align:start}
.product-back>.back-link{display:inline-flex;align-items:center;gap:.55rem;box-sizing:border-box;min-height:44px;max-width:100%;
  padding:.55rem .8rem;border:1px solid var(--line,#c9dcd2);border-radius:12px;background:var(--soft,#edf5ef);
  color:var(--accent,#155a48);font-weight:700;line-height:1.25;text-decoration:none}
.back-link svg{flex:none}
.back-link span{min-width:0;overflow-wrap:anywhere}
.product-back>.back-link:hover span{text-decoration:underline;text-underline-offset:.2em}
.product-back>.back-link:focus-visible{outline:2px solid currentColor;outline-offset:3px}
.point-paper .product-back{margin-top:1.1rem}
.commerce-ui .client-utility:has(.product-back){border-top:1px solid var(--line);padding-top:.55rem}
.commerce-ui .client-utility>.product-back{margin:0;padding:0;border:0}
`;
