import { placementTransform } from '../lib/geometry/wall.ts'
import type { Point } from '../lib/geometry/homography.ts'
import { HoldShapeView } from './HoldShape.tsx'
import { PanelPhoto } from './PanelPhoto.tsx'
import type { Hold, Panel, WallData } from '../data/walls.ts'
import { panelPlacement } from '../data/walls.ts'

type Props = {
  data: WallData
  imageUrl: (p: Panel) => string
  /** Punto tocado, en unidades de muro */
  center: Point
  /** Escala actual de pantalla (px por unidad de muro) */
  pxPerUnit: number
  /** Presa que se elegirá al soltar, resaltada */
  target: Hold | null
  size?: number
  zoom?: number
}

/**
 * Lupa: muestra ampliada la zona bajo el dedo (que la tapa) y qué presa se elegirá.
 * Se dibuja fija arriba, para que el dedo no la tape.
 */
export function Loupe({ data, imageUrl, center, pxPerUnit, target, size = 120, zoom = 3 }: Props) {
  const span = size / (pxPerUnit * zoom) // unidades de muro que caben en la lupa
  const viewBox = `${center.x - span / 2} ${center.y - span / 2} ${span} ${span}`
  return (
    <div className="loupe" style={{ width: size, height: size }} data-testid="lupa" aria-hidden="true">
      <svg viewBox={viewBox} width={size} height={size}>
        {data.panels.map((p) => {
          const placement = panelPlacement(p)
          const t = data.holds.find((h) => h.id === target?.id && h.panelId === p.id)
          return (
            <g key={p.id} transform={placementTransform(placement)}>
              <PanelPhoto panel={p} id={`lupa-${p.id}`}><image href={imageUrl(p)} width={p.width_px} height={p.height_px} /></PanelPhoto>
              {t && <HoldShapeView shape={t.shape} role="hand" />}
            </g>
          )
        })}
        {/* Cruz en el punto exacto */}
        <path
          d={`M ${center.x - span / 8} ${center.y} H ${center.x + span / 8} M ${center.x} ${center.y - span / 8} V ${center.y + span / 8}`}
          stroke="white" strokeWidth={1.5} vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  )
}
