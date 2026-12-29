import { tipos, plantillaPara, centimos } from './catalogo.mjs';
import { pasosRevision, renderRevision } from './revision.mjs';
import {
  mensajesImportacionWeb,
  avisoImportacionWeb,
  mensajesRecorridoWeb,
  mensajesRenderWeb,
  avisoRenderWeb,
} from './web-import-messages.mjs';
import { templateCopy, templateForBusinessType, templateMatchesType } from './template-choice.mjs';
import { brandWordmark } from '../brand.ts';
import { uiV2 } from './ui-v2-language.mjs';

export const resumir = (borrador) => {
  const categorias = new Map();
  for (const p of borrador.productos ?? []) {
    const categoria = p.categoria || 'Productos';
    categorias.set(categoria, (categorias.get(categoria) ?? 0) + 1);
  }
  return {
    productos: (borrador.productos ?? []).length,
    categorias: [...categorias],
    imagenes:
      (borrador.fotosDetectadas ?? []).length +
      new Set(
        [
          ...(borrador.productos ?? []).map((p) => p.webFotoUrl),
          borrador.webIdentity?.logo,
          borrador.webIdentity?.cabecera,
        ].filter(Boolean),
      ).size,
    nombre: borrador.tienda.nombre,
    direccion: borrador.tienda.direccion,
    horario: (borrador.horario ?? []).some(Boolean),
  };
};

export const normalizarUrl = (v) => {
  try {
    const url = new URL(v);
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.port ||
      !url.hostname.includes('.')
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
};

// Short, localized labels keep the initial progress row legible at narrow widths.
const firstScreen = {
  es: {
    of: 'de',
    steps: ['Entrada', 'Revisión', 'Aspecto', 'Confirmación'],
    yes: 'Sí, tengo página web',
    no: 'No tengo página web',
  },
  ca: {
    of: 'de',
    steps: ['Entrada', 'Revisió', 'Aspecte', 'Confirmació'],
    yes: 'Sí, tinc pàgina web',
    no: 'No tinc pàgina web',
  },
  en: {
    of: 'of',
    steps: ['Input', 'Review', 'Design', 'Confirm'],
    yes: 'Yes, I have a website',
    no: 'I do not have a website',
  },
  fr: {
    of: 'sur',
    steps: ['Saisie', 'Revue', 'Aspect', 'Confirmer'],
    yes: 'Oui, j’ai un site web',
    no: 'Je n’ai pas de site web',
  },
  de: {
    of: 'von',
    steps: ['Eingabe', 'Prüfung', 'Design', 'Bestätigen'],
    yes: 'Ja, ich habe eine Website',
    no: 'Ich habe keine Website',
  },
  nl: {
    of: 'van',
    steps: ['Invoer', 'Controle', 'Uiterlijk', 'Bevestig'],
    yes: 'Ja, ik heb een website',
    no: 'Ik heb geen website',
  },
};
const firstScreenHelp = {
  es: {
    yes: 'Extraeremos datos de tu web o carta online para preparar el alta de tu tienda.',
    no: 'Puedes aportar los datos desde una imagen, una foto o un PDF de tu carta.',
  },
  ca: {
    yes: 'Extraurem dades del web o de la carta en línia per preparar l’alta de la botiga.',
    no: 'Pots aportar les dades amb una imatge, una foto o un PDF de la carta.',
  },
  en: {
    yes: 'We will use information from your website or online menu to prepare your store.',
    no: 'You can provide your menu as an image, a photo or a PDF.',
  },
  fr: {
    yes: 'Nous utiliserons les informations de votre site ou carte en ligne pour préparer votre commerce.',
    no: 'Vous pouvez fournir les données de votre carte sous forme d’image, de photo ou de PDF.',
  },
  de: {
    yes: 'Wir nutzen Daten von Ihrer Website oder Online-Speisekarte, um Ihren Shop vorzubereiten.',
    no: 'Sie können Ihre Speisekartendaten als Bild, Foto oder PDF bereitstellen.',
  },
  nl: {
    yes: 'We gebruiken gegevens van je website of online menu om je winkel voor te bereiden.',
    no: 'Je kunt je menugegevens aanleveren als afbeelding, foto of pdf.',
  },
};
const sourceScreen = {
  es: {
    help: 'Usa una carta existente o rellena tus productos a mano.',
    descriptions: [
      'Foto o PDF de tu carta',
      'Extrae productos y precios de un texto',
      'Rellena cada ficha, sin análisis',
    ],
  },
  ca: {
    help: 'Utilitza una carta existent o introdueix els productes a mà.',
    descriptions: [
      'Foto o PDF de la carta',
      'Extreu productes i preus d’un text',
      'Omple cada fitxa, sense anàlisi',
    ],
  },
  en: {
    help: 'Use an existing menu or enter your products by hand.',
    descriptions: [
      'Photo or PDF of your menu',
      'Extract products and prices from text',
      'Fill in each product, without analysis',
    ],
  },
  fr: {
    help: 'Utilisez une carte existante ou saisissez vos produits à la main.',
    descriptions: [
      'Photo ou PDF de votre carte',
      'Extraire les produits et les prix du texte',
      'Remplir chaque fiche, sans analyse',
    ],
  },
  de: {
    help: 'Nutzen Sie eine vorhandene Karte oder erfassen Sie Ihre Produkte selbst.',
    descriptions: [
      'Foto oder PDF Ihrer Speisekarte',
      'Produkte und Preise aus Text übernehmen',
      'Jedes Produkt ohne Analyse erfassen',
    ],
  },
  nl: {
    help: 'Gebruik een bestaand menu of voer je producten zelf in.',
    descriptions: [
      'Foto of pdf van je menu',
      'Producten en prijzen uit tekst halen',
      'Elk product invoeren, zonder analyse',
    ],
  },
};
const urlScreen = {
  es: {
    label: 'Dirección web',
    placeholder: 'https://www.tutienda.es',
    help: 'Pega la dirección de tu web o de tu carta online y la usaremos para preparar tu tienda.',
    pending: 'Pega la dirección de tu web o de tu carta online para guardarla en tu borrador.',
  },
  ca: {
    label: 'Adreça web',
    placeholder: 'https://www.latevabotiga.cat',
    help: 'Enganxa l’adreça del teu web o de la carta en línia i la farem servir per preparar la botiga.',
    pending: 'Enganxa l’adreça del teu web o de la carta en línia per desar-la a l’esborrany.',
  },
  en: {
    label: 'Website address',
    placeholder: 'https://www.yourstore.example',
    help: 'Paste the address of your website or online menu and we will use it to prepare your store.',
    pending: 'Paste the address of your website or online menu to save it in your draft.',
  },
  fr: {
    label: 'Adresse web',
    placeholder: 'https://www.votreboutique.fr',
    help: 'Collez l’adresse de votre site ou de votre carte en ligne pour préparer votre boutique.',
    pending:
      'Collez l’adresse de votre site ou de votre carte en ligne pour la conserver dans votre brouillon.',
  },
  de: {
    label: 'Website-Adresse',
    placeholder: 'https://www.ihrshop.de',
    help: 'Fügen Sie die Adresse Ihrer Website oder Online-Speisekarte ein, damit wir Ihren Shop vorbereiten können.',
    pending:
      'Fügen Sie die Adresse Ihrer Website oder Online-Speisekarte ein, um sie im Entwurf zu speichern.',
  },
  nl: {
    label: 'Webadres',
    placeholder: 'https://www.jewinkel.nl',
    help: 'Plak het adres van je website of online menu, zodat wij je winkel kunnen voorbereiden.',
    pending: 'Plak het adres van je website of online menu om het in je concept op te slaan.',
  },
};
const textScreen = {
  es: {
    title: 'Pega tu carta',
    help: 'Revisa los datos que encontremos antes de publicar.',
    label: 'Texto de tu carta',
    example: 'Entrantes\nCroquetas caseras — 8,50 €\nEnsalada de la casa — 7,00 €',
    count: 'caracteres',
    note: 'Puedes pegar precios, descripciones y categorías tal como estén.',
    analyze: 'Analizar mi carta',
  },
  ca: {
    title: 'Enganxa la teva carta',
    help: 'Revisa les dades que trobem abans de publicar.',
    label: 'Text de la carta',
    example: 'Entrants\nCroquetes casolanes — 8,50 €\nAmanida de la casa — 7,00 €',
    count: 'caràcters',
    note: 'Pots enganxar preus, descripcions i categories tal com estiguin.',
    analyze: 'Analitza la meva carta',
  },
  en: {
    title: 'Paste your menu',
    help: 'Review the details we find before publishing.',
    label: 'Your menu text',
    example: 'Starters\nHomemade croquettes — €8.50\nHouse salad — €7.00',
    count: 'characters',
    note: 'You can paste prices, descriptions and categories as they are.',
    analyze: 'Analyse my menu',
  },
  fr: {
    title: 'Collez votre carte',
    help: 'Vérifiez les données trouvées avant de publier.',
    label: 'Texte de votre carte',
    example: 'Entrées\nCroquettes maison — 8,50 €\nSalade maison — 7,00 €',
    count: 'caractères',
    note: 'Vous pouvez coller les prix, descriptions et catégories tels quels.',
    analyze: 'Analyser ma carte',
  },
  de: {
    title: 'Fügen Sie Ihre Karte ein',
    help: 'Prüfen Sie die erkannten Daten vor der Veröffentlichung.',
    label: 'Text Ihrer Speisekarte',
    example: 'Vorspeisen\nHausgemachte Kroketten — 8,50 €\nSalat des Hauses — 7,00 €',
    count: 'Zeichen',
    note: 'Sie können Preise, Beschreibungen und Kategorien unverändert einfügen.',
    analyze: 'Meine Karte analysieren',
  },
  nl: {
    title: 'Plak je menu',
    help: 'Controleer de gevonden gegevens vóór publicatie.',
    label: 'Tekst van je menu',
    example: 'Voorgerechten\nHuisgemaakte kroketten — € 8,50\nHuissalade — € 7,00',
    count: 'tekens',
    note: 'Je kunt prijzen, beschrijvingen en categorieën plakken zoals ze zijn.',
    analyze: 'Mijn menu analyseren',
  },
};
const summaryScreen = {
  es: {
    categories: 'Categorías',
    webDetails: 'Detalles de la web',
    pendingPrices: 'sin precio verificado',
    linkedSources: 'enlaces adicionales',
    partial: 'revisión parcial',
    title: 'Esto es lo que tenemos',
    help: 'Tu tienda está sin publicar. Revisa productos y precios antes de publicarla.',
    products: 'Productos',
    prices: 'Precios encontrados',
    images: 'Imágenes candidatas',
    of: 'de',
  },
  ca: {
    categories: 'Categories',
    webDetails: 'Detalls del web',
    pendingPrices: 'sense preu verificat',
    linkedSources: 'enllaços addicionals',
    partial: 'revisió parcial',
    title: 'Això és el que tenim',
    help: 'La botiga encara no està publicada. Revisa els productes i els preus abans de publicar-la.',
    products: 'Productes',
    prices: 'Preus trobats',
    images: 'Imatges candidates',
    of: 'de',
  },
  en: {
    categories: 'Categories',
    webDetails: 'Website details',
    pendingPrices: 'without verified prices',
    linkedSources: 'additional links',
    partial: 'partial review',
    title: 'Here is what we have',
    help: 'Your shop is not published yet. Review products and prices before publishing.',
    products: 'Products',
    prices: 'Prices found',
    images: 'Candidate images',
    of: 'of',
  },
  fr: {
    categories: 'Catégories',
    webDetails: 'Détails du site',
    pendingPrices: 'sans prix vérifié',
    linkedSources: 'liens supplémentaires',
    partial: 'consultation partielle',
    title: 'Voici ce que nous avons',
    help: 'Votre boutique n’est pas encore publiée. Vérifiez les produits et les prix avant de la publier.',
    products: 'Produits',
    prices: 'Prix trouvés',
    images: 'Images proposées',
    of: 'sur',
  },
  de: {
    categories: 'Kategorien',
    webDetails: 'Website-Details',
    pendingPrices: 'ohne geprüften Preis',
    linkedSources: 'weitere Links',
    partial: 'teilweise geprüft',
    title: 'Das haben wir erfasst',
    help: 'Ihr Shop ist noch nicht veröffentlicht. Prüfen Sie Produkte und Preise vor der Veröffentlichung.',
    products: 'Produkte',
    prices: 'Gefundene Preise',
    images: 'Bildvorschläge',
    of: 'von',
  },
  nl: {
    categories: 'Categorieën',
    webDetails: 'Websitegegevens',
    pendingPrices: 'zonder geverifieerde prijs',
    linkedSources: 'extra links',
    partial: 'gedeeltelijk gecontroleerd',
    title: 'Dit hebben we gevonden',
    help: 'Je winkel is nog niet gepubliceerd. Controleer producten en prijzen voordat je publiceert.',
    products: 'Producten',
    prices: 'Gevonden prijzen',
    images: 'Voorgestelde afbeeldingen',
    of: 'van',
  },
};
const filesScreen = {
  es: {
    title: 'Sube tus archivos',
    help: 'Puedes añadir varios a la vez. Revisaremos cada archivo y te mostraremos lo que encontremos antes de publicar nada.',
    drop: 'Arrastra tus archivos aquí',
    select: 'Seleccionar desde tu dispositivo',
    formats: 'PDF, TXT e imágenes (JPG, PNG, WebP)',
    analyze: 'Analizar y continuar',
  },
  ca: {
    title: 'Puja els fitxers',
    help: 'Pots afegir-ne diversos alhora. Revisarem cada fitxer i et mostrarem què trobem abans de publicar res.',
    drop: 'Arrossega els fitxers aquí',
    select: 'Selecciona des del dispositiu',
    formats: 'PDF, TXT i imatges (JPG, PNG, WebP)',
    analyze: 'Analitza i continua',
  },
  en: {
    title: 'Upload your files',
    help: 'You can add several at once. We will review each file and show you what we find before publishing anything.',
    drop: 'Drag your files here',
    select: 'Select from your device',
    formats: 'PDF, TXT and images (JPG, PNG, WebP)',
    analyze: 'Analyse and continue',
  },
  fr: {
    title: 'Ajoutez vos fichiers',
    help: 'Vous pouvez en ajouter plusieurs à la fois. Nous examinons chaque fichier et vous présentons les résultats avant toute publication.',
    drop: 'Déposez vos fichiers ici',
    select: 'Sélectionner sur votre appareil',
    formats: 'PDF, TXT et images (JPG, PNG, WebP)',
    analyze: 'Analyser et continuer',
  },
  de: {
    title: 'Laden Sie Ihre Dateien hoch',
    help: 'Sie können mehrere zugleich hinzufügen. Wir prüfen jede Datei und zeigen Ihnen die Ergebnisse vor der Veröffentlichung.',
    drop: 'Ziehen Sie Ihre Dateien hierher',
    select: 'Vom Gerät auswählen',
    formats: 'PDF, TXT und Bilder (JPG, PNG, WebP)',
    analyze: 'Analysieren und weiter',
  },
  nl: {
    title: 'Upload je bestanden',
    help: 'Je kunt er meerdere tegelijk toevoegen. Wij bekijken elk bestand en laten zien wat we vinden voordat we iets publiceren.',
    drop: 'Sleep je bestanden hierheen',
    select: 'Selecteer vanaf je apparaat',
    formats: 'PDF, TXT en afbeeldingen (JPG, PNG, WebP)',
    analyze: 'Analyseren en doorgaan',
  },
};
const firstScreenIcons = {
  website:
    '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  shop: '<path d="M4 10v10h16V10M3 9l2-5h14l2 5v1a3 3 0 0 1-4.5 2.6 3 3 0 0 1-4.5 0 3 3 0 0 1-4.5 0A3 3 0 0 1 3 10V9Zm6 11v-5h6v5M7 4 6 9m5-5v5m6-5 1 5"/>',
  files: '<path d="M5 3h9l5 5v13H5zM14 3v6h5M12 17v-6m-3 3 3-3 3 3"/>',
  text: '<path d="M8 5H5v16h14V5h-3M8 3h8v4H8zM8 11h8m-8 4h8m-8 3h5"/>',
  manual: '<path d="m4 16 11-11 4 4L8 20H4zM13 7l4 4M4 23h16"/>',
  catalog: '<path d="M4 4h7v16H4zM13 4h7v16h-7zM7 8h2m6 0h2M7 12h2m6 0h2"/>',
  full: '<path d="M3 4h2l2 12h12l2-9H6M7 20h1m10 0h1"/>',
  partial: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM14 17l2 2 4-5"/>',
  cloud:
    '<path d="M7 18H6a5 5 0 0 1-1-10 7 7 0 0 1 13 1 4.5 4.5 0 0 1 0 9h-1M12 21V10m-4 4 4-4 4 4"/>',
  products: '<path d="m3 7 9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10"/>',
  prices: '<path d="M3 3h8l10 10-8 8L3 11z"/><circle cx="7.5" cy="7.5" r="1"/>',
  images:
    '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="2"/><path d="m3 18 5-5 4 4 5-6 4 4"/>',
  address:
    '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  hours: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  save: '<path d="M6 4h12v17l-6-4-6 4V4Z"/>',
};
const firstScreenIcon = (key) => {
  const icon = el('span', '', 'asistente-choice-icon');
  icon.setAttribute('aria-hidden', 'true');
  icon.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
    firstScreenIcons[key] +
    '</svg>';
  return icon;
};

// Progressive entry. Website import is gated by the local server capability.
const mensajes = {
  es: [
    'Paso',
    'Entrada y an\u00e1lisis',
    'Revisi\u00f3n',
    'Aspecto y vista previa',
    'Confirmaci\u00f3n',
    '\u00bfTienes p\u00e1gina web?',
    'S\u00ed',
    'No',
    'Tu web o carta online',
    'La importaci\u00f3n web a\u00fan no est\u00e1 activa. Puedes usar tu carta para continuar.',
    'Continuar',
    '\u00bfC\u00f3mo quieres aportar tu carta?',
    'A\u00f1adir archivos',
    'Pegar texto',
    'Introducir a mano',
    'A\u00f1adir otra',
    'Carta completa',
    'Atr\u00e1s',
    'Analizando\u2026',
    'Hemos encontrado',
    'productos',
    'im\u00e1genes candidatas',
    'Direcci\u00f3n',
    'Horario',
    'Encontrado',
    'Pendiente',
    'Completar informaci\u00f3n',
    'Revisar datos',
    'Ver mi tienda',
    'Tipo de comercio propuesto',
    'Confirmar categor\u00eda',
    'Guardar y continuar despu\u00e9s',
    'Modo claro / oscuro',
    'Continuar borrador guardado',
    'Sin publicar',
    'Ning\u00fan archivo',
    'Hasta 5 archivos y 10 MB en total.',
    'Usa una URL p\u00fablica https:// v\u00e1lida.',
    'No se consultar\u00e1 la web en esta versi\u00f3n.',
    'Tu carta',
    'Datos opcionales',
    'Nombre',
    'Categor\u00eda',
    'Sin categor\u00eda',
    'Revisar productos y precios antes de publicar.',
  ],
  ca: [
    'Pas',
    'Entrada i an\u00e0lisi',
    'Revisi\u00f3',
    'Aspecte i vista pr\u00e8via',
    'Confirmaci\u00f3',
    'Tens p\u00e0gina web?',
    'S\u00ed',
    'No',
    'El teu web o carta en l\u00ednia',
    'La importaci\u00f3 web encara no est\u00e0 activa. Pots fer servir la carta.',
    'Continuar',
    'Com vols aportar la carta?',
    'Afegir fitxers',
    'Enganxar text',
    'Introduir a m\u00e0',
    'Afegir una altra',
    'Carta completa',
    'Enrere',
    'Analitzant\u2026',
    'Hem trobat',
    'productes',
    'imatges candidates',
    'Adre\u00e7a',
    'Horari',
    'Trobat',
    'Pendent',
    'Completar informaci\u00f3',
    'Revisar dades',
    'Veure la meva botiga',
    'Tipus de comer\u00e7 proposat',
    'Confirmar categoria',
    'Desar i continuar despr\u00e9s',
    'Mode clar / fosc',
    'Continuar esborrany desat',
    'Sense publicar',
    'Cap fitxer',
    'Fins a 5 fitxers i 10 MB totals.',
    'Fes servir una URL p\u00fablica https:// v\u00e0lida.',
    'No es consultar\u00e0 el web en aquesta versi\u00f3.',
    'La teva carta',
    'Dades opcionals',
    'Nom',
    'Categoria',
    'Sense categoria',
    'Revisa els productes i preus abans de publicar.',
  ],
  en: [
    'Step',
    'Information and analysis',
    'Review',
    'Appearance and preview',
    'Confirmation',
    'Do you have a website?',
    'Yes',
    'No',
    'Your website or online menu',
    'Website import is not enabled yet. You can use your menu instead.',
    'Continue',
    'How would you like to provide your menu?',
    'Add files',
    'Paste text',
    'Enter manually',
    'Add another',
    'Menu complete',
    'Back',
    'Analysing\u2026',
    'We found',
    'products',
    'candidate images',
    'Address',
    'Opening hours',
    'Found',
    'Missing',
    'Add more information',
    'Review details',
    'See my shop',
    'Suggested business type',
    'Confirm category',
    'Save and continue later',
    'Light / dark mode',
    'Resume saved draft',
    'Not published',
    'No files',
    'Up to 5 files and 10 MB in total.',
    'Use a valid public https:// URL.',
    'No website will be fetched in this version.',
    'Your menu',
    'Optional details',
    'Name',
    'Category',
    'No category',
    'Review products and prices before publishing.',
  ],
  fr: [
    '\u00c9tape',
    'Informations et analyse',
    'V\u00e9rification',
    'Apparence et aper\u00e7u',
    'Confirmation',
    'Avez-vous un site web ?',
    'Oui',
    'Non',
    'Votre site ou carte en ligne',
    'L\u2019import web n\u2019est pas encore actif. Utilisez votre carte.',
    'Continuer',
    'Comment fournir votre carte ?',
    'Ajouter des fichiers',
    'Coller du texte',
    'Saisie manuelle',
    'Ajouter un autre',
    'Carte compl\u00e8te',
    'Retour',
    'Analyse\u2026',
    'Nous avons trouv\u00e9',
    'produits',
    'images candidates',
    'Adresse',
    'Horaires',
    'Trouv\u00e9',
    '\u00c0 compl\u00e9ter',
    'Compl\u00e9ter les informations',
    'V\u00e9rifier',
    'Voir ma boutique',
    'Type de commerce propos\u00e9',
    'Confirmer la cat\u00e9gorie',
    'Enregistrer et continuer plus tard',
    'Mode clair / sombre',
    'Reprendre le brouillon',
    'Non publi\u00e9',
    'Aucun fichier',
    '5 fichiers et 10 Mo au total maximum.',
    'Utilisez une URL https:// publique valide.',
    'Le site ne sera pas consult\u00e9 dans cette version.',
    'Votre carte',
    'Donn\u00e9es facultatives',
    'Nom',
    'Cat\u00e9gorie',
    'Sans cat\u00e9gorie',
    'V\u00e9rifiez les produits et les prix avant publication.',
  ],
  de: [
    'Schritt',
    'Informationen und Analyse',
    'Pr\u00fcfung',
    'Design und Vorschau',
    'Best\u00e4tigung',
    'Haben Sie eine Website?',
    'Ja',
    'Nein',
    'Ihre Website oder Onlinekarte',
    'Website-Import ist noch nicht verf\u00fcgbar. Nutzen Sie Ihre Speisekarte.',
    'Weiter',
    'Wie m\u00f6chten Sie Ihre Karte hinzuf\u00fcgen?',
    'Dateien hinzuf\u00fcgen',
    'Text einf\u00fcgen',
    'Manuell eingeben',
    'Weitere hinzuf\u00fcgen',
    'Karte vollst\u00e4ndig',
    'Zur\u00fcck',
    'Analyse\u2026',
    'Gefunden',
    'Produkte',
    'm\u00f6gliche Bilder',
    'Adresse',
    '\u00d6ffnungszeiten',
    'Gefunden',
    'Fehlt',
    'Informationen erg\u00e4nzen',
    'Daten pr\u00fcfen',
    'Mein Gesch\u00e4ft ansehen',
    'Vorgeschlagener Gesch\u00e4ftstyp',
    'Kategorie best\u00e4tigen',
    'Speichern und sp\u00e4ter fortfahren',
    'Hell / dunkel',
    'Entwurf fortsetzen',
    'Nicht ver\u00f6ffentlicht',
    'Keine Dateien',
    'Bis zu 5 Dateien und insgesamt 10 MB.',
    'G\u00fcltige \u00f6ffentliche https://-URL verwenden.',
    'Die Website wird nicht abgerufen.',
    'Ihre Karte',
    'Optionale Angaben',
    'Name',
    'Kategorie',
    'Keine Kategorie',
    'Produkte und Preise vor Ver\u00f6ffentlichung pr\u00fcfen.',
  ],
  nl: [
    'Stap',
    'Informatie en analyse',
    'Controle',
    'Uiterlijk en voorbeeld',
    'Bevestiging',
    'Heeft u een website?',
    'Ja',
    'Nee',
    'Uw website of online menu',
    'Website-import is nog niet actief. Gebruik uw menu.',
    'Doorgaan',
    'Hoe wilt u uw menu aanleveren?',
    'Bestanden toevoegen',
    'Tekst plakken',
    'Handmatig invoeren',
    'Nog een toevoegen',
    'Menu compleet',
    'Terug',
    'Analyseren\u2026',
    'We vonden',
    'producten',
    'mogelijke afbeeldingen',
    'Adres',
    'Openingstijden',
    'Gevonden',
    'Ontbreekt',
    'Informatie aanvullen',
    'Gegevens controleren',
    'Mijn winkel bekijken',
    'Voorgesteld bedrijfstype',
    'Categorie bevestigen',
    'Opslaan en later verder',
    'Licht / donker',
    'Concept hervatten',
    'Niet gepubliceerd',
    'Geen bestanden',
    'Maximaal 5 bestanden en 10 MB totaal.',
    'Gebruik een geldige openbare https://-URL.',
    'De website wordt in deze versie niet opgehaald.',
    'Uw menu',
    'Optionele gegevens',
    'Naam',
    'Categorie',
    'Geen categorie',
    'Controleer producten en prijzen v\u00f3\u00f3r publicatie.',
  ],
};
const idiomas = {
  es: 'Espa\u00f1ol',
  ca: 'Catal\u00e0',
  en: 'English',
  fr: 'Fran\u00e7ais',
  de: 'Deutsch',
  nl: 'Nederlands',
};
const guardar = (k, v) => {
  try {
    localStorage.setItem(k, v);
  } catch {}
};
const leer = (k) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const el = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};

export function iniciarAsistente({
  form,
  archivo,
  browserOCR,
  mostrar,
  manual,
  editar,
  persistir,
  obtieneGuardado,
  reanudar,
  aviso,
  webDisponible,
  webRenderDisponible,
  analizarWeb,
  guardarCaptura,
  guardarCapturaAhora,
  tieneWeb,
  opcionesPlantilla,
  miniaturaPlantilla,
  plantillaElegida,
  plantillaPendiente,
  plantillaCargando,
  plantillaNoDisponible,
  elegirPlantilla,
  descartarPlantilla,
}) {
  const area = el('section', '', 'panel asistente');
  area.id = 'asistente-progresivo';
  document.querySelector('main').append(area);
  document.body.classList.add('asistente-activo');
  let idioma = [
    leer('pide-paga:idioma'),
    ...(navigator.languages ?? []).map((l) => l.split('-')[0]),
    'es',
  ].find((l) => Object.hasOwn(mensajes, l));
  let estado = 'web',
    url = '',
    texto = '',
    archivos = [],
    borrador,
    tipo,
    destino = 'review',
    origenFuente = 'web',
    origenResumen = 'source',
    cargando = false,
    renderRetryAt = 0,
    autorizado = false,
    archivosPendientes = 0,
    avisadoArchivosPendientes = false,
    tocado = false;
  const miniaturas = new Map();
  const summarySections = new Map();
  let colaGuardado = Promise.resolve();
  let temporizadorRevision;
  const t = (i) => mensajes[idioma][i];
  const boton = (i, fn, clase) => {
    const b = el('button', t(i), clase);
    b.type = 'button';
    b.onclick = fn;
    return b;
  };
  const barraEdicion = el('div', '', 'asistente-progreso');
  document.querySelector('#edicion').prepend(barraEdicion);
  let editorPaso = 2,
    editorIndice = 0,
    origenEditor;
  function etapa(fase, compact = false) {
    const lista = el('ol', '', 'asistente-etapas');
    for (let i = 1; i <= 4; i++) {
      const item = el(
        'li',
        (i < fase ? '✓ ' : '') + i + '. ' + (compact ? firstScreen[idioma].steps[i - 1] : t(i)),
      );
      if (compact) item.setAttribute('aria-label', i + '. ' + t(i));
      if (i === fase) item.setAttribute('aria-current', 'step');
      lista.append(item);
    }
    return lista;
  }
  function progresoEdicion(n) {
    editorIndice = n;
    editorPaso = n === 3 ? 4 : n === 2 ? 3 : 2;
    const label = t(0) + ' ' + editorPaso + ' ' + firstScreen[idioma].of + ' 4 · ' + t(editorPaso);
    barraEdicion.replaceChildren(el('strong', label), el('progress'), etapa(editorPaso, true));
    const p = barraEdicion.querySelector('progress');
    p.max = 4;
    p.value = editorPaso;
    p.setAttribute('aria-label', label);
    actualizarCabecera();
  }
  const encabezado = document.querySelector('.barra div');
  const marca = encabezado.querySelector('a');
  marca.innerHTML = brandWordmark;
  marca.classList.add('asistente-marca');
  const tituloAlta = encabezado.querySelector(':scope > span');
  const controles = {
    es: ['Alta de comercios', 'Paso anterior', 'Modo oscuro', 'Modo claro'],
    ca: ['Alta de comerços', 'Pas anterior', 'Mode fosc', 'Mode clar'],
    en: ['Business registration', 'Previous step', 'Dark mode', 'Light mode'],
    fr: ['Inscription du commerce', 'Étape précédente', 'Mode sombre', 'Mode clair'],
    de: ['Geschäft registrieren', 'Vorheriger Schritt', 'Dunkler Modus', 'Heller Modus'],
    nl: ['Winkel registreren', 'Vorige stap', 'Donkere modus', 'Lichte modus'],
  };
  const atras = el('button', '', 'asistente-control asistente-atras');
  atras.type = 'button';
  atras.innerHTML =
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5m7-7-7 7 7 7"/></svg>';
  encabezado.prepend(atras);
  const selector = el('select');
  selector.setAttribute('aria-label', 'Idioma / Language');
  for (const [key, name] of Object.entries(idiomas)) {
    const option = el('option', name);
    option.value = key;
    selector.append(option);
  }
  selector.value = idioma;
  selector.onchange = () => {
    idioma = selector.value;
    guardar('pide-paga:idioma', idioma);
    document.documentElement.lang = idioma;
    if (!area.hidden && !cargando) render(false);
    progresoEdicion(editorIndice);
    actualizarCabecera();
    document.dispatchEvent(new Event('pide-paga:onboarding-language-changed'));
  };
  document.documentElement.lang = idioma;
  const tema = el('button', '', 'asistente-control');
  tema.id = 'theme';
  tema.type = 'button';
  const knob = el('span');
  knob.setAttribute('aria-hidden', 'true');
  tema.append(knob);
  function actualizarCabecera() {
    const [titulo, anterior, oscuro, claro] = controles[idioma];
    tituloAlta.textContent = titulo;
    const exitLabels = {
      es: 'Volver a Mis tiendas',
      ca: 'Tornar a Les meves botigues',
      en: 'Return to My stores',
      fr: 'Retour à Mes commerces',
      de: 'Zurück zu Meine Geschäfte',
      nl: 'Terug naar Mijn winkels',
    };
    const backLabel = !area.hidden && estado === 'web' ? exitLabels[idioma] : anterior;
    atras.setAttribute('aria-label', backLabel);
    atras.title = backLabel;
    atras.disabled = cargando || Boolean(plantillaCargando?.() || plantillaPendiente?.());
    const light = !document.body.classList.contains('asistente-noche');
    tema.setAttribute('aria-pressed', String(light));
    tema.setAttribute('aria-label', light ? oscuro : claro);
    tema.title = light ? oscuro : claro;
    knob.textContent = light ? '\u2600\ufe0f' : '\u{1f319}';
  }
  const aplicarTema = (oscuro) => {
    document.body.classList.toggle('asistente-noche', oscuro);
    document.documentElement.dataset.platformTheme = oscuro ? 'night' : 'day';
    actualizarCabecera();
  };
  aplicarTema(
    leer('noctiva-day-theme') === 'night' ||
      (!leer('noctiva-day-theme') && matchMedia('(prefers-color-scheme: dark)').matches),
  );
  tema.onclick = () => {
    const oscuro = !document.body.classList.contains('asistente-noche');
    aplicarTema(oscuro);
    guardar('noctiva-day-theme', oscuro ? 'night' : 'day');
  };
  atras.onclick = () => {
    if (atras.disabled) return;
    if (!area.hidden && estado === 'web') {
      location.replace('/mis-tiendas');
      return;
    }
    aviso('');
    if (area.hidden) {
      if (origenEditor) {
        const anterior = origenEditor;
        origenEditor = undefined;
        abrir();
        irRevision(anterior);
      } else if (editorIndice > 0) editar(editorIndice - 1);
      else abrir();
      return;
    }
    if (estado === 'category' && borrador?.manualEntry) {
      volverDesdeCategoria();
    } else if (pasosRevision.includes(estado)) {
      irRevision(pasosRevision[pasosRevision.indexOf(estado) - 1] ?? 'summary');
    } else if (estado === 'summary') ir(origenResumen, false);
    else if (estado === 'files' || estado === 'text') ir('source', false);
    else if (estado === 'source')
      ir(origenFuente === 'summary' && !borrador ? 'web' : origenFuente, false);
    else if (estado === 'url') ir('web');
  };
  encabezado.append(selector, tema);
  function guardarEntrada() {
    tocado = true;
    guardarCaptura({
      version: 1,
      estado,
      origenFuente: origenFuente === 'summary' ? (url ? 'url' : 'web') : origenFuente,
      url,
      texto,
      archivos: archivos.length || archivosPendientes,
      web: tieneWeb(),
    });
  }
  function hidratar(captura) {
    if (tocado) {
      guardarEntrada();
      return;
    }
    if (!captura || captura.version !== 1) return;
    if (['web', 'url', 'source', 'files', 'text'].includes(captura.estado)) estado = captura.estado;
    if (typeof captura.url === 'string') url = captura.url.slice(0, 2048);
    origenFuente = ['web', 'url'].includes(captura.origenFuente)
      ? captura.origenFuente
      : url
        ? 'url'
        : 'web';
    if (typeof captura.texto === 'string') texto = captura.texto.slice(0, 20000);
    archivosPendientes = Number.isInteger(captura.archivos)
      ? Math.min(5, Math.max(0, captura.archivos))
      : 0;
    autorizado = false;
    render(false);
    if (archivosPendientes > 0 && !avisadoArchivosPendientes) {
      avisadoArchivosPendientes = true;
      const faltan = {
        es: 'Vuelve a seleccionar los archivos de tu carta. Se guardaron tus respuestas, no los archivos.',
        ca: 'Torna a seleccionar els fitxers de la carta. S’han desat les respostes, no els fitxers.',
        en: 'Please select your menu files again. Your answers were saved, not the files.',
        fr: 'Sélectionnez de nouveau les fichiers de la carte. Vos réponses sont enregistrées, pas les fichiers.',
        de: 'Bitte wählen Sie die Speisekartendateien erneut aus. Antworten, nicht Dateien, wurden gespeichert.',
        nl: 'Selecteer de menubestanden opnieuw. Uw antwoorden zijn bewaard, niet de bestanden.',
      };
      aviso(faltan[idioma]);
    }
  }
  function ir(s, adelante = true) {
    if (adelante && s === 'source' && ['web', 'url', 'summary'].includes(estado))
      origenFuente = estado;
    estado = s;
    guardarEntrada();
    render();
  }
  function abrir() {
    mostrar('');
    area.hidden = false;
    render();
  }
  function iniciar() {
    estado = 'web';
    abrir();
  }
  function emitir() {
    if (cargando) return;
    if (archivos.length) {
      const transferencia = new DataTransfer();
      archivos.forEach((f) => transferencia.items.add(f));
      archivo.files = transferencia.files;
    } else archivo.value = '';
    form.elements.texto.value = texto;
    cargando = true;
    render(false);
    form.requestSubmit();
  }
  async function importarWeb(propuesta) {
    const complemento = typeof propuesta === 'string';
    const validada = normalizarUrl(complemento ? propuesta : url);
    if (!validada) {
      const input = area.querySelector('input[type=url]');
      if (input) {
        const error = document.createElement('p');
        error.id = 'url-error';
        error.className = 'error';
        error.hidden = true;
        error.textContent = t(37);
        document.getElementById('url-error')?.remove();
        input.after(error);
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', 'asistente-url-help ' + error.id);
        aviso(error.textContent, true);
        input.focus();
      } else aviso(t(37), true);
      return;
    }
    if (!complemento && !autorizado) {
      const input = area.querySelector('input[type=checkbox]');
      if (input) {
        const error = document.createElement('p');
        error.id = 'consent-error';
        error.className = 'error';
        error.hidden = true;
        error.textContent = {
          es: 'Confirma el permiso para analizar la web.',
          ca: 'Confirma el permís per analitzar el web.',
          en: 'Confirm permission to analyse the website.',
          fr: 'Confirmez votre autorisation.',
          de: 'Bestätigen Sie Ihre Erlaubnis.',
          nl: 'Bevestig de toestemming.',
        }[idioma];
        document.getElementById('consent-error')?.remove();
        input.closest('label').after(error);
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', error.id);
        aviso(error.textContent, true);
        input.focus();
      }
      return;
    }
    cargando = true;
    render(false);
    aviso('');
    try {
      await analizarWeb(validada, complemento);
      aviso('');
    } catch (error) {
      aviso(avisoImportacionWeb(idioma, error.code), true);
    } finally {
      analisisTerminado();
    }
  }
  async function importarWebRender() {
    if (
      cargando ||
      renderRetryAt > Date.now() ||
      !webRenderDisponible?.() ||
      !borrador?.webRenderAuth ||
      !borrador?.webRenderSource ||
      borrador.productos?.length
    )
      return;
    const source = normalizarUrl(borrador.webRenderSource);
    if (!source) return;
    const authorization = borrador.webRenderAuth;
    cargando = true;
    render(false);
    aviso('');
    try {
      await analizarWeb(source, true, authorization);
      renderRetryAt = 0;
      aviso('');
    } catch (error) {
      if (error.code === 'web-render-quota' || error.code === 'web-render-busy') {
        const reported = error.retryAt;
        const tomorrow = new Date();
        tomorrow.setUTCHours(24, 0, 0, 0);
        const fallback =
          error.code === 'web-render-quota' ? tomorrow.getTime() : Date.now() + 10000;
        renderRetryAt =
          Number.isSafeInteger(reported) &&
          reported > Date.now() &&
          reported <= Date.now() + 172800000
            ? reported
            : fallback;
        // Re-enable the choice locally. Never schedule an automatic provider request.
        const retry = renderRetryAt;
        setTimeout(
          () => {
            if (renderRetryAt === retry && !cargando && !area.hidden && estado === 'summary')
              render(false);
          },
          Math.max(0, retry - Date.now()) + 100,
        );
      }
      aviso(avisoRenderWeb(idioma, error.code, error.retryAt), true);
    } finally {
      analisisTerminado();
    }
  }
  function analisisTerminado() {
    cargando = false;
    if (!area.hidden) render(false);
  }
  function resumen(b) {
    if (['url', 'source', 'files', 'text'].includes(estado)) origenResumen = estado;
    borrador = b;
    delete borrador.manualEntry;
    tipo = b.tienda.tipo;
    estado = 'summary';
    summarySections.clear();
    guardarCaptura(null);
    borrador.revisionPaso = 'summary';
    void persistir(structuredClone(borrador)).catch(guardarError);
    archivosPendientes = 0;
    cargando = false;
    abrir();
  }
  function entradaManual(b) {
    borrador = b;
    borrador.manualEntry = true;
    tipo = b.tienda.tipo;
    destino = 'review';
    cargando = false;
    mostrar('');
    area.hidden = false;
    irRevision('category');
  }
  function volverDesdeCategoria() {
    if (!borrador?.manualEntry) return irRevision('summary');
    // Keep an existing draft, but do not manufacture an analysis summary.
    ir('source', false);
    void guardarRevision().catch(guardarError);
  }
  function guardarError(error) {
    const conflict = /otro dispositivo|no sincronizado/i.test(error?.message || '');
    const words = {
      es: [
        'No se pudo guardar. Vuelve a intentarlo.',
        'El borrador cambió en otro dispositivo. Recarga para revisar la versión guardada.',
      ],
      ca: [
        'No s’ha pogut desar. Torna-ho a provar.',
        'L’esborrany ha canviat en un altre dispositiu. Recarrega per revisar la versió desada.',
      ],
      en: [
        'Could not save. Try again.',
        'The draft changed on another device. Reload to review the saved version.',
      ],
      fr: [
        'Impossible d’enregistrer. Réessayez.',
        'Le brouillon a changé sur un autre appareil. Rechargez pour revoir la version enregistrée.',
      ],
      de: [
        'Speichern fehlgeschlagen. Versuchen Sie es erneut.',
        'Der Entwurf wurde auf einem anderen Gerät geändert. Laden Sie die gespeicherte Version neu.',
      ],
      nl: [
        'Opslaan mislukt. Probeer opnieuw.',
        'Het concept is op een ander apparaat gewijzigd. Laad de opgeslagen versie opnieuw.',
      ],
    };
    aviso(words[idioma][conflict ? 1 : 0], true);
  }
  function guardarRevision(editorTarget) {
    clearTimeout(temporizadorRevision);
    borrador.revisionPaso = pasosRevision.includes(estado) ? estado : undefined;
    const copia = structuredClone(borrador);
    colaGuardado = colaGuardado.catch(() => {}).then(() => persistir(copia, editorTarget));
    return colaGuardado;
  }
  function cambiarRevision() {
    clearTimeout(temporizadorRevision);
    temporizadorRevision = setTimeout(() => {
      void guardarRevision().catch(guardarError);
    }, 1800);
  }
  function irRevision(s) {
    estado = s;
    guardarCaptura(null);
    render();
    void guardarRevision().catch(guardarError);
  }
  async function finalizarRevision(n) {
    if (cargando) return;
    origenEditor = estado;
    estado = 'summary';
    guardarCaptura(null);
    cargando = true;
    render(false);
    try {
      // Save the editor destination at the same time as completing the review.
      // Otherwise an immediate reload could resume the previous editor tab.
      await guardarRevision(n);
    } catch {
      aviso(t(25), true);
    }
    cargando = false;
    area.hidden = true;
    editar(n);
  }
  function reanudarRevision(b) {
    if (!pasosRevision.includes(b?.revisionPaso) && b?.revisionPaso !== 'summary') return false;
    borrador = b;
    tipo = b.tienda.tipo;
    destino = 'review';
    estado = b.revisionPaso;
    abrir();
    return true;
  }
  function avanzar(cual) {
    destino = cual;
    irRevision('category');
  }
  function terminarCategoria() {
    if (plantillaElegida?.() && !templateMatchesType(plantillaElegida(), tipo))
      elegirPlantilla(null);
    borrador.tienda.tipo = tipo;
    borrador.plantilla = plantillaPara(tipo);
    borrador.confirmados = false;
    irRevision('orderMode');
  }
  function errorCampo(input, text) {
    document.getElementById('campo-error')?.remove();
    const error = el('p', text, 'error');
    error.id = 'campo-error';
    error.hidden = true;
    input.after(error);
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute(
      'aria-describedby',
      input.id === 'asistente-web-url' ? 'asistente-url-help ' + error.id : error.id,
    );
    aviso(text, true);
    input.focus();
  }
  function render(foco = true) {
    actualizarCabecera();
    // Keep the real live save indicator across re-renders of the entry questions.
    const saveStatus = document.getElementById('draft-save-status');
    if (saveStatus && area.contains(saveStatus)) document.body.append(saveStatus);
    area.replaceChildren();
    area.dataset.state = estado;
    const fase = pasosRevision.includes(estado) ? 2 : 1;
    const progreso = el('div', '', 'asistente-progreso');
    const compactEntry = [
      'web',
      'source',
      'url',
      'text',
      'summary',
      'files',
      'category',
      'orderMode',
      'nombre',
      'direccion',
      'horario',
      'productos',
    ].includes(estado);
    const progressTitle = compactEntry
      ? t(0) + ' ' + fase + ' ' + firstScreen[idioma].of + ' 4 · ' + t(fase)
      : t(0) + ' ' + fase + ' / 4 · ' + t(fase);
    progreso.append(el('strong', progressTitle), el('progress'));
    progreso.querySelector('progress').setAttribute('aria-label', progressTitle);
    progreso.querySelector('progress').max = 4;
    progreso.querySelector('progress').value = fase;
    progreso.append(etapa(fase, compactEntry));
    area.append(progreso);
    const heading = el('h1');
    heading.tabIndex = -1;
    area.append(heading);
    const templateLabels = templateCopy(idioma);
    if (plantillaCargando?.()) {
      heading.textContent = templateLabels[10];
      return;
    }
    const templates = opcionesPlantilla?.(idioma) || [];
    const selected = plantillaElegida?.();
    const pending = plantillaPendiente?.();
    if (pending || plantillaNoDisponible?.()) {
      const panel = el('aside', '', 'asistente-template-choice');
      const display = (id) => templates.find(([key]) => key === id)?.[1] || templateLabels[8];
      if (pending) {
        panel.append(
          el('strong', templateLabels[3] + ': ' + display(pending)),
          el('p', templateLabels[9]),
        );
        const apply = el('button', templateLabels[4], 'secundario');
        const keep = el('button', templateLabels[5], 'secundario');
        apply.type = keep.type = 'button';
        apply.onclick = () => {
          elegirPlantilla(pending);
          render(false);
        };
        keep.onclick = () => {
          descartarPlantilla();
          render(false);
        };
        panel.append(apply, keep);
      } else if (plantillaNoDisponible?.()) panel.append(el('p', templateLabels[8]));
      area.append(panel);
      // The requester has to explicitly accept or decline before editing this account draft.
      if (pending) {
        heading.textContent = templateLabels[3];
        if (foco) heading.focus();
        return;
      }
    }
    const acciones = el('div', '', 'acciones');
    if (cargando) {
      heading.classList.add('asistente-loading-heading');
      const spinner = el('span', '', 'asistente-loading-spinner');
      spinner.setAttribute('aria-hidden', 'true');
      heading.append(spinner, document.createTextNode(t(18)));
      heading.setAttribute('aria-live', 'polite');
      return;
    }
    if (estado === 'web') {
      heading.textContent = t(5);
      const choice = (key, go) => {
        const card = el('button', '', 'asistente-choice');
        card.type = 'button';
        card.dataset.choice = key;
        const marker = el('span', '', 'asistente-choice-marker');
        marker.setAttribute('aria-hidden', 'true');
        const tooltip = el('span', firstScreenHelp[idioma][key], 'asistente-choice-tooltip');
        tooltip.id = 'asistente-choice-help-' + key;
        tooltip.setAttribute('role', 'tooltip');
        card.setAttribute('aria-label', firstScreen[idioma][key]);
        card.setAttribute('aria-describedby', tooltip.id);
        card.append(
          firstScreenIcon(key === 'yes' ? 'website' : 'shop'),
          el('span', firstScreen[idioma][key]),
          marker,
          tooltip,
        );
        card.onclick = go;
        return card;
      };
      acciones.append(
        choice('yes', () => ir('url')),
        choice('no', () => ir('source')),
      );
      if (obtieneGuardado())
        acciones.append(
          boton(
            33,
            () => {
              area.hidden = true;
              guardarCaptura(null);
              reanudar();
            },
            'link',
          ),
        );
    } else if (estado === 'url') {
      heading.textContent = t(8);
      const available = webDisponible();
      const campo = el('input');
      campo.type = 'url';
      campo.maxLength = 2048;
      campo.value = url;
      campo.id = 'asistente-web-url';
      campo.setAttribute('aria-label', urlScreen[idioma].label);
      campo.placeholder = urlScreen[idioma].placeholder;
      campo.autocomplete = 'url';
      const field = el('div', '', 'asistente-url-field');
      const tooltip = el(
        'span',
        urlScreen[idioma][available ? 'help' : 'pending'],
        'asistente-url-tooltip',
      );
      tooltip.id = 'asistente-url-help';
      tooltip.setAttribute('role', 'tooltip');
      campo.setAttribute('aria-describedby', tooltip.id);
      field.append(campo, tooltip);
      campo.oninput = () => {
        url = campo.value;
        campo.removeAttribute('aria-invalid');
        campo.setAttribute('aria-describedby', tooltip.id);
        document.getElementById('url-error')?.remove();
        document.getElementById('campo-error')?.remove();
        autorizado = false;
        const consentimiento = area.querySelector('input[type=checkbox]');
        if (consentimiento) consentimiento.checked = false;
        const continuar = area.querySelector('[data-analizar-web]');
        if (continuar) continuar.disabled = false;
        guardarEntrada();
      };
      area.append(field);
      if (available) {
        const etiqueta = el('label', '', 'confirmar');
        const control = el('input');
        control.type = 'checkbox';
        control.checked = autorizado;
        const permiso = {
          es: 'Autorizo importar datos comerciales públicos de mi web.',
          ca: 'Autoritzo importar dades comercials públiques del meu web.',
          en: 'I authorize importing public business data from my own website.',
          fr: 'J’autorise l’import des données commerciales publiques de mon site.',
          de: 'Ich erlaube den Import öffentlicher Geschäftsdaten meiner Website.',
          nl: 'Ik geef toestemming om openbare bedrijfsgegevens van mijn website te importeren.',
        };
        etiqueta.append(control, el('span', permiso[idioma]));
        area.append(etiqueta);
        const analizar = boton(10, importarWeb, 'asistente-web-continuar');
        analizar.dataset.analizarWeb = '1';
        analizar.disabled = false;
        control.onchange = () => {
          autorizado = control.checked;
          analizar.disabled = false;
          document.getElementById('consent-error')?.remove();
          control.removeAttribute('aria-invalid');
          control.removeAttribute('aria-describedby');
        };
        acciones.append(
          analizar,
          boton(12, () => ir('source'), 'secundario asistente-web-alternativa'),
        );
      } else {
        acciones.append(
          boton(
            10,
            () => {
              if (url && !normalizarUrl(url)) {
                errorCampo(campo, t(37));
                return;
              }
              aviso('');
              ir('source');
            },
            'asistente-web-continuar',
          ),
        );
      }
      acciones.append(boton(17, () => ir('web'), 'asistente-entrada-atras'));
    } else if (estado === 'source') {
      heading.textContent = t(11);
      area.append(el('p', sourceScreen[idioma].help, 'asistente-entrada-ayuda'));
      for (const [index, key, go] of [
        [12, 'files', () => ir('files')],
        [13, 'text', () => ir('text')],
        [14, 'manual', () => manual()],
      ]) {
        const card = el('button', '', 'asistente-choice');
        card.type = 'button';
        card.dataset.choice = key;
        card.setAttribute('aria-label', t(index));
        const description = el('small', sourceScreen[idioma].descriptions[index - 12]);
        description.id = 'asistente-source-' + key;
        card.setAttribute('aria-describedby', description.id);
        const copy = el('span', '', 'asistente-choice-copy');
        copy.append(el('strong', t(index)), description);
        const indicator = el('span', '›', 'asistente-source-indicator');
        indicator.setAttribute('aria-hidden', 'true');
        card.append(firstScreenIcon(key), copy, indicator);
        card.onclick = go;
        acciones.append(card);
      }
      acciones.append(boton(17, () => ir(url ? 'url' : 'web'), 'asistente-entrada-atras'));
    } else if (estado === 'files') {
      const copy = filesScreen[idioma];
      heading.textContent = copy.title;
      const guidance = el('div', '', 'asistente-files-guidance');
      const titleRow = el('div', '', 'asistente-files-title');
      const info = el('button', '', 'asistente-files-info');
      info.type = 'button';
      info.setAttribute(
        'aria-label',
        {
          es: 'Información sobre la subida de archivos',
          ca: 'Informació sobre la pujada de fitxers',
          en: 'Information about uploading files',
          fr: 'Informations sur l’envoi de fichiers',
          de: 'Informationen zum Hochladen von Dateien',
          nl: 'Informatie over het uploaden van bestanden',
        }[idioma],
      );
      const symbol = el('span', 'i');
      symbol.setAttribute('aria-hidden', 'true');
      info.append(symbol);
      const tooltip = el('div', '', 'asistente-files-tooltip');
      tooltip.id = 'asistente-files-help';
      tooltip.setAttribute('role', 'tooltip');
      tooltip.hidden = true;
      tooltip.append(el('p', copy.help));
      if (browserOCR?.()) {
        tooltip.append(
          el('p', uiV2('OCR en tu navegador · hasta 5 páginas por PDF y 12 por lote.', idioma)),
        );
      }
      info.setAttribute('aria-describedby', tooltip.id);
      heading.before(guidance);
      guidance.append(titleRow);
      titleRow.append(heading, info, tooltip);
      guidance.onpointerenter = (event) => {
        if (event.pointerType === 'mouse') tooltip.hidden = false;
      };
      guidance.onpointerleave = (event) => {
        if (event.pointerType === 'mouse' && !guidance.querySelector('button:focus-visible'))
          tooltip.hidden = true;
      };
      info.onfocus = () => {
        if (info.matches(':focus-visible')) tooltip.hidden = false;
      };
      info.onblur = () => {
        tooltip.hidden = true;
      };
      info.onclick = (event) => {
        tooltip.hidden = event.pointerType === 'mouse' ? false : !tooltip.hidden;
        if (!tooltip.hidden && document.activeElement !== info) info.focus();
      };
      guidance.onkeydown = (event) => {
        if (event.key === 'Escape') tooltip.hidden = true;
      };
      const zone = el('div', '', 'asistente-upload-zone');
      zone.append(firstScreenIcon('cloud'), el('strong', copy.drop));
      const limits = el('p', copy.formats + ' · ' + t(36), 'asistente-file-limits');
      limits.id = 'asistente-file-limits';
      const input = el('input');
      input.type = 'file';
      input.multiple = true;
      input.accept = archivo.accept;
      input.hidden = true;
      input.setAttribute('aria-label', t(12));
      const select = boton(15, () => input.click(), 'secundario asistente-upload-select');
      select.textContent = copy.select;
      select.prepend(firstScreenIcon('files'));
      select.setAttribute('aria-describedby', limits.id + ' ' + tooltip.id);
      select.onfocus = () => {
        if (select.matches(':focus-visible')) tooltip.hidden = false;
      };
      select.onblur = () => {
        tooltip.hidden = true;
      };
      const addFiles = (selected) => {
        const nuevos = [...selected].filter(
          (f) =>
            !archivos.some(
              (a) => a.name === f.name && a.size === f.size && a.lastModified === f.lastModified,
            ),
        );
        if (
          archivos.length + nuevos.length > 5 ||
          [...archivos, ...nuevos].reduce((s, f) => s + f.size, 0) > 10 * 1024 * 1024
        ) {
          errorCampo(select, t(36));
          input.value = '';
          return;
        }
        const allowed = String(input.accept)
          .split(',')
          .map((s) => s.trim().toLowerCase());
        if (
          nuevos.some(
            (f) =>
              !allowed.includes(f.type.toLowerCase()) &&
              !allowed.some((x) => x.startsWith('.') && f.name.toLowerCase().endsWith(x)),
          )
        ) {
          errorCampo(
            select,
            {
              es: 'Selecciona un archivo de los formatos admitidos.',
              ca: 'Selecciona un fitxer admès.',
              en: 'Select a supported file.',
              fr: 'Choisissez un fichier pris en charge.',
              de: 'Wählen Sie eine unterstützte Datei.',
              nl: 'Selecteer een ondersteund bestand.',
            }[idioma],
          );
          input.value = '';
          return;
        }
        archivos.push(...nuevos);
        archivosPendientes = 0;
        guardarEntrada();
        aviso('');
        render(false);
      };
      input.onchange = () => addFiles(input.files);
      zone.ondragover = (event) => {
        event.preventDefault();
        zone.classList.add('asistente-upload-drag');
      };
      zone.ondragleave = (event) => {
        if (!zone.contains(event.relatedTarget)) zone.classList.remove('asistente-upload-drag');
      };
      zone.ondrop = (event) => {
        event.preventDefault();
        zone.classList.remove('asistente-upload-drag');
        if (event.dataTransfer?.files.length) addFiles(event.dataTransfer.files);
      };
      zone.append(input, select);
      guidance.append(zone);
      area.append(limits);
      const lista = el('ul', '', 'archivos-asistente');
      for (const f of archivos) {
        const li = el('li');
        if (['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) {
          if (!miniaturas.has(f)) miniaturas.set(f, URL.createObjectURL(f));
          const img = el('img');
          img.src = miniaturas.get(f);
          img.alt = f.name;
          li.append(img);
        }
        li.append(el('span', f.name));
        const quitar = el('button', '\u00d7', 'secundario');
        quitar.type = 'button';
        quitar.setAttribute('aria-label', '\u00d7 ' + f.name);
        quitar.onclick = () => {
          if (miniaturas.has(f)) {
            URL.revokeObjectURL(miniaturas.get(f));
            miniaturas.delete(f);
          }
          archivos = archivos.filter((a) => a !== f);
          guardarEntrada();
          render();
        };
        li.append(quitar);
        lista.append(li);
      }
      area.append(lista);
      const terminar = boton(
        16,
        () => {
          if (archivos.length) emitir();
        },
        'asistente-web-continuar',
      );
      terminar.textContent = copy.analyze;
      terminar.disabled = !archivos.length;
      acciones.append(
        terminar,
        boton(13, () => ir('text'), 'secundario asistente-web-alternativa'),
        boton(17, () => ir('source'), 'asistente-entrada-atras'),
      );
    } else if (estado === 'text') {
      const copy = textScreen[idioma];
      heading.textContent = copy.title;
      area.append(el('p', copy.help, 'asistente-entrada-ayuda'));
      const labelRow = el('div', '', 'asistente-text-label-row');
      const label = el('label', copy.label);
      label.htmlFor = 'asistente-menu-text';
      const count = el('span', '', 'asistente-text-count');
      labelRow.append(label, count);
      const campo = el('textarea');
      campo.id = 'asistente-menu-text';
      campo.rows = 7;
      campo.maxLength = 20000;
      campo.value = texto;
      campo.placeholder = copy.example;
      const note = el('p', copy.note, 'asistente-text-note');
      note.id = 'asistente-text-note';
      campo.setAttribute('aria-describedby', note.id);
      const textField = el('div', '', 'asistente-text-field');
      note.setAttribute('role', 'tooltip');
      textField.append(campo, note);
      area.append(labelRow, textField);
      const terminar = boton(
        16,
        () => {
          // Read the current control, including pasted/autofilled content.
          texto = campo.value;
          if (texto.trim()) emitir();
        },
        'asistente-web-continuar',
      );
      terminar.textContent = copy.analyze;
      const update = () => {
        count.textContent =
          new Intl.NumberFormat(idioma).format(campo.value.length) + ' ' + copy.count;
        terminar.disabled = !campo.value.trim();
      };
      update();
      campo.oninput = () => {
        texto = campo.value;
        guardarEntrada();
        update();
      };
      const files = boton(12, () => ir('files'), 'secundario asistente-web-alternativa');
      files.prepend(firstScreenIcon('files'));
      acciones.append(
        terminar,
        files,
        boton(17, () => ir('source'), 'asistente-entrada-atras'),
      );
    } else if (estado === 'summary') {
      const copy = summaryScreen[idioma];
      heading.textContent = copy.title;
      const titleRow = el('div', '', 'asistente-summary-title');
      heading.before(titleRow);
      titleRow.append(heading, el('span', t(34), 'asistente-summary-unpublished'));
      const resumen = resumir(borrador);
      const lista = el('ul', '', 'import-summary');
      const number = new Intl.NumberFormat(idioma);
      const stat = (key, label, value, pending = false) => {
        const card = el('li', '', 'asistente-summary-stat');
        card.dataset.stat = key;
        if (pending) card.classList.add('asistente-summary-pending');
        const content = el('div', '', 'asistente-summary-copy');
        content.append(
          el('span', label, 'asistente-summary-label'),
          el('strong', value, 'asistente-summary-value'),
        );
        card.append(firstScreenIcon(key), content);
        return card;
      };
      const prices = (borrador.productos || []).filter((p) => centimos(p.precio) !== null).length;
      const hours = Boolean(resumen.horario || borrador.webEvidence?.horario?.length);
      lista.append(
        stat('products', copy.products, number.format(resumen.productos)),
        stat(
          'prices',
          copy.prices,
          number.format(prices) + ' ' + copy.of + ' ' + number.format(resumen.productos),
        ),
        stat('images', copy.images, number.format(resumen.imagenes)),
        stat('shop', t(41), resumen.nombre || t(25), !resumen.nombre),
        stat('address', t(22), resumen.direccion || t(25), !resumen.direccion),
        stat('hours', t(23), t(hours ? 24 : 25), !hours),
      );
      area.append(lista);
      const accordion = (key, title, initial = false) => {
        const details = el('details', '', 'asistente-summary-section');
        details.dataset.summarySection = key;
        details.open = summarySections.get(key) ?? initial;
        details.addEventListener('toggle', () => {
          if (details.isConnected) summarySections.set(key, details.open);
        });
        details.append(el('summary', title));
        const body = el('div', '', 'asistente-summary-section-body');
        details.append(body);
        area.append(details);
        return body;
      };
      if (resumen.categorias.length) {
        const categories = el('ul', '', 'asistente-summary-categories');
        for (const [category, count] of resumen.categorias)
          categories.append(el('li', category + ': ' + number.format(count)));
        accordion(
          'categories',
          copy.categories + ' (' + number.format(resumen.categorias.length) + ')',
        ).append(categories);
      }
      if (borrador.webSource) {
        const missing = (borrador.productos ?? []).filter(
          (p) => p.origenWeb && centimos(p.precio) === null,
        ).length;
        const detailLabels = [];
        if (missing) detailLabels.push(number.format(missing) + ' ' + copy.pendingPrices);
        if (borrador.webMenuLinks?.length)
          detailLabels.push(number.format(borrador.webMenuLinks.length) + ' ' + copy.linkedSources);
        if (borrador.webLimited || borrador.webWarnings?.length) detailLabels.push(copy.partial);
        const webBody = accordion(
          'web',
          copy.webDetails + (detailLabels.length ? ' · ' + detailLabels.join(' · ') : ''),
          !resumen.productos,
        );
        const webNotice = (message) => webBody.append(el('p', message, 'ayuda'));
        webBody.append(
          el(
            'p',
            {
              es: '¿La carta de tu web está completa y actualizada? Si falta algo, completa la información con fotos, PDF o texto.',
              ca: 'La carta del web és completa i actualitzada? Completa la informació si hi falta res.',
              en: 'Is your online menu complete and current? Add photos, PDF or text if anything is missing.',
              fr: 'Votre carte en ligne est-elle complète et à jour ? Complétez-la si nécessaire.',
              de: 'Ist Ihre Online-Speisekarte vollständig und aktuell? Ergänzen Sie fehlende Angaben.',
              nl: 'Is je online menu compleet en actueel? Voeg ontbrekende informatie toe.',
            }[idioma],
            'ayuda',
          ),
        );
        if (missing) {
          const pendientes = {
            es: 'productos sin precio EUR verificado. Los precios ausentes quedarán a 0 € provisional hasta que los completes. Si hay varias sucursales, introduce la URL de la carta de tu local o aporta su PDF/fotos.',
            ca: 'productes sense preu EUR verificat. Els preus que falten quedaran a 0 € provisional fins que els completis. Si hi ha diverses sucursals, introdueix la URL de la carta del teu local o aporta el PDF/fotos.',
            en: 'products without verified EUR prices. Missing prices will remain at provisional €0 until you enter them. If there are multiple locations, enter the URL of your own location menu or upload its PDF/photos.',
            fr: 'produits sans prix EUR verifie. Les prix manquants resteront provisoirement à 0 €. Si plusieurs etablissements existent, saisissez la carte de votre etablissement ou chargez son PDF/photos.',
            de: 'Produkte ohne geprueften EUR-Preis. Fehlende Preise bleiben vorläufig bei 0 €. Bei mehreren Filialen die Speisekarten-URL der eigenen Filiale oder PDF/Fotos eingeben.',
            nl: 'producten zonder geverifieerde EUR-prijs. Ontbrekende prijzen blijven voorlopig € 0. Gebruik bij meerdere vestigingen de menu-URL van uw eigen vestiging of upload PDF/fotos.',
          };
          webNotice(missing + ' ' + pendientes[idioma]);
        }
        const webTexts = mensajesImportacionWeb(idioma);
        const recorrido = mensajesRecorridoWeb(idioma);
        if (Array.isArray(borrador.webPages) && borrador.webPages.length) {
          const panel = el('details');
          panel.append(el('summary', recorrido.pages + ': ' + borrador.webPages.length));
          const lista = el('ul');
          for (const url of borrador.webPages.slice(0, 8)) lista.append(el('li', url));
          panel.append(lista);
          webBody.append(panel);
        }
        if (borrador.webLimited || borrador.webWarnings?.length) {
          webNotice(recorrido.partial);
          if (borrador.webWarnings?.length) {
            const lista = el('ul');
            for (const w of borrador.webWarnings.slice(0, 6))
              lista.append(el('li', w.url + ' - ' + avisoImportacionWeb(idioma, w.code)));
            webBody.append(lista);
          }
        }
        if (borrador.webMenuPdfs?.length) {
          webNotice(recorrido.pdf);
          const lista = el('ul');
          for (const url of borrador.webMenuPdfs.slice(0, 8)) lista.append(el('li', url));
          webBody.append(lista);
        }
        if (borrador.webCatalogStatus === 'dynamic' && !resumen.productos)
          webNotice(webTexts.dynamic);
        else if (borrador.webCatalogStatus === 'empty' && !resumen.productos)
          webNotice(webTexts.empty);
        const renderTexts = mensajesRenderWeb(idioma);
        if (borrador.webRenderedSource) {
          webBody.append(el('p', renderTexts.source + ': ' + borrador.webRenderedSource, 'ayuda'));
          if (!resumen.productos) webNotice(renderTexts.empty);
        }
        if (
          webRenderDisponible?.() &&
          !resumen.productos &&
          !borrador.webRenderedSource &&
          typeof borrador.webRenderAuth === 'string' &&
          normalizarUrl(borrador.webRenderSource)
        ) {
          const section = el('div', '', 'candidato-web');
          section.append(
            el('p', renderTexts.description, 'ayuda'),
            el('p', borrador.webRenderSource, 'ayuda'),
          );
          const label = el('label', '', 'confirmar'),
            check = el('input');
          check.type = 'checkbox';
          label.append(check, el('span', renderTexts.consent));
          const action = el('button', renderTexts.analyze, 'secundario');
          action.type = 'button';
          action.disabled = true;
          check.disabled = cargando || renderRetryAt > Date.now();
          check.onchange = () => {
            action.disabled = cargando || renderRetryAt > Date.now() || !check.checked;
          };
          action.onclick = () => {
            if (!cargando && check.checked) importarWebRender();
          };
          section.append(label, action);
          webBody.append(section);
        }
        if (borrador.webMenuSource)
          webBody.append(el('p', webTexts.source + ': ' + borrador.webMenuSource, 'ayuda'));
        if (Array.isArray(borrador.webMenuLinks) && borrador.webMenuLinks.length) {
          webBody.append(el('p', webTexts.found, 'ayuda'));
          for (const proposal of borrador.webMenuLinks.slice(0, 4)) {
            if (typeof proposal !== 'string' || !normalizarUrl(proposal)) continue;
            const section = el('div', '', 'candidato-web');
            section.append(el('p', proposal, 'ayuda'));
            const label = el('label', '', 'confirmar'),
              check = el('input');
            check.type = 'checkbox';
            label.append(check, el('span', webTexts.consent));
            const action = el('button', webTexts.analyze, 'secundario');
            action.type = 'button';
            action.disabled = true;
            check.onchange = () => {
              action.disabled = !check.checked;
            };
            action.onclick = () => {
              if (check.checked) importarWeb(proposal);
            };
            section.append(label, action);
            webBody.append(section);
          }
        }
      }
      const revisar = boton(27, () => avanzar('review'), 'asistente-web-continuar');
      const reviewHelp = el('span', copy.help, 'asistente-summary-review-tooltip');
      reviewHelp.id = 'asistente-summary-review-help';
      reviewHelp.setAttribute('role', 'tooltip');
      revisar.setAttribute('aria-label', t(27));
      revisar.setAttribute('aria-describedby', reviewHelp.id);
      revisar.append(reviewHelp);
      acciones.append(
        revisar,
        boton(28, () => avanzar('preview'), 'secundario asistente-summary-preview'),
        boton(26, () => ir('source'), 'secundario asistente-summary-more'),
        boton(17, () => ir(origenResumen, false), 'asistente-entrada-atras'),
        boton(
          31,
          async () => {
            try {
              await persistir(borrador);
              aviso(t(34) + ' \u00b7 ' + t(31));
            } catch (error) {
              guardarError(error);
            }
          },
          'asistente-entrada-guardar',
        ),
      );
    } else if (estado === 'category') {
      const categoryTitle = borrador.manualEntry
        ? {
            es: 'Tipo de comercio',
            ca: 'Tipus de comerç',
            en: 'Business type',
            fr: 'Type de commerce',
            de: 'Geschäftstyp',
            nl: 'Type bedrijf',
          }[idioma]
        : t(29);
      heading.textContent = categoryTitle;
      const sel = el('select');
      sel.setAttribute('aria-label', categoryTitle);
      sel.title = uiV2('El tipo de comercio determina qué plantillas puedes elegir.', idioma);
      sel.setAttribute('aria-description', sel.title);
      for (const [value, name] of Object.entries(tipos).filter(
        ([id]) => !['kebab', 'bebidas'].includes(id),
      )) {
        const names = {
          heladeria: {
            ca: 'Gelateria',
            en: 'Ice cream shop',
            fr: 'Glacier',
            de: 'Eisdiele',
            nl: 'IJssalon',
          },
          cafeteria: { ca: 'Cafeteria', en: 'Café', fr: 'Café', de: 'Café', nl: 'Café' },
          restaurante: {
            ca: 'Restaurant',
            en: 'Restaurant',
            fr: 'Restaurant',
            de: 'Restaurant',
            nl: 'Restaurant',
          },
          pasteleria: {
            ca: 'Pastisseria o forn',
            en: 'Bakery or pastry shop',
            fr: 'Pâtisserie ou boulangerie',
            de: 'Konditorei oder Bäckerei',
            nl: 'Bakkerij of patisserie',
          },
          hamburgueseria: {
            ca: 'Hamburgueseria',
            en: 'Burger restaurant',
            fr: 'Restaurant de burgers',
            de: 'Burgerrestaurant',
            nl: 'Burgerrestaurant',
          },
          cocteleria: {
            ca: 'Bar / cocteleria',
            en: 'Bar / cocktail bar',
            fr: 'Bar / bar à cocktails',
            de: 'Bar / Cocktailbar',
            nl: 'Bar / cocktailbar',
          },
          fermentos: {
            ca: 'Botiga de fermentats',
            en: 'Fermented foods shop',
            fr: 'Boutique de produits fermentés',
            de: 'Laden für fermentierte Produkte',
            nl: 'Winkel met gefermenteerde producten',
          },
          otro: {
            ca: 'Altres comerços',
            en: 'Other businesses',
            fr: 'Autres commerces',
            de: 'Andere Geschäfte',
            nl: 'Andere winkels',
          },
        };
        const opt = el('option', names[value]?.[idioma] || name);
        opt.value = value;
        sel.append(opt);
      }
      sel.value = tipo;
      sel.onchange = () => {
        tipo = sel.value;
        if (plantillaElegida?.() && !templateMatchesType(plantillaElegida(), tipo))
          elegirPlantilla(null);
        render(false);
        area.querySelector('select[aria-label="' + categoryTitle + '"]')?.focus();
      };
      const choices = el('div', '', 'category-template-controls');
      const fields = el('div', '', 'category-template-fields');
      choices.append(fields);
      fields.append(sel);
      const templateLabel = el('label', templateLabels[0], 'asistente-template-selector');
      const choice = el('select', '', 'template-choice-select');
      choice.setAttribute('aria-label', templateLabels[0]);
      choice.title = uiV2(
        'Elige una plantilla compatible. La vista previa se actualizará sin cambiar tus productos.',
        idioma,
      );
      choice.setAttribute('aria-description', choice.title);
      for (const [id, title] of opcionesPlantilla(idioma, tipo)) {
        const item = el('option', title);
        item.value = id;
        choice.append(item);
      }
      choice.value = templateMatchesType(selected, tipo)
        ? selected
        : templateForBusinessType(tipo) || '';
      choice.onchange = () => {
        elegirPlantilla(choice.value || null);
        render(false);
        area.querySelector('.template-choice-select')?.focus();
      };
      templateLabel.append(choice);
      fields.append(templateLabel);
      const miniature = miniaturaPlantilla?.(tipo, idioma, selected, borrador);
      if (miniature) choices.append(miniature);
      area.append(choices);
      acciones.append(
        boton(17, volverDesdeCategoria, 'asistente-category-back'),
        boton(30, terminarCategoria, 'asistente-category-confirm'),
      );
    } else if (estado === 'orderMode') {
      const modeLabels = {
        es: [
          '¿Cómo quieres utilizar Pide-Paga?',
          'Solo carta digital',
          'Carta y pedidos',
          'Pedidos parciales',
        ],
        ca: [
          'Com vols utilitzar Pide-Paga?',
          'Només carta digital',
          'Carta i comandes',
          'Comandes parcials',
        ],
        en: [
          'How will you use Pide-Paga?',
          'Digital menu only',
          'Menu and orders',
          'Partial orders',
        ],
        fr: [
          'Comment utiliser Pide-Paga ?',
          'Carte numérique uniquement',
          'Carte et commandes',
          'Commandes partielles',
        ],
        de: [
          'Wie möchten Sie Pide-Paga nutzen?',
          'Nur digitale Karte',
          'Karte und Bestellungen',
          'Teilbestellungen',
        ],
        nl: [
          'Hoe wil je Pide-Paga gebruiken?',
          'Alleen digitale kaart',
          'Kaart en bestellingen',
          'Gedeeltelijke bestellingen',
        ],
      }[idioma];
      const modeHelp = {
        es: [
          'Tus clientes consultan la carta y los precios, sin hacer pedidos en la plataforma.',
          'Tus clientes consultan la carta y pueden hacer pedidos a través de Pide-Paga.',
          'Elige qué productos se pueden pedir en línea; los demás se piden al personal.',
        ],
        ca: [
          'Els clients consulten la carta i els preus, sense fer comandes a la plataforma.',
          'Els clients consulten la carta i poden fer comandes a través de Pide-Paga.',
          'Tria quins productes es poden demanar en línia; la resta, al personal.',
        ],
        en: [
          'Customers can view the menu and prices, without ordering on the platform.',
          'Customers can view the menu and place orders through Pide-Paga.',
          'Choose which products can be ordered online; customers ask staff for the rest.',
        ],
        fr: [
          'Les clients consultent la carte et les prix, sans commander sur la plateforme.',
          'Les clients consultent la carte et commandent via Pide-Paga.',
          'Choisissez les produits commandables en ligne ; les autres sont à demander au personnel.',
        ],
        de: [
          'Kunden sehen Karte und Preise, ohne auf der Plattform zu bestellen.',
          'Kunden sehen die Karte und können über Pide-Paga bestellen.',
          'Wählen Sie, welche Produkte online bestellt werden können; den Rest beim Personal.',
        ],
        nl: [
          'Klanten bekijken de kaart en prijzen, zonder via het platform te bestellen.',
          'Klanten bekijken de kaart en kunnen bestellen via Pide-Paga.',
          'Kies welke producten online bestelbaar zijn; de rest vragen klanten aan het personeel.',
        ],
      }[idioma];
      heading.textContent = modeLabels[0];
      for (const [i, key] of ['catalog', 'full', 'partial'].entries()) {
        const button = el('button', '', 'asistente-choice asistente-mode-choice');
        button.type = 'button';
        button.dataset.mode = key;
        button.setAttribute('aria-label', modeLabels[i + 1]);
        if (borrador.orderMode === key) button.setAttribute('aria-current', 'true');
        const tooltip = el('span', modeHelp[i], 'asistente-mode-tooltip');
        tooltip.id = 'asistente-mode-help-' + key;
        tooltip.setAttribute('role', 'tooltip');
        button.setAttribute('aria-describedby', tooltip.id);
        const marker = el('span', '›', 'asistente-source-indicator');
        marker.setAttribute('aria-hidden', 'true');
        button.append(firstScreenIcon(key), el('span', modeLabels[i + 1]), marker, tooltip);
        button.onclick = () => {
          borrador.orderMode = key;
          if (destino === 'preview') void finalizarRevision(2);
          else irRevision('nombre');
        };
        acciones.append(button);
      }
      acciones.append(boton(17, () => irRevision('category'), 'asistente-mode-back'));
    } else if (pasosRevision.includes(estado)) {
      renderRevision({
        estado,
        borrador,
        idioma,
        heading,
        area,
        acciones,
        ir: irRevision,
        guardar: guardarRevision,
        cambiar: cambiarRevision,
        finalizar: () => finalizarRevision(2),
        detalles: () => finalizarRevision(1),
        atras: {
          text: t(17),
          fn: () => irRevision(pasosRevision[pasosRevision.indexOf(estado) - 1]),
        },
        preview: t(28),
        aviso,
      });
    }
    if (['web', 'url', 'source', 'files', 'text'].includes(estado) && guardarCapturaAhora) {
      const save = boton(
        31,
        async () => {
          guardarEntrada();
          try {
            await guardarCapturaAhora();
            aviso(t(31));
          } catch (error) {
            guardarError(error);
          }
        },
        compactEntry ? 'asistente-entrada-guardar' : 'link',
      );
      if (estado === 'web') save.prepend(firstScreenIcon('save'));
      acciones.append(save);
    }
    area.append(acciones);
    if (['url', 'text', 'summary', 'files'].includes(estado) && saveStatus) area.append(saveStatus);
    if (foco && ['category', 'orderMode'].includes(estado)) {
      heading.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    } else if (foco && ['nombre', 'direccion', 'horario', 'productos'].includes(estado)) {
      if (!area.contains(document.activeElement)) heading.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    } else if (foco && !area.contains(document.activeElement)) heading.focus();
  }
  return {
    iniciar,
    abrir,
    resumen,
    entradaManual,
    analisisTerminado,
    progresoEdicion,
    hidratar,
    reanudarRevision,
    ocultar: () => {
      area.hidden = true;
    },
    actualizar: () => {
      if (!area.hidden && !cargando) render(false);
    },
  };
}
