import { clave, normalizar } from './catalogo.mjs';

export const noProductsDiagnostic = (source) =>
  source +
  ' · El lector local no ha podido asociar platos y precios. Prueba con una foto frontal y nítida.';
const importe =
  /(?:[€$£]\s*\d{1,5}(?:[.,]\d{1,2})?|\d{1,5}(?:[.,]\d{1,2})?\s*(?:[€$£]|EUR\b|USD\b|GBP\b))/gi;
const letras = /\p{L}{2}/u;
const secciones = new Map([
  ['appetizers', 'Appetizers'],
  ['starters', 'Starters'],
  ['main courses', 'Main courses'],
  ['desserts', 'Desserts'],
  ['beverages', 'Beverages'],
  ['beveraces', 'Beverages'],
  ['postres', 'Postres'],
  ['entrantes', 'Entrantes'],
  ['principales', 'Principales'],
  ['bebidas', 'Bebidas'],
  ['cocteles', 'Cócteles'],
  ['cocktails', 'Cocktails'],
  ['mocktails', 'Mocktails'],
  ['sin alcohol', 'Sin alcohol'],
  ['aperitivos', 'Aperitivos'],
  ['helados', 'Helados'],
  ['pizzas', 'Pizzas'],
  ["chef's special", "Chef's Special"],
  ['chefs special', "Chef's Special"],
  ['special', 'Specials'],
  ['speciat', 'Specials'],
  ['speciar', 'Specials'],
]);
const bloques = /^(?:about us|sobre nosotros|thank you\b|gracias\b|menu$|contacto$)/iu;

function nombreDeclarado(cajas) {
  const etiqueta =
    /^(?:(?:nombre (?:del restaurante|de la tienda|del comercio|comercial))|restaurante|restaurant name|business name)\s*[:：]\s*(.+)$/iu;
  return cajas.map((linea) => etiqueta.exec(linea.texto)?.[1]).find(Boolean) ?? '';
}

function caja(linea) {
  if (!linea?.text?.trim() || !linea.words?.length) return null;
  const palabras = linea.words;
  const y = Math.min(...palabras.map((p) => p.y));
  const alto = Math.max(...palabras.map((p) => p.y + p.height)) - y;
  return {
    texto: linea.text.trim(),
    palabras,
    y,
    alto,
    centro: y + alto / 2,
    izquierda: Math.min(...palabras.map((p) => p.x)),
    derecha: Math.max(...palabras.map((p) => p.x + p.width)),
    precios: [...linea.text.matchAll(importe)],
  };
}

function etiquetaSeccion(texto) {
  return clave(texto)
    .replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '')
    .replace(/[’‘]/g, "'");
}

// OCR may insert spaces between glyphs ("CHEF S", "Specia L"). Compact
// matching is only against the existing explicit section vocabulary; we
// never infer a section from dish names or accept unrelated prose.
const etiquetasCompactas = new Map(
  [...secciones].map(([etiqueta, nombre]) => [etiqueta.replace(/[\s']/g, ''), nombre]),
);
const compacta = (texto) => etiquetaSeccion(texto).replace(/[\s']/g, '');

function identificarSecciones(cajas) {
  for (const linea of cajas) {
    linea.seccion = linea.precios.length
      ? undefined
      : (secciones.get(etiquetaSeccion(linea.texto)) ??
        etiquetasCompactas.get(compacta(linea.texto)));
  }
  for (const linea of cajas) {
    if (linea.precios.length || compacta(linea.texto) !== 'chefs') continue;
    const segunda = cajas
      .filter(
        (otra) =>
          !otra.precios.length &&
          otra.y > linea.y &&
          otra.y < linea.y + Math.max(linea.alto, otra.alto) * 2.5 &&
          Math.abs(otra.izquierda - linea.izquierda) <= Math.max(linea.alto, otra.alto) &&
          /^(?:special|specia[tr]?)$/.test(compacta(otra.texto)),
      )
      .sort((a, b) => a.y - b.y)[0];
    if (segunda) {
      // A section heading can be split into differently styled lines.
      linea.seccion = segunda.seccion = "Chef's Special";
      linea.partesSeccion = segunda.partesSeccion = [linea, segunda];
    }
  }
}

// A second read above an unclassified row can recover a printed heading
// missed during automatic page segmentation. If multiple labels or no label
// are readable, leave the rows unclassified for the merchant to review.
export function categoriaEnRecorte(lineas) {
  if (!Array.isArray(lineas)) return null;
  const cajas = lineas.map(caja).filter(Boolean);
  identificarSecciones(cajas);
  const candidatas = [...new Set(cajas.map((l) => l.seccion).filter(Boolean))];
  return candidatas.length === 1 ? candidatas[0] : null;
}

// Find bounded heading regions above runs of unclassified, adjacent rows in
// the same text column. Never cross a previously detected product, another
// column or a clear vertical break; all assigned categories come from OCR.
export function regionesCategoria({ ancho, alto, lineas }, productos) {
  if (!(ancho > 0) || !(alto > 0) || !Array.isArray(productos)) return [];
  const anclas = productos
    .flatMap((producto, index) => {
      const pos = producto.posiciones?.[0];
      if (!pos || ![pos.x, pos.y, pos.w, pos.h].every(Number.isFinite) || pos.w <= 0 || pos.h <= 0)
        return [];
      return [
        {
          index,
          categoria: producto.categoria,
          x: pos.x * ancho,
          y: pos.y * alto,
          w: pos.w * ancho,
          h: pos.h * alto,
        },
      ];
    })
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const posiblesEncabezados = Array.isArray(lineas)
    ? lineas
        .map(caja)
        .filter(Boolean)
        .filter((l) => !l.precios.length && letras.test(l.texto) && l.texto.length < 70)
    : [];
  const regiones = [];
  const porProducto = new Map();
  for (const fila of anclas) {
    if (fila.categoria || fila.h < 4) continue;
    const anterior = anclas
      .filter((p) => p.y < fila.y && Math.abs(p.x - fila.x) <= Math.max(p.h, fila.h) * 1.8)
      .sort((a, b) => b.y - a.y)[0];
    const previa = anterior && porProducto.get(anterior.index);
    const corte =
      anterior &&
      posiblesEncabezados.some(
        (l) =>
          l.y > anterior.y + anterior.h &&
          l.y < fila.y &&
          Math.abs(l.izquierda - fila.x) <= Math.max(l.alto, fila.h) * 1.5 &&
          l.alto >= Math.max(fila.h, anterior.h) * 1.25,
      );
    // Adjacent rows of the same block inherit only when no category-sized
    // heading intervenes and their vertical rhythm is consistent with the menu.
    if (
      previa &&
      !corte &&
      !anterior.categoria &&
      fila.y - anterior.y <= Math.max(fila.h, anterior.h) * 7.5 &&
      previa.indices.length < 20
    ) {
      previa.indices.push(fila.index);
      porProducto.set(fila.index, previa);
      continue;
    }
    const y = Math.max(
      0,
      Math.floor(fila.y - fila.h * 12),
      anterior ? Math.ceil(anterior.y + anterior.h * 1.6) : 0,
    );
    const fin = Math.min(alto, Math.floor(fila.y) - 2);
    const x = Math.max(0, Math.floor(fila.x - fila.h * 0.6));
    const derecha = Math.min(ancho, Math.ceil(fila.x + fila.w + fila.h * 0.3));
    if (fin - y < fila.h * 1.3 || derecha - x < fila.h * 2) continue;
    const region = {
      index: fila.index,
      indices: [fila.index],
      x,
      y,
      width: derecha - x,
      height: fin - y,
      scale: Math.min(3, Math.max(1.2, 24 / fila.h)),
    };
    regiones.push(region);
    porProducto.set(fila.index, region);
  }
  return regiones;
}

// OCR can combine a menu row with a stray decoration to its right. Accept the
// existing literal amount only if the residual words are clearly separated
// in the source image, never a tightly adjacent suffix or a second price.
function filaSinDecoracion(fila, coincidencia) {
  const partes = fila.palabras;
  if (partes.map((p) => p.text).join(' ') !== fila.texto) return null;
  let offset = 0;
  let index = -1;
  const fin = coincidencia.index + coincidencia[0].length;
  for (let i = 0; i < partes.length; i++) {
    offset += partes[i].text.length;
    if (offset >= fin) {
      if (offset !== fin) return null;
      index = i;
      break;
    }
    offset++;
  }
  if (index < 1 || index >= partes.length - 1) return null;
  const anterior = partes[index];
  const siguiente = partes[index + 1];
  if (siguiente.x - (anterior.x + anterior.width) < Math.max(anterior.height, siguiente.height) * 2)
    return null;
  const words = partes.slice(0, index + 1);
  return caja({ text: words.map((p) => p.text).join(' '), words });
}

function tituloEnFila(precio, titulos) {
  const candidatos = titulos
    .filter((titulo) => {
      const distancia = precio.izquierda - titulo.derecha;
      return (
        distancia >= -3 &&
        distancia <= Math.max(precio.alto, titulo.alto) * 25 &&
        Math.abs(precio.centro - titulo.centro) <= Math.max(precio.alto, titulo.alto) * 0.48
      );
    })
    .sort((a, b) => b.derecha - a.derecha);
  return candidatos[0];
}

function descripcionDelPlato(plato, platos, cajas) {
  const { titulo, fila } = plato;
  const escala = titulo.alto;
  if (escala <= 0) return { texto: '', legibilidad: 0, lineas: [] };
  const mismoBloque = (linea) => Math.abs(linea.izquierda - titulo.izquierda) <= escala * 2.5;
  const barreras = [
    ...platos.filter((otro) => otro !== plato).map((otro) => otro.titulo),
    ...cajas.filter((linea) => linea.seccion || bloques.test(clave(linea.texto))),
  ];
  const limite = Math.min(
    titulo.y + escala * 9.5,
    ...barreras
      .filter((linea) => linea.y > titulo.y + escala * 0.5 && mismoBloque(linea))
      .map((linea) => linea.y),
  );
  const candidatas = cajas
    .filter(
      (linea) =>
        linea.y > titulo.y + escala * 0.65 &&
        linea.y < limite &&
        !linea.precios.length &&
        mismoBloque(linea) &&
        letras.test(linea.texto) &&
        (fila === titulo || linea.derecha <= fila.izquierda + escala * 0.45) &&
        linea.alto <= escala * 1.18 &&
        linea.texto.length > 3 &&
        /\p{Ll}/u.test(linea.texto),
    )
    .sort((a, b) => a.y - b.y);
  const seleccionadas = [];
  let anterior = titulo;
  for (const linea of candidatas) {
    if (linea.y - (anterior.y + anterior.alto) > escala * 0.95) break;
    seleccionadas.push(linea);
    anterior = linea;
    if (seleccionadas.length === 5) break;
  }
  const texto = seleccionadas
    .map((linea) => linea.texto.replace(/[\x00-\x1F]/g, '').trim())
    .join(' ')
    .replace(/(\p{L})[-\u00ad•]\s+(\p{Ll})/gu, '$1$2');
  if (!texto) return { texto, legibilidad: 0, lineas: [] };
  const alturaMedia = seleccionadas.reduce((total, x) => total + x.alto, 0) / seleccionadas.length;
  const ruido = (texto.match(/[\p{So}\uFFFD]|[|;)](?=\p{L})/gu) ?? []).length;
  const legibilidad = alturaMedia + Math.min(3, seleccionadas.length) * 2 - ruido * 3;
  return { texto, legibilidad, lineas: seleccionadas };
}

export function interpretarImagen(resultado, nombreArchivo, lineasConsumidas) {
  const lineas = Array.isArray(resultado) ? resultado : resultado?.lineas;
  const ancho = resultado?.ancho;
  const alto = resultado?.alto;
  const bruto = { tienda: {}, productos: [], dudas: [] };
  const cajas = Array.isArray(lineas)
    ? lineas
        .map((linea, indice) => {
          const datos = caja(linea);
          if (datos) datos.indice = indice;
          return datos;
        })
        .filter(Boolean)
    : [];
  identificarSecciones(cajas);
  bruto.tienda.nombre = nombreDeclarado(cajas);
  const categorias = new Set(cajas.map((l) => l.seccion));
  if (
    (categorias.has('Main courses') &&
      (categorias.has('Appetizers') || categorias.has('Desserts'))) ||
    (categorias.has('Principales') && (categorias.has('Entrantes') || categorias.has('Postres')))
  ) {
    bruto.tienda.tipo = 'restaurante';
  } else if (['Cócteles', 'Cocktails', 'Mocktails'].some((seccion) => categorias.has(seccion))) {
    bruto.tienda.tipo = 'cocteleria';
    bruto.dudas.push(
      'Se propone Bar / coctelería por las secciones de la carta. Confirma el tipo de comercio.',
    );
  }
  const titulos = cajas.filter((l) => l.precios.length === 0 && letras.test(l.texto));
  const originales = [];
  const asociaciones = [];
  const platos = [];
  for (const cajaOriginal of cajas.filter((l) => l.precios.length === 1)) {
    let fila = cajaOriginal;
    const coincidencia = fila.precios[0];
    const original = coincidencia[0];
    const antes = fila.texto
      .slice(0, coincidencia.index)
      .replace(/[\s.…·–—-]+$/gu, '')
      .trim();
    let despues = fila.texto.slice(coincidencia.index + original.length).trim();
    if (letras.test(antes) && despues) {
      const recortada = filaSinDecoracion(fila, coincidencia);
      if (recortada) {
        fila = recortada;
        despues = '';
      }
    }
    const titulo =
      letras.test(antes) && !despues
        ? fila
        : !antes && !despues
          ? tituloEnFila(fila, titulos)
          : null;
    const nombre = titulo === fila ? antes : titulo?.texto;
    if (!nombre) continue;
    titulo.seccion = undefined;
    platos.push({ fila, titulo, nombre, original });
  }
  let otrasMonedas = false;
  for (const plato of platos) {
    const { fila, titulo, nombre, original } = plato;
    const categoria = cajas
      .filter(
        (t) =>
          t.y < titulo.y &&
          Math.abs(t.izquierda - titulo.izquierda) < Math.max(t.alto, titulo.alto) * 2 &&
          t.seccion,
      )
      .sort((a, b) => b.y - a.y)[0];
    const esEuro = /€|EUR/i.test(original);
    otrasMonedas ||= !esEuro;
    const descripcion = descripcionDelPlato(plato, platos, cajas);
    if (lineasConsumidas) asociaciones.push({ titulo, fila, nombre, descripcion, categoria });
    bruto.productos.push({
      nombre,
      categoria: categoria?.seccion ?? null,
      precio: original.match(/\d+(?:[.,]\d+)?/)[0],
      descripcion: descripcion.texto,
      cita: nombre + ' · ' + original,
      revisar: true,
    });
    const posiciones =
      ancho > 0 && alto > 0
        ? [
            {
              fuente: nombreArchivo,
              x: titulo.izquierda / ancho,
              y: titulo.y / alto,
              w:
                ((fila === titulo ? titulo.derecha : Math.max(titulo.derecha, fila.derecha)) -
                  titulo.izquierda) /
                ancho,
              h: titulo.alto / alto,
            },
          ]
        : [];
    originales.push({
      precioOriginal: original,
      legibilidadDescripcion: descripcion.legibilidad,
      posiciones,
    });
  }
  if (otrasMonedas)
    bruto.dudas.push(
      'La carta usa precios en otra moneda. Hemos copiado el importe sin convertirlo. Revisa los precios de venta en euros antes de crear la tienda.',
    );
  if (bruto.productos.length)
    bruto.dudas.push(
      'Revisa los nombres y los precios de ' + nombreArchivo + ' comparándolos con la foto.',
    );
  else bruto.dudas.push(noProductsDiagnostic(nombreArchivo));
  const lectura = normalizar(bruto, nombreArchivo);
  lectura.productos.forEach((ficha, i) => {
    ficha.origenImagen = true;
    Object.assign(ficha, originales[i]);
    if (lineasConsumidas) {
      // Only count lines represented in a retained, non-truncated product.
      // A cropped row containing decoration has no original line index.
      const { titulo, fila, nombre, descripcion, categoria } = asociaciones[i];
      const asociadas = [];
      if (ficha.nombre === nombre) asociadas.push(titulo, fila);
      if (ficha.descripcion === descripcion.texto) asociadas.push(...descripcion.lineas);
      if (categoria && ficha.categoria === categoria.seccion)
        asociadas.push(...(categoria.partesSeccion ?? [categoria]));
      for (const linea of asociadas) {
        if (Number.isSafeInteger(linea.indice)) lineasConsumidas.add(linea.indice);
      }
    }
  });
  if (ancho > 0 && alto > 0) {
    const lineasAuxiliares = cajas.filter(
      (l) => l.texto.length <= 120 && letras.test(l.texto) && l.precios.length === 0,
    );
    lectura.zonasOCR = {
      [nombreArchivo]: lineasAuxiliares.slice(0, 220).map((linea) => ({
        texto: linea.texto,
        x: linea.izquierda / ancho,
        y: linea.y / alto,
        w: (linea.derecha - linea.izquierda) / ancho,
      })),
    };
  }
  return lectura;
}

// Recover small description text only within a geometrically anchored row.
// The caller rereads pixels inside these rectangles; no description is inferred.
export function regionesDescripcion(resultado, productos) {
  const { ancho, alto, lineas } = resultado;
  if (!(ancho > 0) || !(alto > 0)) return [];
  if (!Array.isArray(lineas)) return [];
  const cajas = lineas.map(caja).filter(Boolean);
  identificarSecciones(cajas);
  const monedas = lineas
    .flatMap((l) => l.words ?? [])
    .filter((p) => [...String(p.text).matchAll(importe)].length && p.height >= 4);
  const anclas = productos.flatMap((producto, index) => {
    const pos = producto.posiciones?.[0];
    if (!pos || ![pos.x, pos.y, pos.w, pos.h].every(Number.isFinite) || pos.w <= 0 || pos.h <= 0)
      return [];
    return [
      { producto, index, x: pos.x * ancho, y: pos.y * alto, w: pos.w * ancho, h: pos.h * alto },
    ];
  });
  return anclas.flatMap(({ producto, index, x, y, w, h }) => {
    if (producto.descripcion || h < 4 || w < h * 2) return [];
    // A word box may cover part of the next line. The price on that same row
    // provides a tighter baseline when available.
    const candidatasMoneda = monedas
      .filter(
        (p) =>
          Math.abs(p.y + p.height / 2 - (y + h / 2)) <= Math.max(h, p.height) * 0.6 &&
          p.x >= x &&
          p.x + p.width <= x + w + h &&
          p.height >= 4,
      )
      .sort((a, b) => b.x - a.x);
    const moneda = candidatasMoneda[0];
    const escala = moneda ? Math.min(h, moneda.height) : h;
    const comienzo = Math.ceil(moneda ? Math.min(y + h, moneda.y + moneda.height) : y + h) + 1;
    const limites = [
      ...anclas
        .filter(
          (otra) =>
            otra.index !== index && otra.y > y && Math.abs(otra.x - x) < Math.max(h, otra.h) * 2,
        )
        .map((otra) => otra.y),
      ...cajas
        .filter(
          (l) =>
            (l.seccion || bloques.test(clave(l.texto))) &&
            l.y > y + h * 0.5 &&
            l.derecha > x - escala * 0.3 &&
            l.izquierda < x + w + escala * 0.25,
        )
        .map((l) => l.y),
    ];
    const fin = Math.floor(Math.min(alto, comienzo + escala * 4.5, ...limites.map((v) => v - 2)));
    const izquierda = Math.max(0, Math.floor(x - escala * 0.3));
    const derecha = Math.min(ancho, Math.ceil(x + w + escala * 0.25));
    if (fin - comienzo < escala * 0.6 || derecha - izquierda < escala * 2) return [];
    return [
      {
        index,
        x: izquierda,
        y: comienzo,
        width: derecha - izquierda,
        height: fin - comienzo,
        scale: Math.min(4, Math.max(1, 32 / escala)),
      },
    ];
  });
}
