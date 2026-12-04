import type { ReactNode } from 'react'
import { panelCuts, photoPieces, type Panel } from '../data/walls.ts'
import { fadeLine } from '../lib/geometry/cut.ts'

/**
 * Foto de un panel (los `children`, en px de la foto) recortada por su contorno y por los cortes
 * de panorámica, con el fundido hacia el vecino. `id` debe ser único en la página para este panel.
 */
export function PanelPhoto({ panel, id, children }: { panel: Panel; id: string; children: ReactNode }) {
  const pieces = photoPieces(panel)
  const fades = panelCuts(panel).filter((c) => c.soft)
  return (
    <>
      <defs>
        {pieces.length > 0 && (
          <clipPath id={`${id}-c`}>
            {pieces.map((poly, i) => <polygon key={i} points={poly.map((q) => `${q.x},${q.y}`).join(' ')} />)}
          </clipPath>
        )}
        {fades.map((c, i) => {
          const [from, to] = fadeLine(c)
          return (
            <mask key={i} id={`${id}-m${i}`} maskUnits="userSpaceOnUse" x={0} y={0} width={panel.width_px} height={panel.height_px}>
              <linearGradient id={`${id}-g${i}`} gradientUnits="userSpaceOnUse" x1={from.x} y1={from.y} x2={to.x} y2={to.y}>
                <stop offset="0" stopColor="#000" />
                <stop offset="1" stopColor="#fff" />
              </linearGradient>
              <rect width={panel.width_px} height={panel.height_px} fill={`url(#${id}-g${i})`} />
            </mask>
          )
        })}
      </defs>
      <g clipPath={pieces.length > 0 ? `url(#${id}-c)` : undefined}>
        {fades.reduce<ReactNode>((inner, _, i) => <g mask={`url(#${id}-m${i})`}>{inner}</g>, children)}
      </g>
    </>
  )
}
