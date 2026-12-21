import { setCurrentSite, siteWalls } from './currentSite.ts'

const walls = [
  { id: 'a', site_id: 's1', is_active: true, is_private: false },
  { id: 'b', site_id: 's2', is_active: true, is_private: false },
  { id: 'c', site_id: 's1', is_active: false, is_private: false },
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

test('sin elegir sitio, el privado va antes que uno público publicado después', () => {
  localStorage.clear()
  const walls = [
    { site_id: 'parque', is_active: true, is_private: false },
    { site_id: 'mio', is_active: true, is_private: true },
  ]
  expect(siteWalls(walls).map((w) => w.site_id)).toEqual(['mio'])
})
