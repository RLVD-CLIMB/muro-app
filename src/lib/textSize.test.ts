import { afterEach, describe, expect, it } from 'vitest'
import { savedTextStep, setTextStep } from './textSize.ts'

const rootSize = () => document.documentElement.style.fontSize

describe('tamaño de la app', () => {
  afterEach(() => { localStorage.clear(); document.documentElement.style.fontSize = '' })

  it('es Normal mientras no se elija otro', () => {
    expect(savedTextStep()).toBe(0)
  })

  it('aplica y recuerda cada paso', () => {
    for (const [step, size] of [[-2, '87.5%'], [-1, '93.75%'], [1, '112.5%'], [2, '125%'], [0, '']] as const) {
      setTextStep(step)
      expect(rootSize()).toBe(size)
      expect(savedTextStep()).toBe(step)
    }
  })

  it('ignora un valor guardado que no vale', () => {
    for (const bad of ['7', '-3', 'grande', '0.5']) {
      localStorage.setItem('tamano', bad)
      expect(savedTextStep()).toBe(0)
    }
  })
})
