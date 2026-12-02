// Detector de presas en un Web Worker (para no congelar la pantalla mientras trabaja).
import * as ort from 'onnxruntime-web'
import type { Point } from '../geometry/homography.ts'
import { boxesToShapes, decodeYolo, letterbox, nms, splitCandidates } from './postprocess.ts'
import {
  DEFAULT_INPUT_SIZE, MODEL_URL, ORT_VERSION, SCORE_THRESHOLD, IOU_THRESHOLD, SUGGEST_MIN_SCORE, SUGGEST_MIN_SIDE,
} from './config.ts'

// Los ficheros .wasm de onnxruntime se cargan desde el CDN (no se empaquetan en la app)
ort.env.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`

type Request = { bitmap: ImageBitmap; outline: Point[] }

let sessionPromise: Promise<{ session: ort.InferenceSession; provider: string }> | null = null

async function getSession() {
  sessionPromise ??= (async () => {
    const model = new Uint8Array(await (await fetch(MODEL_URL)).arrayBuffer())
    for (const provider of ['webgpu', 'wasm'] as const) {
      try {
        const session = await ort.InferenceSession.create(model, { executionProviders: [provider] })
        return { session, provider }
      } catch {
        // Si la tarjeta gráfica no está disponible, se prueba con el procesador
      }
    }
    throw new Error('No se pudo cargar el detector de presas')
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
    const { session, provider } = await getSession()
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

    // RGBA (0..255) → CHW float (0..1)
    const plane = size * size
    const input = new Float32Array(3 * plane)
    for (let i = 0; i < plane; i++) {
      input[i] = rgba[i * 4]! / 255
      input[plane + i] = rgba[i * 4 + 1]! / 255
      input[2 * plane + i] = rgba[i * 4 + 2]! / 255
    }

    const feeds = { [session.inputNames[0]!]: new ort.Tensor('float32', input, [1, 3, size, size]) }
    const results = await session.run(feeds)
    const out = results[session.outputNames[0]!]!
    // Se decodifica con el umbral bajo; la supresión de no máximos no cambia qué cajas seguras quedan
    const boxes = nms(decodeYolo(out.data as Float32Array, out.dims, lb, SUGGEST_MIN_SCORE), IOU_THRESHOLD)
    const { accepted, candidates } = splitCandidates(boxes, SCORE_THRESHOLD, SUGGEST_MIN_SCORE, SUGGEST_MIN_SIDE)
    ctx.postMessage({
      shapes: boxesToShapes(accepted, outline), candidates: boxesToShapes(candidates, outline),
      ms: Math.round(performance.now() - t0), provider, inputSize: size,
    })
  } catch (err) {
    ctx.postMessage({ error: err instanceof Error ? err.message : String(err) })
  }
}
