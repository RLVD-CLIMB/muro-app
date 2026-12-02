import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

class FakeWorker {
  static all: FakeWorker[] = []
  onmessage: ((ev: { data: Record<string, unknown> }) => void) | null = null
  onerror: ((ev: { message: string }) => void) | null = null
  posted: Record<string, unknown>[] = []
  terminated = false
  constructor() {
    FakeWorker.all.push(this)
  }
  postMessage(msg: Record<string, unknown>) {
    this.posted.push(msg)
  }
  terminate() {
    this.terminated = true
  }
  reply(data: Record<string, unknown>) {
    this.onmessage!({ data })
  }
}

const tick = () => new Promise((r) => setTimeout(r, 0))
const outlineA = [{ x: 1, y: 1 }]
const outlineB = [{ x: 2, y: 2 }]

beforeEach(() => {
  FakeWorker.all = []
  vi.resetModules()
  vi.stubGlobal('Worker', FakeWorker)
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ close() {} })))
})
afterEach(() => vi.unstubAllGlobals())

describe('detectHolds', () => {
  test('dos peticiones seguidas: cada una recibe su respuesta', async () => {
    const { detectHolds } = await import('./detectHolds.ts')
    const first = detectHolds(new Blob(), outlineA)
    const second = detectHolds(new Blob(), outlineB)
    const secondDone = vi.fn()
    second.then(secondDone)
    await tick()
    const w = FakeWorker.all[0]!
    expect(w.posted).toHaveLength(1)
    w.reply({ shapes: [], ms: 1 })
    expect(await first).toMatchObject({ ms: 1 })
    await tick()
    expect(secondDone).not.toHaveBeenCalled()
    expect(w.posted).toHaveLength(2)
    expect(w.posted[1]).toMatchObject({ outline: outlineB })
    w.reply({ shapes: [], ms: 2 })
    expect(await second).toMatchObject({ ms: 2 })
    expect(FakeWorker.all).toHaveLength(1)
  })

  test('si la primera falla, la siguiente se atiende', async () => {
    const { detectHolds } = await import('./detectHolds.ts')
    const first = detectHolds(new Blob(), outlineA)
    const failed = expect(first).rejects.toThrow('El detector de presas ha fallado')
    const second = detectHolds(new Blob(), outlineB)
    await tick()
    FakeWorker.all[0]!.onerror!({ message: '' })
    await failed
    await tick()
    expect(FakeWorker.all[0]!.terminated).toBe(true)
    FakeWorker.all[1]!.reply({ shapes: [], ms: 3 })
    expect(await second).toMatchObject({ ms: 3 })
  })
  test('releaseDetector cierra el worker y la siguiente detección crea uno nuevo', async () => {
    const { detectHolds, releaseDetector } = await import('./detectHolds.ts')
    const first = detectHolds(new Blob(), outlineA)
    await tick()
    FakeWorker.all[0]!.reply({ shapes: [], ms: 1 })
    await first
    releaseDetector()
    expect(FakeWorker.all[0]!.terminated).toBe(true)
    const second = detectHolds(new Blob(), outlineB)
    await tick()
    expect(FakeWorker.all).toHaveLength(2)
    FakeWorker.all[1]!.reply({ shapes: [], ms: 2 })
    expect(await second).toMatchObject({ ms: 2 })
  })

  test('releaseDetector sin worker no hace nada', async () => {
    const { releaseDetector } = await import('./detectHolds.ts')
    expect(() => releaseDetector()).not.toThrow()
  })
})

describe('sin respuesta del worker', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())
  const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)

  test('la primera falla a los 180 s, termina el worker y sigue la cola', async () => {
    const { detectHolds } = await import('./detectHolds.ts')
    const first = detectHolds(new Blob(), outlineA)
    const settled = vi.fn()
    first.then(settled, settled)
    const second = detectHolds(new Blob(), outlineB)
    await wait(179_000)
    expect(settled).not.toHaveBeenCalled()
    await wait(1000)
    expect(settled.mock.calls[0]![0]).toEqual(new Error('La detección de presas ha tardado demasiado'))
    expect(FakeWorker.all[0]!.terminated).toBe(true)
    expect(FakeWorker.all).toHaveLength(2)
    FakeWorker.all[1]!.reply({ shapes: [], ms: 4 })
    expect(await second).toMatchObject({ ms: 4 })
    await wait(600_000)
    expect(FakeWorker.all[1]!.terminated).toBe(false)
  })

  test('con el modelo ya cargado el plazo es de 120 s', async () => {
    const { detectHolds } = await import('./detectHolds.ts')
    const first = detectHolds(new Blob(), outlineA)
    await wait(0)
    FakeWorker.all[0]!.reply({ shapes: [], ms: 1 })
    await first
    const second = detectHolds(new Blob(), outlineB)
    const failed = expect(second).rejects.toThrow('ha tardado demasiado')
    await wait(119_000)
    expect(FakeWorker.all[0]!.terminated).toBe(false)
    await wait(1000)
    await failed
    expect(FakeWorker.all[0]!.terminated).toBe(true)
  })

  test('si el worker responde con un error, se descarta', async () => {
    const { detectHolds } = await import('./detectHolds.ts')
    const first = detectHolds(new Blob(), outlineA)
    const failed = expect(first).rejects.toThrow('sin memoria')
    await wait(0)
    FakeWorker.all[0]!.reply({ error: 'sin memoria' })
    await failed
    expect(FakeWorker.all[0]!.terminated).toBe(true)
  })
})
