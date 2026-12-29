import { combinar } from './catalogo.mjs';
import {
  interpretarImagen,
  regionesDescripcion,
  regionesCategoria,
  categoriaEnRecorte,
} from './ocr-interpretar.mjs';
import { leerTexto } from './texto.mjs';
import { safeImageDimensions } from './web-identity.js';

const assets = '/mis-tiendas/nueva/importar/ocr-assets/v1/';
const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];
const maxFiles = 5;
const maxBytes = 10 * 1024 * 1024;
const maxPages = 5;
const maxBatchPages = 12;
const maxText = 20_000;
const maxDimension = 2600;
const maxPixels = 5_000_000;
const decoder = new TextDecoder('utf-8', { fatal: true });

function deadline(promise, ms, stop) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => {
        stop?.();
        reject(new Error('Tiempo de análisis agotado.'));
      }, ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

function recognizedLines(blocks, width, height) {
  const lines = [];
  for (const block of blocks ?? [])
    for (const paragraph of block.paragraphs ?? [])
      for (const line of paragraph.lines ?? []) {
        const words = (line.words ?? []).slice(0, 100).flatMap(({ text, bbox, confidence }) => {
          if (!bbox || typeof text !== 'string' || !text.trim()) return [];
          const { x0, y0, x1, y1 } = bbox;
          if (
            ![x0, y0, x1, y1].every(Number.isFinite) ||
            x0 < 0 ||
            y0 < 0 ||
            x1 > x0 + width ||
            y1 > y0 + height ||
            x1 <= x0 ||
            y1 <= y0 ||
            x0 >= width ||
            y0 >= height
          )
            return [];
          return [
            {
              text: text.slice(0, 120),
              confidence: Number.isFinite(confidence) ? confidence : 0,
              x: x0,
              y: y0,
              width: Math.min(width, x1) - x0,
              height: Math.min(height, y1) - y0,
            },
          ];
        });
        if (words.length)
          lines.push({
            text: words
              .map((w) => w.text)
              .join(' ')
              .slice(0, 500),
            words,
          });
        if (lines.length >= 800) return lines;
      }
  return lines;
}

// PDF.js coordinates are transformed to the same top-left convention as image OCR.
// A single row may contain separate title and price spans.
function pdfLines(content, viewport) {
  const parts = [];
  for (const item of content.items.slice(0, 4000)) {
    if (
      typeof item.str !== 'string' ||
      !item.str.trim() ||
      !item.transform ||
      item.transform.length !== 6
    )
      continue;
    const [x, y] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
    const height = Math.abs(item.height),
      width = Math.abs(item.width);
    if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) continue;
    const top = Math.max(0, y - height);
    if (x < 0 || x >= viewport.width || top >= viewport.height) continue;
    parts.push({
      text: item.str.trim().slice(0, 500),
      x,
      y: top,
      width: Math.min(width, viewport.width - x),
      height: Math.min(height, viewport.height - top),
    });
  }
  const rows = [];
  for (const word of parts.sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows.at(-1);
    if (row && Math.abs(row.y - word.y) <= Math.max(3, Math.min(row.height, word.height) * 0.45))
      row.words.push(word);
    else rows.push({ y: word.y, height: word.height, words: [word] });
  }
  return rows.slice(0, 800).map((row) => {
    // Group text fragments on a visual row; preserve geometry for title and price matching.
    const words = row.words.sort((a, b) => a.x - b.x);
    return {
      text: words
        .map((w) => w.text)
        .join(' ')
        .slice(0, 500),
      words: words.slice(0, 100),
    };
  });
}

function extractCandidates(lines, text, width, height, source) {
  const reading = interpretarImagen({ lineas: lines, ancho: width, alto: height }, source);
  // Reuse the text reader for explicitly labelled store metadata. Never introduce
  // a second product for the same OCR reading or silently validate OCR prices.
  const labelled = leerTexto(text.slice(0, maxText), source);
  reading.tienda = {
    ...reading.tienda,
    ...Object.fromEntries(
      Object.entries(labelled.tienda).filter(([k, v]) => v && (k !== 'tipo' || v !== 'otro')),
    ),
  };
  reading.horario = labelled.horario;
  reading.horarioConflictos = labelled.horarioConflictos;
  reading.dudas = [...new Set([...(reading.dudas || []), ...(labelled.dudas || [])])];
  reading.servicio = labelled.servicio;
  if (!reading.productos.length && labelled.productos.length) {
    reading.productos = labelled.productos.map((p) => ({
      ...p,
      verificar: true,
      origenImagen: true,
    }));
    reading.dudas.push(source + ': revisa los nombres y los precios reconocidos.');
  }
  for (const product of reading.productos) product.verificar = true;
  return reading;
}

function limitedCanvas(width, height, enlargement = 1) {
  const scale = Math.min(
    enlargement,
    maxDimension / Math.max(width, height),
    Math.sqrt(maxPixels / (width * height)),
  );
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  return canvas;
}

function descriptionSheets(regions) {
  const sheets = [];
  const pad = 14;
  let sheet = { widths: 1, height: pad, regions: [] };
  for (const region of regions) {
    const scale = Math.min(
      region.scale,
      (maxDimension - pad * 2) / Math.max(region.width, region.height),
      Math.sqrt(maxPixels / ((region.width + pad * 2) * (region.height + pad * 2))),
    );
    const width = Math.max(1, Math.round(region.width * scale));
    const height = Math.max(1, Math.round(region.height * scale));
    const sheetWidth = Math.max(sheet.widths, width + pad * 2);
    const sheetHeight = sheet.height + height + pad;
    if (
      sheet.regions.length &&
      (sheetHeight > maxDimension || sheetWidth * sheetHeight > maxPixels)
    ) {
      sheets.push(sheet);
      if (sheets.length === 2) return sheets;
      sheet = { widths: 1, height: pad, regions: [] };
    }
    sheet.regions.push({
      ...region,
      targetX: pad,
      targetY: sheet.height,
      targetWidth: width,
      targetHeight: height,
    });
    sheet.widths = Math.max(sheet.widths, width + pad * 2);
    sheet.height += height + pad;
  }
  if (sheet.regions.length) sheets.push(sheet);
  return sheets;
}

function drawDescriptionSheet(source, sheet) {
  const canvas = document.createElement('canvas');
  canvas.width = sheet.widths;
  canvas.height = sheet.height;
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  for (const region of sheet.regions) {
    ctx.drawImage(
      source,
      region.x,
      region.y,
      region.width,
      region.height,
      region.targetX,
      region.targetY,
      region.targetWidth,
      region.targetHeight,
    );
  }
  // Increase legibility of light gray text; work only with transient pixels.
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const gray =
      0.2126 * pixels.data[i] + 0.7152 * pixels.data[i + 1] + 0.0722 * pixels.data[i + 2];
    const value = Math.round(((gray - 115) * 255) / 130);
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value;
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}

function recoverDescriptions(products, sheet, blocks) {
  const lines = recognizedLines(blocks, sheet.widths, sheet.height);
  for (const region of sheet.regions) {
    const candidate = lines
      .map((line) =>
        line.words.filter(
          (w) =>
            w.x >= region.targetX - 2 &&
            w.x + w.width <= region.targetX + region.targetWidth + 2 &&
            w.y + w.height / 2 >= region.targetY &&
            w.y + w.height / 2 <= region.targetY + region.targetHeight &&
            w.confidence >= 20,
        ),
      )
      .filter((words) => words.length >= 2 || (words.length === 1 && words[0].confidence >= 75))
      .map((words) => ({ text: words.map((w) => w.text).join(' '), y: words[0].y }))
      .filter(
        (line) =>
          !/[€$£]|\b(?:USD|EUR|GBP)\b/u.test(line.text) &&
          /\p{Ll}/u.test(line.text) &&
          (line.text.match(/\p{L}{2,}/gu) ?? []).length >= 1,
      )
      .sort((a, b) => a.y - b.y)
      .map((l) => l.text.trim())
      .join(' ')
      .replace(/(\p{L})[-\u00ad]\s+(\p{Ll})/gu, '$1$2')
      .slice(0, 800);
    if ((candidate.match(/\p{L}{2,}/gu) ?? []).length >= 3 && !products[region.index].descripcion) {
      products[region.index].descripcion = candidate;
      products[region.index].legibilidadDescripcion = 10;
      products[region.index].verificar = true;
    }
  }
}

function signature(buffer) {
  const b = new Uint8Array(buffer);
  if (b.length >= 5 && String.fromCharCode(...b.subarray(0, 5)) === '%PDF-')
    return 'application/pdf';
  if (b.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => b[i] === v))
    return 'image/png';
  if (b.length >= 3 && b[0] === 255 && b[1] === 216 && b[2] === 255) return 'image/jpeg';
  if (
    b.length >= 12 &&
    String.fromCharCode(...b.subarray(0, 4)) === 'RIFF' &&
    String.fromCharCode(...b.subarray(8, 12)) === 'WEBP'
  )
    return 'image/webp';
  return null;
}

function normalizeSource(name) {
  return (
    String(name || 'Carta')
      .trim()
      .slice(0, 100) || 'Carta'
  );
}

export async function analyzeBrowserFiles(
  files,
  text,
  { language = 'es', progress = () => {} } = {},
) {
  if (files.length > maxFiles || files.reduce((total, file) => total + file.size, 0) > maxBytes)
    throw new Error('Elige hasta cinco archivos que sumen como máximo 10 MB.');
  const pasted = text.trim();
  if (pasted.length > maxText || /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/u.test(pasted))
    throw new Error('Un campo supera la longitud permitida o contiene caracteres no admitidos.');
  const readings = pasted ? [leerTexto(pasted, 'Texto pegado')] : [];
  const issues = [],
    photoFiles = [],
    references = [];
  let workerPromise,
    workerFailed = false,
    pdfModule,
    processedPages = 0;
  let activeWorker;
  const stopWorker = () => {
    workerFailed = true;
    if (activeWorker) void activeWorker.terminate().catch(() => {});
  };
  async function getWorker() {
    if (workerFailed) throw Error('OCR no disponible');
    if (!workerPromise) {
      progress('Preparando el lector de imágenes en tu navegador…');
      const moduleUrl = assets + 'tesseract.mjs';
      workerPromise = import(moduleUrl)
        .then(async ({ default: tesseract }) => {
          const langs =
            language === 'ca'
              ? ['cat', 'spa', 'eng']
              : language === 'en'
                ? ['eng', 'spa', 'cat']
                : ['spa', 'cat', 'eng'];
          return tesseract.createWorker(langs, 1, {
            workerPath: assets + 'worker.min.js',
            corePath: assets + 'tesseract-core-lstm.js',
            langPath: assets.replace(/\/$/, ''),
            workerBlobURL: false,
            cacheMethod: 'none',
            logger: () => {},
          });
        })
        .then((instance) => {
          activeWorker = instance;
          if (workerFailed) {
            void instance.terminate().catch(() => {});
            throw Error('OCR no disponible');
          }
          return instance;
        });
    }
    return deadline(workerPromise, 45_000, stopWorker);
  }
  async function recognizeCanvas(canvas, source) {
    const worker = await getWorker();
    const started = performance.now();
    const remaining = () => Math.max(1, 45_000 - (performance.now() - started));
    const read = async (target, mode) => {
      await deadline(
        worker.setParameters({ tessedit_pageseg_mode: mode }),
        remaining(),
        stopWorker,
      );
      const { data } = await deadline(
        worker.recognize(target, {}, { text: true, blocks: true }),
        remaining(),
        stopWorker,
      );
      return data;
    };
    progress('Reconociendo el texto de la carta…');
    // Automatic page segmentation finds separated columns, unlike the usual
    // single-block mode, which assumes a photo-heavy menu is one paragraph.
    let data = await read(canvas, '3');
    let lines = recognizedLines(data.blocks, canvas.width, canvas.height);
    let reading = extractCandidates(lines, data.text ?? '', canvas.width, canvas.height, source);
    if (!reading.productos.length && remaining() > 5_000) {
      // Preserve the established path for a simple, uniform text block.
      data = await read(canvas, '6');
      lines = recognizedLines(data.blocks, canvas.width, canvas.height);
      reading = extractCandidates(lines, data.text ?? '', canvas.width, canvas.height, source);
    }
    // When the page reader sees priced rows but misses their heading, reread
    // only the small area immediately above the unclassified block. These
    // regions never contain the next row; only a uniquely detected printed
    // category can be assigned. Keep the same per-document time budget.
    const headings = regionesCategoria(
      { ancho: canvas.width, alto: canvas.height, lineas: lines },
      reading.productos,
    ).slice(0, 4);
    if (headings.length && remaining() > 5_000) {
      try {
        for (const heading of headings) {
          if (remaining() < 5_000) break;
          const [sheet] = descriptionSheets([heading]);
          if (!sheet) continue;
          const crop = drawDescriptionSheet(canvas, sheet);
          try {
            const recognized = await read(crop, '6');
            const categoria = categoriaEnRecorte(
              recognizedLines(recognized.blocks, crop.width, crop.height),
            );
            if (categoria) {
              for (const index of heading.indices) {
                if (!reading.productos[index].categoria) {
                  reading.productos[index].categoria = categoria;
                  reading.productos[index].verificar = true;
                }
              }
            }
          } finally {
            crop.width = crop.height = 1;
          }
        }
      } catch {
        // Preserve the extracted rows and leave unresolved categories editable.
        reading.dudas.push(source + ': no se han podido leer todas las categorías pequeñas.');
      }
    }
    const regions = regionesDescripcion(
      { lineas: lines, ancho: canvas.width, alto: canvas.height },
      reading.productos,
    ).slice(0, 40);
    // Gather only missing descriptions into at most two bounded contact
    // sheets. This raises text contrast and resolution without OCRing photos
    // again, inventing rows, or exceeding the original 45-second image budget.
    if (regions.length && remaining() > 5_000) {
      progress('Leyendo las descripciones pequeñas de la carta…');
      const sheets = descriptionSheets(regions);
      try {
        for (const sheet of sheets) {
          if (remaining() < 5_000) break;
          const detail = drawDescriptionSheet(canvas, sheet);
          try {
            const recognized = await read(detail, '3');
            recoverDescriptions(reading.productos, sheet, recognized.blocks);
          } finally {
            detail.width = detail.height = 1;
          }
        }
      } catch {
        // Keep the successfully extracted names/prices if the optional second
        // pass fails, instead of treating the complete document as unreadable.
        reading.dudas.push(source + ': no se han podido leer todas las descripciones pequeñas.');
      }
    }
    return reading;
  }
  async function analyzePDF(buffer, source, file) {
    const moduleUrl = assets + 'pdf.mjs';
    pdfModule ??= await import(moduleUrl);
    const pdfjs = pdfModule;
    pdfjs.GlobalWorkerOptions.workerSrc = assets + 'pdf.worker.mjs';
    const loading = pdfjs.getDocument({
      data: new Uint8Array(buffer),
      enableXfa: false,
      isEvalSupported: false,
      useSystemFonts: true,
      wasmUrl: assets + 'wasm/',
      maxImageSize: 16_000_000,
      canvasMaxAreaInBytes: maxPixels * 4,
      disableAutoFetch: true,
      disableStream: true,
      stopAtErrors: true,
    });
    try {
      const pdf = await deadline(
        loading.promise,
        20_000,
        () => void loading.destroy().catch(() => {}),
      );
      const limit = Math.min(pdf.numPages, maxPages, maxBatchPages - processedPages);
      if (limit < pdf.numPages)
        issues.push(
          source +
            ': se han leído como máximo cinco páginas por PDF y doce páginas por lote. Añade el resto por separado.',
        );
      for (let n = 1; n <= limit; n++) {
        processedPages++;
        const page = await deadline(
          pdf.getPage(n),
          15_000,
          () => void loading.destroy().catch(() => {}),
        );
        const name = source + ' · página ' + n;
        references.push([name, file]);
        try {
          const viewport = page.getViewport({ scale: 1 });
          if (
            !Number.isFinite(viewport.width) ||
            !Number.isFinite(viewport.height) ||
            viewport.width <= 0 ||
            viewport.height <= 0 ||
            viewport.width > 20000 ||
            viewport.height > 20000
          )
            throw Error('Página demasiado grande');
          const content = await deadline(
            page.getTextContent(),
            15_000,
            () => void loading.destroy().catch(() => {}),
          );
          const lines = pdfLines(content, viewport);
          if (lines.length) {
            const native = extractCandidates(
              lines,
              lines.map((l) => l.text).join('\n'),
              viewport.width,
              viewport.height,
              name,
            );
            // Retain every explicitly extracted product. Scanned or mixed pages
            // with insufficient text fall back to bounded OCR.
            if (native.productos.length) {
              readings.push(native);
              continue;
            }
          }
          progress('Leyendo una página escaneada del PDF…');
          const canvas = limitedCanvas(viewport.width * 2.5, viewport.height * 2.5);
          const rendering = page.render({
            viewport: page.getViewport({ scale: canvas.width / viewport.width }),
            canvas,
            annotationMode: 0,
            background: '#ffffff',
          });
          try {
            await deadline(rendering.promise, 25_000, () => rendering.cancel());
            const result = await recognizeCanvas(canvas, name);
            readings.push(result);
            // A small JPEG of the page supports review and photo crops; the PDF
            // itself is never sent to the server for OCR.
            const jpeg = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.76));
            if (jpeg && jpeg.size <= 2 * 1024 * 1024) {
              const pageFile = new File([jpeg], name, { type: 'image/jpeg' });
              photoFiles.push(pageFile);
              references.push([name, pageFile]);
            }
          } finally {
            canvas.width = canvas.height = 1;
          }
        } catch {
          issues.push(name + ': no se pudo leer. Prueba con una captura nítida o pega el texto.');
        } finally {
          page.cleanup();
        }
      }
    } finally {
      await loading.destroy().catch(() => {});
    }
  }
  try {
    for (const file of files) {
      const source = normalizeSource(file.name);
      const buffer = await file.arrayBuffer();
      const type = signature(buffer);
      references.push([source, file]);
      try {
        if (type === 'application/pdf') {
          if (processedPages >= maxBatchPages) {
            issues.push(source + ': se alcanzó el límite de páginas de este lote.');
            continue;
          }
          progress('Leyendo el PDF en tu navegador…');
          await analyzePDF(buffer, source, file);
        } else if (imageTypes.includes(type)) {
          if (!safeImageDimensions(buffer, type)) throw Error('Imagen demasiado grande');
          const normalized =
            file.name === source && file.type === type
              ? file
              : new File([buffer], source, { type });
          photoFiles.push(normalized);
          references.push([source, normalized]);
          const bitmap = await createImageBitmap(normalized);
          const canvas = limitedCanvas(bitmap.width, bitmap.height, 2);
          try {
            const ctx = canvas.getContext('2d', { alpha: false });
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            readings.push(await recognizeCanvas(canvas, source));
          } finally {
            bitmap.close();
            canvas.width = canvas.height = 1;
          }
        } else if (/\.txt$/i.test(file.name) && file.size <= 80_000) {
          readings.push(leerTexto(decoder.decode(buffer).slice(0, maxText), source));
        } else issues.push(source + ': formato no admitido.');
      } catch {
        issues.push(source + ': no se pudo leer. Prueba con una captura nítida o pega el texto.');
      }
    }
    const draft = combinar(readings);
    draft.dudas.push(...issues);
    if (issues.length)
      draft.ocrWarning =
        'Algunos archivos o páginas no se pudieron leer por completo. Revisa las dudas pendientes.';
    return { draft, photoFiles, references };
  } finally {
    if (activeWorker) await activeWorker.terminate().catch(() => {});
    else if (workerPromise) {
      workerFailed = true;
      void workerPromise.catch(() => {});
    }
  }
}
