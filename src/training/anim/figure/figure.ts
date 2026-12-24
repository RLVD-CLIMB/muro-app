// La figura 3D: un único lienzo que se reutiliza en cada ficha. Solo reproduce movimientos ya calculados (ver clip.ts).
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { BONES, ROOT, SHOULDERS, gunzip, offsets, parseClip, sample, split, unzig, type Clip, type Piece } from './clip.ts'
import { BODY_FRAGMENT, BODY_VERTEX, HEAD_FRAGMENT, HEAD_VERTEX } from './shaders.ts'
import modelUrl from './personaje.bin?url&no-inline'

const CLIPS = import.meta.glob<string>('./clips/*.bin', { query: '?url&no-inline', import: 'default', eager: true })

/** Luz, base y sombra de cada material */
const COLORS: Record<string, [string, string, string]> = {
  piel: ['#cd7548', '#cd7548', '#8b411e'], top: ['#b4532f', '#a84a29', '#6e2c17'], mallas: ['#6d7052', '#64674a', '#40432f'],
  pelo: ['#4a2e21', '#3b2318', '#25130c'], zapatilla: ['#d9cfb8', '#cbbfa5', '#8c8069'], naranja: ['#ff7f2e', '#ee6c24', '#b64914'],
  raya: ['#a87650', '#8c5c3c', '#5a3521'], madera: ['#d9a468', '#c98f52', '#8f5f33'], gris: ['#9a9da4', '#82858c', '#54575e'],
  cuero: ['#4a4f5c', '#3b404c', '#23262e'], suela: ['#c9622f', '#b9552a', '#7a3216'],
}
const MODE: Record<string, number> = { mallas: 2, zapatilla: 3, piel: 4, top: 5 }
const EDGE: Record<string, number> = { mallas: 0.11, piel: 0.08, top: 0.05, zapatilla: -0.38 }
/** Partes de la cabeza: color, modo (pelo 1, oreja -1), borde de la sombra y raya del pelo */
const HEAD: Record<string, [string, number, number, number]> = {
  cara: ['piel', 0, -0.12, 0], cuello: ['piel', 0, -0.12, 0], oreja: ['piel', -1, -0.12, 0], cabello: ['pelo', 1, -0.05, 1], mono: ['pelo', 1, -0.05, 0],
}
const tones = (name: string) => {
  const [a, b, c] = COLORS[name]!.map((x) => ({ value: new T.Color(x) }))
  return { c0: a!, c1: b!, c2: c! }
}
/** Movimiento de la tela del pantalón: lo comparten todos los materiales */
const CLOTH = { value: [0, 1, 2, 3].map(() => new T.Vector3()) }
const color = (x: string) => ({ value: new T.Color(x) })

function bodyMaterial(name: string, hold = false, side: T.Side = T.DoubleSide) {
  return new T.ShaderMaterial({
    vertexShader: BODY_VERTEX, fragmentShader: BODY_FRAGMENT, side,
    uniforms: {
      ...tones(name), tela: CLOTH, modo: { value: hold ? 6 : MODE[name] ?? 0 }, um: { value: EDGE[name] ?? 0.12 }, um2: { value: name === 'top' ? 0.95 : 0.62 },
      cl: color('#a5887a'), pc1: color(COLORS.piel![1]), pc2: color(COLORS.piel![2]), o1: color('#4d6b3c'), o2: color('#33492a'),
    },
  })
}
function headMaterial([tone, modo, um, raya]: [string, number, number, number]) {
  return new T.ShaderMaterial({
    vertexShader: HEAD_VERTEX, fragmentShader: HEAD_FRAGMENT, lights: true, side: T.DoubleSide,
    uniforms: T.UniformsUtils.merge([T.UniformsLib.lights, { ...tones(tone), um: { value: um }, modo: { value: modo }, nt: { value: raya }, cr: color('#b08a72'), pn: { value: 0 } }]),
  })
}

// ── Modelo
type Block = { o: number; n: number; k: number; b: number; s: number }
type Mesh = { m: string; i: { o: number; n: number }; position: Block; normal: Block; uv: Block; uv1?: Block; w: Block; j: Block; mn?: string[]; mp?: Block[]; mq?: Block[] }
type Model = { huesos: [string, number, number[], number[]][]; inv: number[][]; mallas: Mesh[] }

function numbers(data: Uint8Array, { o, n, k, b, s }: Block) {
  const out = new Float32Array(n * k)
  for (let c = 0; c < k; c++) {
    let v = 0
    for (let i = 0; i < n; i++) {
      const at = o + c * n + i
      v = ((v + unzig(data[at]! | (b > 1 ? data[at + n * k]! << 8 : 0))) << 16) >> 16
      out[i * k + c] = v * s
    }
  }
  return out
}
const attribute = (data: Uint8Array, block: Block, name = '') => {
  const a = new T.BufferAttribute(numbers(data, block), block.k)
  a.name = name
  return a
}
function buildModel(file: ArrayBuffer) {
  const { head, data } = split<Model>(file)
  const root = new T.Group()
  const bones = head.huesos.map(([name, , p, q]) => {
    const b = new T.Bone()
    b.name = name
    b.position.fromArray(p)
    b.quaternion.fromArray(q)
    return b
  })
  head.huesos.forEach(([, parent], i) => (bones[parent] ?? root).add(bones[i]!))
  const skeleton = new T.Skeleton(bones, head.inv.map((m) => new T.Matrix4().fromArray(m)))
  const meshes = head.mallas.map((m) => {
    const g = new T.BufferGeometry()
    const index = new Uint32Array(m.i.n)
    let v = 0
    for (let i = 0; i < m.i.n; i++) index[i] = v += unzig(data[m.i.o + i]! | (data[m.i.o + m.i.n + i]! << 8) | (data[m.i.o + 2 * m.i.n + i]! << 16))
    g.setIndex(new T.BufferAttribute(index, 1))
    g.setAttribute('position', attribute(data, m.position))
    g.setAttribute('normal', attribute(data, m.normal))
    g.setAttribute('uv', attribute(data, m.uv))
    if (m.uv1) g.setAttribute('uv1', attribute(data, m.uv1))
    g.setAttribute('skinIndex', new T.BufferAttribute(Uint8Array.from(numbers(data, m.j), Math.round), 4))
    g.setAttribute('skinWeight', new T.BufferAttribute(Uint8Array.from(numbers(data, m.w), Math.round), 4, true))
    if (m.mn) {
      g.morphTargetsRelative = true
      g.morphAttributes.position = m.mp!.map((b, i) => attribute(data, b, m.mn![i]))
      g.morphAttributes.normal = m.mq!.map((b) => attribute(data, b))
    }
    const head = HEAD[m.m]
    const mesh = new T.SkinnedMesh(g, head ? headMaterial(head) : bodyMaterial(m.m))
    mesh.castShadow = mesh.receiveShadow = Boolean(head)
    mesh.frustumCulled = false
    root.add(mesh)
    mesh.bind(skeleton, new T.Matrix4())
    return mesh
  })
  return { root, bones, meshes, shoulders: ['trapecio_l', 'trapecio_r'].map((n) => bones.find((b) => b.name === n)!), head: bones.find((b) => b.name === 'head')! }
}

// ── Material de cada ejercicio
const matrix = (v: number[] | Float32Array, at = 0) => new T.Matrix4().compose(
  new T.Vector3().fromArray(v, at), new T.Quaternion().fromArray(v, at + 3).normalize(), new T.Vector3().fromArray(v, at + 7))

function shape([kind, a = 0, b = 0, c = 0, r = 0]: Piece[2], missing: number): T.BufferGeometry {
  if (kind === 'tubo') return new T.CylinderGeometry(a, b, c, 40)
  if (kind === 'bola') return new T.SphereGeometry(a, 24, 16)
  if (kind === 'aro') return new T.TorusGeometry(a, b, 12, 60, c)
  if (kind === 'redonda') {
    const s = new T.Shape(), x = a / 2, y = b / 2
    s.moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r).lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y)
      .lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y)
    return new T.ExtrudeGeometry(s, { depth: c, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 8 })
  }
  const box = new T.BoxGeometry(a, b, c)
  if (missing >= 0) box.setIndex([...box.index!.array].filter((_, i) => Math.floor(i / 6) !== missing)) // muro: sin la cara que taparía a la figura
  return box
}
/** Junta en una sola malla las piezas que se mueven a la vez y son del mismo color */
function buildProps(clip: Clip) {
  const group = new T.Group(), nodes = Array.from({ length: clip.nodos }, () => new T.Group())
  for (const n of nodes) { n.matrixAutoUpdate = false; group.add(n) }
  const lots = new Map<string, { piece: Piece; parts: T.BufferGeometry[] }>()
  for (const piece of clip.piezas) {
    const [node, tone, form, place, special] = piece
    let g = shape(form, special)
    if (g.index) g = g.toNonIndexed()
    g.applyMatrix4(matrix(place))
    g.clearGroups()
    const uv = g.getAttribute('uv') as T.BufferAttribute
    for (let i = 0; i < uv.count; i++) uv.setXY(i, special === -2 ? place[0]! : 0, special === -2 ? place[1]! : 0) // el centro de cada presa
    const key = `${node} ${tone} ${special === -2 ? 'presa' : special >= 0 ? 'muro' : ''}`
    const lot = lots.get(key) ?? { piece, parts: [] }
    lot.parts.push(g)
    lots.set(key, lot)
  }
  for (const { piece: [node, tone, , , special], parts } of lots.values()) {
    const mesh = new T.Mesh(mergeGeometries(parts), bodyMaterial(tone, special === -2, special >= 0 ? T.FrontSide : T.DoubleSide))
    for (const p of parts) p.dispose()
    mesh.frustumCulled = false
    ;(nodes[node] ?? group).add(mesh)
  }
  return { group, nodes }
}
function drop(group: T.Object3D) {
  group.removeFromParent()
  group.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    o.geometry.dispose()
    ;(o.material as T.Material).dispose()
  })
}

// ── Escena
/** La cámara está a 6,4 m, como en el taller donde se hicieron los ejercicios */
const FAR = 6.4, UP = 0.45, DPR = 2
/** Segundos sin ninguna ficha abierta hasta soltar la memoria */
const KEEP_MS = 60_000

async function buildStage() {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
  try {
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFShadowMap
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(18, 1, 0.1, 50)
    const model = buildModel(await gunzip(modelUrl))
    // Solo la cabeza y el cuello reciben sombra proyectada; la luz va siempre con la cámara
    const light = new T.DirectionalLight(0xffffff, 1), { shadow } = light
    light.castShadow = true
    shadow.mapSize.set(1024, 1024)
    Object.assign(shadow.camera, { left: -0.3, right: 0.3, top: 0.3, bottom: -0.3, near: 0.1, far: 4 })
    shadow.camera.updateProjectionMatrix()
    shadow.bias = -0.0006
    shadow.normalBias = 0.0038
    scene.add(model.root, light, light.target)
    return { renderer, scene, camera, model, light }
  } catch (e) {
    renderer.dispose()
    throw e
  }
}
type Stage = Awaited<ReturnType<typeof buildStage>>
let stage: Promise<Stage> | null = null
let idle: ReturnType<typeof setTimeout> | undefined
let open = 0

function release() {
  const old = stage
  stage = null
  void old?.then((s) => { drop(s.model.root); s.renderer.dispose(); s.renderer.forceContextLoss() }).catch(() => {})
}
/** El móvil puede tirar el contexto WebGL en cualquier momento, también sin ficha abierta: esa escena ya no sirve */
function newStage() {
  const made = buildStage()
  made.then((s) => s.renderer.domElement.addEventListener('webglcontextlost', () => { if (stage === made) release() })).catch(() => {})
  return made
}
/** Cierra una ficha: si no queda ninguna, al rato se suelta la memoria */
function leave() {
  open--
  clearTimeout(idle)
  idle = setTimeout(() => { if (!open) release() }, KEEP_MS)
}
function pose({ model }: Stage, clip: Clip, nodes: T.Group[], v: Float32Array) {
  model.root.position.fromArray(v, ROOT)
  model.root.quaternion.fromArray(v, ROOT + 3).normalize()
  model.shoulders.forEach((b, i) => b.position.fromArray(v, SHOULDERS + 3 * i))
  model.bones.forEach((b, i) => b.quaternion.fromArray(v, BONES + 4 * i).normalize())
  const at = offsets(clip)
  CLOTH.value.forEach((c, i) => c.fromArray(v, at.cloth + 3 * i))
  for (const m of model.meshes) {
    if (m.morphTargetDictionary) clip.mus.forEach((name, i) => {
      const k = m.morphTargetDictionary![name]
      if (k !== undefined) m.morphTargetInfluences![k] = v[at.muscles + i]!
    })
  }
  nodes.forEach((n, i) => { n.matrix.copy(matrix(v, at.nodes + 10 * i)); n.matrixWorldNeedsUpdate = true })
}

export type Player = { stop: () => void }
/** `at`: en qué momento empieza (de 0 a 1). `fill`: en un recuadro, el muro lo llena en vez de flotar en medio. */
type Options = { still: boolean; at?: number; fill?: boolean; onLoop: (n: number) => void; onLost: () => void }

/** Pone la figura en `host` haciendo el ejercicio `id`. Falla si no hay WebGL o no se puede bajar. */
export async function play(host: HTMLElement, id: string, signal: AbortSignal, { still, at = 0, fill, onLoop, onLost }: Options): Promise<Player> {
  const url = CLIPS[`./clips/${id}.bin`]
  if (!url) throw new Error(`Sin figura para ${id}`)
  open++
  const mine = (stage ??= newStage())
  let s: Stage, clip: Clip
  try {
    [s, clip] = await Promise.all([mine.catch((e) => { if (stage === mine) stage = null; throw e }), gunzip(url).then(parseClip)])
    signal.throwIfAborted()
  } catch (e) {
    leave()
    throw e
  }

  const { renderer, scene, camera, model, light } = s, canvas = renderer.domElement
  const props = buildProps(clip), values = new Float32Array(clip.size)
  scene.add(props.group)
  const box = new T.Box3(new T.Vector3().fromArray(clip.caja), new T.Vector3().fromArray(clip.caja, 3))
  const target = box.getCenter(new T.Vector3()), size = box.getSize(new T.Vector3()), to = new T.Vector3(), side = new T.Vector3()
  target.y += 0.05 * size.y
  let angle = (clip.cam * Math.PI) / 180, t = at * clip.d, loops = 0, last = 0, raf = 0, seen = true
  const wall = fill && clip.piezas.some(([, tone, , , special]) => tone === 'madera' && special >= 0) // el panel de escalada, no una pared lisa
  if (wall) target.z = 0.33 // se mira al centro del panel, para que llegue a los bordes

  const draw = () => {
    camera.position.set(target.x + FAR * Math.sin(angle), target.y + UP, target.z + FAR * Math.cos(angle))
    camera.lookAt(target)
    pose(s, clip, props.nodes, sample(clip, t, values))
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    model.head.getWorldPosition(to)
    light.target.position.copy(to)
    light.position.copy(to).addScaledVector(side.set(0.55, 0.52, 0.65).normalize().transformDirection(camera.matrixWorld), 2)
    renderer.render(scene, camera)
  }
  const tick = (now: number) => {
    if (last) t += Math.min(0.1, (now - last) / 1000)
    last = now
    const n = Math.floor(t / clip.d)
    if (n !== loops) onLoop((loops = n))
    draw()
    raf = requestAnimationFrame(tick)
  }
  const run = () => {
    cancelAnimationFrame(raf)
    last = 0
    if (seen && !still) raf = requestAnimationFrame(tick)
  }
  const fit = () => {
    const w = host.clientWidth, h = host.clientHeight
    if (!w || !h) return
    renderer.setPixelRatio(Math.min(devicePixelRatio, DPR))
    renderer.setSize(w, h)
    camera.aspect = w / h
    const tall = 2 * FAR * Math.tan((camera.fov * Math.PI) / 360)
    camera.zoom = wall ? 1.34 : Math.min(1.5, tall / (size.y * 1.14), (tall * camera.aspect) / (Math.max(size.x, size.z) * 1.04))
    camera.updateProjectionMatrix()
    draw()
  }

  // Girar: solo si el dedo va de lado; hacia abajo, el gesto es de la hoja
  let from: { x: number; y: number; angle: number; on: boolean } | null = null
  const down = (e: PointerEvent) => { from = { x: e.clientX, y: e.clientY, angle, on: false } }
  const move = (e: PointerEvent) => {
    if (!from) return
    const dx = e.clientX - from.x, dy = e.clientY - from.y
    if (!from.on) {
      if (Math.hypot(dx, dy) < 6) return
      if (Math.abs(dx) <= Math.abs(dy)) { from = null; return }
      from.on = true
    }
    angle = from.angle - (dx / host.clientWidth) * Math.PI
    if (still || !seen) draw()
  }
  const up = () => { from = null }
  const lost = () => { stop(); onLost() }

  host.append(canvas)
  const end = new AbortController(), on = { signal: end.signal }
  host.addEventListener('pointerdown', down, on)
  window.addEventListener('pointermove', move, on)
  window.addEventListener('pointerup', up, on)
  window.addEventListener('pointercancel', up, on)
  canvas.addEventListener('webglcontextlost', lost, on)
  canvas.addEventListener('copia', draw, on) // la hoja, al cerrarse, copia lo dibujado (ui/motion.ts)
  const watch = new ResizeObserver(fit), look = new IntersectionObserver(([x]) => { seen = Boolean(x?.isIntersecting); run() })
  watch.observe(host)
  look.observe(host)
  function stop() {
    if (end.signal.aborted) return
    end.abort()
    cancelAnimationFrame(raf)
    watch.disconnect()
    look.disconnect()
    drop(props.group)
    if (canvas.parentElement === host) canvas.remove()
    leave()
  }
  fit()
  return { stop }
}
