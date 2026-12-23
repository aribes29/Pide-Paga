import type { Language } from '../language.js';
export type TranslationInput = { text: string; source: Language; target: Language };
export interface CatalogTranslationPort {
  translate(input: TranslationInput): Promise<string>;
}
export class TranslationFailure extends Error {
  constructor(readonly reason: 'unavailable' | 'rate-limit' | 'invalid-output' | 'uncertain') {
    super(reason);
  }
}
// The fake is deterministic and always local; it is injected by tests only.
export class FakeCatalogTranslator implements CatalogTranslationPort {
  readonly calls: TranslationInput[] = [];
  async translate(input: TranslationInput) {
    this.calls.push(input);
    return '[' + input.target + '] ' + input.text;
  }
}
export type Protected = { text: string; restore(translated: string): string };
/** Protect exact merchant names, brands listed by merchant, and scientific identifiers.
 * If a provider changes a placeholder, discard its output rather than guessing. */
export function protectCatalogText(
  text: string,
  storeName: string,
  declared: readonly string[],
  field: string,
): Protected {
  // Avoid accidentally transferring personal/contact data embedded in product text.
  if (/https?:\/\/|\b\S+@\S+\.\S+\b|(?:\+\d{1,3}[ .-]?)?(?:\d[ .-]?){9,}/i.test(text))
    throw new TranslationFailure('invalid-output');
  const chunks = [storeName, ...declared, 'Yocool', 'NOCTIVA'].filter((v) => v.trim().length > 0);
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const literal = chunks.sort((a, b) => b.length - a.length).map(esc);
  const patterns = [
    ...literal,
    '\\b(?:L|B)\\.\\s+[a-z]+\\b',
    '\\b(?:ATCC|DSM|PTA)\\s*[A-Z]*\\s*[0-9]+\\b',
    '\\bR[0-9]{4,}\\b',
  ];
  if (field === 'name') patterns.push('\\b[A-Z][A-Z0-9]{1,}\\b');
  const tokens: string[] = [];
  const prefix = '__PP_KEEP_';
  if (text.includes(prefix)) throw new TranslationFailure('invalid-output');
  const protectedText = text.replace(new RegExp(patterns.join('|'), 'giu'), (match) => {
    // Case-insensitive regex protects merchant spelling; do not treat all lowercase
    // words as upper-case acronyms in product names.
    const literalMatch = literal.some((x) => new RegExp('^' + x + '$', 'iu').test(match));
    if (
      !literalMatch &&
      field === 'name' &&
      /^[a-z0-9]+$/iu.test(match) &&
      match !== match.toUpperCase()
    )
      return match;
    const token = prefix + tokens.length + '__';
    tokens.push(match);
    return token;
  });
  return {
    text: protectedText,
    restore(value) {
      if (typeof value !== 'string' || value.trim().length === 0 || value.length > 4000)
        throw new TranslationFailure('invalid-output');
      for (let i = 0; i < tokens.length; i++) {
        const token = prefix + i + '__';
        if (value.split(token).length !== 2) throw new TranslationFailure('invalid-output');
        value = value.replace(token, () => tokens[i]);
      }
      if (value.includes(prefix)) throw new TranslationFailure('invalid-output');
      return value;
    },
  };
}
export async function catalogTranslationHash(
  input: TranslationInput,
  protectedTerms: string,
  storeName: string,
  protectedInput: string,
) {
  const bytes = new TextEncoder().encode(
    JSON.stringify([
      input.source,
      input.target,
      input.text,
      protectedTerms,
      storeName,
      protectedInput,
      'nmt-v1',
    ]),
  );
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}
