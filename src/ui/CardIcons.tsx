/** Iconos de la ficha del bloque. Son decorativos: el nombre va en `aria-label` del botón. */
const Icon = ({ d }: { d: string }) => <svg className="card-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>

export const InfoIcon = () => <Icon d="M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18ZM12 11v5M12 7.5h.01" />
export const DoneIcon = () => <Icon d="m5 12.5 4.5 4.5L19 7.5" />
export const HeartIcon = () => <Icon d="M12 20s-8-4.7-8-10.5A4.5 4.5 0 0 1 12 6.7a4.5 4.5 0 0 1 8 2.8C20 15.3 12 20 12 20Z" />
