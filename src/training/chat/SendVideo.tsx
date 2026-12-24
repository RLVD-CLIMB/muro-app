import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { outbox } from '../../data/chat.ts'
import { prepareChatFile, type ChatFile } from '../../data/chatMedia.ts'
import { newMessage } from '../../data/outbox.ts'
import { toast } from '../../ui/toast.ts'
import { Ico } from './pieces.tsx'
import { SendPreview, type ExerciseChoice } from './SendPreview.tsx'

type Coach = { id: string; name: string }
const Coaches = createContext<{ coaches: Coach[]; ask: (to: Coach, about: ExerciseChoice) => void }>({ coaches: [], ask: () => {} })

/** Deja mandar un vídeo al entrenador desde el entreno. Va por encima de la sesión: pasar de serie no pierde lo elegido. */
export function SendProvider({ me, coaches, children }: { me: string; coaches: Coach[]; children: ReactNode }) {
  const input = useRef<HTMLInputElement>(null)
  const [target, setTarget] = useState<{ to: Coach; about: ExerciseChoice }>()
  const [file, setFile] = useState<ChatFile>()
  const value = useMemo(() => ({ coaches, ask: (to: Coach, about: ExerciseChoice) => { setTarget({ to, about }); input.current!.click() } }), [coaches])

  async function send(files: ChatFile[], body: string) {
    const { to } = target!, m = newMessage(to.id, me, me, { files, body })
    setFile(undefined)
    toast(`Enviando el vídeo a ${to.name}`)
    const box = await outbox(me)
    // Quien está entrenando no ve el chat: cómo ha acabado se le dice aquí
    const stop = box.subscribe((sent) => {
      const waiting = box.list(to.id, me).find((o) => o.id === m.id)
      if (waiting && waiting.state !== 'fallo') return
      stop()
      if (waiting) toast('No se pudo enviar el vídeo. Míralo en Chat')
      else if (sent?.id === m.id) toast(`Vídeo enviado a ${to.name}`)
    })
    box.add(m)
  }
  return (
    <Coaches value={value}>
      {children}
      <input ref={input} type="file" accept="video/*" hidden onChange={(e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (f) prepareChatFile(f).then(setFile, (x: Error) => toast(x.message))
      }} />
      {file && target && <SendPreview files={[file]} name={target.to.name} about={target.about} exercises={[target.about]} onClose={() => setFile(undefined)} onSend={(files, body) => void send(files, body)} />}
    </Coaches>
  )
}

/** Botón para mandar un vídeo de un ejercicio, o de la `serie` que se acaba de hacer. Sin entrenador no sale. */
export function SendVideo({ owner, exercise: { id, name, category }, detail, serie, onAsk }: {
  /** De quién es el plan: con varios entrenadores, se le manda a ese */
  owner?: string; exercise: { id: string; name: string; category: string }; detail?: string; serie?: number; onAsk?: () => void
}) {
  const { coaches, ask } = useContext(Coaches)
  const his = coaches.filter((c) => c.id === owner)
  return (his.length ? his : coaches).map((to) => {
    const go = () => { ask(to, { id, name, category, detail: [serie && `Serie ${serie}`, detail].filter(Boolean).join(' · ') || undefined }); onAsk?.() }
    return serie
      ? <button key={to.id} type="button" className="w-manda" onClick={go}><Ico n="video" s={24} /><span><b>{`Enviar la serie ${serie} a ${to.name}`}</b><small>Grábala o elígela de tu galería</small></span></button>
      : <button key={to.id} type="button" onClick={go}><Ico n="video" />{`Enviar un vídeo a ${to.name}`}</button>
  })
}
