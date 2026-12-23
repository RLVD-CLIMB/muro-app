import { expect, test } from 'vitest'
import { GUIDE, placeGuide } from './guide.ts'

const phone = { w: 390, top: 0, bottom: 844 }
const small = { w: 320, top: 0, bottom: 640 }

test('cada aviso tiene un identificador propio que la base acepta', () => {
  const ids = Object.values(GUIDE).flat().map((s) => s.id)
  expect(ids).toHaveLength(22)
  expect(new Set(ids).size).toBe(22)
  expect(ids.every((id) => /^[a-z0-9-]+$/.test(id))).toBe(true)
  expect(ids.join(',').length).toBeLessThan(1000)
})

test('un botón de abajo lleva el aviso encima; uno de arriba, debajo', () => {
  const low = placeGuide({ x: 100, y: 700, w: 190, h: 50 }, 160, phone)
  expect(low.below).toBe(false)
  expect(low.noteTop + 160 + 22).toBe(700)
  const high = placeGuide({ x: 18, y: 150, w: 354, h: 80 }, 160, phone)
  expect(high.below).toBe(true)
  expect(high.noteTop).toBe(150 + 80 + 22)
})

test('la luz deja 5 px alrededor del botón', () => {
  expect(placeGuide({ x: 100, y: 700, w: 190, h: 50 }, 160, phone).light).toEqual({ x: 95, y: 695, w: 200, h: 60 })
})

test('una zona muy alta se recorta por abajo para que quepa el aviso', () => {
  const { light, noteTop, below } = placeGuide({ x: 18, y: 90, w: 284, h: 500 }, 190, small)
  expect(below).toBe(true)
  expect(light.h).toBeLessThan(510)
  expect(noteTop - (light.y + 5 + light.h - 10)).toBe(22)
  expect(noteTop + 190).toBeLessThanOrEqual(640 - 14)
})

test('el aviso no se sale: respeta la cámara de arriba y la barra de abajo', () => {
  const view = { w: 390, top: 59, bottom: 810 }
  for (const y of [0, 60, 200, 400, 600, 760]) {
    for (const h of [40, 300, 700]) {
      const { noteTop } = placeGuide({ x: 18, y, w: 354, h }, 220, view)
      expect(noteTop).toBeGreaterThanOrEqual(59 + 14)
      expect(noteTop + 220).toBeLessThanOrEqual(810 - 14)
    }
  }
})

test('lo que sigue fuera de la pantalla se corta a 6 px del borde', () => {
  const { light } = placeGuide({ x: 18, y: 390, w: 900, h: 60 }, 160, phone)
  expect(light.x + light.w - 5).toBe(384)
})

test('la flecha apunta al centro de lo iluminado sin llegar a las esquinas del aviso', () => {
  expect(placeGuide({ x: 100, y: 700, w: 190, h: 50 }, 160, phone).arrow).toBe(195)
  expect(placeGuide({ x: 6, y: 700, w: 20, h: 20 }, 160, phone).arrow).toBe(46)
  expect(placeGuide({ x: 370, y: 700, w: 14, h: 20 }, 160, phone).arrow).toBe(344)
})

test('en pantallas anchas el aviso no pasa de 420 px y se queda junto a lo que explica', () => {
  const wide = { w: 1280, top: 0, bottom: 800 }
  const { noteLeft, noteW, arrow } = placeGuide({ x: 1100, y: 200, w: 60, h: 40 }, 160, wide)
  expect(noteW).toBe(420)
  expect(noteLeft + noteW).toBeLessThanOrEqual(1280 - 16)
  expect(arrow).toBe(1130)
  expect(placeGuide({ x: 100, y: 700, w: 190, h: 50 }, 160, phone)).toMatchObject({ noteLeft: 16, noteW: 358 })
})
