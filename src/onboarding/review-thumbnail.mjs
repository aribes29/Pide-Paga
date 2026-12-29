/** Only show the raster image already assigned to this draft product.
 * Candidates from external websites and unassigned crops are not yet photos.
 */
export function reviewThumbnail(product) {
  if (
    typeof product?.foto !== 'string' ||
    !/^data:image\/(?:jpeg|png|webp);base64,/i.test(product.foto)
  )
    return null;
  const image = document.createElement('img');
  image.className = 'review-product-thumbnail';
  image.alt = ''; // The adjacent product name identifies this image.
  image.width = 40;
  image.height = 40;
  image.decoding = 'async';
  image.loading = 'lazy';
  image.addEventListener('error', () => image.remove(), { once: true });
  image.src = product.foto;
  return image;
}
