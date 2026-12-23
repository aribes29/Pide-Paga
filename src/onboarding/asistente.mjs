import { tipos, plantillaPara, centimos } from './catalogo.mjs';
import { pasosRevision, renderRevision } from './revision.mjs';
import {
  mensajesImportacionWeb,
  avisoImportacionWeb,
  mensajesRecorridoWeb,
  mensajesRenderWeb,
  avisoRenderWeb,
} from './web-import-messages.mjs';
import { brandWordmark } from '../brand.ts';

export const resumir = (borrador) => {
  const categorias = new Map();
  for (const p of borrador.productos ?? []) {
    const categoria = p.categoria || 'Productos';
    categorias.set(categoria, (categorias.get(categoria) ?? 0) + 1);
  }
  return {
    productos: (borrador.productos ?? []).length,
    categorias: [...categorias],
    imagenes: (borrador.fotosDetectadas ?? []).length,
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

// Experimental progressive entry. Website import is gated by the local server capability.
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
  tieneWeb,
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
    tocado = false;
  const miniaturas = new Map();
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
  function progresoEdicion(n) {
    editorIndice = n;
    editorPaso = n === 2 ? 3 : 2;
    barraEdicion.replaceChildren(
      el('strong', t(0) + ' ' + editorPaso + ' / 4 · ' + t(editorPaso)),
      el('progress'),
    );
    const p = barraEdicion.querySelector('progress');
    p.max = 4;
    p.value = editorPaso;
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
    atras.setAttribute('aria-label', anterior);
    atras.title = anterior;
    atras.disabled = cargando || (!area.hidden && estado === 'web');
    const light = !document.body.classList.contains('asistente-noche');
    tema.setAttribute('aria-pressed', String(light));
    tema.setAttribute('aria-label', light ? oscuro : claro);
    tema.title = light ? oscuro : claro;
    knob.textContent = light ? '\u2600\ufe0f' : '\u{1f319}';
  }
  const aplicarTema = (oscuro) => {
    document.body.classList.toggle('asistente-noche', oscuro);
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
    if (pasosRevision.includes(estado)) {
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
    const transferencia = new DataTransfer();
    archivos.forEach((f) => transferencia.items.add(f));
    archivo.files = transferencia.files;
    form.elements.texto.value = texto;
    cargando = true;
    render(false);
    form.requestSubmit();
  }
  async function importarWeb(propuesta) {
    const complemento = typeof propuesta === 'string';
    const validada = normalizarUrl(complemento ? propuesta : url);
    if (!validada) {
      aviso(t(37), true);
      return;
    }
    if (!complemento && !autorizado) {
      return;
    }
    cargando = true;
    render(false);
    aviso(t(18));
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
    aviso(mensajesRenderWeb(idioma).loading);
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
    tipo = b.tienda.tipo;
    estado = 'summary';
    guardarCaptura(null);
    archivosPendientes = 0;
    cargando = false;
    abrir();
  }
  function guardarRevision() {
    clearTimeout(temporizadorRevision);
    borrador.revisionPaso = pasosRevision.includes(estado) ? estado : undefined;
    const copia = structuredClone(borrador);
    colaGuardado = colaGuardado.catch(() => {}).then(() => persistir(copia));
    return colaGuardado;
  }
  function cambiarRevision() {
    clearTimeout(temporizadorRevision);
    temporizadorRevision = setTimeout(() => {
      void guardarRevision().catch(() => aviso(t(25), true));
    }, 200);
  }
  function irRevision(s) {
    estado = s;
    guardarCaptura(null);
    render();
    void guardarRevision().catch(() => aviso(t(25), true));
  }
  async function finalizarRevision(n) {
    if (cargando) return;
    origenEditor = estado;
    estado = 'summary';
    guardarCaptura(null);
    cargando = true;
    render(false);
    try {
      await guardarRevision();
    } catch {
      aviso(t(25), true);
    }
    cargando = false;
    area.hidden = true;
    editar(n);
  }
  function reanudarRevision(b) {
    if (!pasosRevision.includes(b?.revisionPaso)) return false;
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
    borrador.tienda.tipo = tipo;
    borrador.plantilla = plantillaPara(tipo);
    borrador.confirmados = false;
    if (destino === 'preview') finalizarRevision(2);
    else irRevision('nombre');
  }
  function render(foco = true) {
    actualizarCabecera();
    area.replaceChildren();
    const fase = pasosRevision.includes(estado) ? 2 : 1;
    const progreso = el('div', '', 'asistente-progreso');
    progreso.append(el('strong', t(0) + ' ' + fase + ' / 4 \u00b7 ' + t(fase)), el('progress'));
    progreso.querySelector('progress').max = 4;
    progreso.querySelector('progress').value = fase;
    area.append(progreso);
    const heading = el('h1');
    heading.tabIndex = -1;
    area.append(heading);
    const acciones = el('div', '', 'acciones');
    const avisoLocal = (s) => area.append(el('p', s, 'ayuda'));
    if (archivosPendientes > 0) {
      const faltan = {
        es: 'Vuelve a seleccionar los archivos de tu carta. Se guardaron tus respuestas, no los archivos.',
        ca: 'Torna a seleccionar els fitxers de la carta. S’han desat les respostes, no els fitxers.',
        en: 'Please select your menu files again. Your answers were saved, not the files.',
        fr: 'Sélectionnez de nouveau les fichiers de la carte. Vos réponses sont enregistrées, pas les fichiers.',
        de: 'Bitte wählen Sie die Speisekartendateien erneut aus. Antworten, nicht Dateien, wurden gespeichert.',
        nl: 'Selecteer de menubestanden opnieuw. Uw antwoorden zijn bewaard, niet de bestanden.',
      };
      avisoLocal(faltan[idioma]);
    }
    if (cargando) {
      heading.textContent = t(18);
      return;
    }
    if (estado === 'web') {
      heading.textContent = t(5);
      acciones.append(
        boton(6, () => ir('url')),
        boton(7, () => ir('source'), 'secundario'),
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
      const campo = el('input');
      campo.type = 'url';
      campo.maxLength = 2048;
      campo.value = url;
      campo.placeholder = 'https://';
      campo.setAttribute('aria-label', t(8));
      campo.oninput = () => {
        url = campo.value;
        autorizado = false;
        const consentimiento = area.querySelector('input[type=checkbox]');
        if (consentimiento) consentimiento.checked = false;
        const continuar = area.querySelector('[data-analizar-web]');
        if (continuar) continuar.disabled = true;
        guardarEntrada();
      };
      area.append(campo);
      if (webDisponible()) {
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
        const analizar = boton(10, importarWeb);
        analizar.dataset.analizarWeb = '1';
        analizar.disabled = !autorizado;
        control.onchange = () => {
          autorizado = control.checked;
          analizar.disabled = !autorizado;
        };
        acciones.append(
          analizar,
          boton(12, () => ir('source'), 'secundario'),
        );
      } else {
        avisoLocal(t(9));
        avisoLocal(t(38));
        acciones.append(
          boton(10, () => {
            if (url && !normalizarUrl(url)) {
              aviso(t(37), true);
              return;
            }
            aviso('');
            ir('source');
          }),
        );
      }
      acciones.append(boton(17, () => ir('web'), 'link'));
    } else if (estado === 'source') {
      heading.textContent = t(11);
      acciones.append(
        boton(12, () => ir('files')),
        boton(13, () => ir('text'), 'secundario'),
        boton(14, () => manual(), 'link'),
        boton(17, () => ir(url ? 'url' : 'web'), 'link'),
      );
    } else if (estado === 'files') {
      heading.textContent = t(39);
      avisoLocal(t(36));
      const input = el('input');
      input.type = 'file';
      input.multiple = true;
      input.accept = archivo.accept;
      input.setAttribute('aria-label', t(12));
      input.onchange = () => {
        const nuevos = [...input.files].filter(
          (f) =>
            !archivos.some(
              (a) => a.name === f.name && a.size === f.size && a.lastModified === f.lastModified,
            ),
        );
        if (
          archivos.length + nuevos.length > 5 ||
          [...archivos, ...nuevos].reduce((s, f) => s + f.size, 0) > 10 * 1024 * 1024
        ) {
          aviso(t(36), true);
          input.value = '';
          return;
        }
        archivos.push(...nuevos);
        archivosPendientes = 0;
        guardarEntrada();
        aviso('');
        render(false);
      };
      area.append(
        input,
        boton(15, () => input.click(), 'secundario'),
      );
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
      if (!archivos.length) avisoLocal(t(35));
      const terminar = boton(16, emitir);
      terminar.disabled = !archivos.length && !texto.trim();
      acciones.append(
        terminar,
        boton(13, () => ir('text'), 'secundario'),
        boton(17, () => ir('source'), 'link'),
      );
    } else if (estado === 'text') {
      heading.textContent = t(13);
      const campo = el('textarea');
      campo.rows = 7;
      campo.maxLength = 20000;
      campo.value = texto;
      campo.setAttribute('aria-label', t(13));
      area.append(campo);
      const terminar = boton(16, emitir);
      terminar.disabled = !texto.trim() && !archivos.length;
      campo.oninput = () => {
        texto = campo.value;
        guardarEntrada();
        terminar.disabled = !texto.trim() && !archivos.length;
      };
      acciones.append(
        terminar,
        boton(12, () => ir('files'), 'secundario'),
        boton(17, () => ir('source'), 'link'),
      );
    } else if (estado === 'summary') {
      heading.textContent = t(19);
      const resumen = resumir(borrador);
      const lista = el('ul');
      lista.append(
        el('li', resumen.productos + ' ' + t(20)),
        ...resumen.categorias.map(([c, n]) => el('li', c + ': ' + n)),
        el('li', resumen.imagenes + ' ' + t(21)),
        el('li', t(41) + ': ' + (resumen.nombre || t(25))),
        el('li', t(22) + ': ' + (resumen.direccion || t(25))),
        el(
          'li',
          t(23) + ': ' + t(resumen.horario || borrador.webEvidence?.horario?.length ? 24 : 25),
        ),
      );
      area.append(lista);
      if (borrador.webSource) {
        const missing = (borrador.productos ?? []).filter(
          (p) => p.origenWeb && centimos(p.precio) === null,
        ).length;
        if (missing) {
          const pendientes = {
            es: 'productos sin precio EUR verificado. Revisa y completa los precios antes de publicar. Si hay varias sucursales, introduce la URL de la carta de tu local o aporta su PDF/fotos.',
            ca: 'productes sense preu EUR verificat. Revisa i completa els preus abans de publicar. Si hi ha diverses sucursals, introdueix la URL de la carta del teu local o aporta el PDF/fotos.',
            en: 'products without verified EUR prices. Review and enter prices before publishing. If there are multiple locations, enter the URL of your own location menu or upload its PDF/photos.',
            fr: 'produits sans prix EUR verifie. Verifiez et renseignez les prix avant publication. Si plusieurs etablissements existent, saisissez la carte de votre etablissement ou chargez son PDF/photos.',
            de: 'Produkte ohne geprueften EUR-Preis. Preise vor der Veroeffentlichung pruefen und ergaenzen. Bei mehreren Filialen die Speisekarten-URL der eigenen Filiale oder PDF/Fotos eingeben.',
            nl: 'producten zonder geverifieerde EUR-prijs. Controleer en vul prijzen in voor publicatie. Gebruik bij meerdere vestigingen de menu-URL van uw eigen vestiging of upload PDF/fotos.',
          };
          avisoLocal(missing + ' ' + pendientes[idioma]);
        }
        const webTexts = mensajesImportacionWeb(idioma);
        const recorrido = mensajesRecorridoWeb(idioma);
        if (Array.isArray(borrador.webPages) && borrador.webPages.length) {
          const panel = el('details');
          panel.append(el('summary', recorrido.pages + ': ' + borrador.webPages.length));
          const lista = el('ul');
          for (const url of borrador.webPages.slice(0, 8)) lista.append(el('li', url));
          panel.append(lista);
          area.append(panel);
        }
        if (borrador.webLimited || borrador.webWarnings?.length) {
          avisoLocal(recorrido.partial);
          if (borrador.webWarnings?.length) {
            const lista = el('ul');
            for (const w of borrador.webWarnings.slice(0, 6))
              lista.append(el('li', w.url + ' - ' + avisoImportacionWeb(idioma, w.code)));
            area.append(lista);
          }
        }
        if (borrador.webMenuPdfs?.length) {
          avisoLocal(recorrido.pdf);
          const lista = el('ul');
          for (const url of borrador.webMenuPdfs.slice(0, 8)) lista.append(el('li', url));
          area.append(lista);
        }
        if (borrador.webCatalogStatus === 'dynamic' && !resumen.productos)
          avisoLocal(webTexts.dynamic);
        else if (borrador.webCatalogStatus === 'empty' && !resumen.productos)
          avisoLocal(webTexts.empty);
        const renderTexts = mensajesRenderWeb(idioma);
        if (borrador.webRenderedSource) {
          area.append(el('p', renderTexts.source + ': ' + borrador.webRenderedSource, 'ayuda'));
          if (!resumen.productos) avisoLocal(renderTexts.empty);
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
          area.append(section);
        }
        if (borrador.webMenuSource)
          area.append(el('p', webTexts.source + ': ' + borrador.webMenuSource, 'ayuda'));
        if (Array.isArray(borrador.webMenuLinks) && borrador.webMenuLinks.length) {
          area.append(el('p', webTexts.found, 'ayuda'));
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
            area.append(section);
          }
        }
      }
      avisoLocal(t(34));
      avisoLocal(t(44));
      acciones.append(
        boton(27, () => avanzar('review')),
        boton(28, () => avanzar('preview'), 'secundario'),
        boton(26, () => ir('source'), 'secundario'),
        boton(
          31,
          async () => {
            try {
              await persistir(borrador);
              aviso(t(34) + ' \u00b7 ' + t(31));
            } catch {
              aviso(t(25), true);
            }
          },
          'link',
        ),
      );
    } else if (estado === 'category') {
      heading.textContent = t(29);
      const sel = el('select');
      sel.setAttribute('aria-label', t(29));
      for (const [value, name] of Object.entries(tipos).filter(
        ([id]) => !['kebab', 'bebidas'].includes(id),
      )) {
        const opt = el('option', name);
        opt.value = value;
        sel.append(opt);
      }
      sel.value = tipo;
      sel.onchange = () => {
        tipo = sel.value;
      };
      area.append(sel);
      acciones.append(
        boton(30, terminarCategoria),
        boton(17, () => irRevision('summary'), 'link'),
      );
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
    area.append(acciones);
    if (foco) heading.focus();
  }
  return {
    iniciar,
    abrir,
    resumen,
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
