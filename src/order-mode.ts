import { variantAttr, type LocalizedVariants } from './language-store-info.js';
export type OrderMode = 'catalog' | 'full' | 'partial';
export const orderMode = (value: string | null): OrderMode | null =>
  value === 'catalog' || value === 'full' || value === 'partial' ? value : null;
export const digitallyOrderable = (mode: OrderMode | undefined, flag: number | undefined) =>
  mode !== 'catalog' && (mode !== 'partial' || flag === 1);
export const tableOrdersPaused = (
  enabled: number | undefined,
  pointKind: string | null | undefined,
) => enabled === 0 && pointKind === 'table';
const qrPaused: LocalizedVariants = {
  es: 'Carta disponible para consulta. Pedidos por QR temporalmente no disponibles.',
  ca: 'Carta disponible per consultar. Comandes per QR temporalment no disponibles.',
  en: 'Menu available to browse. QR ordering temporarily unavailable.',
  fr: 'Carte disponible à la consultation. Commandes par QR temporairement indisponibles.',
  de: 'Speisekarte zur Ansicht. QR-Bestellungen vorübergehend nicht verfügbar.',
  nl: 'Menu beschikbaar ter inzage. QR-bestellingen tijdelijk niet beschikbaar.',
};
export const tableOrdersPauseNotice = () =>
  `<span class="order-mode-notice" ${variantAttr(qrPaused)}>${qrPaused.es}</span>`;
const consultation: LocalizedVariants = {
  es: 'Carta disponible para consulta',
  ca: 'Carta disponible per consultar',
  en: 'Menu available to browse',
  fr: 'Carte disponible à la consultation',
  de: 'Speisekarte zur Ansicht',
  nl: 'Menu beschikbaar ter inzage',
};
const waiter: LocalizedVariants = {
  es: 'Pedir al camarero',
  ca: 'Demanar al cambrer',
  en: 'Order with the waiter',
  fr: 'Commander auprès du serveur',
  de: 'Beim Servicepersonal bestellen',
  nl: 'Bestel bij de bediening',
};
export const orderModeNotice = (mode: OrderMode | undefined) => {
  const copy = mode === 'catalog' ? consultation : waiter;
  return `<span class="order-mode-notice" ${variantAttr(copy)}>${copy.es}</span>`;
};
