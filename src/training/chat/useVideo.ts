import { useEffect, useRef, useState } from 'react'

/** Un vídeo del que solo cuenta un trozo: por dónde va, y al llegar al final vuelve a empezar. */
export function useVideo(from: number, to: number) {
  const ref = useRef<HTMLVideoElement>(null), next = useRef<number | null>(null)
  const [t, setT] = useState(from), [running, setRunning] = useState(false)
  useEffect(() => {
    if (!running) return
    let r = 0
    const step = () => {
      const v = ref.current!
      if (v.currentTime >= to - 0.03 || v.currentTime < from - 0.2) v.currentTime = from
      setT(v.currentTime)
      r = requestAnimationFrame(step)
    }
    r = requestAnimationFrame(step)
    return () => cancelAnimationFrame(r)
  }, [running, from, to])
  return {
    ref, t, running,
    pause: () => ref.current?.pause(),
    toggle() { const v = ref.current!; if (v.paused) void v.play().catch(() => {}); else v.pause() },
    /** De una en una: si aún busca la anterior, se queda con la última pedida */
    seek(x: number) { const v = ref.current!; setT(x); if (v.seeking) next.current = x; else v.currentTime = x },
    events: {
      onPlay: () => setRunning(true), onPause: () => setRunning(false),
      onSeeked: () => { if (next.current !== null) { ref.current!.currentTime = next.current; next.current = null } },
    },
  }
}
