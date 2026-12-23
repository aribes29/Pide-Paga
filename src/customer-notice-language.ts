import type { Language } from './language.js';
import { variants } from './language-store-info.js';
import type { LocalizedVariants } from './language-store-info.js';

export type AvailabilityNotice = Readonly<{
  name: string;
  entity: 'producto' | 'extra';
  kind: 'removed' | 'soldOut' | 'restored' | 'adjusted';
  selected?: boolean;
  cart?: boolean;
  units?: number;
}>;
function nameFor(n: AvailabilityNotice, language: Language) {
  if (n.entity === 'producto') return n.name;
  if (!n.name)
    return {
      es: 'Un extra',
      ca: 'Un extra',
      en: 'An extra',
      fr: 'Un supplément',
      de: 'Ein Extra',
      nl: 'Een extra',
    }[language];
  return {
    es: 'El extra «' + n.name + '»',
    ca: 'L’extra «' + n.name + '»',
    en: 'The extra “' + n.name + '”',
    fr: 'Le supplément « ' + n.name + ' »',
    de: 'Das Extra „' + n.name + '“',
    nl: 'De extra ‘' + n.name + '’',
  }[language];
}
function availabilityCopy(n: AvailabilityNotice, language: Language) {
  const name = nameFor(n, language);
  if (n.kind === 'adjusted') {
    const units = n.units ?? 0,
      one = units === 1;
    return {
      es:
        'Hemos ajustado la cantidad de ' +
        name +
        ' a ' +
        units +
        ' ' +
        (one ? 'unidad disponible.' : 'unidades disponibles.'),
      ca:
        'Hem ajustat la quantitat de ' +
        name +
        ' a ' +
        units +
        ' ' +
        (one ? 'unitat disponible.' : 'unitats disponibles.'),
      en:
        'We adjusted the quantity of ' +
        name +
        ' to ' +
        units +
        ' available ' +
        (one ? 'item.' : 'items.'),
      fr:
        'Nous avons ajusté la quantité de ' +
        name +
        ' à ' +
        units +
        ' ' +
        (one ? 'unité disponible.' : 'unités disponibles.'),
      de:
        'Wir haben die Menge von ' +
        name +
        ' auf ' +
        units +
        ' verfügbare ' +
        (one ? 'Einheit' : 'Einheiten') +
        ' angepasst.',
      nl:
        'We hebben het aantal van ' +
        name +
        ' aangepast naar ' +
        units +
        ' beschikbare ' +
        (one ? 'eenheid.' : 'eenheden.'),
    }[language];
  }
  if (n.kind === 'restored')
    return (
      name +
      {
        es: ' vuelve a estar disponible.',
        ca: ' torna a estar disponible.',
        en: ' is available again.',
        fr: ' est de nouveau disponible.',
        de: ' ist wieder verfügbar.',
        nl: ' is weer beschikbaar.',
      }[language]
    );
  const status =
    n.kind === 'soldOut'
      ? {
          es: ' se ha agotado',
          ca: ' s’ha esgotat',
          en: ' is sold out',
          fr: ' est épuisé',
          de: ' ist ausverkauft',
          nl: ' is uitverkocht',
        }
      : {
          es: ' ya no está disponible',
          ca: ' ja no està disponible',
          en: ' is no longer available',
          fr: ' n’est plus disponible',
          de: ' ist nicht mehr verfügbar',
          nl: ' is niet meer beschikbaar',
        };
  const removal =
    n.selected && n.cart
      ? {
          es: ' y se ha retirado de tu selección y del carrito',
          ca: ' i s’ha retirat de la teva selecció i de la cistella',
          en: ' and has been removed from your selection and cart',
          fr: ' et a été retiré de votre sélection et de votre panier',
          de: ' und wurde aus deiner Auswahl und dem Warenkorb entfernt',
          nl: ' en is uit je selectie en winkelwagen verwijderd',
        }
      : n.selected
        ? {
            es: ' y se ha retirado de tu selección',
            ca: ' i s’ha retirat de la teva selecció',
            en: ' and has been removed from your selection',
            fr: ' et a été retiré de votre sélection',
            de: ' und wurde aus deiner Auswahl entfernt',
            nl: ' en is uit je selectie verwijderd',
          }
        : n.cart
          ? {
              es: ' y se ha retirado del carrito',
              ca: ' i s’ha retirat de la cistella',
              en: ' and has been removed from your cart',
              fr: ' et a été retiré de votre panier',
              de: ' und wurde aus deinem Warenkorb entfernt',
              nl: ' en is uit je winkelwagen verwijderd',
            }
          : null;
  return name + status[language] + (removal?.[language] ?? '') + '.';
}
export function availabilityVariants(notices: AvailabilityNotice[]): LocalizedVariants {
  return variants((language) => {
    const copies = notices
      .slice(0, 2)
      .map((n) => availabilityCopy(n, language))
      .join(' ');
    const n = notices.length - 2;
    const more = {
      es: ' Y ' + n + ' cambios más de disponibilidad.',
      ca: ' I ' + n + ' canvis més de disponibilitat.',
      en: ' And ' + n + ' more availability changes.',
      fr: ' Et ' + n + ' autres changements de disponibilité.',
      de: ' Und ' + n + ' weitere Verfügbarkeitsänderungen.',
      nl: ' En nog ' + n + ' wijzigingen in beschikbaarheid.',
    };
    return copies + (n > 0 ? more[language] : '');
  });
}
