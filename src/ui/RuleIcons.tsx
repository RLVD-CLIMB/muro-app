// Símbolos de las reglas de un bloque: pies de gato y manos, tachados cuando la regla prohíbe.

type IconProps = { label: string; banned: boolean; decorative?: boolean; children: React.ReactNode }

function Icon({ label, banned, decorative, children }: IconProps) {
  return (
    <svg className="rule-icon" viewBox="0 0 32 32" fill="currentColor"
      {...(decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label })}
      data-banned={banned || undefined}>
      {children}
      {banned && (
        <g fill="none" stroke="var(--error)" strokeWidth="2.6">
          <circle cx="16" cy="16" r="14.5" />
          <path d="M5.8 5.8 26.2 26.2" />
        </g>
      )}
    </svg>
  )
}

/** Un pie de gato de perfil: talón alto, puntera curvada hacia abajo y dos cierres */
const SHOE = 'M1 3C1 1 3 0 5 0L8 0C8 3 11 4 14 5L19 8C21 9.5 21 12 18.5 12.5C16 13 15 11 12 11C9 11 7 12.5 3.5 12C1.5 11.7 1 10.5 1 9Z'

function Shoe({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={SHOE} />
      <path d="M8 4 6.5 7.5M11.5 5.5 10 9" stroke="var(--surface)" strokeWidth="1.3" fill="none" />
    </g>
  )
}

/** Mano abierta (la derecha se obtiene reflejándola) */
const HAND = 'M3 22C1.5 20 0 15 0 13C0 11.5 2 11.5 2.5 13L3.5 15L3.5 5C3.5 3.3 5.8 3.3 5.8 5L5.9 11L6.5 11L6.5 2.5C6.5 .8 8.8 .8 8.8 2.5L8.9 11L9.5 11L9.7 3.5C9.8 1.8 12 1.9 12 3.6L11.9 12L12.4 12L12.8 6.5C13 5 15 5.2 14.9 6.8L14.3 17C14 21 12 24 8.5 24C6 24 4.2 23.5 3 22Z'

export function FeetIcon({ free, decorative }: { free: boolean; decorative?: boolean }) {
  return (
    <Icon label={free ? 'Pies libres' : 'Solo pies marcados'} banned={!free} decorative={decorative}>
      <Shoe x={4} y={4} />
      <Shoe x={8} y={16} />
    </Icon>
  )
}

export function HandsIcon({ noSharing, decorative }: { noSharing: boolean; decorative?: boolean }) {
  return (
    <Icon label={noSharing ? 'Prohibido compartir' : 'Se puede compartir'} banned={noSharing} decorative={decorative}>
      <path d={HAND} transform="translate(0.8 4)" />
      <path d={HAND} transform="translate(31.2 4) scale(-1 1)" />
    </Icon>
  )
}

export function RuleIcons({ problem }: { problem: { feet_rule: string; no_sharing?: boolean } }) {
  return (
    <div className="rule-icons">
      <FeetIcon free={problem.feet_rule === 'free'} />
      <HandsIcon noSharing={Boolean(problem.no_sharing)} />
    </div>
  )
}
