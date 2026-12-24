// Detector de presas en un Web Worker (para no congelar la pantalla mientras trabaja).
import * as ort from 'onnxruntime-web'
import type { Point } from '../geometry/homography.ts'
import { boxesToShapes, decodeYolo, floatToHalf, halfToFloat, leastSure, letterbox, nms, splitCandidates } from './postprocess.ts'
import {
  DEFAULT_INPUT_SIZE, MODEL_FP16_URL, MODEL_URL, ORT_VERSION, SCORE_THRESHOLD, IOU_THRESHOLD, SUGGEST_ANY_SIZE_SCORE, SUGGEST_MIN_SCORE,
  SUGGEST_MIN_SIDE, REVIEW_PER_PANEL,
} from './config.ts'

// Los ficheros .wasm de onnxruntime se cargan desde el CDN (no se empaquetan en la app)
ort.env.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`

type Request = { bitmap: ImageBitmap; outline: Point[] }

let sessionPromise: Promise<{ session: ort.InferenceSession; provider: string; half: boolean }> | null = null
/** Si fp16 falla al calcular, los intentos siguientes usan fp32 con procesador */
let fp16Broken = false

/** `half`: el modelo espera y devuelve float16 */
async function load(url: string, provider: 'webgpu' | 'wasm', half: boolean) {
  const model = new Uint8Array(await (await fetch(url)).arrayBuffer())
  return { session: await ort.InferenceSession.create(model, { executionProviders: [provider] }), provider, half }
}

async function getSession() {
  sessionPromise ??= (async () => {
    // Tarjeta gráfica con fp16 (la que menos memoria usa); si no puede, procesador con fp32
    try {
      if (fp16Broken) throw new Error('fp16 no disponible')
      return await load(MODEL_FP16_URL, 'webgpu', true)
    } catch {
      try {
        return await load(MODEL_URL, 'wasm', false)
      } catch {
        throw new Error('No se pudo cargar el detector de presas')
      }
    }
  })()
  return sessionPromise
}

function inputSize(session: ort.InferenceSession): number {
  const meta = (session as unknown as { inputMetadata?: { shape?: unknown[] }[] }).inputMetadata?.[0]
  const side = meta?.shape?.[2]
  return typeof side === 'number' && side > 0 ? side : DEFAULT_INPUT_SIZE
}

const ctx = self as unknown as {
  onmessage: ((ev: MessageEvent<Request>) => void) | null
  postMessage: (msg: unknown) => void
}

ctx.onmessage = async (ev) => {
  const t0 = performance.now()
  try {
    const { bitmap, outline } = ev.data
    const { session, provider, half } = await getSession()
    const size = inputSize(session)
    const lb = letterbox(bitmap.width, bitmap.height, size)

    // Foto encajada en un cuadrado con relleno gris (como se entrenó el modelo)
    const canvas = new OffscreenCanvas(size, size)
    const g = canvas.getContext('2d')!
    g.fillStyle = 'rgb(114,114,114)'
    g.fillRect(0, 0, size, size)
    g.drawImage(bitmap, lb.padX, lb.padY, lb.drawW, lb.drawH)
    bitmap.close()
    const rgba = g.getImageData(0, 0, size, size).data

    // RGBA (0..255) → CHW (0..1), en float32 o float16 según el modelo
    const plane = size * size
    const input = half ? new Uint16Array(3 * plane) : new Float32Array(3 * plane)
    const put = half ? (i: number, v: number) => { input[i] = floatToHalf(v) } : (i: number, v: number) => { input[i] = v }
    for (let i = 0; i < plane; i++) {
      put(i, rgba[i * 4]! / 255)
      put(plane + i, rgba[i * 4 + 1]! / 255)
      put(2 * plane + i, rgba[i * 4 + 2]! / 255)
    }

    const tensor = half
      ? new ort.Tensor('float16', input as Uint16Array, [1, 3, size, size])
      : new ort.Tensor('float32', input as Float32Array, [1, 3, size, size])
    const results = await session.run({ [session.inputNames[0]!]: tensor })
    const out = results[session.outputNames[0]!]!
    const raw = out.data as Float32Array | Uint16Array
    // Con fp16 la salida llega como bits de float16 (Uint16Array); decodeYolo trabaja con float32
    const data = half && raw instanceof Uint16Array ? Float32Array.from(raw, halfToFloat) : (raw as Float32Array)
    // Se decodifica con el umbral bajo; la supresión de no máximos no cambia qué cajas seguras quedan
    const boxes = nms(decodeYolo(data, out.dims, lb, SUGGEST_MIN_SCORE), IOU_THRESHOLD)
    const { accepted, candidates } = splitCandidates(boxes, SCORE_THRESHOLD, SUGGEST_MIN_SCORE, SUGGEST_MIN_SIDE, SUGGEST_ANY_SIZE_SCORE)
    ctx.postMessage({
      shapes: boxesToShapes(accepted, outline), candidates: boxesToShapes(candidates, outline),
      doubtful: leastSure(accepted, outline, REVIEW_PER_PANEL),
      ms: Math.round(performance.now() - t0), provider, inputSize: size,
    })
  } catch (err) {
    if (sessionPromise && !fp16Broken) {
      const current = await sessionPromise.catch(() => null)
      if (current?.half) {
        fp16Broken = true
        sessionPromise = null
      }
    }
    ctx.postMessage({ error: err instanceof Error ? err.message : String(err) })
  }
}
