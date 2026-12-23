import type { Language } from './language.js';
import type { Database } from './d1.js';
import { variantAttr } from './language-store-info.js';
import type { LocalizedVariants } from './language-store-info.js';

export const catalogLanguages = ['es', 'ca', 'en', 'fr', 'de', 'nl'] as const;
export type CatalogKind = 'product' | 'extra' | 'product_extra';
export type CatalogField = 'name' | 'description' | 'ingredients' | 'label' | 'summary';
export type CatalogValues = Partial<Record<CatalogField, { source: string; value: string }>>;
type AutoTranslationRow = {
  entity_kind: CatalogKind;
  entity_id: string;
  field: CatalogField;
  language: Language;
  source_text: string;
  value: string;
};
type TranslationRow = {
  entity_kind: CatalogKind;
  entity_id: string;
  language: Language;
  data: string;
};
export const escapeCatalog = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );
const localized = (
  source: string,
  ca: string,
  en: string,
  fr: string,
  de: string,
  nl: string,
): LocalizedVariants => ({ es: source, ca, en, fr, de, nl });

// Exact source strings, scoped solely to known NOCTIVA examples. They are editable
// by the merchant, not a substitution dictionary for arbitrary commercial content.
const demoExtras: Record<string, { name: LocalizedVariants; label: LocalizedVariants }> = {
  _calabaza: {
    name: localized(
      'Semillas de calabaza',
      'Llavors de carbassa',
      'Pumpkin seeds',
      'Graines de courge',
      'Kürbiskerne',
      'Pompoenpitten',
    ),
    label: localized('Calabaza', 'Carbassa', 'Pumpkin', 'Courge', 'Kürbis', 'Pompoen'),
  },
  _chia: {
    name: localized(
      'Semillas de chía',
      'Llavors de xia',
      'Chia seeds',
      'Graines de chia',
      'Chiasamen',
      'Chiazaad',
    ),
    label: localized('Chía', 'Xia', 'Chia', 'Chia', 'Chia', 'Chia'),
  },
  _lino: {
    name: localized(
      'Semillas de lino',
      'Llavors de lli',
      'Flaxseed',
      'Graines de lin',
      'Leinsamen',
      'Lijnzaad',
    ),
    label: localized('Lino', 'Lli', 'Flaxseed', 'Lin', 'Leinsamen', 'Lijnzaad'),
  },
  _miel: {
    name: localized('Miel cruda', 'Mel crua', 'Raw honey', 'Miel cru', 'Rohhonig', 'Rauwe honing'),
    label: localized('Miel', 'Mel', 'Honey', 'Miel', 'Honig', 'Honing'),
  },
};
const premiumSummary = localized(
  'Mezcla de los cuatro cultivos: Original, Shirota, Gasseri y Helveticus, 100 g de cada uno.',
  'Barreja dels quatre cultius: Original, Shirota, Gasseri i Helveticus, 100 g de cadascun.',
  'Blend of the four cultures: Original, Shirota, Gasseri and Helveticus, 100 g of each.',
  'Mélange des quatre cultures : Original, Shirota, Gasseri et Helveticus, 100 g de chacune.',
  'Mischung der vier Kulturen: Original, Shirota, Gasseri und Helveticus, je 100 g.',
  'Mix van de vier culturen: Original, Shirota, Gasseri en Helveticus, elk 100 g.',
);
const ingredients = localized(
  'Leche entera, azúcar de panela, inulina, cultivos.',
  'Llet sencera, sucre de panela, inulina, cultius.',
  'Whole milk, panela sugar, inulin, cultures.',
  'Lait entier, sucre panela, inuline, cultures.',
  'Vollmilch, Panela-Zucker, Inulin, Kulturen.',
  'Volle melk, panelasuiker, inuline, culturen.',
);
const yocoolDescriptions: Record<string, LocalizedVariants> = {
  'd0f7d060-09bc-4464-80a2-da501e3258a1': localized(
    'Nuestra primera leche fermentada, elaborada con dos cultivos de L. reuteri: ATCC PTA 6475 y DSM 17938.',
    'La nostra primera llet fermentada, elaborada amb dos cultius de L. reuteri: ATCC PTA 6475 i DSM 17938.',
    'Our first fermented milk, made with two L. reuteri cultures: ATCC PTA 6475 and DSM 17938.',
    'Notre premier lait fermenté, élaboré avec deux cultures de L. reuteri : ATCC PTA 6475 et DSM 17938.',
    'Unsere erste fermentierte Milch mit zwei L. reuteri-Kulturen: ATCC PTA 6475 und DSM 17938.',
    'Onze eerste gefermenteerde melk, gemaakt met twee L. reuteri-culturen: ATCC PTA 6475 en DSM 17938.',
  ),
  'd0f7d060-09bc-4464-80a2-da501e3258a2': localized(
    'Leche fermentada elaborada con un cultivo de L. gasseri.',
    'Llet fermentada elaborada amb un cultiu de L. gasseri.',
    'Fermented milk made with a culture of L. gasseri.',
    'Lait fermenté élaboré avec une culture de L. gasseri.',
    'Fermentierte Milch mit einer L. gasseri-Kultur.',
    'Gefermenteerde melk gemaakt met een L. gasseri-cultuur.',
  ),
  'd0f7d060-09bc-4464-80a2-da501e3258a3': localized(
    'Leche fermentada elaborada con el cultivo Shirota.',
    'Llet fermentada elaborada amb el cultiu Shirota.',
    'Fermented milk made with the Shirota culture.',
    'Lait fermenté élaboré avec la culture Shirota.',
    'Fermentierte Milch mit der Shirota-Kultur.',
    'Gefermenteerde melk gemaakt met de Shirota-cultuur.',
  ),
  'd0f7d060-09bc-4464-80a2-da501e3258a4': localized(
    'Leche fermentada elaborada con dos cultivos: L. helveticus R0052 y B. longum R0175.',
    'Llet fermentada elaborada amb dos cultius: L. helveticus R0052 i B. longum R0175.',
    'Fermented milk made with two cultures: L. helveticus R0052 and B. longum R0175.',
    'Lait fermenté élaboré avec deux cultures : L. helveticus R0052 et B. longum R0175.',
    'Fermentierte Milch mit zwei Kulturen: L. helveticus R0052 und B. longum R0175.',
    'Gefermenteerde melk gemaakt met twee culturen: L. helveticus R0052 en B. longum R0175.',
  ),
};
const yocoolIngredients: Record<string, LocalizedVariants> = {
  'd0f7d060-09bc-4464-80a2-da501e3258a1': localized(
    'LECHE entera, inulina y cultivos de fermentación (L. reuteri ATCC PTA 6475 y DSM 17938).',
    'Llet sencera, inulina i cultius de fermentació (L. reuteri ATCC PTA 6475 i DSM 17938).',
    'Whole milk, inulin and fermentation cultures (L. reuteri ATCC PTA 6475 and DSM 17938).',
    'Lait entier, inuline et cultures de fermentation (L. reuteri ATCC PTA 6475 et DSM 17938).',
    'Vollmilch, Inulin und Fermentationskulturen (L. reuteri ATCC PTA 6475 und DSM 17938).',
    'Volle melk, inuline en fermentatieculturen (L. reuteri ATCC PTA 6475 en DSM 17938).',
  ),
  'd0f7d060-09bc-4464-80a2-da501e3258a2': localized(
    'LECHE entera, azúcar de panela y cultivo de L. gasseri.',
    'Llet sencera, sucre de panela i cultiu de L. gasseri.',
    'Whole milk, panela sugar and L. gasseri culture.',
    'Lait entier, sucre panela et culture de L. gasseri.',
    'Vollmilch, Panela-Zucker und L. gasseri-Kultur.',
    'Volle melk, panelasuiker en L. gasseri-cultuur.',
  ),
  'd0f7d060-09bc-4464-80a2-da501e3258a3': localized(
    'LECHE entera, inulina y cultivo Shirota.',
    'Llet sencera, inulina i cultiu Shirota.',
    'Whole milk, inulin and Shirota culture.',
    'Lait entier, inuline et culture Shirota.',
    'Vollmilch, Inulin und Shirota-Kultur.',
    'Volle melk, inuline en Shirota-cultuur.',
  ),
  'd0f7d060-09bc-4464-80a2-da501e3258a4': localized(
    'LECHE entera, azúcar de panela y cultivos de fermentación (L. helveticus R0052 y B. longum R0175).',
    'Llet sencera, sucre de panela i cultius de fermentació (L. helveticus R0052 i B. longum R0175).',
    'Whole milk, panela sugar and fermentation cultures (L. helveticus R0052 and B. longum R0175).',
    'Lait entier, sucre panela et cultures de fermentation (L. helveticus R0052 et B. longum R0175).',
    'Vollmilch, Panela-Zucker und Fermentationskulturen (L. helveticus R0052 und B. longum R0175).',
    'Volle melk, panelasuiker en fermentatieculturen (L. helveticus R0052 en B. longum R0175).',
  ),
};
const summaries = [
  localized(
    'Fermento lácteo artesano con dos cepas de L. reuteri.',
    'Ferment lacti artesà amb dues soques de L. reuteri.',
    'Artisan fermented milk with two L. reuteri strains.',
    'Lait fermenté artisanal avec deux souches de L. reuteri.',
    'Handwerklich fermentierte Milch mit zwei L. reuteri-Stämmen.',
    'Ambachtelijk gefermenteerde melk met twee L. reuteri-stammen.',
  ),
  localized(
    'Fermento lácteo artesano con cultivo Gasseri.',
    'Ferment lacti artesà amb cultiu Gasseri.',
    'Artisan fermented milk with Gasseri culture.',
    'Lait fermenté artisanal avec culture Gasseri.',
    'Handwerklich fermentierte Milch mit Gasseri-Kultur.',
    'Ambachtelijk gefermenteerde melk met Gasseri-cultuur.',
  ),
  localized(
    'Fermento lácteo artesano con cultivo Shirota.',
    'Ferment lacti artesà amb cultiu Shirota.',
    'Artisan fermented milk with Shirota culture.',
    'Lait fermenté artisanal avec culture Shirota.',
    'Handwerklich fermentierte Milch mit Shirota-Kultur.',
    'Ambachtelijk gefermenteerde melk met Shirota-cultuur.',
  ),
  localized(
    'Fermento lácteo artesano con cultivos Helveticus y B. longum.',
    'Ferment lacti artesà amb cultius Helveticus i B. longum.',
    'Artisan fermented milk with Helveticus and B. longum cultures.',
    'Lait fermenté artisanal avec cultures Helveticus et B. longum.',
    'Handwerklich fermentierte Milch mit Helveticus- und B. longum-Kulturen.',
    'Ambachtelijk gefermenteerde melk met Helveticus- en B. longum-culturen.',
  ),
];
function demo(
  slug: string,
  kind: CatalogKind,
  id: string,
  field: CatalogField,
  source: string,
  fallback: string,
) {
  if (slug !== 'noctiva') return undefined;
  if (kind === 'product') {
    const exact =
      field === 'description'
        ? yocoolDescriptions[id]
        : field === 'ingredients'
          ? yocoolIngredients[id]
          : undefined;
    if (exact?.es === source) return { ...exact, es: fallback };
    if (field === 'summary') {
      const summary = summaries.find((t) => t.es === source);
      if (summary) return summary;
    }
  }

  if (kind === 'extra' && (field === 'name' || field === 'label')) {
    const example = demoExtras[id]?.[field];
    if (example?.es === source) return example;
  }
  if (
    kind === 'product' &&
    field === 'ingredients' &&
    fallback === ingredients.es &&
    [
      'Leche entera, azúcar de panela, inulina, cultivos.',
      'LECHE entera, azúcar de panela, inulina, cultivos.',
      'Leche entera, azucar de panela, inulina, cultivos.',
      'LECHE entera, azucar de panela, inulina, cultivos.',
    ].includes(source)
  )
    return ingredients;
  if (
    kind === 'product' &&
    (field === 'summary' || field === 'description') &&
    source === premiumSummary.es
  )
    return premiumSummary;
  return undefined;
}
export function normalizeNoctivaIngredients(source: string) {
  return source
    .trim()
    .replace(/\bLECHE(?=\s)/g, (_word: string, offset: number) =>
      offset === 0 ? 'Leche' : 'leche',
    )
    .replace(/\bazucar\b/giu, (word) => (word[0] === 'A' ? 'Azúcar' : 'azúcar'));
}
export class CatalogCopy {
  private readonly rows = new Map<string, CatalogValues>();
  private readonly auto = new Map<string, { source: string; value: string }>();
  constructor(
    readonly slug: string,
    translations: readonly TranslationRow[] = [],
    automatic: readonly AutoTranslationRow[] = [],
  ) {
    for (const row of automatic)
      if (catalogLanguages.includes(row.language) && typeof row.value === 'string')
        this.auto.set(JSON.stringify([row.entity_kind, row.entity_id, row.field, row.language]), {
          source: row.source_text,
          value: row.value,
        });
    for (const row of translations) {
      if (!catalogLanguages.includes(row.language)) continue;
      try {
        this.rows.set(
          JSON.stringify([row.entity_kind, row.entity_id, row.language]),
          JSON.parse(row.data),
        );
      } catch {
        /* malformed legacy data is never displayed */
      }
    }
  }
  variants(
    kind: CatalogKind,
    id: string,
    field: CatalogField,
    source: string,
    fallback = source,
  ): LocalizedVariants {
    const example = demo(this.slug, kind, id, field, source, fallback);
    return Object.fromEntries(
      catalogLanguages.map((lang) => {
        const current = this.rows.get(JSON.stringify([kind, id, lang]))?.[field];
        if (current?.source === source && typeof current.value === 'string')
          return [lang, current.value || fallback];
        const generated = this.auto.get(JSON.stringify([kind, id, field, lang]));
        if (generated?.source === source && generated.value) return [lang, generated.value];
        return [lang, example?.[lang] || fallback];
      }),
    ) as LocalizedVariants;
  }
  reviewState(kind: CatalogKind, id: string, field: CatalogField, source: string, lang: Language) {
    const manual = this.rows.get(JSON.stringify([kind, id, lang]))?.[field];
    if (manual?.source !== undefined && manual.source !== source) return 'stale-manual';
    if (manual?.source === source) return 'manual';
    if (this.auto.get(JSON.stringify([kind, id, field, lang]))?.source === source)
      return 'automatic';
    return 'original';
  }
  markup(
    kind: CatalogKind,
    id: string,
    field: CatalogField,
    source: string,
    fallback = source,
    tag = 'span',
  ) {
    const values = this.variants(kind, id, field, source, fallback);
    // The marker is omitted when every locale is identical.
    if (Object.values(values).every((v) => v === fallback)) return escapeCatalog(fallback);
    const original =
      field === 'ingredients' &&
      catalogLanguages.some((lang) => {
        const state = this.reviewState(kind, id, field, source, lang);
        return (state === 'automatic' || state === 'stale-manual') && values[lang] !== fallback;
      })
        ? '<small class="catalog-original">Original: ' + escapeCatalog(source) + '</small>'
        : '';
    return (
      '<' +
      tag +
      ' ' +
      variantAttr(values) +
      '>' +
      escapeCatalog(values.es) +
      '</' +
      tag +
      '>' +
      original
    );
  }
  attr(kind: CatalogKind, id: string, field: CatalogField, source: string) {
    return escapeCatalog(JSON.stringify(this.variants(kind, id, field, source)));
  }
}
export const missingCatalogSchema = (error: unknown) =>
  /no such table:\s*(?:main\.)?store_catalog_translations\b/i.test(String(error));
export async function readCatalogCopy(db: Database, slug: string, ids?: readonly string[]) {
  // IDs are supplied by catalog/detail/cart reads, never by client form fields.
  if (ids && !ids.length) return new CatalogCopy(slug);
  try {
    const { results } = await db
      .prepare(
        'SELECT entity_kind,entity_id,language,data FROM store_catalog_translations WHERE store_slug=?' +
          (ids ? ' AND entity_id IN (SELECT value FROM json_each(?))' : ''),
      )
      .bind(slug, ...(ids ? [JSON.stringify(ids)] : []))
      .all<TranslationRow>();
    let automatic: AutoTranslationRow[] = [];
    try {
      automatic = (
        await db
          .prepare(
            `SELECT j.entity_kind,j.entity_id,j.field,j.language,j.source_text,j.value
        FROM store_catalog_translation_jobs j JOIN store_catalog_translation_settings g ON g.store_slug=j.store_slug AND g.revision=j.revision
        WHERE j.store_slug=? AND j.status='done' AND j.value IS NOT NULL` +
              (ids ? ' AND j.entity_id IN (SELECT value FROM json_each(?))' : ''),
          )
          .bind(slug, ...(ids ? [JSON.stringify(ids)] : []))
          .all<AutoTranslationRow>()
      ).results;
    } catch (error) {
      if (
        !/no such table:\s*(?:main\.)?store_catalog_translation_(?:jobs|settings)\b/i.test(
          String(error),
        )
      )
        throw error;
    }
    return new CatalogCopy(slug, results, automatic);
  } catch (error) {
    if (!missingCatalogSchema(error)) throw error;
    return new CatalogCopy(slug);
  }
}
