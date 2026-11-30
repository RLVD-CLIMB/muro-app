import { computeHomography, type Point, type Quad } from '../lib/geometry/homography.ts'
import { boundingQuad, buildRectification } from './rectification.ts'

const HEIGHT = 300

type Props = { url: string; width: number; height: number; corners: Quad; outline: Point[] }

/** Cómo quedará la cara, al momento: la misma transformación que se aplicará, hecha con CSS. */
export function StraightenPreview({ url, width, height, corners, outline }: Props) {
  let view: { k: number; boxWidth: number; matrix: string } | null = null
  try {
    const r = buildRectification(corners, outline)
    const h = computeHomography(boundingQuad(outline), boundingQuad(outline).map((p) => {
      const w = r.h[6] * p.x + r.h[7] * p.y + r.h[8]
      return { x: (r.h[0] * p.x + r.h[1] * p.y + r.h[2]) / w, y: (r.h[3] * p.x + r.h[4] * p.y + r.h[5]) / w }
    }) as Quad)
    const k = HEIGHT / r.out.h
    view = {
      k,
      boxWidth: r.out.w * k,
      matrix: `scale(${k}) translate(${-r.out.x}px, ${-r.out.y}px) matrix3d(${h[0]},${h[3]},0,${h[6]},${h[1]},${h[4]},0,${h[7]},0,0,1,0,${h[2]},${h[5]},0,${h[8]})`,
    }
  } catch {
    // Esquinas cruzadas o alineadas: no hay vista previa
  }
  if (!view) return <p className="error wizard-error">Con esas esquinas no se puede enderezar.</p>
  return (
    <div className="straighten-preview" style={{ width: view.boxWidth, height: HEIGHT }}>
      <img alt="Cómo quedará la cara" src={url} style={{ width, height, transform: view.matrix,
        clipPath: `polygon(${outline.map((p) => `${p.x}px ${p.y}px`).join(',')})` }} />
    </div>
  )
}
