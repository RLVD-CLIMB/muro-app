import { ImageLoadError, loadImageForRectify } from './load.ts'

type FakeBitmap = { width: number; height: number; close: () => void }

const fakeBitmap = (width: number, height: number): FakeBitmap => ({ width, height, close: vi.fn() })
const file = () => new File([new Uint8Array([1, 2, 3])], 'muro.jpg', { type: 'image/jpeg' })

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('loadImageForRectify', () => {
  test('pide al navegador que respete la orientación EXIF', async () => {
    const create = vi.fn().mockResolvedValue(fakeBitmap(3000, 2000))
    vi.stubGlobal('createImageBitmap', create)
    const bmp = await loadImageForRectify(file())
    expect(bmp.width).toBe(3000)
    expect(create).toHaveBeenCalledWith(expect.any(File), expect.objectContaining({ imageOrientation: 'from-image' }))
  })

  test('una foto de 8000×6000 se reduce a 4096×3072', async () => {
    const big = fakeBitmap(8000, 6000)
    const create = vi.fn()
      .mockResolvedValueOnce(big)
      .mockResolvedValueOnce(fakeBitmap(4096, 3072))
    vi.stubGlobal('createImageBitmap', create)
    const bmp = await loadImageForRectify(file())
    expect(create).toHaveBeenLastCalledWith(
      expect.any(File),
      expect.objectContaining({ imageOrientation: 'from-image', resizeWidth: 4096, resizeHeight: 3072 }),
    )
    expect(bmp.width).toBe(4096)
    expect(big.close).toHaveBeenCalled()
  })

  test('una foto vertical se reduce por su lado largo', async () => {
    const create = vi.fn()
      .mockResolvedValueOnce(fakeBitmap(6000, 8000))
      .mockResolvedValueOnce(fakeBitmap(3072, 4096))
    vi.stubGlobal('createImageBitmap', create)
    await loadImageForRectify(file())
    expect(create).toHaveBeenLastCalledWith(
      expect.any(File),
      expect.objectContaining({ resizeWidth: 3072, resizeHeight: 4096 }),
    )
  })

  test('si el navegador no puede leerla, da un error claro', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new DOMException('decode', 'InvalidStateError')))
    await expect(loadImageForRectify(file())).rejects.toThrow(ImageLoadError)
    await expect(loadImageForRectify(file())).rejects.toThrow('No puedo leer esta foto; expórtala como JPG')
  })
})
