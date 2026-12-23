import {
  clave,
  centimos,
  tipos,
  plantillas,
  plantillaPara,
  dias,
  ajustesComunes,
  validarPublicacion,
  combinar,
} from './catalogo.mjs';
import { iniciarAsistente } from './asistente.mjs';
import { extraerFotos, sugerenciasParaFoto } from './fotos-carta.mjs';

const $ = (id) => document.getElementById(id);
const pasos = ['tienda', 'productos', 'aspecto'];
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
let guardado;
let modo = 'local';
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

function mensaje(texto, error = false) {
  const el = $('mensaje');
  el.textContent = texto;
  el.classList.toggle('error', error);
}

function mostrar(id) {
  for (const vista of ['subida', 'edicion']) $(vista).hidden = vista !== id;
}

function activar(borrador) {
  datos = {
    ...borrador,
    apariencia: { logo: '', cabecera: '', color: colorWeb(borrador), x: 50, y: 50 },
    ...(borradorWeb && asistente ? { webBase: borradorWeb } : {}),
    pagos: {},
    confirmados: false,
    publicada: false,
  };
  paso = 0;
  if (asistente) asistente.resumen(datos);
  else render();
}

function perfilVisual() {
  const base = plantillas[datos.plantilla];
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
  const el = nodo('div');
  const nombres = {
    nombre: 'Nombre del comercio',
    descripcion: 'Descripción corta',
    direccion: 'Dirección',
    telefono: 'Teléfono',
    email: 'Correo',
    whatsapp: 'WhatsApp',
    reservaContacto: 'Canal de reservas',
  };
  const ficha = nodo('section', '', 'panel');
  const editar = (campo) =>
    texto(nombres[campo], datos.tienda[campo], (v) => {
      datos.tienda[campo] = v;
    });
  ficha.append(
    nodo('h2', 'Identidad del comercio'),
    grupo(
      editar('nombre'),
      selector(
        'Tipo de comercio propuesto',
        datos.tienda.tipo,
        Object.entries(tipos).filter(([tipo]) => !['kebab', 'bebidas'].includes(tipo)),
        (v) => {
          datos.tienda.tipo = v;
          datos.plantilla = plantillaPara(v);
          render();
        },
      ),
      editar('descripcion'),
    ),
  );
  ficha.append(nodo('p', 'Plantilla propuesta · ' + perfilVisual().nombre, 'ayuda'));
  if (!datos.tienda.nombre && datos.productos.some((p) => p.origenImagen)) {
    ficha.append(
      nodo(
        'p',
        'Nombre del comercio pendiente. Añádelo tal como quieres que aparezca en la tienda.',
        'ayuda',
      ),
    );
  }
  el.append(ficha);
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
  const entregas = desplegable(ajustesComunes[0], entrega);
  entregas.open = true;
  el.append(
    entregas,
    desplegable(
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
  el.append(desplegable(ajustesComunes[2], pagos));
  el.append(
    desplegable(
      ajustesComunes[3],
      grupo(
        ...dias.map((dia, i) =>
          texto(
            dia,
            datos.horario[i],
            (v) => {
              datos.horario[i] = v;
            },
            { max: 80 },
          ),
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
  for (const nombre of perfilVisual().categorias)
    categorias.append(Object.assign(nodo('option'), { value: nombre }));
  el.append(categorias);
  if (!datos.productos.length)
    el.append(nodo('p', 'Todavía no hay productos. Añade el primero.', 'ayuda'));
  for (const p of datos.productos) {
    if (datos.filtro && !p.verificar) continue;
    const tarjeta = nodo('details', '', 'ficha');
    tarjeta.open = !!p.verificar || p.fotoOrigen === 'web';
    const resumen = nodo('summary', p.nombre || 'Producto nuevo');
    const aviso = nodo('span', 'Revisar', 'revisar');
    aviso.hidden = !p.verificar;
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
        p[campo],
        (v) => {
          p[campo] = v;
          if (campo === 'nombre') resumen.firstChild.textContent = v || 'Producto nuevo';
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
    tarjeta.append(fin);
    el.append(tarjeta);
  }
  el.append(desplegable('Extras comunes', extrasEditor(datos.extrasGlobales)));
  return el;
}

function vistaPrevia() {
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
        const image = result.imagen,
          max = kind === 'logo' ? 180_000 : esProducto ? 500_000 : 600_000;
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
  const el = nodo('section', '', 'panel');
  el.append(nodo('h2', ajustesComunes[4]));
  const color = nodo('input');
  color.type = 'color';
  color.value = datos.apariencia.color || perfilVisual().color;
  const label = nodo('label', 'Color principal');
  label.append(color);
  if (colorWeb(datos))
    label.append(nodo('small', 'Color sugerido de tu web; puedes cambiarlo.', 'ayuda'));
  function actualizarVista() {
    el.querySelector('.vista').replaceWith(vistaPrevia());
  }
  color.addEventListener('input', () => {
    datos.apariencia.color = color.value;
    cambio();
    actualizarVista();
  });
  el.append(
    grupo(
      selector(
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
  if (propuestas.length) el.append(grupo(...propuestas));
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
    el.append(grupo(...encuadres));
  }
  el.append(
    vistaPrevia(),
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

function render() {
  asistente?.ocultar();
  asistente?.progresoEdicion(paso);
  mostrar('edicion');
  $('conteo').textContent =
    datos.productos.length + ' productos · Plantilla ' + perfilVisual().nombre;
  const dudas = $('dudas');
  dudas.hidden = datos.dudas.length === 0;
  dudas.querySelector('ul').replaceChildren(...datos.dudas.map((d) => nodo('li', d)));
  for (const tab of document.querySelectorAll('[data-paso]')) {
    if (tab.dataset.paso === pasos[paso]) tab.setAttribute('aria-current', 'step');
    else tab.removeAttribute('aria-current');
  }
  $('siguiente').textContent = paso === 2 ? 'Crear tienda con este catálogo' : 'Continuar';
  const renderizar = [formularioComercio, productos, aspecto][paso];
  $('paso').replaceChildren(renderizar());
}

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
  mensaje('Analizando la carta. Las fotos grandes pueden tardar más.');
  try {
    const respuesta = await fetch('/mis-tiendas/nueva/importar/analizar', {
      method: 'POST',
      body: formulario,
    });
    const borrador = await respuesta.json().catch(() => ({}));
    if (!respuesta.ok)
      throw new Error(
        borrador.error || 'No se pudo analizar la carta. Comprueba que sigues conectado.',
      );
    for (const url of fotosOrigen.values()) URL.revokeObjectURL(url);
    fotosOrigen.clear();
    for (const f of archivos) {
      if (
        ['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain'].includes(f.type)
      ) {
        fotosOrigen.set(f.name.slice(0, 120), URL.createObjectURL(f));
      }
    }
    mensaje('Buscando fotos dentro de la carta.');
    const { fotos, fallos } = await extraerFotos(archivos, borrador.zonasOCR);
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
      mensaje(borrador.ocrWarning + ' Los recortes se han preparado por separado.', true);
    }
    mensaje('Borrador preparado. Comprueba los datos del comercio.');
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

async function persistir(valor) {
  if (!claveBorrador) throw new Error('Sesión de tienda requerida.');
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
  render();
};
$('guardar').onclick = async () => {
  try {
    guardado = await persistir(structuredClone(datos));
    $('reanudar').hidden = false;
    mensaje('Borrador guardado en este navegador.');
  } catch {
    mensaje('El navegador no ha podido guardar el borrador.', true);
  }
};

for (const tab of document.querySelectorAll('[data-paso]')) {
  tab.onclick = () => {
    paso = pasos.indexOf(tab.dataset.paso);
    mensaje('');
    render();
  };
}

$('siguiente').onclick = async () => {
  mensaje('');
  if (paso < 2) {
    paso++;
    render();
    $('edicion').scrollIntoView();
    return;
  }
  const errores = validarPublicacion(datos);
  if (errores.length) {
    mensaje(errores.join('\n'), true);
    $('mensaje').scrollIntoView();
    return;
  }
  $('siguiente').disabled = true;
  try {
    // Save before sending, so a failed network response can be retried with the same import ID.
    try {
      await persistir(structuredClone(datos));
    } catch {}
    const respuesta = await fetch('/mis-tiendas/nueva/importar/publicar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        importId: idPublicacion,
        confirmados: datos.confirmados,
        tienda: datos.tienda,
        apariencia: datos.apariencia,
        plantilla: datos.plantilla,
        horario: datos.horario,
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
            foto,
            extras,
          }) => ({
            nombre,
            categoria,
            descripcion,
            ingredientes,
            precio,
            precioOriginal,
            foto,
            extras,
          }),
        ),
      }),
    });
    const salida = await respuesta.json().catch(() => ({}));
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
    capturaLocal(null);
    location.assign(salida.location);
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
    if (config.status === 'fulfilled') {
      const formatos = ['.txt'];
      formatos.push('image/jpeg', 'image/png', 'image/webp');
      if (config.value.pdf) formatos.push('.pdf');
      archivo.accept = formatos.join(',');
    }
    $('modo').textContent =
      modo === 'mistral'
        ? 'El análisis envía la carta a Mistral. Sube material comercial que tengas permiso para usar.'
        : config.value?.imagenes
          ? 'OCR local de Windows · JPEG, PNG y WebP. Para PDF escaneado, usa capturas de sus páginas.'
          : config.value?.ocrStatus === 'offline'
            ? 'Lector de Windows no conectado. Ejecuta npm run onboarding:ocr en otra terminal.'
            : config.value?.ocrStatus === 'not-configured'
              ? 'El servidor local no tiene cargada la configuración del OCR. Reinicia Wrangler.'
              : 'Puedes pegar texto o cargar TXT. Las fotos sirven para proponer recortes, pero aquí no se lee su texto.';
    $('ejemplo').hidden = modo !== 'local';
    if (anterior.status === 'fulfilled' && anterior.value) {
      guardado = anterior.value;
      $('reanudar').hidden = false;
    }
    if (asistente) {
      const captura = capturaLocal();
      if (captura?.web && guardado?.webBase) borradorWeb = structuredClone(guardado.webBase);
      asistente.hidratar(captura);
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

if (new URLSearchParams(location.search).get('asistente') === '1') {
  asistente = iniciarAsistente({
    form: $('carga'),
    archivo,
    mostrar,
    manual: () => activar(borradorWeb || combinar([])),
    editar: (n) => {
      paso = n;
      render();
    },
    persistir: async (b) => {
      guardado = await persistir(structuredClone(b));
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
} else {
  const entrada = document.querySelector('.entrada');
  const enlace = nodo('a', 'Probar el nuevo asistente (experimental)', 'link');
  enlace.href = '?asistente=1';
  entrada.append(enlace);
}
