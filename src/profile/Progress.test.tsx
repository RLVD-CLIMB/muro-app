import { render, screen, within } from '@testing-library/react'
import { Progress } from './Progress.tsx'

const ascent = (problemId: string, climbedOn: string, problemGrade: number) =>
  ({ id: problemId + climbedOn, problemId, problemName: problemId, climbedOn, stars: 3, grade: problemGrade, problemGrade })

test('enseña el nivel, la progresión con su tabla y los bloques por grado', () => {
  render(<Progress today="2026-03-10" ascents={[ascent('a', '2026-01-05', 4), ascent('b', '2026-03-01', 10), ascent('c', '2026-03-02', 8)]} />)
  expect(screen.getByText('Nivel (90 días)').nextSibling).toHaveTextContent('6B+')
  expect(screen.getByText('Máximo', { selector: 'dt' }).nextSibling).toHaveTextContent('7A')
  expect(screen.getByRole('img', { name: 'Grado máximo y media top 5 de cada mes' })).toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('marzo de 2026: máximo 7A')
  expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(4)
  expect(within(screen.getByRole('list', { name: 'Bloques por grado' })).getAllByRole('listitem')).toHaveLength(3)
})

test('sin ascensiones lo dice', () => {
  render(<Progress ascents={[]} />)
  expect(screen.getByText('Cuando apuntes ascensiones, aquí verás tu progresión')).toBeInTheDocument()
})
