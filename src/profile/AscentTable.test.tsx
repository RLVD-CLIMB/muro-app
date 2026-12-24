import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import type { MyAscent } from '../data/ascents.ts'
import { AscentTable } from './AscentTable.tsx'

test('un bloque que ya no se puede ver lo dice y no lleva a ningún sitio', () => {
  const row = { id: 'a1', problemId: 'p1', problemName: 'Techo', climbedOn: '2026-12-20', stars: 2, grade: 5, attempts: 1 } as MyAscent
  render(<MemoryRouter><AscentTable rows={[row, { ...row, id: 'a2', problemId: 'p2', problemName: '' }]} /></MemoryRouter>)
  expect(screen.getByRole('link', { name: 'Techo' })).toHaveAttribute('href', '/bloques/p1')
  expect(screen.getByText('Bloque de una pared privada')).toBeInTheDocument()
  expect(screen.getAllByRole('link')).toHaveLength(1)
})
