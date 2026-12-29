import type { Language } from './language.js';
import type { describeHours } from './store-hours-exceptions.js';

export type LocalizedVariants = Readonly<Record<Language, string>>;
const locales = {
  es: 'es-ES',
  ca: 'ca-ES',
  en: 'en-GB',
  fr: 'fr-FR',
  de: 'de-DE',
  nl: 'nl-NL',
} as const;
const languages = Object.keys(locales) as Language[];
const days = {
  es: ['Lun.', 'Mar.', 'Mié.', 'Jue.', 'Vie.', 'Sáb.', 'Dom.'],
  ca: ['Dl.', 'Dt.', 'Dc.', 'Dj.', 'Dv.', 'Ds.', 'Dg.'],
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  fr: ['Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.', 'Dim.'],
  de: ['Mo.', 'Di.', 'Mi.', 'Do.', 'Fr.', 'Sa.', 'So.'],
  nl: ['Ma.', 'Di.', 'Wo.', 'Do.', 'Vr.', 'Za.', 'Zo.'],
};
const and = { es: 'y', ca: 'i', en: 'and', fr: 'et', de: 'und', nl: 'en' };
const weekend = {
  es: 'fin de semana cerrado',
  ca: 'cap de setmana tancat',
  en: 'closed on weekends',
  fr: 'fermé le week-end',
  de: 'am Wochenende geschlossen',
  nl: 'in het weekend gesloten',
};
export const variants = (format: (language: Language) => string): LocalizedVariants =>
  Object.fromEntries(languages.map((language) => [language, format(language)])) as Record<
    Language,
    string
  >;

const escape = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );
/** Explicitly attach translated UI strings; no business content is translated. */
export const variantAttr = (text: LocalizedVariants) =>
  'data-i18n-variants="' + escape(JSON.stringify(text)) + '"';

function localMoney(cents: number, language: Language) {
  return new Intl.NumberFormat(locales[language], { style: 'currency', currency: 'EUR' }).format(
    cents / 100,
  );
}
export function shippingVariants(radius: number, cents: number, freeFrom: number | null) {
  return variants((language) => {
    const n = new Intl.NumberFormat(locales[language]).format(radius);
    const range = {
      es: 'Radio de ' + n + ' km',
      ca: 'Radi de ' + n + ' km',
      en: n + ' km radius',
      fr: 'Rayon de ' + n + ' km',
      de: 'Umkreis ' + n + ' km',
      nl: 'Straal van ' + n + ' km',
    };
    const free = {
      es: 'Gratis desde ',
      ca: 'Gratuït a partir de ',
      en: 'Free from ',
      fr: 'Gratuit dès ',
      de: 'Kostenlos ab ',
      nl: 'Gratis vanaf ',
    };
    return (
      range[language] +
      ' · ' +
      localMoney(cents, language) +
      (freeFrom ? ' · ' + free[language] + localMoney(freeFrom, language) : '')
    );
  });
}
type ScheduleInfo = ReturnType<typeof describeHours>;
export function localizeSchedule(info: ScheduleInfo) {
  const caption = variants((language) => {
    if (language === 'es') return info.caption;
    if (info.closesAt) {
      const t = info.closesAt;
      if (info.closesTomorrow)
        return {
          ca: 'Obert fins demà a les ' + t,
          en: 'Open until tomorrow at ' + t,
          fr: 'Ouvert jusqu’à demain à ' + t,
          de: 'Geöffnet bis morgen um ' + t + ' Uhr',
          nl: 'Open tot morgen ' + t,
        }[language];
      if (info.closesDate && info.closesDate !== info.today) {
        const date = new Intl.DateTimeFormat(language, {
          dateStyle: 'medium',
          timeZone: 'UTC',
        }).format(new Date(info.closesDate + 'T00:00:00Z'));
        return {
          ca: 'Obert fins al ' + date + ' a les ' + t,
          en: 'Open until ' + date + ' at ' + t,
          fr: 'Ouvert jusqu’au ' + date + ' à ' + t,
          de: 'Geöffnet bis ' + date + ' um ' + t + ' Uhr',
          nl: 'Open tot ' + date + ' om ' + t,
        }[language];
      }
      return {
        ca: 'Obert fins a les ' + t,
        en: 'Open until ' + t,
        fr: 'Ouvert jusqu’à ' + t,
        de: 'Geöffnet bis ' + t + ' Uhr',
        nl: 'Open tot ' + t,
      }[language];
    }
    if (info.open)
      return {
        ca: 'Obert ara.',
        en: 'Open now.',
        fr: 'Ouvert actuellement.',
        de: 'Jetzt geöffnet.',
        nl: 'Nu geopend.',
      }[language];
    const next = info.nextOpening;
    if (!next)
      return {
        ca: 'Tancat ara. Sense propera obertura indicada.',
        en: 'Closed now. Next opening time not specified.',
        fr: 'Fermé actuellement. Prochaine ouverture non indiquée.',
        de: 'Jetzt geschlossen. Nächste Öffnung nicht angegeben.',
        nl: 'Nu gesloten. Volgende openingstijd niet opgegeven.',
      }[language];
    const tomorrow = new Date(Date.parse(info.today + 'T00:00:00Z') + 86400000)
      .toISOString()
      .slice(0, 10);
    const todayLabel = { ca: 'avui', en: 'today', fr: 'aujourd’hui', de: 'heute', nl: 'vandaag' };
    const tomorrowLabel = { ca: 'demà', en: 'tomorrow', fr: 'demain', de: 'morgen', nl: 'morgen' };
    const date =
      next.date === info.today
        ? todayLabel[language]
        : next.date === tomorrow
          ? tomorrowLabel[language]
          : new Intl.DateTimeFormat(locales[language], {
              weekday: 'long',
              day: 'numeric',
              month: 'numeric',
              year: 'numeric',
              timeZone: 'UTC',
            }).format(new Date(next.date + 'T00:00:00Z'));
    const t = next.time;
    return {
      ca: 'Tancat ara. Obre ' + date + ' a les ' + t + '.',
      en: 'Closed now. Opens ' + date + ' at ' + t + '.',
      fr: 'Fermé actuellement. Ouvre ' + date + ' à ' + t + '.',
      de: 'Jetzt geschlossen. Öffnet ' + date + ' um ' + t + ' Uhr.',
      nl: 'Nu gesloten. Opent ' + date + ' om ' + t + '.',
    }[language];
  });
  const weekly = variants((language) => {
    if (language === 'es') return info.weekly;
    const groups = info.weeklyGroups.map(
      ({ first, last, hours }) =>
        days[language][first] + (first === last ? '' : '–' + days[language][last]) + ' ' + hours,
    );
    if (info.weekendClosed) groups.push(weekend[language]);
    return groups.join(' · ');
  });
  return { caption, weekly };
}

export type PublishedDay = { index: number; first: string; second: string };
export function pickupHoursVariants(active: PublishedDay[]) {
  return variants((language) =>
    active
      .map(({ index, first, second }) => {
        const day = days[language][index].replace(/\.$/, '').toLowerCase();
        return day + ' ' + first + (second ? ' ' + and[language] + ' ' + second : '');
      })
      .join(' · '),
  );
}

/** Monetary and quantity notices are built from trusted values; merchant names remain separate. */
export function minimumOrderVariants(cents: number) {
  return variants((language) => {
    const amount = localMoney(cents, language);
    return {
      es: 'El pedido mínimo para entrega a domicilio es de ' + amount + ', sin contar el envío.',
      ca:
        'La comanda mínima per a lliurament a domicili és de ' +
        amount +
        ', sense comptar el lliurament.',
      en: 'The minimum order for home delivery is ' + amount + ', excluding delivery.',
      fr:
        'La commande minimum pour la livraison à domicile est de ' +
        amount +
        ', hors frais de livraison.',
      de: 'Der Mindestbestellwert für die Hauslieferung beträgt ' + amount + ', ohne Lieferkosten.',
      nl: 'De minimale bestelling voor thuisbezorging is ' + amount + ', exclusief bezorgkosten.',
    }[language];
  });
}
export function shortageVariants(ordered: number, left: number) {
  return variants(
    (language) =>
      ({
        es: 'pediste ' + ordered + '; quedan ' + left + '.',
        ca: 'has demanat ' + ordered + '; en queden ' + left + '.',
        en: 'you requested ' + ordered + '; ' + left + ' left.',
        fr: 'vous avez demandé ' + ordered + ' ; il en reste ' + left + '.',
        de: 'du hast ' + ordered + ' bestellt; noch ' + left + ' verfügbar.',
        nl: 'je vroeg ' + ordered + '; nog ' + left + ' beschikbaar.',
      })[language],
  );
}
export function rateLimitVariants(seconds: number) {
  return variants(
    (language) =>
      ({
        es: 'Has hecho varias solicitudes seguidas. Vuelve a intentarlo en ' + seconds + ' s.',
        ca: 'Has fet diverses sol·licituds seguides. Torna-ho a provar d’aquí a ' + seconds + ' s.',
        en: 'You have made several consecutive requests. Try again in ' + seconds + ' s.',
        fr: 'Vous avez envoyé plusieurs demandes de suite. Réessayez dans ' + seconds + ' s.',
        de:
          'Du hast mehrere Anfragen hintereinander gestellt. Versuche es in ' +
          seconds +
          ' s erneut.',
        nl:
          'Je hebt meerdere aanvragen achter elkaar gedaan. Probeer het over ' +
          seconds +
          ' s opnieuw.',
      })[language],
  );
}

export function orderReceivedVariants(ref: string, test: boolean) {
  return variants(
    (language) =>
      ({
        es:
          (test ? 'Pedido de prueba' : 'Pedido') +
          ' ' +
          ref +
          ' recibido. No se ha realizado ningún cobro.',
        ca:
          (test ? 'Comanda de prova' : 'Comanda') +
          ' ' +
          ref +
          ' rebuda. No s’ha fet cap cobrament.',
        en: (test ? 'Test order' : 'Order') + ' ' + ref + ' received. No payment has been taken.',
        fr:
          (test ? 'Commande test' : 'Commande') +
          ' ' +
          ref +
          ' reçue. Aucun paiement n’a été prélevé.',
        de:
          (test ? 'Testbestellung' : 'Bestellung') +
          ' ' +
          ref +
          ' eingegangen. Es wurde kein Betrag eingezogen.',
        nl:
          (test ? 'Testbestelling' : 'Bestelling') +
          ' ' +
          ref +
          ' ontvangen. Er is geen betaling geïnd.',
      })[language],
  );
}
export function readyDateVariants(timestamp: number, shipping: number) {
  return variants((language) => {
    const date = new Intl.DateTimeFormat(locales[language], {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'Europe/Madrid',
    }).format(timestamp);
    const amount = localMoney(shipping, language);
    return {
      es: 'Posible entrega a partir de ' + date + ' (hora no garantizada). Envío: ' + amount + '.',
      ca:
        'Possible lliurament a partir de ' +
        date +
        ' (hora no garantida). Lliurament: ' +
        amount +
        '.',
      en:
        'Possible delivery from ' +
        date +
        ' (time not guaranteed). Delivery charge: ' +
        amount +
        '.',
      fr:
        'Livraison possible à partir de ' +
        date +
        ' (heure non garantie). Frais de livraison : ' +
        amount +
        '.',
      de:
        'Lieferung möglich ab ' +
        date +
        ' (Uhrzeit nicht garantiert). Lieferkosten: ' +
        amount +
        '.',
      nl:
        'Bezorging mogelijk vanaf ' +
        date +
        ' (tijd niet gegarandeerd). Bezorgkosten: ' +
        amount +
        '.',
    }[language];
  });
}
export function pointLabelVariants(kind: 'table' | 'pickup', code: string, name: string | null) {
  return variants((language) =>
    kind === 'table'
      ? { es: 'Mesa ', ca: 'Taula ', en: 'Table ', fr: 'Table ', de: 'Tisch ', nl: 'Tafel ' }[
          language
        ] + code
      : {
          es: 'Recogida: ',
          ca: 'Recollida: ',
          en: 'Collection: ',
          fr: 'Retrait : ',
          de: 'Abholung: ',
          nl: 'Afhalen: ',
        }[language] + (name ?? code),
  );
}
