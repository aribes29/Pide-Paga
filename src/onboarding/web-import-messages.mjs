const mensajes = {
  es: {
    found:
      'Hemos encontrado un enlace explícito a la carta. Confirma la autorización antes de analizar esa otra fuente.',
    consent: 'Autorizo importar datos públicos de esta carta como fuente de mi comercio.',
    analyze: 'Analizar carta enlazada',
    source: 'Carta adicional analizada',
    empty:
      'La web se leyó, pero no encontramos productos con precios verificables. Sube PDF/fotos o pega el texto de tu carta.',
    dynamic:
      'Esta carta parece cargar los productos mediante JavaScript. No ejecutamos esos scripts. Sube PDF/fotos o copia y pega los productos y precios.',
    errors: [
      'URL pública HTTPS no válida. Comprueba la dirección.',
      'No se pudo verificar el dominio público.',
      'La web tardó demasiado. Prueba otra vez.',
      'La web no permitió leer su página pública. Puedes subir la carta.',
      'La respuesta no contiene HTML compatible. Sube PDF/fotos o pega el texto.',
      'El documento supera el límite. Sube la carta.',
      'La web redirige a otra dirección. Introduce la URL final del menú si es tu carta.',
      'No se pudo conectar con la web. Prueba otra vez o sube la carta.',
      'El lector local no respondió correctamente. Comprueba que está iniciado y vuelve a intentar.',
      'El lector está ocupado. Espera un momento y vuelve a intentar.',
    ],
  },
  ca: {
    found:
      "Hem trobat un enllaç explícit a la carta. Confirma l'autorització abans d'analitzar aquesta altra font.",
    consent: "Autoritzo importar dades públiques d'aquesta carta del meu comerç.",
    analyze: 'Analitzar carta enllaçada',
    source: 'Carta addicional analitzada',
    empty:
      "S'ha llegit el web però no s'han trobat productes amb preus verificables. Puja PDF/fotos o enganxa el text de la carta.",
    dynamic:
      'La carta sembla carregar els productes amb JavaScript. No executem aquests scripts. Puja PDF/fotos o enganxa els productes i preus.',
    errors: [
      'URL pública HTTPS no vàlida.',
      "No s'ha pogut verificar el domini públic.",
      'El web ha trigat massa. Torna-ho a provar.',
      'El web no permet llegir la pàgina pública. Puja la carta.',
      'La resposta no conté HTML compatible. Puja PDF/fotos o enganxa el text.',
      'El document supera el límit. Puja la carta.',
      "El web redirigeix a una altra adreça. Introdueix l'URL final de la carta.",
      "No s'ha pogut connectar al web. Torna-ho a provar o puja la carta.",
      'El lector local no respon correctament. Comprova que està iniciat.',
      'El lector està ocupat. Espera un moment i torna-ho a provar.',
    ],
  },
  en: {
    found:
      'We found an explicit menu link. This is a separate source: confirm permission before analysing it.',
    consent: 'I authorize importing public menu data from this separate source for my business.',
    analyze: 'Analyse linked menu',
    source: 'Additional menu analysed',
    empty:
      'The website was read, but no products with verifiable prices were found. Upload a PDF or photos, or paste your menu text.',
    dynamic:
      'This menu appears to load its products with JavaScript. We do not run those scripts. Upload a PDF or photos, or copy and paste the products and prices.',
    errors: [
      'Invalid public HTTPS URL. Check the address.',
      'Could not verify the public website domain.',
      'The website took too long to respond. Try again.',
      'The website did not allow its public page to be read. You can upload the menu.',
      'The response does not contain compatible HTML. Upload a PDF, photos or paste the text.',
      'The document exceeds the reading limit. Upload the menu instead.',
      'The website redirects to another address. Enter the final URL if it is your menu.',
      'Could not connect to the website. Try again or upload the menu.',
      'The local reader did not respond correctly. Check that it is running and try again.',
      'The reader is busy. Wait a moment and try again.',
    ],
  },
  fr: {
    found:
      "Un lien explicite vers la carte a été trouvé. Confirmez l'autorisation avant d'analyser cette autre source.",
    consent: "J'autorise l'importation des données publiques de cette carte pour mon commerce.",
    analyze: 'Analyser la carte liée',
    source: 'Carte supplémentaire analysée',
    empty:
      "Le site a été lu, mais aucun produit avec prix vérifiable n'a été trouvé. Chargez un PDF, des photos ou collez le texte.",
    dynamic:
      "Cette carte semble charger les produits avec JavaScript. Nous n'exécutons pas ces scripts. Chargez un PDF, des photos ou collez les produits et prix.",
    errors: [
      'URL HTTPS publique invalide.',
      'Impossible de vérifier le domaine public.',
      'Le site a mis trop de temps à répondre. Réessayez.',
      'Le site ne permet pas de lire sa page publique. Chargez la carte.',
      'La réponse ne contient pas de HTML compatible. Chargez un PDF ou des photos, ou collez le texte.',
      'Le document dépasse la limite. Chargez la carte.',
      "Le site redirige vers une autre adresse. Saisissez l'URL finale de votre carte.",
      'Impossible de se connecter au site. Réessayez ou chargez la carte.',
      "Le lecteur local ne répond pas correctement. Vérifiez qu'il fonctionne.",
      'Le lecteur est occupé. Patientez et réessayez.',
    ],
  },
  de: {
    found:
      'Ein ausdrücklicher Speisekartenlink wurde gefunden. Bestätigen Sie die Berechtigung vor der Analyse der anderen Quelle.',
    consent:
      'Ich erlaube den Import öffentlicher Speisekartendaten dieser Quelle für mein Geschäft.',
    analyze: 'Verlinkte Speisekarte analysieren',
    source: 'Zusätzliche Speisekarte analysiert',
    empty:
      'Die Webseite wurde gelesen, aber keine Produkte mit überprüfbaren Preisen gefunden. Laden Sie PDF/Fotos hoch oder fügen Sie den Text ein.',
    dynamic:
      'Diese Speisekarte scheint Produkte per JavaScript zu laden. Wir führen diese Skripte nicht aus. Laden Sie PDF/Fotos hoch oder fügen Sie Produkte und Preise ein.',
    errors: [
      'Ungültige öffentliche HTTPS-URL.',
      'Die öffentliche Domain konnte nicht überprüft werden.',
      'Die Webseite hat zu lange gebraucht. Versuchen Sie es erneut.',
      'Die öffentliche Seite konnte nicht gelesen werden. Laden Sie die Speisekarte hoch.',
      'Die Antwort enthält kein kompatibles HTML. Laden Sie PDF/Fotos hoch oder fügen Sie Text ein.',
      'Das Dokument ist zu groß. Laden Sie die Speisekarte hoch.',
      'Die Webseite leitet weiter. Geben Sie die endgültige URL Ihrer Speisekarte ein.',
      'Keine Verbindung zur Webseite. Versuchen Sie es erneut oder laden Sie die Karte hoch.',
      'Der lokale Leser antwortet nicht korrekt. Prüfen Sie, ob er läuft.',
      'Der Leser ist beschäftigt. Warten Sie kurz und versuchen Sie es erneut.',
    ],
  },
  nl: {
    found:
      'Er is een expliciete menukaartlink gevonden. Bevestig toestemming voordat u deze andere bron analyseert.',
    consent:
      'Ik geef toestemming om openbare menugegevens uit deze bron voor mijn zaak te importeren.',
    analyze: 'Gekoppelde menukaart analyseren',
    source: 'Aanvullende menukaart geanalyseerd',
    empty:
      "De website is gelezen, maar er zijn geen producten met verifieerbare prijzen gevonden. Upload PDF/foto's of plak de menutekst.",
    dynamic:
      "Deze menukaart lijkt producten via JavaScript te laden. We voeren deze scripts niet uit. Upload PDF/foto's of plak producten en prijzen.",
    errors: [
      'Ongeldige openbare HTTPS-URL.',
      'Het openbare domein kon niet worden gecontroleerd.',
      'De website reageerde te langzaam. Probeer opnieuw.',
      'De openbare pagina kon niet worden gelezen. Upload de menukaart.',
      "De reactie bevat geen ondersteunde HTML. Upload PDF/foto's of plak de tekst.",
      'Het document is te groot. Upload de menukaart.',
      'De website verwijst door. Voer de uiteindelijke URL van uw menu in.',
      'Geen verbinding met de website. Probeer opnieuw of upload het menu.',
      'De lokale lezer reageert niet goed. Controleer of deze actief is.',
      'De lezer is bezet. Wacht even en probeer opnieuw.',
    ],
  },
};
export const mensajesImportacionWeb = (lang) => mensajes[lang] ?? mensajes.es;
const hostNotEnabled = {
  es: 'Este dominio todavía no está habilitado para la lectura web en este entorno. Puedes aportar tu carta en PDF, foto o texto.',
  ca: 'Aquest domini encara no està habilitat per a la lectura web en aquest entorn. Pots aportar la carta en PDF, foto o text.',
  en: 'This domain is not yet enabled for web reading in this environment. You can provide a PDF, photo or text menu.',
  fr: 'Ce domaine n’est pas encore autorisé pour la lecture web dans cet environnement. Vous pouvez fournir un PDF, une photo ou du texte.',
  de: 'Diese Domain ist noch nicht für das Weblesen in dieser Umgebung freigegeben. Sie können die Karte als PDF, Foto oder Text bereitstellen.',
  nl: 'Dit domein is nog niet vrijgegeven voor weblezen in deze omgeving. U kunt de menukaart als PDF, foto of tekst aanleveren.',
};
export function avisoImportacionWeb(lang, code) {
  if (code === 'web-host') return hostNotEnabled[lang] ?? hostNotEnabled.es;
  const i = [
    'web-url',
    'web-dns',
    'web-timeout',
    'web-http',
    'web-format',
    'web-limit',
    'web-redirect',
    'web-network',
    'web-connector',
    'web-busy',
  ].indexOf(code);
  return mensajesImportacionWeb(lang).errors[i < 0 ? 7 : i];
}

const mensajesRecorrido = {
  es: {
    pages: 'Páginas revisadas',
    partial:
      'La revisión de la web es parcial: algunas páginas no se pudieron leer o se alcanzó el límite. Comprueba los datos y aporta la carta si falta información.',
    pdf: 'Se encontró una carta PDF. Descárgala de tu web y súbela al asistente; no se ha descargado automáticamente.',
  },
  ca: {
    pages: 'Pàgines revisades',
    partial:
      "La revisió web és parcial: no s'han pogut llegir algunes pàgines o s'ha arribat al límit. Comprova les dades i aporta la carta si cal.",
    pdf: "S'ha trobat una carta PDF. Baixa-la del teu web i puja-la a l'assistent; no s'ha baixat automàticament.",
  },
  en: {
    pages: 'Pages reviewed',
    partial:
      'The website review is incomplete: some pages could not be read or the limit was reached. Check the data and provide your menu if anything is missing.',
    pdf: 'A PDF menu was found. Download it from your website and upload it in the assistant; it was not downloaded automatically.',
  },
  fr: {
    pages: 'Pages consultées',
    partial:
      "La consultation est partielle : certaines pages n'ont pas pu être lues ou la limite a été atteinte. Vérifiez les données et fournissez la carte si nécessaire.",
    pdf: "Une carte PDF a été trouvée. Téléchargez-la depuis votre site et chargez-la dans l'assistant ; elle n'a pas été téléchargée automatiquement.",
  },
  de: {
    pages: 'Geprüfte Seiten',
    partial:
      'Die Websiteprüfung ist unvollständig: Einige Seiten konnten nicht gelesen werden oder das Limit wurde erreicht. Prüfen Sie die Daten und ergänzen Sie die Speisekarte.',
    pdf: 'Eine PDF-Speisekarte wurde gefunden. Laden Sie sie von Ihrer Website herunter und im Assistenten hoch; sie wurde nicht automatisch heruntergeladen.',
  },
  nl: {
    pages: "Gecontroleerde pagina's",
    partial:
      "De websitecontrole is onvolledig: sommige pagina's konden niet worden gelezen of de limiet is bereikt. Controleer de gegevens en voeg zo nodig het menu toe.",
    pdf: 'Er is een PDF-menukaart gevonden. Download deze van uw website en upload deze in de assistent; hij is niet automatisch gedownload.',
  },
};
export const mensajesRecorridoWeb = (lang) => mensajesRecorrido[lang] ?? mensajesRecorrido.es;

const renderWebMessages = {
  es: {
    description:
      'Lectura de carta dinámica (opcional). Si autorizas, Cloudflare Browser Run abrirá solo esta página pública sin tus credenciales. Puede no funcionar; sigue disponible la carga de carta.',
    consent:
      'Autorizo abrir esta página pública con Cloudflare Browser Run para extraer los productos de mi comercio.',
    analyze: 'Analizar carta dinámica',
    loading: 'Analizando carta dinámica…',
    source: 'Carta dinámica analizada',
    empty: 'No se encontraron productos verificables. Sube PDF/fotos o pega el texto de la carta.',
    errors: {
      'web-render-disabled': 'La lectura dinámica no está configurada o no está disponible.',
      'web-render-auth':
        'La autorización de lectura ya no es válida. Vuelve a analizar la web y confirma.',
      'web-render-blocked':
        'La lectura dinámica está bloqueada para esta página. Puedes aportar tu carta.',
      'web-render-quota':
        'Se ha agotado la cuota gratuita diaria. La lectura dinámica se bloquea hasta el próximo día UTC.',
      'web-render-busy': 'El lector dinámico está ocupado. Espera y vuelve a intentar.',
      'web-render-timeout': 'La lectura dinámica ha tardado demasiado. Puedes aportar tu carta.',
      'web-render-invalid':
        'La respuesta de lectura dinámica no es válida. Puedes aportar tu carta.',
      'web-render-network':
        'No se pudo analizar la carta dinámica. Puedes subir la carta o reintentarlo.',
    },
    from: 'Disponible a partir de',
  },
  ca: {
    description:
      'Lectura de carta dinàmica (opcional). Si ho autoritzes, Cloudflare Browser Run obrirà només aquesta pàgina pública sense les teves credencials. Pot no funcionar; pots pujar la carta.',
    consent:
      'Autoritzo obrir aquesta pàgina pública amb Cloudflare Browser Run per extreure els productes del meu comerç.',
    analyze: 'Analitzar carta dinàmica',
    loading: 'Analitzant carta dinàmica…',
    source: 'Carta dinàmica analitzada',
    empty: 'No s’han trobat productes verificables. Puja PDF/fotos o enganxa el text de la carta.',
    errors: {
      'web-render-disabled': 'La lectura dinàmica no està configurada o disponible.',
      'web-render-auth':
        'L’autorització de lectura ja no és vàlida. Torna a analitzar el web i confirma.',
      'web-render-blocked':
        'La lectura dinàmica està bloquejada per a aquesta pàgina. Pots aportar la carta.',
      'web-render-quota':
        'S’ha esgotat la quota gratuïta diària. La lectura dinàmica es bloqueja fins al pròxim dia UTC.',
      'web-render-busy': 'El lector dinàmic està ocupat. Espera i torna-ho a provar.',
      'web-render-timeout': 'La lectura dinàmica ha trigat massa. Pots aportar la carta.',
      'web-render-invalid': 'La resposta de lectura dinàmica no és vàlida. Pots aportar la carta.',
      'web-render-network':
        'No s’ha pogut analitzar la carta dinàmica. Puja la carta o torna-ho a provar.',
    },
    from: 'Disponible a partir de',
  },
  en: {
    description:
      'Optional dynamic menu reading. With your permission, Cloudflare Browser Run will open only this public page without your credentials. It may not work; you can still upload the menu.',
    consent:
      'I authorize Cloudflare Browser Run to open this public page to extract products for my business.',
    analyze: 'Analyse dynamic menu',
    loading: 'Analysing dynamic menu…',
    source: 'Dynamic menu analysed',
    empty: 'No verifiable products were found. Upload a PDF or photos, or paste your menu text.',
    errors: {
      'web-render-disabled': 'Dynamic reading is not configured or available.',
      'web-render-auth':
        'The reading authorization is no longer valid. Analyse the website again and confirm.',
      'web-render-blocked': 'Dynamic reading is blocked for this page. You can provide your menu.',
      'web-render-quota':
        'The free daily allowance is exhausted. Dynamic reading is blocked until the next UTC day.',
      'web-render-busy': 'The dynamic reader is busy. Wait and try again.',
      'web-render-timeout': 'Dynamic reading took too long. You can provide your menu.',
      'web-render-invalid': 'The dynamic reading response is not valid. You can provide your menu.',
      'web-render-network': 'Could not analyse the dynamic menu. Upload the menu or try again.',
    },
    from: 'Available from',
  },
  fr: {
    description:
      'Lecture de carte dynamique (facultative). Avec votre autorisation, Cloudflare Browser Run ouvrira uniquement cette page publique sans vos identifiants. Cela peut échouer ; vous pouvez toujours charger la carte.',
    consent:
      'J’autorise Cloudflare Browser Run à ouvrir cette page publique pour extraire les produits de mon commerce.',
    analyze: 'Analyser la carte dynamique',
    loading: 'Analyse de la carte dynamique…',
    source: 'Carte dynamique analysée',
    empty: 'Aucun produit vérifiable trouvé. Chargez un PDF, des photos ou collez le texte.',
    errors: {
      'web-render-disabled': 'La lecture dynamique n’est pas configurée ou disponible.',
      'web-render-auth':
        'L’autorisation de lecture n’est plus valide. Analysez à nouveau le site et confirmez.',
      'web-render-blocked':
        'La lecture dynamique est bloquée pour cette page. Vous pouvez fournir votre carte.',
      'web-render-quota':
        'Le quota quotidien gratuit est épuisé. La lecture dynamique est bloquée jusqu’au prochain jour UTC.',
      'web-render-busy': 'Le lecteur dynamique est occupé. Patientez et réessayez.',
      'web-render-timeout':
        'La lecture dynamique a pris trop de temps. Vous pouvez fournir votre carte.',
      'web-render-invalid':
        'La réponse de lecture dynamique est invalide. Vous pouvez fournir votre carte.',
      'web-render-network':
        'Impossible d’analyser la carte dynamique. Chargez la carte ou réessayez.',
    },
    from: 'Disponible à partir de',
  },
  de: {
    description:
      'Dynamische Speisekartenanalyse (optional). Mit Ihrer Zustimmung öffnet Cloudflare Browser Run nur diese öffentliche Seite ohne Ihre Zugangsdaten. Das kann fehlschlagen; Sie können die Karte weiterhin hochladen.',
    consent:
      'Ich erlaube Cloudflare Browser Run, diese öffentliche Seite zu öffnen, um Produkte für mein Geschäft zu extrahieren.',
    analyze: 'Dynamische Speisekarte analysieren',
    loading: 'Dynamische Speisekarte wird analysiert…',
    source: 'Dynamische Speisekarte analysiert',
    empty:
      'Keine überprüfbaren Produkte gefunden. Laden Sie PDF/Fotos hoch oder fügen Sie den Text ein.',
    errors: {
      'web-render-disabled': 'Die dynamische Analyse ist nicht konfiguriert oder verfügbar.',
      'web-render-auth':
        'Die Berechtigung ist nicht mehr gültig. Analysieren Sie die Website erneut und bestätigen Sie.',
      'web-render-blocked':
        'Die dynamische Analyse ist für diese Seite gesperrt. Sie können Ihre Speisekarte hochladen.',
      'web-render-quota':
        'Das kostenlose Tageskontingent ist aufgebraucht. Die Analyse bleibt bis zum nächsten UTC-Tag gesperrt.',
      'web-render-busy':
        'Der dynamische Leser ist beschäftigt. Warten Sie und versuchen Sie es erneut.',
      'web-render-timeout':
        'Die dynamische Analyse hat zu lange gedauert. Sie können Ihre Speisekarte hochladen.',
      'web-render-invalid':
        'Die Antwort der dynamischen Analyse ist ungültig. Sie können Ihre Speisekarte hochladen.',
      'web-render-network':
        'Die dynamische Speisekarte konnte nicht analysiert werden. Laden Sie die Karte hoch oder versuchen Sie es erneut.',
    },
    from: 'Verfügbar ab',
  },
  nl: {
    description:
      'Dynamische menukaartanalyse (optioneel). Met uw toestemming opent Cloudflare Browser Run alleen deze openbare pagina zonder uw inloggegevens. Het kan mislukken; u kunt de menukaart nog steeds uploaden.',
    consent:
      'Ik geef Cloudflare Browser Run toestemming om deze openbare pagina te openen om producten voor mijn zaak te extraheren.',
    analyze: 'Dynamische menukaart analyseren',
    loading: 'Dynamische menukaart wordt geanalyseerd…',
    source: 'Dynamische menukaart geanalyseerd',
    empty: 'Geen verifieerbare producten gevonden. Upload PDF/foto’s of plak de menutekst.',
    errors: {
      'web-render-disabled': 'Dynamische analyse is niet geconfigureerd of beschikbaar.',
      'web-render-auth':
        'De toestemming is niet meer geldig. Analyseer de website opnieuw en bevestig.',
      'web-render-blocked':
        'Dynamische analyse is geblokkeerd voor deze pagina. U kunt uw menukaart aanleveren.',
      'web-render-quota':
        'Het gratis dagelijkse tegoed is op. Dynamische analyse is geblokkeerd tot de volgende UTC-dag.',
      'web-render-busy': 'De dynamische lezer is bezet. Wacht en probeer opnieuw.',
      'web-render-timeout': 'Dynamische analyse duurde te lang. U kunt uw menukaart aanleveren.',
      'web-render-invalid':
        'Het antwoord van de dynamische analyse is niet geldig. U kunt uw menukaart aanleveren.',
      'web-render-network':
        'De dynamische menukaart kon niet worden geanalyseerd. Upload de kaart of probeer opnieuw.',
    },
    from: 'Beschikbaar vanaf',
  },
};
export const mensajesRenderWeb = (lang) => renderWebMessages[lang] ?? renderWebMessages.es;
export function avisoRenderWeb(lang, code, retryAt) {
  const m = mensajesRenderWeb(lang);
  const msg =
    code === 'web-render-empty' ? m.empty : (m.errors[code] ?? m.errors['web-render-network']);
  if (
    (code !== 'web-render-quota' && code !== 'web-render-busy') ||
    !Number.isSafeInteger(retryAt) ||
    retryAt < Date.now() ||
    retryAt > Date.now() + 172800000
  )
    return msg;
  return (
    msg +
    ' ' +
    m.from +
    ': ' +
    new Date(retryAt).toLocaleString(lang, { dateStyle: 'short', timeStyle: 'short' }) +
    '.'
  );
}
