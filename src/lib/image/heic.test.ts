import { ImageLoadError, loadImageForRectify } from './load.ts'

const heicTo = vi.hoisted(() => vi.fn())
vi.mock('heic-to', () => ({ heicTo }))

const file = (head: string) => new Blob([new Uint8Array([0, 0, 0, 24]), head, 'resto'])
const bitmap = { width: 100, height: 50, close: vi.fn() }

beforeEach(() => {
  heicTo.mockReset().mockResolvedValue(new Blob(['jpg'], { type: 'image/jpeg' }))
  // Como Chrome: solo abre el JPG ya convertido
  vi.stubGlobal('createImageBitmap', vi.fn(async (b: Blob) => {
    if (b.type !== 'image/jpeg') throw new Error('formato desconocido')
    return bitmap
  }))
})
afterEach(() => vi.unstubAllGlobals())

test('una foto HEIC se convierte y se abre', async () => {
  const heic = file('ftypheic')
  expect(await loadImageForRectify(heic)).toBe(bitmap)
  expect(heicTo).toHaveBeenCalledWith({ blob: heic, type: 'image/jpeg', quality: 0.92 })
})

test('otro fichero ilegible no carga la librería y avisa', async () => {
  await expect(loadImageForRectify(file('no es una foto'))).rejects.toBeInstanceOf(ImageLoadError)
  expect(heicTo).not.toHaveBeenCalled()
})

test('si la conversión falla, avisa igual', async () => {
  heicTo.mockRejectedValue(new Error('roto'))
  await expect(loadImageForRectify(file('ftypheic'))).rejects.toBeInstanceOf(ImageLoadError)
})
