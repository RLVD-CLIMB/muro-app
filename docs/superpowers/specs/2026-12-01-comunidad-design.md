# Comunidad: ranking, rey del bloque y retos

Estado: propuesta aprobada el 2026-12-01.

## Pantalla
Pestaña «Comunidad» (solo miembros), con ranking y retos.

- **Ranking del mes:** dos listas, bloques distintos hechos y grado más duro (el del bloque). Se pueden ver meses anteriores.
- **Rey del bloque:** quien más veces lo ha repetido en los últimos 90 días; en empate, quien llegó antes a esa cifra. Sale en la información del bloque.
- **Ocultarse:** «No salir en el ranking» quita del ranking y del rey. Las ascensiones se siguen viendo en cada bloque.

## Retos
Uno por periodo (semana de lunes a domingo, mes, trimestre, semestre, año natural), cada uno activable por separado. Cada miembro elige qué medir y la cifra; la app propone una.

| Medida | Cuenta en el periodo | Desde |
|---|---|---|
| Bloques | bloques distintos | semana |
| Bloques de un grado o más | bloques distintos de ese grado o más | semana |
| Días escalados | días con alguna ascensión | semana |
| Bloques nuevos | bloques nunca hechos antes | semana |
| Escalera | grados consecutivos desde uno elegido | semana |
| Equipar | bloques creados y publicados | semana |
| Autores | autores distintos de los bloques hechos | semana |
| Prohibido compartir | bloques distintos con esa regla | semana |
| Puntos | cada bloque distinto suma (grado + 1) × 10 | semana |
| Constancia | semanas seguidas escalando | mes |
| Superar tu máximo | hacer un grado nuevo | trimestre |

La insignia «Conseguido» es del periodo en curso; no se guarda un historial de insignias.

## Datos
En `profiles`: `hide_ranking` y `challenges` (JSON por periodo). Cada uno cambia solo los suyos. Todo se calcula en la app a partir de las ascensiones, que los miembros ya pueden leer.
