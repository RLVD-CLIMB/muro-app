import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { applyTextStep, savedTextStep } from './lib/textSize.ts'
import { Intro } from './ui/Intro.tsx'

applyTextStep(savedTextStep())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <Intro />
  </StrictMode>,
)
