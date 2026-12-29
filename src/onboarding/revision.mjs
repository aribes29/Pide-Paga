import { centimos, clave } from './catalogo.mjs';

export const pasosRevision = ['category', 'nombre', 'direccion', 'horario', 'productos'];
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
    'Confirma los precios antes de publicar. Las alertas pendientes no se resuelven automáticamente.',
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
    'Confirma els preus abans de publicar. Els avisos no es resolen automàticament.',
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
    'Confirm prices before publishing. Pending warnings are not resolved automatically.',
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
    'Confirmez les prix avant publication. Les alertes ne sont pas résolues automatiquement.',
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
    'Preise vor Veröffentlichung bestätigen. Warnungen werden nicht automatisch behoben.',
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
    'Bevestig prijzen vóór publicatie. Waarschuwingen worden niet automatisch opgelost.',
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
      revisar: !!p.verificar,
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
  const guardarBoton = () => boton(t(32), guardarAhora, 'link');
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
    heading.textContent = t(pregunta);
    mostrarFuentes(campo);
    const contenido = nodo('div', '', 'revision-campo');
    area.append(contenido);
    const mostrarEdicion = () => {
      contenido.replaceChildren();
      const label = nodo('label', t(etiqueta));
      const input = nodo('input');
      input.type = 'text';
      input.maxLength = 240;
      input.value = borrador.tienda[campo] || '';
      input.setAttribute('aria-label', t(etiqueta));
      input.oninput = () => {
        borrador.tienda[campo] = input.value;
        borrador.confirmados = false;
        cambiar();
      };
      label.append(input);
      contenido.append(label);
      input.focus();
      acciones.replaceChildren(
        boton(t(6), () => ir(siguiente)),
        boton(t(7), () => ir(siguiente), 'secundario'),
        guardarBoton(),
        boton(atras.text, atras.fn, 'link'),
      );
    };
    if (borrador.tienda[campo]) {
      contenido.append(nodo('p', borrador.tienda[campo], 'revision-valor'));
      acciones.append(
        boton(t(4), () => ir(siguiente)),
        boton(t(5), mostrarEdicion, 'secundario'),
        guardarBoton(),
        boton(atras.text, atras.fn, 'link'),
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
    contenido.append(nodo('p', t(9), 'ayuda'));
    const editar = () => {
      contenido.replaceChildren();
      for (let i = 0; i < 7; i++) {
        const label = nodo('label', t(25 + i));
        const input = nodo('input');
        input.value = borrador.horario[i] || '';
        input.maxLength = 80;
        input.placeholder = '10:00-14:00, 17:00-20:00';
        input.oninput = () => {
          borrador.horario[i] = input.value;
          borrador.horarioRevision = 'pendiente';
          borrador.confirmados = false;
          cambiar();
        };
        label.append(input);
        contenido.append(label);
      }
      acciones.replaceChildren(
        boton(t(6), () => {
          borrador.horarioRevision = 'confirmado';
          ir('productos');
        }),
        boton(
          t(7),
          () => {
            borrador.horarioRevision = 'pendiente';
            ir('productos');
          },
          'secundario',
        ),
        guardarBoton(),
        boton(atras.text, atras.fn, 'link'),
      );
    };
    const lista = nodo('dl', '', 'revision-horario');
    for (let i = 0; i < 7; i++) {
      lista.append(nodo('dt', t(25 + i)), nodo('dd', borrador.horario[i] || t(35)));
    }
    contenido.append(lista);
    acciones.append(
      boton(t(4), () => {
        borrador.horarioRevision = 'confirmado';
        ir('productos');
      }),
      boton(t(10), editar, 'secundario'),
      boton(
        t(7),
        () => {
          borrador.horarioRevision = 'pendiente';
          ir('productos');
        },
        'secundario',
      ),
      guardarBoton(),
      boton(atras.text, atras.fn, 'link'),
    );
    return;
  }
  if (estado === 'productos') {
    heading.textContent = t(11);
    area.append(nodo('p', t(24), 'ayuda'));
    const contenido = nodo('div', '', 'revision-tabla-wrap');
    area.append(contenido);
    const filas = () => {
      contenido.replaceChildren();
      if (!borrador.productos.length) {
        contenido.append(nodo('p', t(23), 'ayuda'));
        return;
      }
      const table = nodo('table', '', 'revision-tabla');
      const thead = nodo('thead');
      const tr = nodo('tr');
      for (const title of [t(12), t(14), t(13), desc]) tr.append(nodo('th', title));
      thead.append(tr);
      table.append(thead);
      const body = nodo('tbody');
      const badges = [];
      const actualizar = () => {
        const estados = incidenciasProductos(borrador.productos);
        badges.forEach((badge, i) => {
          const s = estados[i];
          const textos = [
            s.sinPrecio ? t(16) : '',
            s.duplicado ? t(17) : '',
            s.revisar ? t(18) : '',
          ].filter(Boolean);
          const precioConfirmado =
            borrador.productos[i].precioConfirmado && !s.sinPrecio && !s.duplicado;
          badge.textContent =
            [...textos, precioConfirmado ? '\u2713 ' + t(14) : '']
              .filter(Boolean)
              .join(' \u00b7 ') || t(18);
          badge.classList.toggle('revisar', textos.length > 0);
          badge.title = badge.textContent;
        });
      };
      borrador.productos.forEach((p, i) => {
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
          input.value = p[campo] || '';
          input.setAttribute('aria-label', (index === -1 ? desc : t(index)) + ' ' + (i + 1));
          if (campo === 'precio') input.inputMode = 'decimal';
          input.oninput = () => {
            p[campo] = input.value;
            p.verificar = true;
            if (campo !== 'descripcion') p.precioConfirmado = false;
            borrador.confirmados = false;
            actualizar();
            cambiar();
          };
          td.append(input);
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
        badges.push(badge);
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
        body.append(row);
      });
      table.append(body);
      contenido.append(table);
      actualizar();
    };
    filas();
    acciones.append(
      boton(
        t(19),
        () => {
          const estados = incidenciasProductos(borrador.productos);
          borrador.productos.forEach((p, i) => {
            p.precioConfirmado = !estados[i].sinPrecio && !estados[i].duplicado;
          });
          borrador.confirmados = false;
          cambiar();
          filas();
        },
        'secundario',
      ),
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
          filas();
        },
        'secundario',
      ),
      boton(t(21), detalles, 'link'),
      boton(preview, finalizar),
      guardarBoton(),
      boton(atras.text, atras.fn, 'link'),
    );
  }
}
