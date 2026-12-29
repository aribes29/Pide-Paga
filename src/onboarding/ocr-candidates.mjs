import { interpretarImagen, noProductsDiagnostic } from './ocr-interpretar.mjs';
import { acotar } from './catalogo.mjs';
import { leerTexto } from './texto.mjs';

export const maxText = 20_000;

const lineKey = (text) => text.trim().replace(/\s+/gu, ' ');

function resolvedTextLines(lines, text, consumed) {
  if (!consumed.size) return new Set();
  const geometryCounts = new Map();
  const consumedCounts = new Map();
  const textCounts = new Map();
  const increment = (counts, key) => counts.set(key, (counts.get(key) ?? 0) + 1);
  lines.forEach((line, index) => {
    if (typeof line?.text !== 'string') return;
    const key = lineKey(line.text);
    increment(geometryCounts, key);
    if (consumed.has(index)) increment(consumedCounts, key);
  });
  for (const line of text.split(/\r\n|[\r\n\u2028\u2029]/u)) increment(textCounts, lineKey(line));
  // Identical text can also appear on an unrelated part of the menu. Only
  // suppress it when every occurrence is explained by an actual association.
  return new Set(
    [...consumedCounts].flatMap(([key, count]) =>
      key && count === geometryCounts.get(key) && count === textCounts.get(key) ? [key] : [],
    ),
  );
}

export function extractCandidates(lines, text, width, height, source) {
  const consumed = new Set();
  const reading = interpretarImagen(
    { lineas: lines, ancho: width, alto: height },
    source,
    consumed,
  );
  const boundedText = text.slice(0, maxText);
  const resolved = resolvedTextLines(lines, boundedText, consumed);
  // Reuse the text reader for explicitly labelled store metadata. Never introduce
  // a second product for the same OCR reading or silently validate OCR prices.
  const labelled = leerTexto(boundedText, source, {
    lineaYaAsociada: (line) => resolved.has(lineKey(line)),
  });
  reading.tienda = {
    ...reading.tienda,
    ...Object.fromEntries(
      Object.entries(labelled.tienda).filter(([k, v]) => v && (k !== 'tipo' || v !== 'otro')),
    ),
  };
  reading.horario = labelled.horario;
  reading.horarioConflictos = labelled.horarioConflictos;
  reading.servicio = labelled.servicio;
  if (!reading.productos.length && labelled.productos.length) {
    const absence = acotar(noProductsDiagnostic(source), 280);
    reading.dudas = reading.dudas.filter((duda) => duda !== absence);
    reading.productos = labelled.productos.map((p) => ({
      ...p,
      verificar: true,
      origenImagen: true,
    }));
    reading.dudas.push(source + ': revisa los nombres y los precios reconocidos.');
  }
  reading.dudas = [...new Set([...(reading.dudas || []), ...(labelled.dudas || [])])];
  for (const product of reading.productos) product.verificar = true;
  return reading;
}
