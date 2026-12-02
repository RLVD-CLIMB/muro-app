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
      <button type="button" className="secondary" aria-pressed={shown}
        aria-label={`${shown ? 'Ocultar' : 'Ver'} ${label.toLowerCase()}`} onClick={() => setShown(!shown)}>
        {shown ? 'Ocultar' : 'Ver'}
      </button>
    </div>
  )
}
