import type { Point } from '../geometry/homography.ts'
import type { HoldShape } from '../geometry/shapes.ts'

type Reply = {
  progress?: { done: number; total: number }
  shapes?: HoldShape[]
  shape?: HoldShape | null
  error?: string
}

const FAILED = 'El cálculo de contornos ha fallado'

let worker: Worker | null = null
/** Cola: el worker atiende una petición cada vez */
let queue: Promise<unknown> = Promise.resolve()

async function send(
  image: Blob,
  request: { shapes: HoldShape[] } | { point: Point },
  onProgress?: (done: number, total: number) => void,
): Promise<Reply> {
  const bitmap = await createImageBitmap(image)
  worker ??= new Worker(new URL('./segment.worker.ts', import.meta.url), { type: 'module' })
  const w = worker
  return new Promise((resolve, reject) => {
    // Tras un fallo se descarta el worker: puede haberse quedado sin memoria o sin modelo
    const fail = (message: string) => {
      w.terminate()
      worker = null
      reject(new Error(message || FAILED))
    }
    w.onmessage = (ev: MessageEvent<Reply>) => {
      const reply = ev.data
      if (reply.progress) onProgress?.(reply.progress.done, reply.progress.total)
      else if (reply.error !== undefined) fail(reply.error)
      else resolve(reply)
    }
    w.onerror = (ev) => fail(ev.message)
    w.postMessage({ bitmap, ...request }, [bitmap])
  })
}

function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const result = queue.then(job)
  queue = result.catch(() => {})
  return result
}

/**
 * Contornos de las presas de una foto de panel. Devuelve las formas en el mismo orden; las que no
 * salen fiables se quedan como estaban. `onProgress` cuenta recortes procesados.
 */
export function contourHolds(
  image: Blob,
  shapes: HoldShape[],
  onProgress?: (done: number, total: number) => void,
): Promise<HoldShape[]> {
  return enqueue(async () => (await send(image, { shapes }, onProgress)).shapes!)
}

/** Contorno de la presa que hay en un punto (px de la foto), o `null` si no se reconoce ninguna. */
export function contourAt(image: Blob, point: Point): Promise<HoldShape | null> {
  return enqueue(async () => (await send(image, { point })).shape ?? null)
}
