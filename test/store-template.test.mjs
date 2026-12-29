import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, origin } from './shop-fixture.mjs';
const categories = [
  'Cafeterías',
  'Restaurantes',
  'Heladerías',
  'Pastelerías',
  'Hamburgueserías',
  'Fermentos',
  'Bar / coctelería',
];
import { categoryProfile } from '../src/store-template.ts';

test('alta manual por categoría: perfil reutilizable, sin catálogo ni identidad de demostración', async () => {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = 'admin@example.com';
  try {
    async function login(subject, email, customer = false) {
      const start = await request('/auth/google' + (customer ? '?modo=cliente' : ''));
      const response = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(start.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
        1_000_000,
        async () => ({ subject, email }),
      );
      return response.headers.getSetCookie().at(-1).split(';')[0];
    }
    const admin = await login('template-admin', 'admin@example.com'),
      client = await login('template-client', 'client@example.com', true);
    const headers = { Cookie: admin, Origin: origin };
    const post = (name, category) =>
      request('/mis-tiendas/nueva', {
        method: 'POST',
        headers,
        body: new URLSearchParams({ name, category }),
      });
    assert.equal(categories.length, 7);
    const form = await request('/mis-tiendas/nueva', { headers });
    assert.equal(form.status, 303);
    assert.equal(form.headers.get('Location'), '/mis-tiendas/nueva/importar');
    assert.equal((await post('Inválida', 'Ropa')).status, 422);
    for (const [i, category] of categories.entries()) {
      const slug = 'prueba-' + i,
        profile = categoryProfile(category);
      const response = await post('Prueba ' + i, category);
      assert.equal(response.status, 303, await response.clone().text());
      assert.equal(
        raw
          .prepare('SELECT directory_category FROM store_operating_settings WHERE store_slug=?')
          .get(slug).directory_category,
        category,
      );
      assert.equal(
        raw.prepare('SELECT count(*) n FROM store_products WHERE store_slug=?').get(slug).n,
        0,
      );
      const shop = await request('/comprar/' + slug, { headers: { Cookie: client } });
      assert.equal(shop.status, 200);
      const html = await shop.text();
      assert.match(html, new RegExp('Prueba ' + i));
      assert.match(html, /marca\/tema\.css/);
      assert.doesNotMatch(html, /Yocool|Brasa &amp; Barrio/);
      const css = await request('/comprar/' + slug + '/marca/tema.css', {
        headers: { Cookie: client },
      });
      assert.equal(css.status, 200);
      assert.ok((await css.text()).includes(profile.color));
      const merchant = await request('/tiendas/' + slug + '/tema.css', { headers });
      assert.equal(merchant.status, 200);
      assert.ok((await merchant.text()).includes(profile.background));
      assert.equal((await post('Prueba ' + i, category)).status, 409);
    }
    assert.equal(
      (await request('/tiendas/prueba-0/tema.css', { headers: { Cookie: client } })).status,
      303,
    );
    const directory = await (await request('/comprar', { headers: { Cookie: client } })).text();
    assert.match(directory, /value="@favoritas" selected/);
    assert.match(directory, /data-category="Bar \/ coctelería"/);
    assert.match(directory, /data-motif="cocktail"/);
  } finally {
    raw.close();
  }
});
