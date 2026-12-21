import { fireEvent, render, screen, within } from '@testing-library/react'
import { Progress } from './Progress.tsx'

const scale = (name: string) => fireEvent.click(within(screen.getByRole('group', { name: 'Escala' })).getByRole('button', { name }))

const ascent = (problemId: string, climbedOn: string, problemGrade: number) =>
  ({ id: problemId + climbedOn, problemId, problemName: problemId, climbedOn, stars: 3, grade: problemGrade, problemGrade, attempts: null })

test('enseña el nivel, la progresión con su tabla y los bloques por grado', () => {
  render(<Progress today="2026-03-10" ascents={[ascent('a', '2026-01-05', 4), ascent('b', '2026-03-01', 10), ascent('c', '2026-03-02', 8)]} />)
  expect(screen.getByText('Nivel (90 días)').nextSibling).toHaveTextContent('6B+')
  expect(screen.getByText('Máximo', { selector: 'dt' }).nextSibling).toHaveTextContent('7A')
  scale('Mensual')
  expect(screen.getByRole('img', { name: 'Grado máximo y media top 5 de cada mes' })).toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('Marzo de 2026: máximo 7A')
  expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(4)
  expect(within(screen.getByRole('list', { name: 'Bloques por grado' })).getAllByRole('listitem')).toHaveLength(3)
})

test('tres escalas: cada semana, mes o año con ascensiones lleva marcados su máximo y su media', () => {
  const { container } = render(<Progress today="2026-03-10"
    ascents={[ascent('a', '2023-04-05', 4), ascent('b', '2023-04-06', 8), ascent('c', '2026-03-01', 10)]} />)
  const rows = () => within(screen.getByRole('table')).getAllByRole('row')
  expect(within(screen.getByRole('group', { name: 'Escala' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Semanal', 'Mensual', 'Anual'])
  scale('Anual')
  expect(rows()).toHaveLength(5) // cabecera + 2023..2026
  scale('Mensual')
  expect(rows()).toHaveLength(37)
  expect([...container.querySelectorAll('.value.serie-1')].map((t) => t.textContent)).toEqual(['6C', '7A'])
  expect([...container.querySelectorAll('.value.serie-2')].map((t) => t.textContent)).toEqual(['6B', '7A'])
})

test('con un solo mes de datos la gráfica sale igual, por semanas', () => {
  const { container } = render(<Progress today="2026-12-20" part="detail"
    ascents={[ascent('a', '2026-12-01', 8), ascent('b', '2026-12-10', 10)]} />)
  expect(screen.getByRole('img', { name: 'Grado máximo y media top 5 de cada semana' })).toBeInTheDocument()
  // Semanas que empiezan en lunes: 30 nov, 7, 14 dic
  expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(4)
  expect(container.querySelectorAll('.value.serie-1')).toHaveLength(2)
  scale('Mensual')
  expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2)
})

test('sin tocar nada, resume el último mes con ascensiones aunque este esté vacío', () => {
  render(<Progress today="2026-04-02" ascents={[ascent('a', '2026-02-05', 4)]} />)
  scale('Mensual')
  expect(screen.getByRole('status')).toHaveTextContent('Febrero de 2026')
})

test('sin ascensiones lo dice', () => {
  render(<Progress ascents={[]} />)
  expect(screen.getByText('Cuando apuntes ascensiones, aquí verás tu progresión')).toBeInTheDocument()
})
