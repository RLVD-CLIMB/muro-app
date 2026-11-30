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
})
