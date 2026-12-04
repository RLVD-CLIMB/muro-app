/** Lado mayor de la copia pequeña: basta para una miniatura ampliada a la zona del bloque */
export const THUMB_MAX_SIDE = 1024

const cache = new Map<string, Promise<string | null>>()

/** Pasa a gris y oscurece, como el modo foco del muro (el color queda para las presas marcadas) */
export function darken(px: Uint8ClampedArray) {
  for (let i = 0; i < px.length; i += 4) {
    const v = (0.2126 * px[i]! + 0.7152 * px[i + 1]! + 0.0722 * px[i + 2]!) * 0.55
    px[i] = v
    px[i + 1] = v
    px[i + 2] = v
  }
}

async function make(src: string): Promise<string> {
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.src = src
  await img.decode()
  const k = Math.min(1, THUMB_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(img.naturalWidth * k)
  canvas.height = Math.round(img.naturalHeight * k)
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
  darken(data.data)
  ctx.putImageData(data, 0, 0)
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.8))
  if (!blob) throw new Error('sin imagen')
  return URL.createObjectURL(blob)
}

/**
 * Copia pequeña, en gris y oscurecida, de la foto de un panel; una sola vez por foto y sesión.
 * Así cada miniatura de la lista no decodifica la foto entera (hasta 4096 px) con un filtro.
 * null si no se puede hacer (sin CORS, navegador viejo): entonces se usa la foto con filtro.
 */
export function thumbUrl(src: string): Promise<string | null> {
  let p = cache.get(src)
  if (!p) {
    p = make(src).catch(() => null)
    cache.set(src, p)
  }
  return p
}
