import type { Language } from './language.js';

// Only platform-owned labels. Recipient details and merchant instructions are never translated.
const copy = {
  'Pago previo o por cuenta propia': [
    'Pagament previ o per compte propi',
    'Payment before delivery or independently',
    'Paiement préalable ou indépendant',
    'Vorauszahlung oder eigenständige Zahlung',
    'Vooraf of zelfstandig betalen',
  ],
  'El comercio proporciona los datos para pagar manualmente. Pide-Paga no realiza el cobro.': [
    'El comerç facilita les dades per pagar manualment. Pide-Paga no cobra.',
    'The merchant provides details for manual payment. Pide-Paga does not collect payment.',
    'Le commerçant fournit les coordonnées pour un paiement manuel. Pide-Paga ne débite rien.',
    'Der Händler stellt die Daten für manuelle Zahlungen bereit. Pide-Paga zieht kein Geld ein.',
    'De winkel verstrekt gegevens voor handmatige betaling. Pide-Paga incasseert niet.',
  ],
  'Pago online': [
    'Pagament en línia',
    'Online payment',
    'Paiement en ligne',
    'Onlinezahlung',
    'Online betaling',
  ],
  'No disponible hasta configurar una pasarela.': [
    'No disponible fins que es configuri una passarel·la.',
    'Unavailable until a payment gateway is configured.',
    'Indisponible tant qu’une passerelle n’est pas configurée.',
    'Nicht verfügbar, bis ein Zahlungsdienst eingerichtet ist.',
    'Niet beschikbaar totdat een betaalprovider is geconfigureerd.',
  ],
  'Pago al entregar': [
    'Pagament en lliurar',
    'Payment on delivery',
    'Paiement à la livraison',
    'Zahlung bei Lieferung',
    'Betalen bij levering',
  ],
  'Solo a domicilio y puntos concertados.': [
    'Només a domicili i punts concertats.',
    'Home delivery and agreed pickup points only.',
    'Uniquement à domicile et aux points de retrait convenus.',
    'Nur bei Hauslieferung und vereinbarten Abholstellen.',
    'Alleen thuisbezorging en afgesproken afhaalpunten.',
  ],
  'Pago inmediato por tu cuenta.': [
    'Pagament immediat pel teu compte.',
    'Immediate payment arranged independently.',
    'Paiement immédiat par vos propres moyens.',
    'Sofortige eigenständige Zahlung.',
    'Directe betaling op eigen initiatief.',
  ],
  'Con antelación, tras recibir el pedido.': [
    'Amb antelació, després de rebre la comanda.',
    'In advance, after the order is placed.',
    'À l’avance, après la commande.',
    'Im Voraus, nach Auftragseingang.',
    'Vooraf, na de bestelling.',
  ],
  Bizum: ['Bizum', 'Bizum', 'Bizum', 'Bizum', 'Bizum'],
  Tarjeta: ['Targeta', 'Card', 'Carte', 'Karte', 'Kaart'],
  'Efectivo al entregar': [
    'Efectiu en lliurar',
    'Cash on delivery',
    'Espèces à la livraison',
    'Barzahlung bei Lieferung',
    'Contant bij levering',
  ],
  Transferencia: [
    'Transferència',
    'Bank transfer',
    'Virement bancaire',
    'Überweisung',
    'Bankoverschrijving',
  ],
  'Sin pasarela': [
    'Sense passarel·la',
    'No gateway',
    'Sans passerelle',
    'Kein Zahlungsdienst',
    'Geen betaalprovider',
  ],
  Activo: ['Actiu', 'Active', 'Actif', 'Aktiv', 'Actief'],
  'Falta configurar': [
    'Falta configurar',
    'Setup needed',
    'À configurer',
    'Einrichtung fehlt',
    'Instellen nodig',
  ],
  'No activo': ['No actiu', 'Inactive', 'Inactif', 'Inaktiv', 'Inactief'],
  'Número de Bizum': [
    'Número de Bizum',
    'Bizum number',
    'Numéro Bizum',
    'Bizum-Nummer',
    'Bizum-nummer',
  ],
  'Número de móvil al que pueden enviar el pago.': [
    'Número de mòbil al qual poden enviar el pagament.',
    'Mobile number to which customers can send payment.',
    'Numéro de portable auquel envoyer le paiement.',
    'Handynummer, an die Kunden zahlen können.',
    'Mobiel nummer waarnaar klanten kunnen betalen.',
  ],
  'Formato español: +34 opcional, móvil de 9 cifras.': [
    'Format espanyol: +34 opcional, mòbil de 9 xifres.',
    'Spanish format: optional +34, 9-digit mobile number.',
    'Format espagnol : +34 facultatif, portable à 9 chiffres.',
    'Spanisches Format: +34 optional, 9-stellige Mobilnummer.',
    'Spaans formaat: optioneel +34, mobiel nummer van 9 cijfers.',
  ],
  'Indica un móvil español válido.': [
    'Indica un mòbil espanyol vàlid.',
    'Enter a valid Spanish mobile number.',
    'Saisissez un numéro de portable espagnol valide.',
    'Gib eine gültige spanische Mobilnummer ein.',
    'Voer een geldig Spaans mobiel nummer in.',
  ],
  IBAN: ['IBAN', 'IBAN', 'IBAN', 'IBAN', 'IBAN'],
  'Solo en el justificante privado de los pedidos por transferencia.': [
    'Només al justificant privat de les comandes per transferència.',
    'Only on the private receipt for bank-transfer orders.',
    'Uniquement sur le justificatif privé des commandes par virement.',
    'Nur auf dem privaten Beleg für Überweisungsbestellungen.',
    'Alleen op het privébewijs voor bestellingen per overschrijving.',
  ],
  'Indica un IBAN válido.': [
    'Indica un IBAN vàlid.',
    'Enter a valid IBAN.',
    'Saisissez un IBAN valide.',
    'Gib eine gültige IBAN ein.',
    'Voer een geldig IBAN in.',
  ],
  'Instrucciones para el cliente (opcional)': [
    'Instruccions per al client (opcional)',
    'Instructions for the customer (optional)',
    'Instructions pour le client (facultatif)',
    'Hinweise für Kunden (optional)',
    'Instructies voor de klant (optioneel)',
  ],
  'El cliente verá este texto si elige este método.': [
    'El client veurà aquest text si tria aquest mètode.',
    'Customers will see this text if they choose this method.',
    'Le client verra ce texte s’il choisit ce moyen.',
    'Kunden sehen diesen Text, wenn sie diese Methode wählen.',
    'Klanten zien deze tekst als ze deze methode kiezen.',
  ],
  'Permitir pago contra reembolso / al entregar': [
    'Permetre el pagament contra reemborsament / en lliurar',
    'Allow cash on delivery',
    'Autoriser le paiement à la livraison',
    'Nachnahmezahlung erlauben',
    'Betalen bij levering toestaan',
  ],
  'Solo en entregas a domicilio y puntos concertados.': [
    'Només en lliuraments a domicili i punts concertats.',
    'Only for home delivery and agreed pickup points.',
    'Uniquement à domicile et aux points de retrait convenus.',
    'Nur bei Hauslieferung und vereinbarten Abholstellen.',
    'Alleen bij thuisbezorging en afgesproken afhaalpunten.',
  ],
  'Vista previa del pago': [
    'Vista prèvia del pagament',
    'Checkout payment preview',
    'Aperçu du paiement',
    'Vorschau der Zahlung',
    'Betaalvoorbeeld',
  ],
  'Así se mostrarán los métodos preparados. El efectivo depende del tipo de entrega. Guarda los ajustes para aplicarlos.':
    [
      'Així es mostraran els mètodes preparats. L’efectiu depèn del tipus de lliurament. Desa els ajustos per aplicar-los.',
      'These are the methods ready to show. Cash depends on the delivery type. Save settings to apply them.',
      'Voici les moyens prêts à être affichés. Les espèces dépendent du type de livraison. Enregistrez les réglages pour les appliquer.',
      'So werden die eingerichteten Methoden angezeigt. Bargeld hängt von der Lieferart ab. Speichere die Einstellungen, um sie anzuwenden.',
      'Zo worden de gereedstaande methoden getoond. Contant betalen hangt af van het bezorgtype. Sla de instellingen op om ze toe te passen.',
    ],
  'Sin métodos configurados': [
    'Sense mètodes configurats',
    'No payment methods configured',
    'Aucun moyen configuré',
    'Keine Zahlungsarten eingerichtet',
    'Geen betaalmethoden ingesteld',
  ],
  'Sin configurar': [
    'Sense configurar',
    'Not configured',
    'Non configuré',
    'Nicht eingerichtet',
    'Niet ingesteld',
  ],
  'Pago:': ['Pagament:', 'Payment:', 'Paiement :', 'Zahlung:', 'Betaling:'],
  'Activa al menos un método de pago.': [
    'Activa almenys un mètode de pagament.',
    'Enable at least one payment method.',
    'Activez au moins un moyen de paiement.',
    'Aktiviere mindestens eine Zahlungsart.',
    'Activeer minstens één betaalmethode.',
  ],
  'Completa la configuración de los métodos seleccionados.': [
    'Completa la configuració dels mètodes seleccionats.',
    'Complete setup for the selected payment methods.',
    'Terminez la configuration des moyens sélectionnés.',
    'Schließe die Einrichtung der gewählten Zahlungsarten ab.',
    'Voltooi de instellingen van de gekozen betaalmethoden.',
  ],
} as const;
export type PaymentCopy = keyof typeof copy;
const supported = ['es', 'ca', 'en', 'fr', 'de', 'nl'] as const;
type LocalizedVariants = Readonly<Record<Language, string>>;
const variants = (format: (language: Language) => string): LocalizedVariants =>
  Object.fromEntries(supported.map((language) => [language, format(language)])) as Record<
    Language,
    string
  >;
const escape = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );
export const paymentVariantAttr = (text: LocalizedVariants) =>
  'data-i18n-variants="' + escape(JSON.stringify(text)) + '"';
export const paymentCopy = (key: PaymentCopy): LocalizedVariants =>
  variants((language) => (language === 'es' ? key : copy[key][supported.indexOf(language) - 1]));
export const paymentText = (key: PaymentCopy) =>
  `<span ${paymentVariantAttr(paymentCopy(key))}>${key}</span>`;

// Persisted payment order remains canonical. Preview follows the same order as checkout.
export const paymentPreviewOrder = ['bizum', 'cash', 'transfer'] as const;
export type PreviewPayment = (typeof paymentPreviewOrder)[number];
export const paymentPreviewNames: Record<PreviewPayment, PaymentCopy> = {
  bizum: 'Bizum',
  cash: 'Efectivo al entregar',
  transfer: 'Transferencia',
};
export function paymentCount(count: number): LocalizedVariants {
  return variants((language) => {
    const words: Record<Language, readonly [string, string]> = {
      es: ['activo', 'activos'],
      ca: ['actiu', 'actius'],
      en: ['active', 'active'],
      fr: ['actif', 'actifs'],
      de: ['aktiv', 'aktiv'],
      nl: ['actief', 'actief'],
    };
    return `${count} ${words[language][count === 1 ? 0 : 1]}`;
  });
}
export function paymentSummary(ids: ReadonlySet<string>, withPrefix = false): LocalizedVariants {
  return variants((language) => {
    const label = paymentPreviewOrder
      .filter((id) => ids.has(id))
      .map((id) => paymentCopy(paymentPreviewNames[id])[language])
      .join(' · ');
    return withPrefix
      ? `${paymentCopy('Pago:')[language]} ${label || paymentCopy('Sin métodos configurados')[language]}`
      : label || paymentCopy('Sin configurar')[language];
  });
}

function setLocalized(node: Element | null, localized: LocalizedVariants) {
  if (!node) return;
  const language = supported.find((value) => document.documentElement.lang === value) ?? 'es';
  node.setAttribute('data-i18n-variants', JSON.stringify(localized));
  const value = localized[language];
  if (node.textContent !== value) node.textContent = value;
}

/** UI only: receives validation results, never changes submitted values or payment policy. */
export function updatePaymentPreview(
  form: HTMLFormElement,
  active: ReadonlySet<string>,
  valid: Readonly<Record<string, boolean>>,
  prompt: string,
) {
  const root = form.querySelector('[data-settings-payments]');
  if (!root) return;
  const ready = new Set(paymentPreviewOrder.filter((id) => active.has(id) && valid[id]));
  for (const id of paymentPreviewOrder) {
    const status =
      root
        .querySelector(`[name="payment_method"][value="${id}"]`)
        ?.closest('label')
        ?.querySelector('[data-payment-state]') ?? null;
    setLocalized(
      status,
      paymentCopy(ready.has(id) ? 'Activo' : active.has(id) ? 'Falta configurar' : 'No activo'),
    );
    const row = root.querySelector<HTMLElement>(`[data-payment-preview-method="${id}"]`);
    if (row) row.hidden = !ready.has(id);
  }
  for (const group of Array.from(
    root.querySelectorAll<HTMLElement>('[data-payment-group-count]'),
  )) {
    const ids = group.dataset.paymentGroupCount?.split(' ') ?? [];
    setLocalized(group, paymentCount(ids.filter((id) => ready.has(id as PreviewPayment)).length));
  }
  const empty = root.querySelector<HTMLElement>('[data-payment-preview-empty]');
  if (empty) empty.hidden = ready.size > 0;
  const notice = root.querySelector<HTMLElement>('[data-payment-error]');
  if (notice) {
    notice.removeAttribute('data-i18n-variants');
    if (
      prompt === 'Activa al menos un método de pago.' ||
      prompt === 'Completa la configuración de los métodos seleccionados.'
    ) {
      setLocalized(notice, paymentCopy(prompt));
    }
  }
  setLocalized(form.querySelector('[data-payment-heading]'), paymentSummary(ready));
  setLocalized(form.querySelector('[data-preview-payments]'), paymentSummary(ready, true));
}
