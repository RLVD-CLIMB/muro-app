import { fireEvent, render, screen, within } from '@testing-library/react'
import { Progress } from './Progress.tsx'

const ascent = (problemId: string, climbedOn: string, problemGrade: number) =>
  ({ id: problemId + climbedOn, problemId, problemName: problemId, climbedOn, stars: 3, grade: problemGrade, problemGrade, attempts: null })

test('enseña el nivel, la progresión con su tabla y los bloques por grado', () => {
  render(<Progress today="2026-03-10" ascents={[ascent('a', '2026-01-05', 4), ascent('b', '2026-03-01', 10), ascent('c', '2026-03-02', 8)]} />)
  expect(screen.getByText('Nivel (90 días)').nextSibling).toHaveTextContent('6B+')
  expect(screen.getByText('Máximo', { selector: 'dt' }).nextSibling).toHaveTextContent('7A')
  expect(screen.getByRole('img', { name: 'Grado máximo y media top 5 de cada mes' })).toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('marzo de 2026: máximo 7A')
  expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(4)
  expect(within(screen.getByRole('list', { name: 'Bloques por grado' })).getAllByRole('listitem')).toHaveLength(3)
})

test('tres años de histórico: cada mes con ascensiones lleva marcados su máximo y su media', () => {
  const { container } = render(<Progress today="2026-03-10"
    ascents={[ascent('a', '2023-04-05', 4), ascent('b', '2023-04-06', 8), ascent('c', '2026-03-01', 10)]} />)
  const rows = () => within(screen.getByRole('table')).getAllByRole('row')
  const period = screen.getByRole('group', { name: 'Periodo' })
  // Con tres años se abre en el último año y se puede pedir todo o solo el mes
  expect(within(period).getAllByRole('button').map((b) => b.textContent)).toEqual(['1 mes', '3 meses', '6 meses', '1 año', 'Todo'])
  expect(rows()).toHaveLength(13)
  fireEvent.click(within(period).getByRole('button', { name: '1 mes' }))
  expect(rows()).toHaveLength(2)
  fireEvent.click(within(period).getByRole('button', { name: 'Todo' }))
  expect(rows()).toHaveLength(37)
  expect([...container.querySelectorAll('.value.serie-1')].map((t) => t.textContent)).toEqual(['6C', '7A'])
  expect([...container.querySelectorAll('.value.serie-2')].map((t) => t.textContent)).toEqual(['6B', '7A'])
})

test('solo se ofrecen los periodos más cortos que el histórico', () => {
  const { unmount } = render(<Progress today="2026-04-02" ascents={[ascent('a', '2026-04-01', 4)]} />)
  expect(screen.queryByRole('group', { name: 'Periodo' })).not.toBeInTheDocument()
  unmount()
  render(<Progress today="2026-04-02" ascents={[ascent('a', '2025-12-01', 4)]} />)
  expect(within(screen.getByRole('group', { name: 'Periodo' })).getAllByRole('button').map((b) => b.textContent))
    .toEqual(['1 mes', '3 meses', 'Todo'])
})

test('un periodo sin ascensiones lo dice', () => {
  render(<Progress today="2026-04-02" ascents={[ascent('a', '2025-12-01', 4)]} />)
  fireEvent.click(screen.getByRole('button', { name: '1 mes' }))
  expect(screen.getByText('Sin ascensiones en este periodo')).toBeInTheDocument()
})

test('sin tocar nada, resume el último mes con ascensiones aunque este esté vacío', () => {
  render(<Progress today="2026-04-02" ascents={[ascent('a', '2026-02-05', 4)]} />)
  expect(screen.getByRole('status')).toHaveTextContent('febrero de 2026')
})

test('sin ascensiones lo dice', () => {
  render(<Progress ascents={[]} />)
  expect(screen.getByText('Cuando apuntes ascensiones, aquí verás tu progresión')).toBeInTheDocument()
})

test('en el detalle, con menos de tres meses, explica por qué no hay gráfica', () => {
  render(<Progress ascents={[ascent('a', '2026-12-01', 8)]} today="2026-12-20" part="detail" />)
  expect(screen.getByText('La gráfica por meses aparece cuando lleves tres meses.')).toBeInTheDocument()
})
