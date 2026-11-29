import type { Point } from '../lib/geometry/homography.ts'
import type { Rect } from '../lib/image/rectify.ts'

type ClientRect = { left: number; top: number; width: number; height: number }

/** Escala (px de pantalla por unidad de muro) de un SVG con preserveAspectRatio="xMidYMid meet". */
export function pxPerUnit(rect: ClientRect, viewBox: Rect): number {
  return Math.min(rect.width / viewBox.w, rect.height / viewBox.h)
}

/** Convierte un punto de pantalla en coordenadas de muro (incluye el zoom aplicado por CSS). */
export function clientToWall(clientX: number, clientY: number, rect: ClientRect, viewBox: Rect): Point {
  const k = pxPerUnit(rect, viewBox)
  const padX = (rect.width - viewBox.w * k) / 2
  const padY = (rect.height - viewBox.h * k) / 2
  return {
    x: (clientX - rect.left - padX) / k + viewBox.x,
    y: (clientY - rect.top - padY) / k + viewBox.y,
  }
}
