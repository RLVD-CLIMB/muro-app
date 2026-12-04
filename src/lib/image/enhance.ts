import type { Pixels } from './rectify.ts'

/**
 * Corrige en sitio el balance de blancos, tomando como referencia el muro (los píxeles casi
 * grises; las presas de color no cuentan), y aclara las fotos oscuras. Solo multiplica cada canal por
 * una ganancia fija y limitada, así que los colores de las presas siguen siendo los mismos.
 * Sin muro neutro a la vista no toca nada. Lo transparente (fuera del contorno) se ignora.
 */
export function enhancePixels(p: Pixels): void {
  const d = p.data
  let r = 0, g = 0, b = 0, n = 0
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue
    const max = Math.max(d[i]!, d[i + 1]!, d[i + 2]!)
    const min = Math.min(d[i]!, d[i + 1]!, d[i + 2]!)
    // Casi gris, ni en sombra negra ni quemado
    if (max < 20 || max > 250 || max - min > max * 0.4) continue
    r += d[i]!; g += d[i + 1]!; b += d[i + 2]!; n++
  }
  if (n < (d.length / 4) * 0.05) return

  r /= n; g /= n; b /= n
  const gray = (r + g + b) / 3
  const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
  const wb = [r, g, b].map((c) => clamp(gray / c, 0.8, 1.25))
  // Lo más claro de la foto (percentil 99, ya con el balance) debe llegar casi al blanco.
  // Solo se aclara: una foto quemada no se arregla oscureciéndola
  const hist = new Uint32Array(256)
  let total = 0
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue
    hist[Math.min(255, Math.round(Math.max(d[i]! * wb[0]!, d[i + 1]! * wb[1]!, d[i + 2]! * wb[2]!)))]!++
    total++
  }
  let bright = 255
  for (let seen = 0; bright > 0 && (seen += hist[bright]!) < total * 0.01; ) bright--
  const exposure = bright < 230 ? Math.min(1.6, 240 / Math.max(bright, 1)) : 1
  const gains = wb.map((w) => w * exposure)
  if (gains.every((k) => Math.abs(k - 1) < 0.02)) return

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue
    d[i] = d[i]! * gains[0]!
    d[i + 1] = d[i + 1]! * gains[1]!
    d[i + 2] = d[i + 2]! * gains[2]!
  }
}
