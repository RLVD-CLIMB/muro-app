import { supabase } from './supabase.ts'
import type { Attachment } from '../lib/chat.ts'

const BUCKET = 'chat-media'
const MAX_VIDEO = 50 * 1024 * 1024
const MAX_SIDE = 1600

/** Las fotos se reducen antes de subirlas; si el navegador no sabe leerla, va tal cual, si el almacén la admite. */
async function shrink(file: File): Promise<{ blob: Blob; meta: Omit<Attachment, 'path'> }> {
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
    if (!(file.type in EXT)) throw new Error('Este móvil no puede abrir esa foto: prueba con otra')
    return { blob: file, meta: { kind: 'image' } }
  }
}

type Out = { coach_id: string; client_id: string; id: string }
/** Lo que admite el almacén, con su terminación */
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' }

/** Sube un archivo del mensaje. El nombre sale del mensaje: repetirlo no deja dos copias. */
export async function uploadChatMedia(m: Out, n: number, { blob, meta }: { blob: Blob; meta: Omit<Attachment, 'path'> }): Promise<Attachment> {
  const path = `${m.coach_id}/${m.client_id}/${m.id}-${n}.${EXT[blob.type]}`
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: blob.type })
  if (error && !/already exists|duplicate/i.test(error.message)) throw new Error(meta.kind === 'image' ? 'No se pudo subir la foto' : 'No se pudo subir el vídeo', { cause: error })
  return { ...meta, path }
}
/** Lo elegido en el móvil, listo para enviar. */
export async function prepareChatFile(file: File): Promise<{ blob: Blob; meta: Omit<Attachment, 'path'> }> {
  if (file.type.startsWith('video/')) {
    if (!(file.type in EXT)) throw new Error('Ese tipo de vídeo no se puede enviar')
    if (file.size > MAX_VIDEO) throw new Error('El vídeo pesa más de 50 MB: recórtalo antes de enviarlo')
    return { blob: file, meta: { kind: 'video' } }
  }
  return shrink(file)
}
/** Si puede: el mensaje ya está vacío; si esto falla, el archivo se queda sin nadie que lo enlace. */
export async function removeChatMedia(paths: string[]): Promise<void> {
  if (paths.length) await supabase.storage.from(BUCKET).remove(paths).catch(() => {})
}

/** Direcciones temporales (una hora) para ver los adjuntos: el almacén es privado. */
export async function chatMediaUrls(paths: string[]): Promise<Record<string, string>> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600)
  if (error) throw error
  return Object.fromEntries(data.flatMap((d) => (d.signedUrl && d.path ? [[d.path, d.signedUrl]] : [])))
}
