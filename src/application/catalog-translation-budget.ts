/** The quota ledger uses UTC calendar months and counts every reserved request. */
export const CATALOG_TRANSLATION_GLOBAL_MONTHLY = 250_000;
export const CATALOG_TRANSLATION_STORE_MONTHLY = 100_000;
export const catalogTranslationPeriod = (now: number) => {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
};
export const catalogTranslationNextPeriod = (now: number) => {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
};
