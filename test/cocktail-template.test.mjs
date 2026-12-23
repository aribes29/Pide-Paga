import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categoryProfile, categoryFromOnboarding, templateArt } from '../src/store-template.ts';
import {
  combinar,
  plantillaPara,
  tipoDeclarado,
  validarPublicacion,
} from '../src/onboarding/catalogo.mjs';
import { leerTexto } from '../src/onboarding/texto.mjs';
import { interpretarImagen } from '../src/onboarding/ocr-interpretar.mjs';
import { translations } from '../src/language-dictionary.ts';
import { extraTranslations } from '../src/language-extra-dictionary.ts';

const category = 'Bar / coctelería';
test('perfil neutral de bar / coctelería independiente de los perfiles existentes', () => {
  const profile = categoryProfile(category);
  assert.ok(profile);
  assert.equal(profile.key, 'cocktail');
  assert.equal(profile.label, 'BAR / COCTELERÍA');
  assert.equal(profile.color, '#124E51');
  assert.equal(profile.background, '#F6EFE3');
  assert.equal(categoryFromOnboarding('cocteleria'), category);
  assert.equal(plantillaPara('cocteleria'), 'general');
  assert.match(templateArt(profile.key), /<svg/);
  assert.match(templateArt(profile.key), /<path/);
  assert.doesNotMatch(templateArt(profile.key), /NOCTIVA|Brasa|www\./);
  assert.equal(categoryProfile('Hamburgueserías').key, 'brasa');
  assert.equal(categoryProfile('Licores y bebidas'), null);
});
test('el texto de la carta propone el nuevo tipo sin inventar ni publicar productos', () => {
  for (const name of ['Bar', 'Coctelería', 'Bar/coctelería', 'Chiringuito', 'Cocktail bar']) {
    assert.equal(tipoDeclarado(name), 'cocteleria');
  }
  assert.equal(tipoDeclarado('Licores y bebidas'), 'bebidas');
  const draft = combinar([
    leerTexto(
      'Nombre: Local de prueba\nTipo: Coctelería\n# Sin alcohol\nBebida de prueba - 4,00 €',
      'texto',
    ),
  ]);
  assert.equal(draft.tienda.tipo, 'cocteleria');
  assert.equal(draft.plantilla, 'general');
  assert.equal(draft.productos.length, 1);
  assert.equal(draft.productos[0].nombre, 'Bebida de prueba');
  assert.equal(draft.productos[0].categoria, 'Sin alcohol');
  assert.match(validarPublicacion(draft).join(' '), /Confirma que has revisado/);
  assert.deepEqual(validarPublicacion({ ...draft, confirmados: true }), []);
});
test('OCR propone coctelería por secciones y deja confirmación explícita', () => {
  const line = (text, y) => ({
    text,
    words: [{ x: 10, y, width: 100, height: 20 }],
  });
  const result = interpretarImagen(
    { lineas: [line('Cócteles', 10), line('Bebida de prueba 4,00 €', 60)], ancho: 420, alto: 620 },
    'carta.png',
  );
  assert.equal(result.tienda.tipo, 'cocteleria');
  assert.match(result.dudas.join(' '), /Confirma el tipo de comercio/);
  assert.equal(result.productos.length, 1);
  const restaurant = interpretarImagen(
    {
      lineas: [line('Entrantes', 10), line('Principales', 40), line('Cócteles', 70)],
      ancho: 420,
      alto: 620,
    },
    'carta-restaurante.png',
  );
  assert.equal(restaurant.tienda.tipo, 'restaurante');
});
test('la categoría y la cabecera tienen las cinco traducciones además del original español', () => {
  for (const key of [category, 'BAR / COCTELERÍA']) {
    for (const language of ['ca', 'en']) assert.ok(translations[key][language]);
    for (const language of ['fr', 'de', 'nl']) assert.ok(extraTranslations[key][language]);
  }
});
