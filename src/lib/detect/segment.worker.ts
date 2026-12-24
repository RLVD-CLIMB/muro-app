// MobileSAM en un Web Worker: contornos de las presas (para no congelar la pantalla).
import * as ort from 'onnxruntime-web'
import type { Point } from '../geometry/homography.ts'
import type { HoldShape } from '../geometry/shapes.ts'
import { ORT_VERSION, SAM_DECODER_URL, SAM_ENCODER_URL } from './config.ts'
import { TILE_SIZE, tileDraw } from './contour.ts'
import { createCpuFallback } from './cpuFallback.ts'
import { rememberCrops, segmentPoint, segmentShapes, type Decode, type Encode } from './segmentCore.ts'

// Los ficheros .wasm de onnxruntime se cargan desde el CDN (no se empaquetan en la app)
ort.env.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`

type Request = { bitmap: ImageBitmap; image: number; cpuOnly?: boolean } & ({ shapes: HoldShape[] } | { point: Point })

async function createSession(url: string, cpuOnly: boolean): Promise<ort.InferenceSession> {
  const response = await fetch(url)
  if (!response.ok) throw new Error('No se pudo descargar el modelo de contornos')
  const model = new Uint8Array(await response.arrayBuffer())
  for (const provider of cpuOnly ? (['wasm'] as const) : (['webgpu', 'wasm'] as const)) {
    try {
      return await ort.InferenceSession.create(model, { executionProviders: [provider] })
    } catch {
      // Si la tarjeta gráfica no está disponible, se prueba con el procesador
    }
  }
  throw new Error('No se pudo cargar el modelo de contornos')
}

let sessionsPromise: Promise<{ encoder: ort.InferenceSession; decoder: ort.InferenceSession }> | null = null

/** Los modelos ya se cargaron para el procesador a petición: se reutilizan */
let cpuForced = false

/** Cada zona ocupa 4 MB: seis cubren lo que se ve al ir tocando presas vecinas */
const remember = rememberCrops(6)

const withCpuFallback = createCpuFallback(() => { sessionsPromise = null })

function getSessions(cpuOnly: boolean) {
  sessionsPromise ??= (async () => ({
    encoder: await createSession(SAM_ENCODER_URL, cpuOnly),
    decoder: await createSession(SAM_DECODER_URL, cpuOnly),
  }))()
  return sessionsPromise
}

/** Recorte de la foto a TILE_SIZE² (lo que cae fuera queda en negro) → HWC float 0..255 */
function encoderFor(bitmap: ImageBitmap, session: ort.InferenceSession): Encode {
  const canvas = new OffscreenCanvas(TILE_SIZE, TILE_SIZE)
  const g = canvas.getContext('2d', { willReadFrequently: true })!
  return async (crop) => {
    g.fillStyle = '#000'
    g.fillRect(0, 0, TILE_SIZE, TILE_SIZE)
    g.drawImage(bitmap, ...tileDraw(crop, bitmap.width, bitmap.height))
    const rgba = g.getImageData(0, 0, TILE_SIZE, TILE_SIZE).data
    const hwc = new Float32Array(TILE_SIZE * TILE_SIZE * 3)
    for (let i = 0; i < TILE_SIZE * TILE_SIZE; i++) {
      hwc[i * 3] = rgba[i * 4]!
      hwc[i * 3 + 1] = rgba[i * 4 + 1]!
      hwc[i * 3 + 2] = rgba[i * 4 + 2]!
    }
    const input = new ort.Tensor('float32', hwc, [TILE_SIZE, TILE_SIZE, 3])
    const results = await session.run({ [session.inputNames[0]!]: input })
    return results[session.outputNames[0]!]!
  }
}

function decoderFor(session: ort.InferenceSession): Decode {
  return async (embedding, prompt) => {
    // Caja: sus dos esquinas (etiquetas 2 y 3). Punto: el punto (1) y uno de relleno (-1)
    const [coords, labels] = 'box' in prompt
      ? [[prompt.box.x0, prompt.box.y0, prompt.box.x1, prompt.box.y1], [2, 3]]
      : [[prompt.point.x, prompt.point.y, 0, 0], [1, -1]]
    const results = await session.run({
      image_embeddings: embedding as ort.Tensor,
      point_coords: new ort.Tensor('float32', Float32Array.from(coords), [1, 2, 2]),
      point_labels: new ort.Tensor('float32', Float32Array.from(labels), [1, 2]),
      mask_input: new ort.Tensor('float32', new Float32Array(256 * 256), [1, 1, 256, 256]),
      has_mask_input: new ort.Tensor('float32', new Float32Array(1), [1]),
      orig_im_size: new ort.Tensor('float32', Float32Array.from([TILE_SIZE, TILE_SIZE]), [2]),
    })
    const logits = (await results.masks!.getData()) as Float32Array
    const score = ((await results.iou_predictions!.getData()) as Float32Array)[0]!
    const mask = new Uint8Array(TILE_SIZE * TILE_SIZE)
    for (let i = 0; i < mask.length; i++) mask[i] = logits[i]! > 0 ? 1 : 0
    return { mask, score }
  }
}

const ctx = self as unknown as {
  onmessage: ((ev: MessageEvent<Request>) => void) | null
  postMessage: (msg: unknown) => void
}

ctx.onmessage = async (ev) => {
  const request = ev.data
  const { bitmap } = request
  try {
    const forceCpu = request.cpuOnly === true
    if (forceCpu && !cpuForced) {
      sessionsPromise = null
      cpuForced = true
    }
    const reply = await withCpuFallback(async (fallback) => {
      const cpuOnly = fallback || forceCpu
      const { encoder, decoder } = await getSessions(cpuOnly)
      const size = { width: bitmap.width, height: bitmap.height }
      const encode = remember(request.image, encoderFor(bitmap, encoder))
      const decode = decoderFor(decoder)
      return 'shapes' in request
        ? { shapes: await segmentShapes(request.shapes, size, encode, decode, (done, total) => ctx.postMessage({ progress: { done, total } })) }
        : { shape: await segmentPoint(request.point, size, encode, decode) }
    })
    ctx.postMessage(reply)
  } catch (err) {
    ctx.postMessage({ error: err instanceof Error ? err.message : String(err) })
  } finally {
    bitmap.close()
  }
}
