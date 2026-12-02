import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'

const api = vi.hoisted(() => ({
  listMyAscents: vi.fn(async (_id: string) => []),
  listMembers: vi.fn(async () => [{ id: 'z', name: 'Zoe' }]),
}))
vi.mock('../data/ascents.ts', () => ({ listMyAscents: api.listMyAscents }))
vi.mock('../data/members.ts', () => ({ listMembers: api.listMembers }))
const { UserProgressPage } = await import('./UserProgressPage.tsx')

const renderAt = (url: string) => render(
  <MemoryRouter initialEntries={[url]}><Routes><Route path="/admin/usuarios/:id" element={<UserProgressPage />} /></Routes></MemoryRouter>)

test('el nombre sale de la lista de miembros, no de la dirección', async () => {
  renderAt('/admin/usuarios/z?nombre=Texto%20inventado%20por%20un%20enlace')
  expect(await screen.findByRole('heading', { level: 1, name: 'Zoe' })).toBeInTheDocument()
  expect(screen.queryByText(/inventado/)).not.toBeInTheDocument()
  expect(api.listMyAscents).toHaveBeenCalledWith('z')
})

test('si no se encuentra a la persona, pone un nombre neutro', async () => {
  renderAt('/admin/usuarios/otro')
  expect(await screen.findByRole('heading', { level: 1, name: 'Usuario' })).toBeInTheDocument()
})
