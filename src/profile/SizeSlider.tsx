import { useState } from 'react'
import { savedTextStep, setTextStep, TEXT_STEPS, type TextStep } from '../lib/textSize.ts'

/** Como el de iPhone: una A pequeña, el deslizador con sus cinco marcas y una A grande. */
export function SizeSlider() {
  const [step, setStep] = useState(savedTextStep)
  return (
    <div className="size-slider">
      <div>
        <span aria-hidden="true" className="small-a">A</span>
        <span className="track">
          <input type="range" min={-2} max={2} step={1} value={step} aria-label="Tamaño de la app" aria-valuetext={TEXT_STEPS[step][0]}
            onChange={(e) => { const s = Number(e.target.value) as TextStep; setStep(s); setTextStep(s) }} />
          <span aria-hidden="true" className="ticks"><i /><i /><i /><i /><i /></span>
        </span>
        <span aria-hidden="true" className="big-a">A</span>
      </div>
      <p className="muted">{TEXT_STEPS[step][0]}</p>
    </div>
  )
}
