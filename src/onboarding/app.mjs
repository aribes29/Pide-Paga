import {
  designElementsMarkup,
  designExtentProperties,
  elementGeometryProperties,
} from '../design-elements-view.js';
import { uiV2, countV2 } from './ui-v2-language.mjs';
import { categoryName } from '../application/product-category.js';
import {
  categoryFromOnboarding,
  categoryProfile,
  motifProfile,
  templateArt,
} from '../store-template.js';
import { brasaIllustration } from '../brasa.js';
import { brandWordmark } from '../brand.js';
import { readable } from '../noctiva-theme-model.js';
import { parseReviewedHourStrings } from '../domain/hours-range.ts';
import { validateDesign } from '../domain/store-design.js';
import {
  clave,
  centimos,
  tipos,
  plantillas,
  plantillaPara,
  dias,
  ajustesComunes,
  validarPublicacion,
  estadosAlta,
  categoriaAlta,
  precioAlta,
  combinar,
} from './catalogo.mjs';
import {
  templateCopy,
  templateRecord,
  templateOptions,
  templateForBusinessType,
  templateMatchesType,
  selectableTemplateId,
} from './template-choice.mjs';
import { iniciarAsistente } from './asistente.mjs';
import { extraerFotos, sugerenciasParaFoto } from './fotos-carta.mjs';
import { safeLogoSvg } from './safe-logo-svg.mjs';
import { analyzeBrowserFiles } from './ocr-browser.mjs';
import { helpTooltip, helpLabel } from './help-tooltip.mjs';
import { reviewThumbnail } from './review-thumbnail.mjs';

const $ = (id) => document.getElementById(id);
const pasos = ['tienda', 'productos', 'aspecto', 'confirmacion'];
const servicioNombres = {
  domicilio: 'Reparto a domicilio',
  recogida: 'Recogida en tienda',
  puntos: 'Puntos concertados',
  mesas: 'Servicio en mesa',
  reservas: 'Reservas',
};
const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const fotosOrigen = new Map();
let datos;
let paso = 0;
let commerceSection = 'identity';
const commerceAccordion = 'onboarding-commerce-review';
let guardado;
let serverRevision = 0;
let serverCapture = null;
let serverDraft = null;
const draftRecoveryTab = crypto.randomUUID();
let captureGeneration = null;
let serverReady = false;
let selectedTemplate = null;
let pendingTemplate = null;
// A master link must wait for the account draft and published versions before it permits edits.
let templateLinkLoading = new URL(location.href).searchParams.has('plantilla');
let unavailableTemplate = false;
let serverConflict = false;
let saveQueue = Promise.resolve();
let captureTimer;
let editTimer;
// The progressive assistant is the only public onboarding flow. Old query links still work.
const progressive = true;
const v2 = (text) => (progressive ? uiV2(text, document.documentElement.lang) : text);
function localizedStatus(node, source) {
  node.dataset.v2Source = source;
  node.textContent = v2(source);
}

function saveServerDraft({ recoverDraft = false } = {}) {
  const status =
    document.getElementById('draft-save-status') ||
    (
      document.querySelector(
        '#asistente-progresivo:is([data-state="url"],[data-state="text"],[data-state="summary"],[data-state="files"]):not([hidden])',
      ) || document.body
    ).appendChild(nodo('p', '', 'ayuda'));
  status.id = 'draft-save-status';
  status.setAttribute('role', 'status');
  localizedStatus(status, 'Guardando borrador…');
  const snapshot = structuredClone({
    draft: serverDraft,
    capture: serverCapture,
    templateChoice: selectedTemplate,
  });
  const snapshotGeneration = captureGeneration;
  saveQueue = saveQueue
    .catch(() => {})
    .then(async () => {
      // Capture the exact recovery generations before the request. A later
      // failure (including in another tab) must never be treated as accepted.
      const draftGenerations = snapshot.draft
        ? (await actualizarRecuperacionesBorrador().catch(() => []))
            .filter((entry) => sameRecoveryValue(entry.draft, snapshot.draft))
            .map((entry) => entry.generation)
        : [];
      const captureKeys = snapshotGeneration
        ? leerCapturasRecuperacion()
            .filter((entry) => entry.key && sameRecoveryValue(entry.value, snapshot.capture))
            .map((entry) => entry.key)
        : [];
      try {
        if (!serverReady || serverConflict)
          throw new Error('Borrador no sincronizado. Recarga para revisar la versión guardada.');
        const response = await fetch('/mis-tiendas/nueva/importar/borrador', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ revision: serverRevision, value: snapshot }),
        });
        const data = await response.json().catch(() => ({}));
        if (response.status === 409) serverConflict = true;
        if (!response.ok) throw new Error(data.error || 'No se pudo guardar en tu cuenta.');
        serverRevision = data.revision;
        guardado = snapshot.draft;
      } catch (error) {
        if (recoverDraft && snapshot.draft)
          await recordarBorradorFallido(snapshot.draft).catch(() => {});
        throw error;
      }
      if (draftGenerations.length)
        await actualizarRecuperacionesBorrador((entries) =>
          entries.filter(
            (entry) =>
              !draftGenerations.includes(entry.generation) ||
              !sameRecoveryValue(entry.draft, snapshot.draft),
          ),
        ).catch(() => {});
      confirmarCaptura(snapshotGeneration, snapshot.capture, captureKeys);
      await mostrarRecuperacion().catch(() => {});
    });
  return saveQueue
    .then(() => {
      localizedStatus(status, 'Sincronizado');
    })
    .catch(async (e) => {
      localizedStatus(status, e.message);
      await mostrarRecuperacion().catch(() => {});
      throw e;
    });
}
function saveDebounced() {
  if (!progressive || !serverReady) return;
  clearTimeout(editTimer);
  editTimer = setTimeout(() => {
    if (datos) void persistir(structuredClone(datos)).catch((e) => mensaje(e.message, true));
  }, 1800);
}
let modo = 'local';
let masterTemplates = {};
function currentMaster() {
  const type = datos?.tienda?.tipo;
  const motif = selectedTemplate || templateForBusinessType(type) || 'general';
  if (selectedTemplate && !templateMatchesType(selectedTemplate, type)) return null;
  const record = masterTemplates[motif];
  const layout = validateDesign(record?.layout);
  return record &&
    layout &&
    record.id === motif &&
    Number.isSafeInteger(record.version) &&
    record.version > 0
    ? { id: motif, version: record.version, layout }
    : null;
}
const previewLabels = {
  es: [
    'Vista previa',
    'versión no disponible',
    'Nombre de tu tienda',
    'Logotipo',
    'La carta',
    'Todas',
    'Añadir al pedido',
    'Pedir al camarero',
    'Carta disponible para consulta',
    'productos pendientes · no visibles al cliente',
    'Producto sin nombre',
    'Plantilla de la categoría',
    'Revisa la plantilla visual actual antes de publicar.',
    'La plantilla visual no está disponible. Conserva el borrador y vuelve a intentarlo.',
    'La plantilla ha cambiado. Revisa la nueva vista previa antes de publicar.',
  ],
  ca: [
    'Vista prèvia',
    'versió no disponible',
    'Nom de la teva botiga',
    'Logotip',
    'La carta',
    'Totes',
    'Afegeix a la comanda',
    'Demana al cambrer',
    'Carta disponible per consultar',
    'productes pendents · no visibles al client',
    'Producte sense nom',
    'Plantilla de la categoria',
    'Revisa la plantilla visual actual abans de publicar.',
    'La plantilla visual no està disponible. Conserva l’esborrany i torna-ho a provar.',
    'La plantilla ha canviat. Revisa la vista prèvia nova abans de publicar.',
  ],
  en: [
    'Preview',
    'version unavailable',
    'Your shop name',
    'Logo',
    'Menu',
    'All',
    'Add to order',
    'Order from staff',
    'Menu available for browsing',
    'pending products · hidden from customers',
    'Unnamed product',
    'Category template',
    'Review the current visual template before publishing.',
    'The visual template is unavailable. Keep your draft and try again.',
    'The template has changed. Review the new preview before publishing.',
  ],
  fr: [
    'Aperçu',
    'version indisponible',
    'Nom de votre commerce',
    'Logo',
    'La carte',
    'Tout',
    'Ajouter à la commande',
    'Commander auprès du serveur',
    'Carte disponible en consultation',
    'produits en attente · masqués aux clients',
    'Produit sans nom',
    'Modèle de la catégorie',
    'Vérifiez le modèle visuel actuel avant de publier.',
    'Le modèle visuel est indisponible. Conservez votre brouillon et réessayez.',
    'Le modèle a changé. Vérifiez le nouvel aperçu avant de publier.',
  ],
  de: [
    'Vorschau',
    'Version nicht verfügbar',
    'Name Ihres Geschäfts',
    'Logo',
    'Speisekarte',
    'Alle',
    'Zur Bestellung hinzufügen',
    'Beim Personal bestellen',
    'Speisekarte zur Ansicht verfügbar',
    'ausstehende Produkte · für Kunden verborgen',
    'Produkt ohne Namen',
    'Kategorievorlage',
    'Prüfen Sie die aktuelle Gestaltungsvorlage vor der Veröffentlichung.',
    'Die Gestaltungsvorlage ist nicht verfügbar. Behalten Sie den Entwurf und versuchen Sie es erneut.',
    'Die Vorlage wurde geändert. Prüfen Sie die neue Vorschau vor der Veröffentlichung.',
  ],
  nl: [
    'Voorbeeld',
    'versie niet beschikbaar',
    'Naam van je winkel',
    'Logo',
    'Menukaart',
    'Alles',
    'Toevoegen aan bestelling',
    'Bestellen bij personeel',
    'Menukaart ter inzage',
    'producten in afwachting · verborgen voor klanten',
    'Product zonder naam',
    'Categoriesjabloon',
    'Controleer de huidige visuele sjabloon vóór publicatie.',
    'De visuele sjabloon is niet beschikbaar. Bewaar je concept en probeer opnieuw.',
    'De sjabloon is gewijzigd. Controleer het nieuwe voorbeeld vóór publicatie.',
  ],
};
const previewLang = () =>
  Object.hasOwn(previewLabels, document.documentElement.lang)
    ? document.documentElement.lang
    : 'es';
const previewLabel = (index) => previewLabels[previewLang()][index];
const previewTypes = {
  cafe: ['Cafetería', 'Cafeteria', 'Café', 'Café', 'Café', 'Café'],
  restaurantv2: [
    'Restaurante V2',
    'Restaurant V2',
    'Restaurant V2',
    'Restaurant V2',
    'Restaurant V2',
    'Restaurant V2',
  ],
  restaurant: [
    'Restaurante V1',
    'Restaurant V1',
    'Restaurant V1',
    'Restaurant V1',
    'Restaurant V1',
    'Restaurant V1',
  ],
  pastry: [
    'Pastelería',
    'Pastisseria',
    'Pastry shop',
    'Pâtisserie',
    'Konditorei',
    'Banketbakkerij',
  ],
  cocktail: [
    'Bar / coctelería',
    'Bar / cocteleria',
    'Bar / cocktail bar',
    'Bar / bar à cocktails',
    'Bar / Cocktailbar',
    'Bar / cocktailbar',
  ],
  general: ['General', 'General', 'General', 'Général', 'Allgemein', 'Algemeen'],
};
function setTemplateChoice(id) {
  if (id !== null && !templateRecord(masterTemplates, id)) return;
  selectedTemplate = id;
  pendingTemplate = null;
  unavailableTemplate = false;
  if (serverReady) {
    // Persist only the preference; existing merchant and product data are retained.
    if (serverDraft && typeof serverDraft === 'object') serverDraft.confirmados = false;
    if (guardado && typeof guardado === 'object') guardado.confirmados = false;
    if (datos && typeof datos === 'object') datos.confirmados = false;
    void saveServerDraft().catch((e) => mensaje(e.message, true));
  }
}
function templateChoiceControl() {
  const language = previewLang();
  const copy = templateCopy(language);
  const label = nodo('label', copy[0]);
  const control = nodo('select');
  control.className = 'template-choice-select';
  control.setAttribute('aria-label', copy[0]);
  control.title = v2(
    'Elige una plantilla compatible. La vista previa se actualizará sin cambiar tus productos.',
  );
  control.setAttribute('aria-description', control.title);
  for (const [id, name] of templateOptions(masterTemplates, language, datos?.tienda?.tipo)) {
    const option = nodo('option', name);
    option.value = id;
    control.append(option);
  }
  control.value = templateMatchesType(selectedTemplate, datos?.tienda?.tipo)
    ? selectedTemplate
    : templateForBusinessType(datos?.tienda?.tipo) || '';
  control.onchange = () => {
    setTemplateChoice(control.value || null);
    render();
  };
  label.append(control);
  if (selectedTemplate && !templateMatchesType(selectedTemplate, datos?.tienda?.tipo)) {
    label.append(nodo('small', copy[6], 'ayuda'));
    control.setAttribute('aria-invalid', 'true');
  }
  return label;
}
const previewHeading = () => {
  const motif = previewProfile().motif;
  const labels = previewTypes[motif];
  return labels
    ? labels[['es', 'ca', 'en', 'fr', 'de', 'nl'].indexOf(previewLang())]
    : previewProfile().nombre;
};
function categoryTemplateText() {
  return (
    previewLabel(11) +
    ': ' +
    previewHeading() +
    (currentMaster() ? ' · v' + currentMaster().version : '')
  );
}
function previewProfile() {
  const category = categoryFromOnboarding(datos.tienda.tipo);
  const profile = motifProfile(currentMaster()?.id, category) ?? categoryProfile(category);
  const names = {
    noctiva: 'NOCTIVA',
    brasa: 'Brasa & Barrio',
    cocktail: 'Bar / coctelería',
    restaurant: 'Restaurante V1',
    restaurantv2: 'Restaurante V2',
    cafe: 'Cafetería',
    pastry: 'Pastelería',
    general: 'General',
  };
  return profile
    ? {
        nombre: names[profile.key] || profile.label,
        categorias:
          profile.key === 'cocktail'
            ? ['Cócteles', 'Sin alcohol', 'Bebidas', 'Aperitivos']
            : plantillas[plantillaPara(datos.tienda.tipo)]?.categorias ||
              plantillas.general.categorias,
        color: profile.color,
        fondo: profile.background,
        radio: profile.radius + 'px',
        motif: profile.key,
        label: profile.label,
      }
    : { ...plantillas.general, motif: 'general', radio: '14px', label: 'TIENDA · PIDE-PAGA' };
}
let claveBorrador;
let idPublicacion = crypto.randomUUID();
let asistente;
let borradorWeb;
let webDisponible = false;
let webRenderDisponible = false;
let webImageDisponible = false;
let webProductImageDisponible = false;
const colorWeb = (b) =>
  /^#[0-9a-f]{6}$/i.test(b?.webIdentity?.color || '') ? b.webIdentity.color : '';

function nodo(etiqueta, texto, clase) {
  const el = document.createElement(etiqueta);
  if (texto) el.textContent = texto;
  if (clase) el.className = clase;
  return el;
}

function boton(texto, accion, clase) {
  const el = nodo('button', texto, clase);
  el.type = 'button';
  el.addEventListener('click', accion);
  return el;
}

function grupo(...hijos) {
  const el = nodo('div', '', 'campos');
  el.append(...hijos);
  return el;
}

function cambio() {
  datos.confirmados = false;
  datos.publicada = false;
  saveDebounced();
}

function texto(etiqueta, valor, actualizar, opciones = {}) {
  const control = nodo(opciones.multilinea ? 'textarea' : 'input');
  control.value = valor ?? '';
  control.maxLength = opciones.max ?? 240;
  if (!opciones.multilinea) control.type = opciones.tipo ?? 'text';
  if (opciones.decimal) control.inputMode = 'decimal';
  if (opciones.multilinea) control.rows = 2;
  control.addEventListener('input', () => {
    actualizar(control.value);
    cambio();
  });
  const label = nodo('label', etiqueta);
  label.append(control);
  return label;
}

function selector(etiqueta, actual, opciones, actualizar) {
  const control = nodo('select');
  for (const [valor, titulo] of opciones) {
    const opcion = nodo('option', titulo);
    opcion.value = valor;
    control.append(opcion);
  }
  control.value = actual;
  control.addEventListener('change', () => {
    cambio();
    actualizar(control.value);
  });
  const label = nodo('label', etiqueta);
  label.append(control);
  return label;
}

function casilla(etiqueta, valor, actualizar, confirma = false) {
  const label = nodo('label', '', 'confirmar');
  const control = nodo('input');
  control.type = 'checkbox';
  control.checked = !!valor;
  control.addEventListener('change', () => {
    if (!confirma) cambio();
    actualizar(control.checked);
  });
  label.append(control, nodo('span', etiqueta));
  return label;
}

function desplegable(titulo, contenido) {
  const el = nodo('details');
  el.append(nodo('summary', titulo), contenido);
  return el;
}

let avisoTimer;
let avisoSalida;
function mensaje(texto, error = false) {
  const el = $('mensaje');
  clearTimeout(avisoTimer);
  clearTimeout(avisoSalida);
  el.classList.remove('platform-toast-leaving');
  const limpiar = () => {
    el.classList.remove('platform-toast', 'platform-toast-leaving');
    delete el.dataset.platformToastTone;
    delete el.dataset.v2Source;
    el.textContent = '';
  };
  if (!texto) {
    limpiar();
    return;
  }
  el.setAttribute('role', error ? 'alert' : 'status');
  el.setAttribute('aria-live', error ? 'assertive' : 'polite');
  el.classList.add('platform-toast');
  el.dataset.platformToastTone = error ? 'error' : 'success';
  localizedStatus(el, texto);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  avisoTimer = setTimeout(
    () => {
      if (reduce) limpiar();
      else {
        el.classList.add('platform-toast-leaving');
        avisoSalida = setTimeout(limpiar, 240);
      }
    },
    reduce ? 3500 : 3260,
  );
}

function mostrar(id) {
  for (const vista of ['subida', 'edicion']) $(vista).hidden = vista !== id;
}

function activar(borrador, entradaManual = false) {
  datos = {
    ...borrador,
    apariencia: { logo: '', cabecera: '', color: colorWeb(borrador), x: 50, y: 50 },
    ...(borradorWeb && asistente ? { webBase: borradorWeb } : {}),
    pagos: {},
    confirmados: false,
    publicada: false,
    progressive,
    orderMode: borrador.orderMode || 'full',
  };
  paso = 0;
  commerceSection = 'identity';
  if (asistente) {
    if (entradaManual) asistente.entradaManual(datos);
    else asistente.resumen(datos);
  } else render();
}

function perfilVisual() {
  if (progressive) return previewProfile();
  const base = plantillas[datos.plantilla] ?? plantillas.general;
  if (datos.plantilla !== 'general') return base;
  const perfiles = {
    cafeteria: { nombre: 'Cafetería', color: '#70513B', fondo: '#F6EBDD' },
    restaurante: { nombre: 'Restaurante', color: '#344D40', fondo: '#F1EEE4' },
    pasteleria: { nombre: 'Pastelería', color: '#92576A', fondo: '#FCEEF0' },
    cocteleria: {
      nombre: 'Bar / coctelería',
      color: '#124E51',
      fondo: '#F6EFE3',
      categorias: ['Cócteles', 'Sin alcohol', 'Bebidas', 'Aperitivos'],
      radio: '16px',
    },
  };
  return { ...base, ...(perfiles[datos.tienda.tipo] ?? {}) };
}
function formularioComercio() {
  const el = nodo('div', '', 'commerce-review-accordion');
  const section = (key, title, content) => {
    const detail = desplegable(title, content);
    detail.className = 'commerce-review-section';
    detail.dataset.commerceSection = key;
    detail.setAttribute('name', commerceAccordion);
    detail.open = commerceSection === key;
    detail.addEventListener('toggle', () => {
      if (!detail.isConnected || paso !== 0) return;
      if (detail.open) commerceSection = key;
      else if (commerceSection === key) commerceSection = '';
    });
    return detail;
  };
  const nombres = {
    nombre: 'Nombre del comercio',
    descripcion: 'Descripción corta',
    direccion: 'Dirección',
    telefono: 'Teléfono',
    email: 'Correo',
    whatsapp: 'WhatsApp',
    reservaContacto: 'Canal de reservas',
  };
  const ficha = nodo('div', '', 'commerce-identity');
  const editar = (campo) =>
    texto(nombres[campo], datos.tienda[campo], (v) => {
      datos.tienda[campo] = v;
    });
  ficha.append(
    grupo(
      editar('nombre'),
      selector(
        'Tipo de comercio propuesto',
        datos.tienda.tipo,
        Object.entries(tipos)
          .filter(([tipo]) => !['kebab', 'bebidas'].includes(tipo))
          .map(([tipo, nombre]) => [tipo, tipo === 'otro' ? v2(nombre) : nombre]),
        (v) => {
          datos.tienda.tipo = v;
          if (selectedTemplate && !templateMatchesType(selectedTemplate, v))
            setTemplateChoice(null);
          datos.plantilla = plantillaPara(v);
          render();
        },
      ),
      editar('descripcion'),
    ),
  );
  if (!datos.tienda.nombre && datos.productos.some((p) => p.origenImagen)) {
    ficha.append(
      nodo(
        'p',
        'Nombre del comercio pendiente. Añádelo tal como quieres que aparezca en la tienda.',
        'ayuda',
      ),
    );
  }
  el.append(section('identity', 'Identidad del comercio', ficha));
  const entrega = grupo(
    editar('direccion'),
    ...Object.entries(servicioNombres).map(([k, label]) =>
      selector(
        label,
        datos.servicio[k] === null ? '?' : String(datos.servicio[k]),
        [
          ['?', 'Por confirmar'],
          ['true', 'Sí'],
          ['false', 'No'],
        ],
        (valor) => {
          datos.servicio[k] = valor === '?' ? null : valor === 'true';
        },
      ),
    ),
  );
  const reglasNombres = {
    zona: 'Zona de reparto',
    radio: 'Radio (km)',
    gastos: 'Gastos de envío (€)',
    envioGratis: 'Envío gratis desde (€)',
    minimo: 'Pedido mínimo (€)',
    antelacion: 'Antelación',
  };
  entrega.append(
    ...Object.entries(reglasNombres).map(([k, label]) =>
      texto(
        label,
        datos.servicio[k],
        (v) => {
          datos.servicio[k] = v;
        },
        { decimal: ['gastos', 'envioGratis', 'minimo'].includes(k) },
      ),
    ),
  );
  el.append(
    section('delivery', ajustesComunes[0], entrega),
    section(
      'contact',
      ajustesComunes[1],
      grupo(editar('telefono'), editar('email'), editar('whatsapp'), editar('reservaContacto')),
    ),
  );
  const pagos = grupo(
    ...['Efectivo', 'Bizum', 'Tarjeta'].map((metodo) =>
      casilla(metodo, datos.pagos[metodo], (v) => {
        datos.pagos[metodo] = v;
      }),
    ),
  );
  pagos.append(nodo('p', 'Preferencias para la ficha. La demo no procesa cobros.', 'ayuda'));
  el.append(section('payments', ajustesComunes[2], pagos));
  el.append(
    section(
      'hours',
      ajustesComunes[3],
      grupo(
        ...dias.map((dia, i) =>
          texto(
            dia,
            datos.horario[i],
            (v) => {
              datos.horario[i] = v;
              datos.horarioRevision = 'pendiente';
            },
            { max: 80 },
          ),
        ),
        boton(
          v2('Confirmar horario'),
          () => {
            const parsed = parseReviewedHourStrings(datos.horario);
            if (!parsed.ok) {
              datos.horarioRevision = 'pendiente';
              const day = new Intl.DateTimeFormat(previewLang(), {
                weekday: 'long',
                timeZone: 'UTC',
              }).format(new Date(Date.UTC(2024, 0, 1 + parsed.day)));
              mensaje(v2('Revisa el horario de apertura.') + ' ' + day, true);
              return;
            }
            datos.horarioRevision = 'confirmado';
            cambio();
            mensaje(v2('Horario confirmado.'));
          },
          'secundario',
        ),
      ),
    ),
  );
  return el;
}

const fichaVacia = () => ({
  nombre: '',
  precio: '',
  categoria: '',
  descripcion: '',
  ingredientes: '',
  extras: [],
  verificar: true,
});
function extrasEditor(extras) {
  const el = nodo('div');
  function armar() {
    el.replaceChildren();
    extras.forEach((item, index) => {
      const fila = nodo('div', '', 'pares');
      const quitar = boton(
        'Quitar',
        () => {
          extras.splice(index, 1);
          cambio();
          armar();
        },
        'quitar',
      );
      fila.append(
        texto(
          'Nombre del extra',
          item.nombre,
          (v) => {
            item.nombre = v;
          },
          { max: 100 },
        ),
        texto(
          'Precio del extra (€)',
          item.precio,
          (v) => {
            item.precio = v;
          },
          { max: 32, decimal: true },
        ),
        quitar,
      );
      el.append(fila);
    });
    el.append(
      boton(
        'Añadir extra',
        () => {
          extras.push({ nombre: '', precio: '' });
          cambio();
          armar();
          el.querySelector('input:last-of-type')?.focus();
        },
        'link',
      ),
    );
  }
  armar();
  return el;
}

function campoImagen(label, anterior, guardar, maximo = 1100, sugerir = false) {
  const bloque = nodo('div');
  const titulo = nodo('label', label);
  const control = nodo('input');
  control.type = 'file';
  control.accept = 'image/jpeg,image/png,image/webp';
  titulo.append(control);
  bloque.append(titulo);
  if (anterior) {
    const mini = new Image();
    mini.className = 'miniatura';
    mini.alt = label;
    mini.src = anterior;
    bloque.append(
      mini,
      boton(
        'Quitar imagen',
        () => {
          guardar('');
          cambio();
          render();
        },
        'link',
      ),
    );
  }
  control.addEventListener('change', async () => {
    const archivo = control.files[0];
    if (!archivo) return;
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(archivo.type) ||
      archivo.size > 10 * 1024 * 1024
    ) {
      mensaje('Usa un JPEG, PNG o WebP de hasta 10 MB.', true);
      return;
    }
    try {
      const bitmap = await createImageBitmap(archivo);
      try {
        if (bitmap.width * bitmap.height > 40_000_000) throw new Error('Demasiados píxeles');
        const escala = Math.min(1, maximo / Math.max(bitmap.width, bitmap.height));
        const canvas = nodo('canvas');
        canvas.width = Math.max(1, Math.round(escala * bitmap.width));
        canvas.height = Math.max(1, Math.round(escala * bitmap.height));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        guardar(canvas.toDataURL('image/webp', 0.82));
        if (sugerir && !datos.apariencia.color) {
          const muestra = nodo('canvas');
          muestra.width = muestra.height = 32;
          const muestraCtx = muestra.getContext('2d');
          muestraCtx.drawImage(canvas, 0, 0, 32, 32);
          const rgba = muestraCtx.getImageData(0, 0, 32, 32).data;
          const grupos = new Map();
          for (let i = 0; i < rgba.length; i += 4) {
            const canales = Array.from(rgba.slice(i, i + 3));
            if (rgba[i + 3] < 180 || Math.max(...canales) - Math.min(...canales) < 28) continue;
            const key = canales
              .map((n) =>
                Math.min(255, Math.round(n / 32) * 32)
                  .toString(16)
                  .padStart(2, '0'),
              )
              .join('');
            grupos.set(key, (grupos.get(key) ?? 0) + 1);
          }
          const dominante = [...grupos].sort((a, b) => b[1] - a[1])[0];
          if (dominante) datos.apariencia.color = '#' + dominante[0];
        }
      } finally {
        bitmap.close();
      }
      cambio();
      render();
    } catch {
      mensaje('No se pudo preparar la imagen. Prueba con una versión más pequeña.', true);
    }
  });
  return bloque;
}

function galeriaDeCarta() {
  const fotos = datos.fotosDetectadas ?? [];
  if (!fotos.length) return null;
  const panel = nodo('section', '', 'panel galeria-carta');
  panel.append(
    nodo('h2', 'Fotos de la carta'),
    nodo(
      'p',
      'Elige a qué producto corresponde cada foto o déjala como ilustración. Las sugerencias se basan en el texto y la posición en la carta.',
      'ayuda',
    ),
  );
  const cuadrilla = nodo('div', '', 'fotos-grid');
  for (const [indice, foto] of fotos.entries()) {
    const card = nodo('article', '', 'foto-carta');
    const imagen = new Image();
    imagen.src = foto.imagen;
    imagen.alt = 'Recorte ' + (indice + 1) + ' de ' + foto.fuente;
    imagen.loading = 'lazy';
    const fuentes = new Set((foto.referencias ?? [foto]).map((ref) => ref.fuente));
    const etiqueta = [
      foto.fuente,
      fuentes.size > 1 ? 'Repetida en otra página' : '',
      foto.parcial ? 'Recorte parcial' : '',
    ]
      .filter(Boolean)
      .join(' · ');
    card.append(imagen, nodo('p', etiqueta, 'ayuda'));
    const asignado = datos.productos.find((p) => p.fotoCarta === foto.id);
    if (asignado) {
      card.append(
        nodo('p', 'Asignada a ' + asignado.nombre),
        boton(
          'Desvincular foto',
          () => {
            asignado.fotoCarta = '';
            asignado.foto = '';
            cambio();
            render();
          },
          'link',
        ),
      );
    } else if (foto.decorativa) {
      card.append(
        nodo('p', 'Marcada como ilustración', 'ayuda'),
        boton(
          'Volver a considerar',
          () => {
            foto.decorativa = false;
            cambio();
            render();
          },
          'link',
        ),
      );
    } else {
      const sugerencias = sugerenciasParaFoto(foto, datos.productos);
      const conPie = sugerencias.filter((s) => s.indicio === 'pie');
      const mostrar = conPie.length ? conPie : sugerencias;
      const nombres = mostrar.map((s) => s.producto.nombre).join(', ');
      const motivo = conPie.length ? 'Nombre junto a la foto · ' : 'Cerca en la carta · ';
      card.append(nodo('p', nombres ? motivo + nombres : 'Sin coincidencia clara', 'ayuda'));
      const sugeridos = mostrar.map((s) => datos.productos.indexOf(s.producto));
      const disponibles = datos.productos.flatMap((producto, i) => (producto.nombre ? [i] : []));
      const indices = [...new Set([...sugeridos, ...disponibles])];
      let seleccion = '';
      const asignar = boton(
        'Asignar foto',
        () => {
          const producto = datos.productos[Number(seleccion)];
          if (seleccion === '' || !producto) return;
          producto.foto = foto.imagen;
          producto.fotoCarta = foto.id;
          delete producto.fotoOrigen;
          cambio();
          render();
          mensaje('Foto asignada a ' + producto.nombre + '.');
        },
        'secundario',
      );
      asignar.disabled = true;
      card.append(
        selector(
          'Producto de la carta',
          '',
          [
            ['', 'Elige un producto'],
            ...indices.map((i) => [
              String(i),
              [
                datos.productos[i].nombre,
                datos.productos[i].categoria,
                datos.productos[i].foto ? 'con foto' : '',
              ]
                .filter(Boolean)
                .join(' · '),
            ]),
          ],
          (valor) => {
            seleccion = valor;
            asignar.disabled = !valor;
            asignar.textContent =
              valor && datos.productos[Number(valor)]?.foto ? 'Sustituir foto' : 'Asignar foto';
          },
        ),
      );
      card.append(
        asignar,
        boton(
          'Marcar como ilustración',
          () => {
            foto.decorativa = true;
            cambio();
            render();
          },
          'link',
        ),
      );
    }
    cuadrilla.append(card);
  }
  panel.append(cuadrilla);
  return panel;
}

function productos() {
  const el = nodo('section', '', 'panel');
  const barra = nodo('div', '', 'acciones');
  barra.append(
    boton('Añadir producto', () => {
      datos.productos.unshift(fichaVacia());
      cambio();
      render();
      $('paso').querySelector('.ficha input')?.focus();
    }),
    casilla(
      'Mostrar solo los productos marcados para revisar',
      datos.filtro,
      (v) => {
        datos.filtro = v;
        render();
      },
      true,
    ),
  );
  el.append(barra);
  const galeria = galeriaDeCarta();
  if (galeria) el.append(galeria);
  const categorias = nodo('datalist');
  categorias.id = 'categorias';
  const categorySuggestions = perfilVisual().categorias;
  for (const nombre of Array.isArray(categorySuggestions)
    ? categorySuggestions
    : plantillas.general.categorias)
    categorias.append(Object.assign(nodo('option'), { value: nombre }));
  el.append(categorias);
  if (!datos.productos.length)
    el.append(nodo('p', 'Todavía no hay productos. Añade el primero.', 'ayuda'));
  const validity = progressive ? estadosAlta(datos.productos) : [];
  for (const [i, p] of datos.productos.entries()) {
    const pending = progressive ? validity[i].needsReview : !!p.verificar;
    if (datos.filtro && !pending) continue;
    const tarjeta = nodo('details', '', 'ficha');
    tarjeta.open = pending || p.fotoOrigen === 'web';
    const resumen = nodo('summary');
    const productName = nodo('span', p.nombre || 'Producto nuevo', 'review-product-name');
    const thumbnail = reviewThumbnail(p);
    if (thumbnail) resumen.append(thumbnail);
    resumen.append(productName);
    const aviso = nodo('span', 'Revisar', 'revisar');
    aviso.hidden = !pending;
    resumen.append(aviso);
    if (p.webFotoUrl && p.webFoto?.productId && !p.foto)
      resumen.append(
        nodo(
          'span',
          {
            es: 'Foto web',
            ca: 'Foto web',
            en: 'Website photo',
            fr: 'Photo web',
            de: 'Webfoto',
            nl: 'Webfoto',
          }[document.documentElement.lang] || 'Foto web',
          'ayuda',
        ),
      );
    tarjeta.append(resumen);
    if (p.cita || p.fuente) {
      const referencia = nodo(
        'p',
        [p.fuente, p.pagina ? 'p. ' + p.pagina : '', p.cita].filter(Boolean).join(' · '),
        'origen',
      );
      if (fotosOrigen.has(p.fuente)) {
        const abrir = nodo('a', 'Abrir archivo de origen');
        abrir.href = fotosOrigen.get(p.fuente) + (p.pagina ? '#page=' + p.pagina : '');
        abrir.target = '_blank';
        abrir.rel = 'noopener noreferrer';
        referencia.append(' ', abrir);
      }
      tarjeta.append(referencia);
    }
    const editar = (campo, titulo, opciones) =>
      texto(
        titulo,
        campo === 'precio' && progressive && precioAlta(p) === 0 ? '0' : p[campo],
        (v) => {
          p[campo] = v;
          if (progressive && campo === 'precio') {
            p.precioConfirmado = centimos(v) !== null;
            p.verificar = !p.precioConfirmado;
          }
          if (campo === 'nombre') productName.textContent = v || 'Producto nuevo';
        },
        opciones,
      );
    const categoria = editar('categoria', 'Categoría', { max: 100 });
    categoria.querySelector('input').setAttribute('list', 'categorias');
    const precio = editar('precio', 'Precio de venta (€)', { max: 32, decimal: true });
    if (p.precioOriginal)
      precio.insertBefore(
        nodo('small', 'En la carta · ' + p.precioOriginal, 'ayuda'),
        precio.querySelector('input'),
      );
    tarjeta.append(
      grupo(
        editar('nombre', 'Nombre', { max: 120 }),
        precio,
        categoria,
        editar('descripcion', 'Descripción', { multilinea: true, max: 800 }),
        editar('ingredientes', 'Ingredientes declarados', { multilinea: true, max: 800 }),
        campoImagen(
          'Foto del producto',
          p.foto,
          (v) => {
            p.foto = v;
            p.fotoCarta = '';
            delete p.fotoOrigen;
            if (asistente && datos.webSource) {
              cambio();
              void guardarImagenAprobada(datos).catch(() =>
                mensaje('No se pudo guardar la foto. Guarda el borrador manualmente.', true),
              );
            }
          },
          720,
        ),
      ),
    );
    const propuesta = candidatoWeb('producto', p);
    if (propuesta) tarjeta.append(propuesta);
    tarjeta.append(extrasEditor(p.extras));
    const fin = nodo('div', '', 'acciones');
    fin.append(
      casilla('Marcar para revisar', p.verificar, (v) => {
        p.verificar = v;
        aviso.hidden = !v;
      }),
      boton(
        'Quitar producto',
        () => {
          datos.productos = datos.productos.filter((a) => a !== p);
          cambio();
          render();
        },
        'quitar',
      ),
    );
    if (progressive) {
      if (p.precioConflicto && p.preciosCandidatos?.length) {
        const evid = nodo('div');
        for (const candidate of p.preciosCandidatos)
          evid.append(
            nodo('p', (candidate.original || candidate.precio) + ' · ' + candidate.fuente),
          );
        tarjeta.append(evid);
      }
    }
    tarjeta.append(fin);
    el.append(tarjeta);
  }
  el.append(desplegable('Extras comunes', extrasEditor(datos.extrasGlobales)));
  return el;
}

function applyPreviewOffset(node, key, layout) {
  const entry = layout?.blocks?.[key];
  if (!entry) return;
  for (const mode of ['desktop', 'mobile']) {
    const value = entry[mode];
    node.style.setProperty('--pos-' + mode, 'translate(' + value.x + '%,' + value.y + 'px)');
    node.style.setProperty('--layer-' + mode, String(value.layer));
  }
  node.classList.add('preview-positioned');
}
function templateMiniature(type, language, selected, draft) {
  const id = templateMatchesType(selected, type) ? selected : templateForBusinessType(type);
  const record = templateRecord(masterTemplates, id);
  const preview = nodo('aside', '', 'template-miniature');
  preview.dataset.templatePreview = id || '';
  preview.setAttribute('aria-label', previewLabel(0));
  const figure = nodo('div', '', 'template-miniature-window');
  const profile =
    motifProfile(id, categoryFromOnboarding(type)) ?? categoryProfile(categoryFromOnboarding(type));
  if (!profile || !record) return preview;
  const canvas = nodo(
    'div',
    '',
    'template-miniature-canvas commerce-ui imported-shop template-' +
      id +
      (record.layout.menuStyle ? ' menu-style-v1' : ''),
  );
  if (record.layout.menuStyle) canvas.dataset.menuPalette = record.layout.menuStyle.palette;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.setProperty('--bg', profile.background);
  canvas.style.setProperty('--hero', profile.color);
  if (/^#[0-9a-f]{6}$/i.test(draft?.apariencia?.color || '')) {
    canvas.style.setProperty('--menu-bg', draft.apariencia.color);
    canvas.style.setProperty('--bg', draft.apariencia.color);
  }
  const header = nodo('header', '', 'client-hero');
  const identity = nodo('div', '', 'store-identity');
  identity.append(
    nodo('p', profile.label, 'client-eyebrow'),
    nodo('strong', draft?.tienda?.nombre || profile.label, 'client-shop-name'),
  );
  const art = nodo('div', '', 'client-hero-art');
  if (draft?.apariencia?.cabecera) {
    const photo = nodo('img');
    photo.className = 'imported-cover';
    photo.alt = '';
    photo.src = draft.apariencia.cabecera;
    art.append(photo);
  } else {
    const parsed = new DOMParser().parseFromString(
      id === 'brasa' ? brasaIllustration : templateArt(profile.key),
      'text/html',
    );
    const svg = parsed.querySelector('svg');
    if (svg) art.append(document.importNode(svg, true));
  }
  header.append(art, identity);
  const body = nodo('div', '', 'template-miniature-body');
  const sidebar = nodo('div', '', 'template-miniature-sidebar');
  const rows = nodo('ul', '', 'catalog-grid');
  for (let i = 0; i < 3; i++) {
    sidebar.append(nodo('span'));
    const row = nodo('li');
    const product = draft?.productos?.[i];
    row.append(
      nodo('span', product?.nombre || '', 'template-miniature-product'),
      nodo('span', product?.precio ? product.precio + ' €' : '', 'template-miniature-price'),
    );
    rows.append(row);
  }
  body.append(sidebar, rows);
  canvas.append(header, body);
  figure.append(canvas);
  preview.append(nodo('span', previewLabel(0), 'template-miniature-label'), figure);
  return preview;
}

function progressivePreview() {
  const master = currentMaster(),
    profile = previewProfile(),
    color = /^#[0-9a-f]{6}$/i.test(datos.apariencia.color || '')
      ? datos.apariencia.color
      : profile.color;
  const rgb = [1, 3, 5].map((i) => {
    const x = parseInt(color.slice(i, i + 2), 16) / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  const ink = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2] > 0.179 ? '#000000' : '#ffffff';
  const shell = nodo('div', '', 'vista progressive-preview');
  if (master) {
    shell.dataset.templateId = master.id;
    shell.dataset.templateVersion = String(master.version);
  }
  const title = nodo(
    'p',
    previewLabel(0) +
      ' · ' +
      previewHeading() +
      (master ? ' v' + master.version : ' (' + previewLabel(1) + ')'),
    'preview-master-label',
  );
  const view = nodo(
    'div',
    '',
    'commerce-ui imported-shop store-designed template-' + profile.motif,
  );
  const menuStyle = master?.layout.menuStyle;
  if (menuStyle) {
    view.classList.add('menu-style-v1');
    view.dataset.menuPalette = menuStyle.palette;
  }
  for (const [key, value] of Object.entries({
    '--accent': color,
    '--hero': color,
    '--action-text': ink,
    '--hero-ink': ink,
    '--soft': profile.fondo,
    '--bg': profile.fondo,
    '--preview-radius': profile.radio,
    '--encuadre-x': datos.apariencia.x + '%',
    '--encuadre-y': datos.apariencia.y + '%',
  }))
    if (!menuStyle || !['--accent', '--action-text', '--soft', '--bg'].includes(key))
      view.style.setProperty(key, value);
  if (/^#[0-9a-f]{6}$/i.test(datos.apariencia.color || '')) {
    const background = datos.apariencia.color;
    const backgroundInk = readable('#000000', background) ? '#000000' : '#FFFFFF';
    view.classList.add('custom-store-background');
    for (const [key, value] of Object.entries({
      '--menu-bg': background,
      '--menu-ink': backgroundInk,
      '--menu-muted': backgroundInk,
      '--menu-line': backgroundInk,
      '--bg': background,
      '--store-background-ink': backgroundInk,
      '--store-template-background': profile.fondo,
    }))
      view.style.setProperty(key, value);
  }
  const header = nodo('header', '', 'client-top commerce-masthead');
  if (menuStyle) {
    const top = nodo('div', '', 'client-top-inner');
    const brand = nodo('span', '', 'client-brand');
    brand.innerHTML = brandWordmark; // Static bundled platform logo only.
    top.append(brand);
    header.append(top);
  }
  const hero = nodo('section', '', 'client-hero');
  const identity = nodo('div', '', 'store-identity');
  function image(src, alt, clase) {
    const img = nodo('img');
    img.src = src;
    img.alt = alt;
    if (clase) img.className = clase;
    return img;
  }
  if (datos.apariencia.logo)
    identity.append(image(datos.apariencia.logo, previewLabel(3), 'logo imported-logo'));
  identity.append(
    nodo('p', profile.label, 'client-eyebrow'),
    nodo('h2', datos.tienda.nombre || previewLabel(2), 'client-shop-name'),
  );
  const subtitle = master?.layout.subtitle || datos.tienda.descripcion;
  if (subtitle) identity.append(nodo('p', subtitle, 'store-subtitle'));
  hero.append(identity);
  if (datos.apariencia.cabecera) {
    const art = nodo('div', '', 'client-hero-art');
    art.append(image(datos.apariencia.cabecera, '', 'cabecera imported-cover'));
    hero.append(art);
  } else if (profile.motif !== 'general') {
    const art = nodo(
      'div',
      '',
      'client-hero-art ' + (profile.motif === 'brasa' ? 'brasa-art' : 'template-art'),
    );
    // Only identity-free, bundled SVG paths; neither imported HTML nor user input is parsed.
    const parsed = new DOMParser().parseFromString(
      profile.motif === 'brasa' ? brasaIllustration : templateArt(profile.motif),
      'text/html',
    );
    const svg = parsed.querySelector('svg');
    if (svg) art.append(document.importNode(svg, true));
    hero.append(art);
  }
  header.append(hero);
  view.append(header);
  const states = estadosAlta(datos.productos);
  let remaining = 90 - datos.extrasGlobales.length;
  const products = [],
    pending = [];
  for (const [i, p] of datos.productos.entries()) {
    if (
      states[i].valid &&
      categoryName(categoriaAlta(p)) &&
      products.length < 60 &&
      remaining >= 1 + p.extras.length
    ) {
      products.push({
        ...p,
        categoria: categoriaAlta(p),
        precio: (states[i].price / 100).toFixed(2),
      });
      remaining -= 1 + p.extras.length;
    } else pending.push(p);
  }
  const main = nodo('div', '', 'client-shell vista-cuerpo'),
    layout = nodo('div', '', 'client-layout');
  if (profile.motif === 'restaurantv2')
    main.append(nodo('p', v2('Consulta al comercio sobre alérgenos'), 'editorial-allergen-note'));
  const sidebar = nodo('aside', '', 'client-catalog-sidebar');
  const head = nodo('header', '', 'client-section-head');
  head.append(nodo('h2', master?.layout.catalogTitle || previewLabel(4)));
  sidebar.append(head);
  const nav = nodo('nav', '', 'client-categories');
  const all = nodo(menuStyle ? 'button' : 'a', previewLabel(5));
  all.setAttribute('aria-current', 'true');
  nav.append(all);
  const categories = [...new Set(products.map((p) => p.categoria))];
  for (const category of categories) nav.append(nodo(menuStyle ? 'button' : 'a', category));
  if (categories.length) sidebar.append(nav);
  const gridSection = nodo('section'),
    grid = nodo('ul', '', 'catalog-grid');
  for (const p of products) {
    const card = nodo('li'),
      content = nodo('div', '', 'catalog-caption');
    card.dataset.previewCategory = p.categoria;
    const vn = menuStyle ? nodo('div', '', 'demo-card-main') : card;
    if (p.foto) vn.append(image(p.foto, p.nombre));
    else vn.append(nodo('div', '', 'catalog-no-photo'));
    content.append(
      nodo('strong', p.nombre),
      nodo(
        'span',
        new Intl.NumberFormat(previewLang(), { style: 'currency', currency: 'EUR' }).format(
          centimos(p.precio, true) / 100,
        ),
        'catalog-price',
      ),
    );
    if (centimos(p.precio, true) === 0)
      content.append(nodo('span', v2('Precio pendiente'), 'client-description'));
    if (p.descripcion) content.append(nodo('span', p.descripcion, 'client-description'));
    if (profile.motif === 'restaurantv2' && p.ingredientes)
      content.append(
        nodo('span', v2('Ingredientes') + ': ' + p.ingredientes, 'client-ingredients'),
      );
    vn.append(content);
    if (menuStyle) card.append(vn);
    const orderable =
      datos.orderMode === 'full' || (datos.orderMode === 'partial' && p.orderable === true);
    if (orderable && centimos(p.precio) !== null) {
      const quick = nodo('div', '', 'client-quick');
      const button = nodo('button', previewLabel(6));
      button.type = 'button';
      button.disabled = true;
      quick.append(button);
      card.append(quick);
    } else if (datos.orderMode === 'partial')
      card.append(nodo('p', previewLabel(7), 'preview-mode-note'));
    grid.append(card);
  }
  if (datos.orderMode === 'catalog')
    gridSection.append(nodo('p', previewLabel(8), 'preview-mode-note'));
  gridSection.append(grid);
  layout.append(sidebar, gridSection);
  if (menuStyle) {
    const searchText = {
      es: 'Buscar productos',
      ca: 'Cerca productes',
      en: 'Search products',
      fr: 'Rechercher des produits',
      de: 'Produkte suchen',
      nl: 'Producten zoeken',
    }[previewLang()];
    const search = nodo('div', '', 'menu-search');
    const label = nodo('label');
    const field = nodo('input');
    field.type = 'search';
    field.placeholder = searchText;
    field.setAttribute('aria-label', searchText);
    label.append(field);
    search.append(label);
    let category = '';
    function filterPreview() {
      const query = field.value.trim().toLocaleLowerCase(previewLang());
      for (const card of grid.children)
        card.hidden =
          (!!category && card.dataset.previewCategory !== category) ||
          (!!query && !card.textContent.toLocaleLowerCase(previewLang()).includes(query));
    }
    for (const [index, option] of Array.from(nav.children).entries()) {
      option.type = 'button';
      option.onclick = () => {
        category = index ? categories[index - 1] : '';
        for (const item of nav.children) item.removeAttribute('aria-current');
        option.setAttribute('aria-current', 'true');
        filterPreview();
      };
    }
    field.oninput = filterPreview;
    main.append(search);
  }
  main.append(layout);
  view.append(main);
  if (master?.layout.elements?.length) {
    const layer = document.createElement('template');
    layer.innerHTML = designElementsMarkup(master.layout);
    view.append(layer.content);
    for (const [key, value] of Object.entries(designExtentProperties(master.layout)))
      view.style.setProperty(key, value);
    for (const element of master.layout.elements) {
      const node = view.querySelector('[data-custom-element="' + element.id + '"]');
      for (const [key, value] of Object.entries(elementGeometryProperties(element)))
        node.style.setProperty(key, value);
    }
  }
  applyPreviewOffset(identity, 'identity', master?.layout);
  applyPreviewOffset(sidebar, 'categories', master?.layout);
  applyPreviewOffset(gridSection, 'catalog', master?.layout);
  shell.append(title, view);
  // Review the merchant's verified details outside the illustrative public catalogue.
  const contact = [datos.tienda.direccion, datos.tienda.telefono, datos.tienda.email].filter(
    Boolean,
  );
  const hours = datos.horario.flatMap((h, i) =>
    h
      ? [
          new Intl.DateTimeFormat(previewLang(), { weekday: 'long', timeZone: 'UTC' }).format(
            new Date(Date.UTC(2024, 0, 1 + i)),
          ) +
            ' · ' +
            h,
        ]
      : [],
  );
  if (contact.length || hours.length) {
    const info = nodo('section', '', 'preview-pending');
    info.append(nodo('h3', v2('Datos del comercio')));
    for (const value of contact) info.append(nodo('p', value));
    if (hours.length) {
      const rows = nodo('ul');
      rows.append(...hours.map((h) => nodo('li', h)));
      info.append(desplegable(v2('Horario'), rows));
    }
    shell.append(info);
  }
  if (pending.length) {
    const privatePanel = nodo('section', '', 'preview-pending');
    privatePanel.append(nodo('h3', pending.length + ' ' + previewLabel(9)));
    const list = nodo('ul');
    for (const p of pending) list.append(nodo('li', p.nombre || previewLabel(10)));
    privatePanel.append(list);
    shell.append(privatePanel);
  }
  return shell;
}

function vistaPrevia() {
  if (progressive) return progressivePreview();
  const tema = perfilVisual();
  const color = datos.apariencia.color || tema.color;
  const [rojo, verde, azul] = [1, 3, 5].map((i) => {
    const n = parseInt(color.slice(i, i + 2), 16) / 255;
    return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  });
  const vista = nodo('div', '', 'vista');
  vista.style.setProperty('--marca', color);
  vista.style.setProperty(
    '--sobre-marca',
    0.2126 * rojo + 0.7152 * verde + 0.0722 * azul > 0.179 ? '#000000' : '#ffffff',
  );
  vista.style.setProperty('--fondo', tema.fondo);
  vista.style.setProperty(
    '--radio',
    tema.radio ?? (datos.plantilla === 'noctiva' ? '16px' : '7px'),
  );
  vista.style.setProperty('--encuadre-x', datos.apariencia.x + '%');
  vista.style.setProperty('--encuadre-y', datos.apariencia.y + '%');
  const portada = nodo('header', '', 'cubierta');
  function imagen(src, alt, clase) {
    const foto = new Image();
    foto.src = src;
    foto.alt = alt;
    if (clase) foto.className = clase;
    return foto;
  }
  if (datos.apariencia.cabecera) portada.append(imagen(datos.apariencia.cabecera, '', 'cabecera'));
  const identidad = nodo('div');
  if (datos.apariencia.logo) identidad.append(imagen(datos.apariencia.logo, 'Logotipo', 'logo'));
  identidad.append(nodo('h2', datos.tienda.nombre || 'Nombre de tu tienda'));
  if (datos.tienda.descripcion) identidad.append(nodo('p', datos.tienda.descripcion));
  portada.append(identidad);
  vista.append(portada);
  const contenido = nodo('div', '', 'vista-cuerpo');
  const contacto = [datos.tienda.direccion, datos.tienda.telefono, datos.tienda.email].filter(
    Boolean,
  );
  if (contacto.length) contenido.append(nodo('p', contacto.join(' · ')));
  const activos = Object.entries(servicioNombres)
    .filter(([k]) => datos.servicio[k] === true)
    .map(([, titulo]) => titulo);
  if (activos.length) contenido.append(nodo('p', activos.join(' · ')));
  if (datos.servicio.reservas === true && datos.tienda.reservaContacto)
    contenido.append(nodo('p', datos.tienda.reservaContacto));
  const horario = datos.horario.flatMap((h, i) => (h ? [dias[i] + ' · ' + h] : []));
  if (horario.length) {
    const lista = nodo('ul');
    lista.append(...horario.map((h) => nodo('li', h)));
    contenido.append(desplegable('Horario', lista));
  }
  const categorias = Map.groupBy(
    datos.productos.filter((p) => p.nombre),
    (p) => p.categoria || 'Productos',
  );
  for (const [categoria, registros] of categorias) {
    contenido.append(nodo('h3', categoria));
    const tarjetas = nodo('div', '', 'tarjetas');
    for (const p of registros) {
      const tarjeta = nodo('article', '', 'tarjeta');
      if (p.foto) tarjeta.append(imagen(p.foto, p.nombre));
      const cabecera = nodo('strong', p.nombre);
      const precio = centimos(p.precio);
      cabecera.append(nodo('span', precio === null ? 'Por revisar' : euros.format(precio / 100)));
      tarjeta.append(cabecera);
      if (p.descripcion) tarjeta.append(nodo('small', p.descripcion));
      if (p.ingredientes) tarjeta.append(nodo('small', p.ingredientes));
      tarjetas.append(tarjeta);
    }
    contenido.append(tarjetas);
  }
  vista.append(contenido);
  return vista;
}

const textoImagenWeb = {
  es: [
    'Candidato encontrado en tu web (a\u00fan no descargado)',
    'Confirmo que tengo derecho a utilizar esta imagen de mi comercio.',
    'Importar logotipo de mi web',
    'Importar cabecera de mi web',
    'La importaci\u00f3n de esta imagen no est\u00e1 disponible. Puedes subirla manualmente.',
    'Imagen web aprobada en el borrador',
    'No se pudo importar esta imagen.',
    'La imagen se import\u00f3, pero no se pudo guardar el borrador.',
  ],
  ca: [
    'Candidat trobat al teu web (encara no descarregat)',
    'Confirmo que tinc dret a utilitzar aquesta imatge del meu comerç.',
    'Importar logotip del meu web',
    'Importar capçalera del meu web',
    'No es pot importar aquesta imatge. Pots pujar-la manualment.',
    'Imatge web aprovada a l’esborrany',
    'No s’ha pogut importar la imatge.',
    'La imatge s’ha importat, però no s’ha pogut desar.',
  ],
  en: [
    'Candidate found on your website (not downloaded yet)',
    'I confirm I have the right to use this image for my business.',
    'Import my website logo',
    'Import my website header',
    'This image cannot be imported. You can upload it manually.',
    'Approved website image in your draft',
    'Could not import this image.',
    'Image imported, but draft could not be saved.',
  ],
  fr: [
    'Image candidate trouvée sur votre site (non téléchargée)',
    'Je confirme avoir le droit d’utiliser cette image de mon commerce.',
    'Importer le logo de mon site',
    'Importer la bannière de mon site',
    'Import indisponible. Vous pouvez charger l’image manuellement.',
    'Image web approuvée dans le brouillon',
    'Impossible d’importer cette image.',
    'Image importée, mais brouillon non enregistré.',
  ],
  de: [
    'Bildvorschlag auf Ihrer Website gefunden (noch nicht heruntergeladen)',
    'Ich bestätige, dass ich das Recht habe, dieses Bild zu nutzen.',
    'Website-Logo importieren',
    'Website-Titelbild importieren',
    'Bildimport nicht verfügbar. Sie können es manuell hochladen.',
    'Genehmigtes Website-Bild im Entwurf',
    'Bild konnte nicht importiert werden.',
    'Bild importiert, Entwurf jedoch nicht gespeichert.',
  ],
  nl: [
    'Afbeeldingsvoorstel op uw website (nog niet gedownload)',
    'Ik bevestig dat ik het recht heb deze afbeelding voor mijn bedrijf te gebruiken.',
    'Logo van mijn website importeren',
    'Kopafbeelding van mijn website importeren',
    'Import niet beschikbaar. U kunt de afbeelding handmatig uploaden.',
    'Goedgekeurde webafbeelding in uw concept',
    'Afbeelding kon niet worden geïmporteerd.',
    'Afbeelding geïmporteerd maar concept niet opgeslagen.',
  ],
};

async function guardarImagenAprobada(b) {
  guardado = await persistir(structuredClone(b));
}
function imagenManual(kind, value) {
  datos.apariencia[kind] = value;
  if (datos.aparienciaOrigen) delete datos.aparienciaOrigen[kind];
  if (asistente && datos.webSource) {
    cambio();
    void guardarImagenAprobada(datos).catch(() =>
      mensaje('No se pudo guardar la apariencia. Guarda el borrador manualmente.', true),
    );
  }
}
function candidatoWeb(kind, product) {
  const target = datos,
    esProducto = kind === 'producto',
    candidate = esProducto ? product?.webFotoUrl : target.webIdentity?.[kind],
    source = esProducto ? product?.webFoto?.source || target.webSource : target.webSource,
    authorization = esProducto ? product?.webFoto?.authorization : target.webImageAuth?.[kind],
    productId = esProducto ? product?.webFoto?.productId : undefined;
  const actual = () => (esProducto ? product.foto : target.apariencia[kind]);
  const aprobada = () =>
    esProducto ? product.fotoOrigen === 'web' : target.aparienciaOrigen?.[kind] === 'web';
  if (esProducto && !productId) return null;
  if (typeof candidate !== 'string' || typeof source !== 'string') return null;
  let site;
  try {
    site = new URL(source).hostname;
  } catch {
    return null;
  }
  const texts = textoImagenWeb[document.documentElement.lang] || textoImagenWeb.es;
  const panel = nodo('div', '', 'candidato-web');
  panel.append(nodo('p', (aprobada() && actual() ? texts[5] : texts[0]) + ' - ' + site, 'ayuda'));
  if (
    !(esProducto ? webProductImageDisponible : webImageDisponible) ||
    typeof authorization !== 'string'
  ) {
    panel.append(nodo('p', texts[4], 'ayuda'));
    return panel;
  }
  const label = nodo('label', '', 'confirmar'),
    check = nodo('input');
  check.type = 'checkbox';
  label.append(check, nodo('span', texts[1]));
  const importar = boton(
    kind === 'logo'
      ? texts[2]
      : kind === 'cabecera'
        ? texts[3]
        : {
            es: 'Importar foto del producto de mi web',
            ca: 'Importar foto del producte del meu web',
            en: 'Import product image from my website',
            fr: 'Importer la photo du produit depuis mon site',
            de: 'Produktbild meiner Website importieren',
            nl: 'Productfoto van mijn website importeren',
          }[document.documentElement.lang] || 'Importar foto del producto de mi web',
    async () => {
      if (!check.checked) return;
      const anterior = actual();
      check.disabled = importar.disabled = true;
      mensaje('');
      try {
        const response = await fetch('/mis-tiendas/nueva/importar/web-imagen', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            kind,
            source,
            url: candidate,
            authorization,
            confirmed: true,
            ...(esProducto ? { productId } : {}),
          }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw Error(result.error || texts[6]);
        let image = result.imagen;
        if (kind === 'logo' && typeof result.svg === 'string') {
          if (!safeLogoSvg(result.svg)) throw Error(texts[6]);
          const svgUrl = URL.createObjectURL(new Blob([result.svg], { type: 'image/svg+xml' }));
          try {
            const logo = new Image();
            logo.src = svgUrl;
            await logo.decode();
            if (
              !logo.naturalWidth ||
              !logo.naturalHeight ||
              logo.naturalWidth > 1024 ||
              logo.naturalHeight > 1024
            )
              throw Error(texts[6]);
            const canvas = nodo('canvas');
            const scale = Math.min(3, 512 / Math.max(logo.naturalWidth, logo.naturalHeight));
            canvas.width = Math.max(1, Math.round(logo.naturalWidth * scale));
            canvas.height = Math.max(1, Math.round(logo.naturalHeight * scale));
            canvas.getContext('2d').drawImage(logo, 0, 0, canvas.width, canvas.height);
            image = canvas.toDataURL('image/webp', 0.9);
          } finally {
            URL.revokeObjectURL(svgUrl);
          }
        }
        const max = kind === 'logo' ? 180_000 : esProducto ? 500_000 : 600_000;
        if (typeof image !== 'string' || image.length > Math.ceil(max / 3) * 4 + 40)
          throw Error(texts[6]);
        const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(image);
        if (!m) throw Error(texts[6]);
        const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
        if (bytes.length > max) throw Error(texts[6]);
        const bitmap = await createImageBitmap(new Blob([bytes], { type: m[1] })).catch(() => {
          throw Error(texts[6]);
        });
        try {
          if (
            bitmap.width > 4096 ||
            bitmap.height > 4096 ||
            bitmap.width * bitmap.height > 16_000_000
          )
            throw Error(texts[6]);
        } finally {
          bitmap.close();
        }
        if (
          datos !== target ||
          actual() !== anterior ||
          (esProducto && !target.productos.includes(product))
        )
          return;
        if (esProducto) {
          if (target.productos.some((p) => p !== product && p.foto === image))
            throw Error(texts[6]);
          product.foto = image;
          product.fotoCarta = '';
          product.fotoOrigen = 'web';
        } else {
          target.apariencia[kind] = image;
          target.aparienciaOrigen = { ...target.aparienciaOrigen, [kind]: 'web' };
        }
        cambio();
        try {
          await guardarImagenAprobada(target);
          mensaje(texts[5]);
        } catch {
          mensaje(texts[7], true);
        }
        if (datos === target && paso === (esProducto ? 1 : 2)) render();
      } catch (error) {
        mensaje(error.message || texts[6], true);
      } finally {
        check.checked = false;
        check.disabled = false;
        importar.disabled = true;
      }
    },
    'secundario',
  );
  importar.disabled = true;
  check.onchange = () => {
    importar.disabled = !check.checked;
  };
  panel.append(label, importar);
  return panel;
}

function aspecto() {
  const el = nodo('section', '', 'panel appearance-step');
  const controls = nodo('div', '', 'appearance-controls');
  const layout = nodo('div', '', 'appearance-layout');
  el.append(nodo('h2', ajustesComunes[4]));
  const color = nodo('input');
  color.type = 'color';
  color.value =
    datos.apariencia.color ||
    (currentMaster()?.layout.menuStyle
      ? currentMaster()?.id === 'restaurantv2'
        ? '#fff4e5'
        : '#f5eee4'
      : perfilVisual().fondo);
  const label = nodo('label', v2('Color de fondo'));
  label.append(color);
  if (colorWeb(datos))
    label.append(nodo('small', v2('Color sugerido de tu web; puedes cambiarlo.'), 'ayuda'));
  function actualizarVista() {
    el.querySelector('.vista').replaceWith(vistaPrevia());
  }
  color.addEventListener('input', () => {
    datos.apariencia.color = color.value;
    cambio();
    actualizarVista();
  });
  controls.append(
    grupo(
      progressive
        ? grupo(
            selector(
              v2('Tipo de comercio'),
              datos.tienda.tipo,
              Object.entries(tipos)
                .filter(([type]) => !['kebab', 'bebidas'].includes(type))
                .map(([type, label]) => [type, v2(label)]),
              (value) => {
                datos.tienda.tipo = value;
                datos.plantilla = plantillaPara(value);
                if (selectedTemplate && !templateMatchesType(selectedTemplate, value))
                  setTemplateChoice(null);
                render();
              },
            ),
            templateChoiceControl(),
            ...(!selectedTemplate
              ? [nodo('p', categoryTemplateText(), 'preview-template-choice')]
              : []),
          )
        : selector(
            'Plantilla visual',
            datos.plantilla,
            Object.entries(plantillas).map(([v, item]) => [v, item.nombre]),
            (v) => {
              datos.plantilla = v;
              render();
            },
          ),
      label,
      campoImagen('Logotipo', datos.apariencia.logo, (v) => imagenManual('logo', v), 450, true),
      campoImagen(
        'Cabecera',
        datos.apariencia.cabecera,
        (v) => imagenManual('cabecera', v),
        1440,
        true,
      ),
    ),
  );
  const propuestas = ['logo', 'cabecera'].map(candidatoWeb).filter(Boolean);
  if (propuestas.length) controls.append(grupo(...propuestas));
  if (datos.apariencia.cabecera) {
    const encuadres = ['x', 'y'].map((k, i) => {
      const etiqueta = nodo('label', 'Encuadre ' + (i ? 'vertical' : 'horizontal'));
      const slider = nodo('input');
      slider.type = 'range';
      slider.value = datos.apariencia[k];
      slider.addEventListener('input', () => {
        datos.apariencia[k] = Number(slider.value);
        cambio();
        actualizarVista();
      });
      etiqueta.append(slider);
      return etiqueta;
    });
    controls.append(grupo(...encuadres));
  }
  if (progressive) {
    controls.append(
      selector(
        v2('Modo de pedidos'),
        datos.orderMode || 'full',
        [
          ['catalog', v2('Solo carta digital')],
          ['full', v2('Carta y pedidos')],
          ['partial', v2('Pedidos parciales')],
        ],
        (value) => {
          datos.orderMode = value;
          render();
        },
      ),
    );
    if (datos.orderMode === 'partial') {
      const section = nodo('fieldset');
      section.append(nodo('legend', v2('Productos con pedido digital')));
      datos.productos.forEach((p) =>
        section.append(
          casilla(p.nombre || v2('Producto'), p.orderable === true, (v) => {
            p.orderable = v;
          }),
        ),
      );
      controls.append(section);
    }
    const validity = estadosAlta(datos.productos);
    let remaining = 90 - datos.extrasGlobales.length;
    let valid = 0;
    for (const [i, p] of datos.productos.entries()) {
      if (validity[i].valid && valid < 60 && remaining >= 1 + p.extras.length) {
        valid++;
        remaining -= 1 + p.extras.length;
      }
    }
    controls.append(
      nodo('p', countV2(valid, datos.productos.length - valid, document.documentElement.lang)),
    );
  }
  const preview = nodo('div', '', 'appearance-preview');
  preview.append(vistaPrevia());
  layout.append(preview, controls);
  el.append(layout);
  if (!progressive)
    el.append(
      casilla(
        'He revisado los productos, precios, ingredientes, extras y servicios.',
        datos.confirmados,
        (v) => {
          datos.confirmados = v;
        },
        true,
      ),
    );
  return el;
}

function confirmarPublicacion() {
  const panel = nodo('section', '', 'panel confirmation-panel');
  const copy = {
    es: [
      'Dirección',
      'Horario',
      'Categorías',
      'Pendiente',
      'Confirmado',
      'Sin datos',
      'Revisa los datos antes de crear la tienda. Solo se publicarán los productos válidos.',
    ],
    ca: [
      'Adreça',
      'Horari',
      'Categories',
      'Pendent',
      'Confirmat',
      'Sense dades',
      'Revisa les dades abans de crear la botiga. Només es publicaran els productes vàlids.',
    ],
    en: [
      'Address',
      'Opening hours',
      'Categories',
      'Pending',
      'Confirmed',
      'No data',
      'Review the details before creating the shop. Only valid products will be published.',
    ],
    fr: [
      'Adresse',
      'Horaires',
      'Catégories',
      'En attente',
      'Confirmé',
      'Aucune donnée',
      'Vérifiez les données avant de créer la boutique. Seuls les produits valides seront publiés.',
    ],
    de: [
      'Adresse',
      'Öffnungszeiten',
      'Kategorien',
      'Offen',
      'Bestätigt',
      'Keine Daten',
      'Prüfen Sie die Daten vor der Erstellung. Nur gültige Produkte werden veröffentlicht.',
    ],
    nl: [
      'Adres',
      'Openingstijden',
      'Categorieën',
      'Openstaand',
      'Bevestigd',
      'Geen gegevens',
      'Controleer de gegevens voordat je de winkel aanmaakt. Alleen geldige producten worden gepubliceerd.',
    ],
  }[previewLang()];
  const title = nodo('div', '', 'confirmation-title review-heading');
  title.append(
    nodo('h2', v2('Confirmación de la tienda')),
    helpTooltip('confirmation-help', copy[6], helpLabel(previewLang())),
  );
  panel.append(title);
  function update() {
    const states = estadosAlta(datos.productos);
    let remaining = 90 - datos.extrasGlobales.length;
    let valid = 0;
    for (const [i, p] of datos.productos.entries()) {
      if (states[i].valid && valid < 60 && remaining >= 1 + p.extras.length) {
        valid++;
        remaining -= 1 + p.extras.length;
      }
    }
    status.textContent =
      document.documentElement.lang === 'es'
        ? valid +
          ' productos visibles · ' +
          (datos.productos.length - valid) +
          ' pendientes y ocultos'
        : countV2(valid, datos.productos.length - valid, document.documentElement.lang);
  }
  const status = nodo('p');
  status.setAttribute('role', 'status');
  const overview = nodo('div', '', 'confirmation-overview');
  const identity = nodo('div');
  identity.append(
    nodo('p', datos.tienda.nombre || v2('Nombre pendiente'), 'confirmation-name'),
    status,
  );
  const categories = new Map();
  for (const product of datos.productos) {
    const category = categoriaAlta(product);
    categories.set(category, (categories.get(category) ?? 0) + 1);
  }
  const suppliedHours = (datos.horario ?? []).filter(Boolean).length;
  const details = nodo('details', '', 'confirmation-data');
  details.append(
    nodo('summary', v2('Datos del comercio') + ' · ' + copy[2] + ': ' + categories.size),
  );
  const values = nodo('dl');
  const add = (label, value) => values.append(nodo('dt', label), nodo('dd', value));
  add(copy[0], datos.tienda.direccion?.trim() || copy[3]);
  add(
    copy[1],
    suppliedHours
      ? (datos.horarioRevision === 'confirmado' ? copy[4] : copy[3]) + ' (' + suppliedHours + '/7)'
      : copy[3],
  );
  const days = new Intl.DateTimeFormat(previewLang(), { weekday: 'long', timeZone: 'UTC' });
  (datos.horario ?? []).forEach((hours, i) => {
    if (hours) add(days.format(new Date(Date.UTC(2026, 11, 21 + i))), hours);
  });
  add(
    copy[2],
    [...categories].map(([category, count]) => category + ' (' + count + ')').join(' · ') ||
      copy[5],
  );
  details.append(values);
  const reviewNames = {
    es: ['Productos', 'Precio pendiente'],
    ca: ['Productes', 'Preu pendent'],
    en: ['Products', 'Price pending'],
    fr: ['Produits', 'Prix à vérifier'],
    de: ['Produkte', 'Preis offen'],
    nl: ['Producten', 'Prijs openstaand'],
  }[previewLang()];
  if (datos.productos.length) {
    const list = nodo('ul', '', 'confirmation-product-list');
    list.setAttribute('aria-label', reviewNames[0]);
    const currency = new Intl.NumberFormat(previewLang(), { style: 'currency', currency: 'EUR' });
    for (const product of datos.productos) {
      const row = nodo('li');
      const thumbnail = reviewThumbnail(product);
      if (thumbnail) row.append(thumbnail);
      const label = nodo('div', '', 'confirmation-product-name');
      label.append(nodo('strong', product.nombre || v2('Nombre pendiente')));
      label.append(nodo('small', categoriaAlta(product)));
      const price = precioAlta(product);
      row.append(
        label,
        nodo(
          'span',
          price === 0 ? currency.format(0) + ' · ' + reviewNames[1] : currency.format(price / 100),
        ),
      );
      list.append(row);
    }
    details.append(nodo('h3', reviewNames[0]), list);
  }
  overview.append(identity, details);
  panel.append(
    overview,
    nodo(
      'p',
      v2('Los productos nuevos empiezan sin stock. Los precios de 0 € son provisionales.'),
      'ayuda',
    ),
  );
  const review = nodo('div', '', 'confirmation-actions');
  review.append(
    boton(
      v2('Revisar información del comercio'),
      () => {
        paso = 0;
        render();
      },
      'secundario',
    ),
    boton(
      v2('Revisar productos pendientes'),
      () => {
        paso = 1;
        datos.filtro = true;
        render();
      },
      'secundario',
    ),
    boton(
      v2('Revisar apariencia'),
      () => {
        paso = 2;
        render();
      },
      'secundario',
    ),
  );
  panel.append(
    review,
    casilla(
      v2('Confirmo publicar solo los productos válidos y guardar los pendientes.'),
      datos.confirmados,
      (v) => {
        datos.confirmados = v;
        saveDebounced();
      },
      true,
    ),
  );
  update();
  return panel;
}
function render() {
  asistente?.ocultar();
  asistente?.progresoEdicion(paso);
  mostrar('edicion');
  $('edicion').dataset.reviewStep = pasos[paso];
  $('conteo').textContent =
    datos.productos.length + ' productos · Plantilla ' + perfilVisual().nombre;
  const dudas = $('dudas');
  dudas.hidden = datos.dudas.length === 0;
  if (paso === 0) {
    dudas.setAttribute('name', commerceAccordion);
    dudas.open = !dudas.hidden && commerceSection === 'issues';
    dudas.ontoggle = () => {
      if (paso !== 0 || dudas.hidden) return;
      if (dudas.open) commerceSection = 'issues';
      else if (commerceSection === 'issues') commerceSection = '';
    };
  } else {
    dudas.removeAttribute('name');
    dudas.ontoggle = null;
  }
  dudas.querySelector('ul').replaceChildren(...datos.dudas.map((d) => nodo('li', d)));
  for (const tab of document.querySelectorAll('[data-paso]')) {
    if (tab.dataset.paso === pasos[paso]) tab.setAttribute('aria-current', 'step');
    else tab.removeAttribute('aria-current');
  }
  $('siguiente').textContent =
    paso === (progressive ? 3 : 2) ? v2('Crear tienda con este catálogo') : v2('Continuar');
  const renderizar = [formularioComercio, productos, aspecto, confirmarPublicacion][paso];
  $('paso').replaceChildren(renderizar());
}

document.addEventListener('pide-paga:onboarding-language-changed', () => {
  if (!progressive) return;
  for (const element of document.querySelectorAll('[data-v2-source]'))
    localizedStatus(element, element.dataset.v2Source);
  if (datos && !$('edicion').hidden) render();
});
const archivo = $('carga').elements.cartas;
const zona = $('zona-archivos');
function mostrarArchivos() {
  $('archivos').textContent = [...archivo.files].map((f) => f.name).join(' · ');
}
archivo.addEventListener('change', mostrarArchivos);
zona.addEventListener('dragover', (e) => {
  e.preventDefault();
  zona.classList.add('drag');
});
zona.addEventListener('dragleave', () => zona.classList.remove('drag'));
zona.addEventListener('drop', (e) => {
  e.preventDefault();
  zona.classList.remove('drag');
  if (archivo.disabled) return;
  archivo.files = e.dataTransfer.files;
  mostrarArchivos();
});

$('carga').addEventListener('submit', async (e) => {
  e.preventDefault();
  const formulario = new FormData(e.target);
  const archivos = [...archivo.files];
  if (!String(formulario.get('texto')).trim() && !archivos.length) {
    mensaje('Añade una carta o pega un texto. También puedes crear la tienda a mano.', true);
    return;
  }
  if (archivos.length > 5 || archivos.reduce((suma, f) => suma + f.size, 0) > 10 * 1024 * 1024) {
    mensaje('Elige hasta cinco archivos que sumen como máximo 10 MB.', true);
    return;
  }
  const controles = [...e.target.elements, $('ejemplo')];
  controles.forEach((control) => {
    control.disabled = true;
  });
  mensaje('');
  try {
    // The browser reads all documents regardless of the website connector.
    // Never upload original files, even before configuration has loaded.
    const {
      draft: borrador,
      photoFiles,
      references,
    } = await analyzeBrowserFiles(archivos, String(formulario.get('texto') ?? ''), {
      language: document.documentElement.lang,
      progress: mensaje,
    });
    for (const url of fotosOrigen.values()) URL.revokeObjectURL(url);
    fotosOrigen.clear();
    for (const [source, file] of references) {
      if (
        ['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain'].includes(
          file.type,
        )
      ) {
        const previous = fotosOrigen.get(source);
        if (previous) URL.revokeObjectURL(previous);
        fotosOrigen.set(source, URL.createObjectURL(file));
      }
    }
    mensaje('Buscando fotos dentro de la carta.');
    const { fotos, fallos } = await extraerFotos(photoFiles, borrador.zonasOCR);
    delete borrador.zonasOCR;
    borrador.fotosDetectadas = fotos;
    if (fallos)
      borrador.dudas.push(
        'No se pudieron recortar las fotos de todos los archivos. Puedes añadirlas desde la ficha del producto.',
      );
    if (borradorWeb && asistente) {
      const mezcla = combinar([borradorWeb, borrador]);
      mezcla.fotosDetectadas = fotos;
      mezcla.ocrWarning = borrador.ocrWarning;
      mezcla.webSource = borradorWeb.webSource;
      mezcla.webIdentity = borradorWeb.webIdentity;
      mezcla.webImageAuth = borradorWeb.webImageAuth;
      mezcla.webMenuLinks = borradorWeb.webMenuLinks;
      mezcla.webCatalogStatus = mezcla.productos.length ? 'ready' : borradorWeb.webCatalogStatus;
      mezcla.webMenuSource = borradorWeb.webMenuSource;
      for (const field of [
        'webMenuPdfs',
        'webPages',
        'webWarnings',
        'webLimited',
        'webEvidence',
        'webRenderSource',
        'webRenderAuth',
        'webRenderedSource',
      ])
        mezcla[field] = borradorWeb[field];
      activar(mezcla);
      try {
        guardado = await persistir(structuredClone(datos));
      } catch {}
    } else activar(borrador);
    if (borrador.ocrWarning) {
      $('dudas').open = true;
      mensaje(borrador.ocrWarning, true);
    } else mensaje('Borrador preparado. Comprueba los datos del comercio.');
  } catch (error) {
    mensaje(
      error.message || 'El análisis no está disponible. Puedes crear la tienda a mano.',
      true,
    );
  } finally {
    asistente?.analisisTerminado();
    controles.forEach((control) => {
      control.disabled = false;
    });
  }
});

function capturaLocal(valor) {
  if (!claveBorrador) return null;
  if (progressive && serverReady) {
    if (valor !== undefined) {
      serverCapture = valor;
      const previousGeneration = captureGeneration;
      captureGeneration = crypto.randomUUID();
      try {
        const prefix = 'pide-paga:alta-captura-pending:' + claveBorrador + ':';
        localStorage.setItem(
          prefix + captureGeneration,
          JSON.stringify({
            revision: serverRevision,
            generation: captureGeneration,
            updatedAt: Date.now(),
            value: valor,
          }),
        );
        // A newer edit supersedes only this tab's earlier capture. Each
        // immutable key is independent, so ACK cannot race with a new write.
        if (previousGeneration) localStorage.removeItem(prefix + previousGeneration);
      } catch {}
      clearTimeout(captureTimer);
      captureTimer = setTimeout(() => {
        void saveServerDraft().catch((e) => mensaje(e.message, true));
      }, 1800);
      return valor;
    }
    return serverCapture;
  }
  const key = 'pide-paga:alta-captura:' + claveBorrador;
  try {
    if (valor === null) {
      localStorage.removeItem(key);
      return null;
    }
    if (valor !== undefined) {
      localStorage.setItem(key, JSON.stringify(valor));
      return valor;
    }
    return JSON.parse(localStorage.getItem(key) || 'null');
  } catch {
    return null;
  }
}

function conectarDB() {
  return new Promise((resolve, reject) => {
    const peticion = indexedDB.open('pide-paga-alta-comercio', 1);
    peticion.onupgradeneeded = () => peticion.result.createObjectStore('tienda');
    peticion.onsuccess = () => resolve(peticion.result);
    peticion.onerror = () => reject(peticion.error);
  });
}

// Capture and draft recovery are independent: a response to an earlier save
// may not replace a more recent, still unsent edit.
const sameRecoveryValue = (left, right) => JSON.stringify(left) === JSON.stringify(right);

// A read is not an acknowledgement: only the generation observed before a
// successful POST may be deleted. Keep a distinct failed draft per editing tab.
async function actualizarRecuperacionesBorrador(update = (entries) => entries) {
  if (!claveBorrador) return [];
  const db = await conectarDB();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('tienda', 'readwrite');
      const store = tx.objectStore('tienda');
      const key = claveBorrador + ':recoveries';
      const legacyKey = claveBorrador + ':recovery';
      const current = store.get(key);
      const legacy = store.get(legacyKey);
      let entries;
      // Requests in one IndexedDB transaction complete in request order.
      legacy.onsuccess = () => {
        const previous = Array.isArray(current.result) ? current.result : [];
        const old = legacy.result;
        entries = previous;
        if (old?.localRecovery) {
          const { localRecovery, ...draft } = old;
          entries = [{ generation: crypto.randomUUID(), tab: null, draft }, ...entries];
          store.delete(legacyKey);
        }
        entries = update(entries);
        if (entries !== previous) {
          if (entries.length) store.put(entries, key);
          else store.delete(key);
        }
      };
      tx.oncomplete = () => resolve(entries);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

function recordarBorradorFallido(draft) {
  // Save failures are recorded inside the same queue as the request. A later
  // edit can replace this tab's recovery, never a different tab's copy.
  return actualizarRecuperacionesBorrador((entries) => [
    ...entries.filter((entry) => entry.tab !== draftRecoveryTab),
    { generation: crypto.randomUUID(), tab: draftRecoveryTab, draft },
  ]);
}

function leerRegistroCaptura(key, { strict = false } = {}) {
  let raw;
  try {
    raw = localStorage.getItem(key);
  } catch (error) {
    if (strict) throw error;
    return null;
  }
  try {
    const record = JSON.parse(raw || 'null');
    return record && Object.hasOwn(record, 'value') ? { raw, record } : null;
  } catch {
    // Invalid local data must not hide a different, valid recovery.
    return null;
  }
}

function leerCapturasRecuperacion({ strict = false } = {}) {
  const recovered = [];
  if (!claveBorrador) return recovered;
  const sharedPending = 'pide-paga:alta-captura-pending:' + claveBorrador;
  const pendingPrefix = sharedPending + ':';
  const legacyKey = 'pide-paga:alta-captura-sync:' + claveBorrador;
  const recoveredPrefix = 'pide-paga:alta-captura-recovered:' + claveBorrador + ':';
  try {
    // Older versions used shared keys. Migrate each into an immutable entry
    // even if its value equals the remote, never replacing another edit.
    for (const [source, prefix] of [
      [sharedPending, pendingPrefix],
      [legacyKey, recoveredPrefix],
    ]) {
      const legacy = leerRegistroCaptura(source, { strict });
      if (!legacy) continue;
      const { raw, record: old } = legacy;
      const generation = crypto.randomUUID();
      const fallback = { key: null, value: old.value, pending: source === sharedPending };
      try {
        localStorage.setItem(
          prefix + generation,
          JSON.stringify({ ...old, generation, updatedAt: old.updatedAt || 0 }),
        );
      } catch {
        // If migration fails (e.g. quota), keep the original recoverable.
        recovered.push(fallback);
        continue;
      }
      // An older version may have written a new value in the meantime.
      let current;
      try {
        current = localStorage.getItem(source);
      } catch (error) {
        if (strict) throw error;
        recovered.push(fallback);
        continue;
      }
      try {
        if (current === raw) localStorage.removeItem(source);
      } catch {
        recovered.push(fallback);
      }
    }
    for (const key of Object.keys(localStorage)) {
      const pending = key.startsWith(pendingPrefix);
      if (!pending && !key.startsWith(recoveredPrefix)) continue;
      const entry = leerRegistroCaptura(key, { strict });
      if (entry)
        recovered.push({
          key,
          pending,
          value: entry.record.value,
          updatedAt: entry.record.updatedAt || 0,
        });
    }
  } catch (error) {
    if (strict) throw error;
  }
  // Prefer the newest known pending capture, then independent older copies.
  return recovered.sort(
    (a, b) => Number(b.pending) - Number(a.pending) || (b.updatedAt || 0) - (a.updatedAt || 0),
  );
}

function confirmarCaptura(generation, value, keys) {
  if (!generation || !claveBorrador) return;
  try {
    // Each copy has an immutable storage key. Only the matching generations
    // observed before this acknowledged POST can be removed; a later writer
    // uses a different key, even when the new content is identical.
    for (const key of keys) {
      const entry = leerRegistroCaptura(key);
      if (entry && sameRecoveryValue(entry.record.value, value)) localStorage.removeItem(key);
    }
  } catch {}
}

async function copiaRecuperacion() {
  // A downloadable snapshot must come from a complete read of both stores.
  const drafts = await actualizarRecuperacionesBorrador();
  const captures = leerCapturasRecuperacion({ strict: true })
    .map((entry) => entry.value)
    .filter((value, i, all) => all.findIndex((other) => sameRecoveryValue(value, other)) === i);
  if (!drafts.length && !captures.length) return null;
  const copia = { ...(drafts.at(-1)?.draft ?? {}), localRecovery: true };
  if (drafts.length > 1) copia.additionalDrafts = drafts.slice(0, -1).map((entry) => entry.draft);
  if (captures.length) copia.capture = captures[0];
  if (captures.length > 1) copia.additionalCaptures = captures.slice(1);
  return copia;
}

function recoverySection() {
  let section = $('draft-recovery');
  if (!section) {
    section = nodo('div', '', 'panel');
    section.id = 'draft-recovery';
    $('mensaje').after(section);
  }
  return section;
}

function mostrarAvisoLecturaRecuperacion(section) {
  if (section.querySelector('#draft-recovery-read-error')) return;
  const warning = nodo('div');
  warning.id = 'draft-recovery-read-error';
  const notice = nodo('p', '', 'ayuda');
  notice.setAttribute('role', 'status');
  localizedStatus(
    notice,
    'No se ha podido leer toda la recuperación local. Una copia anterior podría no incluir los últimos cambios.',
  );
  const retry = boton('', () => void mostrarRecuperacion().catch(() => {}), 'secundario');
  localizedStatus(retry, 'Reintentar lectura');
  warning.append(notice, retry);
  section.append(warning);
}

async function mostrarRecuperacion() {
  if (!claveBorrador) return;
  let copia;
  try {
    copia = await copiaRecuperacion();
  } catch {
    // Preserve the last complete snapshot and its download closure. A failed
    // refresh must neither erase that backup nor replace it with a subset.
    mostrarAvisoLecturaRecuperacion(recoverySection());
    return;
  }
  if (!copia) {
    $('draft-recovery')?.remove();
    return;
  }
  const section = recoverySection();
  const notice = nodo('p', '');
  localizedStatus(
    notice,
    'Hay una copia local de cambios no sincronizados. Descárgala para recuperar tus datos sin sustituir el borrador de tu cuenta.',
  );
  const download = boton(
    '',
    async () => {
      // Read the latest local recoveries, including edits in other tabs.
      // Keep the last complete copy as a fallback, and flag a failed read.
      try {
        copia = (await copiaRecuperacion()) ?? copia;
        section.querySelector('#draft-recovery-read-error')?.remove();
      } catch {
        mostrarAvisoLecturaRecuperacion(section);
      }
      const latest = copia;
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(latest, null, 2)], { type: 'application/json' }),
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = 'pide-paga-borrador-recuperacion.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    'secundario',
  );
  localizedStatus(download, 'Descargar copia de recuperación');
  section.replaceChildren(notice, download);
}

async function persistir(valor, editorTarget = paso) {
  if (!claveBorrador) throw new Error('Sesión de tienda requerida.');
  if (progressive) {
    if (!serverReady) {
      const response = await fetch('/mis-tiendas/nueva/importar/borrador', { cache: 'no-store' });
      if (!response.ok) throw new Error('No se pudo recuperar el borrador de tu cuenta.');
      const remote = await response.json();
      serverRevision = remote.revision;
      serverDraft = remote.value?.draft || null;
      serverCapture = remote.value?.capture || null;
      selectedTemplate = selectableTemplateId(remote.value?.templateChoice)
        ? remote.value.templateChoice
        : null;
      serverReady = true;
    }
    if (valor !== undefined) {
      const draftToSave = { ...valor, idPublicacion, editorPaso: editorTarget };
      serverDraft = draftToSave;
      await saveServerDraft({ recoverDraft: true });
      return draftToSave;
    }
    // A browser-only legacy draft is not silently uploaded or overwritten.
    if (serverRevision > 0) return serverDraft;
  }
  const db = await conectarDB();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('tienda', valor ? 'readwrite' : 'readonly');
      const almacen = tx.objectStore('tienda');
      const operacion = valor
        ? almacen.put({ ...valor, idPublicacion }, claveBorrador)
        : almacen.get(claveBorrador);
      tx.oncomplete = () => resolve(valor || operacion.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

$('manual').onclick = () => {
  mensaje('');
  activar(combinar([]));
};
$('volver').onclick = () => {
  mensaje('');
  if (asistente) asistente.abrir();
  else mostrar('subida');
};
$('volver-borrador').onclick = () => {
  datos = structuredClone(guardado);
  if (asistente) borradorWeb = datos.webBase ? structuredClone(datos.webBase) : undefined;
  idPublicacion = guardado.idPublicacion || crypto.randomUUID();
  paso =
    Number.isInteger(guardado.editorPaso) &&
    guardado.editorPaso >= 0 &&
    guardado.editorPaso < pasos.length
      ? guardado.editorPaso
      : 0;
  render();
};
$('guardar').onclick = async () => {
  try {
    guardado = await persistir(structuredClone(datos));
    $('reanudar').hidden = false;
    mensaje(
      progressive ? 'Borrador guardado en tu cuenta.' : 'Borrador guardado en este navegador.',
    );
  } catch (error) {
    mensaje(
      progressive
        ? error.message || 'No se pudo guardar en tu cuenta. Inténtalo de nuevo.'
        : 'El navegador no ha podido guardar el borrador.',
      true,
    );
  }
};

for (const tab of document.querySelectorAll('[data-paso]')) {
  tab.onclick = () => {
    paso = pasos.indexOf(tab.dataset.paso);
    mensaje('');
    render();
    saveDebounced();
  };
}

$('siguiente').onclick = async () => {
  mensaje('');
  if (
    selectedTemplate &&
    !templateMatchesType(selectedTemplate, datos?.tienda?.tipo) &&
    paso >= 2
  ) {
    paso = 2;
    render();
    mensaje(templateCopy(previewLang())[6], true);
    $('paso').querySelector('.template-choice-select')?.focus();
    return;
  }
  if (paso < (progressive ? 3 : 2)) {
    paso++;
    render();
    saveDebounced();
    $('edicion').scrollIntoView();
    return;
  }
  const errores = validarPublicacion(datos);
  if (errores.length) {
    mensaje(errores.join('\n'), true);
    if (progressive) {
      if (!datos.tienda.nombre.trim()) {
        paso = 0;
        commerceSection = 'identity';
        render();
        $('paso').querySelector('input')?.focus();
      } else if (!datos.confirmados) $('paso').querySelector('input[type=checkbox]')?.focus();
      else $('mensaje').scrollIntoView();
    } else $('mensaje').scrollIntoView();
    return;
  }
  if (progressive && !currentMaster()) {
    try {
      const latest = await fetch('/mis-tiendas/nueva/importar/modo');
      if (latest.ok) masterTemplates = (await latest.json()).templates || {};
    } catch {}
    datos.confirmados = false;
    paso = 2;
    render();
    mensaje(currentMaster() ? previewLabel(12) : previewLabel(13), true);
    return;
  }
  $('siguiente').disabled = true;
  try {
    // Save before sending, so a failed network response can be retried with the same import ID.
    try {
      await persistir(structuredClone(datos));
    } catch (error) {
      if (progressive) throw error;
    }
    const respuesta = await fetch('/mis-tiendas/nueva/importar/publicar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        importId: idPublicacion,
        progressive,
        ...(selectedTemplate ? { templateChoice: selectedTemplate } : {}),
        ...(progressive && currentMaster()
          ? { templatePreview: { id: currentMaster().id, version: currentMaster().version } }
          : {}),
        orderMode: datos.orderMode,
        confirmados: datos.confirmados,
        tienda: datos.tienda,
        apariencia: datos.apariencia,
        plantilla: datos.plantilla,
        horario: datos.horario,
        horarioRevision: datos.horarioRevision,
        servicio: datos.servicio,
        pagos: datos.pagos,
        extrasGlobales: datos.extrasGlobales,
        productos: datos.productos.map(
          ({
            nombre,
            categoria,
            descripcion,
            ingredientes,
            precio,
            precioOriginal,
            precioConfirmado,
            precioConflicto,
            preciosCandidatos,
            verificar,
            fuente,
            cita,
            orderable,
            foto,
            extras,
          }) => ({
            nombre,
            categoria,
            descripcion,
            ingredientes,
            precio,
            precioOriginal,
            precioConfirmado,
            precioConflicto,
            preciosCandidatos,
            verificar,
            fuente,
            cita,
            orderable,
            foto,
            extras,
          }),
        ),
      }),
    });
    const salida = await respuesta.json().catch(() => ({}));
    if (progressive && !respuesta.ok && /La plantilla ha cambiado/.test(salida.error || '')) {
      const refreshed = await fetch('/mis-tiendas/nueva/importar/modo');
      if (refreshed.ok) masterTemplates = (await refreshed.json()).templates || {};
      salida.error = previewLabel(14);
      datos.confirmados = false;
      paso = 2;
      render();
    }
    if (!respuesta.ok || !/^\/tiendas\/[a-z0-9-]+$/.test(salida.location || ''))
      throw new Error(salida.error || 'No se pudo crear la tienda. El borrador sigue disponible.');
    try {
      const db = await conectarDB();
      const tx = db.transaction('tienda', 'readwrite');
      await new Promise((resolve) => {
        tx.oncomplete = tx.onabort = resolve;
        tx.objectStore('tienda').delete(claveBorrador);
      });
      db.close();
    } catch {}
    if (progressive) {
      clearTimeout(editTimer);
      clearTimeout(captureTimer);
      serverDraft = null;
      capturaLocal(null);
      clearTimeout(captureTimer);
      selectedTemplate = null;
      await saveServerDraft().catch(() => {});
    } else capturaLocal(null);
    // The creation API retains its management URL for older callers. The
    // interactive progressive flow now opens the real customer catalogue.
    location.assign(salida.location.replace(/^\/tiendas\//, '/comprar/'));
  } catch (error) {
    mensaje(error.message || 'No se pudo crear la tienda.', true);
  } finally {
    $('siguiente').disabled = false;
  }
};

fetch('/mis-tiendas/nueva/importar/modo')
  .then(async (response) => {
    if (!response.ok) throw new Error('Vuelve a iniciar sesión.');
    const value = await response.json();
    masterTemplates = value.templates || {};
    claveBorrador = value.draftKey;
    return [
      { status: 'fulfilled', value },
      await persistir().then(
        (value) => ({ status: 'fulfilled', value }),
        () => ({ status: 'rejected' }),
      ),
    ];
  })
  .then(([config, anterior]) => {
    if (config.status === 'fulfilled') {
      modo = config.value.modo;
      webDisponible = config.value.web === true;
      webRenderDisponible = config.value.webRender === true;
      webImageDisponible = config.value.webImage === true;
      webProductImageDisponible = config.value.webProductImage === true;
    }
    $('modo').textContent = v2(
      'OCR en tu navegador · fotos y PDF. No se envían archivos a un servicio externo.',
    );
    $('ejemplo').hidden = modo !== 'local';
    if (anterior.status === 'fulfilled' && anterior.value) {
      guardado = anterior.value;
      $('reanudar').hidden = false;
    }
    void mostrarRecuperacion().catch(() => {});
    if (asistente) {
      const captura = capturaLocal();
      if (captura?.web && guardado?.webBase) borradorWeb = structuredClone(guardado.webBase);
      asistente.hidratar(captura);
      // Query parameters indicate a requested preference, not permission to overwrite a draft.
      const query = new URL(location.href).searchParams;
      const requested = query.getAll('plantilla');
      if (serverReady) templateLinkLoading = false;
      if (requested.length && serverReady) {
        if (requested.length !== 1 || !templateRecord(masterTemplates, requested[0])) {
          unavailableTemplate = true;
        } else if (requested[0] !== selectedTemplate) {
          // A GET, including an externally shared link, only proposes a template.
          pendingTemplate = requested[0];
        }
        // Reloads and pasted URLs cannot silently reapply a declined choice.
        const cleanUrl = new URL(location.href);
        cleanUrl.searchParams.delete('plantilla');
        history.replaceState(history.state, '', cleanUrl.href);
      }
      asistente.actualizar();
    }
  })
  .catch(() => mensaje('Vuelve a iniciar sesión para abrir tu borrador.', true));
$('ejemplo').onclick = async () => {
  try {
    const respuesta = await fetch('/mis-tiendas/nueva/importar/ejemplo');
    if (!respuesta.ok) throw new Error('Ejemplo no disponible.');
    $('carga').elements.texto.value = await respuesta.text();
    $('carga').requestSubmit();
  } catch {
    mensaje('El ejemplo no está disponible.', true);
  }
};

{
  asistente = iniciarAsistente({
    form: $('carga'),
    archivo,
    browserOCR: () => true,
    mostrar,
    manual: () => {
      // Changing the way data is entered must not discard an active catalogue.
      if (datos && !datos.publicada) asistente.entradaManual(datos);
      else activar(borradorWeb || combinar([]), true);
    },
    editar: (n) => {
      paso = n;
      render();
      saveDebounced();
    },
    persistir: async (b, editorTarget) => {
      guardado = await persistir(structuredClone(b), editorTarget);
    },
    obtieneGuardado: () => guardado,
    reanudar: () => {
      datos = structuredClone(guardado);
      borradorWeb = datos.webBase ? structuredClone(datos.webBase) : undefined;
      idPublicacion = guardado.idPublicacion || crypto.randomUUID();
      if (!asistente.reanudarRevision(datos)) $('volver-borrador').click();
    },
    aviso: mensaje,
    guardarCaptura: capturaLocal,
    opcionesPlantilla: (language, type) => templateOptions(masterTemplates, language, type),
    miniaturaPlantilla: (type, language, selected, draft) =>
      templateMiniature(type, language, selected, draft),
    plantillaElegida: () => selectedTemplate,
    plantillaPendiente: () => pendingTemplate,
    plantillaCargando: () => templateLinkLoading,
    plantillaNoDisponible: () => unavailableTemplate,
    elegirPlantilla: setTemplateChoice,
    descartarPlantilla: () => {
      pendingTemplate = null;
      unavailableTemplate = false;
    },
    guardarCapturaAhora: () => {
      clearTimeout(captureTimer);
      return saveServerDraft();
    },
    tieneWeb: () => Boolean(borradorWeb),
    webDisponible: () => webDisponible,
    webRenderDisponible: () => webRenderDisponible,
    analizarWeb: async (url, complemento = false, renderAuth = undefined) => {
      const rendering = typeof renderAuth === 'string';
      const respuesta = await fetch(
        '/mis-tiendas/nueva/importar/' + (rendering ? 'web-render' : 'web'),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url,
            confirmed: true,
            ...(rendering ? { authorization: renderAuth } : {}),
          }),
        },
      );
      const borrador = await respuesta.json().catch(() => ({}));
      if (!respuesta.ok)
        throw Object.assign(new Error('Web import failed'), {
          code:
            borrador.errorCode ||
            (rendering ? 'web-render-network' : undefined) ||
            (respuesta.status === 401 || respuesta.status === 403
              ? 'web-connector'
              : respuesta.status === 429
                ? 'web-busy'
                : 'web-network'),
          retryAt: borrador.retryAt,
        });
      if ((complemento || rendering) && borradorWeb && datos) {
        // A provider menu is a supplementary catalogue, not the identity or branding of the shop.
        const soloCarta = {
          ...combinar([]),
          productos: borrador.productos,
          dudas: borrador.dudas.filter((d) => typeof d === 'string'),
        };
        const baseAnterior = borradorWeb;
        const meta = {
          webSource: baseAnterior.webSource,
          webIdentity: baseAnterior.webIdentity,
          webImageAuth: baseAnterior.webImageAuth,
          webMenuLinks: rendering ? baseAnterior.webMenuLinks : [],
          webMenuSource: rendering ? baseAnterior.webMenuSource : borrador.webSource,
          webRenderAuth: rendering ? undefined : borrador.webRenderAuth,
          webRenderSource: rendering ? undefined : borrador.webRenderSource,
          webRenderedSource: rendering ? url : undefined,
          webMenuPdfs: [
            ...new Set([...(baseAnterior.webMenuPdfs ?? []), ...(borrador.webMenuPdfs ?? [])]),
          ].slice(0, 8),
          webPages: [
            ...new Set([...(baseAnterior.webPages ?? []), ...(borrador.webPages ?? [])]),
          ].slice(0, 8),
          webWarnings: [...(baseAnterior.webWarnings ?? []), ...(borrador.webWarnings ?? [])].slice(
            0,
            6,
          ),
          webLimited: Boolean(baseAnterior.webLimited || borrador.webLimited),
          webEvidence: baseAnterior.webEvidence,
        };
        const baseCombinada = combinar([baseAnterior, soloCarta]);
        borradorWeb = {
          ...baseCombinada,
          ...meta,
          webCatalogStatus: baseCombinada.productos.length ? 'ready' : borrador.webCatalogStatus,
        };
        const actual = combinar([datos, soloCarta]);
        datos = {
          ...datos,
          ...actual,
          ...meta,
          webCatalogStatus: actual.productos.length ? 'ready' : borrador.webCatalogStatus,
          webBase: structuredClone(borradorWeb),
          confirmados: false,
          publicada: false,
        };
        paso = 0;
        asistente.resumen(datos);
      } else {
        borradorWeb = structuredClone(borrador);
        activar(borrador);
      }
      try {
        guardado = await persistir(structuredClone(datos));
      } catch {}
    },
  });
  asistente.iniciar();
}

if (progressive)
  new MutationObserver(() => {
    const previous = document.querySelector('.vista.progressive-preview');
    if (previous && datos) previous.replaceWith(progressivePreview());
    const label = document.querySelector('.preview-template-choice');
    if (label && datos) label.textContent = categoryTemplateText();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
