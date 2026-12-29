/** Reusable transparent vector sprites, based on the twelve approved cart sketches.
 * The currentColor stroke/fill follows each button's foreground for contrast. */
const icons = {
  fine: {
    label: 'Línea fina',
    art: '<g stroke-width="1"><path d="M2 3l5 1 4 15h15M8 7h20l-3 10-14 1M11 10h14M12 13h12M13 16h10"/><circle cx="13" cy="24" r="2"/><circle cx="24" cy="24" r="2"/></g>',
  },
  thick: {
    label: 'Línea gruesa',
    art: '<g stroke-width="2.6"><path d="M2 4l5 1 5 15h16M8 8h21l-3 9-14 1M13 12h12"/><circle cx="14" cy="25" r="1.5" fill="currentColor"/><circle cx="25" cy="25" r="1.5" fill="currentColor"/></g>',
  },
  solid: {
    label: 'Relleno sólido',
    art: '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M2 3h6l2 4h19q2 0 1 3l-3 9-15 1 1 2h13v2H11L6 6H2zM12 10l1 3h3l-1-3zM18 10v3h4l1-3zM25 10l-1 3h3l1-3zM14 15v2h3v-2zM19 15v2h3l1-2zM25 15l-1 2h2l1-2z"/><circle cx="13" cy="27" r="2"/><circle cx="25" cy="27" r="2"/>',
  },
  rounded: {
    label: 'Redondeado',
    art: '<g stroke-width="2.6"><path d="M3 4l5 1 5 15q1 2 4 2h10M10 8h17q3 0 2 3l-2 6q-1 2-3 2H13"/><circle cx="15" cy="27" r="1.5" fill="currentColor"/><circle cx="25" cy="27" r="1.5" fill="currentColor"/></g>',
  },
  geometric: {
    label: 'Minimalista geométrico',
    art: '<path d="M2 4l6 2 5 16h13M9 8l20 2-5 10-11 2zM9 8l15 12M29 10L13 22"/><circle cx="14" cy="27" r="1.9" fill="currentColor"/><circle cx="25" cy="27" r="1.9" fill="currentColor"/>',
  },
  bag: {
    label: 'Con bolsita',
    art: '<path d="M2 5l6 2 4 15h15M9 11h3M24 11h5l-3 11M14 25h10"/><rect x="13" y="9" width="11" height="13" rx="1" fill="currentColor" fill-opacity=".72"/><path d="M16 11V7a2.5 2.5 0 0 1 5 0v4"/><circle cx="14" cy="27.5" r="1.6" fill="currentColor"/><circle cx="25" cy="27.5" r="1.6" fill="currentColor"/>',
  },
  wheels: {
    label: 'Con ruedas grandes',
    art: '<path d="M2 4l6 1 4 15 14-1 3-10H9M17 24h3"/><g stroke-width="2.8"><circle cx="13" cy="25" r="3.1"/><circle cx="26" cy="25" r="3.1"/></g>',
  },
  curved: {
    label: 'Con asa curva',
    art: '<path d="M2 5C9 0 19 13 30 4M5 8q5 0 7 11l14-4 3-7H14M12 19q-4 4 3 4h11"/><circle cx="13" cy="27" r="2" fill="currentColor"/><circle cx="25" cy="27" r="2" fill="currentColor"/>',
  },
  basket: {
    label: 'Estilo cesta',
    art: '<path d="M5 12h24l-4 12H9zM8 12l6-8M26 12l-6-8M12 12l-2 12M16 12l-2 12M20 12l-2 12M24 12l-2 12M8 16h19M9 20h17M9 26h16"/><circle cx="12" cy="27.5" r="1.5"/><circle cx="24" cy="27.5" r="1.5"/>',
  },
  modern: {
    label: 'Moderno app',
    art: '<rect x="3" y="3" width="26" height="26" rx="6" stroke-width="1.3"/><path d="M7 8h4l3 13h10M12 11h13l-2 7-9 1M16 11l2 7M21 11l-1 7"/><circle cx="15" cy="24" r="1.1"/><circle cx="23" cy="24" r="1.1"/>',
  },
  classic: {
    label: 'Clásico',
    art: '<path stroke-width="1.5" d="M5 7C1 7 0 2 4 2c5 0 5 5 7 9l2 12h15M11 9h17c5-6 2-8-1-6-2 2 0 4 2 3M12 13h15M13 17h13M16 10l2 11M24 10l-2 11M13 21l13-1 3-11"/><circle cx="15" cy="27" r="2.4"/><circle cx="26" cy="27" r="2.4"/>',
  },
  fun: {
    label: 'Divertido',
    art: '<g stroke-width="2.4"><path d="M3 6l5 1 5 14q1 2 4 1l10-3q2-1 2-3l1-8q0-2-2-2L10 9M17 26l8-2"/><path d="M17 15q3 3 6-1" stroke-width="1.5"/><circle cx="16" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="23" cy="11" r="1" fill="currentColor" stroke="none"/><circle cx="17" cy="27" r="2"/><circle cx="26" cy="25" r="2"/></g><g stroke-width="1.2"><path d="M2 15l5-1M1 18l6-1M3 21l5-1M24 2v3M22.5 3.5h3M12 2v2M11 3h2"/></g>',
  },
} as const;

export type CartIconId = keyof typeof icons;
export const cartIconIds = Object.keys(icons) as CartIconId[];
export const validCartIcon = (value: unknown): value is CartIconId =>
  typeof value === 'string' && Object.hasOwn(icons, value);
export function storeCartIcon(slug: string, value?: unknown): CartIconId {
  return validCartIcon(value) ? value : slug === 'noctiva' ? 'fun' : 'fine';
}
export const cartIconSprite =
  '<svg class="client-cart-sprite" aria-hidden="true" focusable="false" width="0" height="0"><defs>' +
  cartIconIds
    .map(
      (id) =>
        '<symbol id="pp-cart-' +
        id +
        '" viewBox="0 0 32 32"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        icons[id].art +
        '</g></symbol>',
    )
    .join('') +
  '</defs></svg>';
export function cartIconMarkup(icon: CartIconId) {
  return (
    '<svg class="client-cart-icon" viewBox="0 0 32 32" aria-hidden="true" focusable="false" data-cart-icon="' +
    icon +
    '"><use href="#pp-cart-' +
    icon +
    '"/></svg>'
  );
}
export function cartIconChoices(selected: CartIconId) {
  return (
    '<section class="settings-subcard settings-cart-icons"><h3 data-i18n="Icono del carrito">Icono del carrito</h3>' +
    cartIconSprite +
    '<fieldset class="cart-icon-options"><legend data-i18n="Elige un icono para tu tienda">Elige un icono para tu tienda</legend>' +
    cartIconIds
      .map(
        (id) =>
          '<label><input form="cart-icon-settings" type="radio" name="cart_icon" value="' +
          id +
          '"' +
          (selected === id ? ' checked' : '') +
          '>' +
          cartIconMarkup(id) +
          '<span data-i18n="' +
          icons[id].label +
          '">' +
          icons[id].label +
          '</span></label>',
      )
      .join('') +
    '</fieldset><button type="submit" form="cart-icon-settings" data-i18n="Guardar icono">Guardar icono</button></section>'
  );
}
export const cartIconSettingsForm = (base: string) =>
  '<form id="cart-icon-settings" method="post" action="' + base + '/ajustes?carrito=1"></form>';
