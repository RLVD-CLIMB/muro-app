import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { applyTextStep, savedTextStep } from './lib/textSize.ts'
import { Intro } from './ui/Intro.tsx'

applyTextStep(savedTextStep())

// La copia para usar sin conexión (public/sw.js); en desarrollo no, para no servir código viejo
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', () => { navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}) })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <Intro />
  </StrictMode>,
)
