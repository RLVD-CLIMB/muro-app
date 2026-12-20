import { supabase } from './supabase.ts'
import { TrainingError } from './training.ts'

export type Attachment = { path: string; kind: 'image' | 'video' }
const BUCKET = 'chat-media'
const MAX_VIDEO = 50 * 1024 * 1024
const MAX_SIDE = 1600

/** Las fotos se reducen antes de subirlas; si el navegador no sabe leerla, va tal cual. */
async function shrink(file: File): Promise<Blob> {
  try {
    const img = await createImageBitmap(file)
    const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.width * scale)
    canvas.height = Math.round(img.height * scale)
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no()), 'image/jpeg', 0.85))
  } catch {
    return file
  }
}

export async function uploadChatMedia(coach: string, client: string, file: File): Promise<Attachment> {
  const kind = file.type.startsWith('video/') ? 'video' : 'image'
  if (kind === 'video' && file.size > MAX_VIDEO) throw new TrainingError('El vídeo pesa más de 50 MB: recórtalo antes de enviarlo')
  const body = kind === 'video' ? file : await shrink(file)
  const ext = kind === 'image' ? 'jpg' : file.type === 'video/webm' ? 'webm' : file.type === 'video/quicktime' ? 'mov' : 'mp4'
  const path = `${coach}/${client}/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType: kind === 'image' ? 'image/jpeg' : file.type })
  if (error) throw new TrainingError(kind === 'image' ? 'No se pudo subir la foto' : 'No se pudo subir el vídeo')
  return { path, kind }
}

/** Direcciones temporales (una hora) para ver los adjuntos: el almacén es privado. */
export async function chatMediaUrls(paths: string[]): Promise<Record<string, string>> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600)
  if (error) throw error
  return Object.fromEntries(data.flatMap((d) => (d.signedUrl && d.path ? [[d.path, d.signedUrl]] : [])))
}
