import { ImageLoadError } from './load.ts'

const load = vi.hoisted(() => vi.fn())
vi.mock('./load.ts', async (orig) => ({ ...(await orig<typeof import('./load.ts')>()), loadImageForRectify: load }))
const { requestPhoto, thumbnail } = await import('./requestPhoto.ts')

test('la foto se vuelve a dibujar y sale en JPEG: no conserva el archivo ni sus datos ocultos', async () => {
  const close = vi.fn()
  load.mockResolvedValue({ width: 4096, height: 3072, close })
  const drawImage = vi.fn()
  const out = new Blob(['limpia'], { type: 'image/jpeg' })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as never)
  const toBlob = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => cb(out))
  const file = new File(['GPS'], 'a.heic')
  expect(await requestPhoto(file)).toBe(out)
  expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.92)
  expect(drawImage).toHaveBeenCalled()
  expect(close).toHaveBeenCalled()
})

test('lo que no es una foto se rechaza', async () => {
  load.mockRejectedValue(new ImageLoadError())
  await expect(requestPhoto(new File(['x'], 'nota.pdf'))).rejects.toThrow('No puedo leer esta foto')
})

test('la miniatura es un cuadrado pequeño del centro; si pesa demasiado o falla, no hay', async () => {
  const image = { width: 400, height: 300, close: vi.fn() }
  vi.stubGlobal('createImageBitmap', vi.fn(async () => image))
  const drawImage = vi.fn()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as never)
  const toDataURL = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/jpeg;base64,AA')
  expect(await thumbnail(new Blob(['x']))).toBe('data:image/jpeg;base64,AA')
  expect(drawImage).toHaveBeenCalledWith(image, 50, 0, 300, 300, 0, 0, 168, 168)
  toDataURL.mockReturnValue(`data:image/jpeg;base64,${'A'.repeat(16000)}`)
  expect(await thumbnail(new Blob(['x']))).toBeNull()
  vi.stubGlobal('createImageBitmap', vi.fn(async () => { throw new Error('x') }))
  expect(await thumbnail(new Blob(['x']))).toBeNull()
  vi.unstubAllGlobals()
})
