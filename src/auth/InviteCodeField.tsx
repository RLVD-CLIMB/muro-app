/** El código que se pide además del enlace, en las dos pantallas de invitación */
export function InviteCodeField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <>
      <label>
        Código de invitación
        <input inputMode="numeric" autoComplete="off" pattern="[0-9 ]{6,7}" maxLength={7} required placeholder="000 000" value={value} onChange={(e) => onChange(e.target.value)} />
      </label>
      <p className="muted">Te lo da quien administra la app. No viene en el enlace.</p>
    </>
  )
}

export const CodeToo = () => <p className="muted">Además del enlace hace falta el código de invitación (6 cifras). Te lo da quien administra la app.</p>
