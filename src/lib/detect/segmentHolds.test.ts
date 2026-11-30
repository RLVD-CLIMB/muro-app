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
