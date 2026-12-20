import { useEffect, useRef, useState } from 'react'

/** El código de pared que lleva un QR del cartel (`…?codigo=123456`), o seis cifras sueltas */
export const codeFromQr = (text: string) => /(?:[?&]codigo=|^)(\d{6})(?!\d)/.exec(text)?.[1] ?? null

/** La cámara trasera leyendo el QR del cartel. jsQR y no BarcodeDetector: Safari no lo tiene. */
export function QrScanner({ onFound }: { onFound: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(null)
  const found = useRef(onFound)
  useEffect(() => { found.current = onFound })

  useEffect(() => {
    let alive = true
    let stream: MediaStream | undefined
    let timer: number | undefined
    const canvas = document.createElement('canvas')
    async function start() {
      const [{ default: jsQR }, media] = await Promise.all([
        import('jsqr'),
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }),
      ])
      stream = media
      // Cerrado mientras se pedía el permiso: la cámara no puede quedarse encendida
      if (!alive) return media.getTracks().forEach((t) => t.stop())
      const el = video.current!
      el.srcObject = media
      await el.play()
      const read = () => {
        const k = Math.min(1, 640 / (el.videoWidth || 640))
        canvas.width = el.videoWidth * k
        canvas.height = el.videoHeight * k
        if (canvas.width) {
          const g = canvas.getContext('2d', { willReadFrequently: true })!
          g.drawImage(el, 0, 0, canvas.width, canvas.height)
          const qr = jsQR(g.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)
          const code = qr && codeFromQr(qr.data)
          if (code) return found.current(code)
        }
        timer = window.setTimeout(read, 200)
      }
      read()
    }
    start().catch(() => { if (alive) setError('No se pudo abrir la cámara. Da permiso a la app o escribe el código.') })
    return () => {
      alive = false
      clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  if (error) return <p role="alert" className="error">{error}</p>
  return (
    <>
      <video ref={video} className="qr-video" playsInline muted aria-label="Cámara" />
      <p className="muted">Apunta al código QR del cartel.</p>
    </>
  )
}
