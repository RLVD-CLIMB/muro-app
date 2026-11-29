import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { applyHomography, type Mat3 } from '../lib/geometry/homography.ts'
import { buildRectification } from './rectification.ts'
import { nextPanelOffset } from './layout.ts'

const mocks = vi.hoisted(() => ({
  loadImageForRectify: vi.fn(),
  bitmapToUrl: vi.fn(async () => 'blob:foto'),
  cloneBitmap: vi.fn(async (b: unknown) => b),
  rectifyInWorker: vi.fn(async () => new Blob(['jpg'], { type: 'image/jpeg' })),
  addPanel: vi.fn(async (p: { name: string }) => ({ id: 'nuevo', name: p.name })),
}))
vi.mock('../lib/image/load.ts', async (orig) => ({
  ...(await orig<typeof import('../lib/image/load.ts')>()),
  loadImageForRectify: mocks.loadImageForRectify,
  bitmapToUrl: mocks.bitmapToUrl,
  cloneBitmap: mocks.cloneBitmap,
}))
vi.mock('../lib/image/rectify.ts', async (orig) => ({
  ...(await orig<typeof import('../lib/image/rectify.ts')>()),
  rectifyInWorker: mocks.rectifyInWorker,
}))
vi.mock('../data/adminApi.ts', () => ({ addPanel: mocks.addPanel }))

const { PanelWizard } = await import('./PanelWizard.tsx')

const BITMAP = { width: 1000, height: 1400, close: vi.fn() }
const CORNERS = [{ x: 100, y: 80 }, { x: 900, y: 120 }, { x: 950, y: 1300 }, { x: 60, y: 1250 }]

beforeAll(() => {
  globalThis.URL.createObjectURL ??= () => 'blob:enderezada'
})

beforeEach(() => {
  vi.clearAllMocks()
  mocks.loadImageForRectify.mockResolvedValue(BITMAP)
})

/** Toques sobre el selector de puntos visible (dibujado a 1 px por px de imagen). */
function tapPoints(points: { x: number; y: number }[]) {
  const svg = document.querySelector('.picker svg') as SVGSVGElement
  const [, , w, h] = svg.getAttribute('viewBox')!.split(' ').map(Number)
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: w!, height: h!, right: w!, bottom: h!, x: 0, y: 0, toJSON: () => ({}) })
  for (const p of points) {
    fireEvent.pointerDown(svg, { clientX: p.x, clientY: p.y })
    fireEvent.pointerUp(svg, { clientX: p.x, clientY: p.y })
  }
}

async function upToCorners(user: ReturnType<typeof userEvent.setup>) {
  render(<PanelWizard versionId="v1" position={2} onDone={vi.fn()} onCancel={vi.fn()} />)
  const file = new File(['x'], 'muro.jpg', { type: 'image/jpeg' })
  await user.upload(screen.getByLabelText('Foto del panel'), file)
  await screen.findByText(/Toca 4 insertos/)
}

describe('PanelWizard', () => {
  test('muestra la guía de fotos al empezar', () => {
    render(<PanelWizard versionId="v1" position={1} onDone={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.getByText(/objetivo normal \(1x\)/)).toBeInTheDocument()
  })

  test('una foto ilegible muestra el aviso', async () => {
    const { ImageLoadError } = await import('../lib/image/load.ts')
    mocks.loadImageForRectify.mockRejectedValue(new ImageLoadError())
    const user = userEvent.setup()
    render(<PanelWizard versionId="v1" position={1} onDone={vi.fn()} onCancel={vi.fn()} />)
    await user.upload(screen.getByLabelText('Foto del panel'), new File(['x'], 'a.heic', { type: 'image/heic' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No puedo leer esta foto; expórtala como JPG')
  })

  test('no deja seguir con menos de 4 insertos, y se puede deshacer', async () => {
    const user = userEvent.setup()
    await upToCorners(user)
    tapPoints(CORNERS.slice(0, 3))
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled()
    tapPoints([CORNERS[3]!])
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Deshacer' }))
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled()
  })

  test('endereza con los huecos indicados, y guarda el panel con su contorno', async () => {
    const user = userEvent.setup()
    const onDone = vi.fn()
    render(<PanelWizard versionId="v1" position={2} onDone={onDone} onCancel={vi.fn()} />)
    await user.upload(screen.getByLabelText('Foto del panel'), new File(['x'], 'muro.jpg', { type: 'image/jpeg' }))
    await screen.findByText(/Toca 4 insertos/)
    tapPoints(CORNERS)
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))

    await user.clear(screen.getByLabelText('Huecos en horizontal'))
    await user.type(screen.getByLabelText('Huecos en horizontal'), '10')
    await user.clear(screen.getByLabelText('Huecos en vertical'))
    await user.type(screen.getByLabelText('Huecos en vertical'), '12')
    await user.click(screen.getByRole('button', { name: 'Enderezar' }))

    const expected = buildRectification(CORNERS as never, 10, 12, 1000, 1400)
    expect(mocks.rectifyInWorker).toHaveBeenCalledTimes(1)
    const [, h, out] = mocks.rectifyInWorker.mock.calls[0]! as unknown as [unknown, Mat3, unknown]
    const third = applyHomography(h, CORNERS[2]!)
    expect(third.x).toBeCloseTo(10 * expected.pxPerStep, 4)
    expect(third.y).toBeCloseTo(12 * expected.pxPerStep, 4)
    expect(out).toEqual(expected.out)
    // El original no se consume: se endereza una copia
    expect(mocks.cloneBitmap).toHaveBeenCalledWith(BITMAP)

    await screen.findByText(/Dibuja el contorno/)
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Usar las 4 esquinas' }))
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))

    expect(screen.getByLabelText('Nombre del panel')).toHaveValue('Panel 2')
    await user.clear(screen.getByLabelText('Nombre del panel'))
    await user.type(screen.getByLabelText('Nombre del panel'), 'Frontal')
    await user.clear(screen.getByLabelText('Ángulo (grados)'))
    await user.type(screen.getByLabelText('Ángulo (grados)'), '30')
    await user.click(screen.getByRole('button', { name: 'Guardar panel' }))

    expect(mocks.addPanel).toHaveBeenCalledWith(expect.objectContaining({
      versionId: 'v1', position: 2, name: 'Frontal', angleDeg: 30, gridCols: 10, gridRows: 12,
      pxPerStep: expected.pxPerStep, widthPx: expected.out.w, heightPx: expected.out.h,
      outline: expected.cornersOut,
      // Primer panel: su parte visible empieza en el origen del muro
      ...(() => {
        const o = nextPanelOffset([], { width_px: expected.out.w, height_px: expected.out.h,
          px_per_step: expected.pxPerStep, outline: expected.cornersOut as never })
        return { offsetX: o.offsetX, offsetY: o.offsetY }
      })(),
    }))
    expect(onDone).toHaveBeenCalled()
  })

  test('un panel nuevo se coloca a la derecha de los que ya hay', async () => {
    const user = userEvent.setup()
    const existing = [{
      id: 'a', version_id: 'v1', position: 1, name: 'Frontal', angle_deg: 0, image_path: 'v1/a.jpg',
      width_px: 1000, height_px: 1200, grid_cols: 10, grid_rows: 12, px_per_step: 100, outline: [], offset_x: 0, offset_y: 0,
    }]
    render(<PanelWizard versionId="v1" position={2} existingPanels={existing} onDone={vi.fn()} onCancel={vi.fn()} />)
    await user.upload(screen.getByLabelText('Foto del panel'), new File(['x'], 'muro.jpg', { type: 'image/jpeg' }))
    await screen.findByText(/Toca 4 insertos/)
    tapPoints(CORNERS)
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    await user.click(screen.getByRole('button', { name: 'Enderezar' }))
    await user.click(await screen.findByRole('button', { name: 'Usar las 4 esquinas' }))
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    await user.click(screen.getByRole('button', { name: 'Guardar panel' }))
    const call = mocks.addPanel.mock.calls[0]![0] as unknown as { offsetX: number; offsetY: number; outline: { x: number }[]; pxPerStep: number }
    // Lo visible del nuevo empieza donde acaba el primero (1000 unidades)
    const minX = Math.min(...call.outline.map((q) => q.x))
    expect(call.offsetX + minX * (100 / call.pxPerStep)).toBeCloseTo(1000, 6)
  })

  test('el contorno también se puede dibujar a mano', async () => {
    const user = userEvent.setup()
    await upToCorners(user)
    tapPoints(CORNERS)
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    await user.click(screen.getByRole('button', { name: 'Enderezar' }))
    await screen.findByText(/Dibuja el contorno/)
    tapPoints([{ x: 10, y: 10 }, { x: 300, y: 10 }])
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled()
    tapPoints([{ x: 150, y: 400 }])
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeEnabled()
  })

  test('si falla al guardar, lo dice y no cierra', async () => {
    mocks.addPanel.mockRejectedValueOnce(new Error('No se pudo subir la foto'))
    const user = userEvent.setup()
    const onDone = vi.fn()
    render(<PanelWizard versionId="v1" position={1} onDone={onDone} onCancel={vi.fn()} />)
    await user.upload(screen.getByLabelText('Foto del panel'), new File(['x'], 'muro.jpg', { type: 'image/jpeg' }))
    await screen.findByText(/Toca 4 insertos/)
    tapPoints(CORNERS)
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    await user.click(screen.getByRole('button', { name: 'Enderezar' }))
    await user.click(await screen.findByRole('button', { name: 'Usar las 4 esquinas' }))
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    await user.click(screen.getByRole('button', { name: 'Guardar panel' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo subir la foto')
    expect(onDone).not.toHaveBeenCalled()
  })
})
