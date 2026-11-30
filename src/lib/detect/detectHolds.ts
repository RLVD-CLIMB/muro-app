import type { Point } from '../geometry/homography.ts'
import type { HoldShape } from '../geometry/shapes.ts'

export type Detection = { shapes: HoldShape[]; ms: number; provider: string; inputSize: number }

let worker: Worker | null = null
/** Cola: el worker atiende una petición cada vez, así cada respuesta llega a quien la pidió */
let queue: Promise<unknown> = Promise.resolve()

/**
 * Detecta las presas de una foto enderezada de un panel. Devuelve sus contornos (elipses) en px
 * de esa foto, solo los que caen dentro del contorno del panel.
 * El worker se reutiliza entre paneles para no volver a cargar el modelo.
 */
export function detectHolds(image: Blob, outline: Point[]): Promise<Detection> {
  const result = queue.then(() => detect(image, outline))
  queue = result.catch(() => {})
  return result
}

async function detect(image: Blob, outline: Point[]): Promise<Detection> {
  const bitmap = await createImageBitmap(image)
  worker ??= new Worker(new URL('./detect.worker.ts', import.meta.url), { type: 'module' })
  const w = worker
  return new Promise((resolve, reject) => {
    w.onmessage = (ev: MessageEvent<Detection & { error?: string }>) => {
      if (ev.data.error) reject(new Error(ev.data.error))
      else resolve(ev.data)
    }
    w.onerror = (ev) => {
      worker?.terminate()
      worker = null
      reject(new Error(ev.message || 'El detector de presas ha fallado'))
    }
    w.postMessage({ bitmap, outline }, [bitmap])
  })
}
