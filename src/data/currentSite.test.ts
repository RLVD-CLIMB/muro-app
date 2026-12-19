import { setCurrentSite, siteWalls } from './currentSite.ts'

const walls = [
  { id: 'a', site_id: 's1', is_active: true },
  { id: 'b', site_id: 's2', is_active: true },
  { id: 'c', site_id: 's1', is_active: false },
]
afterEach(() => localStorage.clear())

test('sin elegir, las del sitio de la primera activa', () => {
  expect(siteWalls(walls).map((w) => w.id)).toEqual(['a', 'c'])
})
test('las del sitio elegido', () => {
  setCurrentSite('s2')
  expect(siteWalls(walls).map((w) => w.id)).toEqual(['b'])
})
test('si el elegido ya no está a la vista, vuelve al de la primera activa', () => {
  setCurrentSite('s9')
  expect(siteWalls(walls).map((w) => w.id)).toEqual(['a', 'c'])
})
