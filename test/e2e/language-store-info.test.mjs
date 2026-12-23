import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { setup, origin } from '../shop-fixture.mjs';

test(
  'modal, detalle, checkout y avisos en los seis idiomas conservan contenido y valores',
  { timeout: 180_000 },
  async () => {
    const { request, raw, env } = setup();
    let browser;
    try {
      const id = crypto.randomUUID(),
        single = crypto.randomUUID(),
        point = crypto.randomUUID();
      const now = Date.parse('2026-03-16T20:00:00Z');
      const hours = Object.fromEntries(
        ['mon', 'tue', 'wed', 'thu', 'fri'].map((day) => [
          day,
          {
            closed: false,
            first: { start: '10:00', end: '14:30' },
            second: { start: '16:00', end: '20:00' },
          },
        ]),
      );
      raw
        .prepare(
          "INSERT INTO store_operating_settings (store_slug,address,latitude,longitude,home_delivery,radius_km,shipping_cents,free_shipping_cents,hours_json,contact_phone,payment_json) VALUES ('noctiva','Reus',41.15,1.10,1,2,200,3000,?,'612345678',?)",
        )
        .run(
          JSON.stringify(hours),
          JSON.stringify([
            { id: 'cash', recipient: '', instructions: '' },
            { id: 'bizum', recipient: '612345678', instructions: '' },
          ]),
        );
      const product = raw.prepare(
        "INSERT INTO store_products(id,store_slug,name,description,ingredients,price_cents,created_at,stock_units,sale_units,catalog_visible) VALUES (?,'noctiva',?,'Descripcion del comercio','Leche original',450,1,?,?,1)",
      );
      product.run(id, 'Yocool Original Reuteri', 3, 3);
      product.run(single, 'Yocool Shirota', 1, 1);
      raw.exec(
        "INSERT INTO store_extras(store_slug,id,name,label,price_cents,active,sold_out) VALUES ('noctiva','_test','ninguno','ninguno',25,1,0)",
      );
      raw
        .prepare(
          "INSERT INTO delivery_points(id,store_slug,kind,code,name,address) VALUES (?,'noctiva','pickup','RECOGIDA-01','Punto del comercio','Direccion original')",
        )
        .run(point);
      const start = await request('/auth/google?modo=cliente', {}, now);
      const login = await request(
        '/auth/google/callback?code=fixture&state=' +
          new URL(start.headers.get('Location')).searchParams.get('state'),
        { headers: { Cookie: start.headers.getSetCookie()[0].split(';')[0] } },
        now,
        async () => ({ subject: 'info-translation-client', email: 'cliente@example.com' }),
      );
      const cookie = login.headers.getSetCookie().at(-1).split(';')[0];
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
      });
      const context = await browser.newContext({
        locale: 'en-GB',
        viewport: { width: 360, height: 800 },
        reducedMotion: 'reduce',
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.route('**/*', async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        const options = {
          method: req.method(),
          headers: { ...req.headers(), cookie },
          body: req.postDataBuffer() ?? undefined,
        };
        const response =
          (await request(url.pathname + url.search, options, now)) ??
          (await worker.fetch(new Request(url, options), env));
        return route.fulfill({
          status: response.status,
          headers: Object.fromEntries(response.headers),
          body: Buffer.from(await response.arrayBuffer()),
        });
      });
      const details = origin + '/comprar/noctiva/productos/';
      const cases = [
        [
          'es',
          'Información de la tienda',
          'TIENDA · REUS',
          'Cerrado ahora. Abre mañana a las 10:00.',
          'Lun.',
          'Máximo 3 disponibles',
          'Máximo 1 disponible',
          'ninguno',
          'Efectivo al entregar',
          'Total a pagar:',
          'Producto añadido al carrito.',
          'No se pudo añadir esa cantidad. Prueba con menos unidades o revisa tu carrito.',
        ],
        [
          'ca',
          'Informació de la botiga',
          'BOTIGA · REUS',
          'Tancat ara. Obre demà a les 10:00.',
          'Dl.',
          'Màxim 3 disponibles',
          'Màxim 1 disponible',
          'cap',
          'Efectiu en lliurar',
          'Total a pagar:',
          'Producte afegit a la cistella.',
          'No s’ha pogut afegir aquesta quantitat. Prova amb menys unitats o revisa la cistella.',
        ],
        [
          'en',
          'Store information',
          'STORE · REUS',
          'Closed now. Opens tomorrow at 10:00.',
          'Mon',
          'Maximum 3 available',
          'Maximum 1 available',
          'none',
          'Cash on delivery',
          'Total to pay:',
          'Product added to cart.',
          'Could not add that quantity. Try fewer items or check your cart.',
        ],
        [
          'fr',
          'Informations du commerce',
          'COMMERCE · REUS',
          'Fermé actuellement. Ouvre demain à 10:00.',
          'Lun.',
          'Maximum 3 disponibles',
          'Maximum 1 disponible',
          'aucun',
          'Espèces à la remise',
          'Total à payer :',
          'Produit ajouté au panier.',
          'Impossible d’ajouter cette quantité. Essayez moins d’unités ou vérifiez votre panier.',
        ],
        [
          'de',
          'Geschäftsinformationen',
          'GESCHÄFT · REUS',
          'Jetzt geschlossen. Öffnet morgen um 10:00 Uhr.',
          'Mo.',
          'Maximal 3 verfügbar',
          'Maximal 1 verfügbar',
          'keine',
          'Barzahlung bei Übergabe',
          'Zu zahlender Gesamtbetrag:',
          'Produkt zum Warenkorb hinzugefügt.',
          'Diese Menge konnte nicht hinzugefügt werden. Versuche es mit weniger Einheiten oder prüfe deinen Warenkorb.',
        ],
        [
          'nl',
          'Winkelinformatie',
          'WINKEL · REUS',
          'Nu gesloten. Opent morgen om 10:00.',
          'Ma.',
          'Maximaal 3 beschikbaar',
          'Maximaal 1 beschikbaar',
          'geen',
          'Contant bij levering',
          'Totaal te betalen:',
          'Product toegevoegd aan winkelwagen.',
          'Dit aantal kon niet worden toegevoegd. Probeer minder exemplaren of controleer je winkelwagen.',
        ],
      ];
      async function content(selector, value) {
        await page.waitForFunction(
          ([s, v]) => document.querySelector(s)?.textContent === v,
          [selector, value],
        );
      }
      for (const [
        language,
        heading,
        chip,
        caption,
        day,
        max,
        one,
        none,
        cash,
        total,
        green,
        red,
      ] of cases) {
        raw.exec('DELETE FROM customer_cart_items');
        await page.goto(details + id);
        await page.locator('[data-language-picker]').selectOption(language);
        await page.waitForFunction((l) => document.documentElement.lang === l, language);
        await content('.client-store-info-trigger .client-eyebrow', chip);
        await page.locator('[data-open-store-info]').click();
        await content('#client-store-info-title', heading);
        await content('.client-shop-hours strong', caption);
        assert.ok((await page.locator('.client-shop-hours small').textContent()).startsWith(day));
        assert.ok(
          (await page.locator('.client-store-info-options dd').first().textContent()).includes('2'),
        );
        assert.ok((await page.locator('.shop-public-contact').textContent()).includes('612345678'));
        await page.locator('[data-close-store-info]').click();
        await content('#noctiva-product-max', max);
        await content('[data-summary-extras]', none);
        await page.locator('.client-extra-tile').click();
        await content('[data-summary-extras]', 'ninguno');
        await page.locator('.client-extra-tile').click();
        await content('[data-summary-extras]', none);
        assert.equal(
          await page.locator('.noctiva-product-description').textContent(),
          'Descripcion del comercio',
        );
        await page.locator('[data-noctiva-detail] button[type=submit]').click();
        await content('[data-cart-message]', green);
        await page.waitForSelector('[data-cart-message][data-platform-toast-tone="success"]');
        await page.goto(details + id);
        await page.locator('[data-quantity="1"]').click();
        await page.locator('[data-quantity="1"]').click();
        await page.locator('[data-noctiva-detail] button[type=submit]').click();
        await content('[data-cart-message]', red);
        await page.waitForSelector('[data-cart-message][data-platform-toast-tone="error"]');
        await page.goto(details + single);
        await content('#noctiva-product-max', one);
        await page.goto(origin + '/comprar/noctiva?ver=pedido');
        await page.waitForSelector('#customer-cart[open]');
        await content('#checkout-payment option[value="cash"]', cash);
        await content('.cart-total span', total);
        await page
          .locator('label.noctiva-delivery-card')
          .filter({ has: page.locator('input[value="' + point + '"]') })
          .click();
        await page.locator('#checkout-payment').selectOption('cash');
        assert.equal(await page.locator('#checkout-payment').inputValue(), 'cash');
        assert.equal(await page.locator('input[name="total"]').inputValue(), '450');
        const picker = page.locator('[data-language-picker]');
        await page.locator('[data-close-cart]').first().click();
        await picker.selectOption(language === 'en' ? 'nl' : 'en');
        await page.locator('[data-open-cart]').first().click();
        assert.equal(await page.locator('#checkout-payment').inputValue(), 'cash');
        assert.equal(await page.locator('input[name="total"]').inputValue(), '450');
      }
      // Submit a real test order to the isolated database, never to a payment provider.
      await page.locator('[data-close-cart]').first().click();
      await page.locator('[data-language-picker]').selectOption('nl');
      await page.locator('[data-open-cart]').first().click();
      const checkoutResponse = page.waitForResponse((response) =>
        response.url().endsWith('/realizar-pedido'),
      );
      await page.locator('.client-order-actions button[type="submit"]').click();
      assert.equal((await checkoutResponse).status(), 303);
      const order = raw.prepare('SELECT id FROM customer_orders').get();
      assert.ok(order?.id);
      // The intercepted browser response does not model the fetch redirect. Follow the receipt
      // URL of the persisted order exactly once, without retrying the POST.
      await page.goto(origin + '/comprar/noctiva?pedido=' + order.id);
      await page.waitForFunction(() =>
        document
          .querySelector('[data-order-receipt]')
          ?.textContent?.includes('ontvangen. Er is geen betaling geïnd.'),
      );
      assert.ok(
        (await page.locator('[data-order-receipt]').textContent()).includes('Punto del comercio'),
      );
      assert.equal(raw.prepare('SELECT count(*) AS n FROM customer_orders').get().n, 1);
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      raw.close();
    }
  },
);
