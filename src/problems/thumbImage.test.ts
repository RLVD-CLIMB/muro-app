import { darken } from './thumbImage.ts'

test('darken deja el píxel en gris y al 55 %', () => {
  const px = new Uint8ClampedArray([255, 255, 255, 255, 255, 0, 0, 128])
  darken(px)
  expect([...px.slice(0, 4)]).toEqual([140, 140, 140, 255])
  // El rojo puro pesa poco en el gris (0,2126); la transparencia no cambia
  expect([...px.slice(4)]).toEqual([30, 30, 30, 128])
})
