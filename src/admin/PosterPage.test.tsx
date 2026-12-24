import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'

vi.mock('../data/adminApi.ts', () => ({ listVersions: async () => [{ id: 'v', name: 'Test 3', site_id: 's' }] }))
vi.mock('../data/sites.ts', () => ({ spacedCode: (c: string) => c.replace(/(...)/, '$1 '), listSites: async () => [{ id: 's', name: 'Muro Norte' }], listWallCodes: async () => [{ version_id: 'v', code: '123456' }] }))

const { default: PosterPage } = await import('./PosterPage.tsx')

test('el cartel enseña el sitio, el código y su QR', async () => {
  render(<MemoryRouter initialEntries={['/c/v']}><Routes><Route path="/c/:versionId" element={<PosterPage />} /></Routes></MemoryRouter>)
  expect(await screen.findByRole('heading', { name: 'Muro Norte' })).toBeInTheDocument()
  expect(screen.getByText('123 456')).toBeInTheDocument()
  // Al sustituir la pared el cartel sigue valiendo: no puede decir que el código cambia
  expect(screen.queryByText(/cambia/)).toBeNull()
  expect(screen.getByRole('img', { name: 'Código QR de la pared' }).getAttribute('src')).toMatch(/^data:image\/gif/)
})
