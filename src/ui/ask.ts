export type Question = { text: string; yes: string; answer: (ok: boolean) => void }

let show: ((q: Question) => void) | null = null

/** La hoja que pregunta se apunta aquí al montarse */
export function onAsk(fn: (q: Question) => void): () => void {
  show = fn
  return () => { show = null }
}

/** Pide confirmación con una hoja de la app. `yes` dice qué va a pasar («Borrar grupo»), no «Aceptar». */
export const ask = (text: string, yes: string): Promise<boolean> =>
  show ? new Promise((answer) => show!({ text, yes, answer })) : Promise.resolve(window.confirm(text))
