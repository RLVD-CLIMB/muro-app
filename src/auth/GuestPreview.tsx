import { useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { Sheet } from '../ui/Sheet.tsx'
import { TabBar } from '../ui/TabBar.tsx'
import { AuthFlow } from './LoginPage.tsx'

export type PreviewKind = 'crear' | 'comunidad' | 'entreno' | 'perfil'

const PODIUM = (
  <>
    <div className="podium compact">
      <div className="p1"><b className="avatar">BE</b><strong>Bea</strong><small>14 pts</small><i>2</i></div>
      <div className="p0"><b className="avatar">AN</b><strong>Ana</strong><small>18 pts</small><i>1</i></div>
      <div className="p2"><b className="avatar">CA</b><strong>Carlos</strong><small>12 pts</small><i>3</i></div>
    </div>
    <ol className="ranking pts">
      <li><span>1</span><span className="av">AN</span><span className="who"><strong>Ana</strong><small>4 bloques · máx. 6C</small></span><b className="p">18<small>pts</small></b></li>
      <li><span>2</span><span className="av">BE</span><span className="who"><strong>Bea</strong><small>3 bloques · máx. 6B</small></span><b className="p">14<small>pts</small></b></li>
    </ol>
  </>
)

const DAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const TINT = ['#5a2c1c', '', '#4f4a1c', '', '#33306a', '', '#25365a']
const WEEK = (
  <div className="week-card" style={{ '--fzc': '#8bc58a' } as React.CSSProperties}>
    <p><strong>Esta semana</strong><span>Base</span></p>
    <ul className="week-row">
      {DAYS.map((d, i) => <li key={d}><small>{d}</small><button type="button" tabIndex={-1} className={TINT[i] ? '' : 'free'} style={TINT[i] ? { background: TINT[i], color: '#fff' } : undefined}><i /></button></li>)}
    </ul>
  </div>
)

const ROLES = (
  <div className="gp-roles">
    {[['Salida', '#34c759'], ['Mano', '#0a84ff'], ['Pie', '#ffd60a'], ['Top', '#ff453a']].map(([t, c]) => (
      <span key={t}><i style={{ borderColor: c }} />{t}</span>
    ))}
  </div>
)

const STATS = (
  <dl className="gp-stats">
    {[['24', 'bloques'], ['6B', 'mejor grado'], ['3', 'insignias']].map(([n, t]) => <div key={t}><dt>{n}</dt><dd>{t}</dd></div>)}
  </dl>
)

const COPY: Record<PreviewKind, { title: string; frame: ReactNode; pitch: string; items: string[] }> = {
  crear: { title: 'Crear', frame: ROLES, pitch: 'Inventa tus propios bloques', items: ['Marca salida, manos, pies y top sobre la foto del muro', 'Ponles nombre y grado', 'Compártelos con quien escala contigo'] },
  comunidad: { title: 'Comunidad', frame: PODIUM, pitch: 'Compite con tu grupo', items: ['Ranking del mes y podio', 'Retos semanales y mensuales', 'Reyes de cada bloque'] },
  entreno: { title: 'Entreno', frame: WEEK, pitch: 'Entrena con un plan', items: ['Sesiones con temporizador y tus marcas', 'Tests y gráficas de cómo mejoras', 'Con entrenador, si quieres'] },
  perfil: { title: 'Perfil', frame: STATS, pitch: 'Lleva la cuenta de lo que escalas', items: ['Tus bloques hechos, con intentos y grado', 'Insignias que vas ganando', 'Tus carpetas de bloques'] },
}

/** Lo que ve quien no tiene cuenta en cada pestaña: una muestra de la pantalla y el botón de crear cuenta, que abre una ventana encima */
export function GuestPreview({ kind }: { kind: PreviewKind }) {
  const [open, setOpen] = useState<'crear' | 'entrar' | null>(null)
  const [heading, setHeading] = useState('Crear cuenta')
  const loc = useLocation()
  const c = COPY[kind]
  return (
    <main className="narrow guest-preview">
      <h1>{c.title}</h1>
      <div className="gp-frame" aria-hidden="true">{c.frame}</div>
      <h2>{c.pitch}</h2>
      <ul className="grupo gp-list">
        {c.items.map((t) => <li key={t}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>{t}</li>)}
      </ul>
      <button type="button" onClick={() => setOpen('crear')}>Crear cuenta</button>
      <button type="button" className="link" onClick={() => setOpen('entrar')}>Ya tengo cuenta</button>
      <TabBar />
      {open && (
        <Sheet title={heading} x onClose={() => setOpen(null)}>
          <AuthFlow embedded onHeading={setHeading} volver={loc.pathname + loc.search} initial={open} />
        </Sheet>
      )}
    </main>
  )
}
