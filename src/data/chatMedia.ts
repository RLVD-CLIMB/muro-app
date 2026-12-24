import type { Attachment } from '../lib/chat.ts'
import { MediaError } from './outbox.ts'
import { supabase } from './supabase.ts'

/** Lo enviado antes de R2 sigue en el almacén de la base */
const OLD_BUCKET = 'chat-media'
const MAX_SIDE = 1600
/** Cuántas direcciones da la función de una vez */
const SEE_MAX = 200
const VIDEO_S = 60, VIDEO_DAYS = 60

/** Un archivo del mensaje. `cut`: es un vídeo tal como salió de la cámara, y al enviarlo se queda solo con ese trozo. */
export type ChatFile = { blob: Blob; poster?: Blob; meta: Omit<Attachment, 'path' | 'poster' | 'until'>; cut?: { from: number; to: number } }
type Out = { coach_id: string; client_id: string; id: string }

/** Las fotos se reducen antes de subirlas, y así pierden los datos ocultos (el lugar donde se hicieron). La original no sale nunca. */
async function shrink(file: File): Promise<ChatFile> {
  try {
    const img = await createImageBitmap(file)
    const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.width * scale)
    canvas.height = Math.round(img.height * scale)
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no()), 'image/jpeg', 0.85))
    return { blob, meta: { kind: 'image', w: canvas.width, h: canvas.height } }
  } catch {
    throw new MediaError('Este móvil no puede abrir esa foto: prueba con otra')
  }
}
/** Lo elegido en el móvil, listo para enseñarlo y enviarlo. */
export const prepareChatFile = async (file: File): Promise<ChatFile> =>
  file.type.startsWith('video/') ? { blob: file, meta: { kind: 'video' }, cut: { from: 0, to: VIDEO_S } } : shrink(file)

/** Deja los vídeos como se van a subir, de uno en uno: el móvil no da para más. */
export async function reduceVideos(files: ChatFile[], wanted: () => boolean, progress: (p: number) => void): Promise<ChatFile[]> {
  if (!files.some((f) => f.cut)) return files
  const { prepareVideo } = await import('../lib/media/compress.ts').catch(() => { throw new Error('No se pudo preparar el vídeo', { cause: new Error('network') }) })
  const out: ChatFile[] = []
  for (const f of files) {
    if (!f.cut) { out.push(f); continue }
    const stop = new AbortController()
    try {
      const v = await prepareVideo(f.blob, f.cut, (p) => { if (wanted()) progress(p); else stop.abort() }, stop.signal)
      out.push({ blob: v.blob, poster: v.poster, meta: { ...f.meta, w: v.w, h: v.h, seconds: Math.round(v.seconds * 10) / 10 } })
    } catch (e) {
      if (stop.signal.aborted) throw e
      throw new MediaError((e as Error).message, { cause: e })
    }
  }
  return out
}

/** La función que da permiso para subir y ver (supabase/functions/archivos). */
async function ask<T>(body: object): Promise<T> {
  const { data, error } = await supabase.functions.invoke('archivos', { body })
  if (!error) return data as T
  const res: unknown = error.context
  if (!(res instanceof Response)) throw new Error('No se pudo conectar', { cause: res ?? error })
  const { code, message } = await res.json().catch(() => ({})) as { code?: string; message?: string }
  // Solo se enseña lo que la persona puede arreglar. Un tropiezo del servicio es como quedarse sin red: se vuelve a intentar solo
  const told = message && (code ? ['P0001', '22023'].includes(code) : res.status === 503)
  throw Object.assign(told ? new MediaError(message) : new Error(message ?? 'No se pudo preparar el archivo', { cause: res.status >= 500 ? new Error('network') : undefined }), { code })
}

/** Con `fetch` no se sabe cuánto lleva. */
const put = (url: string, blob: Blob, wanted: () => boolean, loaded: (bytes: number) => void) => new Promise<void>((ok, no) => {
  const x = new XMLHttpRequest()
  x.open('PUT', url)
  x.setRequestHeader('content-type', blob.type)
  x.upload.onprogress = (e) => { if (wanted()) loaded(e.loaded); else x.abort() }
  x.onload = () => (x.status < 300 ? ok() : no(new Error(x.status >= 500 ? 'network' : `R2 ${x.status}`)))
  x.onerror = () => no(new Error('network'))
  x.onabort = () => no(new DOMException('Cancelado', 'AbortError'))
  x.send(blob)
})

/** Sube los archivos del mensaje. Repetirlo no deja dos copias: el sitio sale del mensaje. */
export async function uploadChatFiles(m: Out, files: ChatFile[], wanted: () => boolean, progress: (p: number) => void): Promise<Attachment[]> {
  const parts = files.flatMap((f, n) => [{ n, kind: f.meta.kind as string, blob: f.blob }, ...(f.poster ? [{ n, kind: 'poster', blob: f.poster }] : [])])
  const places = await ask<{ n: number; kind: string; path: string; url: string }[]>({
    do: 'subir', message_id: m.id, coach_id: m.coach_id, client_id: m.client_id, files: parts.map(({ n, kind, blob }) => ({ n, kind, type: blob.type, bytes: blob.size })),
  })
  const place = (n: number, kind: string) => places.find((p) => p.n === n && p.kind === kind)!
  const total = parts.reduce((s, p) => s + p.blob.size, 0), done = parts.map(() => 0)
  await Promise.all(parts.map((p, i) => put(place(p.n, p.kind).url, p.blob, wanted, (b) => { done[i] = b; progress(done.reduce((s, x) => s + x, 0) / total) }))).catch((e: Error) => {
    if (e.name === 'AbortError') throw e
    throw new Error(files[0]!.meta.kind === 'image' ? 'No se pudo subir la foto' : 'No se pudo subir el vídeo', { cause: e })
  })
  return files.map((f, n) => ({
    ...f.meta, path: place(n, f.meta.kind).path, ...(f.poster && { poster: place(n, 'poster').path }),
    ...(f.meta.kind === 'video' && { until: new Date(Date.now() + VIDEO_DAYS * 86_400_000).toISOString() }),
  }))
}

export const inR2 = (path: string) => /^(v60|fijo)\//.test(path)
/** Los de antes, por un lado; los de R2, por otro */
const split = (paths: string[]) => [paths.filter((p) => !inR2(p)), paths.filter(inR2)] as const

/** Borra de R2 lo que ya no es de nadie. Si falla, lo hace la siguiente vez que alguien suba algo o abra un chat con archivos. */
export const cleanChatMedia = (): Promise<void> => ask({ do: 'limpiar' }).then(() => {}, () => {})
/** Si puede: el mensaje ya está vacío. */
export async function removeChatMedia(paths: string[]): Promise<void> {
  const [old, r2] = split(paths)
  await Promise.all([old.length && supabase.storage.from(OLD_BUCKET).remove(old), r2.length && cleanChatMedia()]).catch(() => {})
}

/** Direcciones temporales para ver los adjuntos: los dos almacenes son privados. */
export async function chatMediaUrls(paths: string[]): Promise<Record<string, string>> {
  const [old, r2] = split(paths)
  const got = await Promise.allSettled([
    old.length ? supabase.storage.from(OLD_BUCKET).createSignedUrls(old, 3600).then(({ data, error }) => {
      if (error) throw error
      return Object.fromEntries(data.flatMap((d) => (d.signedUrl && d.path ? [[d.path, d.signedUrl]] : [])))
    }) : {},
    ...Array.from({ length: Math.ceil(r2.length / SEE_MAX) }, (_, i) => ask<Record<string, string>>({ do: 'ver', paths: r2.slice(i * SEE_MAX, (i + 1) * SEE_MAX) })),
  ])
  const urls = Object.assign({}, ...got.map((g) => (g.status === 'fulfilled' ? g.value : {}))) as Record<string, string>
  const bad = got.find((g) => g.status === 'rejected')
  if (bad && !Object.keys(urls).length) throw bad.reason
  return urls
}
