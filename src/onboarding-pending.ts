import type { Database } from './d1.js';
import { readBody } from './read-body.js';
import { parseProductPrice, validateProduct } from './application/product.js';
import { categoryName, isNewCategory } from './application/product-category.js';
import { merchantPage } from './showcase.js';
import { languageAssets, languageSelector } from './language.js';

const escape = (x: unknown) =>
  String(x ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
const phrases = {
  es: [
    'Productos pendientes de revisión',
    'Productos pendientes',
    'Corrige los datos antes de mostrar los productos a clientes.',
    'Producto sin nombre',
    'Nombre',
    'Precio (€)',
    'Categoría',
    'Descripción',
    'Ingredientes',
    'Hay extras importados; revisa sus nombres y precios antes de confirmar.',
    'Extra',
    'Precio extra (€)',
    'Descartar extra',
    'Confirmo los datos y precios',
    'Guardar producto validado',
    'No quedan productos pendientes.',
    'Volver a productos',
    'Comprueba los datos del formulario.',
    'Escribe un nombre de entre 1 y 120 caracteres.',
    'Escribe una descripción de entre 1 y 1000 caracteres.',
    'Los ingredientes no pueden superar los 1000 caracteres.',
    'Indica un precio en euros mayor que cero, con hasta dos decimales.',
    'Confirma la categoría del producto.',
    'Confirma los datos y precios.',
    'Confirma los precios y nombres de los extras.',
    'Conserva hasta ocho extras; puedes descartar los demás.',
    'Ya existe un producto con ese nombre y categoría.',
    'El producto cambió mientras lo revisabas. Comprueba los datos.',
    'No se pudo validar la foto. Puedes descartarla.',
    'Descartar foto importada',
  ],
  ca: [
    'Productes pendents de revisió',
    'Productes pendents',
    'Corregeix les dades abans de mostrar els productes als clients.',
    'Producte sense nom',
    'Nom',
    'Preu (€)',
    'Categoria',
    'Descripció',
    'Ingredients',
    'Hi ha extres importats; revisa els noms i preus abans de confirmar.',
    'Extra',
    'Preu extra (€)',
    'Descartar extra',
    'Confirmo les dades i preus',
    'Desar producte validat',
    'No queden productes pendents.',
    'Tornar als productes',
    'Comprova les dades del formulari.',
    'Escriu un nom d’entre 1 i 120 caràcters.',
    'Escriu una descripció d’entre 1 i 1000 caràcters.',
    'Els ingredients no poden superar els 1000 caràcters.',
    'Indica un preu en euros superior a zero, amb dos decimals com a màxim.',
    'Confirma la categoria del producte.',
    'Confirma les dades i preus.',
    'Confirma els preus i noms dels extres.',
    'Conserva fins a vuit extres; pots descartar els altres.',
    'Ja existeix un producte amb aquest nom i categoria.',
    'El producte ha canviat mentre el revisaves. Comprova les dades.',
    'No s’ha pogut validar la foto. Pots descartar-la.',
    'Descartar foto importada',
  ],
  en: [
    'Products awaiting review',
    'Pending products',
    'Correct the details before showing products to customers.',
    'Unnamed product',
    'Name',
    'Price (€)',
    'Category',
    'Description',
    'Ingredients',
    'Review the names and prices of imported extras before confirming.',
    'Extra',
    'Extra price (€)',
    'Discard extra',
    'I confirm the details and prices',
    'Save validated product',
    'No pending products remain.',
    'Back to products',
    'Check the form details.',
    'Enter a name between 1 and 120 characters.',
    'Enter a description between 1 and 1000 characters.',
    'Ingredients cannot exceed 1000 characters.',
    'Enter a price in euros above zero, with up to two decimals.',
    'Confirm the product category.',
    'Confirm the details and prices.',
    'Confirm the names and prices of extras.',
    'Keep up to eight extras; discard the others.',
    'A product with this name and category already exists.',
    'The product changed while you were reviewing it. Check the details.',
    'The photo could not be validated. You can discard it.',
    'Discard imported photo',
  ],
  fr: [
    'Produits à vérifier',
    'Produits en attente',
    'Corrigez les données avant de montrer les produits aux clients.',
    'Produit sans nom',
    'Nom',
    'Prix (€)',
    'Catégorie',
    'Description',
    'Ingrédients',
    'Vérifiez les noms et les prix des suppléments importés avant de confirmer.',
    'Supplément',
    'Prix du supplément (€)',
    'Supprimer le supplément',
    'Je confirme les données et les prix',
    'Enregistrer le produit validé',
    'Aucun produit en attente.',
    'Retour aux produits',
    'Vérifiez les données du formulaire.',
    'Saisissez un nom de 1 à 120 caractères.',
    'Saisissez une description de 1 à 1000 caractères.',
    'Les ingrédients ne peuvent pas dépasser 1000 caractères.',
    'Saisissez un prix en euros supérieur à zéro, avec deux décimales au maximum.',
    'Confirmez la catégorie du produit.',
    'Confirmez les données et les prix.',
    'Confirmez les noms et les prix des suppléments.',
    'Conservez jusqu’à huit suppléments ; supprimez les autres.',
    'Un produit de ce nom et de cette catégorie existe déjà.',
    'Le produit a changé pendant la vérification. Vérifiez les données.',
    'La photo n’a pas pu être validée. Vous pouvez la supprimer.',
    'Supprimer la photo importée',
  ],
  de: [
    'Produkte zur Prüfung',
    'Offene Produkte',
    'Korrigieren Sie die Angaben, bevor Sie Produkte Kunden anzeigen.',
    'Unbenanntes Produkt',
    'Name',
    'Preis (€)',
    'Kategorie',
    'Beschreibung',
    'Zutaten',
    'Prüfen Sie Namen und Preise importierter Extras vor der Bestätigung.',
    'Extra',
    'Preis des Extras (€)',
    'Extra verwerfen',
    'Ich bestätige Angaben und Preise',
    'Geprüftes Produkt speichern',
    'Keine offenen Produkte mehr.',
    'Zurück zu Produkten',
    'Prüfen Sie die Formularangaben.',
    'Geben Sie einen Namen mit 1 bis 120 Zeichen ein.',
    'Geben Sie eine Beschreibung mit 1 bis 1000 Zeichen ein.',
    'Zutaten dürfen höchstens 1000 Zeichen enthalten.',
    'Geben Sie einen Europreis über null mit bis zu zwei Dezimalstellen ein.',
    'Bestätigen Sie die Produktkategorie.',
    'Bestätigen Sie die Angaben und Preise.',
    'Bestätigen Sie Namen und Preise der Extras.',
    'Behalten Sie bis zu acht Extras; verwerfen Sie die übrigen.',
    'Ein Produkt mit diesem Namen und dieser Kategorie existiert bereits.',
    'Das Produkt wurde während der Prüfung geändert. Prüfen Sie die Angaben.',
    'Das Foto konnte nicht validiert werden. Sie können es verwerfen.',
    'Importiertes Foto verwerfen',
  ],
  nl: [
    'Producten ter controle',
    'Openstaande producten',
    'Corrigeer de gegevens voordat je producten aan klanten toont.',
    'Product zonder naam',
    'Naam',
    'Prijs (€)',
    'Categorie',
    'Beschrijving',
    'Ingrediënten',
    'Controleer de namen en prijzen van geïmporteerde extra’s voordat je bevestigt.',
    'Extra',
    'Prijs extra (€)',
    'Extra verwijderen',
    'Ik bevestig de gegevens en prijzen',
    'Gecontroleerd product opslaan',
    'Geen openstaande producten meer.',
    'Terug naar producten',
    'Controleer de formuliergegevens.',
    'Voer een naam van 1 tot 120 tekens in.',
    'Voer een beschrijving van 1 tot 1000 tekens in.',
    'Ingrediënten mogen maximaal 1000 tekens bevatten.',
    'Voer een prijs in euro boven nul met maximaal twee decimalen in.',
    'Bevestig de productcategorie.',
    'Bevestig de gegevens en prijzen.',
    'Bevestig de namen en prijzen van de extra’s.',
    'Bewaar maximaal acht extra’s; verwijder de overige.',
    'Een product met deze naam en categorie bestaat al.',
    'Het product is tijdens de controle gewijzigd. Controleer de gegevens.',
    'De foto kon niet worden gevalideerd. Je kunt deze verwijderen.',
    'Geïmporteerde foto verwijderen',
  ],
} as const;
const translated = (index: number, tag = 'span') => {
  const variants = Object.fromEntries(
    Object.entries(phrases).map(([lang, items]) => [lang, items[index]]),
  );
  return (
    '<' +
    tag +
    ' data-i18n-variants="' +
    escape(JSON.stringify(variants)) +
    '">' +
    escape(phrases.es[index]) +
    '</' +
    tag +
    '>'
  );
};
const owner = `EXISTS(SELECT 1 FROM merchant_account_sessions a JOIN store_memberships m
  ON m.google_subject=a.google_subject WHERE m.store_slug=? AND m.access_role='owner'
  AND a.token_hash=? AND a.idle>? AND a.absolute>?)`;
type Reply = (body: BodyInit | null, status?: number, headers?: Record<string, string>) => Response;
type Row = { id: string; payload_json: string };
export async function pendingLink(db: Database, slug: string, token: string, now: number) {
  const count = await db
    .prepare(
      'SELECT COUNT(*) AS n FROM store_onboarding_pending_products WHERE store_slug=? AND ' + owner,
    )
    .bind(slug, slug, token, now, now)
    .first<{ n: number }>();
  return count?.n
    ? '<p><a href="/tiendas/' +
        escape(slug) +
        '/productos/pendientes">' +
        translated(0) +
        ' (' +
        count.n +
        ')</a></p>'
    : '';
}

export async function pendingProducts(
  req: Request,
  db: Database,
  shop: { slug: string; name: string },
  token: string,
  now: number,
  reply: Reply,
) {
  const { slug } = shop;
  const auth = [slug, token, now, now] as const;
  const base = '/tiendas/' + slug;
  const url = new URL(req.url);
  const headers = {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'same-origin',
    'Content-Security-Policy':
      "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  };
  let attempted: URLSearchParams | undefined;
  const page = async (error?: number, status = 200, focus?: string) => {
    const rows = await db
      .prepare(
        'SELECT id,payload_json FROM store_onboarding_pending_products WHERE store_slug=? AND ' +
          owner +
          ' ORDER BY id',
      )
      .bind(slug, ...auth)
      .all<Row>();
    const body = rows.results
      .map((row, i) => {
        const p = JSON.parse(row.payload_json);
        const candidates = Array.isArray(p.preciosCandidatos) ? p.preciosCandidatos : [];
        const attempt = attempted?.get('id') === row.id ? attempted : undefined;
        const field = (name: string, fallback: unknown) => attempt?.get(name) ?? fallback;
        const invalid = (name: string) =>
          attempt && focus === name
            ? ' autofocus aria-invalid="true" aria-describedby="pending-error-' +
              escape(row.id) +
              '"'
            : '';
        const issue = (name: string) =>
          attempt && focus === name && error !== undefined
            ? '<p class="notice error" role="alert" id="pending-error-' +
              escape(row.id) +
              '">' +
              translated(error) +
              '</p>'
            : '';
        const input = (name: string, label: number, fallback: unknown, attrs = '') =>
          '<label>' +
          translated(label) +
          '<input name="' +
          escape(name) +
          '"' +
          invalid(name) +
          ' ' +
          attrs +
          ' value="' +
          escape(field(name, fallback)) +
          '"></label>' +
          issue(name);
        const textarea = (name: string, label: number, fallback: unknown, attrs = '') =>
          '<label>' +
          translated(label) +
          '<textarea name="' +
          escape(name) +
          '"' +
          invalid(name) +
          ' ' +
          attrs +
          '>' +
          escape(field(name, fallback)) +
          '</textarea></label>' +
          issue(name);
        return (
          '<details class="product-section"' +
          (attempt || rows.results.length === 1 || (!attempted && i === 0) ? ' open' : '') +
          '><summary>' +
          (p.nombre ? escape(p.nombre) : translated(3)) +
          '</summary>' +
          candidates
            .map(
              (c: Record<string, unknown>) =>
                '<p>' +
                escape(c.original || c.precio) +
                ' · ' +
                escape(c.fuente) +
                ' ' +
                escape(c.cita) +
                '</p>',
            )
            .join('') +
          '<form method="post" data-full-navigation><input type="hidden" name="id" value="' +
          escape(row.id) +
          '">' +
          input('name', 4, p.nombre, 'required maxlength="120"') +
          input('category', 6, p.categoria, 'required maxlength="100"') +
          input(
            'price',
            5,
            p.precioConflicto ? '' : p.precio,
            'required inputmode="decimal" maxlength="12"',
          ) +
          textarea(
            'description',
            7,
            p.descripcion || p.nombre,
            'required maxlength="1000" rows="2"',
          ) +
          textarea('ingredients', 8, p.ingredientes, 'maxlength="1000" rows="2"') +
          (p.foto
            ? '<label><input type="checkbox" name="discard-photo"' +
              invalid('discard-photo') +
              (attempt?.get('discard-photo') === 'on' ? ' checked' : '') +
              '>' +
              translated(29) +
              '</label>' +
              issue('discard-photo')
            : '') +
          (Array.isArray(p.extras) && p.extras.length
            ? '<p>' +
              translated(9) +
              '</p>' +
              p.extras
                .map(
                  (x: Record<string, unknown>, i: number) =>
                    '<div>' +
                    translated(10) +
                    ' ' +
                    (i + 1) +
                    '</div>' +
                    input('extra-name-' + i, 4, x.nombre, 'maxlength="100"') +
                    input('extra-price-' + i, 11, x.precio, 'inputmode="decimal"') +
                    '<label><input type="checkbox" name="extra-remove-' +
                    i +
                    '"' +
                    invalid('extra-remove-' + i) +
                    (attempt?.get('extra-remove-' + i) === 'on' ? ' checked' : '') +
                    '>' +
                    translated(12) +
                    '</label>' +
                    issue('extra-remove-' + i),
                )
                .join('')
            : '') +
          '<label><input type="checkbox" name="confirm" required' +
          invalid('confirm') +
          (attempt?.get('confirm') === 'on' ? ' checked' : '') +
          '>' +
          translated(13) +
          '</label>' +
          issue('confirm') +
          '<button type="submit">' +
          translated(14) +
          '</button></form></details>'
        );
      })
      .join('');
    return reply(
      merchantPage(
        shop.name,
        phrases.es[1],
        (slug === 'noctiva' ? '' : languageAssets) +
          languageSelector +
          translated(1, 'h2') +
          translated(2, 'p') +
          (error !== undefined && !focus ? '<p role="alert">' + translated(error) + '</p>' : '') +
          (body || translated(15, 'p')) +
          '<p><a href="' +
          base +
          '">' +
          translated(16) +
          '</a></p>',
        { nav: { slug, active: 'products', canManage: true }, quietHeading: true },
      ),
      status,
      headers,
    );
  };
  if (req.method === 'GET') return page();
  if (req.method !== 'POST') return reply(null, 405);
  const site = req.headers.get('Sec-Fetch-Site');
  if (req.headers.get('Origin') !== url.origin || (site !== null && site !== 'same-origin'))
    return reply(null, 403);
  if (req.headers.get('Content-Type')?.split(';')[0] !== 'application/x-www-form-urlencoded')
    return reply(null, 415);
  const body = await readBody(req, 48_000);
  if (typeof body === 'number') return reply(null, body);
  const values = new URLSearchParams(await body.text());
  attempted = values;
  const id = values.get('id') || '';
  if (!/^[a-f0-9-]{36}$/.test(id)) return reply(null, 400);
  const row = await db
    .prepare(
      'SELECT id,payload_json FROM store_onboarding_pending_products WHERE store_slug=? AND id=? AND ' +
        owner,
    )
    .bind(slug, id, ...auth)
    .first<Row>();
  if (!row) return reply(null, 404);
  const data = JSON.parse(row.payload_json);
  const form = new FormData();
  for (const key of ['name', 'category', 'price', 'description', 'ingredients']) {
    if (values.getAll(key).length !== 1) return page(17, 422, key);
    form.set(key, values.get(key)!);
  }
  if (data.foto && values.get('discard-photo') !== 'on') {
    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(data.foto);
    if (match)
      form.set(
        'photo',
        new File([Uint8Array.from(atob(match[2]), (c) => c.charCodeAt(0))], 'imported', {
          type: match[1],
        }),
      );
  }
  const validated = await validateProduct(form);
  const category = categoryName(values.get('category'));
  if (!values.get('name')?.trim() || values.get('name')!.trim().length > 120)
    return page(18, 422, 'name');
  if (!category || !isNewCategory(category)) return page(22, 422, 'category');
  if (!parseProductPrice(values.get('price') || '')) return page(21, 422, 'price');
  if (!values.get('description')?.trim() || values.get('description')!.trim().length > 1000)
    return page(19, 422, 'description');
  if ((values.get('ingredients') || '').trim().length > 1000) return page(20, 422, 'ingredients');
  if (!('product' in validated)) return page(28, 422, data.foto ? 'discard-photo' : undefined);
  const p = validated.product;
  const extras = Array.isArray(data.extras) ? data.extras : [];
  const checked = [];
  for (let i = 0; i < extras.length; i++) {
    if (values.get('extra-remove-' + i) === 'on') continue;
    const name = values.get('extra-name-' + i)?.trim() || '';
    const raw = values.get('extra-price-' + i)?.trim() || '';
    const m = /^(\d{1,5})(?:[,.](\d{1,2}))?$/.exec(raw);
    if (!name || name.length > 100 || !m)
      return page(24, 422, !name || name.length > 100 ? 'extra-name-' + i : 'extra-price-' + i);
    checked.push({ name, price: Number(m[1]) * 100 + Number((m[2] || '').padEnd(2, '0')) });
  }
  if (checked.length > 8) return page(25, 422, 'extra-remove-' + (extras.length - 1));
  if (values.get('confirm') !== 'on') return page(23, 422, 'confirm');
  const existing = await db
    .prepare(
      'SELECT id FROM store_products WHERE store_slug=? AND deleted_at IS NULL AND name=? AND catalog_category=?',
    )
    .bind(slug, p.name, category)
    .first();
  if (existing) return page(26, 422, 'name');
  const created = crypto.randomUUID();
  const gate =
    'EXISTS(SELECT 1 FROM store_onboarding_pending_products WHERE store_slug=? AND id=? AND payload_json=?) AND ' +
    owner;
  const gated = [slug, id, row.payload_json, ...auth] as const;
  await db.batch([
    db
      .prepare(
        `INSERT INTO store_products(id,store_slug,name,description,ingredients,price_cents,created_at,catalog_category,photo,photo_type,catalog_visible,stock_units,sale_units,digital_orderable)
      SELECT ?,?,?,?,?,?,?,?,?,?,1,0,0,(CASE WHEN (SELECT order_mode FROM stores WHERE slug=?)='full' THEN 1 ELSE ? END) WHERE ` +
          gate +
          ' AND NOT EXISTS(SELECT 1 FROM store_products WHERE store_slug=? AND deleted_at IS NULL AND name=? AND catalog_category=?)',
      )
      .bind(
        created,
        slug,
        p.name,
        p.description,
        p.ingredients,
        p.priceCents,
        now,
        category,
        p.photo,
        p.photoType,
        slug,
        data.orderable ? 1 : 0,
        ...gated,
        slug,
        p.name,
        category,
      ),
    ...checked.map((e, i) =>
      db
        .prepare(
          'INSERT INTO store_product_extras(product_id,id,name,price_cents) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM store_products WHERE id=?)',
        )
        .bind(created, 'import-' + i, e.name, e.price, created),
    ),
    db
      .prepare(
        'DELETE FROM store_onboarding_pending_products WHERE store_slug=? AND id=? AND EXISTS(SELECT 1 FROM store_products WHERE id=?) AND ' +
          owner,
      )
      .bind(slug, id, created, ...auth),
  ]);
  if (
    !(await db
      .prepare('SELECT id FROM store_products WHERE id=? AND store_slug=?')
      .bind(created, slug)
      .first())
  )
    return page(27, 409);
  return reply(null, 303, { Location: base + '/productos/pendientes' });
}
