# Entreno: el editor del entrenador (tanda 3)

Estado: **aprobado por el usuario el 2026-12-24; programado en `carril/entreno`.** Falta ensayar y aplicar la migración, publicarlo y probarlo en iPhone, con su permiso.

> **Para quien lo programe:** usar `superpowers:executing-plans` (o `subagent-driven-development`) tarea a tarea. Los pasos llevan casillas `- [ ]`.

**Objetivo:** que preparar, copiar y asignar un plan sea rápido desde el móvil, con lo justo a la vista.

**Cómo:** se cambian las pantallas del entrenador y se reutiliza lo que ya hay (`copy_plan`, `copySession`, miniaturas, hojas). La base gana **una columna**: cuánto sube el peso cada semana. El peso de cada semana lo calcula una sola función, y de ahí lo leen todas las pantallas.

**Tecnología:** Vite, React 19, TypeScript, React Router 7, Supabase, Vitest y pgTAP. Sin dependencias nuevas.

**Diseño:** `dev-demo/maqueta-editor/` (fuera de git): estados en `estados.js`, CSS nuevo en `nuevo.css`. Elegida la **A en las tres**. Son las mismas pantallas de la página privada.

---

## En corto: lo que se aprueba

1. **Añadir un ejercicio** con buscador, categorías y figura. Primero, los que más usas.
2. **Los números con − y +**, y solo los que ese ejercicio necesita. El resto, en «Más opciones».
3. **El peso sube solo cada semana** («+2,5 kg»), y se ve lo que toca en cada una.
4. **La sesión se guarda sola**, se ordena arrastrando y se copia a otros días o a otra fase.
5. **Planes** se divide en «De clientes» y «Plantillas».
6. **Una sola hoja «Asignar»** en lugar de las cinco formas de hoy, y avisa si se pisan dos planes.
7. **«Ver como Ainhoa»**: lo mismo que ve ella, solo para mirar.

**En la base real:** una columna nueva y la función que copia planes, que la incluye. No se toca ningún dato y la app publicada sigue funcionando igual. Se aplica antes que la app y con permiso.

**Dos cosas que no estaban en la maqueta y hacen falta:**
- «Quitar de la sesión», «Subir» y «Bajar», al final de «Más opciones».
- «Guardarla en las tuyas», en la hoja «Asignar» de una plantilla de la app. Hoy se cambian abriéndolas, y si no se perdería.

**Una diferencia con la maqueta:** ponía «40 kg» en press banca y «+10 kg» en dominadas con lastre. La app no sabe qué ejercicios suman al peso del cuerpo, así que se quita el «+» en todos: «40 kg», «10 kg». La ayuda sigue en negativo: «−10 kg».

---

## Límites para todas las tareas
- Textos en español, frases cortas. «Fase», nunca «bloque de entrenamiento».
- Nada de IA de pago ni recomendaciones de IA. Sin fuentes privadas ni nombres reales.
- Toques de 44 px o más. Un control no mueve la pantalla. Nada cortado a 320, 375 y 390, en claro y oscuro. Iconos de línea, no emojis.
- Reutilizar `Sheet`, `MenuSelect`, `Miniature`, `.stepper`, `.chips44`, `.scroll-chips`, `.cl-list`, `.templates`, `.mini7`, `useBackable`, `ask` y `plain`. De `nuevo.css` solo pasa a `src/cristal.css` lo que se use.
- Quien se entrena solo usa el mismo editor. Tiene lo nuevo de la sesión y conserva su lista de planes y «Duplicar plan»; no ve «De clientes», «Asignar» ni «Ver como».
- Pruebas primero. Cada tarea acaba con `npm test`, `npx tsc -b` y `npm run lint` en verde, y un commit en `carril/entreno` con la identidad `RLVD`.
- Nada contra la base real ni publicación sin permiso del usuario en ese momento.

## Dónde es más fácil que falle
Cada punto tiene su prueba en la tarea indicada.
1. **Números guardados que dejan de verse.** Los planes de hoy tienen, por ejemplo, segundos en ejercicios de kilos. Lo que tenga valor se enseña siempre y no se borra al guardar. (Tarea 3)
2. **Un peso que vuelve a empezar.** Al retocar la semana 3, o al cambiar los días de un plan a medias, se guarda el peso que tocaba, no el de la semana 1. (Tarea 1)
3. **Asignar a varios y que falle uno.** Los que ya lo tienen no lo reciben dos veces al reintentar. (Tarea 5)
4. **Cerrar la hoja con un gesto o sin cobertura.** Los números no se pierden: se guardan al cerrar y, si falla, la hoja sigue abierta y lo dice. (Tarea 4)
5. **Tocar dos veces el mismo ejercicio** en la lista: se añade una vez. (Tarea 4)

## Reglas que la maqueta no enseña

**Peso**
1. Peso de la semana n = peso + subida × (n − 1), con semanas contadas dentro de la fase. Vale para kilos o para % del test, lo que use el ejercicio. Topes: −200 a 500 kg y 0 a 200 %.
2. La subida solo se ofrece en la semana tipo, si la fase tiene dos semanas o más y el ejercicio tiene peso. Una semana retocada guarda su propio peso y no sube.
3. En la tira de semanas, una retocada sale con «•», como en los botones de semana. Si no caben, la tira se desliza.
4. En el plan propio la app sugiere el peso según la última vez. Si el ejercicio tiene subida, manda la subida.

**Números**
5. Paso de cada uno: series y repeticiones, 1. Peso, 2,5 kg (dedos, 1 kg). % del test, 5. Subida, 2,5 (dedos, 1). Segundos de trabajo, 5 (dedos, 1). Descanso, 15 s hasta 2 min, 30 s hasta 5 min y después 1 min. Series, repeticiones, peso y % también se pueden escribir tocando el número.
6. Campos a la vista:

| Se mide en | A la vista |
|---|---|
| kg | series, repeticiones, peso, descanso |
| kg, en dedos | series, segundos colgando, peso, descanso |
| segundos | series, segundos, descanso |
| repeticiones | series, repeticiones, descanso |
| grado | grado desde, grado hasta, series, bloques por serie, descanso, «Bloques del muro» |
| libre | «Qué tiene que hacer» (es la nota) |

7. Todo lo que se puede escribir hoy sigue estando: lo que no esté a la vista, en «Más opciones».
8. Al añadir, los números son los de la última vez que ese ejercicio sale en el mismo plan. Si no sale: kg 3 × 8 y 2 min, o en dedos 3 × 10 s y 3 min; segundos 3 × 30 s y 1 min; repeticiones 3 × 10 y 1 min; grado 4 × 4 y 4 min, sin grado; libre, vacío. El peso empieza en «Sin peso».
9. Un tope nunca queda por debajo de su mínimo: si subes las series por encima de «Series, hasta», ese tope sube con ellas.
10. «% de su test» propone el test de kilos de la misma categoría. Si hay varios, o ninguno, sale una fila para elegir. Debajo: «Ainhoa hizo 15 kg: le saldrán 13 kg», o «Ainhoa aún no ha hecho ese test». En plantillas y grupos: «A cada uno le saldrá según su test».

**Buscador**
11. «Habituales» son los 12 que más salen en tus planes. Si aún no tienes, no sale y se empieza en «Todos». Al escribir se busca en todos, sin importar tildes ni mayúsculas.

**Sesión**
12. «+» en un día ofrece copiar una sesión de este plan o «Sesión nueva». Si el plan no tiene ninguna, crea la nueva directamente.
13. El título sigue al tipo mientras no lo cambies. El nombre, la nota, los objetivos propios con su color y «Borrar sesión» están en ⋯.
14. Al soltar un ejercicio en otra parte de la sesión, toma esa parte (calentamiento, principal…). Sin arrastrar: «Subir» y «Bajar» en «Más opciones», o las flechas del teclado en el asa.
15. Copiar en la misma fase deja la copia en la semana que estás viendo. A otra fase, en su semana tipo.

**Asignar**
16. «Al acabar su plan» es el lunes siguiente al final de su último plan, persona a persona. Quien no tiene plan, o ya se le acabó, empieza el lunes que viene. «Otra fecha» se lleva al lunes de esa semana.
17. Sale marcado «Al acabar su plan» si alguno de los elegidos tiene plan; si no, el lunes.
18. Si se pisan, avisa con una línea por persona y deja seguir: «Ainhoa tendría dos planes hasta el 14 feb.»
19. A quien está en un grupo se le avisa: «Lucía saldrá de Grupo Martes». Recibe su copia y sale del grupo.
20. «Yo» sale al final de la lista de personas.

**Planes**
21. «De clientes»: primero quien no tiene plan, luego por fecha de fin. Quien sigue el plan de su grupo sale en la fila del grupo.
22. Tocar una plantilla tuya la abre. Tocar una de la app abre «Asignar». «En blanco» y el «+» crean una vacía y la abren.

**Ver como**
23. Son las pantallas del cliente sin lápiz, sin «Empezar» y sin mover sesiones. En plantillas y grupos no hay marcas de nadie, y se abre por la primera semana. Si no hay persona, o su nombre no cabe en el botón, dice «Ver como cliente».

---

## Tareas

### Tarea 1. La base y el peso de cada semana

**Archivos**
- Crear: `supabase/migrations/20270115140000_subida_por_semana.sql`, `supabase/tests/430-subida-por-semana.test.sql`, `src/training/editWeek.test.ts`. Antes, `git fetch` y mirar que esos números sigan libres.
- Cambiar: `src/lib/training.ts`, `src/training/editWeek.ts`, `replacePlan.ts`, `applyOpinions.ts`, `SessionRun.tsx`, `SessionPreview.tsx`, `Calendar.tsx`, `src/data/types.ts`.
- Pruebas: además, `src/lib/training.test.ts` y `src/training/TrainingPage.test.tsx`.

**Deja hecho**
```ts
// src/lib/training.ts — Prescription gana `load_step?: number | null`
export function inWeek<T extends Prescription>(e: T, n: number): T // carga ya calculada y load_step: null
export function exercisesOf<T extends Prescription & { session_id: string; section?: string; position: number }>(list: T[], day: PlannedDay): T[]
// src/training/editWeek.ts — `done`: semanas de la fase ya pasadas, al partir un plan
export function copySession(detail, from, block_id: string, week: number | null, done = 0)
```

- [ ] pgTAP que falla: `copy_plan` conserva `load_step = 2.5`; `load_step = 60` se rechaza (`23514`); un cliente no puede cambiarlo en el plan de su entrenador.
- [ ] Migración: `load_step numeric(4,1) check (load_step between -50 and 50)`, sin valor por defecto, y `copy_plan` igual que en `20261222100000_metodos_del_libro.sql` con la columna en las dos listas. Probarla con el fixture en una transacción deshecha. Añadir la columna a mano en `types.ts` hasta poder regenerarlo.
- [ ] Pruebas que fallan en `training.test.ts`:
```ts
expect(inWeek({ ...base, load_kg: 40, load_step: 2.5 }, 3)).toMatchObject({ load_kg: 45, load_step: null })
expect(inWeek({ ...base, load_pct: 80, load_step: 5 }, 4).load_pct).toBe(95)
expect(inWeek({ ...base, load_pct: 195, load_step: 5 }, 4).load_pct).toBe(200)
expect(inWeek({ ...base, load_kg: -5, load_step: 2.5 }, 3).load_kg).toBe(0)
expect(inWeek({ ...base, load_kg: 40 }, 3).load_kg).toBe(40)
expect(prescriptionText({ ...base, sets: 4, reps: 6, load_kg: 20 })).toBe('4 × 6 · 20 kg')
```
- [ ] Escribir `inWeek` y `exercisesOf`. `SessionRun`, `SessionPreview` y `Calendar` sacan de ahí los ejercicios del día. Quitar el «+» en `prescriptionText`, con coma decimal («42,5 kg», «82,5 % del test»). `SessionPreview` cambia ese texto por los kilos del test: tiene que seguir encontrándolo con decimales.
- [ ] Pruebas que fallan en `editWeek.test.ts`:
  - «retocar la semana 3 guarda 45 kg y sin subida»
  - «copiar a la semana tipo conserva 40 kg y la subida»
  - «partir el plan tras 2 semanas deja 45 kg y la subida» (con `moveDays`)
  - «si falla un ejercicio a mitad de copia, la sesión a medias se borra»
- [ ] `copySession`: con semana, guarda `inWeek(e, week)`; sin ella, el peso de la semana `done + 1` y la misma subida. `moveDays` le pasa `block.weeks - weeks`. `applyOpinions` pone `load_step: null` al cambiar un ejercicio por otro.
- [ ] Prueba en `TrainingPage.test.tsx`: «en la semana 2 el cliente ve 42,5 kg antes y durante la sesión, también en su plan propio», y «con 82,5 % de un test de 20 kg, ve 16,5 kg». `tipFor` no sugiere si la fila original tiene `load_step`.
- [ ] Commit: `feat(entreno): el peso puede subir cada semana de la fase`

### Tarea 2. Buscar un ejercicio

**Archivos**
- Crear: `src/training/ExercisePicker.tsx` y su prueba.
- Cambiar: `src/training/Library.tsx` (exportar `ExerciseForm`; `onSaved` devuelve el ejercicio), `src/data/training.ts`, `src/lib/training.ts`, `src/cristal.css`.

**Deja hecho**
```ts
export const listUsedExercises: () => Promise<string[]> // src/data: exercise_id de session_exercises, una lectura de 1.000 filas por id
export function topExercises(ids: string[], n = 12): string[] // src/lib: de más a menos usado
export function ExercisePicker(p: { me: string; exercises: Exercise[]; habitual: string[]; busy: boolean;
  onPick: (x: Exercise) => void; onCreated: (x: Exercise) => void; onClose: () => void })
```
`listUsedExercises` lleva su comentario `shortcut:`: con más de 1.000 filas es una muestra, suficiente para saber cuáles se usan más.

- [ ] Pruebas que fallan:
  - «empieza en Habituales; sin ninguno, en Todos y sin ese botón»
  - «“movil” encuentra “Movilidad de hombros” aunque esté marcada otra categoría»
  - «sin resultados ofrece crear “Remo en anillas” con el nombre ya puesto, y al guardarlo lo elige»
- [ ] Construir como `anadir-a`, `anadir-busca` y `anadir-nada`.
- [ ] Commit: `feat(entreno): buscar ejercicios con figura, categorías y habituales`

### Tarea 3. Los números de un ejercicio

**Archivos**
- Crear: `src/lib/numbers.ts`, `src/training/ExerciseNumbers.tsx` y sus pruebas.
- Cambiar: `src/cristal.css`.

**Deja hecho**
```ts
// src/lib/numbers.ts
export type Field = 'sets' | 'sets_max' | 'reps' | 'reps_max' | 'work_s' | 'ce_max' | 'rest_s' | 'set_rest_s' | 'load'
  | 'rpe_target' | 'grade_min' | 'grade_max' | 'problem_ids' | 'section' | 'notes'
export function fieldsFor(x: Pick<Exercise, 'measure' | 'category'>, e: SessionExercise): { main: Field[]; more: Field[] }
export function startNumbers(x: Pick<Exercise, 'measure' | 'category'>, last?: SessionExercise): Partial<SessionExercise>
export function bump(f: Field, v: number | null, dir: 1 | -1, category: string): number
export function tidy(e: SessionExercise): SessionExercise // topes nunca por debajo de su mínimo
// src/training/ExerciseNumbers.tsx — guarda quien la usa; `onDone` espera a que se guarde
export function ExerciseNumbers(p: { value: SessionExercise; exercise: Exercise; exercises: Exercise[]; weeks: { n: number; own: boolean }[] | null;
  phase: string; person: { name: string; marks: ExerciseLog[] } | null; onDone: (v: SessionExercise, next: 'cerrar' | 'otro') => Promise<void>;
  onRemove: () => void; onMove: (by: 1 | -1) => void })
```
`weeks` es null cuando no hay subida que ofrecer (regla 2).

- [ ] Pruebas que fallan en `numbers.test.ts`:
```ts
expect(fieldsFor(press, vacio).main).toEqual(['sets', 'reps', 'load', 'set_rest_s'])
expect(fieldsFor(suspension, vacio).main).toEqual(['sets', 'work_s', 'load', 'set_rest_s'])
expect(fieldsFor(press, { ...vacio, work_s: 20 }).main).toContain('work_s') // lo guardado siempre se ve
expect(fieldsFor(libre, vacio).main).toEqual(['notes'])
expect(bump('set_rest_s', 120, 1, 'empuje')).toBe(150)
expect(bump('load', null, 1, 'empuje')).toBe(2.5)
expect(bump('load', 10, 1, 'dedos')).toBe(11)
expect(tidy({ ...vacio, sets: 6, sets_max: 5 }).sets_max).toBe(6)
```
  Y una que recorra las cinco medidas: `main` y `more` juntos contienen todos los campos, sin repetir.
- [ ] Pruebas que fallan en `ExerciseNumbers.test.tsx`:
  - «40 kg con +2,5 enseña 40, 42,5, 45 y 47,5 en una fase de 4 semanas»
  - «con 15 kg en el test, el 85 % dice “le saldrán 13 kg”; sin test, lo dice»
  - «abrir y cerrar un ejercicio antiguo sin tocar nada lo deja idéntico»
  - «escribir 42,5 a mano vale»
- [ ] Construir como `campos-*` y `carga-a`. «Añadir otro» y «Listo», siempre a la vista.
- [ ] Commit: `feat(entreno): los números del ejercicio con − y +, solo los que hacen falta`

### Tarea 4. La pantalla de la sesión

**Archivos**
- Crear: `src/training/SessionEditor.tsx` y su prueba.
- Borrar: `src/training/SessionSheet.tsx`.
- Cambiar: `src/training/PlanEditor.tsx` (abre la sesión con `useBackable('sesion')` y pone el «+» del día), `editWeek.ts`, `src/lib/training.ts`, `src/cristal.css`. Las pruebas de sesión de `PlanEditor.test.tsx` se mudan, no se borran.

**Usa** `ExercisePicker`, `ExerciseNumbers`, `startNumbers`, `tidy` y `copySession`.

**Deja hecho**
```ts
// src/lib/training.ts — solo las filas que cambian
export function placeAt<T extends { id: string; section?: string; position: number }>(list: T[], from: number, to: number): { id: string; position: number; section: string }[]
// src/training/editWeek.ts — las copias van detrás de lo que ya hay ese día
export function copyTo(detail: PlanDetail, session: Session, days: number[], block: PlanBlock, week: number | null): Promise<void>
export function SessionEditor(p: { detail: PlanDetail; block: PlanBlock; sessionId: string; exercises: Exercise[];
  person: { id: string; name: string } | null; onBack: () => void; onChanged: () => Promise<unknown>; onView?: () => void })
```

- [ ] Pruebas que fallan de lógica:
  - `placeAt` del 3.º al 1.º cambia tres posiciones
  - `placeAt` sobre una fila de calentamiento cambia la parte
  - `placeAt` al mismo sitio devuelve `[]`
  - `copyTo` a martes y viernes crea dos sesiones con sus ejercicios
  - `copyTo` en un día ocupado usa la posición siguiente
- [ ] Pruebas que fallan de pantalla:
  - «añadir press banca lo guarda con 3 × 8 y 2 min y abre sus números»
  - «tocar dos veces el mismo ejercicio lo añade una vez»
  - «cerrar la hoja con Escape guarda lo cambiado»
  - «si falla al guardar, la hoja sigue abierta con sus números y lo dice»
  - «cambiar el tipo cambia el título si no lo habías escrito»
  - «las flechas del teclado en el asa mueven el ejercicio»
  - «“+” en un día copia una sesión del plan»
- [ ] Construir como `sesion*`, `copiar` y `dia-mas`. El asa usa eventos de puntero y `touch-action: none`; solo se guarda al soltar.
- [ ] Commit: `feat(entreno): la sesión se guarda sola, se ordena arrastrando y se copia a otros días`

### Tarea 5. Asignar

**Archivos**
- Crear: `src/lib/assign.ts`, `src/training/assignPlan.ts`, `src/training/AssignSheet.tsx` y sus pruebas.
- Cambiar: `src/data/training.ts`, `src/cristal.css`.

**Deja hecho**
```ts
// src/data/training.ts
export const listPlanBlocks: () => Promise<(PlanBlock & { plan_id: string })[]>
// src/lib/assign.ts
export type Start = 'acabar' | 'lunes' | { date: string }
export function lastEnd(plans: Plan[], blocks: (PlanBlock & { plan_id: string })[]): string | null
export function startOn(when: Start, end: string | null, today: string): string // siempre lunes
export const overlaps = (end: string | null, start: string): boolean => end !== null && end >= start
// src/training/assignPlan.ts
export type Source = { plan: string } | { template: Template }
export type Target = { client: string; leaves?: string } | { group: string } // leaves: grupo del que sale
export function assignPlan(source: Source, to: { target: Target; start: string }[], today: string): Promise<{ done: Target[]; failed: Target[] }>
// src/training/AssignSheet.tsx — lo que falte (plan o personas) es lo que pregunta
export function AssignSheet(p: { data: TrainingData; me: string; today: string; source?: Source; people?: string[];
  onClose: () => void; onAssigned: () => Promise<unknown> })
```
Una plantilla de la app se crea una vez, se copia a cada persona con `copy_plan` y se borra la de paso. Así nadie ve un plan a medias. Los grupos van antes que las personas.

- [ ] Pruebas que fallan de lógica, con hoy = 2026-12-23:
```ts
expect(startOn('acabar', '2027-02-14', hoy)).toBe('2027-02-15')
expect(startOn('acabar', null, hoy)).toBe('2026-12-28')
expect(startOn('acabar', '2026-11-29', hoy)).toBe('2026-12-28') // ya se le acabó
expect(startOn({ date: '2027-01-07' }, null, hoy)).toBe('2027-01-04')
expect(overlaps('2027-02-14', '2026-12-28')).toBe(true)
```
- [ ] Pruebas que fallan de pantalla:
  - «a Dani y a Iker: cada uno su copia, con su fecha»
  - «si falla la segunda, dice con quién no se pudo, y al reintentar solo va esa»
  - «a quien está en un grupo le avisa y lo saca después de copiar»
  - «avisa de que Ainhoa tendría dos planes hasta el 14 feb»
  - «sin clientes ofrece invitar o usarlo yo»
- [ ] Construir como `asignar`, `asignar-choque`, `asignar-persona` y `asignar-vacio`.
- [ ] Commit: `feat(entreno): una sola hoja para asignar planes`

### Tarea 6. Planes, plantillas y la pantalla del plan

**Archivos**
- Crear: `src/training/CoachPlans.tsx` y su prueba.
- Cambiar: `TrainingPage.tsx`, `PlanEditor.tsx`, `Clients.tsx`, `CoachHome.tsx`, `Groups.tsx`, `useCoachBoard.ts`, `src/data/training.ts`, `src/cristal.css`. `PlansList` y `Templates` se quedan para quien se entrena solo.

**Usa** `AssignSheet`, `lastEnd` y `listPlanBlocks`.

**Deja hecho**
```ts
export const listWeekKinds: (blockIds: string[]) => Promise<{ block_id: string; week: number | null; weekday: number; kind: string }[]> // src/data
export function CoachPlans(p: { data: TrainingData; me: string; today: string; person?: string; onChange: () => Promise<unknown> })
```

- [ ] Pruebas que fallan:
  - «primero quien no tiene plan, luego el que antes acaba; el grupo, en una fila»
  - «una plantilla enseña sus semanas y sus días con colores»
  - «“Asignar el siguiente” abre la hoja con esa persona puesta» (sustituye a la de `TrainingPage.test.tsx`)
  - «desde Clientes, la selección llega a la misma hoja»
  - «al asignar el siguiente, el aviso “Planes que se acaban” desaparece»
  - «el plan de un cliente dice para quién es y desde cuándo; la plantilla dice que se asigna una copia»
  - «“Guardar como plantilla” crea la copia sin persona y lo dice»
- [ ] `CoachPlans` en la pestaña Planes, con `?ver=plantillas` para la segunda parte. `useCoachBoard` usa `lastEnd` para avisar de lo que se acaba.
- [ ] `PlanEditor`: cabecera, resumen de cada día («3 ejercicios · 30 min») y ⋯ como en `plan*`. Se quitan «Para», «Personalizar para…», «Asignar a…» y el formulario de `/entreno/planes/nuevo`, al que ya no lleva ningún botón; esa dirección pasa a Planes. «Bloque» pasa a «Fase» en los textos.
- [ ] Commit: `feat(entreno): planes de clientes y plantillas por separado`

### Tarea 7. Ver como el cliente

**Archivos**
- Crear: `src/training/ClientView.tsx` y su prueba.
- Cambiar: `Calendar.tsx`, `MyPlan.tsx`, `SessionPreview.tsx`, `PlanEditor.tsx`, `src/cristal.css`.

**Deja hecho**
```ts
export function useTrainingData(plans: Plan[], clientId: string | null, coach = false) // null: sin registro ni marcas
// MyPlan gana `readOnly?: boolean`; en SessionPreview, `go` y `onStart` pasan a ser opcionales
export function ClientView(p: { plan: Plan; person: { id: string; name: string } | null; today: string; session?: string; onBack: () => void })
```

- [ ] Pruebas que fallan:
  - «ve el plan de Ainhoa sin Empezar, sin lápiz y sin mover»
  - «desde una sesión abre esa sesión»
  - «una plantilla se abre en su primera semana y no enseña marcas del entrenador»
- [ ] Construir como `vista-plan` y `vista-sesion`, con `useBackable('ver')`.
- [ ] Commit: `feat(entreno): ver el plan como lo ve el cliente`

### Tarea 8. Comprobar

- [ ] `npm test`, `npx tsc -b`, `npm run lint` y `npm run build`.
- [ ] En la copia local (5280), comparar cada pantalla con su estado de la maqueta: claro y oscuro, a 320, 375 y 390, sin datos y con nombres largos. No se enseña hasta que coincida.
- [ ] Recorrido entero como entrenador: plantilla nueva, sesión, tres ejercicios con subida, copiar a otro día, asignar a dos personas y ver como una de ellas. Después, como esa persona, la semana 2 con su peso. Contar toques: hoy añadir un ejercicio son 9 toques y 3 números escritos, y subir el peso en dos semanas, 14 toques y 2 números.
- [ ] Un plan antiguo, abierto y cerrado sin tocar nada, queda idéntico.
- [ ] Quien se entrena solo conserva su camino: plan, sesión y cambio de días.
- [ ] Revisión de código de toda la rama y ficha `docs/estado/entreno.md` al día.
- [ ] En Safari y en iPhone: arrastrar para ordenar, y el teclado al escribir un número.

**Publicar, solo con el visto bueno del usuario, y en este orden:**
1. La tanda 2, que ya está programada, sale antes o a la vez.
2. Copia y ensayo de la migración en una transacción deshecha; después, aplicarla. No cambia ningún dato.
3. La app. Va después de la base: si fuera antes, fallaría al guardar un ejercicio.

---

## Lo que se pierde
- Cambiar de persona un plan ya asignado. En su lugar se asigna una copia, y la antigua se borra desde ⋯.
- Asignar un plan sin copiarlo: siempre es una copia, y lo que cambies en la plantilla no llega a quien ya la tiene.
- Las flechas ↑ ↓ en cada fila: se arrastra, o «Subir» y «Bajar» dentro.

## Fuera de esta tanda
- Subir el peso de toda la fase a la vez, o una tabla de pesos por semana (opciones B y C).
- Poner las figuras en Biblioteca, y rehacer la ficha del cliente y el cuestionario: son la tanda siguiente.
- Terminar solo el plan anterior cuando se pisan dos: se avisa y decide el entrenador.
