// @vitest-environment node
import { ALL_FORMATS, BlobSource, BufferTarget, EncodedPacket, EncodedVideoPacketSource, Input, Mp4OutputFormat, Output } from 'mediabunny'
import { CannotConvert, prepareVideo, targetSize } from './compress.ts'

vi.stubGlobal('localStorage', { clear() {} }) // lo pide src/test/setup.ts, y en Node no hay

// Un vídeo de verdad por fuera y de mentira por dentro: en Node no hay con qué convertirlo, como en un móvil viejo
async function fakeVideo(seconds: number, place?: string) {
  const target = new BufferTarget(), output = new Output({ format: new Mp4OutputFormat(), target }), source = new EncodedVideoPacketSource('vp9')
  output.addVideoTrack(source)
  if (place) output.setMetadataTags({ comment: place })
  await output.start()
  for (let t = 0; t < seconds; t++) await source.add(new EncodedPacket(new Uint8Array(20), 'key', t, 1), { decoderConfig: { codec: 'vp09.00.10.08', codedWidth: 480, codedHeight: 640 } })
  await output.finalize()
  return new Blob([target.buffer!], { type: 'video/mp4' })
}
const go = (f: Blob, from: number, to: number, signal = new AbortController().signal) => prepareVideo(f, { from, to }, () => {}, signal)

test('el lado corto baja a 720, en números pares, y nunca agranda', () => {
  expect(targetSize(1080, 1920)).toEqual({ width: 720, height: 1280 })
  expect(targetSize(3840, 2160)).toEqual({ width: 1280, height: 720 })
  expect(targetSize(480, 640)).toEqual({ width: 480, height: 640 })
  expect(targetSize(1125, 2436)).toEqual({ width: 720, height: 1560 })
})
test('si el móvil no sabe reducirlo, 60 s van enteros', async () => {
  const p = await go(await fakeVideo(60), 0, 60)
  expect(p).toMatchObject({ w: 480, h: 640, seconds: 60 })
  expect(p.blob.type).toBe('video/mp4')
})
test('al ir entero pierde lo que el móvil apunta dentro, como el sitio', async () => {
  const p = await go(await fakeVideo(5, '43.26,-2.93'), 0, 5)
  const tags = await new Input({ formats: ALL_FORMATS, source: new BlobSource(p.blob) }).getMetadataTags()
  expect(tags.comment).toBeUndefined()
})
test('si no sabe reducirlo y hay que recortar, o dura más de 60 s, lo dice', async () => {
  const long = await fakeVideo(61)
  await expect(go(long, 0, 61)).rejects.toThrow(CannotConvert)
  await expect(go(long, 0, 60)).rejects.toThrow('Este móvil no puede recortar el vídeo. Recórtalo en Fotos y vuelve a elegirlo.')
})
test('si no sabe reducirlo y pesa más de 60 MB, lo dice', async () => {
  const free = new Uint8Array(61 * 1024 * 1024); new DataView(free.buffer).setUint32(0, free.length); free.set([0x66, 0x72, 0x65, 0x65], 4)
  await expect(go(new Blob([await fakeVideo(5), free], { type: 'video/mp4' }), 0, 5)).rejects.toThrow(CannotConvert)
})
test('un archivo que no es un vídeo, lo dice', async () => {
  await expect(go(new Blob(['hola'], { type: 'video/mp4' }), 0, 5)).rejects.toThrow('Este vídeo no se puede abrir')
})
test('cancelar lo corta', async () => {
  const c = new AbortController(); c.abort()
  await expect(go(await fakeVideo(5), 0, 5, c.signal)).rejects.toMatchObject({ name: 'AbortError' })
})
