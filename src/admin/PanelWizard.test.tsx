import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { applyHomography, computeHomography, type Mat3 } from '../lib/geometry/homography.ts'
import type { NewPanel } from '../data/adminApi.ts'
import type { HoldShape } from '../lib/geometry/shapes.ts'
import { buildRectification, gridFromHoles } from './rectification.ts'
import { nextPanelOffset } from './layout.ts'

const mocks = vi.hoisted(() => ({
  loadImageForRectify: vi.fn(),
  bitmapToUrl: vi.fn(async () => 'blob:foto'),
  cloneBitmap: vi.fn(async (b: unknown) => b),
  rectifyInWorker: vi.fn(async () => new Blob(['jpg'], { type: 'image/jpeg' })),
  addPanel: vi.fn(),
  saveHolds: vi.fn(async () => {}),
  detectHolds: vi.fn(),
  contourHolds: vi.fn(),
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
vi.mock('../data/adminApi.ts', () => ({ addPanel: mocks.addPanel, saveHolds: mocks.saveHolds }))
vi.mock('../lib/detect/detectHolds.ts', () => ({ detectHolds: mocks.detectHolds }))
vi.mock('../lib/detect/segmentHolds.ts', () => ({ contourHolds: mocks.contourHolds }))
vi.mock('../data/wallsApi.ts', () => ({ panelImageUrl: () => 'blob:anterior' }))

const { PanelWizard } = await import('./PanelWizard.tsx')

/** El enderezado que debe salir al marcar `holesFor(cols, rows)` */
const expectedFor = (cols: number, rows: number) => {
  const grid = gridFromHoles(CORNERS as never, holesFor(cols, rows))!
  return buildRectification(CORNERS as never, grid.cols, grid.rows, 1000, 1400, CORNERS)
}

const BITMAP = { width: 1000, height: 1400, close: vi.fn() }
const CORNERS = [{ x: 100, y: 80 }, { x: 900, y: 120 }, { x: 950, y: 1300 }, { x: 60, y: 1250 }]
const photo = (name: string) => new File(['x'], name, { type: 'image/jpeg' })

// addPanel devuelve un panel con lo que se le pidió guardar
const asPanel = (p: NewPanel) => ({
  id: `id-${p.position}`, version_id: p.versionId, position: p.position, name: p.name, angle_deg: p.angleDeg,
  image_path: 'x', width_px: p.widthPx, height_px: p.heightPx, grid_cols: p.gridCols, grid_rows: p.gridRows,
  px_per_step: p.pxPerStep, outline: p.outline, offset_x: p.offsetX, offset_y: p.offsetY,
})

beforeAll(() => {
  globalThis.URL.createObjectURL ??= () => 'blob:x'
  globalThis.URL.revokeObjectURL ??= () => {}
})

beforeEach(() => {
  vi.clearAllMocks()
  mocks.loadImageForRectify.mockResolvedValue(BITMAP)
  mocks.addPanel.mockImplementation(async (p: NewPanel) => asPanel(p))
  mocks.detectHolds.mockResolvedValue({ shapes: [], ms: 1, provider: 'wasm', inputSize: 2560 })
  // Por defecto, los contornos devuelven las formas tal cual
  mocks.contourHolds.mockImplementation(async (_image: Blob, shapes: HoldShape[]) => shapes)
})

function tapPoints(points: { x: number; y: number }[]) {
  const svg = document.querySelector('.picker svg') as SVGSVGElement
  const [, , w, h] = svg.getAttribute('viewBox')!.split(' ').map(Number)
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: w!, height: h!, right: w!, bottom: h!, x: 0, y: 0, toJSON: () => ({}) })
  for (const p of points) {
    fireEvent.pointerDown(svg, { clientX: p.x, clientY: p.y })
    fireEvent.pointerUp(svg, { clientX: p.x, clientY: p.y })
  }
}

function setup(props: Partial<React.ComponentProps<typeof PanelWizard>> = {}) {
  const onDone = vi.fn()
  render(<PanelWizard versionId="v1" startPosition={1} onDone={onDone} onCancel={vi.fn()} {...props} />)
  return { onDone }
}

const ELLIPSE: HoldShape = { type: 'ellipse', cx: 100, cy: 100, rx: 10, ry: 8, rot: 0 }
const POLYGON: HoldShape = { type: 'polygon', points: [{ x: 90, y: 92 }, { x: 112, y: 95 }, { x: 101, y: 110 }] }

type Progress = (done: number, total: number) => void

/** contourHolds que no termina hasta que el test lo decide */
function pendingContours() {
  const control = {} as { progress: Progress; resolve: (s: HoldShape[]) => void; reject: (e: Error) => void }
  mocks.contourHolds.mockImplementationOnce((_image: Blob, _shapes: HoldShape[], onProgress: Progress) =>
    new Promise<HoldShape[]>((resolve, reject) => Object.assign(control, { progress: onProgress, resolve, reject })))
  return control
}

/** Tres agujeros de la foto que hacen que los insertos midan cols × rows huecos (redondeados como un toque) */
function holesFor(cols: number, rows: number) {
  const h = computeHomography([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], CORNERS as never)
  return [[0.1, 0.1], [0.1 + 5 / cols, 0.1], [0.1, 0.1 + 5 / rows]].map(([x, y]) => {
    const p = applyHomography(h, { x: x!, y: y! })
    return { x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }
  }) as [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }]
}

/** Contorno de la cara (los mismos 4 puntos), insertos y agujeros del panel actual. */
async function reachHoles(user: ReturnType<typeof userEvent.setup>, cols = 10, rows = 10) {
  await screen.findByText(/Dibuja el contorno/)
  tapPoints(CORNERS)
  await user.click(screen.getByRole('button', { name: 'Siguiente' }))
  tapPoints(CORNERS)
  await user.click(screen.getByRole('button', { name: 'Siguiente' }))
  tapPoints(holesFor(cols, rows))
}

/** Hasta lanzar la detección; si ya hay un panel antes, sin unirlos. */
async function reachDetection(user: ReturnType<typeof userEvent.setup>) {
  await reachHoles(user)
  await user.click(screen.getByRole('button', { name: 'Enderezar' }))
  const skipJoin = screen.queryByRole('button', { name: 'Separadas' })
  if (skipJoin) await user.click(skipJoin)
}

/** Recorre el panel actual entero y lo guarda. */
async function completePanel(user: ReturnType<typeof userEvent.setup>, opts: { name?: string; cols?: string; rows?: string } = {}) {
  await reachHoles(user, Number(opts.cols ?? 10), Number(opts.rows ?? 10))
  await user.click(screen.getByRole('button', { name: 'Enderezar' }))
  const skipJoin = screen.queryByRole('button', { name: 'Separadas' })
  if (skipJoin) await user.click(skipJoin)
  // Paso de detección automática
  await user.click(await screen.findByRole('button', { name: 'Seguir' }))
  if (opts.name) {
    await user.clear(screen.getByLabelText('Nombre del panel'))
    await user.type(screen.getByLabelText('Nombre del panel'), opts.name)
  }
  await user.click(screen.getByRole('button', { name: /^Guardar/ }))
}

describe('PanelWizard', () => {
  test('muestra la guía y deja elegir varias fotos a la vez', () => {
    setup()
    expect(screen.getByText(/objetivo normal \(1x\)/)).toBeInTheDocument()
    expect(screen.getByLabelText('Fotos de los paneles')).toHaveAttribute('multiple')
  })

  test('una foto ilegible muestra el aviso y se puede saltar', async () => {
    const { ImageLoadError } = await import('../lib/image/load.ts')
    mocks.loadImageForRectify.mockRejectedValue(new ImageLoadError())
    const user = userEvent.setup()
    const { onDone } = setup()
    await user.upload(screen.getByLabelText('Fotos de los paneles'), new File(['x'], 'a.heic', { type: 'image/heic' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No puedo leer esta foto; expórtala como JPG')
    await user.click(screen.getByRole('button', { name: 'Saltar esta foto' }))
    expect(onDone).toHaveBeenCalledWith([])
  })

  test('no deja seguir con menos de 4 insertos, y se puede deshacer', async () => {
    const user = userEvent.setup()
    setup()
    await user.upload(screen.getByLabelText('Fotos de los paneles'), photo('a.jpg'))
    await screen.findByText(/Dibuja el contorno/)
    tapPoints(CORNERS)
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    tapPoints(CORNERS.slice(0, 3))
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled()
    tapPoints([CORNERS[3]!])
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Deshacer' }))
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled()
  })

  test('endereza con los huecos indicados y guarda el panel con su contorno y colocación', async () => {
    const user = userEvent.setup()
    const { onDone } = setup()
    await user.upload(screen.getByLabelText('Fotos de los paneles'), photo('a.jpg'))
    await completePanel(user, { cols: '10', rows: '12', name: 'Frontal' })

    const expected = expectedFor(10, 12)
    const [, h, out] = mocks.rectifyInWorker.mock.calls[0]! as unknown as [unknown, Mat3, unknown]
    const third = applyHomography(h, CORNERS[2]!)
    expect(third.x).toBeCloseTo(10 * expected.pxPerStep, -1)
    expect(third.y).toBeCloseTo(12 * expected.pxPerStep, -1)
    expect(out).toEqual(expected.out)
    expect(mocks.cloneBitmap).toHaveBeenCalledWith(BITMAP)

    const o = nextPanelOffset([], { width_px: expected.out.w, height_px: expected.out.h, px_per_step: expected.pxPerStep, outline: expected.outlineOut as never })
    expect(mocks.addPanel).toHaveBeenCalledWith(expect.objectContaining({
      versionId: 'v1', position: 1, name: 'Frontal', gridCols: 10, gridRows: 12,
      pxPerStep: expected.pxPerStep, widthPx: expected.out.w, heightPx: expected.out.h,
      outline: expected.outlineOut, offsetX: o.offsetX, offsetY: o.offsetY,
    }))
    expect(onDone).toHaveBeenCalledWith([expect.objectContaining({ name: 'Frontal' })])
  })

  test('con 3 fotos recorre el asistente 3 veces, en orden y colocando cada panel a la derecha', async () => {
    const user = userEvent.setup()
    const { onDone } = setup({ startPosition: 2 })
    await user.upload(screen.getByLabelText('Fotos de los paneles'), [photo('a.jpg'), photo('b.jpg'), photo('c.jpg')])
    expect(await screen.findByText(/Panel 1 de 3/)).toBeInTheDocument()
    expect(screen.getAllByRole('img', { name: /Foto \d/ })).toHaveLength(3)
    await completePanel(user)
    expect(await screen.findByText(/Panel 2 de 3/)).toBeInTheDocument()
    await completePanel(user)
    await completePanel(user)

    const calls = mocks.addPanel.mock.calls.map((c) => c[0] as NewPanel)
    expect(calls.map((c) => c.position)).toEqual([2, 3, 4])
    expect(calls.map((c) => c.name)).toEqual(['Panel 2', 'Panel 3', 'Panel 4'])
    // Cada panel empieza (en x) donde acaba lo visible del anterior
    expect(calls[1]!.offsetX).toBeGreaterThan(calls[0]!.offsetX)
    expect(calls[2]!.offsetX).toBeGreaterThan(calls[1]!.offsetX)
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(onDone.mock.calls[0]![0]).toHaveLength(3)
  })

  test('"Saltar esta foto" no guarda esa foto y sigue con la siguiente', async () => {
    const user = userEvent.setup()
    const { onDone } = setup()
    await user.upload(screen.getByLabelText('Fotos de los paneles'), [photo('a.jpg'), photo('b.jpg')])
    await screen.findByText(/Panel 1 de 2/)
    await user.click(screen.getByRole('button', { name: 'Saltar esta foto' }))
    expect(await screen.findByText(/Panel 2 de 2/)).toBeInTheDocument()
    await completePanel(user)
    expect(mocks.addPanel).toHaveBeenCalledTimes(1)
    expect(mocks.addPanel.mock.calls[0]![0]).toMatchObject({ position: 1 })
    expect(onDone.mock.calls[0]![0]).toHaveLength(1)
  })

  test('si falla al guardar el panel 2, el 1 ya está guardado y se puede reintentar', async () => {
    const user = userEvent.setup()
    const { onDone } = setup()
    await user.upload(screen.getByLabelText('Fotos de los paneles'), [photo('a.jpg'), photo('b.jpg')])
    await completePanel(user)
    mocks.addPanel.mockRejectedValueOnce(new Error('No se pudo subir la foto'))
    await completePanel(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo subir la foto')
    expect(onDone).not.toHaveBeenCalled()
    expect(screen.getByText(/Panel 2 de 2/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Guardar panel' }))
    expect(onDone).toHaveBeenCalledWith([expect.objectContaining({ position: 1 }), expect.objectContaining({ position: 2 })])
  })

  test('detecta las presas automáticamente y las guarda con el panel', async () => {
    const user = userEvent.setup()
    const shapes = [
      { type: 'ellipse', cx: 100, cy: 100, rx: 10, ry: 8, rot: 0 },
      { type: 'ellipse', cx: 300, cy: 200, rx: 15, ry: 15, rot: 0 },
    ]
    mocks.detectHolds.mockResolvedValue({ shapes, ms: 5, provider: 'webgpu', inputSize: 2560 })
    setup()
    await user.upload(screen.getByLabelText('Fotos de los paneles'), photo('a.jpg'))
    await reachDetection(user)
    expect(await screen.findByText(/Se han encontrado 2 presas/)).toBeInTheDocument()
    // Se detecta dentro del contorno del panel
    const expected = expectedFor(10, 10)
    expect(mocks.detectHolds).toHaveBeenCalledWith(expect.any(Blob), expected.outlineOut)
    await user.click(screen.getByRole('button', { name: 'Seguir' }))
    await user.click(screen.getByRole('button', { name: 'Guardar panel' }))
    expect(mocks.saveHolds).toHaveBeenCalledWith({
      created: [
        expect.objectContaining({ panelId: 'id-1', kind: 'hold', shape: shapes[0] }),
        expect.objectContaining({ panelId: 'id-1', kind: 'hold', shape: shapes[1] }),
      ],
      updated: [],
      deleted: [],
    })
  })

  test('si la detección falla, lo dice y se puede seguir sin presas', async () => {
    const user = userEvent.setup()
    mocks.detectHolds.mockRejectedValue(new Error('sin webgpu'))
    const { onDone } = setup()
    await user.upload(screen.getByLabelText('Fotos de los paneles'), photo('a.jpg'))
    await reachDetection(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron detectar las presas')
    await user.click(screen.getByRole('button', { name: 'Seguir' }))
    await user.click(screen.getByRole('button', { name: 'Guardar panel' }))
    expect(mocks.saveHolds).not.toHaveBeenCalled()
    expect(onDone).toHaveBeenCalled()
  })

  test('si las presas no se pueden guardar, el panel queda guardado y se avisa', async () => {
    const user = userEvent.setup()
    mocks.detectHolds.mockResolvedValue({ shapes: [{ type: 'ellipse', cx: 1, cy: 1, rx: 1, ry: 1, rot: 0 }], ms: 1, provider: 'wasm', inputSize: 2560 })
    mocks.saveHolds.mockRejectedValueOnce(new Error('x'))
    setup()
    await user.upload(screen.getByLabelText('Fotos de los paneles'), [photo('a.jpg'), photo('b.jpg')])
    await completePanel(user)
    expect(await screen.findByText(/el panel se guardó, pero no sus presas/)).toBeInTheDocument()
    expect(screen.getByText(/Panel 2 de 2/)).toBeInTheDocument()
  })

  describe('contornos de las presas', () => {
    const detection = { shapes: [ELLIPSE], ms: 1, provider: 'wasm', inputSize: 2560 }

    async function start(files: File[] = [photo('a.jpg')]) {
      mocks.detectHolds.mockResolvedValue(detection)
      const user = userEvent.setup()
      const onDone = vi.fn()
      const onCancel = vi.fn()
      const view = render(<PanelWizard versionId="v1" startPosition={1} onDone={onDone} onCancel={onCancel} />)
      await user.upload(screen.getByLabelText('Fotos de los paneles'), files)
      await reachDetection(user)
      return { user, onDone, onCancel, ...view }
    }

    async function saveCurrent(user: ReturnType<typeof userEvent.setup>) {
      await user.click(screen.getByRole('button', { name: 'Seguir' }))
      await user.click(screen.getByRole('button', { name: /^Guardar/ }))
    }

    const savedShapes = () =>
      (mocks.saveHolds.mock.calls as unknown as [{ created: { shape: HoldShape }[] }][]).map((c) => c[0].created.map((h) => h.shape))

    test('guarda las formas que devuelve el cálculo de contornos', async () => {
      mocks.contourHolds.mockResolvedValue([POLYGON])
      const { user } = await start()
      await saveCurrent(user)
      expect(mocks.contourHolds).toHaveBeenCalledWith(expect.any(Blob), [ELLIPSE], expect.any(Function))
      expect(savedShapes()).toEqual([[POLYGON]])
    })

    test('mientras calcula muestra el progreso y no deja guardar', async () => {
      const contours = pendingContours()
      await start()
      expect(await screen.findByText(/Calculando contornos/)).toBeInTheDocument()
      act(() => contours.progress(3, 14))
      expect(screen.getByText('Contornos: 3 de 14')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Seguir' })).toBeDisabled()
      expect(screen.getByRole('button', { name: 'Atrás' })).toBeDisabled()
      expect(screen.getByRole('button', { name: 'Repetir detección' })).toBeDisabled()
      await act(async () => contours.resolve([POLYGON]))
      expect(screen.queryByText(/Contornos: /)).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Seguir' })).toBeEnabled()
    })

    test('si el cálculo falla, guarda las elipses y lo dice', async () => {
      mocks.contourHolds.mockRejectedValue(new Error('sin memoria'))
      const { user } = await start()
      expect(await screen.findByRole('alert'))
        .toHaveTextContent('No se pudieron calcular los contornos; las presas quedan como elipses.')
      expect(screen.getByText(/Se han encontrado 1 presas/)).toBeInTheDocument()
      await saveCurrent(user)
      expect(savedShapes()).toEqual([[ELLIPSE]])
    })

    test('sin presas detectadas no calcula contornos', async () => {
      const user = userEvent.setup()
      setup()
      await user.upload(screen.getByLabelText('Fotos de los paneles'), photo('a.jpg'))
      await reachDetection(user)
      expect(await screen.findByText(/No se ha encontrado ninguna presa/)).toBeInTheDocument()
      expect(mocks.contourHolds).not.toHaveBeenCalled()
    })

    test('cancelar a mitad del cálculo no guarda nada aunque termine después', async () => {
      const contours = pendingContours()
      const { user, onDone, onCancel, unmount } = await start()
      await screen.findByText(/Calculando contornos/)
      await user.click(screen.getByRole('button', { name: 'Cancelar' }))
      expect(onCancel).toHaveBeenCalled()
      unmount()
      await act(async () => {
        contours.progress(1, 2)
        contours.resolve([POLYGON])
      })
      expect(mocks.addPanel).not.toHaveBeenCalled()
      expect(mocks.saveHolds).not.toHaveBeenCalled()
      expect(onDone).not.toHaveBeenCalled()
    })

    test('si se sale mientras detecta, no llega a calcular contornos', async () => {
      let finish!: (r: typeof detection) => void
      const user = userEvent.setup()
      const view = render(<PanelWizard versionId="v1" startPosition={1} onDone={vi.fn()} onCancel={vi.fn()} />)
      mocks.detectHolds.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
      await user.upload(screen.getByLabelText('Fotos de los paneles'), photo('a.jpg'))
      await reachDetection(user)
      view.unmount()
      await act(async () => finish(detection))
      expect(mocks.contourHolds).not.toHaveBeenCalled()
    })

    test.each([
      ['termina', (c: ReturnType<typeof pendingContours>) => c.resolve([POLYGON])],
      ['falla', (c: ReturnType<typeof pendingContours>) => c.reject(new Error('x'))],
    ])('al saltar la foto, el cálculo anterior que %s no afecta a la siguiente', async (_, settle) => {
      const first = pendingContours()
      const second = pendingContours()
      const { user } = await start([photo('a.jpg'), photo('b.jpg')])
      await screen.findByText(/Calculando contornos/)
      await user.click(screen.getByRole('button', { name: 'Saltar esta foto' }))
      await reachDetection(user)
      await screen.findByText(/Calculando contornos/)
      await act(async () => {
        first.progress(9, 9)
        settle(first)
      })
      expect(screen.queryByText('Contornos: 9 de 9')).not.toBeInTheDocument()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Seguir' })).toBeDisabled()
      await act(async () => second.resolve([ELLIPSE]))
      await saveCurrent(user)
      expect(savedShapes()).toEqual([[ELLIPSE]])
    })
  })

  test('el contorno admite muchos puntos y se puede borrar', async () => {
    const user = userEvent.setup()
    setup()
    await user.upload(screen.getByLabelText('Fotos de los paneles'), photo('a.jpg'))
    await screen.findByText(/Dibuja el contorno/)
    tapPoints([{ x: 10, y: 10 }, { x: 300, y: 10 }, { x: 320, y: 200 }, { x: 250, y: 400 }, { x: 100, y: 380 }, { x: 20, y: 200 }])
    expect(screen.getByText(/\(6 puntos\)/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Borrar contorno' }))
    expect(screen.getByText(/\(0 puntos\)/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled()
  })

  test('el segundo panel se une al primero marcando una altura en cada foto', async () => {
    const user = userEvent.setup()
    setup()
    await user.upload(screen.getByLabelText('Fotos de los paneles'), [photo('a.jpg'), photo('b.jpg')])
    await completePanel(user)
    await reachHoles(user)
    await user.click(screen.getByRole('button', { name: 'Enderezar' }))
    expect(await screen.findByText(/a la misma altura/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Unidas' })).toBeDisabled()
    for (const svg of document.querySelectorAll<SVGSVGElement>('.seam-pickers svg.wall-svg')) {
      const [, , w, h] = svg.getAttribute('viewBox')!.split(' ').map(Number)
      svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: w!, height: h!, right: w!, bottom: h!, x: 0, y: 0, toJSON: () => ({}) })
      for (const f of [0.5]) {
        fireEvent.pointerDown(svg, { clientX: w! / 2, clientY: h! * f })
        fireEvent.pointerUp(svg, { clientX: w! / 2, clientY: h! * f })
      }
    }
    await user.click(screen.getByRole('button', { name: 'Unidas' }))
    await user.click(await screen.findByRole('button', { name: 'Seguir' }))
    await user.click(screen.getByRole('button', { name: 'Guardar panel' }))
    const second = mocks.addPanel.mock.calls[1]![0] as NewPanel
    expect(second.joint?.prev).toHaveLength(1)
    expect(second.joint?.next).toHaveLength(1)
  })

  test('«Separadas» guarda la cara sin unión y con hueco', async () => {
    const user = userEvent.setup()
    setup()
    await user.upload(screen.getByLabelText('Fotos de los paneles'), [photo('a.jpg'), photo('b.jpg')])
    await completePanel(user)
    await completePanel(user)
    const [first, second] = mocks.addPanel.mock.calls.map((c) => c[0] as NewPanel)
    expect(second!.joint).toBeNull()
    expect(second!.offsetX).toBeGreaterThan(first!.offsetX)
  })
})
