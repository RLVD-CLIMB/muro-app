import { render, screen } from '@testing-library/react'
import App from './App.tsx'

test('renderiza el título', () => {
  render(<App />)
  expect(screen.getByText('Muro')).toBeInTheDocument()
})
