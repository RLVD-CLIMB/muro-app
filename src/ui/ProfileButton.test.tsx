import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { ProfileButton } from './ProfileButton.tsx'

vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => ({ profile: { display_name: 'Yo' } }) }))

test('al cerrar el perfil vuelve a la pantalla desde la que se abrió', async () => {
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={['/entreno']}>
      <Routes>
        <Route path="/entreno" element={<>Pantalla Entreno<ProfileButton /></>} />
        <Route path="/perfil" element={<ProfileButton open />} />
        <Route path="/" element="Pantalla Bloques" />
      </Routes>
    </MemoryRouter>,
  )
  await user.click(screen.getByRole('link', { name: 'Perfil' }))
  await user.click(screen.getByRole('link', { name: 'Cerrar perfil' }))
  expect(screen.getByText('Pantalla Entreno')).toBeInTheDocument()
})
