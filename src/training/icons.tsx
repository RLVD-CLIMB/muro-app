/** Dibujos de línea del editor del entrenador. */
const PATHS = {
  ojo: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  dar: 'M9 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM3 19c.8-3.4 3.2-5 6-5s5.2 1.6 6 5M18.5 8v6M15.5 11h6',
  copia: 'M9 9h11v11H9zM5 15H4V4h11v1',
  asa: 'M5 8.5h14M5 12h14M5 15.5h14',
  grupo: 'M9 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM3 19c.8-3.4 3.2-5 6-5s5.2 1.6 6 5M16 5a3.5 3.5 0 0 1 0 6.5M17.5 14.5c2 .6 3.2 2.1 3.7 4.5',
}
export const Icon = ({ name, size = 22 }: { name: keyof typeof PATHS; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
)
