import type { Point } from '../geometry/homography.ts'
import type { HoldShape } from '../geometry/shapes.ts'

type Reply = {
  progress?: { done: number; total: number }
  shapes?: HoldShape[]
  shape?: HoldShape | null
  error?: string
}

const FAILED = 'El cálculo de contornos ha fallado'
const TIMED_OUT = 'El cálculo de contornos ha tardado demasiado'
/** Plazo sin noticias del worker. La primera petición descarga el modelo (~45 MB). */
const FIRST_TIMEOUT_MS = 180_000
const TIMEOUT_MS = 120_000

let worker: Worker | null = null
/** El worker actual ya ha respondido: tiene el modelo cargado */
let ready = false
/** Cola: el worker atiende una petición cada vez */
let queue: Promise<unknown> = Promise.resolve()

/** Número de cada foto. La misma foto (el mismo Blob) lleva siempre el mismo: el worker reaprovecha sus zonas */
const imageIds = new WeakMap<Blob, number>()
let nextImageId = 0
function idOf(image: Blob): number {
  const id = imageIds.get(image) ?? nextImageId++
  imageIds.set(image, id)
  return id
}

async function send(
  image: Blob,
  request: { shapes: HoldShape[] } | { point: Point },
  onProgress?: (done: number, total: number) => void,
  cpuOnly?: boolean,
): Promise<Reply> {
  // shortcut: en iOS el codificador en WebGPU mata la pestaña (memoria); wasm es lento pero no se cae. Quitar si iOS lo aguanta.
  const cpu = cpuOnly || /iPhone|iPad|iPod/.test(navigator.userAgent)
  const bitmap = await createImageBitmap(image)
  if (!worker) {
    worker = new Worker(new URL('./segment.worker.ts', import.meta.url), { type: 'module' })
    ready = false
  }
  const w = worker
  const limit = ready ? TIMEOUT_MS : FIRST_TIMEOUT_MS
  return new Promise((resolve, reject) => {
    // Tras un fallo se descarta el worker: puede haberse quedado sin memoria o sin modelo
    let timer: ReturnType<typeof setTimeout>
    const fail = (message: string) => {
      clearTimeout(timer)
      w.terminate()
      worker = null
      reject(new Error(message || FAILED))
    }
    // Un modelo que no termina de bajar o un cálculo colgado bloquearían la cola para siempre
    const restartTimer = () => {
      clearTimeout(timer)
      timer = setTimeout(() => fail(TIMED_OUT), limit)
    }
    w.onmessage = (ev: MessageEvent<Reply>) => {
      const reply = ev.data
      if (reply.progress) {
        restartTimer()
        onProgress?.(reply.progress.done, reply.progress.total)
      } else if (reply.error !== undefined) {
        fail(reply.error)
      } else {
        clearTimeout(timer)
        ready = true
        resolve(reply)
      }
    }
    w.onerror = (ev) => fail(ev.message)
    restartTimer()
    w.postMessage({ bitmap, image: idOf(image), ...request, ...(cpu ? { cpuOnly: true } : {}) }, [bitmap])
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
  /** Solo para diagnóstico: sin tarjeta gráfica */
  cpuOnly?: boolean,
): Promise<HoldShape[]> {
  return enqueue(async () => (await send(image, { shapes }, onProgress, cpuOnly)).shapes!)
}

/** Contorno de la presa que hay en un punto (px de la foto), o `null` si no se reconoce ninguna. */
export function contourAt(image: Blob, point: Point): Promise<HoldShape | null> {
  return enqueue(async () => (await send(image, { point })).shape ?? null)
}
