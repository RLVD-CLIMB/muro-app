import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { Intro } from './ui/Intro.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <Intro />
  </StrictMode>,
)
