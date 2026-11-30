import { tileDraw } from './contour.ts'

test('una foto más estrecha que el recorte no se estira: solo se pinta lo que existe', () => {
  expect(tileDraw({ x: 0, y: 700, side: 1024 }, 872, 1810)).toEqual([0, 700, 872, 1024, 0, 0, 872, 1024])
})

test('un recorte que empieza fuera se coloca desplazado y a su escala', () => {
  expect(tileDraw({ x: -200, y: -100, side: 2048 }, 1000, 3000)).toEqual([0, 0, 1000, 1948, 100, 50, 500, 974])
})
