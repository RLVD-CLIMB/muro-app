import { ImageLoadError } from './load.ts'

const load = vi.hoisted(() => vi.fn())
vi.mock('./load.ts', async (orig) => ({ ...(await orig<typeof import('./load.ts')>()), loadImageForRectify: load }))
const { requestPhoto } = await import('./requestPhoto.ts')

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
