import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { ChatFile } from '../../data/chatMedia.ts'
import { minutes, plain, type Attachment } from '../../lib/chat.ts'
import { Sheet } from '../../ui/Sheet.tsx'
import { toast } from '../../ui/toast.ts'
import { Miniature } from '../anim/Miniature.tsx'
import { Ico, Play } from './pieces.tsx'
import { useVideo } from './useVideo.ts'
import { Viewer } from './Viewer.tsx'

type About = NonNullable<Attachment['about']>
/** `detail` va en la etiqueta («Serie 2 · 10 kg»); `text`, lo que pide el plan, solo se ve al elegir */
export type ExerciseChoice = { id?: string; name: string; category: string; detail?: string; text?: string }
/** `length`: lo que dura el vídeo entero; hasta que se abre no se sabe */
type Item = ChatFile & { url: string; length?: number }

const MAX_S = 60, FRAMES = 8
const ON_WALL: ExerciseChoice = { name: 'Un bloque del muro', category: 'escalada', text: 'Escalada' }
const aboutOf = (x: ExerciseChoice): About => ({ ...(x.id && { exercise_id: x.id }), name: x.name, ...(x.detail && { detail: x.detail }) })

/** Lo que se va a enviar: se recorta, se dice de qué ejercicio es y se comenta. */
export function SendPreview({ files, name, about: known, exercises, onSend, onClose }: {
  files: ChatFile[]; name: string
  /** De qué ejercicio es, si se viene de él; y los de hoy, para elegir */
  about?: ExerciseChoice; exercises?: ExerciseChoice[]
  onSend: (files: ChatFile[], body: string) => void; onClose: () => void
}) {
  const [items, setItems] = useState<Item[]>(() => files.map((f) => ({ ...f, url: URL.createObjectURL(f.blob) })))
  const [at, setAt] = useState(0)
  const [about, setAbout] = useState(known && aboutOf(known))
  const [text, setText] = useState('')
  const [choosing, setChoosing] = useState(false)
  const item = items[at]!, hasVideo = items.some((x) => x.cut)
  const free = () => { for (const x of items) URL.revokeObjectURL(x.url) }
  const close = () => { free(); onClose() }
  const change = (url: string, x: Partial<Item>) => setItems((l) => l.map((y) => (y.url === url ? { ...y, ...x } : y)))
  function opened(x: Item, v: HTMLVideoElement) {
    if (x.length || !Number.isFinite(v.duration)) return
    change(x.url, { length: v.duration, cut: { from: 0, to: Math.min(v.duration, MAX_S) }, meta: { ...x.meta, w: v.videoWidth, h: v.videoHeight } })
    if (v.duration > MAX_S + 0.5 && items.length > 1) toast('Los vídeos se quedan en 1 minuto. Tócalos para elegir cuál.')
  }
  function remove() {
    if (items.length === 1) return close()
    URL.revokeObjectURL(item.url)
    setItems(items.filter((x) => x !== item))
    setAt(0)
  }
  function send() {
    free()
    onSend(items.map(({ blob, meta, cut, length }) => (cut
      ? { blob, cut, meta: { ...meta, ...(length && { seconds: Math.round((cut.to - cut.from) * 10) / 10 }), ...(about && { about }) } }
      : { blob, meta })), plain(text))
  }
  const pick = (x?: ExerciseChoice) => { setAbout(x && aboutOf(x)); setChoosing(false) }
  return (
    <Viewer label="Antes de enviar" className="w-previa" onClose={close}>
      <header>
        <button type="button" className="w-redondo" aria-label="Descartar" onClick={close}><Ico n="x" /></button>
        {hasVideo && exercises
          ? <button type="button" className="w-deque" onClick={() => setChoosing(true)}><Ico n="dumbbell" s={20} /><span>{about ? <><b>{about.name}</b><small>{about.detail ?? 'Cambiar'}</small></> : <b>¿De qué ejercicio es?</b>}</span><Ico n="down" s={16} /></button>
          : <div className="w-visor-t"><b>Para {name}</b></div>}
        {items.length > 1 ? <button type="button" className="w-redondo" aria-label="Quitar esta" onClick={remove}><Ico n="delete" /></button> : <span className="w-hueco" />}
      </header>
      {item.cut
        ? <VideoStage key={item.url} item={item} cut={item.cut} onOpen={(v) => opened(item, v)} onCut={(cut) => change(item.url, { cut })} />
        : <div className="w-escena"><div className="w-lienzo"><img src={item.url} alt="Foto" /></div></div>}
      {items.length > 1 && (
        <div className="w-minis" role="group" aria-label="Lo que vas a enviar">
          {items.map((x, i) => (
            <button key={x.url} type="button" aria-pressed={i === at} aria-label={`${x.cut ? 'Vídeo' : 'Foto'} ${i + 1}`} onClick={() => setAt(i)}>
              {x.cut ? <video src={`${x.url}#t=0.05`} muted playsInline preload="metadata" onLoadedMetadata={(e) => opened(x, e.currentTarget)} /> : <img src={x.url} alt="" />}
            </button>
          ))}
        </div>
      )}
      <form className="w-comenta" onSubmit={(e) => { e.preventDefault(); send() }}>
        <input aria-label="Añadir un comentario" placeholder="Añade un comentario" value={text} maxLength={500} enterKeyHint="send" onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="w-enviar" aria-label={`Enviar a ${name}`}><Ico n="send" /></button>
      </form>
      {choosing && (
        <Sheet title="¿De qué ejercicio es?" onClose={() => setChoosing(false)}>
          <ol className="rows ex-rows w-elige">
            {[...exercises!, ON_WALL].map((x, i) => (
              <li key={i}><button type="button" className="row" aria-pressed={about?.name === x.name} onClick={() => pick(x)}><Miniature name={x.name} category={x.category} /><span className="row-txt"><b>{x.name}</b>{(x.text ?? x.detail) && <small>{x.text ?? x.detail}</small>}</span></button></li>
            ))}
          </ol>
          <button type="button" className="link centro" onClick={() => pick()}>De ninguno</button>
        </Sheet>
      )}
    </Viewer>
  )
}

type Cut = { from: number; to: number }
function VideoStage({ item, cut, onOpen, onCut }: { item: Item; cut: Cut; onOpen: (v: HTMLVideoElement) => void; onCut: (c: Cut) => void }) {
  const { ref, t, running, pause, toggle, seek, events } = useVideo(cut.from, cut.to)
  const [bad, setBad] = useState(false)
  return (
    <>
      <div className="w-escena" onClick={() => { if (!bad) toggle() }}>
        <div className="w-lienzo">
          <video ref={ref} src={item.url} playsInline preload="auto" {...events} onError={() => setBad(true)}
            // El iPhone no enseña nada hasta que se mueve un poco
            onLoadedMetadata={(e) => { onOpen(e.currentTarget); e.currentTarget.currentTime = Math.max(cut.from, 0.05) }} />
        </div>
        {!running && !bad && <Play s={34} />}
        {bad && <p className="w-subtitulo">Este móvil no puede enseñar ese vídeo, pero puedes enviarlo.</p>}
      </div>
      {item.length && <Trimmer url={item.url} length={item.length} cut={cut} t={t} onGrab={pause} onCut={(c, see) => { onCut(c); seek(see) }} />}
    </>
  )
}

function Trimmer({ url, length, cut: { from, to }, t, onGrab, onCut }: { url: string; length: number; cut: Cut; t: number; onGrab: () => void; onCut: (c: Cut, see: number) => void }) {
  const frames = useFrames(url, length), strip = useRef<HTMLDivElement>(null)
  const grab = useRef<{ what: 'from' | 'to' | 'all'; x: number } & Cut>(null)
  const max = Math.min(MAX_S, length), min = Math.min(1, length), pct = (s: number) => `${(s / length) * 100}%`
  const moveFrom = (x: number) => { const f = Math.min(Math.max(0, x, to - max), to - min); onCut({ from: f, to }, f) }
  const moveTo = (x: number) => { const e = Math.max(Math.min(length, x, from + max), from + min); onCut({ from, to: e }, e - 0.05) }
  const down = (what: 'from' | 'to' | 'all', e: PointerEvent) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); onGrab(); grab.current = { what, x: e.clientX, from, to } }
  function move(e: PointerEvent) {
    const g = grab.current
    if (!g) return
    const d = ((e.clientX - g.x) / strip.current!.clientWidth) * length
    if (g.what === 'from') return moveFrom(g.from + d)
    if (g.what === 'to') return moveTo(g.to + d)
    const f = Math.min(Math.max(0, g.from + d), length - (g.to - g.from))
    onCut({ from: f, to: f + g.to - g.from }, f)
  }
  const drop = () => { grab.current = null }
  const key = (e: KeyboardEvent) => (/ArrowLeft|ArrowDown/.test(e.key) ? -0.2 : /ArrowRight|ArrowUp/.test(e.key) ? 0.2 : 0)
  const slider = (s: number) => {
    const at = Math.round(s * 10) / 10
    return { type: 'button', role: 'slider', 'aria-valuemin': 0, 'aria-valuemax': Math.round(length * 10) / 10, 'aria-valuenow': at, 'aria-valuetext': `${at.toLocaleString('es')} segundos` } as const
  }
  const drag = { onPointerMove: move, onPointerUp: drop, onPointerCancel: drop }
  return (
    <div className="w-recorta">
      <div ref={strip} className="w-recorta-tira">
        {Array.from({ length: FRAMES }, (_, i) => <span key={i} style={{ backgroundImage: frames[i] && `url(${frames[i]})` }} />)}
        <i className="w-fuera" style={{ left: 0, width: pct(from) }} /><i className="w-fuera" style={{ left: pct(to), right: 0 }} />
        <div className="w-marco" style={{ left: pct(from), width: pct(to - from) }} onPointerDown={(e) => down('all', e)} {...drag}>
          <button {...slider(from)} className="w-asa de" aria-label="Mover el principio" onPointerDown={(e) => down('from', e)} {...drag} onKeyDown={(e) => { const d = key(e); if (d) moveFrom(from + d) }} />
          <button {...slider(to)} className="w-asa a" aria-label="Mover el final" onPointerDown={(e) => down('to', e)} {...drag} onKeyDown={(e) => { const d = key(e); if (d) moveTo(to + d) }} />
        </div>
        <b className="w-aguja-r" style={{ left: pct(Math.min(t, length)) }} />
      </div>
      <p><b>{minutes(to - from)}</b>{length > MAX_S ? ' · como mucho 1 minuto' : length - (to - from) > 0.3 ? ` de ${minutes(length)}` : ' · arrastra los lados para recortar'}</p>
    </div>
  )
}

/** Fotogramas repartidos por el vídeo, para la tira de recortar. Sin ellos, la tira se queda lisa. */
function useFrames(url: string, length: number) {
  const [frames, setFrames] = useState<string[]>([])
  useEffect(() => {
    let alive = true
    const v = document.createElement('video'), c = document.createElement('canvas')
    Object.assign(v, { muted: true, playsInline: true, preload: 'auto' })
    v.onloadeddata = async () => {
      c.width = 90; c.height = Math.round((90 * v.videoHeight) / v.videoWidth) || 120
      const out: string[] = []
      for (let i = 0; i < FRAMES && alive; i++) {
        await new Promise((ok) => { v.onseeked = ok; v.currentTime = Math.min(length - 0.05, ((i + 0.5) / FRAMES) * length) })
        if (!alive) return
        c.getContext('2d')?.drawImage(v, 0, 0, c.width, c.height)
        out.push(c.toDataURL('image/jpeg', 0.6))
        setFrames([...out])
      }
    }
    v.src = url
    return () => { alive = false; v.removeAttribute('src'); v.load() }
  }, [url, length])
  return frames
}
