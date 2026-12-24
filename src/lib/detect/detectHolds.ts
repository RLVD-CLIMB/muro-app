import type { Point } from '../geometry/homography.ts'
import type { HoldShape } from '../geometry/shapes.ts'

/**
 * `candidates`: presas dudosas (baja confianza) que solo se ofrecen como sugerencia.
 * `doubtful`: de las aceptadas (`shapes`), las menos seguras, para revisarlas
 */
export type Detection = { shapes: HoldShape[]; candidates: HoldShape[]; doubtful: HoldShape[]; ms: number; provider: string; inputSize: number }

const FAILED = 'El detector de presas ha fallado'
const TIMED_OUT = 'La detección de presas ha tardado demasiado'
/** Plazo sin respuesta del worker. La primera petición descarga el modelo. */
const FIRST_TIMEOUT_MS = 180_000
const TIMEOUT_MS = 120_000

let worker: Worker | null = null
/** El worker actual ya ha respondido: tiene el modelo cargado */
let ready = false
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

/**
 * Cierra el proceso del detector y con él libera su memoria (en un móvil, la de la tarjeta gráfica).
 * Hay que llamarlo cuando ya no se va a detectar más y antes de cargar otro modelo: en un iPhone, tener los
 * dos a la vez cierra la pestaña. La siguiente detección vuelve a cargar el modelo.
 */
export function releaseDetector(): void {
  worker?.terminate()
  worker = null
  ready = false
}

async function detect(image: Blob, outline: Point[]): Promise<Detection> {
  const bitmap = await createImageBitmap(image)
  if (!worker) {
    worker = new Worker(new URL('./detect.worker.ts', import.meta.url), { type: 'module' })
    ready = false
  }
  const w = worker
  const limit = ready ? TIMEOUT_MS : FIRST_TIMEOUT_MS
  return new Promise((resolve, reject) => {
    // Tras un fallo se descarta el worker: puede haberse quedado sin memoria o sin modelo
    const fail = (message: string) => {
      clearTimeout(timer)
      w.terminate()
      worker = null
      reject(new Error(message || FAILED))
    }
    // Un modelo que no termina de bajar o un cálculo colgado bloquearían la cola para siempre
    const timer = setTimeout(() => fail(TIMED_OUT), limit)
    w.onmessage = (ev: MessageEvent<Detection & { error?: string }>) => {
      if (ev.data.error !== undefined) {
        fail(ev.data.error)
      } else {
        clearTimeout(timer)
        ready = true
        resolve(ev.data)
      }
    }
    w.onerror = (ev) => fail(ev.message)
    w.postMessage({ bitmap, outline }, [bitmap])
  })
}
