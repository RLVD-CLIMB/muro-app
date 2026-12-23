import { render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'

const basic = vi.hoisted(() => ({ value: false }))
vi.mock('../auth/useBasic.ts', () => ({ useBasic: () => basic.value }))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => ({ profile: { id: 'u1' } }) }))
vi.mock('../data/ascents.ts', () => ({ logAscent: vi.fn() }))
vi.mock('./doneToast.ts', () => ({ doneToast: vi.fn() }))
const { AscentSheet } = await import('./AscentSheet.tsx')

const open = (isPrivate?: boolean) => render(<AscentSheet problemId="p1" grade={10} isPrivate={isPrivate} onClose={() => {}} onSaved={() => {}} />)

test('sin Básica se apunta en una pared pública', () => {
  open(false)
  expect(screen.getByRole('button', { name: 'Apuntar' })).toBeInTheDocument()
})

test('sin Básica, en una privada lo dice al abrir', () => {
  open(true)
  expect(screen.getByText(/hace falta la Básica/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Apuntar' })).toBeNull()
})
