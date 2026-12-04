import { enhancePixels } from './enhance.ts'
import type { Pixels } from './rectify.ts'

type RGBA = [number, number, number, number]

/** Imagen de `n` píxeles: el muro (`wall`) y, si se pide, un 20 % de presa de color */
function photo(wall: RGBA, hold?: RGBA, n = 1000): Pixels {
  const data = new Uint8ClampedArray(n * 4)
  for (let i = 0; i < n; i++) data.set(hold && i % 5 === 0 ? hold : wall, i * 4)
  return { width: n, height: 1, data }
}
const px = (p: Pixels, i: number) => Array.from(p.data.slice(i * 4, i * 4 + 4))

test('un muro con dominante amarilla vuelve a gris neutro', () => {
  const p = photo([200, 190, 160, 255])
  enhancePixels(p)
  const [r, g, b] = px(p, 1)
  expect(Math.max(r!, g!, b!) - Math.min(r!, g!, b!)).toBeLessThan(6)
})

test('un muro oscuro con luz muy cálida pierde la dominante', () => {
  const p = photo([36, 33, 25, 255], [240, 230, 200, 255])
  enhancePixels(p)
  const [r, , b] = px(p, 1)
  expect(b! / r!).toBeGreaterThan(0.85)
})

test('una foto oscura se aclara, pero con límite', () => {
  const p = photo([90, 90, 90, 255])
  enhancePixels(p)
  expect(px(p, 1)[0]).toBeGreaterThan(110)
  expect(px(p, 1)[0]).toBeLessThanOrEqual(90 * 1.6 + 1)
})

test('una foto ya buena casi no cambia', () => {
  const p = photo([235, 235, 235, 255], [200, 30, 40, 255])
  enhancePixels(p)
  expect(px(p, 1)).toEqual([235, 235, 235, 255])
  expect(px(p, 0)).toEqual([200, 30, 40, 255])
})

test('una presa roja sigue siendo roja tras corregir el muro', () => {
  const p = photo([200, 190, 160, 255], [200, 30, 40, 255])
  enhancePixels(p)
  const [r, g, b] = px(p, 0)
  expect(r).toBeGreaterThan(180)
  expect(r!).toBeGreaterThan(3.5 * Math.max(g!, b!))
})

test('un muro oscuro con presas claras bien expuestas no se aclara', () => {
  const p = photo([60, 60, 60, 255], [245, 245, 240, 255])
  enhancePixels(p)
  expect(px(p, 1)).toEqual([60, 60, 60, 255])
})

test('sin muro neutro no toca el balance de blancos', () => {
  const p = photo([220, 40, 40, 255]) // todo es «presa»: no hay referencia
  enhancePixels(p)
  const [r, g, b] = px(p, 1)
  expect(g).toBe(b)
  expect(r! / g!).toBeCloseTo(220 / 40, 1)
})

test('lo transparente (fuera del contorno) no cuenta ni cambia', () => {
  const p = photo([235, 235, 235, 255], [0, 0, 0, 0])
  enhancePixels(p)
  expect(px(p, 0)).toEqual([0, 0, 0, 0])
  expect(px(p, 1)).toEqual([235, 235, 235, 255])
})
