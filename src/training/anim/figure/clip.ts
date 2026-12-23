// Lee los movimientos ya calculados (clips/*.bin) y da la postura de cada instante. Sin three.js, para poder probarlo.
// Un archivo es gzip de: longitud de la cabecera (4 bytes), cabecera JSON y números enteros en diferencias.

/** Una pieza del material: [nodo que la mueve o -1, color, [forma, medidas…], posición+giro+escala, cara que no se dibuja, -1 ninguna o -2 presa del muro] */
export type Piece = [number, string, [string, ...number[]], number[], number]
type Head = { d: number; n: number; cam: number; caja: number[]; mus: string[]; nodos: number; piezas: Piece[]; a: number[]; s: number[] }
export type Clip = Omit<Head, 'a' | 's'> & { size: number; frames: Float32Array }

/** Dónde empieza cada cosa dentro de una postura */
export const ROOT = 0, SHOULDERS = 7, BONES = 13
/** Más de esto en un fotograma es un salto (el muro vuelve a empezar): no se pasa por el medio */
const JUMP = 0.15

export async function gunzip(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url)
  if (!res.ok || !res.body) throw new Error(`No se ha podido bajar ${url}`)
  return new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
/** Separa la cabecera JSON de los datos */
export function split<H>(file: ArrayBuffer): { head: H; data: Uint8Array } {
  const size = new DataView(file).getUint32(0, true)
  return { head: JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, size))) as H, data: new Uint8Array(file, 4 + size) }
}
/** Deshace el zigzag: 0, 1, 2, 3… → 0, -1, 1, -2… */
export const unzig = (v: number) => (v & 1 ? -(v + 1) / 2 : v / 2)

export function parseClip(file: ArrayBuffer): Clip {
  const { head: { a, s, ...head }, data } = split<Head>(file)
  const size = a.length, moving = s.filter(Boolean).length
  const frames = new Float32Array(size * head.n)
  let at = 0
  for (let c = 0; c < size; c++) {
    if (!s[c]) { for (let f = 0; f < head.n; f++) frames[f * size + c] = a[c]!; continue }
    let v = 0
    for (let f = 0; f < head.n; f++, at++) {
      v = (v + unzig(data[at]! | (data[at + moving * head.n]! << 8))) & 0xffff
      frames[f * size + c] = a[c]! + v * s[c]!
    }
  }
  return { ...head, size, frames }
}

/** Dónde empiezan la tela, los músculos y el material en una postura */
export function offsets(clip: Clip) {
  const nodes = clip.size - clip.nodos * 10, muscles = nodes - clip.mus.length
  return { cloth: muscles - 12, muscles, nodes }
}

/** La postura en el segundo `t` (se repite sin fin). Los giros salen sin normalizar. */
export function sample(clip: Clip, t: number, out: Float32Array): Float32Array {
  const { frames, size, n, d } = clip
  const x = ((((t / d) % 1) + 1) % 1) * n, f = Math.floor(x) % n, u = x - Math.floor(x)
  const a = f * size, b = ((f + 1) % n) * size, near = u < 0.5 ? a : b
  for (let c = 0; c < size; c++) out[c] = frames[a + c]! + (frames[b + c]! - frames[a + c]!) * u
  const { cloth, nodes } = offsets(clip)
  const turn = (q: number) => {
    let dot = 0
    for (let k = q; k < q + 4; k++) dot += frames[a + k]! * frames[b + k]!
    if (dot < 0) for (let k = q; k < q + 4; k++) out[k] = frames[a + k]! * (1 - u) - frames[b + k]! * u
  }
  turn(ROOT + 3)
  for (let q = BONES; q < cloth; q += 4) turn(q)
  for (let p = nodes; p < size; p += 10) {
    const far = Math.hypot(frames[b + p]! - frames[a + p]!, frames[b + p + 1]! - frames[a + p + 1]!, frames[b + p + 2]! - frames[a + p + 2]!)
    const hidden = !frames[a + p + 7] || !frames[b + p + 7] // escala cero: pieza oculta
    if (far > JUMP || hidden) for (let k = p; k < p + 10; k++) out[k] = frames[near + k]!
    else turn(p + 3)
  }
  return out
}
