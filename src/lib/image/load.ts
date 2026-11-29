export class ImageLoadError extends Error {
  constructor(cause?: unknown) {
    super('No puedo leer esta foto; expórtala como JPG', { cause })
    this.name = 'ImageLoadError'
  }
}

export const MAX_PHOTO_SIDE = 4096

/**
 * Lee la foto con la orientación EXIF aplicada y la reduce para que su lado
 * largo no pase de `maxSide`. Si el navegador no sabe leerla (p. ej. HEIC en
 * un navegador de escritorio), lanza ImageLoadError.
 */
export async function loadImageForRectify(file: Blob, maxSide = MAX_PHOTO_SIDE): Promise<ImageBitmap> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch (err) {
    throw new ImageLoadError(err)
  }

  const longSide = Math.max(bitmap.width, bitmap.height)
  if (longSide <= maxSide) return bitmap

  const scale = maxSide / longSide
  const resizeWidth = Math.round(bitmap.width * scale)
  const resizeHeight = Math.round(bitmap.height * scale)
  bitmap.close()

  let resized: ImageBitmap
  try {
    resized = await createImageBitmap(file, {
      imageOrientation: 'from-image',
      resizeWidth,
      resizeHeight,
      resizeQuality: 'high',
    })
  } catch (err) {
    throw new ImageLoadError(err)
  }

  // Algunos navegadores (Safari) ignoran resizeWidth/resizeHeight: reducir dibujando.
  if (resized.width === resizeWidth && resized.height === resizeHeight) return resized
  const canvas = new OffscreenCanvas(resizeWidth, resizeHeight)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new ImageLoadError()
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(resized, 0, 0, resizeWidth, resizeHeight)
  resized.close()
  return canvas.transferToImageBitmap()
}

/** URL para mostrar un bitmap (ya girado según EXIF) en pantalla. */
export async function bitmapToUrl(bitmap: ImageBitmap, quality = 0.85): Promise<string> {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new ImageLoadError()
  ctx.drawImage(bitmap, 0, 0)
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality })
  return URL.createObjectURL(blob)
}

/** Copia de un bitmap: enderezar en el worker consume el original. */
export function cloneBitmap(bitmap: ImageBitmap): Promise<ImageBitmap> {
  return createImageBitmap(bitmap)
}
