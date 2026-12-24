import type { ReactNode } from 'react'
import { exercisePhotoUrl, type Exercise } from '../data/training.ts'
import { CLIMB_LEVELS, EXERCISE_CATEGORIES, MEASURES, videoSource, videoThumb, type ClimbLevel, type ExerciseCategory, type Measure } from '../lib/training.ts'
import { Sheet } from '../ui/Sheet.tsx'
import { ExerciseAnim } from './anim/ExerciseAnim.tsx'
import { SendVideo } from './chat/SendVideo.tsx'

/** Ficha de un ejercicio: foto, vídeo de demostración y explicación. */
export function ExerciseSheet({ exercise: x, onClose, onEdit, send, children }: {
  exercise: Exercise; onClose: () => void; onEdit?: () => void; children?: ReactNode
  /** Para mandarle un vídeo al entrenador: de quién es el plan y cuántos kilos tocan */
  send?: { owner: string; detail?: string }
}) {
  const thumb = x.video_url ? videoThumb(x.video_url) : null
  return (
    <Sheet title={x.name} onClose={onClose}>
      <p className="muted">
        {EXERCISE_CATEGORIES[x.category as ExerciseCategory] ?? x.category} · se mide en {MEASURES[x.measure as Measure] ?? x.measure}
        {x.is_test && <span className="badge">Test máximos</span>}
      </p>
      <ExerciseAnim name={x.name} category={x.category} />
      {x.photo_path && <img className="exercise-photo" src={exercisePhotoUrl(x.photo_path)} alt={`Foto de ${x.name}`} />}
      {x.video_url && (
        <a className="exercise-video" href={x.video_url} target="_blank" rel="noopener noreferrer">
          {thumb && <img src={thumb} alt="" />}
          <span>▶ Ver vídeo en {videoSource(x.video_url)}</span>
        </a>
      )}
      {x.description && <p className="exercise-text">{x.description}</p>}
      {x.min_level && <p className="muted">Pensado para nivel {CLIMB_LEVELS[x.min_level as ClimbLevel]?.toLowerCase() ?? x.min_level} o superior.</p>}
      {x.evidence && <p className="muted"><strong>Qué dice la evidencia:</strong> {x.evidence}</p>}
      {children}
      <div className="sheet-actions">
        {send && <SendVideo {...send} exercise={x} onAsk={onClose} />}
        {onEdit && <button type="button" className="secondary" onClick={onEdit}>Editar</button>}
        <button type="button" className="link" onClick={onClose}>Cerrar</button>
      </div>
    </Sheet>
  )
}
