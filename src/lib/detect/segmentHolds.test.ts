import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { HoldShape } from '../geometry/shapes.ts'

type Msg = { data: Record<string, unknown> }

class FakeWorker {
  static all: FakeWorker[] = []
  onmessage: ((ev: Msg) => void) | null = null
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

const shape: HoldShape = { type: 'ellipse', cx: 1, cy: 1, rx: 1, ry: 1, rot: 0 }
const image = new Blob()
const tick = () => new Promise((r) => setTimeout(r, 0))

beforeEach(() => {
  FakeWorker.all = []
  vi.resetModules()
  vi.stubGlobal('Worker', FakeWorker)
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ close() {} })))
})
afterEach(() => vi.unstubAllGlobals())

describe('contourHolds y contourAt', () => {
  test('van de una en una, reutilizan el worker y avisan del progreso', async () => {
    const { contourHolds, contourAt } = await import('./segmentHolds.ts')
    const onProgress = vi.fn()
    const first = contourHolds(image, [shape], onProgress)
    const second = contourAt(image, { x: 2, y: 3 })
    await tick()
    const w = FakeWorker.all[0]!
    expect(w.posted).toHaveLength(1)
    w.reply({ progress: { done: 1, total: 2 } })
    w.reply({ shapes: [shape] })
    expect(await first).toEqual([shape])
    expect(onProgress.mock.calls).toEqual([[1, 2]])
    await tick()
    expect(w.posted).toHaveLength(2)
    w.reply({ shape: null })
    expect(await second).toBeNull()
    expect(FakeWorker.all).toHaveLength(1)
  })

  test('en un iPhone todo va por procesador: también el contorno al tocar', async () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X)' })
    const { contourHolds, contourAt } = await import('./segmentHolds.ts')
    const first = contourHolds(image, [shape])
    const second = contourAt(image, { x: 2, y: 3 })
    await tick()
    const w = FakeWorker.all[0]!
    w.reply({ shapes: [shape] })
    await first
    await tick()
    w.reply({ shape: null })
    await second
    expect(w.posted.map((m) => m.cpuOnly)).toEqual([true, true])
  })

  test('dice al worker qué foto es, para que reaproveche lo ya calculado en ella', async () => {
    const { contourHolds, contourAt } = await import('./segmentHolds.ts')
    const first = contourHolds(image, [shape])
    const second = contourAt(image, { x: 2, y: 3 })
    const third = contourAt(new Blob(), { x: 2, y: 3 })
    await tick()
    const w = FakeWorker.all[0]!
    w.reply({ shapes: [shape] })
    await first
    await tick()
    w.reply({ shape: null })
    await second
    await tick()
    w.reply({ shape: null })
    await third
    const [a, b, c] = w.posted.map((m) => m.image)
    expect(a).toEqual(expect.any(Number))
    expect(b).toBe(a)
    expect(c).not.toBe(a)
  })

  test('si falla, termina el worker y la siguiente petición usa uno nuevo', async () => {
    const { contourAt } = await import('./segmentHolds.ts')
    const first = contourAt(image, { x: 0, y: 0 })
    const failed = expect(first).rejects.toThrow('sin memoria')
    const second = contourAt(image, { x: 0, y: 0 })
    await tick()
    FakeWorker.all[0]!.reply({ error: 'sin memoria' })
    await failed
    await tick()
    expect(FakeWorker.all[0]!.terminated).toBe(true)
    expect(FakeWorker.all).toHaveLength(2)
    const third = expect(second).rejects.toThrow('El cálculo de contornos ha fallado')
    FakeWorker.all[1]!.onerror!({ message: '' })
    await third
    expect(FakeWorker.all[1]!.terminated).toBe(true)
  })
})

describe('sin respuesta del worker', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())
  const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)

  test('la primera petición falla a los 180 s, termina el worker y sigue la cola', async () => {
    const { contourAt } = await import('./segmentHolds.ts')
    const first = contourAt(image, { x: 0, y: 0 })
    const settled = vi.fn()
    first.then(settled, settled)
    const second = contourAt(image, { x: 1, y: 1 })
    await wait(179_000)
    expect(settled).not.toHaveBeenCalled()
    await wait(1000)
    expect(settled.mock.calls[0]![0]).toEqual(new Error('El cálculo de contornos ha tardado demasiado'))
    expect(FakeWorker.all[0]!.terminated).toBe(true)
    expect(FakeWorker.all).toHaveLength(2)
    FakeWorker.all[1]!.reply({ shape: null })
    expect(await second).toBeNull()
  })

  test('el progreso reinicia la cuenta, y una respuesta a tiempo la cancela', async () => {
    const { contourHolds } = await import('./segmentHolds.ts')
    const result = contourHolds(image, [shape])
    await wait(170_000)
    FakeWorker.all[0]!.reply({ progress: { done: 1, total: 2 } })
    await wait(170_000)
    expect(FakeWorker.all[0]!.terminated).toBe(false)
    FakeWorker.all[0]!.reply({ shapes: [shape] })
    expect(await result).toEqual([shape])
    await wait(600_000)
    expect(FakeWorker.all[0]!.terminated).toBe(false)
  })

  test('con el modelo ya cargado el plazo es de 120 s', async () => {
    const { contourAt } = await import('./segmentHolds.ts')
    const first = contourAt(image, { x: 0, y: 0 })
    await wait(0)
    FakeWorker.all[0]!.reply({ shape: null })
    await first
    const second = contourAt(image, { x: 0, y: 0 })
    const failed = expect(second).rejects.toThrow('ha tardado demasiado')
    await wait(119_000)
    expect(FakeWorker.all[0]!.terminated).toBe(false)
    await wait(1000)
    await failed
    expect(FakeWorker.all[0]!.terminated).toBe(true)
  })
})
