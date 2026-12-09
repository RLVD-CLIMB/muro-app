import { useState } from 'react'
import { useAuth } from '../auth/AuthProvider.tsx'
import { setClimbLevel } from '../data/training.ts'
import { CLIMB_LEVELS } from '../lib/training.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'

/** El nivel que cada uno indica de sí mismo: solo sirve para avisar de ejercicios exigentes, no bloquea nada. */
export function LevelPicker() {
  const { profile, refreshProfile } = useAuth()
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="level-picker">
      <label>Mi nivel
        <MenuSelect label="Mi nivel" chosen={profile!.climb_level ? [profile!.climb_level] : []}
          options={Object.entries(CLIMB_LEVELS).map(([value, label]) => ({ value, label }))}
          onChange={([l]) => {
            setError(null)
            setClimbLevel(profile!.id, l ?? null).then(refreshProfile).catch(() => setError('No se pudo guardar el nivel'))
          }} />
      </label>
      <p className="muted">Se usa para avisarte de ejercicios que piden más nivel (lastre, campus…). Es solo una orientación.</p>
      {error && <p role="alert" className="error">{error}</p>}
    </div>
  )
}
