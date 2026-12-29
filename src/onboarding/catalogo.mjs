export const tipos = {
  heladeria: 'Heladería',
  cafeteria: 'Cafetería',
  restaurante: 'Restaurante',
  pasteleria: 'Pastelería o panadería',
  hamburgueseria: 'Hamburguesería',
  cocteleria: 'Bar / coctelería',
  kebab: 'Kebab',
  bebidas: 'Licores y bebidas',
  fermentos: 'Tienda de fermentos',
  otro: 'Otros comercios',
};

export const plantillas = {
  noctiva: {
    nombre: 'NOCTIVA',
    color: '#563756',
    fondo: '#f4e3cd',
    categorias: ['Helados', 'Tarrinas y cucuruchos', 'Toppings'],
  },
  brasa: {
    nombre: 'Brasa & Barrio',
    color: '#7c2d12',
    fondo: '#fff0d9',
    categorias: ['Principales', 'Para compartir', 'Bebidas', 'Postres'],
  },
  general: {
    nombre: 'General',
    color: '#21594b',
    fondo: '#eaf3ed',
    categorias: ['Productos'],
  },
};

export const ajustesComunes = Object.freeze([
  'Métodos de entrega',
  'Contacto y equipo',
  'Formas de pago',
  'Horario',
  'Apariencia',
]);

// A category-specific profile may reuse the general storage template, without schema changes.
export function plantillaPara(tipo) {
  if (tipo === 'heladeria' || tipo === 'fermentos') return 'noctiva';
  if (['hamburgueseria', 'kebab'].includes(tipo)) return 'brasa';
  return 'general';
}

export function tipoDeclarado(valor) {
  const normalizado = clave(valor).replace(/\s*\/\s*/g, ' / ');
  if (
    [
      'bar',
      'cocteleria',
      'bar / cocteleria',
      'bar cocteleria',
      'cocktail bar',
      'chiringuito',
    ].includes(normalizado)
  )
    return 'cocteleria';
  return Object.keys(tipos).find((tipo) => clave(tipos[tipo]) === normalizado) ?? 'otro';
}

export const dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const camposTienda = [
  'nombre',
  'descripcion',
  'direccion',
  'telefono',
  'email',
  'whatsapp',
  'reservaContacto',
];
export const servicios = ['domicilio', 'recogida', 'puntos', 'mesas', 'reservas'];
export const reglas = ['zona', 'radio', 'gastos', 'envioGratis', 'minimo', 'antelacion'];

export const acotar = (valor, max = 160) =>
  typeof valor === 'string' ? valor.trim().slice(0, max) : '';
export const clave = (valor) =>
  acotar(valor, 300).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ');
const arreglo = (valor, max) => (Array.isArray(valor) ? valor.slice(0, max) : []);

export function centimos(valor, cero = false) {
  const match = /^(\d{1,5})(?:[,.](\d{1,2}))?$/.exec(acotar(valor, 32));
  if (!match) return null;
  const cantidad = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return cantidad > 0 || cero ? cantidad : null;
}

function extra(valor) {
  if (!valor || typeof valor !== 'object') return null;
  const nombre = acotar(valor.nombre, 100);
  if (!nombre) return null;
  return { nombre, precio: acotar(valor.precio, 32) };
}

export function normalizar(datos, fuente) {
  if (
    !datos ||
    typeof datos !== 'object' ||
    Array.isArray(datos) ||
    !Array.isArray(datos.productos) ||
    !Array.isArray(datos.dudas)
  ) {
    throw new Error('El análisis no devolvió un catálogo reconocible.');
  }
  const perfil = datos.tienda ?? {};
  const tienda = Object.fromEntries(
    camposTienda.map((campo) => [campo, acotar(perfil[campo], 240)]),
  );
  tienda.tipo = Object.hasOwn(tipos, perfil.tipo) ? perfil.tipo : 'otro';
  const horario = dias.map((_, i) => acotar(perfil.horario?.[i], 80));
  const servicio = Object.fromEntries(
    servicios.map((campo) => [
      campo,
      typeof datos.servicio?.[campo] === 'boolean' ? datos.servicio[campo] : null,
    ]),
  );
  for (const campo of reglas) servicio[campo] = acotar(datos.servicio?.[campo], 120);
  const dudas = arreglo(datos.dudas, 60)
    .map((duda) => acotar(duda, 280))
    .filter(Boolean);
  const productos = arreglo(datos.productos, 200).flatMap((item) => {
    const nombre = acotar(item?.nombre, 120);
    if (!nombre) {
      dudas.push('Se detectó una ficha sin nombre. Revisa ' + fuente + '.');
      return [];
    }
    const precio = acotar(item.precio, 32);
    const cita = acotar(item.cita, 250);
    const numero = precio.replace(',', '.');
    const preciosEnCita = [...cita.matchAll(/\b(\d{1,5}(?:[,.]\d{1,2})?)\s*€/g)].map((match) =>
      match[1].replace(',', '.'),
    );
    const verificar =
      centimos(precio) === null ||
      !preciosEnCita.includes(numero) ||
      !clave(cita).includes(clave(nombre)) ||
      item.revisar !== false;
    return [
      {
        nombre,
        precio,
        precioOriginal: acotar(item.precioOriginal, 80),
        ...(item.sinPrecioWeb === true && !precio && !item.precioOriginal
          ? { sinPrecioWeb: true }
          : {}),
        ...(item.precioConflicto === true ? { precioConflicto: true } : {}),
        cita,
        verificar,
        fuente,
        pagina:
          Number.isSafeInteger(item.pagina) && item.pagina > 0 && item.pagina <= 5
            ? item.pagina
            : null,
        categoria: acotar(item.categoria, 100),
        descripcion: acotar(item.descripcion, 800),
        ingredientes: acotar(item.ingredientes, 800),
        extras: arreglo(item.extras, 24).map(extra).filter(Boolean),
        ...(typeof item.webFotoUrl === 'string' && item.webFotoUrl.length <= 2000
          ? { webFotoUrl: item.webFotoUrl }
          : {}),
      },
    ];
  });
  return {
    tienda,
    horario,
    servicio,
    productos,
    dudas,
    extrasGlobales: arreglo(datos.extrasGlobales, 24).map(extra).filter(Boolean),
  };
}

export function combinar(lecturas) {
  const salida = normalizar({ productos: [], dudas: [] }, '');
  const zonasOCR = Object.create(null);
  const productos = new Map();
  const ambiguos = new Set();
  for (const lectura of lecturas) {
    for (const campo of [...camposTienda, 'tipo']) {
      const dato = lectura.tienda[campo];
      if (!dato || (campo === 'tipo' && dato === 'otro')) continue;
      const previo = salida.tienda[campo];
      if (ambiguos.has(campo)) continue;
      if (!previo || previo === 'otro') salida.tienda[campo] = dato;
      else if (clave(previo) !== clave(dato)) {
        salida.tienda[campo] = campo === 'tipo' ? 'otro' : '';
        ambiguos.add(campo);
        salida.dudas.push('Los archivos discrepan en ' + campo + '.');
      }
    }
    for (let i = 0; i < dias.length; i++) {
      // A blank caused by contradictory text is not an unspecified day.
      if (Array.isArray(lectura.horarioConflictos) && lectura.horarioConflictos.includes(i)) {
        salida.horario[i] = '';
        ambiguos.add(dias[i]);
        continue;
      }
      const dato = lectura.horario[i];
      if (!dato || ambiguos.has(dias[i])) continue;
      const previo = salida.horario[i];
      if (!previo) salida.horario[i] = dato;
      else if (clave(previo) !== clave(dato)) {
        salida.horario[i] = '';
        ambiguos.add(dias[i]);
        salida.dudas.push('Horario contradictorio para ' + dias[i] + '.');
      }
    }
    for (const campo of [...servicios, ...reglas]) {
      const dato = lectura.servicio[campo];
      if (dato === '' || dato === null || ambiguos.has(campo)) continue;
      const previo = salida.servicio[campo];
      if (previo === '' || previo === null) salida.servicio[campo] = dato;
      else if (previo !== dato) {
        salida.servicio[campo] = servicios.includes(campo) ? null : '';
        ambiguos.add(campo);
        salida.dudas.push('Los archivos discrepan en ' + campo + '.');
      }
    }
    for (const ficha of lectura.productos) {
      const nombre = clave(ficha.nombre);
      const base = (ficha.origenImagen ? 'imagen|' + nombre.replace(/\s/g, '') : nombre) + '|';
      let id = base + clave(ficha.categoria);
      if (ficha.origenImagen && !productos.has(id)) {
        const candidatas = [...productos].filter(
          ([key, p]) => key.startsWith(base) && (!p.categoria || !ficha.categoria),
        );
        if (candidatas.length === 1) id = candidatas[0][0];
      }
      // Al combinar web y OCR, fusionar solo nombre exacto y categoría compatible, si la coincidencia es única.
      if (!productos.has(id) && (ficha.origenWeb || ficha.origenImagen)) {
        const candidatas = [...productos].filter(
          ([, p]) =>
            ((ficha.origenWeb && p.origenImagen) || (p.origenWeb && ficha.origenImagen)) &&
            clave(p.nombre) === nombre &&
            (!p.categoria || !ficha.categoria || clave(p.categoria) === clave(ficha.categoria)),
        );
        if (candidatas.length === 1) id = candidatas[0][0];
        else if (candidatas.length > 1)
          salida.dudas.push(
            'Varias coincidencias web/carta para «' + ficha.nombre + '». Revísalas.',
          );
      }
      const anterior = productos.get(id);
      if (!anterior) productos.set(id, ficha);
      else {
        const precioA = centimos(anterior.precio),
          precioB = centimos(ficha.precio);
        const ausenciaA =
          anterior.sinPrecioWeb === true &&
          !anterior.precio &&
          !anterior.precioOriginal &&
          !anterior.precioConflicto;
        const ausenciaB =
          ficha.sinPrecioWeb === true &&
          !ficha.precio &&
          !ficha.precioOriginal &&
          !ficha.precioConflicto;
        const complementoPrecio =
          (ausenciaA && precioB !== null) || (ausenciaB && precioA !== null);
        const precioValido = ausenciaA ? ficha : anterior;
        const conflicto =
          Boolean(anterior.precioConflicto || ficha.precioConflicto) ||
          (!complementoPrecio &&
            (precioB !== precioA ||
              (ficha.precioOriginal &&
                anterior.precioOriginal &&
                clave(ficha.precioOriginal).replace(/\s/g, '') !==
                  clave(anterior.precioOriginal).replace(/\s/g, ''))));
        const esOCR = ficha.origenImagen && anterior.origenImagen;
        const referencia =
          esOCR &&
          ficha.descripcion &&
          (!anterior.descripcion || ficha.legibilidadDescripcion > anterior.legibilidadDescripcion)
            ? ficha
            : anterior;
        const diferencias = ['ingredientes', 'descripcion'].filter(
          (campo) =>
            anterior[campo] && ficha[campo] && clave(anterior[campo]) !== clave(ficha[campo]),
        );
        const categoria = anterior.categoria || ficha.categoria;
        const idFinal = id.slice(0, id.lastIndexOf('|') + 1) + clave(categoria);
        const mezclaWeb = Boolean(
          (ficha.origenWeb && anterior.origenImagen) || (anterior.origenWeb && ficha.origenImagen),
        );
        const mezclarFuentes =
          conflicto || complementoPrecio || mezclaWeb || (!esOCR && diferencias.length > 0);
        if (idFinal !== id) productos.delete(id);
        productos.set(idFinal, {
          ...anterior,
          nombre:
            ficha.nombre.split(' ').length > anterior.nombre.split(' ').length
              ? ficha.nombre
              : anterior.nombre,
          categoria,
          origenWeb: anterior.origenWeb || ficha.origenWeb,
          // Preserve an unambiguous product candidate across OCR merges; conflicting declarations invalidate it.
          webFotoUrl:
            anterior.webFotoAmbigua ||
            ficha.webFotoAmbigua ||
            (anterior.webFotoUrl && ficha.webFotoUrl && anterior.webFotoUrl !== ficha.webFotoUrl)
              ? undefined
              : anterior.webFotoUrl || ficha.webFotoUrl,
          webFotoSource: anterior.webFotoUrl ? anterior.webFotoSource : ficha.webFotoSource,
          webFoto:
            anterior.webFotoAmbigua ||
            ficha.webFotoAmbigua ||
            (anterior.webFotoUrl && ficha.webFotoUrl && anterior.webFotoUrl !== ficha.webFotoUrl)
              ? undefined
              : anterior.webFoto || ficha.webFoto,
          webFotoAmbigua: Boolean(
            anterior.webFotoAmbigua ||
              ficha.webFotoAmbigua ||
              (anterior.webFotoUrl && ficha.webFotoUrl && anterior.webFotoUrl !== ficha.webFotoUrl),
          ),
          origenImagen: anterior.origenImagen || ficha.origenImagen,
          posiciones: [...(anterior.posiciones ?? []), ...(ficha.posiciones ?? [])],
          ingredientes: anterior.ingredientes || ficha.ingredientes,
          descripcion: referencia.descripcion || ficha.descripcion,
          legibilidadDescripcion: referencia.legibilidadDescripcion,
          extras: unirExtras([...anterior.extras, ...ficha.extras]),
          precio: conflicto ? '' : complementoPrecio ? precioValido.precio : anterior.precio,
          precioOriginal: conflicto
            ? null
            : complementoPrecio
              ? precioValido.precioOriginal
              : referencia.precioOriginal || ficha.precioOriginal,
          sinPrecioWeb: ausenciaA && ausenciaB && !conflicto,
          precioConflicto: conflicto,
          ...(conflicto
            ? {
                precioConfirmado: false,
                preciosCandidatos: [
                  ...new Map(
                    [anterior, ficha]
                      .flatMap((p) =>
                        p.preciosCandidatos?.length
                          ? p.preciosCandidatos
                          : [
                              {
                                precio: p.precio || p.precioOriginal || '',
                                original: p.precioOriginal || '',
                                fuente: p.fuente || '',
                                cita: p.cita || '',
                              },
                            ],
                      )
                      .filter((p) => p.precio)
                      .map((p) => [p.precio + '|' + p.fuente, p]),
                  ).values(),
                ].slice(0, 12),
              }
            : {}),
          verificar: anterior.verificar || ficha.verificar || conflicto || diferencias.length > 0,
          cita: mezclarFuentes
            ? acotar([anterior.cita, ficha.cita].join(' / '), 250)
            : referencia.cita,
          fuente: mezclarFuentes
            ? acotar([anterior.fuente, ficha.fuente].join(' / '), 200)
            : referencia.fuente,
          pagina: mezclarFuentes ? null : referencia.pagina,
        });
        if (mezclarFuentes) salida.dudas.push('Revisa las versiones de «' + ficha.nombre + '».');
      }
    }
    if (lectura.webIdentity && !salida.webIdentity) salida.webIdentity = { ...lectura.webIdentity };
    salida.dudas.push(...lectura.dudas);
    salida.extrasGlobales.push(...lectura.extrasGlobales);
    Object.assign(zonasOCR, lectura.zonasOCR);
  }
  if (Object.keys(zonasOCR).length) salida.zonasOCR = zonasOCR;
  salida.productos = [...productos.values()];
  salida.extrasGlobales = unirExtras(salida.extrasGlobales);
  if (salida.productos.length > 200)
    salida.dudas.push('Se muestran los primeros 200 productos. Importa el resto por separado.');
  salida.productos = salida.productos.slice(0, 200);
  const horarioConflictos = dias.flatMap((dia, i) => (ambiguos.has(dia) ? [i] : []));
  if (horarioConflictos.length) salida.horarioConflictos = horarioConflictos;
  salida.dudas = [...new Set(salida.dudas)];
  salida.plantilla = plantillaPara(salida.tienda.tipo);
  return salida;
}

function unirExtras(valores) {
  const resultado = new Map();
  for (const item of valores) {
    const key = clave(item.nombre);
    const previo = resultado.get(key);
    resultado.set(
      key,
      previo && centimos(previo.precio, true) !== centimos(item.precio, true)
        ? { nombre: item.nombre, precio: '' }
        : item,
    );
  }
  return [...resultado.values()].slice(0, 24);
}

export function estadosPublicacion(productos) {
  const counts = new Map();
  for (const p of productos) {
    const id = clave(p.categoria) + '|' + clave(p.nombre);
    counts.set(id, (counts.get(id) || 0) + 1);
  }
  return productos.map((p) => {
    const category = clave(p.categoria);
    const duplicate = (counts.get(category + '|' + clave(p.nombre)) || 0) > 1;
    const valid = Boolean(
      clave(p.nombre) &&
        category &&
        category !== 'sin categoria' &&
        centimos(p.precio) !== null &&
        !duplicate &&
        (!p.precioConflicto || p.precioConfirmado === true) &&
        (!p.verificar || p.precioConfirmado === true) &&
        Array.isArray(p.extras) &&
        p.extras.length <= 8 &&
        p.extras.every((e) => clave(e.nombre) && centimos(e.precio, true) !== null),
    );
    return { valid, duplicate };
  });
}
// The progressive alta creates a catalog, not saleable stock. A blank or
// ambiguous price is zero until the merchant enters a confirmed EUR amount.
export function precioAlta(producto) {
  const count = centimos(producto.precio, true);
  if (count === null || (producto.precioConflicto && !producto.precioConfirmado)) return 0;
  const original = acotar(producto.precioOriginal, 80);
  if (!producto.precioConfirmado && original) {
    if (/[$£¥]|\b(?:USD|GBP|JPY|CHF|CAD|AUD|MXN|COP|ARS|BRL)\b/iu.test(original)) return 0;
    // Unlabelled numeric values are EUR candidates by the merchant's new
    // policy; an explicit but unknown money marker is not a conversion.
    if (!/€|\bEUR\b/iu.test(original) && centimos(original, true) === null) return 0;
  }
  return count;
}

export const categoriaAlta = (producto) => acotar(producto.categoria, 100) || 'Sin categoría';

export function estadosAlta(productos) {
  const counts = new Map();
  for (const p of productos) {
    const id = clave(categoriaAlta(p)) + '|' + clave(p.nombre);
    counts.set(id, (counts.get(id) || 0) + 1);
  }
  return productos.map((p) => {
    const duplicate = (counts.get(clave(categoriaAlta(p)) + '|' + clave(p.nombre)) || 0) > 1;
    const valid = Boolean(
      clave(p.nombre) &&
        !duplicate &&
        (!p.precioConflicto || p.precioConfirmado === true) &&
        Array.isArray(p.extras) &&
        p.extras.length <= 8 &&
        p.extras.every((e) => clave(e.nombre) && centimos(e.precio, true) !== null),
    );
    const price = precioAlta(p);
    return {
      valid,
      duplicate,
      price,
      pricePending: price === 0,
      needsReview: !valid || price === 0,
    };
  });
}
export function validarPublicacion(borrador) {
  const errores = [];
  if (!borrador.tienda.nombre.trim()) errores.push('Indica el nombre de la tienda.');
  if (
    ![
      'heladeria',
      'cafeteria',
      'restaurante',
      'pasteleria',
      'hamburgueseria',
      'fermentos',
      'cocteleria',
      'otro',
    ].includes(borrador.tienda.tipo)
  )
    errores.push('Selecciona uno de los tipos de tienda disponibles.');
  if (!borrador.progressive && !borrador.productos.length)
    errores.push('Añade al menos un producto.');
  const usados = new Set();
  let preciosOtraMoneda = 0;
  for (const p of borrador.progressive ? [] : borrador.productos) {
    if (!p.categoria?.trim() || p.categoria.trim().toLocaleLowerCase('es') === 'sin categoría')
      errores.push('Confirma la categoría de «' + (p.nombre || 'Producto sin nombre') + '».');
    const id = clave(p.categoria) + '|' + clave(p.nombre);
    if (
      p.nombre.trim() &&
      centimos(p.precio) === null &&
      p.precioOriginal &&
      !/€|EUR/i.test(p.precioOriginal)
    )
      preciosOtraMoneda++;
    else if (!p.nombre.trim() || centimos(p.precio) === null)
      errores.push(
        'Revisa el nombre y el precio de «' + (p.nombre || 'Producto sin nombre') + '».',
      );
    else if (usados.has(id))
      errores.push(
        'Ya hay una ficha con ese nombre y categoría. Distingue los tamaños en el nombre.',
      );
    usados.add(id);
    for (const e of p.extras) {
      if (!e.nombre.trim() || centimos(e.precio, true) === null)
        errores.push('Revisa el nombre y el precio de los extras de «' + p.nombre + '».');
    }
  }
  if (preciosOtraMoneda)
    errores.push(
      preciosOtraMoneda === 1
        ? 'Introduce el precio en euros del plato importado en otra moneda.'
        : 'Introduce los precios en euros de los ' +
            preciosOtraMoneda +
            ' platos importados en otra moneda.',
    );
  for (const e of borrador.extrasGlobales) {
    if (!e.nombre.trim() || centimos(e.precio, true) === null)
      errores.push('Revisa el nombre y el precio de los extras comunes.');
  }
  for (const campo of ['gastos', 'envioGratis', 'minimo']) {
    const valor = borrador.servicio[campo];
    if (valor && centimos(valor, campo !== 'envioGratis') === null)
      errores.push(
        'Revisa el importe de ' +
          { gastos: 'gastos de envío', envioGratis: 'envío gratis', minimo: 'pedido mínimo' }[
            campo
          ] +
          '.',
      );
  }
  if (borrador.servicio.domicilio === true && !borrador.tienda.direccion.trim())
    errores.push('Añade la dirección para el reparto a domicilio.');
  if (!borrador.confirmados)
    errores.push('Confirma que has revisado los productos, precios, ingredientes y servicios.');
  return [...new Set(errores)];
}
