import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, readFile, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { clave, normalizar } from './catalogo.mjs';

const extensiones = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const script = fileURLToPath(new URL('./ocr-windows.ps1', import.meta.url));

export async function leerImagenWindows(buffer, tipo) {
  const carpeta = await mkdtemp(join(tmpdir(), 'pide-paga-ocr-'));
  const entrada = join(carpeta, 'carta.' + extensiones[tipo]);
  const salida = join(carpeta, 'lectura.json');
  try {
    await writeFile(entrada, buffer);
    await new Promise((resolve, reject) => {
      const ejecutable = join(
        process.env.SystemRoot || 'C:/Windows',
        'System32',
        'WindowsPowerShell',
        'v1.0',
        'powershell.exe',
      );
      const proceso = spawn(
        ejecutable,
        [
          '-NoProfile',
          '-NonInteractive',
          '-File',
          script,
          '-ImagePath',
          entrada,
          '-OutputPath',
          salida,
        ],
        { stdio: 'ignore', windowsHide: true, signal: AbortSignal.timeout(25000) },
      );
      proceso.once('error', () =>
        reject(new Error('No se pudo iniciar el lector de imágenes de Windows.')),
      );
      proceso.once('close', (codigo) => {
        if (codigo === 0) resolve();
        else
          reject(
            new Error(
              'Windows no pudo leer la imagen. Prueba con un JPEG o PNG nítido y comprueba el idioma de OCR instalado.',
            ),
          );
      });
    });
    return JSON.parse(await readFile(salida, 'utf8'));
  } finally {
    await Promise.allSettled([unlink(entrada), unlink(salida)]);
    await rmdir(carpeta).catch(() => {});
  }
}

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
    y,
    alto,
    centro: y + alto / 2,
    izquierda: Math.min(...palabras.map((p) => p.x)),
    derecha: Math.max(...palabras.map((p) => p.x + p.width)),
    precios: [...linea.text.matchAll(importe)],
  };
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
  if (escala <= 0) return { texto: '', legibilidad: 0 };
  const mismoBloque = (linea) => Math.abs(linea.izquierda - titulo.izquierda) <= escala * 2.5;
  const barreras = [
    ...platos.filter((otro) => otro !== plato).map((otro) => otro.titulo),
    ...cajas.filter(
      (linea) => secciones.has(clave(linea.texto)) || bloques.test(clave(linea.texto)),
    ),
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
  if (!texto) return { texto, legibilidad: 0 };
  const alturaMedia = seleccionadas.reduce((total, x) => total + x.alto, 0) / seleccionadas.length;
  const ruido = (texto.match(/[\p{So}\uFFFD]|[|;)](?=\p{L})/gu) ?? []).length;
  const legibilidad = alturaMedia + Math.min(3, seleccionadas.length) * 2 - ruido * 3;
  return { texto, legibilidad };
}

export function interpretarImagen(resultado, nombreArchivo) {
  const lineas = Array.isArray(resultado) ? resultado : resultado?.lineas;
  const ancho = resultado?.ancho;
  const alto = resultado?.alto;
  const bruto = { tienda: {}, productos: [], dudas: [] };
  const cajas = Array.isArray(lineas) ? lineas.map(caja).filter(Boolean) : [];
  bruto.tienda.nombre = nombreDeclarado(cajas);
  const categorias = new Set(cajas.map((l) => secciones.get(clave(l.texto))));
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
  const platos = [];
  for (const fila of cajas.filter((l) => l.precios.length === 1)) {
    const coincidencia = fila.precios[0];
    const original = coincidencia[0];
    const antes = fila.texto
      .slice(0, coincidencia.index)
      .replace(/[\s.…·–—-]+$/gu, '')
      .trim();
    const despues = fila.texto.slice(coincidencia.index + original.length).trim();
    const titulo =
      letras.test(antes) && !despues
        ? fila
        : !antes && !despues
          ? tituloEnFila(fila, titulos)
          : null;
    const nombre = titulo === fila ? antes : titulo?.texto;
    if (!nombre) continue;
    platos.push({ fila, titulo, nombre, original });
  }
  let otrasMonedas = false;
  for (const plato of platos) {
    const { fila, titulo, nombre, original } = plato;
    const categoria = titulos
      .filter(
        (t) =>
          t.y < titulo.y &&
          Math.abs(t.izquierda - titulo.izquierda) < Math.max(t.alto, titulo.alto) * 2 &&
          secciones.has(clave(t.texto)),
      )
      .sort((a, b) => b.y - a.y)[0];
    const esEuro = /€|EUR/i.test(original);
    otrasMonedas ||= !esEuro;
    const descripcion = descripcionDelPlato(plato, platos, cajas);
    bruto.productos.push({
      nombre,
      categoria: categoria ? secciones.get(clave(categoria.texto)) : null,
      precio: esEuro ? original.match(/\d+(?:[.,]\d+)?/)[0] : null,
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
      'La carta usa precios en otra moneda. Consulta el importe original en cada ficha e introduce su precio en euros.',
    );
  if (bruto.productos.length)
    bruto.dudas.push(
      'Revisa los nombres y los precios de ' + nombreArchivo + ' comparándolos con la foto.',
    );
  else
    bruto.dudas.push(
      nombreArchivo +
        ' · El lector local no ha podido asociar platos y precios. Prueba con una foto frontal y nítida.',
    );
  const lectura = normalizar(bruto, nombreArchivo);
  lectura.productos.forEach((ficha, i) => {
    ficha.origenImagen = true;
    Object.assign(ficha, originales[i]);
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
