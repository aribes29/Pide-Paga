import { ProductCategories } from './adapters/d1-product-categories.js';
import { categoryName, isNewCategory } from './application/product-category.js';
import type { Database } from './d1.js';
import { readBody } from './read-body.js';

const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );
type Scope = Readonly<{ slug: string; tokenHash: string; now: number }>;
type Reply = (body: BodyInit | null, status?: number, headers?: Record<string, string>) => Response;
export async function productCategoryRoute(
  req: Request,
  db: Database,
  scope: Scope,
  reply: Reply,
  page: (body: string) => string,
) {
  const repo = new ProductCategories(db);
  const base = '/tiendas/' + encodeURIComponent(scope.slug);
  const path = base + '/categorias-productos';
  const render = async (
    status = 200,
    error = '',
    target?: { previous?: string; attempted: string },
  ) => {
    const rows = await repo.list(scope);
    const content = rows
      .map(
        ({ name, products }) =>
          `<li><form method="post" action="${path}" class="compact-form"><input type="hidden" name="previous" value="${escape(name)}"><label><span data-i18n="Nombre de categoría">Nombre de categoría</span><input name="name" required maxlength="100" value="${escape(target?.previous === name ? target.attempted : name)}"${target?.previous === name ? ' autofocus aria-invalid="true" aria-describedby="category-error"' : ''}></label><small>${products} productos</small><button name="action" value="rename" data-i18n="Guardar">Guardar</button><button name="action" value="delete" formnovalidate class="danger-button" data-i18n="Eliminar categoría">Eliminar categoría</button></form></li>`,
      )
      .join('');
    return reply(
      page(
        `<section class="merchant-settings"><a href="${base}?vista=ajustes">Volver a ajustes</a><h2 data-i18n="Categorías de productos">Categorías de productos</h2>${error ? `<p id="category-error" class="notice error" role="alert" data-i18n="${escape(error)}">${escape(error)}</p>` : ''}<form action="${path}" method="post" class="compact-form"><label><span data-i18n="Nueva categoría">Nueva categoría</span><input name="name" required maxlength="100"${target && target.previous === undefined ? ' autofocus aria-invalid="true" aria-describedby="category-error" value="' + escape(target.attempted) + '"' : ''}></label><button name="action" value="create" data-i18n="Añadir categoría">Añadir categoría</button></form><ul class="recent">${content}</ul></section>`,
      ),
      status,
      {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'same-origin',
      },
    );
  };
  if (req.method === 'GET') return render();
  if (req.method !== 'POST') return reply(null, 405, { Allow: 'GET, POST' });
  const site = req.headers.get('Sec-Fetch-Site');
  if (
    req.headers.get('Origin') !== new URL(req.url).origin ||
    (site !== null && site !== 'same-origin')
  )
    return reply(null, 403);
  if (req.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/x-www-form-urlencoded')
    return reply(null, 415);
  const body = await readBody(req, 2048);
  if (typeof body === 'number') return reply(null, body);
  const values = new URLSearchParams(await body.text());
  const one = (key: string) => (values.getAll(key).length === 1 ? values.get(key) : null);
  const action = one('action'),
    name = categoryName(one('name')),
    old = categoryName(one('previous'));
  if (action === 'delete' && old) {
    if (!(await repo.remove(scope, old))) {
      const existing = (await repo.list(scope)).find((c) => c.name === old);
      return render(
        409,
        existing?.products
          ? 'La categoría todavía tiene productos, no se puede eliminar. Reasigna sus productos primero.'
          : 'La categoría ya no está disponible.',
      );
    }
  } else if (name && isNewCategory(name) && action === 'create') {
    if (!(await repo.create(scope, name)))
      return render(409, 'La categoría ya existe o no está disponible.', { attempted: name });
  } else if (name && isNewCategory(name) && old && action === 'rename') {
    if (!(await repo.rename(scope, old, name)))
      return render(409, 'La categoría ya existe o no está disponible.', {
        previous: old,
        attempted: name,
      });
  } else
    return render(
      422,
      'Introduce una categoría de producto válida.',
      action === 'create' || (action === 'rename' && old)
        ? {
            previous: action === 'rename' ? old! : undefined,
            attempted: (one('name') ?? '').slice(0, 100),
          }
        : undefined,
    );
  return reply(null, 303, { Location: path });
}
