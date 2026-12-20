/** El código de pared que lleva un QR del cartel (`…?codigo=123456`), o seis cifras sueltas */
export const codeFromQr = (text: string) => /(?:[?&]codigo=|^)(\d{6})(?!\d)/.exec(text)?.[1] ?? null

/**
 * Lee el código de una foto del cartel. Con foto y no con vídeo en directo: la hace la cámara del propio móvil,
 * sin permisos de la web. jsQR y no BarcodeDetector: Safari no lo tiene.
 */
export async function codeFromPhoto(file: Blob): Promise<string | null> {
  const [{ default: jsQR }, image] = await Promise.all([import('jsqr'), createImageBitmap(file)])
  const canvas = document.createElement('canvas')
  // A dos tamaños: la foto entera a veces trae demasiado detalle y otras el QR sale pequeño
  for (const side of [1000, 2000]) {
    const k = Math.min(1, side / Math.max(image.width, image.height))
    canvas.width = Math.round(image.width * k)
    canvas.height = Math.round(image.height * k)
    const g = canvas.getContext('2d', { willReadFrequently: true })!
    g.drawImage(image, 0, 0, canvas.width, canvas.height)
    const qr = jsQR(g.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)
    const code = qr && codeFromQr(qr.data)
    if (code) return code
  }
  return null
}
