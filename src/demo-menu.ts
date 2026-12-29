import { cartIconMarkup, cartIconSprite, storeCartIcon } from './cart-icons.ts';
import type { DesignTemplateId, MenuStyle } from './domain/store-design.js';

const locales = ['es', 'ca', 'en', 'fr', 'de', 'nl'] as const;
type Copy = readonly [string, string, string, string, string, string];
const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
export const menuCopies = {
  search: [
    'Buscar productos',
    'Cerca productes',
    'Search products',
    'Rechercher des produits',
    'Produkte suchen',
    'Producten zoeken',
  ],
  submit: ['Buscar', 'Cerca', 'Search', 'Rechercher', 'Suchen', 'Zoeken'],
  demo: [
    'Vista de ejemplo · No se realizan pedidos reales',
    'Vista d’exemple · No es fan comandes reals',
    'Sample view · No real orders are placed',
    'Exemple · Aucune commande réelle',
    'Beispielansicht · Keine echten Bestellungen',
    'Voorbeeld · Geen echte bestellingen',
  ],
  all: ['Todas', 'Totes', 'All', 'Toutes', 'Alle', 'Alle'],
  add: ['Añadir', 'Afegeix', 'Add', 'Ajouter', 'Hinzufügen', 'Toevoegen'],
  sold: ['Agotado', 'Esgotat', 'Sold out', 'Épuisé', 'Ausverkauft', 'Uitverkocht'],
  bar: [
    'Ver pedido · 0,00 €',
    'Veure comanda · 0,00 €',
    'View order · €0.00',
    'Voir la commande · 0,00 €',
    'Bestellung · 0,00 €',
    'Bekijk bestelling · € 0,00',
  ],
  pin: [
    'Desancla con la chincheta para editar y activar Herramientas.',
    'Desancora amb la xinxeta per editar i activar Eines.',
    'Unpin to edit and enable Tools.',
    'Détachez pour modifier et activer les outils.',
    'Zum Bearbeiten und Aktivieren der Werkzeuge lösen.',
    'Maak los om te bewerken en Gereedschap in te schakelen.',
  ],
  palette: [
    'Paleta de carta',
    'Paleta de carta',
    'Menu palette',
    'Palette de la carte',
    'Menüfarben',
    'Menupalet',
  ],
  sage: ['Salvia', 'Sàlvia', 'Sage', 'Sauge', 'Salbei', 'Salie'],
  olive: ['Oliva', 'Oliva', 'Olive', 'Olive', 'Olive', 'Olijf'],
  woodland: ['Bosque', 'Bosc', 'Woodland', 'Forêt', 'Wald', 'Bos'],
  category: [
    'Categorías de ejemplo · una por línea, en orden',
    'Categories d’exemple · una per línia, en ordre',
    'Example categories · one per line, in order',
    'Catégories d’exemple · une par ligne, dans l’ordre',
    'Beispielkategorien · eine pro Zeile, in Reihenfolge',
    'Voorbeeldcategorieën · één per regel, op volgorde',
  ],
  categoryInvalid: [
    'Introduce de 1 a 8 categorías distintas; máximo 60 caracteres cada una.',
    'Introdueix d’1 a 8 categories diferents; màxim 60 caràcters cada una.',
    'Enter 1 to 8 distinct categories, up to 60 characters each.',
    'Saisissez 1 à 8 catégories distinctes, 60 caractères maximum chacune.',
    '1 bis 8 unterschiedliche Kategorien, je bis zu 60 Zeichen.',
    'Voer 1 tot 8 verschillende categorieën in, elk maximaal 60 tekens.',
  ],
  milk: [
    'Extra de leche de avena +0,30 €',
    'Extra de llet de civada +0,30 €',
    'Oat milk extra +€0.30',
    'Lait d’avoine +0,30 €',
    'Hafermilch extra +0,30 €',
    'Havermelk extra +€ 0,30',
  ],
  alcohol: [
    '18+ · Bebida alcohólica (ejemplo)',
    '18+ · Beguda alcohòlica (exemple)',
    '18+ · Alcoholic drink (sample)',
    '18+ · Boisson alcoolisée (exemple)',
    '18+ · Alkoholisches Getränk (Beispiel)',
    '18+ · Alcoholische drank (voorbeeld)',
  ],
  noResults: [
    'No hay resultados para esta búsqueda.',
    'No hi ha resultats per a aquesta cerca.',
    'No results for this search.',
    'Aucun résultat pour cette recherche.',
    'Keine Ergebnisse für diese Suche.',
    'Geen resultaten voor deze zoekopdracht.',
  ],
} satisfies Record<string, Copy>;
export const menuVariants = (copy: Copy) =>
  Object.fromEntries(locales.map((locale, i) => [locale, copy[i]]));
export const menuText = (copy: Copy, tag = 'span') =>
  '<' +
  tag +
  ' data-i18n-variants="' +
  escape(JSON.stringify(menuVariants(copy))) +
  '">' +
  escape(copy[0]) +
  '</' +
  tag +
  '>';

type SampleArt =
  | 'burger'
  | 'fries'
  | 'drink'
  | 'coffee'
  | 'pastry'
  | 'toast'
  | 'cocktail'
  | 'beer'
  | 'wine'
  | 'snack'
  | 'jar'
  | 'ice'
  | 'bread'
  | 'cake'
  | 'salad'
  | 'rice'
  | 'bottle'
  | 'notebook'
  | 'bag';
type Sample = {
  name: Copy;
  description: Copy;
  price: string;
  category: number;
  art: SampleArt;
  sold?: boolean;
  badge?: Copy;
};
type SampleMenu = { categories: Copy[]; products: Sample[] };
const samples: Partial<Record<DesignTemplateId, SampleMenu>> = {
  brasa: {
    categories: [
      ['Burgers', 'Hamburgueses', 'Burgers', 'Burgers', 'Burger', 'Burgers'],
      ['Acompañamientos', 'Acompanyaments', 'Sides', 'Accompagnements', 'Beilagen', 'Bijgerechten'],
      ['Bebidas', 'Begudes', 'Drinks', 'Boissons', 'Getränke', 'Dranken'],
      ['Postres', 'Postres', 'Desserts', 'Desserts', 'Desserts', 'Desserts'],
    ],
    products: [
      {
        name: [
          'La Brasa del Barrio',
          'La Brasa del Barri',
          'Neighbourhood burger',
          'Burger du quartier',
          'Viertel-Burger',
          'Buurtburger',
        ],
        description: [
          'Ternera, cheddar, lechuga y salsa brasa.',
          'Vedella, cheddar, enciam i salsa brasa.',
          'Beef, cheddar, lettuce and house sauce.',
          'Bœuf, cheddar, laitue et sauce maison.',
          'Rindfleisch, Cheddar, Salat und Haussauce.',
          'Rundvlees, cheddar, sla en huissaus.',
        ],
        price: '12,90 €',
        category: 0,
        art: 'burger',
      },
      {
        name: [
          'Doble ahumada',
          'Doble fumada',
          'Double smoked',
          'Double fumé',
          'Doppelter Smoky',
          'Dubbel gerookt',
        ],
        description: [
          'Doble smash con cebolla caramelizada.',
          'Doble smash amb ceba caramel·litzada.',
          'Double smash with caramelised onion.',
          'Double smash aux oignons caramélisés.',
          'Doppel-Smash mit karamellisierten Zwiebeln.',
          'Dubbele smash met gekaramelliseerde ui.',
        ],
        price: '14,50 €',
        category: 0,
        art: 'burger',
        sold: true,
      },
      {
        name: [
          'Patatas crujientes',
          'Patates cruixents',
          'Crispy fries',
          'Frites croustillantes',
          'Knusprige Pommes',
          'Krokante friet',
        ],
        description: [
          'Patatas doradas con especias.',
          'Patates daurades amb espècies.',
          'Golden fries with spices.',
          'Frites dorées aux épices.',
          'Goldene Pommes mit Gewürzen.',
          'Goudbruine friet met kruiden.',
        ],
        price: '4,20 €',
        category: 1,
        art: 'fries',
      },
      {
        name: ['Limonada', 'Llimonada', 'Lemonade', 'Limonade', 'Limonade', 'Limonade'],
        description: [
          'Limón y menta fresca.',
          'Llimona i menta fresca.',
          'Lemon and fresh mint.',
          'Citron et menthe fraîche.',
          'Zitrone und frische Minze.',
          'Citroen en verse munt.',
        ],
        price: '3,50 €',
        category: 2,
        art: 'drink',
      },
      {
        name: [
          'Pastel de chocolate',
          'Pastís de xocolata',
          'Chocolate cake',
          'Gâteau au chocolat',
          'Schokoladenkuchen',
          'Chocoladetaart',
        ],
        description: [
          'Bizcocho de cacao.',
          'Pa de pessic de cacau.',
          'Cocoa sponge.',
          'Génoise au cacao.',
          'Kakaokuchen.',
          'Cacaocake.',
        ],
        price: '5,00 €',
        category: 3,
        art: 'pastry',
      },
    ],
  },
  cafe: {
    categories: [
      ['Cafés', 'Cafès', 'Coffee', 'Cafés', 'Kaffee', 'Koffie'],
      [
        'Tés e infusiones',
        'Tes i infusions',
        'Tea and infusions',
        'Thés et infusions',
        'Tees und Aufgüsse',
        'Thee en infusies',
      ],
      ['Bollería', 'Brioixeria', 'Pastries', 'Viennoiseries', 'Gebäck', 'Gebak'],
      ['Desayunos', 'Esmorzars', 'Breakfast', 'Petits déjeuners', 'Frühstück', 'Ontbijt'],
    ],
    products: [
      {
        name: [
          'Café con leche',
          'Cafè amb llet',
          'Latte',
          'Café au lait',
          'Milchkaffee',
          'Koffie verkeerd',
        ],
        description: [
          'Espresso y leche cremosa.',
          'Espresso i llet cremosa.',
          'Espresso and creamy milk.',
          'Espresso et lait crémeux.',
          'Espresso und cremige Milch.',
          'Espresso en romige melk.',
        ],
        price: '3,20 €',
        category: 0,
        art: 'coffee',
        badge: menuCopies.milk,
      },
      {
        name: ['Flat white', 'Flat white', 'Flat white', 'Flat white', 'Flat White', 'Flat white'],
        description: [
          'Doble espresso con leche sedosa.',
          'Doble espresso amb llet sedosa.',
          'Double espresso with silky milk.',
          'Double espresso et lait soyeux.',
          'Doppelter Espresso mit samtiger Milch.',
          'Dubbele espresso met zijdezachte melk.',
        ],
        price: '3,40 €',
        category: 0,
        art: 'coffee',
      },
      {
        name: ['Té verde', 'Te verd', 'Green tea', 'Thé vert', 'Grüner Tee', 'Groene thee'],
        description: [
          'Infusión ligera y aromática.',
          'Infusió lleugera i aromàtica.',
          'Light aromatic infusion.',
          'Infusion légère et aromatique.',
          'Leichter aromatischer Aufguss.',
          'Lichte aromatische infusie.',
        ],
        price: '2,80 €',
        category: 1,
        art: 'drink',
      },
      {
        name: [
          'Cruasán de mantequilla',
          'Croissant de mantega',
          'Butter croissant',
          'Croissant au beurre',
          'Buttercroissant',
          'Botercroissant',
        ],
        description: [
          'Hojaldre crujiente recién horneado.',
          'Pasta de full cruixent acabada de fer.',
          'Freshly baked flaky pastry.',
          'Viennoiserie croustillante fraîche.',
          'Frisch gebackener Blätterteig.',
          'Vers gebakken krokant gebak.',
        ],
        price: '2,60 €',
        category: 2,
        art: 'pastry',
        sold: true,
      },
      {
        name: [
          'Tostada de tomate',
          'Torrada amb tomàquet',
          'Tomato toast',
          'Tartine à la tomate',
          'Tomatentoast',
          'Tomatentoast',
        ],
        description: [
          'Pan tostado con tomate y aceite.',
          'Pa torrat amb tomàquet i oli.',
          'Toasted bread with tomato and oil.',
          'Pain grillé, tomate et huile.',
          'Toastbrot mit Tomate und Öl.',
          'Geroosterd brood met tomaat en olie.',
        ],
        price: '4,90 €',
        category: 3,
        art: 'toast',
      },
    ],
  },
  cocktail: {
    categories: [
      ['Cócteles', 'Còctels', 'Cocktails', 'Cocktails', 'Cocktails', 'Cocktails'],
      ['Cervezas', 'Cerveses', 'Beer', 'Bières', 'Bier', 'Bier'],
      ['Vinos', 'Vins', 'Wine', 'Vins', 'Wein', 'Wijn'],
      ['Sin alcohol', 'Sense alcohol', 'Alcohol-free', 'Sans alcool', 'Alkoholfrei', 'Alcoholvrij'],
      ['Para picar', 'Per picar', 'Snacks', 'À grignoter', 'Snacks', 'Hapjes'],
    ],
    products: [
      {
        name: [
          'Negroni clásico',
          'Negroni clàssic',
          'Classic Negroni',
          'Negroni classique',
          'Klassischer Negroni',
          'Klassieke Negroni',
        ],
        description: [
          'Ginebra, vermut rojo y naranja.',
          'Ginebra, vermut vermell i taronja.',
          'Gin, red vermouth and orange.',
          'Gin, vermouth rouge et orange.',
          'Gin, roter Wermut und Orange.',
          'Gin, rode vermout en sinaasappel.',
        ],
        price: '7,50 €',
        category: 0,
        art: 'cocktail',
        badge: menuCopies.alcohol,
      },
      {
        name: ['Spritz', 'Spritz', 'Spritz', 'Spritz', 'Spritz', 'Spritz'],
        description: [
          'Cóctel ligero con naranja.',
          'Còctel lleuger amb taronja.',
          'Light orange cocktail.',
          'Cocktail léger à l’orange.',
          'Leichter Orangencocktail.',
          'Lichte sinaasappelcocktail.',
        ],
        price: '6,50 €',
        category: 0,
        art: 'cocktail',
        badge: menuCopies.alcohol,
      },
      {
        name: ['Cerveza rubia', 'Cervesa rossa', 'Lager', 'Bière blonde', 'Helles Bier', 'Lager'],
        description: [
          'Refrescante y ligera.',
          'Refrescant i lleugera.',
          'Refreshing and light.',
          'Rafraîchissante et légère.',
          'Erfrischend und leicht.',
          'Verfrissend en licht.',
        ],
        price: '3,50 €',
        category: 1,
        art: 'beer',
        badge: menuCopies.alcohol,
      },
      {
        name: ['Vino tinto', 'Vi negre', 'Red wine', 'Vin rouge', 'Rotwein', 'Rode wijn'],
        description: [
          'Copa de vino tinto.',
          'Copa de vi negre.',
          'Glass of red wine.',
          'Verre de vin rouge.',
          'Glas Rotwein.',
          'Glas rode wijn.',
        ],
        price: '4,20 €',
        category: 2,
        art: 'wine',
        badge: menuCopies.alcohol,
        sold: true,
      },
      {
        name: [
          'Lima y menta',
          'Llima i menta',
          'Lime and mint',
          'Citron vert et menthe',
          'Limette und Minze',
          'Limoen en munt',
        ],
        description: [
          'Refresco sin alcohol.',
          'Refresc sense alcohol.',
          'Alcohol-free refreshment.',
          'Boisson sans alcool.',
          'Alkoholfreie Erfrischung.',
          'Alcoholvrije verfrissing.',
        ],
        price: '4,50 €',
        category: 3,
        art: 'drink',
      },
      {
        name: ['Aceitunas', 'Olives', 'Olives', 'Olives', 'Oliven', 'Olijven'],
        description: [
          'Aceitunas aliñadas.',
          'Olives amanides.',
          'Marinated olives.',
          'Olives marinées.',
          'Marinierte Oliven.',
          'Gemarineerde olijven.',
        ],
        price: '3,00 €',
        category: 4,
        art: 'snack',
      },
    ],
  },
  general: {
    categories: [
      ['Alimentación', 'Alimentació', 'Food', 'Épicerie', 'Lebensmittel', 'Voeding'],
      ['Hogar', 'Llar', 'Home', 'Maison', 'Haushalt', 'Huis'],
      ['Papelería', 'Papereria', 'Stationery', 'Papeterie', 'Schreibwaren', 'Schrijfwaar'],
    ],
    products: [
      {
        name: [
          'Café en grano',
          'Cafè en gra',
          'Coffee beans',
          'Café en grains',
          'Kaffeebohnen',
          'Koffiebonen',
        ],
        description: [
          'Bolsa de 250 g, tueste medio.',
          'Bossa de 250 g, torrat mitjà.',
          '250 g bag, medium roast.',
          'Sachet de 250 g, torréfaction moyenne.',
          '250-g-Beutel, mittlere Röstung.',
          'Zak van 250 g, medium gebrand.',
        ],
        price: '8,50 €',
        category: 0,
        art: 'coffee',
      },
      {
        name: [
          'Miel de flores',
          'Mel de flors',
          'Flower honey',
          'Miel de fleurs',
          'Blütenhonig',
          'Bloemenhoning',
        ],
        description: [
          'Tarro de 350 g.',
          'Pot de 350 g.',
          '350 g jar.',
          'Pot de 350 g.',
          '350-g-Glas.',
          'Pot van 350 g.',
        ],
        price: '6,20 €',
        category: 0,
        art: 'jar',
      },
      {
        name: [
          'Vela aromática',
          'Espelma aromàtica',
          'Scented candle',
          'Bougie parfumée',
          'Duftkerze',
          'Geurkaars',
        ],
        description: [
          'Aroma suave de madera.',
          'Aroma suau de fusta.',
          'Gentle woody scent.',
          'Parfum boisé doux.',
          'Sanfter Holzduft.',
          'Zachte houtgeur.',
        ],
        price: '11,90 €',
        category: 1,
        art: 'jar',
      },
      {
        name: [
          'Libreta de bolsillo',
          'Llibreta de butxaca',
          'Pocket notebook',
          'Carnet de poche',
          'Taschennotizbuch',
          'Zaknotitieboek',
        ],
        description: [
          'Papel rayado, 80 páginas.',
          'Paper ratllat, 80 pàgines.',
          'Lined paper, 80 pages.',
          'Papier ligné, 80 pages.',
          'Liniertes Papier, 80 Seiten.',
          'Gelijnd papier, 80 pagina’s.',
        ],
        price: '4,90 €',
        category: 2,
        art: 'notebook',
      },
      {
        name: [
          'Aceite de oliva',
          'Oli d’oliva',
          'Olive oil',
          'Huile d’olive',
          'Olivenöl',
          'Olijfolie',
        ],
        description: [
          'Botella de 500 ml.',
          'Ampolla de 500 ml.',
          '500 ml bottle.',
          'Bouteille de 500 ml.',
          '500-ml-Flasche.',
          'Fles van 500 ml.',
        ],
        price: '7,80 €',
        category: 0,
        art: 'bottle',
      },
      {
        name: [
          'Bolsa reutilizable',
          'Bossa reutilitzable',
          'Reusable bag',
          'Sac réutilisable',
          'Wiederverwendbare Tasche',
          'Herbruikbare tas',
        ],
        description: [
          'Bolsa de algodón.',
          'Bossa de cotó.',
          'Cotton bag.',
          'Sac en coton.',
          'Baumwolltasche.',
          'Katoenen tas.',
        ],
        price: '5,90 €',
        category: 1,
        art: 'bag',
        sold: true,
      },
    ],
  },
  noctiva: {
    categories: [
      [
        'Fermentos lácticos',
        'Ferments làctics',
        'Cultured dairy',
        'Laitages fermentés',
        'Fermentierte Milchprodukte',
        'Gefermenteerde zuivel',
      ],
      [
        'Fermentados',
        'Fermentats',
        'Fermented foods',
        'Aliments fermentés',
        'Fermentiertes',
        'Gefermenteerde voeding',
      ],
      ['Helados', 'Gelats', 'Ice cream', 'Glaces', 'Eis', 'IJs'],
      ['Packs', 'Packs', 'Bundles', 'Lots', 'Sets', 'Pakketten'],
    ],
    products: [
      {
        name: [
          'Fermento natural',
          'Ferment natural',
          'Plain cultured milk',
          'Lait fermenté nature',
          'Natur-Milchferment',
          'Naturel gefermenteerde melk',
        ],
        description: [
          'Tarro de 400 g, sabor suave.',
          'Pot de 400 g, sabor suau.',
          '400 g jar, mild flavour.',
          'Pot de 400 g, saveur douce.',
          '400-g-Glas, milder Geschmack.',
          'Pot van 400 g, milde smaak.',
        ],
        price: '4,50 €',
        category: 0,
        art: 'jar',
      },
      {
        name: [
          'Chucrut de manzana',
          'Xucrut de poma',
          'Apple sauerkraut',
          'Choucroute aux pommes',
          'Apfel-Sauerkraut',
          'Appelzuurkool',
        ],
        description: [
          'Col y manzana, 250 g.',
          'Col i poma, 250 g.',
          'Cabbage and apple, 250 g.',
          'Chou et pomme, 250 g.',
          'Kohl und Apfel, 250 g.',
          'Kool en appel, 250 g.',
        ],
        price: '4,20 €',
        category: 1,
        art: 'jar',
      },
      {
        name: [
          'Helado de pistacho',
          'Gelat de festuc',
          'Pistachio ice cream',
          'Glace à la pistache',
          'Pistazieneis',
          'Pistache-ijs',
        ],
        description: [
          'Tarrina de 300 ml.',
          'Terrina de 300 ml.',
          '300 ml tub.',
          'Pot de 300 ml.',
          '300-ml-Becher.',
          'Bakje van 300 ml.',
        ],
        price: '5,50 €',
        category: 2,
        art: 'ice',
      },
      {
        name: [
          'Helado de vainilla y cacao',
          'Gelat de vainilla i cacau',
          'Vanilla and cocoa ice cream',
          'Glace vanille et cacao',
          'Vanille-Kakao-Eis',
          'Vanille-cacao-ijs',
        ],
        description: [
          'Sabor cremoso, 300 ml.',
          'Sabor cremós, 300 ml.',
          'Creamy flavour, 300 ml.',
          'Saveur crémeuse, 300 ml.',
          'Cremiger Geschmack, 300 ml.',
          'Romige smaak, 300 ml.',
        ],
        price: '5,00 €',
        category: 2,
        art: 'ice',
        sold: true,
      },
      {
        name: [
          'Pack degustación',
          'Pack degustació',
          'Tasting bundle',
          'Lot dégustation',
          'Probierpaket',
          'Proefpakket',
        ],
        description: [
          'Tres tarros de ejemplo.',
          'Tres pots d’exemple.',
          'Three sample jars.',
          'Trois pots d’exemple.',
          'Drei Beispielgläser.',
          'Drie voorbeeldpotten.',
        ],
        price: '12,00 €',
        category: 3,
        art: 'jar',
      },
    ],
  },
  pastry: {
    categories: [
      ['Tartas', 'Pastissos', 'Cakes', 'Gâteaux', 'Kuchen', 'Taarten'],
      ['Bollería', 'Brioixeria', 'Pastries', 'Viennoiseries', 'Gebäck', 'Gebak'],
      ['Pan', 'Pa', 'Bread', 'Pain', 'Brot', 'Brood'],
      ['Dulces', 'Dolços', 'Sweets', 'Douceurs', 'Süßes', 'Zoetigheden'],
    ],
    products: [
      {
        name: [
          'Tarta de queso',
          'Pastís de formatge',
          'Cheesecake',
          'Gâteau au fromage',
          'Käsekuchen',
          'Cheesecake',
        ],
        description: [
          'Cremosa, con base de galleta.',
          'Cremós, amb base de galeta.',
          'Creamy, with a biscuit base.',
          'Crémeux, sur fond de biscuit.',
          'Cremig mit Keksboden.',
          'Romig met koekjesbodem.',
        ],
        price: '12,50 €',
        category: 0,
        art: 'cake',
      },
      {
        name: [
          'Cruasán de mantequilla',
          'Croissant de mantega',
          'Butter croissant',
          'Croissant au beurre',
          'Buttercroissant',
          'Botercroissant',
        ],
        description: [
          'Hojaldre dorado.',
          'Pasta de full daurada.',
          'Golden flaky pastry.',
          'Viennoiserie feuilletée dorée.',
          'Goldener Blätterteig.',
          'Goudbruin bladerdeeg.',
        ],
        price: '2,80 €',
        category: 1,
        art: 'pastry',
      },
      {
        name: [
          'Pan rústico',
          'Pa rústic',
          'Rustic bread',
          'Pain rustique',
          'Rustikales Brot',
          'Boerenbrood',
        ],
        description: [
          'Hogaza con corteza crujiente.',
          'Pa amb crosta cruixent.',
          'Loaf with a crisp crust.',
          'Miche à croûte croustillante.',
          'Laib mit knuspriger Kruste.',
          'Brood met knapperige korst.',
        ],
        price: '4,50 €',
        category: 2,
        art: 'bread',
      },
      {
        name: [
          'Tarta de frutos rojos',
          'Pastís de fruits vermells',
          'Berry tart',
          'Tarte aux fruits rouges',
          'Beerentorte',
          'Bessentaart',
        ],
        description: [
          'Base crujiente y crema de vainilla.',
          'Base cruixent i crema de vainilla.',
          'Crisp base and vanilla cream.',
          'Fond croustillant et crème vanille.',
          'Knuspriger Boden und Vanillecreme.',
          'Knapperige bodem en vanillecrème.',
        ],
        price: '18,00 €',
        category: 0,
        art: 'cake',
        sold: true,
      },
      {
        name: [
          'Galletas de cacao',
          'Galetes de cacau',
          'Cocoa cookies',
          'Biscuits au cacao',
          'Kakaokekse',
          'Cacaokoekjes',
        ],
        description: [
          'Paquete de seis unidades.',
          'Paquet de sis unitats.',
          'Pack of six.',
          'Paquet de six.',
          'Sechserpack.',
          'Pak van zes.',
        ],
        price: '5,40 €',
        category: 3,
        art: 'pastry',
      },
    ],
  },
  restaurant: {
    categories: [
      ['Entrantes', 'Entrants', 'Starters', 'Entrées', 'Vorspeisen', 'Voorgerechten'],
      ['Principales', 'Principals', 'Mains', 'Plats', 'Hauptgerichte', 'Hoofdgerechten'],
      ['Postres', 'Postres', 'Desserts', 'Desserts', 'Desserts', 'Desserts'],
      ['Bebidas', 'Begudes', 'Drinks', 'Boissons', 'Getränke', 'Dranken'],
    ],
    products: [
      {
        name: [
          'Burrata y tomate',
          'Burrata i tomàquet',
          'Burrata and tomato',
          'Burrata et tomate',
          'Burrata und Tomate',
          'Burrata en tomaat',
        ],
        description: [
          'Burrata, tomate asado y albahaca.',
          'Burrata, tomàquet rostit i alfàbrega.',
          'Burrata, roasted tomato and basil.',
          'Burrata, tomate rôtie et basilic.',
          'Burrata, geröstete Tomate und Basilikum.',
          'Burrata, geroosterde tomaat en basilicum.',
        ],
        price: '9,50 €',
        category: 0,
        art: 'salad',
      },
      {
        name: [
          'Arroz cremoso con setas',
          'Arròs cremós amb bolets',
          'Creamy mushroom rice',
          'Riz crémeux aux champignons',
          'Cremiger Pilzreis',
          'Romige paddenstoelenrijst',
        ],
        description: [
          'Arroz, setas y parmesano.',
          'Arròs, bolets i parmesà.',
          'Rice, mushrooms and Parmesan.',
          'Riz, champignons et parmesan.',
          'Reis, Pilze und Parmesan.',
          'Rijst, paddenstoelen en Parmezaan.',
        ],
        price: '14,50 €',
        category: 1,
        art: 'rice',
      },
      {
        name: [
          'Croquetas caseras',
          'Croquetes casolanes',
          'Homemade croquettes',
          'Croquettes maison',
          'Hausgemachte Kroketten',
          'Huisgemaakte kroketten',
        ],
        description: [
          'Ración de cuatro unidades.',
          'Ració de quatre unitats.',
          'Serving of four.',
          'Portion de quatre.',
          'Portion mit vier Stück.',
          'Portie van vier.',
        ],
        price: '8,90 €',
        category: 0,
        art: 'snack',
        sold: true,
      },
      {
        name: [
          'Tarta de queso',
          'Pastís de formatge',
          'Cheesecake',
          'Gâteau au fromage',
          'Käsekuchen',
          'Cheesecake',
        ],
        description: [
          'Porción con frutos rojos.',
          'Porció amb fruits vermells.',
          'Slice with berries.',
          'Part aux fruits rouges.',
          'Stück mit Beeren.',
          'Punt met bessen.',
        ],
        price: '6,50 €',
        category: 2,
        art: 'cake',
      },
      {
        name: [
          'Limonada de la casa',
          'Llimonada de la casa',
          'House lemonade',
          'Limonade maison',
          'Hauslimonade',
          'Huislimonade',
        ],
        description: [
          'Limón y menta.',
          'Llimona i menta.',
          'Lemon and mint.',
          'Citron et menthe.',
          'Zitrone und Minze.',
          'Citroen en munt.',
        ],
        price: '3,50 €',
        category: 3,
        art: 'drink',
      },
    ],
  },
};

export function sampleCategories(id: DesignTemplateId): string[] {
  return (
    samples[id === 'restaurantv2' ? 'restaurant' : id]?.categories.map(
      (category) => category[0],
    ) ?? ['Ejemplo']
  );
}

function art(kind: SampleArt) {
  // Original decorative illustrations, not claimed to be photographs of real products.
  const shapes: Record<SampleArt, string> = {
    burger:
      '<ellipse cx="70" cy="111" rx="49" ry="9" fill="#342719" opacity=".3"/><path d="M25 57Q31 16 70 15Q110 16 117 57Z" fill="#d99848"/><path d="M26 60Q57 54 74 64Q101 56 116 62L113 69H27Z" fill="#7fa657"/><rect x="25" y="71" width="91" height="13" rx="7" fill="#673521"/><path d="m25 83 92 0-22 12-29-8-28 4Z" fill="#efb43f"/><path d="M26 95H114Q112 109 70 109Q30 109 26 95" fill="#dc9b51"/><path d="m46 37 6-2m25-10 5 1m11 18 5-2" stroke="#f8e6bb" stroke-width="3" stroke-linecap="round"/>',
    fries:
      '<g stroke="#c78b38" stroke-width="1"><path d="M32 20h13v74H32zM52 11h13v82H52zM73 19h12v74H73zM94 14h12v80H94zM43 32h12v63H43zM84 33h12v62H84z" fill="#f3bf58"/></g><path d="m29 55 15 58h54l15-58q-20 12-42 12T29 55" fill="#bf6243"/><circle cx="71" cy="87" r="13" fill="#f4e3bf"/>',
    drink:
      '<path d="m38 24 11 88h43l10-88z" fill="#e1efe4" stroke="#537b66" stroke-width="3"/><path d="m44 48 7 62h38l7-62z" fill="#d2cd79"/><circle cx="94" cy="33" r="17" fill="#ede36a" stroke="#c5a74a" stroke-width="3"/><path d="M68 28 77 5h20" stroke="#50785c" stroke-width="4" fill="none"/><path d="M60 66q17-28 20-5q-14 3-20 5m2 20q-12-19-19-3q10 3 19 3" fill="#5f965d"/>',
    coffee:
      '<ellipse cx="70" cy="109" rx="55" ry="8" fill="#ae9179"/><path d="M29 40h78v30q0 37-39 38Q29 107 29 70z" fill="#f9ead9" stroke="#9e7b5b" stroke-width="3"/><path d="M108 45q30-3 20 24-5 12-22 12" fill="none" stroke="#e1c4a4" stroke-width="9"/><ellipse cx="68" cy="40" rx="40" ry="20" fill="#b87948"/><ellipse cx="68" cy="40" rx="33" ry="15" fill="#d8ac7a"/><path d="M68 51q-31-16-16-18 7-2 16 6 9-8 16-6 15 3-16 18" fill="#f9e3be"/>',
    pastry:
      '<ellipse cx="70" cy="106" rx="54" ry="9" fill="#a88a6b" opacity=".5"/><path d="M21 79Q18 32 67 19q53 9 54 55l-19 25-16-23-32 1-17 22Z" fill="#d19549" stroke="#af7135" stroke-width="3"/><path d="M40 43q12 40 14 34m14-58v61m24-39q-10 37-7 36" stroke="#f6c982" stroke-width="5" fill="none"/>',
    toast:
      '<path d="M27 86Q7 60 33 33h73q28 25 7 55l-8 22H34Z" fill="#b98147"/><path d="M36 82Q18 58 42 39h57q24 20 6 45l-6 16H42Z" fill="#f4d28f"/><g fill="#c85f41"><circle cx="51" cy="56" r="12"/><circle cx="86" cy="61" r="14"/><circle cx="70" cy="82" r="13"/></g><path d="m43 52 15 3m17 6 20 1m-33 20 18 2" stroke="#80a66c" stroke-width="5" stroke-linecap="round"/>',
    cocktail:
      '<path d="m30 35 14 75h49l16-75z" fill="#f2d5be" stroke="#b48b70" stroke-width="3"/><path d="m36 56 12 51h42l12-51z" fill="#c35a38"/><rect x="44" y="44" width="25" height="22" rx="4" fill="#f3c6a9" opacity=".8" transform="rotate(-16 55 55)"/><rect x="68" y="61" width="22" height="19" rx="4" fill="#f5d0ba" opacity=".65" transform="rotate(15 78 71)"/><path d="M89 37q35-10 16-27-15 7-16 27" fill="#ed9845" stroke="#f5b761" stroke-width="3"/>',
    beer: '<path d="M35 32h67v76H35z" fill="#ecd9bf" stroke="#b09577" stroke-width="3"/><path d="M39 51h59v53H39z" fill="#dba540"/><path d="M32 43q-7-21 7-24 13-11 24 0 9-13 22-4 19-4 20 18l-3 20H35z" fill="#fff2d6"/><path d="M103 44q35 0 22 37-4 9-22 8" stroke="#dabd93" stroke-width="8" fill="none"/>',
    wine: '<path d="M37 18h66q11 49-18 62H55Q25 65 37 18z" stroke="#b48b86" fill="#f2ded9" stroke-width="3"/><path d="M37 45h66Q102 76 81 79H59Q41 75 37 45" fill="#923d45"/><path d="M70 81v26m-26 4h52" stroke="#b48b86" stroke-width="4" stroke-linecap="round"/>',
    snack:
      '<ellipse cx="70" cy="67" rx="56" ry="41" fill="#caad8a"/><ellipse cx="70" cy="65" rx="50" ry="32" fill="#f2d5a5"/><g fill="#778c41"><ellipse cx="45" cy="61" rx="15" ry="11" transform="rotate(-24 45 61)"/><ellipse cx="75" cy="53" rx="14" ry="10"/><ellipse cx="92" cy="77" rx="14" ry="11"/><ellipse cx="58" cy="83" rx="14" ry="10"/></g><g stroke="#4f5c2d" stroke-width="3"><path d="m41 57 7 6m23-12 8 4m9 20 7 4m-42 3 8 4"/></g>',

    jar: '<rect x="37" y="23" width="70" height="87" rx="14" fill="#edc182" stroke="#996b42" stroke-width="3"/><rect x="34" y="17" width="76" height="15" rx="4" fill="#ae7440"/><rect x="43" y="51" width="58" height="37" rx="5" fill="#f2e4c9"/><path d="M56 61h31m-31 8h31" stroke="#a9805a" stroke-width="3" stroke-linecap="round"/><path d="M46 35v13" stroke="#fff9e0" stroke-width="5" stroke-linecap="round"/>',
    ice: '<path d="M41 50h58l-9 63H50z" fill="#bd8352" stroke="#9e6846" stroke-width="3"/><path d="m47 65 43 40m6-40-45 40" stroke="#eec287" stroke-width="3"/><circle cx="70" cy="40" r="31" fill="#b9bb74" stroke="#8c955b" stroke-width="3"/><path d="M53 28q17-16 31 0" fill="none" stroke="#f4ead1" stroke-width="4" stroke-linecap="round"/>',
    bread:
      '<path d="M15 67Q20 21 70 21q50 0 57 46-9 42-56 44-48-2-56-44Z" fill="#bc8249" stroke="#8c5a36" stroke-width="3"/><path d="m38 42 17 20m11-31 17 20m12-13 13 19" stroke="#f5d09a" stroke-width="6" stroke-linecap="round"/>',
    cake: '<ellipse cx="70" cy="108" rx="54" ry="10" fill="#a88a6b" opacity=".5"/><path d="M25 51h91v42H25z" fill="#efd5a1" stroke="#ae7440" stroke-width="2"/><ellipse cx="70" cy="51" rx="46" ry="20" fill="#ce9456"/><path d="M25 91h91v10H25z" fill="#a26c41"/><g fill="#924c58"><circle cx="53" cy="44" r="7"/><circle cx="70" cy="48" r="7"/><circle cx="87" cy="41" r="7"/></g>',
    salad:
      '<ellipse cx="71" cy="67" rx="56" ry="44" fill="#e1cfb4"/><ellipse cx="71" cy="68" rx="44" ry="33" fill="#7d905b"/><g fill="#cf5c46"><circle cx="43" cy="57" r="12"/><circle cx="95" cy="69" r="12"/><circle cx="55" cy="86" r="11"/></g><circle cx="72" cy="65" r="23" fill="#f7eed8"/><path d="M64 55q12-14 19 1" stroke="#91a975" fill="none" stroke-width="4"/>',
    rice: '<ellipse cx="70" cy="67" rx="55" ry="42" fill="#a98467"/><ellipse cx="70" cy="66" rx="48" ry="32" fill="#e5c494"/><g fill="#9d7050"><ellipse cx="44" cy="58" rx="12" ry="6"/><ellipse cx="80" cy="49" rx="13" ry="7"/><ellipse cx="90" cy="80" rx="12" ry="6"/><ellipse cx="54" cy="87" rx="11" ry="5"/></g><g stroke="#f5e1b5" stroke-width="4" stroke-linecap="round"><path d="m56 70 4-2m10-8 4 3m0 14 5 1m16-13 4-2m-51 8 4 2"/></g>',
    bottle:
      '<path d="M58 14h25v25l12 15v55H46V54l12-15z" fill="#b0a65e" stroke="#857e43" stroke-width="3"/><rect x="56" y="10" width="29" height="13" rx="3" fill="#d0a56b"/><rect x="48" y="66" width="45" height="28" fill="#f3e5c2"/><path d="M57 77h28" stroke="#9a8757" stroke-width="3"/>',
    notebook:
      '<rect x="31" y="21" width="79" height="90" rx="5" fill="#d6b38d" stroke="#8a6e57" stroke-width="3"/><rect x="39" y="27" width="64" height="76" rx="4" fill="#f1e4ce"/><path d="M41 39h49m-49 14h49m-49 14h49m-49 14h49" stroke="#c1b09a" stroke-width="2"/><path d="M34 28v73" stroke="#6b5546" stroke-width="5" stroke-dasharray="4 7"/>',
    bag: '<path d="M26 50h88l-9 64H35z" fill="#ead7b7" stroke="#b09a7e" stroke-width="3"/><path d="M48 54V35q0-22 22-22t22 22v19" fill="none" stroke="#c2ab8d" stroke-width="8"/><path d="M55 73h30v20H55z" fill="#9ea878"/>',
  };
  return (
    '<span class="demo-menu-art" aria-hidden="true"><svg viewBox="0 0 140 126" focusable="false"><rect width="140" height="126" rx="12" fill="#cdb59a"/><ellipse cx="70" cy="103" rx="59" ry="14" fill="#7d6654" opacity=".16"/>' +
    shapes[kind] +
    '</svg></span>'
  );
}

export function demoMenu(id: DesignTemplateId, style: MenuStyle): string {
  const menu = samples[id === 'restaurantv2' ? 'restaurant' : id];
  if (!menu) return '';
  const categories = style.categories?.length ? style.categories : undefined;
  const labels = categories ?? sampleCategories(id);
  const buttons = ['Todas', ...labels]
    .map((label, index) => {
      const copy = index === 0 ? menuCopies.all : categories ? null : menu.categories[index - 1];
      return (
        '<button type="button" data-demo-category="' +
        (index - 1) +
        '"' +
        (index === 0 ? ' aria-current="true"' : '') +
        '>' +
        (copy ? menuText(copy) : escape(label)) +
        '</button>'
      );
    })
    .join('');
  const cards = menu.products
    .map(
      (product) =>
        '<li data-demo-product="' +
        product.category +
        '"' +
        (product.sold ? ' class="noctiva-unavailable"' : '') +
        '><div class="demo-card-main">' +
        art(product.art) +
        '<span class="catalog-caption">' +
        menuText(product.name, 'strong') +
        '<span class="client-description">' +
        menuText(product.description) +
        '</span>' +
        (product.badge ? '<span class="demo-badge">' + menuText(product.badge) + '</span>' : '') +
        '<span class="catalog-price">' +
        product.price +
        '</span></span></div><div class="client-quick">' +
        (product.sold
          ? '<span class="client-sold-out">' + menuText(menuCopies.sold) + '</span>'
          : '<button type="button" disabled class="demo-order-action">' +
            menuText(menuCopies.add) +
            cartIconMarkup(storeCartIcon(id)) +
            '</button>') +
        '</div></li>',
    )
    .join('');
  return (
    cartIconSprite +
    '<p class="demo-menu-note">' +
    menuText(menuCopies.demo) +
    '</p><div class="menu-search"><label>' +
    menuText(menuCopies.search) +
    '<input data-demo-search type="search" maxlength="80"></label></div><div class="client-layout"><aside class="client-catalog-sidebar"><header class="client-section-head"><h2 data-preview-title data-i18n="La carta">La carta</h2></header><nav class="client-categories" data-demo-categories>' +
    buttons +
    '</nav></aside><section aria-label="Catálogo" data-i18n-aria-label="Catálogo"><ul class="catalog-grid">' +
    cards +
    '</ul><p class="client-empty" data-demo-empty hidden>' +
    menuText(menuCopies.noResults) +
    '</p></section></div><div class="demo-order-bar">' +
    menuText(menuCopies.bar) +
    '<span class="client-cart-mark">' +
    '<span class="client-cart-badge" aria-hidden="true" hidden><span>0</span></span>' +
    cartIconMarkup(storeCartIcon(id)) +
    '</span>' +
    '</div>'
  );
}
