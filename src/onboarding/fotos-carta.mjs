import { clave } from './catalogo.mjs';

const saturacion = (r, g, b) => Math.max(r, g, b) - Math.min(r, g, b);

function medirTextura(rgba, ancho, x, y, derecha, abajo) {
  let color = 0;
  let variacion = 0;
  let total = 0;
  for (let fila = y; fila < abajo - 1; fila++) {
    for (let col = x; col < derecha - 1; col++) {
      const i = (fila * ancho + col) * 4;
      const [r, g, b] = [rgba[i], rgba[i + 1], rgba[i + 2]];
      if (saturacion(r, g, b) >= 24) {
        color++;
        const horizontal =
          Math.abs(r - rgba[i + 4]) + Math.abs(g - rgba[i + 5]) + Math.abs(b - rgba[i + 6]);
        const j = i + ancho * 4;
        const vertical =
          Math.abs(r - rgba[j]) + Math.abs(g - rgba[j + 1]) + Math.abs(b - rgba[j + 2]);
        if (
          (horizontal >= 48 && saturacion(rgba[i + 4], rgba[i + 5], rgba[i + 6]) >= 24) ||
          (vertical >= 48 && saturacion(rgba[j], rgba[j + 1], rgba[j + 2]) >= 24)
        )
          variacion++;
      }
      total++;
    }
  }
  return total > 0 && color >= total * 0.23 && variacion >= total * 0.075;
}

function proporcionColor(data, width, x, y, derecha, abajo) {
  let coloreados = 0;
  let total = 0;
  for (let fila = y; fila < abajo; fila += 2) {
    for (let col = x; col < derecha; col += 2) {
      const i = (fila * width + col) * 4;
      if (saturacion(data[i], data[i + 1], data[i + 2]) >= 34) coloreados++;
      total++;
    }
  }
  return coloreados / total;
}

export function localizarFotos({ data, width, height }) {
  const lado = Math.min(width, height);
  const paso = Math.max(5, Math.round(lado / 55));
  const cols = Math.ceil(width / paso);
  const filas = Math.ceil(height / paso);
  const mascara = new Uint8Array(cols * filas);
  const indice = (x, y) => y * cols + x;
  for (let y = 0; y < filas; y++) {
    for (let x = 0; x < cols; x++) {
      if (
        medirTextura(
          data,
          width,
          x * paso,
          y * paso,
          Math.min(width, (x + 1) * paso),
          Math.min(height, (y + 1) * paso),
        )
      ) {
        mascara[indice(x, y)] = 1;
      }
    }
  }
  // El cierre de un bloque de separación une texturas de la misma foto.
  const agrupada = new Uint8Array(mascara.length);
  for (let i = 0; i < mascara.length; i++) {
    if (!mascara[i]) continue;
    const x = i % cols;
    const y = Math.floor(i / cols);
    for (let dy = -1; dy <= 1; dy++) {
      if (y + dy < 0 || y + dy >= filas) continue;
      for (let dx = -1; dx <= 1; dx++) {
        if (x + dx >= 0 && x + dx < cols) agrupada[indice(x + dx, y + dy)] = 1;
      }
    }
  }
  const zonas = [];
  for (let inicio = 0; inicio < agrupada.length; inicio++) {
    if (!agrupada[inicio]) continue;
    const cola = [inicio];
    agrupada[inicio] = 0;
    const caja = { izq: cols, der: -1, sup: filas, inf: -1 };
    let celdas = 0;
    for (let n = 0; n < cola.length; n++) {
      const i = cola[n];
      const x = i % cols;
      const y = Math.floor(i / cols);
      if (mascara[i]) {
        caja.izq = Math.min(caja.izq, x);
        caja.der = Math.max(caja.der, x);
        caja.sup = Math.min(caja.sup, y);
        caja.inf = Math.max(caja.inf, y);
        celdas++;
      }
      for (const [nx, ny] of [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ]) {
        if (nx < 0 || nx >= cols || ny < 0 || ny >= filas) continue;
        const vecino = indice(nx, ny);
        if (!agrupada[vecino]) continue;
        agrupada[vecino] = 0;
        cola.push(vecino);
      }
    }
    const w = (caja.der - caja.izq + 1) * paso;
    const h = (caja.inf - caja.sup + 1) * paso;
    if (
      w < lado * 0.1 ||
      h < lado * 0.11 ||
      w / h > 4 ||
      h / w > 3 ||
      (celdas * paso ** 2) / (w * h) < 0.24
    )
      continue;
    const x = Math.max(0, (caja.izq - 1) * paso);
    const y = Math.max(0, (caja.sup - 1) * paso);
    const derecha = Math.min(width, (caja.der + 2) * paso);
    const abajo = Math.min(height, (caja.inf + 2) * paso);
    if (proporcionColor(data, width, x, y, derecha, abajo) < 0.14) continue;
    zonas.push({
      x: x / width,
      y: y / height,
      w: (derecha - x) / width,
      h: (abajo - y) / height,
      parcial: derecha === width || abajo === height || x === 0 || y === 0,
    });
  }
  return zonas
    .sort((a, b) => b.w * b.h - a.w * a.h)
    .slice(0, 12)
    .sort((a, b) => a.y - b.y);
}

function textoCorto(valor) {
  return clave(valor)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function sugerenciasParaFoto(foto, productos) {
  const referencias = foto.referencias ?? [foto];
  const cerca = [];
  for (const producto of productos) {
    const titulo = textoCorto(producto.nombre);
    const hayPie =
      titulo.length >= 5 &&
      referencias.some((ref) => (ref.pies ?? []).some((pie) => textoCorto(pie) === titulo));
    const distancias = referencias.flatMap((ref) =>
      (producto.posiciones ?? []).flatMap((p) => {
        if (p.fuente !== ref.fuente) return [];
        const separacionHorizontal = Math.max(0, ref.x - p.x - p.w, p.x - ref.x - ref.w);
        const separacionVertical = Math.max(0, ref.y - p.y - p.h, p.y - ref.y - ref.h);
        if (separacionVertical > ref.h * 0.2 || separacionHorizontal > 0.48) return [];
        return [Math.abs(p.y + p.h / 2 - ref.y - ref.h / 2) / ref.h + separacionHorizontal * 0.7];
      }),
    );
    const distancia = Math.min(...distancias);
    if (hayPie || Number.isFinite(distancia))
      cerca.push({ producto, indicio: hayPie ? 'pie' : 'posición', distancia });
  }
  return cerca
    .sort(
      (a, b) =>
        Number(b.indicio === 'pie') - Number(a.indicio === 'pie') || a.distancia - b.distancia,
    )
    .slice(0, 4);
}

function compararHuellas(a, b) {
  let error = 0;
  for (let i = 0; i < a.length; i++) error += Math.abs(a[i] - b[i]);
  return error / a.length;
}

export function combinarRecortes(recortes) {
  const ordenados = [...recortes].sort(
    (a, b) => Number(a.parcial) - Number(b.parcial) || b.superficie - a.superficie,
  );
  const finales = [];
  for (const foto of ordenados) {
    const previa = finales
      .filter((a) => {
        if (a.fuente === foto.fuente || a.referencias.some((ref) => ref.fuente === foto.fuente))
          return false;
        const proporcion = foto.aspecto && a.aspecto ? foto.aspecto / a.aspecto : 1;
        return proporcion >= 0.66 && proporcion <= 1.5;
      })
      .map((a) => ({ foto: a, diferencia: compararHuellas(a.huella, foto.huella) }))
      .sort((a, b) => a.diferencia - b.diferencia)[0];
    if (!previa || previa.diferencia >= (foto.parcial ? 27 : 23)) finales.push(foto);
    else previa.foto.referencias.push(...foto.referencias);
  }
  return finales
    .slice(0, 18)
    .map(({ huella, superficie, aspecto, ...foto }) => foto)
    .sort((a, b) => a.fuente.localeCompare(b.fuente) || a.y - b.y);
}

function lienzo(ancho, alto) {
  return Object.assign(document.createElement('canvas'), { width: ancho, height: alto });
}

export async function extraerFotos(archivos, zonasOCR) {
  const recortes = [];
  let fallos = 0;
  for (const archivo of archivos) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(archivo.type)) continue;
    let bitmap;
    try {
      bitmap = await createImageBitmap(archivo);
      if (bitmap.width * bitmap.height > 60_000_000) throw new Error('Imagen demasiado grande');
      const escala = Math.min(1, 960 / Math.max(bitmap.width, bitmap.height));
      const muestra = lienzo(
        Math.max(1, Math.round(bitmap.width * escala)),
        Math.max(1, Math.round(bitmap.height * escala)),
      );
      const ctx = muestra.getContext('2d', { willReadFrequently: true });
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bitmap, 0, 0, muestra.width, muestra.height);
      const regiones = localizarFotos(ctx.getImageData(0, 0, muestra.width, muestra.height));
      const fuente = archivo.name.trim().slice(0, 120);
      for (const zona of regiones) {
        const w = bitmap.width * zona.w;
        const h = bitmap.height * zona.h;
        const tam = Math.min(1, 680 / Math.max(w, h));
        const foto = lienzo(Math.round(w * tam), Math.round(h * tam));
        const canvas = foto.getContext('2d', { willReadFrequently: true });
        canvas.imageSmoothingQuality = 'high';
        canvas.drawImage(
          bitmap,
          bitmap.width * zona.x,
          bitmap.height * zona.y,
          w,
          h,
          0,
          0,
          foto.width,
          foto.height,
        );
        const huella = huellaDeColor(canvas.getImageData(0, 0, foto.width, foto.height));
        const pies = (zonasOCR?.[fuente] ?? [])
          .filter(
            (linea) =>
              linea.y >= zona.y + zona.h - 0.006 &&
              linea.y <= zona.y + zona.h + 0.025 &&
              linea.x >= zona.x - 0.02 &&
              linea.x + linea.w <= zona.x + zona.w + 0.02,
          )
          .map((linea) => linea.texto);
        const referencia = { ...zona, fuente, pies };
        recortes.push({
          ...referencia,
          referencias: [referencia],
          huella,
          superficie: w * h,
          aspecto: w / h,
          id: crypto.randomUUID(),
          imagen: foto.toDataURL('image/webp', 0.82),
        });
      }
    } catch {
      fallos++;
    } finally {
      bitmap?.close();
    }
  }
  return { fotos: combinarRecortes(recortes), fallos };
}

function huellaDeColor({ data, width, height }) {
  const celdas = 10;
  const valores = [];
  for (let fila = 0; fila < celdas; fila++) {
    for (let col = 0; col < celdas; col++) {
      const inicioY = Math.floor((height * fila) / celdas);
      const finY = Math.floor((height * (fila + 1)) / celdas);
      const inicioX = Math.floor((width * col) / celdas);
      const finX = Math.floor((width * (col + 1)) / celdas);
      const suma = [0, 0, 0];
      let total = 0;
      for (let y = inicioY; y < finY; y++) {
        for (let x = inicioX; x < finX; x++) {
          const i = (y * width + x) * 4;
          suma[0] += data[i];
          suma[1] += data[i + 1];
          suma[2] += data[i + 2];
          total++;
        }
      }
      valores.push(...suma.map((v) => Math.round(v / Math.max(1, total))));
    }
  }
  return valores;
}
