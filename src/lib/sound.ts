import { useSyncExternalStore } from 'react'

// Se guarda en este móvil. «Silenciar la app» apaga los sonidos de la app; el sonido del entreno
// sigue ese ajuste hasta que lo cambias con el botón de la sesión, y desde entonces es independiente.
const APP = 'spraywall-silencio-app'
const TRAINING = 'spraywall-sonido-entreno'
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const read = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const write = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* sin almacenamiento */ } emit() }

export const appMuted = () => read(APP) === '1'
export const setAppMuted = (muted: boolean) => write(APP, muted ? '1' : '0')
export const trainingSoundOn = () => { const t = read(TRAINING); return t === null ? !appMuted() : t === '1' }
export const setTrainingSound = (on: boolean) => write(TRAINING, on ? '1' : '0')

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
export const useAppMuted = () => useSyncExternalStore(subscribe, appMuted)
export const useTrainingSound = () => useSyncExternalStore(subscribe, trainingSoundOn)
