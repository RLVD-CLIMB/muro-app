import { useState, type InputHTMLAttributes } from 'react'

/** Campo de contraseña con un botón para ver lo que se escribe (el botón va fuera de la etiqueta). */
export function PasswordField({ label, ...input }: { label: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [shown, setShown] = useState(false)
  return (
    <div className="pw">
      <label>
        {label}
        <input {...input} type={shown ? 'text' : 'password'} />
      </label>
      <button type="button" className="icon-btn pw-eye" aria-pressed={shown}
        aria-label={`${shown ? 'Ocultar' : 'Ver'} ${label.toLowerCase()}`} onClick={() => setShown(!shown)}>
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" />
          {shown && <path d="M4 4l16 16" />}
        </svg>
      </button>
    </div>
  )
}
