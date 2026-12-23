import { maxPhotoBytes } from './application/photo-limit.ts';

const formats = new Set(['image/jpeg', 'image/png', 'image/webp']);
const maxInputBytes = 30_000_000;
const maxPixels = 60_000_000;
const targetBytes = Math.floor(maxPhotoBytes * 0.94);
const plans = [
  { edge: 1600, quality: 0.86 },
  { edge: 1600, quality: 0.72 },
  { edge: 1280, quality: 0.75 },
  { edge: 1024, quality: 0.7 },
  { edge: 768, quality: 0.65 },
] as const;

export function fitPhoto(width: number, height: number, edge: number): [number, number] {
  const scale = Math.min(1, edge / Math.max(width, height));
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
}
const encode = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

export async function preparePhoto(file: File): Promise<File> {
  if (!formats.has(file.type)) throw new Error('Usa una foto en formato JPEG, PNG o WebP.');
  if (file.size <= maxPhotoBytes) return file;
  if (file.size > maxInputBytes)
    throw new Error('La foto supera los 30 MB y este dispositivo no puede prepararla aquí.');
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap)
    throw new Error('No se pudo abrir la foto. Comprueba que sea un JPEG, PNG o WebP válido.');
  const canvas = document.createElement('canvas');
  try {
    if (bitmap.width * bitmap.height > maxPixels)
      throw new Error('La foto tiene demasiados píxeles para reducirla en este dispositivo.');
    const draw = canvas.getContext('2d', { alpha: false });
    if (!draw) throw new Error('Este navegador no ha podido preparar la foto.');
    // Use JPEG for small uploads and paint transparency on white.
    for (const { edge, quality } of plans) {
      const [width, height] = fitPhoto(bitmap.width, bitmap.height, edge);
      canvas.width = width;
      canvas.height = height;
      draw.fillStyle = '#fff';
      draw.fillRect(0, 0, width, height);
      draw.drawImage(bitmap, 0, 0, width, height);
      const encoded = await encode(canvas, 'image/jpeg', quality);
      if (encoded?.type === 'image/jpeg' && encoded.size > 0 && encoded.size <= targetBytes)
        return new File([encoded], 'foto-producto.jpg', { type: encoded.type });
    }
    throw new Error('No se pudo reducir la foto lo suficiente en este navegador.');
  } finally {
    bitmap.close();
    canvas.width = 1;
    canvas.height = 1;
  }
}

export async function prepareExtraPhoto(
  file: File,
): Promise<{ file: File; preview: HTMLCanvasElement }> {
  if (!formats.has(file.type)) throw new Error('Usa una foto en formato JPEG, PNG o WebP.');
  if (!file.size) throw new Error('La foto está vacía.');
  if (file.size > maxInputBytes)
    throw new Error('La foto supera los 30 MB y este dispositivo no puede prepararla aquí.');
  if (typeof createImageBitmap !== 'function')
    throw new Error('Este navegador no puede preparar la foto. Prueba con otro navegador.');
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap)
    throw new Error('No se pudo abrir la foto. Comprueba que sea un JPEG, PNG o WebP válido.');
  const canvas = document.createElement('canvas'),
    preview = document.createElement('canvas');
  try {
    if (bitmap.width * bitmap.height > maxPixels)
      throw new Error('La foto tiene demasiados píxeles para reducirla en este dispositivo.');
    const side = Math.min(bitmap.width, bitmap.height);
    canvas.width = canvas.height = Math.min(320, side);
    const draw = canvas.getContext('2d', { alpha: false });
    if (!draw) throw new Error('Este navegador no ha podido preparar la foto.');
    draw.fillStyle = '#fff';
    draw.fillRect(0, 0, canvas.width, canvas.height);
    draw.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    // Always upload the cropped raster, not the original or its metadata.
    let encoded = await encode(canvas, 'image/webp', 0.82);
    if (encoded?.type !== 'image/webp') encoded = await encode(canvas, 'image/jpeg', 0.84);
    if (
      !encoded ||
      !encoded.size ||
      encoded.size > targetBytes ||
      !['image/webp', 'image/jpeg'].includes(encoded.type)
    )
      throw new Error('No se pudo reducir la foto lo suficiente en este navegador.');
    preview.width = preview.height = 88;
    preview.getContext('2d')?.drawImage(canvas, 0, 0, 88, 88);
    return {
      file: new File(
        [encoded],
        encoded.type === 'image/webp' ? 'foto-extra.webp' : 'foto-extra.jpg',
        { type: encoded.type },
      ),
      preview,
    };
  } finally {
    bitmap.close();
    canvas.width = canvas.height = 1;
  }
}

/** Prepare a web header without retaining original metadata or cropping the stored image. */
export async function prepareHeaderPhoto(file: File): Promise<File> {
  if (!formats.has(file.type) || !file.size || file.size > maxInputBytes)
    throw new Error('Elige un JPEG, PNG o WebP de hasta 30 MB.');
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error('No se pudo abrir la imagen de cabecera.');
  const canvas = document.createElement('canvas');
  try {
    if (bitmap.width * bitmap.height > maxPixels)
      throw new Error('La imagen tiene demasiados píxeles para prepararla.');
    const draw = canvas.getContext('2d', { alpha: false });
    if (!draw) throw new Error('No se pudo preparar la imagen en este navegador.');
    for (const { edge, quality } of plans) {
      const [width, height] = fitPhoto(bitmap.width, bitmap.height, edge);
      canvas.width = width;
      canvas.height = height;
      draw.fillStyle = '#fff';
      draw.fillRect(0, 0, width, height);
      draw.drawImage(bitmap, 0, 0, width, height);
      let blob = await encode(canvas, 'image/webp', quality);
      if (blob?.type !== 'image/webp') blob = await encode(canvas, 'image/jpeg', quality);
      if (
        blob?.size &&
        blob.size <= targetBytes &&
        ['image/webp', 'image/jpeg'].includes(blob.type)
      )
        return new File([blob], blob.type === 'image/webp' ? 'cabecera.webp' : 'cabecera.jpg', {
          type: blob.type,
        });
    }
    throw new Error('No se pudo reducir la cabecera lo suficiente.');
  } finally {
    bitmap.close();
    canvas.width = canvas.height = 1;
  }
}
