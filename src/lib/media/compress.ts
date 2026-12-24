import { BlobSource, BufferTarget, CanvasSink, Conversion, Input, MATROSKA, MP4, Mp4OutputFormat, Output, QTFF, Quality, WEBM, type ConversionVideoOptions, type InputVideoTrack } from 'mediabunny'

/** Pesa: se carga solo al elegir un vídeo (`import()`). */
export type Prepared = { blob: Blob; poster?: Blob; w: number; h: number; seconds: number }
export class CannotConvert extends Error {}

export const MAX_SECONDS = 60
const SHORT_SIDE = 720, MAX_BYTES = 60 * 1024 * 1024

export function targetSize(w: number, h: number): { width: number; height: number } {
  const k = Math.min(1, SHORT_SIDE / Math.min(w, h)), even = (n: number) => Math.round((n * k) / 2) * 2
  return { width: even(w), height: even(h) }
}

async function poster(track: InputVideoTrack, at: number): Promise<Blob | undefined> {
  try {
    const { width } = targetSize(await track.getDisplayWidth(), await track.getDisplayHeight())
    const frame = await new CanvasSink(track, { width: Math.min(width, 640) }).getCanvas(Math.max(at, await track.getFirstTimestamp()))
    const c = frame?.canvas
    if (!c) return undefined
    return 'convertToBlob' in c ? await c.convertToBlob({ type: 'image/jpeg', quality: 0.7 }) : await new Promise((ok) => c.toBlob((b) => ok(b ?? undefined), 'image/jpeg', 0.7))
  } catch { return undefined } // sin portada se ve igual, con el fondo liso
}

/** Recorta y reduce. Si el móvil no sabe, y cabe, va entero. Nunca lleva dentro el sitio donde se grabó. */
export async function prepareVideo(file: Blob, range: { from: number; to: number }, progress: (p: number) => void, signal: AbortSignal): Promise<Prepared> {
  const input = new Input({ formats: [MP4, QTFF, WEBM, MATROSKA], source: new BlobSource(file) })
  try { return await reduce(input, file.size, range, progress, signal) } finally { input.dispose() }
}

async function reduce(input: Input, bytes: number, range: { from: number; to: number }, progress: (p: number) => void, signal: AbortSignal): Promise<Prepared> {
  const convert = async (video?: ConversionVideoOptions, trim?: { start: number; end: number }) => {
    const target = new BufferTarget()
    const job = await Conversion.init({ input, output: new Output({ format: new Mp4OutputFormat(), target }), tracks: 'primary', video, trim, tags: {}, showWarnings: false })
    if (!job.isValid || !job.utilizedTracks.some((t) => t.type === 'video')) throw new CannotConvert()
    job.onProgress = progress
    const stop = () => void job.cancel()
    signal.throwIfAborted()
    signal.addEventListener('abort', stop)
    try { await job.execute() } finally { signal.removeEventListener('abort', stop) }
    return new Blob([target.buffer!], { type: 'video/mp4' })
  }

  signal.throwIfAborted()
  let track: InputVideoTrack | null = null, length = 0
  try { track = await input.getPrimaryVideoTrack(); length = await input.computeDuration() } catch { /* no es un vídeo */ }
  if (!track) throw new CannotConvert('Este vídeo no se puede abrir: prueba con otro')
  const size = [await track.getDisplayWidth(), await track.getDisplayHeight()] as const
  const from = Math.max(0, range.from), to = Math.min(length, range.to)

  try {
    if (to - from > MAX_SECONDS + 0.5) throw new CannotConvert()
    const small = targetSize(...size), { averagePacketRate } = await track.computePacketStats(100)
    const blob = await convert({
      ...small, fit: 'fill', codec: 'avc', quality: new Quality({ bitrate: 2_500_000 }), keyFrameInterval: 0.5, allowTransformationMetadata: false,
      ...(averagePacketRate > 31 && { frameRate: 30 }),
    }, { start: from, end: to })
    return { blob, poster: await poster(track, from), w: small.width, h: small.height, seconds: to - from }
  } catch (e) {
    signal.throwIfAborted()
    const whole = from < 0.5 && to > length - 0.5
    if (!whole || length > MAX_SECONDS + 0.5 || bytes > MAX_BYTES) throw new CannotConvert('Este móvil no puede recortar el vídeo. Recórtalo en Fotos y vuelve a elegirlo.', { cause: e })
    return { blob: await convert(), poster: await poster(track, 0), w: size[0], h: size[1], seconds: length }
  }
}
