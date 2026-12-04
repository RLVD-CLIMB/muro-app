import { invertMat3, type Mat3 } from '../geometry/homography.ts'

/** Lo mínimo de ImageData que necesitamos (así se puede probar sin canvas). */
export type Pixels = { width: number; height: number; data: Uint8ClampedArray }

export type Rect = { x: number; y: number; w: number; h: number }

export const MAX_RECTIFIED_SIDE = 4096

/**
 * Rectángulo, en coordenadas enderezadas, que ocupa la foto entera tras aplicar `h`.
 * Si un lado pasa de `maxSide` (o la foto llega al horizonte y se va al infinito),
 * ese lado se recorta a `maxSide` centrado en `focus` (la zona de las 4 esquinas tocadas).
 */
export function rectifiedBounds(
  h: Mat3,
  srcW: number,
  srcH: number,
  focus?: Rect,
  maxSide = MAX_RECTIFIED_SIDE,
): Rect {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let unbounded = false
  for (const [x, y] of [[0, 0], [srcW, 0], [srcW, srcH], [0, srcH]] as const) {
    const w = h[6] * x + h[7] * y + h[8]
    if (w <= 1e-9) {
      unbounded = true
      continue
    }
    const u = (h[0] * x + h[1] * y + h[2]) / w
    const v = (h[3] * x + h[4] * y + h[5]) / w
    minX = Math.min(minX, u)
    maxX = Math.max(maxX, u)
    minY = Math.min(minY, v)
    maxY = Math.max(maxY, v)
  }
  if (unbounded) {
    minX = minY = -Infinity
    maxX = maxY = Infinity
  }

  const axis = (min: number, max: number, focusStart: number | undefined, focusLen: number | undefined) => {
    if (Number.isFinite(min) && Number.isFinite(max) && max - min <= maxSide) {
      const start = Math.floor(min)
      return { start, len: Math.ceil(max) - start }
    }
    const center = focusStart !== undefined && focusLen !== undefined
      ? focusStart + focusLen / 2
      : Number.isFinite(min) && Number.isFinite(max) ? (min + max) / 2 : 0
    return { start: Math.round(center - maxSide / 2), len: maxSide }
  }

  const ax = axis(minX, maxX, focus?.x, focus?.w)
  const ay = axis(minY, maxY, focus?.y, focus?.h)
  return { x: ax.start, y: ay.start, w: ax.len, h: ay.len }
}

/**
 * Endereza `src` con la homografía `h` (foto → muro) y devuelve el trozo `out`
 * del plano enderezado. Muestreo bilineal; lo que cae fuera de la foto queda transparente.
 */
export function rectifyPixels(src: Pixels, h: Mat3, out: Rect): Pixels {
  const inv = invertMat3(h)
  const [a, b, c, d, e, f, g, hh, i] = inv
  const sw = src.width
  const sh = src.height
  const s = src.data
  const dst = new Uint8ClampedArray(out.w * out.h * 4)

  for (let y = 0; y < out.h; y++) {
    const wy = y + out.y + 0.5
    for (let x = 0; x < out.w; x++) {
      const wx = x + out.x + 0.5
      const w = g * wx + hh * wy + i
      // Convención de centro de píxel: el píxel k ocupa [k, k+1)
      let sx = (a * wx + b * wy + c) / w - 0.5
      let sy = (d * wx + e * wy + f) / w - 0.5
      if (!(w > 0) || sx < -0.5 || sy < -0.5 || sx > sw - 0.5 || sy > sh - 0.5) continue

      sx = Math.min(Math.max(sx, 0), sw - 1)
      sy = Math.min(Math.max(sy, 0), sh - 1)
      const x0 = Math.floor(sx)
      const y0 = Math.floor(sy)
      const x1 = Math.min(x0 + 1, sw - 1)
      const y1 = Math.min(y0 + 1, sh - 1)
      const fx = sx - x0
      const fy = sy - y0
      const i00 = (y0 * sw + x0) * 4
      const i10 = (y0 * sw + x1) * 4
      const i01 = (y1 * sw + x0) * 4
      const i11 = (y1 * sw + x1) * 4
      const o = (y * out.w + x) * 4
      for (let k = 0; k < 4; k++) {
        const top = s[i00 + k]! + (s[i10 + k]! - s[i00 + k]!) * fx
        const bottom = s[i01 + k]! + (s[i11 + k]! - s[i01 + k]!) * fx
        dst[o + k] = top + (bottom - top) * fy
      }
    }
  }
  return { width: out.w, height: out.h, data: dst }
}

/**
 * Endereza en un Web Worker para no congelar la pantalla. Devuelve dos JPEG: la foto tal cual
 * (para el detector) y la misma con luz y color corregidos (`enhancePixels`).
 */
export function rectifyInWorker(bitmap: ImageBitmap, h: Mat3, out: Rect): Promise<{ blob: Blob; enhanced: Blob }> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./rectify.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (ev: MessageEvent<{ blob?: Blob; enhanced?: Blob; error?: string }>) => {
      worker.terminate()
      const { blob, enhanced } = ev.data
      if (blob && enhanced) resolve({ blob, enhanced })
      else reject(new Error(ev.data.error ?? 'Error al enderezar la foto'))
    }
    worker.onerror = (ev) => {
      worker.terminate()
      reject(new Error(ev.message || 'Error al enderezar la foto'))
    }
    worker.postMessage({ bitmap, h, out }, [bitmap])
  })
}
