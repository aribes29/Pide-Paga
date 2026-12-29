import {
  acotar,
  clave,
  dias,
  tipoDeclarado,
  reglas,
  servicios,
  camposTienda,
  normalizar,
  combinar,
} from './catalogo.mjs';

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

export function leerTexto(texto, fuente) {
  const bruto = {
    tienda: { horario: Array(7).fill(null) },
    servicio: {},
    productos: [],
    dudas: [],
    extrasGlobales: [],
  };
  const diccionario = {
    nombre: 'nombre',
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
  let categoria = '';
  for (const linea of texto
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)) {
    if (linea.startsWith('#')) {
      categoria = acotar(linea.replace(/^#+\s*/, ''), 100);
      continue;
    }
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
      if (campo === 'tipo') {
        bruto.tienda.tipo = tipoDeclarado(valor);
        continue;
      }
      const dia = dias.findIndex((nombre) => clave(nombre) === campo);
      if (dia >= 0) {
        bruto.tienda.horario[dia] = valor;
        continue;
      }
    }
    const fila = /^(.*?)\s*[—–-]\s*(\d{1,5}(?:[,.]\d{1,2})?)\s*€(?:\s*[—–-]\s*(.+))?$/.exec(linea);
    if (!fila) {
      bruto.dudas.push(acotar(linea, 250));
      continue;
    }
    const [, nombre, precio, ingredientes] = fila;
    const precioOriginal =
      /^\s*[—–-]\s*(\d{1,5}(?:[,.]\d{1,2})?\s*(?:€|EUR)?)/iu
        .exec(linea.slice(nombre.length))?.[1]
        ?.trim() || precio;
    if (/^extra:\s*/i.test(nombre)) {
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
  return normalizar(bruto, fuente);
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
