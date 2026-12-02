import { useEffect, useState } from 'react'
import './intro.css'

const GRADES = ['5', '5+', '6A', '6B', '6C', '7A', '7A+', '7B']
/** Lo que dura la intro entera, con el fundido final */
export const INTRO_MS = 4100

/**
 * Al abrir la app: un aro se llena alrededor de la presa mientras sube el grado; después se van el aro
 * y el grado, y la presa y «Spraywall» se acercan. Tocar la pantalla la salta; con «reducir movimiento»
 * solo se ve el resultado, un momento.
 */
export function Intro() {
  const [open, setOpen] = useState(true)
  const [grade, setGrade] = useState(GRADES[0])
  const calm = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

  useEffect(() => {
    const timers = GRADES.map((g, i) => setTimeout(() => setGrade(g), 200 + i * 160))
    timers.push(setTimeout(() => setOpen(false), calm ? 1200 : INTRO_MS))
    return () => timers.forEach(clearTimeout)
  }, [calm])

  if (!open) return null
  return (
    <div className={`intro${calm ? ' calm' : ''}`} onClick={() => setOpen(false)} aria-hidden="false">
      <div className="intro-ring">
        <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" />
        <svg viewBox="0 0 140 140" aria-hidden="true"><circle pathLength="1" cx="70" cy="70" r="64" /></svg>
      </div>
      <b className="intro-grade">{grade}</b>
      <h1 className="intro-name" role="img" aria-label="Spraywall">
        {[...'Spraywall'].map((c, i) => <span key={i} aria-hidden="true" style={{ animationDelay: `${2.15 + i * 0.05}s` }} className={i > 4 ? 'w' : ''}>{c}</span>)}
      </h1>
    </div>
  )
}
