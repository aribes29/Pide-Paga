import {
  acotar,
  clave,
  tipoDeclarado,
  reglas,
  servicios,
  camposTienda,
  normalizar,
  combinar,
} from './catalogo.mjs';
import { createTextHoursReader } from './horario-texto.mjs';

export const MAX_BYTES = 10 * 1024 * 1024;
export const MAX_ARCHIVOS = 5;
const MAX_TEXTO = 20000;
const decoder = new TextDecoder('utf-8', { fatal: true });

export const ejemplo = `Nombre: Gelateria de la Plaça
Tipo: Heladería
Dirección: Plaça del Mercadal, Reus
Teléfono: 977 000 000
Recogida: Sí
Domicilio: No
Mesas: Sí
Lunes: 16:00–21:00
Martes: 16:00–21:00

# Tarrinas
Tarrina pequeña — 3,50 € — Leche, nata y azúcar
Tarrina grande — 5,00 € — Leche, nata y azúcar
Extra: Salsa de chocolate — 0,70 €

# Sorbetes
Sorbete de limón — 3,90 € — Agua, limón y azúcar
Sorbete de mango — 4,10 € — Agua, mango y azúcar`;

export function leerTexto(texto, fuente, { lineaYaAsociada = () => false } = {}) {
  const bruto = {
    tienda: { horario: Array(7).fill(null) },
    servicio: {},
    productos: [],
    dudas: [],
    extrasGlobales: [],
  };
  const diccionario = {
    nombre: 'nombre',
    comercio: 'nombre',
    tienda: 'nombre',
    restaurante: 'nombre',
    'nombre del comercio': 'nombre',
    'nombre de la tienda': 'nombre',
    comerc: 'nombre',
    botiga: 'nombre',
    'store name': 'nombre',
    'business name': 'nombre',
    'nom du commerce': 'nombre',
    geschaftsname: 'nombre',
    winkelnaam: 'nombre',
    direccion: 'direccion',
    telefono: 'telefono',
    correo: 'email',
    email: 'email',
    whatsapp: 'whatsapp',
    descripcion: 'descripcion',
    'contacto reservas': 'reservaContacto',
  };
  const controles = {
    domicilio: 'domicilio',
    recogida: 'recogida',
    puntos: 'puntos',
    mesas: 'mesas',
    reservas: 'reservas',
  };
  const ajustes = {
    zona: 'zona',
    radio: 'radio',
    gastos: 'gastos',
    'envio gratis': 'envioGratis',
    'pedido minimo': 'minimo',
    antelacion: 'antelacion',
  };
  // A plain menu commonly uses headings without Markdown. Recognise common
  // headings, not arbitrary unmatched lines (which remain for human review).
  const encabezados = new Set([
    'entrantes',
    'entrants',
    'entradas',
    'aperitivos',
    'tapas',
    'raciones',
    'para compartir',
    'ensaladas',
    'amanides',
    'sopas',
    'principales',
    'platos principales',
    'plats principals',
    'primeros',
    'segundos',
    'carnes',
    'pescados',
    'pasta',
    'pastas',
    'pizzas',
    'hamburguesas',
    'bocadillos',
    'sandwiches',
    'postres',
    'helados',
    'bebidas',
    'begudes',
    'vinos',
    'cervezas',
    'cocteles',
    'cafes',
    'desayunos',
    'tarrinas',
    'starters',
    'appetizers',
    'main courses',
    'mains',
    'desserts',
    'drinks',
    'beverages',
    'cocktails',
    'mocktails',
    'sin alcohol',
    "chef's special",
    "chef's specials",
    'chefs special',
    'chefs specials',
    'specials',
    'especialidades',
    'especialidades del chef',
    'sugerencias del chef',
    'entrees',
    'plats',
    'plats principaux',
    'boissons',
    'vorspeisen',
    'hauptgerichte',
    'nachspeisen',
    'getranke',
    'voorgerechten',
    'hoofdgerechten',
    'nagerechten',
    'dranken',
  ]);
  const horarios = createTextHoursReader(bruto.tienda.horario, bruto.dudas);
  let categoria = '';
  for (const linea of texto
    .split(/\r\n|[\r\n\u2028\u2029]/u)
    .map((x) => x.trim())
    .filter(Boolean)) {
    if (linea.startsWith('#')) {
      categoria = acotar(linea.replace(/^#+\s*/, ''), 100);
      continue;
    }
    if (horarios.read(linea)) continue;
    const propiedad = /^([^:]{1,28}):\s*(.+)$/.exec(linea);
    if (propiedad) {
      const campo = clave(propiedad[1]);
      const valor = propiedad[2];
      if (Object.hasOwn(diccionario, campo)) {
        bruto.tienda[diccionario[campo]] = valor;
        continue;
      }
      if (Object.hasOwn(controles, campo)) {
        const dato = clave(valor);
        bruto.servicio[controles[campo]] = dato === 'si' ? true : dato === 'no' ? false : null;
        if (dato !== 'si' && dato !== 'no') bruto.dudas.push(linea);
        continue;
      }
      if (Object.hasOwn(ajustes, campo)) {
        bruto.servicio[ajustes[campo]] = valor.replace(/\s*€\s*$/, '');
        continue;
      }
      if (['categoria', 'category', 'categorie', 'kategorie'].includes(campo)) {
        categoria = acotar(valor, 100);
        continue;
      }
      if (campo === 'tipo') {
        bruto.tienda.tipo = tipoDeclarado(valor);
        continue;
      }
    }
    if (encabezados.has(clave(linea.replace(/:\s*$/, '')).replace(/[’‘]/g, "'"))) {
      categoria = acotar(linea.replace(/:\s*$/, ''), 100);
      continue;
    }
    // Preserve the literal price evidence. A bare decimal is a candidate,
    // not a verified currency; normalizar keeps it pending confirmation.
    const fila =
      /^(.*?)\s*[—–-]\s*((?:€\s*)?\d{1,5}(?:[,.]\d{1,2})?(?:\s*(?:€|EUR))?)(?:\s*[—–-]\s*(.+))?$/iu.exec(
        linea,
      ) ??
      /^(.*?)\s+((?:€\s*\d{1,5}(?:[,.]\d{1,2})?|\d{1,5}(?:[,.]\d{1,2})?\s*(?:€|EUR)|\d{1,5}[,.]\d{1,2}))$/iu.exec(
        linea,
      );
    // A numeric suffix before a dash may be a price range, not part of
    // the product name. Keep the explicit zero-alcohol label exception.
    const etiquetaSinAlcohol =
      fila &&
      /(?:^|\s)0[,.]0\s*$/.test(fila[1]) &&
      /^\s+[—–]\s+/.test(linea.slice(fila[1].length)) &&
      /€|EUR/iu.test(fila[2]);
    const posibleRango =
      fila &&
      ((!etiquetaSinAlcohol &&
        (/\d[,.]\d{1,2}\s*$/.test(fila[1]) ||
          (/\d(?:[,.]\d{1,2})?(?:\s*(?:€|EUR))?\s*$/iu.test(fila[1]) &&
            /^\s*[—–-]/.test(linea.slice(fila[1].length))))) ||
        /^\s*(?:€\s*)?\d{1,5}(?:[,.]\d{1,2})?(?:\s*(?:€|EUR))?\s*$/iu.test(fila[3] ?? ''));
    const precioDudoso =
      posibleRango ||
      /(?:^|\s)[-−]\d/.test(linea) ||
      (fila && /(?:[$£¥]|\b(?:USD|GBP|CHF|JPY|CAD|AUD|MXN|COP|ARS|BRL)\b)/iu.test(fila[1]));
    if (!fila || !fila[1].trim() || !/\p{L}/u.test(fila[1]) || precioDudoso) {
      // OCR may have associated a fragment that the plain-text reader cannot
      // resolve alone. Never hide a labelled field or a price validation doubt.
      if (propiedad || precioDudoso || !lineaYaAsociada(linea))
        bruto.dudas.push(acotar(linea, 250));
      continue;
    }
    const [, nombre, precioOriginal, ingredientes] = fila;
    const precio = precioOriginal.replace(/€|EUR/giu, '').trim();
    if (/^extra:\s*/i.test(nombre)) {
      if (!/€|EUR/iu.test(precioOriginal)) {
        bruto.dudas.push(acotar(linea, 250));
        continue;
      }
      bruto.extrasGlobales.push({ nombre: nombre.replace(/^extra:\s*/i, ''), precio });
    } else {
      bruto.productos.push({
        nombre,
        precio,
        precioOriginal,
        descripcion: ingredientes,
        categoria,
        cita: linea,
        revisar: false,
      });
    }
  }
  const horarioConflictos = horarios.finish();
  const lectura = normalizar(bruto, fuente);
  if (horarioConflictos.length) lectura.horarioConflictos = horarioConflictos;
  return lectura;
}

const string = { type: ['string', 'null'] };
const boolean = { type: ['boolean', 'null'] };
const object = (properties) => ({
  type: 'object',
  additionalProperties: false,
  properties,
  required: Object.keys(properties),
});
const list = (items) => ({ type: 'array', items });
const strings = (names) => Object.fromEntries(names.map((nombre) => [nombre, string]));
const extra = object({ nombre: string, precio: string });
