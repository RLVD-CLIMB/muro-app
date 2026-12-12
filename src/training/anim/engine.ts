// Animación de ejercicios: un monigote con IK que interpola entre posturas clave.
// Coordenadas del dibujo: x de −100 a 100, y de −50 a 200 (el suelo suele estar en y ≈ 190).
export type P = [number, number]
export type Pose = { sc: P; hc: P; hL: P; hR: P; fL: P; fR: P; tilt?: number; fa?: number }
export type Key = [number, Pose]
export type Prop =
  | { k: 'floor'; y: number }
  | { k: 'bar'; y: number; w?: number; edge?: boolean }
  | { k: 'wall' }
  | { k: 'holds'; at: [number, number, boolean?][] }
  | { k: 'box'; x: number; y: number; w: number; h: number }
  | { k: 'plate'; on: 'hL' | 'hR' | 'hc'; r?: number; dy?: number }
  | { k: 'link'; a: 'hL' | 'hR'; b: 'hL' | 'hR'; plates?: boolean }
  | { k: 'wallv'; x: number }
export type Anim = {
  view: 'front' | 'side'; dur: number; keys: Key[]; props: Prop[]
  cue: string
  /** Si es un ejercicio de mantener, la animación no cuenta repeticiones. */
  hold?: boolean
  arm?: P; leg?: P
}
const ease = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, t)))
const mix = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
/** Postura en el instante u (0–1) del ciclo. */
export function poseAt(keys: Key[], u: number): Pose {
  const x = ((u % 1) + 1) % 1
  let i = 0
  while (i < keys.length - 2 && x >= keys[i + 1]![0]) i++
  const [t0, a] = keys[i]!, [t1, b] = keys[Math.min(i + 1, keys.length - 1)]!
  const k = t1 > t0 ? ease((x - t0) / (t1 - t0)) : 0
  const n = (v?: number, w?: number) => (v === undefined && w === undefined ? undefined : (v ?? 0) + ((w ?? 0) - (v ?? 0)) * k)
  return { sc: mix(a.sc, b.sc, k), hc: mix(a.hc, b.hc, k), hL: mix(a.hL, b.hL, k), hR: mix(a.hR, b.hR, k), fL: mix(a.fL, b.fL, k), fR: mix(a.fR, b.fR, k), tilt: n(a.tilt, b.tilt), fa: n(a.fa, b.fa) }
}
/** Codo o rodilla de dos huesos; `pref` indica hacia dónde prefiere doblar. */
export function ik(a: P, c: P, l1: number, l2: number, pref: P): P {
  const dx = c[0] - a[0], dy = c[1] - a[1], full = Math.hypot(dx, dy) || 0.001
  const d = Math.min(full, l1 + l2 - 0.01)
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x))
  const ux = dx / full, uy = dy / full
  const p1: P = [a[0] + ux * x - uy * h, a[1] + uy * x + ux * h], p2: P = [a[0] + ux * x + uy * h, a[1] + uy * x - ux * h]
  const s = (p: P) => (p[0] - a[0]) * pref[0] + (p[1] - a[1]) * pref[1]
  return s(p1) >= s(p2) ? p1 : p2
}
export type Joints = { head: P; neck: P; sL: P; sR: P; eL: P; eR: P; hL: P; hR: P; pL: P; pR: P; kL: P; kR: P; fL: P; fR: P; tip?: P }
export function joints(pose: Pose, view: 'front' | 'side', arm?: P, leg?: P): Joints {
  const ax = pose.sc[0] - pose.hc[0], ay = pose.sc[1] - pose.hc[1], al = Math.hypot(ax, ay) || 1
  const ux = ax / al, uy = ay / al // del cadera al hombro
  const nx = -uy, ny = ux // perpendicular (hacia la derecha cuando está de pie)
  const sw = view === 'front' ? 14 : 3, hw = view === 'front' ? 8 : 3
  const sL: P = [pose.sc[0] - nx * sw, pose.sc[1] - ny * sw], sR: P = [pose.sc[0] + nx * sw, pose.sc[1] + ny * sw]
  const pL: P = [pose.hc[0] - nx * hw, pose.hc[1] - ny * hw], pR: P = [pose.hc[0] + nx * hw, pose.hc[1] + ny * hw]
  const tr = ((pose.tilt ?? 0) * Math.PI) / 180, c = Math.cos(tr), s = Math.sin(tr)
  const hx = ux * c - uy * s, hy = ux * s + uy * c
  const head: P = [pose.sc[0] + hx * 26, pose.sc[1] + hy * 26], neck: P = [pose.sc[0] + hx * 8, pose.sc[1] + hy * 8]
  const f = view === 'front'
  const aL = arm ?? (f ? [-1, 0.3] : [-0.6, 0.6]), aR = arm ?? (f ? [1, 0.3] : [-0.6, 0.6])
  const lL = leg ?? (f ? [-1, 0] : [1, 0]), lR = leg ?? (f ? [1, 0] : [1, 0])
  const fa = pose.fa
  const tip: P | undefined = fa === undefined ? undefined : [pose.hR[0] + 18 * Math.cos((fa * Math.PI) / 180), pose.hR[1] + 18 * Math.sin((fa * Math.PI) / 180)]
  return {
    head, neck, sL, sR, pL, pR, hL: pose.hL, hR: pose.hR, fL: pose.fL, fR: pose.fR, tip,
    eL: ik(sL, pose.hL, 36, 36, aL), eR: ik(sR, pose.hR, 36, 36, aR), kL: ik(pL, pose.fL, 34, 34, lL), kR: ik(pR, pose.fR, 34, 34, lR),
  }
}
