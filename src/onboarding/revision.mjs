import { centimos, clave, estadosAlta, categoriaAlta, precioAlta } from './catalogo.mjs';
import { parseReviewedHourStrings } from '../domain/hours-range.ts';
import { helpTooltip, helpLabel } from './help-tooltip.mjs';
import { reviewThumbnail } from './review-thumbnail.mjs';

export const pasosRevision = [
  'category',
  'orderMode',
  'nombre',
  'direccion',
  'horario',
  'productos',
];
const traducciones = {
  es: [
    '¿Es correcto el nombre del comercio?',
    '¿Es correcta la dirección?',
    'Nombre del comercio',
    'Dirección del comercio',
    'Sí, es correcto',
    'Corregir',
    'Guardar y continuar',
    'Configurar más tarde',
    'Confirma el horario de apertura',
    'Horario encontrado (pendiente si no lo confirmas)',
    'Editar horario',
    'Revisar productos y precios',
    'Nombre',
    'Categoría',
    'Precio (€)',
    'Evidencia de la fuente',
    'Precio o nombre pendiente',
    'Posible duplicado',
    'Por revisar',
    'Confirmar precios válidos',
    'Añadir producto',
    'Editar detalles de productos',
    'Quitar',
    'No hay productos aún. Puedes añadirlos o ver el borrador.',
    'Puedes crear la tienda sin productos. Si falta un precio, se guardará a 0 € provisional y no se podrá vender hasta indicarlo.',
    'Lunes',
    'Martes',
    'Miércoles',
    'Jueves',
    'Viernes',
    'Sábado',
    'Domingo',
    'Guardar borrador',
    'Borrador guardado',
    'No se pudo guardar el borrador',
    'Sin datos',
  ],
  ca: [
    'És correcte el nom del comerç?',
    'És correcta l’adreça?',
    'Nom del comerç',
    'Adreça del comerç',
    'Sí, és correcte',
    'Corregir',
    'Desar i continuar',
    'Configurar més tard',
    'Confirma l’horari d’obertura',
    'Horari trobat (pendent si no el confirmes)',
    'Editar horari',
    'Revisar productes i preus',
    'Nom',
    'Categoria',
    'Preu (€)',
    'Evidència de la font',
    'Preu o nom pendent',
    'Possible duplicat',
    'Per revisar',
    'Confirmar preus vàlids',
    'Afegir producte',
    'Editar detalls dels productes',
    'Quitar',
    'Encara no hi ha productes. Pots afegir-ne o veure l’esborrany.',
    'Pots crear la botiga sense productes. Si falta un preu, es desarà a 0 € provisional i no es podrà vendre fins que l’indiquis.',
    'Dilluns',
    'Dimarts',
    'Dimecres',
    'Dijous',
    'Divendres',
    'Dissabte',
    'Diumenge',
    'Desar esborrany',
    'Esborrany desat',
    'No s’ha pogut desar',
    'Sense dades',
  ],
  en: [
    'Is the business name correct?',
    'Is the address correct?',
    'Business name',
    'Business address',
    'Yes, correct',
    'Correct it',
    'Save and continue',
    'Set up later',
    'Confirm opening hours',
    'Hours found (pending if not confirmed)',
    'Edit hours',
    'Review products and prices',
    'Name',
    'Category',
    'Price (€)',
    'Source evidence',
    'Price or name missing',
    'Possible duplicate',
    'Needs review',
    'Confirm valid prices',
    'Add product',
    'Edit product details',
    'Remove',
    'No products yet. Add them or see your draft.',
    'You can create a store without products. Missing prices become provisional €0 prices; those items cannot be sold until priced.',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
    'Sunday',
    'Save draft',
    'Draft saved',
    'Could not save draft',
    'No data',
  ],
  fr: [
    'Le nom du commerce est-il correct ?',
    'L’adresse est-elle correcte ?',
    'Nom du commerce',
    'Adresse du commerce',
    'Oui, correct',
    'Corriger',
    'Enregistrer et continuer',
    'Configurer plus tard',
    'Confirmez les horaires',
    'Horaires trouvés (en attente de confirmation)',
    'Modifier les horaires',
    'Vérifier produits et prix',
    'Nom',
    'Catégorie',
    'Prix (€)',
    'Source',
    'Prix ou nom manquant',
    'Doublon possible',
    'À vérifier',
    'Confirmer les prix valides',
    'Ajouter un produit',
    'Modifier les détails',
    'Supprimer',
    'Aucun produit. Ajoutez-en ou consultez le brouillon.',
    'Vous pouvez créer une boutique sans produits. Les prix manquants restent à 0 € provisoires et ces produits ne peuvent pas être vendus.',
    'Lundi',
    'Mardi',
    'Mercredi',
    'Jeudi',
    'Vendredi',
    'Samedi',
    'Dimanche',
    'Enregistrer le brouillon',
    'Brouillon enregistré',
    'Échec de l’enregistrement',
    'Aucune donnée',
  ],
  de: [
    'Ist der Geschäftsname richtig?',
    'Ist die Adresse richtig?',
    'Geschäftsname',
    'Geschäftsadresse',
    'Ja, richtig',
    'Korrigieren',
    'Speichern und weiter',
    'Später einrichten',
    'Öffnungszeiten bestätigen',
    'Gefundene Zeiten (unbestätigt, falls übersprungen)',
    'Öffnungszeiten bearbeiten',
    'Produkte und Preise prüfen',
    'Name',
    'Kategorie',
    'Preis (€)',
    'Quellennachweis',
    'Preis oder Name fehlt',
    'Mögliches Duplikat',
    'Zu prüfen',
    'Gültige Preise bestätigen',
    'Produkt hinzufügen',
    'Produktdetails bearbeiten',
    'Entfernen',
    'Noch keine Produkte. Hinzufügen oder Entwurf ansehen.',
    'Sie können einen Shop ohne Produkte erstellen. Fehlende Preise werden vorläufig mit 0 € gespeichert; ein Verkauf ist erst mit einem Preis möglich.',
    'Montag',
    'Dienstag',
    'Mittwoch',
    'Donnerstag',
    'Freitag',
    'Samstag',
    'Sonntag',
    'Entwurf speichern',
    'Entwurf gespeichert',
    'Entwurf konnte nicht gespeichert werden',
    'Keine Daten',
  ],
  nl: [
    'Klopt de bedrijfsnaam?',
    'Klopt het adres?',
    'Bedrijfsnaam',
    'Bedrijfsadres',
    'Ja, correct',
    'Corrigeren',
    'Opslaan en doorgaan',
    'Later instellen',
    'Bevestig de openingstijden',
    'Gevonden openingstijden (nog te bevestigen)',
    'Openingstijden wijzigen',
    'Producten en prijzen controleren',
    'Naam',
    'Categorie',
    'Prijs (€)',
    'Bronvermelding',
    'Prijs of naam ontbreekt',
    'Mogelijk duplicaat',
    'Te controleren',
    'Geldige prijzen bevestigen',
    'Product toevoegen',
    'Productdetails bewerken',
    'Verwijderen',
    'Nog geen producten. Voeg ze toe of bekijk het concept.',
    'Je kunt een winkel zonder producten maken. Ontbrekende prijzen blijven voorlopig € 0; verkoop is pas mogelijk met een prijs.',
    'Maandag',
    'Dinsdag',
    'Woensdag',
    'Donderdag',
    'Vrijdag',
    'Zaterdag',
    'Zondag',
    'Concept opslaan',
    'Concept opgeslagen',
    'Concept kon niet worden opgeslagen',
    'Geen gegevens',
  ],
};
const nodo = (tag, text, cls) => {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  if (cls) e.className = cls;
  return e;
};
const boton = (text, accion, cls) => {
  const b = nodo('button', text, cls);
  b.type = 'button';
  b.onclick = accion;
  return b;
};
export function incidenciasProductos(productos) {
  const conteo = new Map();
  for (const p of productos) {
    const id = clave(p.categoria) + '|' + clave(p.nombre);
    conteo.set(id, (conteo.get(id) || 0) + 1);
  }
  return productos.map((p) => {
    const id = clave(p.categoria) + '|' + clave(p.nombre);
    return {
      sinPrecio: !clave(p.nombre) || centimos(p.precio) === null,
      duplicado: !!clave(p.nombre) && conteo.get(id) > 1,
      revisar: !!p.verificar || !!p.precioConflicto,
    };
  });
}
export function renderRevision({
  estado,
  borrador,
  idioma,
  heading,
  area,
  acciones,
  ir,
  guardar,
  cambiar,
  finalizar,
  detalles,
  atras,
  preview,
  aviso,
}) {
  const t = (i) => traducciones[idioma][i];
  const addHelp = (id, text) => {
    let titleRow = heading.parentElement;
    if (!titleRow.classList.contains('review-heading')) {
      titleRow = nodo('div', '', 'review-heading');
      heading.before(titleRow);
      titleRow.append(heading);
    }
    titleRow.querySelector('.review-help')?.remove();
    titleRow.append(helpTooltip(id, text, helpLabel(idioma)));
  };
  const desc =
    {
      es: 'Descripci\u00f3n',
      ca: 'Descripci\u00f3',
      en: 'Description',
      fr: 'Description',
      de: 'Beschreibung',
      nl: 'Beschrijving',
    }[idioma] || 'Description';
  const guardarAhora = () =>
    guardar()
      .then(() => aviso(t(33)))
      .catch(() => aviso(t(34), true));
  const guardarBoton = () => boton(t(32), guardarAhora, 'revision-name-save');
  const atrasBoton = () => boton(atras.text, atras.fn, 'revision-name-back');
  const mostrarFuentes = (campo) => {
    const entradas = borrador.webEvidence?.[campo];
    if (!Array.isArray(entradas) || !entradas.length) return;
    const d = nodo('details');
    d.append(nodo('summary', t(15)));
    const list = nodo('ul');
    for (const entry of entradas.slice(0, 28))
      if (typeof entry.url === 'string' && typeof entry.value === 'string')
        list.append(
          nodo(
            'li',
            (campo === 'horario' && Number.isInteger(entry.day) && entry.day >= 0 && entry.day < 7
              ? t(25 + entry.day) + ': '
              : '') +
              entry.value +
              ' - ' +
              entry.url,
          ),
        );
    d.append(list);
    area.append(d);
  };
  const revisarCampo = (campo, pregunta, etiqueta, siguiente) => {
    const nombre = campo === 'nombre';
    const footer = () => [atrasBoton(), guardarBoton()];
    heading.textContent = t(pregunta);
    if (campo === 'direccion')
      addHelp(
        'review-address-help',
        {
          es: 'Revisa la dirección encontrada o escríbela. Puedes configurarla más tarde.',
          ca: 'Revisa l’adreça trobada o escriu-la. Pots configurar-la més tard.',
          en: 'Check the address we found or enter it. You can set it later.',
          fr: 'Vérifiez l’adresse trouvée ou saisissez-la. Vous pouvez la définir plus tard.',
          de: 'Prüfen oder ergänzen Sie die Adresse. Sie können sie später einstellen.',
          nl: 'Controleer het gevonden adres of vul het in. Je kunt dit later instellen.',
        }[idioma],
      );
    mostrarFuentes(campo);
    const contenido = nodo('div', '', 'revision-campo');
    area.append(contenido);
    const addressStatus = campo === 'direccion' ? nodo('p', '', 'revision-address-status') : null;
    const updateAddress = () => {
      if (!addressStatus) return;
      const present = Boolean(borrador.tienda.direccion?.trim());
      const texts = {
        es: ['Dirección pendiente', 'Dirección pendiente de verificar'],
        ca: ['Adreça pendent', 'Adreça pendent de verificar'],
        en: ['Address pending', 'Address not yet verified'],
        fr: ['Adresse en attente', 'Adresse à vérifier'],
        de: ['Adresse ausstehend', 'Adresse noch nicht geprüft'],
        nl: ['Adres ontbreekt', 'Adres nog niet geverifieerd'],
      }[idioma];
      addressStatus.textContent = texts[present ? 1 : 0];
    };
    if (addressStatus) {
      addressStatus.setAttribute('role', 'status');
      updateAddress();
      area.append(addressStatus);
    }
    const mostrarEdicion = () => {
      contenido.replaceChildren();
      const label = nodo('label', t(etiqueta));
      const input = nodo('input');
      input.type = 'text';
      input.maxLength = campo === 'nombre' ? 80 : 240;
      input.required = campo === 'nombre';
      input.value = borrador.tienda[campo] || '';
      input.setAttribute('aria-label', t(etiqueta));
      input.oninput = () => {
        input.removeAttribute('aria-invalid');
        input.removeAttribute('aria-describedby');
        contenido.querySelector('[data-name-error]')?.remove();
        borrador.tienda[campo] = input.value;
        updateAddress();
        borrador.confirmados = false;
        cambiar();
      };
      label.append(input);
      contenido.append(label);
      input.focus({ preventScroll: true });
      acciones.replaceChildren(
        boton(
          t(6),
          () => {
            if (campo === 'nombre' && !input.value.trim()) {
              const error = nodo(
                'p',
                {
                  es: 'Indica el nombre del comercio.',
                  ca: 'Indica el nom del comerç.',
                  en: 'Enter the business name.',
                  fr: 'Saisissez le nom du commerce.',
                  de: 'Geben Sie den Namen des Geschäfts ein.',
                  nl: 'Vul de bedrijfsnaam in.',
                }[idioma],
                'error',
              );
              error.id = 'review-name-error';
              error.dataset.nameError = '1';
              error.hidden = true;
              contenido.querySelector('[data-name-error]')?.remove();
              input.after(error);
              input.setAttribute('aria-invalid', 'true');
              input.setAttribute('aria-describedby', error.id);
              input.focus({ preventScroll: true });
              aviso(error.textContent, true);
              return;
            }
            ir(siguiente);
          },
          nombre ? 'revision-name-primary revision-name-wide' : 'revision-name-primary',
        ),
        ...(campo !== 'nombre' ? [boton(t(7), () => ir(siguiente), 'secundario')] : []),
        ...footer(),
      );
    };
    if (
      borrador.tienda[campo]?.trim() &&
      (campo !== 'nombre' || borrador.tienda[campo].trim().length <= 80)
    ) {
      contenido.append(nodo('p', borrador.tienda[campo], 'revision-valor'));
      acciones.append(
        boton(t(4), () => ir(siguiente), 'revision-name-primary'),
        boton(t(5), mostrarEdicion, 'revision-name-edit'),
        ...footer(),
      );
    } else mostrarEdicion();
  };
  if (estado === 'nombre') {
    revisarCampo('nombre', 0, 2, 'direccion');
    return;
  }
  if (estado === 'direccion') {
    revisarCampo('direccion', 1, 3, 'horario');
    return;
  }
  if (estado === 'horario') {
    heading.textContent = t(8);
    mostrarFuentes('horario');
    const contenido = nodo('div', '', 'revision-campo');
    area.append(contenido);
    addHelp('review-hours-help', t(9));
    const hoursHelp = {
      es: 'Si el cierre es anterior a la apertura, termina el día siguiente. Usa horas distintas y evita solapamientos; también puedes configurar el horario más tarde.',
      ca: 'Si el tancament és anterior a l’obertura, acaba l’endemà. Usa hores diferents i evita solapaments; també pots configurar l’horari més tard.',
      en: 'If closing is earlier than opening, the interval ends the next day. Use different times without overlaps, or set hours up later.',
      fr: 'Une fermeture antérieure à l’ouverture se termine le lendemain. Utilisez des heures distinctes sans chevauchement, ou configurez les horaires plus tard.',
      de: 'Eine frühere Schließzeit als Öffnungszeit endet am Folgetag. Nutze unterschiedliche Zeiten ohne Überschneidungen oder richte die Zeiten später ein.',
      nl: 'Een sluitingstijd vóór de opening eindigt de volgende dag. Gebruik verschillende tijden zonder overlap, of stel openingstijden later in.',
    }[idioma];
    const confirmarHoras = () => {
      const parsed = parseReviewedHourStrings(borrador.horario);
      if (!parsed.ok) {
        borrador.horarioRevision = 'pendiente';
        editar();
        const field = contenido.querySelectorAll('input')[parsed.day];
        field?.setAttribute('aria-invalid', 'true');
        field?.focus();
        aviso(t(25 + parsed.day) + ': ' + hoursHelp, true);
        return;
      }
      borrador.horarioRevision = 'confirmado';
      ir('productos');
    };
    const editar = () => {
      contenido.replaceChildren();
      addHelp('review-hours-help', hoursHelp);
      const campos = nodo('div', '', 'revision-hours-fields');
      contenido.append(campos);
      for (let i = 0; i < 7; i++) {
        const label = nodo('label', t(25 + i));
        const input = nodo('input');
        input.value = borrador.horario[i] || '';
        input.maxLength = 80;
        input.placeholder = '10:00-14:00, 20:00-02:00';
        input.oninput = () => {
          input.removeAttribute('aria-invalid');
          borrador.horario[i] = input.value;
          borrador.horarioRevision = 'pendiente';
          borrador.confirmados = false;
          cambiar();
        };
        label.append(input);
        campos.append(label);
      }
      acciones.replaceChildren(
        boton(t(6), confirmarHoras, 'revision-name-primary'),
        boton(
          t(7),
          () => {
            borrador.horarioRevision = 'pendiente';
            ir('productos');
          },
          'secundario',
        ),
        atrasBoton(),
        guardarBoton(),
      );
    };
    const lista = nodo('dl', '', 'revision-horario');
    for (let i = 0; i < 7; i++) {
      const day = nodo('div', '', 'revision-day');
      day.append(nodo('dt', t(25 + i)), nodo('dd', borrador.horario[i] || t(35)));
      lista.append(day);
    }
    contenido.append(lista);
    acciones.append(
      boton(t(4), confirmarHoras, 'revision-name-primary'),
      boton(t(10), editar, 'secundario'),
      boton(
        t(7),
        () => {
          borrador.horarioRevision = 'pendiente';
          ir('productos');
        },
        'secundario',
      ),
      atrasBoton(),
      guardarBoton(),
    );
    return;
  }
  if (estado === 'productos') {
    heading.textContent = borrador.manualEntry
      ? {
          es: 'Añade tus productos',
          ca: 'Afegeix els teus productes',
          en: 'Add your products',
          fr: 'Ajoutez vos produits',
          de: 'Produkte hinzufügen',
          nl: 'Voeg je producten toe',
        }[idioma]
      : t(11);
    addHelp('review-products-help', t(24));
    const labels = {
      es: [
        'Todos',
        'Pendientes',
        'Confirmados',
        'Ir al primer pendiente',
        'Confirmar precio',
        'Precio contradictorio',
      ],
      ca: [
        'Tots',
        'Pendents',
        'Confirmats',
        'Ves al primer pendent',
        'Confirma el preu',
        'Preu contradictori',
      ],
      en: [
        'All',
        'Pending',
        'Confirmed',
        'Go to first pending',
        'Confirm price',
        'Conflicting price',
      ],
      fr: [
        'Tous',
        'À vérifier',
        'Confirmés',
        'Premier à vérifier',
        'Confirmer le prix',
        'Prix contradictoire',
      ],
      de: [
        'Alle',
        'Offen',
        'Bestätigt',
        'Zum ersten offenen',
        'Preis bestätigen',
        'Widersprüchlicher Preis',
      ],
      nl: [
        'Alle',
        'Openstaand',
        'Bevestigd',
        'Naar eerste openstaand',
        'Prijs bevestigen',
        'Tegenstrijdige prijs',
      ],
    }[idioma];
    let filter = 0;
    const tools = nodo('div', '', 'revision-filters');
    const status = nodo('p', '', 'revision-product-status');
    status.setAttribute('role', 'status');
    status.tabIndex = -1;
    area.append(tools, status);
    const contenido = nodo('div', '', 'revision-tabla-wrap');
    area.append(contenido);
    const expanded = new Map();
    const filas = () => {
      for (const detail of contenido.querySelectorAll('details[data-review-category]'))
        expanded.set(detail.dataset.reviewCategory, detail.open);
      contenido.replaceChildren();
      if (!borrador.productos.length) {
        status.textContent = labels[2] + ': 0 · ' + labels[1] + ': 0';
        contenido.append(nodo('p', t(23), 'ayuda'));
        return;
      }
      const badges = [];
      const valid = estadosAlta(borrador.productos);
      const groups = new Map();
      const noCategory = {
        es: 'Sin categoría',
        ca: 'Sense categoria',
        en: 'Uncategorised',
        fr: 'Sans catégorie',
        de: 'Ohne Kategorie',
        nl: 'Zonder categorie',
      }[idioma];
      const categoryKey = (p) => clave(categoriaAlta(p));
      for (const [i, p] of borrador.productos.entries()) {
        if ((filter === 1 && !valid[i].needsReview) || (filter === 2 && valid[i].needsReview))
          continue;
        const key = categoryKey(p);
        if (!groups.has(key))
          groups.set(key, { name: p.categoria?.trim() || noCategory, indexes: [] });
        groups.get(key).indexes.push(i);
      }
      const bodies = new Map();
      for (const [key, group] of groups) {
        const table = nodo('table', '', 'revision-tabla');
        const thead = nodo('thead');
        const tr = nodo('tr');
        for (const title of [t(12), t(14), t(13), desc]) tr.append(nodo('th', title));
        thead.append(tr);
        const body = nodo('tbody');
        table.append(thead, body);
        bodies.set(key, body);
        if (groups.size > 1) {
          const section = nodo('details', '', 'revision-category');
          section.dataset.reviewCategory = key;
          section.open = expanded.get(key) ?? true;
          section.append(nodo('summary', group.name + ' · ' + group.indexes.length), table);
          contenido.append(section);
        } else contenido.append(table);
      }
      const actualizar = () => {
        const estados = incidenciasProductos(borrador.productos);
        const now = estadosAlta(borrador.productos);
        const pricePending = {
          es: 'Precio pendiente (0 €)',
          ca: 'Preu pendent (0 €)',
          en: 'Price pending (€0)',
          fr: 'Prix à vérifier (0 €)',
          de: 'Preis offen (0 €)',
          nl: 'Prijs openstaand (€0)',
        }[idioma];
        const ready = {
          es: 'Válido',
          ca: 'Vàlid',
          en: 'Valid',
          fr: 'Valide',
          de: 'Gültig',
          nl: 'Geldig',
        }[idioma];
        badges.forEach((badge, i) => {
          const s = estados[i];
          if (!badge) return;
          const textos = [
            s.sinPrecio ? t(16) : '',
            s.duplicado ? t(17) : '',
            s.revisar && !borrador.productos[i].precioConfirmado ? t(18) : '',
          ].filter(Boolean);
          badge.textContent = !now[i].valid
            ? textos.join(' · ') || t(18)
            : now[i].pricePending
              ? pricePending
              : '✓ ' + ready;
          badge.classList.toggle('revisar', now[i].needsReview);
          badge.title = badge.textContent;
          badge.closest('tr').classList.toggle('revision-pending-row', now[i].needsReview);
        });
        const count = now.filter((p) => !p.needsReview).length;
        status.textContent =
          labels[2] + ': ' + count + ' · ' + labels[1] + ': ' + (now.length - count);
      };
      borrador.productos.forEach((p, i) => {
        if ((filter === 1 && !valid[i].needsReview) || (filter === 2 && valid[i].needsReview))
          return;
        const row = nodo('tr');
        for (const [campo, index, max] of [
          ['nombre', 12, 120],
          ['precio', 14, 32],
          ['categoria', 13, 100],
          ['descripcion', -1, 800],
        ]) {
          const td = nodo('td');
          const input = nodo(campo === 'descripcion' ? 'textarea' : 'input');
          if (campo === 'descripcion') input.rows = 1;
          else input.type = 'text';
          input.maxLength = max;
          input.value = campo === 'precio' && precioAlta(p) === 0 ? '0' : p[campo] || '';
          input.setAttribute('aria-label', (index === -1 ? desc : t(index)) + ' ' + (i + 1));
          input.dataset.productField = campo;
          input.dataset.productIndex = String(i);
          if (campo === 'precio') {
            input.inputMode = 'decimal';
          }
          input.oninput = () => {
            p[campo] = input.value;
            if (campo === 'precio') {
              p.precioConfirmado = centimos(input.value) !== null;
              p.verificar = !p.precioConfirmado;
            }
            borrador.confirmados = false;
            actualizar();
            cambiar();
          };
          if (campo === 'nombre') {
            const field = nodo('div', '', 'review-product-field');
            const thumbnail = reviewThumbnail(p);
            if (thumbnail) field.append(thumbnail);
            field.append(input);
            td.append(field);
          } else td.append(input);
          row.append(td);
          if (campo === 'descripcion') {
            const expandir = boton('...', () => {
              const dialog = nodo('dialog', '', 'revision-dialog');
              const label = nodo('label', desc);
              const texto = nodo('textarea');
              texto.rows = 5;
              texto.maxLength = 800;
              texto.value = p.descripcion || '';
              label.append(texto);
              dialog.append(label);
              const evidencia = nodo('p', t(15));
              dialog.append(
                evidencia,
                ...[p.precioOriginal, p.cita, p.fuente].filter(Boolean).map((d) => nodo('p', d)),
              );
              dialog.append(
                boton(t(6), () => {
                  input.value = texto.value;
                  input.dispatchEvent(new Event('input'));
                  dialog.close();
                }),
                boton(
                  {
                    es: 'Cancelar',
                    ca: 'Cancel·lar',
                    en: 'Cancel',
                    fr: 'Annuler',
                    de: 'Abbrechen',
                    nl: 'Annuleren',
                  }[idioma] || 'Cancel',
                  () => dialog.close(),
                  'secundario',
                ),
              );
              dialog.addEventListener(
                'close',
                () => {
                  dialog.remove();
                  expandir.focus();
                },
                { once: true },
              );
              area.append(dialog);
              dialog.showModal();
            });
            expandir.setAttribute('aria-label', desc + ' / ' + t(15) + ' ' + (i + 1));
            td.append(expandir);
          }
        }
        const nombre = row.firstElementChild;
        const herramientas = nodo('div', '', 'revision-fila-herramientas');
        const badge = nodo('span');
        badges[i] = badge;
        const b = boton(
          '×',
          () => {
            borrador.productos.splice(i, 1);
            borrador.confirmados = false;
            cambiar();
            filas();
          },
          'quitar',
        );
        b.setAttribute('aria-label', t(22) + ' ' + (i + 1));
        herramientas.append(badge);
        if (p.precioConflicto && p.preciosCandidatos?.length) {
          const evidencia = nodo('details');
          evidencia.append(nodo('summary', labels[5]));
          for (const candidate of p.preciosCandidatos) {
            evidencia.append(
              nodo('p', (candidate.original || candidate.precio) + ' · ' + candidate.fuente),
            );
            if (
              centimos(candidate.precio) !== null &&
              (!candidate.original || /€|EUR/i.test(candidate.original))
            )
              evidencia.append(
                boton(
                  candidate.precio,
                  () => {
                    p.precio = candidate.precio;
                    p.precioConfirmado = true;
                    p.verificar = false;
                    cambiar();
                    filas();
                  },
                  'secundario',
                ),
              );
          }
          herramientas.append(evidencia);
        }
        if (p.webFotoUrl && p.webFoto?.productId && !p.foto)
          herramientas.append(
            nodo(
              'small',
              {
                es: 'Foto web disponible en detalles',
                ca: 'Foto web disponible als detalls',
                en: 'Website photo in details',
                fr: 'Photo web dans les details',
                de: 'Webfoto in den Details',
                nl: 'Webfoto in details',
              }[idioma] || 'Foto web disponible en detalles',
              'ayuda',
            ),
          );
        herramientas.append(b);
        nombre.append(herramientas);
        bodies.get(categoryKey(p)).append(row);
      });
      actualizar();
    };
    for (let i = 0; i < 3; i++)
      tools.append(
        boton(
          labels[i],
          () => {
            filter = i;
            filas();
            [...tools.children]
              .slice(0, 3)
              .forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
          },
          'secundario',
        ),
      );
    tools.firstElementChild.setAttribute('aria-pressed', 'true');
    tools.append(
      boton(
        labels[3],
        () => {
          filter = 1;
          [...tools.children]
            .slice(0, 3)
            .forEach((b, j) => b.setAttribute('aria-pressed', String(j === 1)));
          filas();
          const index = estadosAlta(borrador.productos).findIndex((p) => p.needsReview);
          const p = borrador.productos[index];
          if (!p) {
            status.focus();
            return;
          }
          const field = !p?.nombre ? 'nombre' : 'precio';
          const target = contenido.querySelector(
            '[data-product-index="' + index + '"][data-product-field="' + field + '"]',
          );
          const group = target?.closest('details[data-review-category]');
          if (group) group.open = true;
          target?.focus();
        },
        'secundario revision-first-pending',
      ),
    );
    filas();
    acciones.append(
      boton(
        t(20),
        () => {
          borrador.productos.push({
            nombre: '',
            categoria: '',
            precio: '',
            descripcion: '',
            ingredientes: '',
            extras: [],
            verificar: true,
          });
          borrador.confirmados = false;
          cambiar();
          if (borrador.manualEntry) {
            filter = 0;
            [...tools.children]
              .slice(0, 3)
              .forEach((b, j) => b.setAttribute('aria-pressed', String(j === 0)));
          }
          filas();
          if (borrador.manualEntry) {
            const field = contenido.querySelector(
              '[data-product-index="' +
                (borrador.productos.length - 1) +
                '"][data-product-field="nombre"]',
            );
            const group = field?.closest('details[data-review-category]');
            if (group) group.open = true;
            field?.focus();
          }
        },
        'secundario',
      ),
      boton(t(21), detalles, 'secundario'),
      boton(preview, finalizar, 'revision-name-primary'),
      atrasBoton(),
      guardarBoton(),
    );
  }
}
