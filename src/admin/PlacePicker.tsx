import { lazy, Suspense } from 'react'
import type { Point } from './SiteMap.tsx'

const SiteMap = lazy(() => import('./SiteMap.tsx'))

/** Dónde está un sitio: tocando el mapa o con la ubicación del móvil */
export function PlacePicker({ place, onPick, onError }: { place: Point | null; onPick: (p: Point) => void; onError: (message: string) => void }) {
  return (
    <>
      <p className="fieldlbl">Ubicación <span className="muted">(toca el mapa)</span></p>
      <Suspense fallback={<p className="muted" aria-busy="true">Cargando el mapa…</p>}>
        <SiteMap picked={place} onPick={onPick} />
      </Suspense>
      <button type="button" className="secondary locate" onClick={() => {
        if (!navigator.geolocation) return onError('Este dispositivo no da la ubicación')
        navigator.geolocation.getCurrentPosition(
          ({ coords }) => onPick({ lat: coords.latitude, lng: coords.longitude }),
          () => onError('No se pudo obtener tu ubicación'), { enableHighAccuracy: true, timeout: 15000 })
      }}>◎ Usar mi ubicación actual</button>
    </>
  )
}
