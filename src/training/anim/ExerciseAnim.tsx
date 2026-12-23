import { useEffect, useRef, useState, type ReactNode } from 'react'
import { animationFor, figureFor } from './catalog.ts'
import { joints, poseAt, type Anim, type Joints, type P, type Pose, type Prop } from './engine.ts'
import { miniature } from './Miniature.tsx'

const OR = '#ff7a3d', OR_L = '#ffa070', OR_D = '#c8470f', OR_F = '#8f3a14'
const Seg = ({ a, b, w, c, o = 1 }: { a: P; b: P; w: number; c: string; o?: number }) => (
  <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={c} strokeWidth={w} strokeLinecap="round" opacity={o} />
)
const Tube = ({ a, b, w, far }: { a: P; b: P; w: number; far?: boolean }) =>
  far ? <Seg a={a} b={b} w={w} c={OR_F} /> : (
    <g>
      <Seg a={a} b={b} w={w} c={OR_D} />
      <Seg a={[a[0] - 1.2, a[1] - 1.2]} b={[b[0] - 1.2, b[1] - 1.2]} w={w * 0.72} c={OR} />
      <Seg a={[a[0] - w * 0.2, a[1] - w * 0.1]} b={[b[0] - w * 0.2, b[1] - w * 0.1]} w={w * 0.2} c={OR_L} o={0.8} />
    </g>
  )
const Dot = ({ at, r = 4.4 }: { at: P; r?: number }) => <circle cx={at[0]} cy={at[1]} r={r} fill="#1c1c1e" stroke="#ececee" strokeWidth={2.2} />

function Figure({ j, view }: { j: Joints; view: 'front' | 'side' }) {
  const tw = view === 'front' ? [15, 11] : [10, 9]
  const ax = j.sL[0] - j.sR[0], ay = j.sL[1] - j.sR[1]
  const l = Math.hypot(ax, ay) || 1
  const sc: P = [(j.sL[0] + j.sR[0]) / 2, (j.sL[1] + j.sR[1]) / 2], hc: P = [(j.pL[0] + j.pR[0]) / 2, (j.pL[1] + j.pR[1]) / 2]
  const dx = hc[0] - sc[0], dy = hc[1] - sc[1], dl = Math.hypot(dx, dy) || 1
  const nx = -dy / dl, ny = dx / dl // perpendicular al torso
  void l; void ax; void ay
  const [w0, w1] = tw as [number, number]
  const pts: P[] = [[sc[0] - nx * w0, sc[1] - ny * w0], [sc[0] + nx * w0, sc[1] + ny * w0], [hc[0] + nx * w1, hc[1] + ny * w1], [hc[0] - nx * w1, hc[1] - ny * w1]]
  const poly = pts.map((p) => p.join(',')).join(' ')
  const far = view === 'side'
  const near = (
    <>
      <Tube a={j.pR} b={j.kR} w={15} /><Tube a={j.kR} b={j.fR} w={13} />
    </>
  )
  const arms = (
    <>
      <Tube a={j.sR} b={j.eR} w={12} far={false} /><Tube a={j.eR} b={j.hR} w={10} />
      {j.tip && <Tube a={j.hR} b={j.tip} w={7} />}
    </>
  )
  return (
    <g>
      <Tube a={j.pL} b={j.kL} w={15} far={far} /><Tube a={j.kL} b={j.fL} w={13} far={far} />
      {far && <><Tube a={j.sL} b={j.eL} w={12} far /><Tube a={j.eL} b={j.hL} w={10} far /></>}
      {!far && near}
      <polygon points={poly} fill={OR_D} stroke={OR_D} strokeWidth={5} strokeLinejoin="round" />
      <polygon points={poly} fill={OR} stroke={OR} strokeWidth={2} strokeLinejoin="round" />
      {far && near}
      {!far && <><Tube a={j.sL} b={j.eL} w={12} /><Tube a={j.eL} b={j.hL} w={10} /></>}
      {arms}
      <circle cx={j.head[0]} cy={j.head[1]} r={13} fill={OR_D} /><circle cx={j.head[0] - 1.5} cy={j.head[1] - 1.5} r={11} fill={OR} /><circle cx={j.head[0] - 4} cy={j.head[1] - 5} r={4} fill={OR_L} opacity={0.7} />
      {[j.sL, j.eL, j.sR, j.eR, j.pL, j.kL, j.pR, j.kR, j.neck].map((p, i) => <Dot key={i} at={p} r={i === 8 ? 3.4 : 4.4} />)}
      {[j.hL, j.hR, j.fL, j.fR].map((p, i) => <Dot key={'e' + i} at={p} r={3.4} />)}
    </g>
  )
}
function Props({ props, pose }: { props: Prop[]; pose: Pose }) {
  return (
    <g fill="currentColor" stroke="currentColor" opacity={0.9}>
      {props.map((p, i) => {
        switch (p.k) {
          case 'floor': return <rect key={i} x={-80} y={p.y} width={160} height={4} rx={2} opacity={0.3} stroke="none" />
          case 'bar': return <g key={i} stroke="none"><rect x={-(p.w ?? 80)} y={p.y - 4} width={(p.w ?? 80) * 2} height={8} rx={4} opacity={0.3} />{p.edge && <rect x={-16} y={p.y - 4} width={32} height={8} rx={4} fill={OR} />}</g>
          case 'wall': return <rect key={i} x={-96} y={-46} width={192} height={244} rx={12} opacity={0.12} stroke="none" />
          case 'wallv': return <rect key={i} x={p.x - 2} y={-30} width={4} height={220} rx={2} opacity={0.3} stroke="none" />
          case 'holds': return <g key={i} stroke="none">{p.at.map(([x, y, on], k) => <ellipse key={k} cx={x} cy={y} rx={8} ry={5.5} fill={on ? OR : 'currentColor'} opacity={on ? 1 : 0.3} />)}</g>
          case 'box': return <rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} rx={4} opacity={0.25} stroke="none" />
          case 'plate': {
            const at = p.on === 'hc' ? pose.hc : pose[p.on]
            return <circle key={i} cx={at[0]} cy={at[1] + (p.dy ?? 0)} r={p.r ?? 9} fill="#2c2c2e" stroke={OR} strokeWidth={3} />
          }
          case 'link': {
            const a = pose[p.a], b = pose[p.b]
            return <g key={i}><line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#8e8e93" strokeWidth={3} strokeLinecap="round" />{p.plates && [a, b].map((q, k) => <rect key={k} x={q[0] + (k ? 3 : -9) } y={q[1] - 9} width={6} height={18} rx={2} fill="#2c2c2e" stroke={OR} strokeWidth={1.5} />)}</g>
          }
        }
      })}
    </g>
  )
}
const reduced = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
function useCycle(dur: number) {
  const [t, setT] = useState(0)
  useEffect(() => {
    if (reduced() || typeof requestAnimationFrame !== 'function') return
    let raf = 0
    const t0 = performance.now()
    const tick = (now: number) => { setT((now - t0) / 1000); raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [dur])
  return t
}
export function Frame({ anim, u }: { anim: Anim; u: number }) {
  const pose = poseAt(anim.keys, u)
  const j = joints(pose, anim.view, anim.arm, anim.leg)
  return <g><Props props={anim.props} pose={pose} /><Figure j={j} view={anim.view} /></g>
}
/** El monigote plano: solo si la figura 3D no se puede ver (móvil sin WebGL, sin conexión la primera vez). */
function Flat({ anim, onLoop }: { anim: Anim; onLoop: (n: number) => void }) {
  const u = useCycle(anim.dur) / anim.dur
  const n = Math.floor(u)
  useEffect(() => { onLoop(n) }, [n, onLoop])
  return <svg viewBox="-100 -48 200 262" role="img" aria-hidden="true"><Frame anim={anim} u={u} /></svg>
}
const has3d = () => typeof WebGL2RenderingContext !== 'undefined' && typeof DecompressionStream !== 'undefined'

/** La figura 3D dentro de `stage`; `flat` si el móvil no puede con ella. */
function useFigure(id: string, fill = false) {
  const stage = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'flat'>(() => (has3d() ? 'loading' : 'flat'))
  const [loops, setLoops] = useState(0)
  useEffect(() => {
    if (!stage.current) return
    const stop = new AbortController()
    let player: { stop: () => void } | undefined
    const flat = () => { if (!stop.signal.aborted) setState('flat') }
    // three.js solo se baja aquí, al abrir la primera figura
    import('./figure/figure.ts')
      .then((m) => (stop.signal.aborted ? undefined : m.play(stage.current!, id, stop.signal, { still: reduced(), fill, onLoop: setLoops, onLost: flat })))
      .then((p) => { if (stop.signal.aborted) p?.stop(); else if (p) { player = p; setState('ready') } })
      .catch(flat)
    return () => { stop.abort(); player?.stop() }
  }, [id, fill])
  return { stage, state, loops, setLoops }
}

/** Animación del ejercicio: la figura 3D, que se gira arrastrando de lado. */
export function ExerciseAnim({ name, category }: { name: string; category: string }) {
  const anim = animationFor(name, category)
  const { stage, state, loops, setLoops } = useFigure(figureFor(name, category))
  return (
    <figure className="exercise-anim" aria-label={`Animación de ${name}`}>
      {state === 'flat' ? <Flat anim={anim} onLoop={setLoops} /> : (
        <div ref={stage} className="exercise-3d" aria-hidden="true">
          {state === 'loading' && <span>Cargando la figura…</span>}
        </div>
      )}
      <figcaption>
        {!anim.hold && <b>×{loops + 1}</b>}
        <span>{anim.cue}</span>
        {state === 'ready' && <small>Arrastra para girar</small>}
      </figcaption>
    </figure>
  )
}

/** La figura de la sesión, en su recuadro. Escondida se para sola (no se ve) y al volver no se carga otra vez; el recuadro sigue en su sitio. */
export function LiveFigure({ name, category, hidden, children }: { name: string; category: string; hidden: boolean; children?: ReactNode }) {
  const id = figureFor(name, category)
  const { stage, state, setLoops } = useFigure(id, true)
  return (
    <div className={hidden ? 'fig3 off' : 'fig3'}>
      {state !== 'flat' ? (
        <div ref={stage} className="exercise-3d" aria-hidden="true">
          {state === 'loading' && <img src={miniature(id)} alt="" />}
        </div>
      ) : !hidden && <Flat anim={animationFor(name, category)} onLoop={setLoops} />}
      {children}
    </div>
  )
}
