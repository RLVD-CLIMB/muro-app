import { loadImageForRectify } from './load.ts'

/**
 * La foto lista para enviar en una solicitud: dibujada de nuevo, así que no lleva dentro la ubicación ni
 * otros datos de la cámara. Con el tamaño que usa el asistente, para poder montar la pared con ella.
 */
export async function requestPhoto(file: File): Promise<Blob> {
  const image = await loadImageForRectify(file)
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  canvas.getContext('2d')!.drawImage(image, 0, 0)
  image.close()
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.92))
  // Safari guarda la memoria del lienzo hasta que se vacía
  canvas.width = canvas.height = 0
  if (!blob) throw new Error('No se pudo preparar la foto. Prueba con otra')
  return blob
}

const THUMB = 168
/**
 * La foto en pequeño, para la fila de la lista: el centro, a 56 px por tres. Va dentro de la solicitud, que
 * admite 16.000 caracteres; si no cabe o algo falla, la fila sale con el icono.
 */
export async function thumbnail(photo: Blob): Promise<string | null> {
  try {
    const image = await createImageBitmap(photo)
    const side = Math.min(image.width, image.height)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = THUMB
    canvas.getContext('2d')!.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, THUMB, THUMB)
    image.close()
    const url = canvas.toDataURL('image/jpeg', 0.6)
    return url.startsWith('data:image/jpeg') && url.length <= 16000 ? url : null
  } catch {
    return null
  }
}
