import type { Attachment } from '../../lib/chat.ts'
import { initials } from '../../lib/initials.ts'

const PATHS = {
  back: 'M15 5l-7 7 7 7', plus: 'M12 5v14M5 12h14', camera: 'M4 8h3l2-2h6l2 2h3v11H4ZM12 16.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', send: 'M12 19V5M6 11l6-6 6 6',
  gallery: 'M4 5h16v14H4ZM4 16l5-5 4 4 2-2 5 5M15.5 9.5h.01', video: 'M3.5 7h11v10h-11ZM14.5 11l6-3.5v9l-6-3.5', x: 'M6 6l12 12M18 6 6 18', down: 'M6 9l6 6 6-6',
  reply: 'M9 7 4 12l5 5M4 12h9a6 6 0 0 1 6 6v1', copy: 'M9 9h11v11H9ZM5 15H4V4h11v1', edit: 'M4 20h4L19 9l-4-4L4 16ZM13 7l4 4', delete: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v5M14 11v5',
  dumbbell: 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM16 16l4 4',
  retry: 'M20 11a8 8 0 1 0-.8 5M20 4v7h-7', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7.5V12l3 2', none: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM5.8 5.8l12.4 12.4',
}
export type IconName = keyof typeof PATHS
export const Ico = ({ n, s = 22 }: { n: IconName; s?: number }) => <svg className="w-ico" width={s} height={s} viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[n]} /></svg>

export const Face = ({ name, s = 38 }: { name: string; s?: number }) => <span className="w-cara" style={{ width: s, height: s, fontSize: s * 0.36 }} aria-hidden="true">{initials(name)}</span>

export const Play = ({ s = 28 }: { s?: number }) => <span className="w-play" aria-hidden="true"><svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor"><path d="M8 4.8c0-.8.9-1.3 1.6-.9l10 6.9c.7.4.7 1.4 0 1.9l-10 7c-.7.4-1.6 0-1.6-.9Z" /></svg></span>
/** De qué ejercicio es un vídeo */
export const ExerciseTag = ({ about }: { about: NonNullable<Attachment['about']> }) => <span className="w-etiq"><Ico n="dumbbell" s={16} /><span><b>{about.name}</b>{about.detail && <small>{about.detail}</small>}</span></span>

export type TickState = 'waiting' | 'failed' | 'sent' | 'read'
const TICKS: Record<TickState, [label: string, path: string]> = {
  waiting: ['Pendiente de enviar', PATHS.clock],
  failed: ['No se ha enviado', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7.5V13M12 16.4h.01'],
  sent: ['Enviado', 'M4 13l5.500 6L20 6'],
  read: ['Leído', 'M2 13l6 6L20 6M14 17.500l2 1.500L28 6'],
}
export const Ticks = ({ state }: { state: TickState }) => (
  <svg className={`w-tics ${state}`} width={state === 'read' ? 18 : 13} height="13" viewBox={state === 'read' ? '0 0 32 24' : '0 0 24 24'} role="img" aria-label={TICKS[state][0]}><path d={TICKS[state][1]} /></svg>
)
