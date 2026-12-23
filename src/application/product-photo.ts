import { maxPhotoBytes } from './photo-limit.ts';

export type PhotoType = 'image/jpeg' | 'image/png' | 'image/webp';

export type ProductPhoto = Readonly<{
  photo: ArrayBuffer | null;
  photoType: PhotoType | null;
}>;

type PhotoResult = { value: ProductPhoto } | { error: string };

export function imageType(b: Uint8Array): PhotoType | undefined {
  const matches = (bytes: readonly number[], offset = 0) =>
    bytes.every((v, i) => v === b[offset + i]);
  if (b.length > 12 && matches([255, 216, 255]) && matches([255, 217], b.length - 2))
    return 'image/jpeg';
  if (
    b.length >= 45 &&
    matches([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]) &&
    matches([0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130], b.length - 12)
  )
    return 'image/png';
  if (
    b.length >= 20 &&
    matches([82, 73, 70, 70]) &&
    matches([87, 69, 66, 80, 86, 80, 56], 8) &&
    [32, 76, 88].includes(b[15]) &&
    new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(4, true) === b.length - 8
  )
    return 'image/webp';
}

/** Valida el archivo recibido; no forma parte del modelo de negocio de producto. */
export async function readProductPhoto(form: FormData): Promise<PhotoResult> {
  const photos = form.getAll('photo');
  const entry = photos[0];
  const file = typeof entry === 'string' ? undefined : entry;

  if (
    photos.length > 1 ||
    (typeof entry === 'string' && entry !== '') ||
    (file && file.size > maxPhotoBytes)
  ) {
    return { error: 'Selecciona una foto de hasta 1,5 MB.' };
  }
  if (file && file.size === 0 && file.name) {
    return { error: 'La foto está vacía. Elige otra o deja el campo sin rellenar.' };
  }

  const photo = file?.size ? await file.arrayBuffer() : null;
  const photoType = photo ? imageType(new Uint8Array(photo)) : null;

  if (photo && (!photoType || photoType !== file?.type)) {
    return { error: 'Usa una foto válida en formato JPEG, PNG o WebP.' };
  }

  return { value: { photo, photoType: photoType ?? null } };
}
