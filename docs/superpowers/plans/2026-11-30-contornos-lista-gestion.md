# Contornos, principal con lista y gestión de paredes — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** presas marcadas con su contorno real, pantalla principal con lista de bloques, pared activa con interruptor y borrado de muros y bloques.

**Arquitectura:** el detector actual da las cajas y MobileSAM, en un segundo Web Worker, saca el polígono de cada una; la lógica pura queda separada del worker para probarla. Activar y borrar se hacen con funciones SQL solo para admin. La principal y el archivo comparten un mismo componente para recorrer bloques.

**Tecnologías:** las actuales (Vite 8, React 19, React Router 7, TypeScript 5.9, Vitest, Supabase, `onnxruntime-web` 1.31.1). Ninguna dependencia nueva.

**Spec:** `docs/superpowers/specs/2026-11-29-contornos-lista-y-gestion-design.md` (leer junto al plan). La tarea 12 está descrita en `docs/superpowers/plans/2026-11-27-fase-1.md`.

## Restricciones globales
- Coste 0 €; interfaz en español; identificadores en inglés; permisos en la base de datos.
- Repo público: nada de nombres personales, correos ni claves. No commitear `referencias/`, `dev-demo/` ni `.env.local`.
- Antes de cada tarea: `export PATH="$HOME/.local/node/bin:$PATH"`. Cada tarea termina con `npm test`, `npx tsc -b`, `npm run lint` y `npm run build` en verde.
- Rama de trabajo `feat/contornos-y-gestion`; identidad git local del repo; un commit por tarea.
- **Pedir el OK a RLVD antes de `npm run db:push`** (`muro-dev` tiene datos reales).
- Nunca teclear la contraseña de RLVD.
- Sin cambios de estilo visual más allá de lo necesario (el rediseño es la tarea 16).
- MobileSAM: `https://huggingface.co/Acly/MobileSAM/resolve/0d3b403339b4674a82493d5e97964dd78089ddc8/`, ficheros `mobile_sam_image_encoder.onnx` y `sam_mask_decoder_single.onnx` (MIT).
- Prototipo de referencia (local, desechable, no copiar sus nombres): `dev-demo/contour.ts`.

## Modelo por tarea
| Tareas | Modelo |
|---|---|
| 1, 4, 7, 9, 12 | Haiku |
| 2, 3, 5, 6, 8, 10, 11 | Sonnet |
| Revisión de la tarea 6 y revisión final | Opus |

Si Haiku falla dos veces en una tarea, pasa a Sonnet.

## Puntos de revisión
1. Sin red o sin memoria al calcular contornos → el panel se guarda con elipses y se avisa (tarea 3).
2. Dos toques seguidos para añadir presa, o cerrar el editor a medio cálculo → un cálculo a la vez y nada aparece tarde (tarea 5).
3. "Ajustar contornos" dos veces → los polígonos no cambian y cada presa conserva su id (tareas 2 y 5).
4. Falla el borrado de fotos al borrar un muro → el muro queda borrado, se reintenta una vez y se avisa (tareas 7 y 8).
5. La principal con `?bloque=` de un bloque borrado, o filtros que no dejan ninguno → muro visible y mensaje, sin romperse (tarea 10).

---

### Tarea 1: Máscara, recortes y polígono (Haiku)

**Ficheros:** crear `src/lib/detect/contour.ts` y `contour.test.ts`.

**Interfaces — produce:**
- `type Box = { x0: number; y0: number; x1: number; y1: number }`
- `type Crop = { x: number; y: number; side: number }`
- Constantes: `TILE_SIZE=1024`, `TILE_STRIDE=700`, `BIG_BOX=600`, `MAX_POINTS=48`, `MIN_SCORE=0.75`, `MIN_AREA_RATIO=0.3`, `MAX_AREA_RATIO=1.3`
- `cropFor(box: Box, width: number, height: number): Crop`
- `maskToPolygon(mask: Uint8Array, w: number, h: number): { points: Point[]; area: number } | null` — mayor mancha conectada (4-vecinos), borde exterior (Moore), Douglas-Peucker desde 1,5 px subiendo ×1,3 hasta `<= MAX_POINTS`; `null` si la mancha tiene 8 px o menos. `area` = px de la mancha.
- `acceptBoxContour(score: number, area: number, box: Box): boolean` — área relativa a la elipse inscrita en la caja.

- [ ] **Paso 1: tests que fallan.**
  ```ts
  // caja normal: recorte de rejilla, sin salirse de la imagen
  expect(cropFor({ x0: 100, y0: 100, x1: 200, y1: 200 }, 4096, 3000)).toEqual({ x: 0, y: 0, side: 1024 })
  expect(cropFor({ x0: 4000, y0: 2900, x1: 4090, y1: 2990 }, 4096, 3000)).toEqual({ x: 2800, y: 1976, side: 1024 })
  // caja grande: recorte propio centrado, 1,5 veces su lado mayor
  expect(cropFor({ x0: 1000, y0: 1000, x1: 1800, y1: 1400 }, 4096, 3000)).toEqual({ x: 800, y: 600, side: 1200 })
  ```
  - `maskToPolygon`: un cuadrado de 20×20 y una mota de 3 px en 64×64 → `area` 400, todos los puntos dentro del cuadrado, entre 4 y 8 puntos; máscara vacía → `null`; un círculo de radio 200 → `<= 48` puntos.
  - `acceptBoxContour`: con caja 100×100 (elipse ≈ 7854): `(0.9, 6000)` true; `(0.7, 6000)` false; `(0.9, 2000)` false; `(0.9, 11000)` false.
- [ ] **Paso 2:** `npx vitest run src/lib/detect/contour` → FAIL.
- [ ] **Paso 3:** implementar.
- [ ] **Paso 4:** repetir → PASS.
- [ ] **Paso 5:** commit `feat: de máscara a contorno de presa`.

### Tarea 2: Segmentación (núcleo, worker y cliente) (Sonnet)

**Ficheros:** crear `src/lib/detect/segmentCore.ts`, `segmentCore.test.ts`, `segment.worker.ts`, `segmentHolds.ts`; modificar `config.ts`.

**Interfaces — consume:** tarea 1; `HoldShape`, `distanceToShape`, `shapeArea`.

**Interfaces — produce:**
- `config.ts`: `SAM_ENCODER_URL`, `SAM_DECODER_URL`.
- `segmentCore.ts`:
  - `type Prompt = { box: Box } | { point: Point }` (px del recorte ya escalado a `TILE_SIZE`)
  - `type Encode = (crop: Crop) => Promise<unknown>`
  - `type Decode = (embedding: unknown, prompt: Prompt) => Promise<{ mask: Uint8Array; score: number }>` (máscara `TILE_SIZE²`, 0/1)
  - `segmentShapes(shapes, size: {width;height}, encode, decode, onProgress?: (done: number, total: number) => void): Promise<HoldShape[]>` — **misma longitud y orden**; los polígonos de entrada se devuelven tal cual; cada recorte se codifica una vez; `onProgress` cuenta recortes.
  - `segmentPoint(point: Point, size, encode, decode): Promise<HoldShape | null>`
- `segmentHolds.ts`:
  - `contourHolds(image: Blob, shapes: HoldShape[], onProgress?): Promise<HoldShape[]>`
  - `contourAt(image: Blob, point: Point): Promise<HoldShape | null>`

**Valores:** caja ampliada un 3 % de su lado mayor; la máscara se limita a la caja más un 8 % de margen. Toque: recorte de 700 px centrado; si la máscara toca el borde, un segundo intento con 1400; se acepta solo si `score >= 0.75`, el polígono contiene el punto y el área no pasa de la mitad del recorte. Decodificador: `point_coords` con etiquetas `[2,3]` para caja y `[1,-1]` para punto, `mask_input` a ceros, `has_mask_input` 0, `orig_im_size` `[1024,1024]`; logits `> 0`. Codificador: entrada HWC `float32` 0–255 de 1024×1024×3. WebGPU y, si falla, WASM, como `detect.worker.ts`.

- [ ] **Paso 1: tests que fallan** (con `encode`/`decode` falsos):
  - dos cajas en el mismo recorte → `encode` una vez y dos polígonos en coordenadas de la imagen;
  - `score` 0,5 → esa presa conserva su elipse;
  - un polígono de entrada sale idéntico y no llama a `decode` (punto de revisión 3);
  - `segmentPoint` con una máscara que no contiene el punto → `null`; que toca el borde → segundo intento con `side: 1400`.
- [ ] **Paso 2:** `npx vitest run src/lib/detect/segmentCore` → FAIL.
- [ ] **Paso 3:** implementar núcleo, worker y cliente. El cliente reutiliza el worker, lo termina si falla (como `detectHolds.ts`) y encola las peticiones: una a la vez.
- [ ] **Paso 4:** tests → PASS; `npm run build` incluye el nuevo worker.
- [ ] **Paso 5:** commit `feat: contorno de presas con MobileSAM`.

### Tarea 3: Contornos en el asistente de panel (Sonnet)

**Ficheros:** modificar `src/admin/PanelWizard.tsx`, `PanelWizard.test.tsx`.

**Interfaces — consume:** `contourHolds`.

- [ ] **Paso 1: tests que fallan.**
  - tras detectar, se guardan en `saveHolds` las formas que devuelve `contourHolds`;
  - mientras calcula se ve `Contornos: 3 de 14` y no se puede guardar;
  - si `contourHolds` rechaza, se guardan las elipses y aparece "No se pudieron calcular los contornos; las presas quedan como elipses." (punto de revisión 1).
- [ ] **Paso 2:** `npx vitest run src/admin/PanelWizard` → FAIL.
- [ ] **Paso 3:** implementar dentro de `detect()`.
- [ ] **Paso 4:** tests → PASS.
- [ ] **Paso 5:** commit `feat: contornos al añadir un panel`.

### Tarea 4: Doble contorno del top en polígonos (Haiku)

**Ficheros:** modificar `src/wall/HoldShape.tsx`, `HoldShape.test.tsx`.

**Interfaces — produce:** `ShapeGeometry` aplica `grow` también a polígonos: cada punto se aleja `grow` px del centroide.

- [ ] **Paso 1: test que falla:** un polígono cuadrado con rol `top` dibuja dos `polygon` de color con puntos distintos, y el exterior envuelve al interior.
- [ ] **Paso 2:** `npx vitest run src/wall/HoldShape` → FAIL.
- [ ] **Paso 3:** implementar.
- [ ] **Paso 4:** PASS.
- [ ] **Paso 5:** commit `fix: doble contorno del top en presas con polígono`.

### Tarea 5: Editor de presas: tocar, deshacer y ajustar (Sonnet)

**Ficheros:** modificar `src/admin/HoldEditor.tsx`, `HoldEditor.test.tsx`, `VersionsPage.tsx` (solo si hace falta pasar la prop).

**Interfaces — consume:** `contourAt`, `contourHolds`, `imageUrl(panel)` (la imagen se obtiene con `fetch(url).blob()`).

**Comportamiento:**
- "Añadir presas" + toque sin presa: calcula en px del panel; con `null` o error, añade el círculo de hoy (`newHoldAt`) y avisa. Mientras calcula, "Calculando contorno…" y los toques para añadir se ignoran.
- "Deshacer": revierte la última acción (añadir, mover, cambiar, borrar, ajustar). Deshabilitado sin historial.
- El mensaje al borrar una presa usada en un bloque (`HoldInUseError`) no cambia.
- "Ajustar contornos": panel a panel, sustituye `shape` de las elipses conservando `id`, `panelId` y `kind`; muestra el progreso; no guarda hasta pulsar "Guardar".

- [ ] **Paso 1: tests que fallan.**
  - tocar vacío añade la forma que devuelve `contourAt`; con `null` añade una elipse;
  - dos toques seguidos con la promesa pendiente → una sola llamada (punto 2);
  - cerrar antes de resolver → sin errores y `onSave` no recibe nada (punto 2);
  - "Deshacer" tras añadir deja la lista como estaba;
  - "Ajustar contornos" y guardar → todo va en `updated` con los mismos ids, nada en `created` ni `deleted`; repetirlo no genera cambios (punto 3).
- [ ] **Paso 2:** `npx vitest run src/admin/HoldEditor` → FAIL.
- [ ] **Paso 3:** implementar.
- [ ] **Paso 4:** PASS.
- [ ] **Paso 5:** commit `feat: añadir presas con un toque y ajustar contornos`.

### Tarea 6: Base de datos: activar y borrar (Sonnet, revisa Opus)

**Ficheros:** crear `supabase/migrations/20261201100000_activar_y_borrar.sql`, `supabase/tests/050-activar-y-borrar.test.sql`; modificar `010-permisos.test.sql` si alguna prueba contradice las reglas nuevas.

**Interfaces — produce** (todas `security definer`, `search_path = ''`, ejecutables solo por `authenticated` y que fallan con `42501` si no es admin):
- `public.set_version_active(v uuid, active boolean) returns void` — solo versiones publicadas; al activar, apaga antes las demás (marca `muro.publishing`).
- `public.wall_deletion_summary(v uuid) returns json` — `{"problems": int, "drafts": int, "ascents": int}`; `problems` incluye borradores.
- `public.delete_wall(v uuid) returns text[]` — borra problemas y después la versión; devuelve los `image_path`.
- `public.delete_problem(p uuid) returns void`.

**Reglas:**
- Marca `muro.admin_delete = 'on'`, local a la transacción y apagada al terminar. `guard_wall_versions` y `guard_climbing` solo saltan su protección **en DELETE** si la marca está puesta **y** `private.is_admin()`.
- Se sustituye la política "autor o admin borran" de `problems` por "autor borra sus borradores": `setter_id = auth.uid() and is_draft`. La de `problem_holds` no cambia.
- `save_problem`: el mensaje sin pared activa pasa a `No hay ninguna pared activa`.

- [ ] **Paso 1: pruebas pgTAP que fallan** (contando solo filas del fixture):
  - un miembro recibe `42501` en las cuatro funciones;
  - un miembro no borra su bloque publicado (0 filas) y sí su borrador; no borra el borrador de otro;
  - un miembro que pone `muro.admin_delete = 'on'` sigue sin poder borrar en una pared archivada ni una versión publicada;
  - el admin activa una archivada y queda exactamente una activa; la desactiva y no queda ninguna; activar un borrador falla;
  - el recuento incluye un borrador ajeno;
  - `delete_wall` en una activa y en una archivada con bloques, borrador y ascensiones no deja filas en `panels`, `holds`, `problems`, `problem_holds` ni `ascents`, y devuelve las rutas;
  - `delete_problem` funciona en pared archivada con ascensiones;
  - tras `delete_wall`, el borrado directo de otra versión publicada sigue fallando.
- [ ] **Paso 2:** `npm run test:db` → FAIL (funciones inexistentes).
- [ ] **Paso 3:** escribir la migración y probarla en transacción con ROLLBACK (concatenar migración, fixture y pruebas; `supabase db query`), como indica `CLAUDE.md`.
- [ ] **Paso 4:** revisión de Opus (permisos y borrados en cascada).
- [ ] **Paso 5:** **pedir el OK a RLVD**; `npm run db:push`, `npm run db:types`, `npm run test:db`, `npx supabase db advisors --remote` (solo los avisos esperados).
- [ ] **Paso 6:** commit `feat: activar paredes y borrar muros y bloques`.

### Tarea 7: Acceso a datos de las funciones nuevas (Haiku)

**Ficheros:** modificar `src/data/adminApi.ts`, `adminApi.test.ts`, `problems.ts`, `problems.test.ts`.

**Interfaces — produce:**
- `setVersionActive(id: string, active: boolean): Promise<void>` — error: `No se pudo cambiar la pared activa`.
- `wallDeletionSummary(id: string): Promise<{ problems: number; drafts: number; ascents: number }>`
- `deleteWall(id: string): Promise<{ photosLeft: number }>` — borra en Storage las rutas devueltas, reintenta una vez; error de la función: `No se pudo borrar el muro`.
- `deleteProblem(id: string): Promise<void>` (RPC, admin) y `deleteDraft(id: string): Promise<void>` (`delete` directo; si no borra ninguna fila, error). Error: `No se pudo borrar el bloque`.
- `KNOWN_MESSAGES` cambia al texto nuevo `No hay ninguna pared activa`.

- [ ] **Paso 1: tests que fallan**, uno por función, más: Storage falla dos veces → `{ photosLeft: n }` sin lanzar error (punto 4).
- [ ] **Paso 2:** `npx vitest run src/data` → FAIL.
- [ ] **Paso 3:** implementar. **Paso 4:** PASS.
- [ ] **Paso 5:** commit `feat: datos para activar y borrar`.

### Tarea 8: Administración: interruptor y borrar muro (Sonnet)

**Ficheros:** modificar `src/admin/VersionsPage.tsx`, `VersionsPage.test.tsx`, `src/styles.css`; usar `src/ui/Sheet.tsx`.

**Textos:**
- Interruptor: `role="switch"`, nombre accesible `Activa: <pared>`, uno por pared publicada.
- Confirmar encender: `«X» será la pared actual. La de ahora, si hay, pasará a Paredes Anteriores.`
- Confirmar apagar: `No quedará ninguna pared activa. En «X» no se podrán crear ni editar bloques, apuntar repeticiones ni corregir presas.`
- "Borrar muro": hoja con `Se borrarán para siempre N bloques (de ellos, M borradores, también de otras personas) y R repeticiones.`, campo `Escribe el nombre del muro` y botón `Borrar para siempre` deshabilitado hasta que coincida.
- Con `photosLeft > 0`: `Muro borrado, pero N fotos no se pudieron eliminar.`

- [ ] **Paso 1: tests que fallan:** cancelar la confirmación no llama a nada; aceptar llama a `setVersionActive` con el valor correcto; el botón de borrar se habilita solo con el nombre exacto; se ve el recuento; el aviso de fotos (punto 4); "Corregir presas" solo en la activa (así "Ajustar contornos" no aparece en paredes apagadas).
- [ ] **Paso 2:** `npx vitest run src/admin/VersionsPage` → FAIL.
- [ ] **Paso 3:** implementar. **Paso 4:** PASS.
- [ ] **Paso 5:** commit `feat: interruptor de pared activa y borrar muro`.

### Tarea 9: Filtros y datos de la lista (Haiku)

**Ficheros:** crear `src/problems/filters.ts`, `filters.test.ts`; modificar `src/data/problems.ts`, `problems.test.ts`.

**Interfaces — produce:**
- `type ProblemListItem = ProblemWithHolds & { setterName: string }`
- `listProblems(versionId: string): Promise<ProblemListItem[]>` — select `'*, problem_holds(hold_id, role), profiles!problems_setter_id_fkey(display_name)'` (sin el nombre de la clave, la relación es ambigua por `ascents`).
- `myAscentIds(userId: string): Promise<Set<string>>`
- `type ProblemFilter = { gradeMin?: number; gradeMax?: number; minStars?: number; setterId?: string; done?: 'mine' | 'notMine'; sort: 'newest' | 'popular' | 'grade' }`
- `applyFilter(rows: ProblemListItem[], f: ProblemFilter, myAscents: Set<string>): ProblemListItem[]` — excluye borradores; grado = `consensus_grade ?? setter_grade`; `grade` ordena de menor a mayor.
- `filterFromParams(p: URLSearchParams): ProblemFilter` y `filterToParams(f: ProblemFilter): URLSearchParams` — claves `gmin, gmax, stars, autor, hechos, orden`; valores inválidos se ignoran; por defecto `newest`.

- [ ] **Paso 1: tests que fallan:** con `gradeMin 10, gradeMax 12` quedan fuera 9 y 13; `notMine` quita los míos; `popular` por `repeats` descendente; sin ascensiones usa `setter_grade`; ida y vuelta por la URL; `?gmin=abc&orden=x` → `{ sort: 'newest' }`.
- [ ] **Paso 2:** `npx vitest run src/problems/filters src/data/problems` → FAIL.
- [ ] **Paso 3:** implementar. **Paso 4:** PASS.
- [ ] **Paso 5:** commit `feat: filtros de bloques`.

### Tarea 10: Principal y lista de bloques (Sonnet)

**Ficheros:** crear `src/problems/ProblemBrowser.tsx`, `HomePage.tsx`, `ProblemListPage.tsx`, `HomePage.test.tsx`, `ProblemListPage.test.tsx`; modificar `src/routes.tsx` (quita `HomePlaceholder`; añade `/bloques` público), `ProblemEditorPage.tsx` (texto sin pared activa), `styles.css`.

**Interfaces — consume:** tareas 7 y 9, `loadVersion()`, `<WallViewer focus>`.

**Interfaces — produce:** `ProblemBrowser({ wall, problems, isAdmin, listPath, onDeleted }: { wall: WallData; problems: ProblemListItem[]; isAdmin: boolean; listPath: string; onDeleted: (id: string) => void })` — bloque actual en `?bloque=<id>`, filtros de la URL.

**Comportamiento:**
- Principal: botones `Nuevo Bloque` (sin cuenta, lleva a entrar), `Ver Bloques`, `Paredes Anteriores`; conserva saludo, Administración y cerrar sesión.
- Cabecera `Nombre · 7A · ★4.2 · 12 rep.`; botones `Bloque anterior` y `Bloque siguiente`; deslizar 50 px o más sobre la cabecera hace lo mismo.
- Sin pared activa: `No hay ninguna pared activa`; al admin, enlace a Administración.
- `Borrar bloque` solo admin: `window.confirm('¿Borrar «X»? Se perderán N repeticiones.')`.
- Lista: filtros y orden en la URL; el filtro de hechos solo con cuenta; tus borradores arriba, marcados `Borrador`, con enlace a editar y `Borrar borrador` (solo pared activa, con confirmación). Tocar un bloque abre la principal con `?bloque=` y los mismos filtros.

- [ ] **Paso 1: tests que fallan:** están los tres botones; sin pared, el aviso; `›` pasa al siguiente de la lista filtrada; `?bloque=borrado` muestra el primero y con filtros sin resultados `Ningún bloque con esos filtros` y el muro (punto 5); un miembro no ve `Borrar bloque`; sin cuenta no hay filtro de hechos; el borrador propio ofrece borrarlo.
- [ ] **Paso 2:** `npx vitest run src/problems` → FAIL.
- [ ] **Paso 3:** implementar. **Paso 4:** PASS (y `src/App.test.tsx`, `src/auth`).
- [ ] **Paso 5:** commit `feat: pantalla principal y lista de bloques`.

### Tarea 11: Paredes Anteriores (Sonnet)

**Ficheros:** crear `src/profile/ArchivePage.tsx`, `ArchivedWallPage.tsx`, `ArchivePage.test.tsx`; modificar `routes.tsx` (`/paredes`, `/paredes/:id`), `src/data/wallsApi.ts`, `ProblemListPage.tsx` (acepta `?pared=<id>`).

**Interfaces — produce:** `listArchivedWalls(): Promise<{ id: string; name: string; publishedAt: string; coverPanel: Panel | null; problemCount: number; lastProblemAt: string | null }[]>` — publicadas, no activas; orden por `lastProblemAt ?? publishedAt`, lo nuevo primero; cuenta solo publicados.

- [ ] **Paso 1: tests que fallan:** lista solo las no activas en ese orden; abrir una muestra muro y bloques sin `Nuevo Bloque`; el admin ve `Borrar bloque`, un miembro no; sin ninguna: `Aún no hay paredes anteriores`.
- [ ] **Paso 2:** `npx vitest run src/profile` → FAIL.
- [ ] **Paso 3:** implementar con `ProblemBrowser`. **Paso 4:** PASS.
- [ ] **Paso 5:** commit `feat: paredes anteriores`.

### Tarea 12: Documentación del estado (Haiku)

**Ficheros:** modificar `CLAUDE.md` (estado, funciones RPC nuevas, MobileSAM en Arquitectura), `docs/superpowers/plans/2026-11-27-fase-1.md` (tarea 12 hecha, parte de la 14 hecha, nota sobre "nunca cero activas"), `README.md` (crédito y licencia de MobileSAM, si lista modelos).

- [ ] **Paso 1:** actualizar. **Paso 2:** `git diff` sin datos personales. **Paso 3:** commit `docs: estado tras contornos, lista y gestión`.

### Cierre: verificación y revisión final
- [ ] `npm test && npx tsc -b && npm run lint && npm run build && npm run test:db`.
- [ ] En el navegador integrado, con las fotos de `referencias/`: asistente (o una página de `dev-demo/`) con contornos; al menos 85 % válidos en una muestra de 40; principal y lista sin cuenta.
- [ ] Revisión final de la rama con Opus.
- [ ] RLVD prueba con su cuenta: interruptor, borrados, "Ajustar contornos", y los contornos en el móvil (tiempo y memoria).
