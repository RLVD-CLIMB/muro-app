import { findInsert } from './snapInsert.ts'

/** Recorte claro con manchas oscuras (cx, cy, radio) */
function patch(side: number, spots: [number, number, number][]) {
  return Array.from({ length: side * side }, (_, i) =>
    spots.some(([x, y, r]) => Math.hypot((i % side) - x, Math.floor(i / side) - y) <= r) ? 20 : 150)
}

test('encuentra el agujero oscuro más cercano al centro', () => {
  const found = findInsert(patch(31, [[19, 17, 2], [4, 4, 2]]), 31)!
  expect(found.x).toBeCloseTo(19, 1)
  expect(found.y).toBeCloseTo(17, 1)
})

test('sin contraste o con solo manchas grandes no mueve el punto', () => {
  expect(findInsert(patch(31, []), 31)).toBeNull()
  expect(findInsert(patch(31, [[15, 15, 12]]), 31)).toBeNull()
})
