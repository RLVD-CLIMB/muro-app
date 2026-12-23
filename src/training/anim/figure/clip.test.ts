import { readdirSync, readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { BONES, offsets, parseClip, sample, unzig, type Clip } from './clip.ts'

const DIR = 'src/training/anim/figure/clips'
const load = (file: string) => parseClip(new Uint8Array(gunzipSync(readFileSync(`${DIR}/${file}`))).buffer)
const zig = (d: number) => (d < 0 ? -2 * d - 1 : 2 * d)

/** Un archivo mínimo: un canal quieto y uno que se mueve */
function file(steps: number[]) {
  const head = new TextEncoder().encode(JSON.stringify({ d: 1, n: steps.length, cam: 0, caja: [], mus: [], nodos: 0, piezas: [], a: [7, 1], s: [0, 0.5] }))
  const deltas = steps.map((v, i) => zig(((v - (steps[i - 1] ?? 0)) << 16) >> 16))
  const out = new Uint8Array(4 + head.length + 2 * steps.length)
  new DataView(out.buffer).setUint32(0, head.length, true)
  out.set(head, 4)
  deltas.forEach((z, i) => { out[4 + head.length + i] = z & 255; out[4 + head.length + steps.length + i] = z >> 8 })
  return out.buffer
}

describe('movimientos guardados', () => {
  it('deshace las diferencias, también cuando dan la vuelta a los 16 bits', () => {
    expect([0, 1, 2, 3].map(unzig)).toEqual([0, -1, 1, -2])
    const clip = parseClip(file([0, 65535, 10, 40000]))
    expect([...clip.frames]).toEqual([7, 1, 7, 32768.5, 7, 6, 7, 20001])
  })
  it('todos los archivos se leen enteros, con giros válidos y sin tirones entre fotogramas', () => {
    for (const f of readdirSync(DIR)) {
      const clip = load(f), at = offsets(clip), v = new Float32Array(clip.size)
      expect(clip.frames.length, f).toBe(clip.n * clip.size)
      expect(at.nodes + clip.nodos * 10, f).toBe(clip.size)
      const before = new Float32Array(clip.size)
      sample(clip, 0, before)
      for (let i = 1; i <= 2 * clip.n; i++) { // media vuelta de fotograma cada vez, incluido el paso del final al principio
        sample(clip, (i * clip.d) / (2 * clip.n), v)
        for (let q = BONES; q < at.cloth; q += 4) {
          const long = Math.hypot(v[q]!, v[q + 1]!, v[q + 2]!, v[q + 3]!)
          const dot = v[q]! * before[q]! + v[q + 1]! * before[q + 1]! + v[q + 2]! * before[q + 2]! + v[q + 3]! * before[q + 3]!
          if (!(long > 0.9 && long < 1.01) || Math.abs(dot) < 0.85) throw new Error(`${f}: hueso ${(q - BONES) / 4}, paso ${i} (${long}, ${dot})`)
        }
        before.set(v)
      }
    }
  })
  it('una pieza que salta de sitio o se esconde no se dibuja a medio camino', () => {
    const node = (y: number, scale: number) => [0, y, 0, 0, 0, 0, 1, scale, scale, scale]
    const clip = { d: 1, n: 2, nodos: 1, mus: [], size: BONES + 12 + 10, frames: new Float32Array(2 * (BONES + 22)) } as unknown as Clip
    clip.frames.set(node(0, 1), BONES + 12)
    clip.frames.set(node(2, 1), clip.size + BONES + 12)
    const y = (t: number) => sample(clip, t, new Float32Array(clip.size))[BONES + 13]
    expect([y(0.1), y(0.2), y(0.3), y(0.6)]).toEqual([0, 0, 2, 2])
  })
})
