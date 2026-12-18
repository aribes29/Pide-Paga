import { clave, centimos, tipos, plantillas, plantillaPara, dias, ajustesComunes, validarPublicacion, combinar } from './catalogo.mjs';
import { extraerFotos, sugerenciasParaFoto } from './fotos-carta.mjs';

const $ = id => document.getElementById(id);
const pasos = ['tienda', 'productos', 'aspecto'];
const servicioNombres = {
  domicilio: 'Reparto a domicilio', recogida: 'Recogida en tienda', puntos: 'Puntos concertados',
  mesas: 'Servicio en mesa', reservas: 'Reservas',
};
const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const fotosOrigen = new Map();
let datos;
let paso = 0;
let guardado;
let modo = 'local';
let claveBorrador;
let idPublicacion = crypto.randomUUID();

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
  control.addEventListener('input', () => { actualizar(control.value); cambio(); });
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
  control.addEventListener('change', () => { cambio(); actualizar(control.value); });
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
    apariencia: { logo: '', cabecera: '', color: '', x: 50, y: 50 },
    pagos: {},
    confirmados: false,
    publicada: false,
  };
  paso = 0;
  render();
}

function formularioComercio() {
  const el = nodo('div');
  const nombres = { nombre: 'Nombre del comercio', descripcion: 'Descripción corta', direccion: 'Dirección', telefono: 'Teléfono', email: 'Correo', whatsapp: 'WhatsApp', reservaContacto: 'Canal de reservas' };
  const ficha = nodo('section', '', 'panel');
  const editar = campo => texto(nombres[campo], datos.tienda[campo], v => { datos.tienda[campo] = v; });
  ficha.append(nodo('h2', 'Identidad del comercio'), grupo(
    editar('nombre'), selector('Tipo de comercio propuesto', datos.tienda.tipo, Object.entries(tipos), v => {
      datos.tienda.tipo = v;
      datos.plantilla = plantillaPara(v);
      render();
    }),
    editar('descripcion'),
  ));
  ficha.append(nodo('p', 'Plantilla propuesta · ' + plantillas[datos.plantilla].nombre, 'ayuda'));
  if (!datos.tienda.nombre && datos.productos.some(p => p.origenImagen)) {
    ficha.append(nodo('p', 'Nombre del comercio pendiente. Añádelo tal como quieres que aparezca en la tienda.', 'ayuda'));
  }
  el.append(ficha);
  const entrega = grupo(editar('direccion'), ...Object.entries(servicioNombres).map(([k, label]) => selector(label,
    datos.servicio[k] === null ? '?' : String(datos.servicio[k]), [['?', 'Por confirmar'], ['true', 'Sí'], ['false', 'No']],
    valor => { datos.servicio[k] = valor === '?' ? null : valor === 'true'; })));
  const reglasNombres = { zona: 'Zona de reparto', radio: 'Radio (km)', gastos: 'Gastos de envío (€)', envioGratis: 'Envío gratis desde (€)', minimo: 'Pedido mínimo (€)', antelacion: 'Antelación' };
  entrega.append(...Object.entries(reglasNombres).map(([k, label]) =>
    texto(label, datos.servicio[k], v => { datos.servicio[k] = v; }, { decimal: ['gastos', 'envioGratis', 'minimo'].includes(k) })));
  const entregas = desplegable(ajustesComunes[0], entrega);
  entregas.open = true;
  el.append(entregas, desplegable(ajustesComunes[1], grupo(editar('telefono'), editar('email'), editar('whatsapp'), editar('reservaContacto'))));
  const pagos = grupo(...['Efectivo', 'Bizum', 'Tarjeta'].map(metodo =>
    casilla(metodo, datos.pagos[metodo], v => { datos.pagos[metodo] = v; })));
  pagos.append(nodo('p', 'Preferencias para la ficha. La demo no procesa cobros.', 'ayuda'));
  el.append(desplegable(ajustesComunes[2], pagos));
  el.append(desplegable(ajustesComunes[3], grupo(...dias.map((dia, i) =>
    texto(dia, datos.horario[i], v => { datos.horario[i] = v; }, { max: 80 })))));
  return el;
}

const fichaVacia = () => ({ nombre: '', precio: '', categoria: '', descripcion: '', ingredientes: '', extras: [], verificar: true });
function extrasEditor(extras) {
  const el = nodo('div');
  function armar() {
    el.replaceChildren();
    extras.forEach((item, index) => {
      const fila = nodo('div', '', 'pares');
      const quitar = boton('Quitar', () => { extras.splice(index, 1); cambio(); armar(); }, 'quitar');
      fila.append(
        texto('Nombre del extra', item.nombre, v => { item.nombre = v; }, { max: 100 }),
        texto('Precio del extra (€)', item.precio, v => { item.precio = v; }, { max: 32, decimal: true }),
        quitar,
      );
      el.append(fila);
    });
    el.append(boton('Añadir extra', () => { extras.push({ nombre: '', precio: '' }); cambio(); armar(); el.querySelector('input:last-of-type')?.focus(); }, 'link'));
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
    bloque.append(mini, boton('Quitar imagen', () => { guardar(''); cambio(); render(); }, 'link'));
  }
  control.addEventListener('change', async () => {
    const archivo = control.files[0];
    if (!archivo) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(archivo.type) || archivo.size > 10 * 1024 * 1024) {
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
        guardar(canvas.toDataURL('image/webp', .82));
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
            const key = canales.map(n => Math.min(255, Math.round(n / 32) * 32).toString(16).padStart(2, '0')).join('');
            grupos.set(key, (grupos.get(key) ?? 0) + 1);
          }
          const dominante = [...grupos].sort((a, b) => b[1] - a[1])[0];
          if (dominante) datos.apariencia.color = '#' + dominante[0];
        }
      } finally { bitmap.close(); }
      cambio();
      render();
    } catch { mensaje('No se pudo preparar la imagen. Prueba con una versión más pequeña.', true); }
  });
  return bloque;
}

function galeriaDeCarta() {
  const fotos = datos.fotosDetectadas ?? [];
  if (!fotos.length) return null;
  const panel = nodo('section', '', 'panel galeria-carta');
  panel.append(nodo('h2', 'Fotos de la carta'),
    nodo('p', 'Elige a qué producto corresponde cada foto o déjala como ilustración. Las sugerencias se basan en el texto y la posición en la carta.', 'ayuda'));
  const cuadrilla = nodo('div', '', 'fotos-grid');
  for (const [indice, foto] of fotos.entries()) {
    const card = nodo('article', '', 'foto-carta');
    const imagen = new Image();
    imagen.src = foto.imagen;
    imagen.alt = 'Recorte ' + (indice + 1) + ' de ' + foto.fuente;
    imagen.loading = 'lazy';
    const fuentes = new Set((foto.referencias ?? [foto]).map(ref => ref.fuente));
    const etiqueta = [foto.fuente, fuentes.size > 1 ? 'Repetida en otra página' : '', foto.parcial ? 'Recorte parcial' : ''].filter(Boolean).join(' · ');
    card.append(imagen, nodo('p', etiqueta, 'ayuda'));
    const asignado = datos.productos.find(p => p.fotoCarta === foto.id);
    if (asignado) {
      card.append(nodo('p', 'Asignada a ' + asignado.nombre), boton('Desvincular foto', () => {
        asignado.fotoCarta = '';
        asignado.foto = '';
        cambio();
        render();
      }, 'link'));
    } else if (foto.decorativa) {
      card.append(nodo('p', 'Marcada como ilustración', 'ayuda'), boton('Volver a considerar', () => {
        foto.decorativa = false;
        cambio();
        render();
      }, 'link'));
    } else {
      const sugerencias = sugerenciasParaFoto(foto, datos.productos);
      const conPie = sugerencias.filter(s => s.indicio === 'pie');
      const mostrar = conPie.length ? conPie : sugerencias;
      const nombres = mostrar.map(s => s.producto.nombre).join(', ');
      const motivo = conPie.length ? 'Nombre junto a la foto · ' : 'Cerca en la carta · ';
      card.append(nodo('p', nombres ? motivo + nombres : 'Sin coincidencia clara', 'ayuda'));
      const sugeridos = mostrar.map(s => datos.productos.indexOf(s.producto));
      const disponibles = datos.productos.flatMap((producto, i) => producto.nombre ? [i] : []);
      const indices = [...new Set([...sugeridos, ...disponibles])];
      let seleccion = '';
      const asignar = boton('Asignar foto', () => {
        const producto = datos.productos[Number(seleccion)];
        if (seleccion === '' || !producto) return;
        producto.foto = foto.imagen;
        producto.fotoCarta = foto.id;
        cambio();
        render();
        mensaje('Foto asignada a ' + producto.nombre + '.');
      }, 'secundario');
      asignar.disabled = true;
      card.append(selector('Producto de la carta', '', [
        ['', 'Elige un producto'],
        ...indices.map(i => [String(i), [datos.productos[i].nombre, datos.productos[i].categoria, datos.productos[i].foto ? 'con foto' : ''].filter(Boolean).join(' · ')]),
      ], valor => {
        seleccion = valor;
        asignar.disabled = !valor;
        asignar.textContent = valor && datos.productos[Number(valor)]?.foto ? 'Sustituir foto' : 'Asignar foto';
      }));
      card.append(asignar, boton('Marcar como ilustración', () => {
        foto.decorativa = true;
        cambio();
        render();
      }, 'link'));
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
    boton('Añadir producto', () => { datos.productos.unshift(fichaVacia()); cambio(); render(); $('paso').querySelector('.ficha input')?.focus(); }),
    casilla('Mostrar solo los productos marcados para revisar', datos.filtro, v => { datos.filtro = v; render(); }, true),
  );
  el.append(barra);
  const galeria = galeriaDeCarta();
  if (galeria) el.append(galeria);
  const categorias = nodo('datalist');
  categorias.id = 'categorias';
  for (const nombre of plantillas[datos.plantilla].categorias) categorias.append(Object.assign(nodo('option'), { value: nombre }));
  el.append(categorias);
  if (!datos.productos.length) el.append(nodo('p', 'Todavía no hay productos. Añade el primero.', 'ayuda'));
  for (const p of datos.productos) {
    if (datos.filtro && !p.verificar) continue;
    const tarjeta = nodo('details', '', 'ficha');
    tarjeta.open = !!p.verificar;
    const resumen = nodo('summary', p.nombre || 'Producto nuevo');
    const aviso = nodo('span', 'Revisar', 'revisar');
    aviso.hidden = !p.verificar;
    resumen.append(aviso);
    tarjeta.append(resumen);
    if (p.cita || p.fuente) {
      const referencia = nodo('p', [p.fuente, p.pagina ? 'p. ' + p.pagina : '', p.cita].filter(Boolean).join(' · '), 'origen');
      if (fotosOrigen.has(p.fuente)) {
        const abrir = nodo('a', 'Abrir archivo de origen');
        abrir.href = fotosOrigen.get(p.fuente) + (p.pagina ? '#page=' + p.pagina : '');
        abrir.target = '_blank';
        abrir.rel = 'noopener noreferrer';
        referencia.append(' ', abrir);
      }
      tarjeta.append(referencia);
    }
    const editar = (campo, titulo, opciones) => texto(titulo, p[campo], v => {
      p[campo] = v;
      if (campo === 'nombre') resumen.firstChild.textContent = v || 'Producto nuevo';
    }, opciones);
    const categoria = editar('categoria', 'Categoría', { max: 100 });
    categoria.querySelector('input').setAttribute('list', 'categorias');
    const precio = editar('precio', 'Precio de venta (€)', { max: 32, decimal: true });
    if (p.precioOriginal) precio.insertBefore(nodo('small', 'En la carta · ' + p.precioOriginal, 'ayuda'), precio.querySelector('input'));
    tarjeta.append(grupo(editar('nombre', 'Nombre', { max: 120 }), precio, categoria,
      editar('descripcion', 'Descripción', { multilinea: true, max: 800 }),
      editar('ingredientes', 'Ingredientes declarados', { multilinea: true, max: 800 }),
      campoImagen('Foto del producto', p.foto, v => { p.foto = v; p.fotoCarta = ''; }, 720),
    ));
    tarjeta.append(extrasEditor(p.extras));
    const fin = nodo('div', '', 'acciones');
    fin.append(casilla('Marcar para revisar', p.verificar, v => { p.verificar = v; aviso.hidden = !v; }),
      boton('Quitar producto', () => { datos.productos = datos.productos.filter(a => a !== p); cambio(); render(); }, 'quitar'));
    tarjeta.append(fin);
    el.append(tarjeta);
  }
  el.append(desplegable('Extras comunes', extrasEditor(datos.extrasGlobales)));
  return el;
}

function vistaPrevia() {
  const tema = plantillas[datos.plantilla];
  const color = datos.apariencia.color || tema.color;
  const [rojo, verde, azul] = [1, 3, 5].map(i => {
    const n = parseInt(color.slice(i, i + 2), 16) / 255;
    return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4;
  });
  const vista = nodo('div', '', 'vista');
  vista.style.setProperty('--marca', color);
  vista.style.setProperty('--sobre-marca', .2126 * rojo + .7152 * verde + .0722 * azul > .179 ? '#000000' : '#ffffff');
  vista.style.setProperty('--fondo', tema.fondo);
  vista.style.setProperty('--radio', datos.plantilla === 'noctiva' ? '16px' : '7px');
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
  const contacto = [datos.tienda.direccion, datos.tienda.telefono, datos.tienda.email].filter(Boolean);
  if (contacto.length) contenido.append(nodo('p', contacto.join(' · ')));
  const activos = Object.entries(servicioNombres).filter(([k]) => datos.servicio[k] === true).map(([, titulo]) => titulo);
  if (activos.length) contenido.append(nodo('p', activos.join(' · ')));
  if (datos.servicio.reservas === true && datos.tienda.reservaContacto) contenido.append(nodo('p', datos.tienda.reservaContacto));
  const horario = datos.horario.flatMap((h, i) => h ? [dias[i] + ' · ' + h] : []);
  if (horario.length) {
    const lista = nodo('ul');
    lista.append(...horario.map(h => nodo('li', h)));
    contenido.append(desplegable('Horario', lista));
  }
  const categorias = Map.groupBy(datos.productos.filter(p => p.nombre), p => p.categoria || 'Productos');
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

function aspecto() {
  const el = nodo('section', '', 'panel');
  el.append(nodo('h2', ajustesComunes[4]));
  const color = nodo('input');
  color.type = 'color';
  color.value = datos.apariencia.color || plantillas[datos.plantilla].color;
  const label = nodo('label', 'Color principal');
  label.append(color);
  function actualizarVista() { el.querySelector('.vista').replaceWith(vistaPrevia()); }
  color.addEventListener('input', () => { datos.apariencia.color = color.value; cambio(); actualizarVista(); });
  el.append(grupo(selector('Plantilla visual', datos.plantilla, Object.entries(plantillas).map(([v, item]) => [v, item.nombre]), v => {
    datos.plantilla = v;
    render();
  }), label,
    campoImagen('Logotipo', datos.apariencia.logo, v => { datos.apariencia.logo = v; }, 450, true),
    campoImagen('Cabecera', datos.apariencia.cabecera, v => { datos.apariencia.cabecera = v; }, 1440, true),
  ));
  if (datos.apariencia.cabecera) {
    const encuadres = ['x', 'y'].map((k, i) => {
      const etiqueta = nodo('label', 'Encuadre ' + (i ? 'vertical' : 'horizontal'));
      const slider = nodo('input');
      slider.type = 'range';
      slider.value = datos.apariencia[k];
      slider.addEventListener('input', () => { datos.apariencia[k] = Number(slider.value); cambio(); actualizarVista(); });
      etiqueta.append(slider);
      return etiqueta;
    });
    el.append(grupo(...encuadres));
  }
  el.append(vistaPrevia(), casilla('He revisado los productos, precios, ingredientes, extras y servicios.', datos.confirmados,
    v => { datos.confirmados = v; }, true));
  return el;
}

function render() {
  mostrar('edicion');
  $('conteo').textContent = datos.productos.length + ' productos · Plantilla ' + plantillas[datos.plantilla].nombre;
  const dudas = $('dudas');
  dudas.hidden = datos.dudas.length === 0;
  dudas.querySelector('ul').replaceChildren(...datos.dudas.map(d => nodo('li', d)));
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
  $('archivos').textContent = [...archivo.files].map(f => f.name).join(' · ');
}
archivo.addEventListener('change', mostrarArchivos);
zona.addEventListener('dragover', e => { e.preventDefault(); zona.classList.add('drag'); });
zona.addEventListener('dragleave', () => zona.classList.remove('drag'));
zona.addEventListener('drop', e => {
  e.preventDefault();
  zona.classList.remove('drag');
  if (archivo.disabled) return;
  archivo.files = e.dataTransfer.files;
  mostrarArchivos();
});

$('carga').addEventListener('submit', async e => {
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
  controles.forEach(control => { control.disabled = true; });
  mensaje('Analizando la carta. Las fotos grandes pueden tardar más.');
  try {
    const respuesta = await fetch('/mis-tiendas/nueva/importar/analizar', { method: 'POST', body: formulario });
    const borrador = await respuesta.json().catch(()=>({}));
    if (!respuesta.ok) throw new Error(borrador.error || 'No se pudo analizar la carta. Comprueba que sigues conectado.');
    for (const url of fotosOrigen.values()) URL.revokeObjectURL(url);
    fotosOrigen.clear();
    for (const f of archivos) {
      if (['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain'].includes(f.type)) {
        fotosOrigen.set(f.name.slice(0, 120), URL.createObjectURL(f));
      }
    }
    mensaje('Buscando fotos dentro de la carta.');
    const { fotos, fallos } = await extraerFotos(archivos, borrador.zonasOCR);
    delete borrador.zonasOCR;
    borrador.fotosDetectadas = fotos;
    if (fallos) borrador.dudas.push('No se pudieron recortar las fotos de todos los archivos. Puedes añadirlas desde la ficha del producto.');
    activar(borrador);
    if(borrador.ocrWarning){
      $('dudas').open=true;
      mensaje(borrador.ocrWarning+' Los recortes se han preparado por separado.',true);
    }
    mensaje('Borrador preparado. Comprueba los datos del comercio.');
  } catch (error) {
    mensaje(error.message || 'El análisis no está disponible. Puedes crear la tienda a mano.', true);
  } finally { controles.forEach(control => { control.disabled = false; }); }
});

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
      const operacion = valor ? almacen.put({ ...valor, idPublicacion }, claveBorrador) : almacen.get(claveBorrador);
      tx.oncomplete = () => resolve(valor || operacion.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

$('manual').onclick = () => { mensaje(''); activar(combinar([])); };
$('volver').onclick = () => { mensaje(''); mostrar('subida'); };
$('volver-borrador').onclick = () => {
  datos = structuredClone(guardado);
  idPublicacion = guardado.idPublicacion || crypto.randomUUID();
  render();
};
$('guardar').onclick = async () => {
  try {
    guardado = await persistir(structuredClone(datos));
    $('reanudar').hidden = false;
    mensaje('Borrador guardado en este navegador.');
  } catch { mensaje('El navegador no ha podido guardar el borrador.', true); }
};

for (const tab of document.querySelectorAll('[data-paso]')) {
  tab.onclick = () => { paso = pasos.indexOf(tab.dataset.paso); mensaje(''); render(); };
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
    try { await persistir(structuredClone(datos)); } catch {}
    const respuesta = await fetch('/mis-tiendas/nueva/importar/publicar', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({ importId:idPublicacion, confirmados:datos.confirmados, tienda:datos.tienda,
        apariencia:datos.apariencia, plantilla:datos.plantilla, horario:datos.horario, servicio:datos.servicio,
        pagos:datos.pagos, extrasGlobales:datos.extrasGlobales,
        productos:datos.productos.map(({nombre,categoria,descripcion,ingredientes,precio,precioOriginal,foto,extras})=>
          ({nombre,categoria,descripcion,ingredientes,precio,precioOriginal,foto,extras})),
      }),
    });
    const salida=await respuesta.json().catch(()=>({}));
    if (!respuesta.ok || !/^\/tiendas\/[a-z0-9-]+$/.test(salida.location || ''))
      throw new Error(salida.error || 'No se pudo crear la tienda. El borrador sigue disponible.');
    try {
      const db=await conectarDB();
      const tx=db.transaction('tienda','readwrite');
      await new Promise(resolve=>{tx.oncomplete=tx.onabort=resolve;tx.objectStore('tienda').delete(claveBorrador);});
      db.close();
    } catch {}
    location.assign(salida.location);
  } catch (error) { mensaje(error.message || 'No se pudo crear la tienda.', true); }
  finally { $('siguiente').disabled = false; }
};

fetch('/mis-tiendas/nueva/importar/modo').then(async response=>{
  if (!response.ok) throw new Error('Vuelve a iniciar sesión.');
  const value=await response.json();
  claveBorrador=value.draftKey;
  return [{status:'fulfilled',value},await persistir().then(value=>({status:'fulfilled',value}),()=>({status:'rejected'}))];
}).then(([config, anterior]) => {
  if (config.status === 'fulfilled') modo = config.value.modo;
  if (config.status === 'fulfilled') {
    const formatos = ['.txt'];
    formatos.push('image/jpeg', 'image/png', 'image/webp');
    if (config.value.pdf) formatos.push('.pdf');
    archivo.accept = formatos.join(',');
  }
  $('modo').textContent = modo === 'mistral'
    ? 'El análisis envía la carta a Mistral. Sube material comercial que tengas permiso para usar.'
    : config.value?.imagenes
      ? 'OCR local de Windows · JPEG, PNG y WebP. Para PDF escaneado, usa capturas de sus páginas.'
      : config.value?.ocrStatus==='offline'
        ? 'Lector de Windows no conectado. Ejecuta npm run onboarding:ocr en otra terminal.'
        : config.value?.ocrStatus==='not-configured'
          ? 'El servidor local no tiene cargada la configuración del OCR. Reinicia Wrangler.'
          : 'Puedes pegar texto o cargar TXT. Las fotos sirven para proponer recortes, pero aquí no se lee su texto.';
  $('ejemplo').hidden = modo !== 'local';
  if (anterior.status === 'fulfilled' && anterior.value) {
    guardado = anterior.value;
    $('reanudar').hidden = false;
  }
}).catch(()=>mensaje('Vuelve a iniciar sesión para abrir tu borrador.',true));
$('ejemplo').onclick = async () => {
  try {
    const respuesta = await fetch('/mis-tiendas/nueva/importar/ejemplo');
    if (!respuesta.ok) throw new Error('Ejemplo no disponible.');
    $('carga').elements.texto.value = await respuesta.text();
    $('carga').requestSubmit();
  } catch { mensaje('El ejemplo no está disponible.', true); }
};
