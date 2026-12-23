import {
  TranslationFailure,
  type CatalogTranslationPort,
  type TranslationInput,
} from '../application/catalog-translation.js';
/** Cloud Translation Basic NMT, server-only. Never log URLs, credentials or texts. */
export class GoogleCatalogTranslator implements CatalogTranslationPort {
  constructor(
    private readonly secret: string,
    private readonly request: typeof fetch = fetch,
  ) {}
  async translate(input: TranslationInput): Promise<string> {
    let response: Response;
    try {
      response = await this.request('https://translation.googleapis.com/language/translate/v2', {
        method: 'POST',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': this.secret },
        body: JSON.stringify({
          q: [input.text],
          source: input.source,
          target: input.target,
          format: 'text',
          model: 'nmt',
        }),
        signal: AbortSignal.timeout(6000),
      });
    } catch {
      throw new TranslationFailure('uncertain');
    }
    if (response.status === 429) throw new TranslationFailure('rate-limit');
    if (!response.ok) throw new TranslationFailure('unavailable');
    try {
      const data = (await response.json()) as {
        data?: { translations?: { translatedText?: unknown }[] };
      };
      const translations = data.data?.translations;
      if (translations?.length !== 1 || typeof translations[0].translatedText !== 'string')
        throw new Error();
      return translations[0].translatedText;
    } catch {
      throw new TranslationFailure('invalid-output');
    }
  }
}
export type TranslationEnv = {
  CATALOG_TRANSLATION_ENABLED?: string;
  GOOGLE_TRANSLATION_API_KEY?: string;
  GOOGLE_TRANSLATION_FREE_VERIFIED?: string;
};
export function catalogTranslationIsConfigured(env: TranslationEnv): boolean {
  return (
    env.GOOGLE_TRANSLATION_FREE_VERIFIED === '1' &&
    env.CATALOG_TRANSLATION_ENABLED === '1' &&
    !!env.GOOGLE_TRANSLATION_API_KEY?.trim()
  );
}
export function configuredCatalogTranslator(env: TranslationEnv): CatalogTranslationPort | null {
  return catalogTranslationIsConfigured(env) &&
    env.CATALOG_TRANSLATION_ENABLED === '1' &&
    env.GOOGLE_TRANSLATION_API_KEY?.trim()
    ? new GoogleCatalogTranslator(env.GOOGLE_TRANSLATION_API_KEY.trim())
    : null;
}
