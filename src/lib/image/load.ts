export class ImageLoadError extends Error {
  constructor(cause?: unknown) {
    super('No puedo leer esta foto; expórtala como JPG', { cause })
    this.name = 'ImageLoadError'
  }
}

export const MAX_PHOTO_SIDE = 4096

/** Marcas de los ficheros HEIC/HEIF (fotos del iPhone), en su cabecera «ftyp» */
const HEIC_BRANDS = ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1']

async function isHeic(file: Blob): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const text = String.fromCharCode(...head)
  return text.slice(4, 8) === 'ftyp' && HEIC_BRANDS.includes(text.slice(8, 12))
}

/**
 * El fichero tal cual si el navegador sabe abrirlo; si es HEIC y no sabe (Chrome), convertido a JPG
 * en el propio navegador. La librería solo se descarga cuando hace falta.
 */
async function readable(file: Blob): Promise<{ blob: Blob; bitmap: ImageBitmap }> {
  const open = async (blob: Blob) => ({ blob, bitmap: await createImageBitmap(blob, { imageOrientation: 'from-image' }) })
  try {
    return await open(file)
  } catch (err) {
    try {
      if (!(await isHeic(file))) throw err
      const { heicTo } = await import('heic-to')
      return await open(await heicTo({ blob: file, type: 'image/jpeg', quality: 0.92 }))
    } catch (cause) {
      throw new ImageLoadError(cause)
    }
  }
}

/**
 * Lee la foto con la orientación EXIF aplicada y la reduce para que su lado
 * largo no pase de `maxSide`. Admite HEIC aunque el navegador no lo abra.
 * Si no se puede leer, lanza ImageLoadError.
 */
export async function loadImageForRectify(file: Blob, maxSide = MAX_PHOTO_SIDE): Promise<ImageBitmap> {
  const { blob, bitmap } = await readable(file)

  const longSide = Math.max(bitmap.width, bitmap.height)
  if (longSide <= maxSide) return bitmap

  const scale = maxSide / longSide
  const resizeWidth = Math.round(bitmap.width * scale)
  const resizeHeight = Math.round(bitmap.height * scale)
  bitmap.close()

  let resized: ImageBitmap
  try {
    resized = await createImageBitmap(blob, {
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
