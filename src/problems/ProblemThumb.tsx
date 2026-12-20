import { useEffect, useId, useMemo, useState } from 'react'
import type { HoldRole } from '../lib/roles.ts'
import { placementsById, wallBounds, type WallData } from '../data/walls.ts'
import { panelImageUrl } from '../data/wallsApi.ts'
import { panelPlacement } from '../data/walls.ts'
import { panelToWall, placementTransform } from '../lib/geometry/wall.ts'
import type { HoldShape } from '../lib/geometry/shapes.ts'
import { HoldShapeView } from '../wall/HoldShape.tsx'
import { PanelPhoto } from '../wall/PanelPhoto.tsx'
import { thumbUrl } from './thumbImage.ts'

const corners = (s: HoldShape) => s.type === 'ellipse'
  ? [{ x: s.cx - Math.max(s.rx, s.ry), y: s.cy - Math.max(s.rx, s.ry) }, { x: s.cx + Math.max(s.rx, s.ry), y: s.cy + Math.max(s.rx, s.ry) }]
  : s.points

/** El muro en pequeño, recortado a las presas del bloque (con un margen) y en modo foco. */
export function ProblemThumb({ wall: full, roles, since }: { wall: WallData; roles: Readonly<Record<string, HoldRole>>; since?: string }) {
  // Solo los paneles que ya estaban cuando se hizo el bloque: ampliar la pared no cambia las miniaturas viejas
  const wall = useMemo(() => {
    const then = since ? full.panels.filter((p) => !p.created_at || p.created_at <= since) : full.panels
    // Un bloque anterior a todos los paneles (datos importados) se ve con el muro de ahora
    return then.length ? { ...full, panels: then } : full
  }, [full, since])
  // Ids únicos por miniatura: en la lista hay muchas en la misma página
  const uid = useId().replace(/[^\w-]/g, '')
  /** Copia pequeña de cada foto; null = no se pudo, se usa la grande con filtro; sin clave = aún no está */
  const [small, setSmall] = useState<Record<string, string | null>>({})
  useEffect(() => {
    let alive = true
    for (const p of wall.panels) {
      void thumbUrl(panelImageUrl(p)).then((url) => { if (alive) setSmall((s) => ({ ...s, [p.id]: url })) })
    }
    return () => { alive = false }
  }, [wall.panels])
  const place = placementsById(wall.panels)
  const marked = wall.holds.filter((h) => roles[h.id] && place[h.panelId])
  const pts = marked.flatMap((h) => corners(h.shape).map((p) => panelToWall(p, place[h.panelId]!)))
  // Sin presas marcadas: el muro entero
  const b = wallBounds(wall.panels)
  const xs = pts.length ? pts.map((p) => p.x) : [b.x, b.x + b.w], ys = pts.length ? pts.map((p) => p.y) : [b.y, b.y + b.h]
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const side = pts.length ? Math.max(x1 - x0, y1 - y0) * 1.15 + 60 : Math.max(x1 - x0, y1 - y0)
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
  return (
    <svg className="thumb" aria-hidden="true" viewBox={`${cx - side / 2} ${cy - side / 2} ${side} ${side}`} preserveAspectRatio="xMidYMid slice">
      <filter id={`${uid}-foco`}><feColorMatrix type="saturate" values="0" /><feComponentTransfer>
        <feFuncR type="linear" slope="0.55" /><feFuncG type="linear" slope="0.55" /><feFuncB type="linear" slope="0.55" />
      </feComponentTransfer></filter>
      {wall.panels.map((p) => (
        <g key={p.id} transform={placementTransform(panelPlacement(p))}>
          <PanelPhoto panel={p} id={`${uid}-${p.id}`}>
            {small[p.id] ? <image href={small[p.id]!} width={p.width_px} height={p.height_px} preserveAspectRatio="none" />
              : small[p.id] === null && <image href={panelImageUrl(p)} width={p.width_px} height={p.height_px} filter={`url(#${uid}-foco)`} />}
          </PanelPhoto>
          {marked.filter((h) => h.panelId === p.id).map((h) => <HoldShapeView key={h.id} shape={h.shape} role={roles[h.id]!} thin />)}
        </g>
      ))}
    </svg>
  )
}
