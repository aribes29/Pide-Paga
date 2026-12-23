import assert from 'node:assert/strict';
import test from 'node:test';
import { backLink } from '../src/back-link.ts';

test('el enlace de vuelta conserva la consulta y el ancla, y evita marcado en el texto', () => {
  const html = backLink(
    '/comprar/brasa-y-barrio?pagina=2&punto=123#customer-products',
    'Volver a <Brasa>',
  );
  assert.match(html, /href="\/comprar\/brasa-y-barrio\?pagina=2&amp;punto=123#customer-products"/);
  assert.match(html, /<span>Volver a &lt;Brasa&gt;<\/span>/);
  assert.match(html, /<svg aria-hidden="true" focusable="false"/);
  assert.doesNotMatch(html, /data-close-cart/);
});

test('la vuelta del carrito conserva el enlace normal y el cierre sin recarga', () => {
  const html = backLink('/comprar/noctiva#customer-products', 'Volver a la carta', 'cart');
  assert.match(html, /href="\/comprar\/noctiva#customer-products" data-close-cart/);
});
