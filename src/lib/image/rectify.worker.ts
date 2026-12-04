import type { Mat3 } from '../geometry/homography.ts'
import { enhancePixels } from './enhance.ts'
import { rectifyPixels, type Rect } from './rectify.ts'

export const JPEG_QUALITY = 0.85

type Request = { bitmap: ImageBitmap; h: Mat3; out: Rect }

const ctx = self as unknown as {
  onmessage: ((ev: MessageEvent<Request>) => void) | null
  postMessage: (msg: { blob?: Blob; enhanced?: Blob; error?: string }) => void
}

ctx.onmessage = async (ev) => {
  try {
    const { bitmap, h, out } = ev.data
    const srcCanvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const srcCtx = srcCanvas.getContext('2d')
    if (!srcCtx) throw new Error('Sin canvas 2D')
    srcCtx.drawImage(bitmap, 0, 0)
    bitmap.close()
    const src = srcCtx.getImageData(0, 0, srcCanvas.width, srcCanvas.height)

    const result = rectifyPixels(src, h, out)

    const outCanvas = new OffscreenCanvas(out.w, out.h)
    const outCtx = outCanvas.getContext('2d')
    if (!outCtx) throw new Error('Sin canvas 2D')
    const encode = async (data: Uint8ClampedArray) => {
      outCtx.putImageData(new ImageData(new Uint8ClampedArray(data), out.w, out.h), 0, 0)
      return outCanvas.convertToBlob({ type: 'image/jpeg', quality: JPEG_QUALITY })
    }
    const blob = await encode(result.data)
    enhancePixels(result)
    ctx.postMessage({ blob, enhanced: await encode(result.data) })
  } catch (err) {
    ctx.postMessage({ error: err instanceof Error ? err.message : String(err) })
  }
}
