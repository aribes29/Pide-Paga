import { interpretarImagen, noProductsDiagnostic } from './ocr-interpretar.mjs';
import { acotar } from './catalogo.mjs';
import { leerTexto } from './texto.mjs';

export const maxText = 20_000;

export function extractCandidates(lines, text, width, height, source) {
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
