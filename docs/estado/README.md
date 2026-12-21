# Organización del trabajo en tres carriles

Creado el 2026-12-13. Objetivo: que tres líneas de trabajo avancen a la vez sin pisarse y que cada una pueda subir y desplegar por su lado.

## Los carriles

| Carril | Rama | Carpeta | Ficha | Es suyo |
|---|---|---|---|---|
| **App general** | `carril/app` | `../muro-app-general` | `app.md` | `src/problems`, `src/wall`, `src/admin` (menos detección), `src/community`, `src/folders`, `src/auth`, perfil, estilos generales |
| **Entreno** | `carril/entreno` | `../muro-entreno` | `entreno.md` | `src/training`, `src/data/training.ts`, `src/lib/training*`, `src/lib/onboarding.ts`, `src/lib/replan.ts`, sus migraciones y tests |
| **Detector** | `carril/detector` | `../muro-detector` | `detector.md` | `src/lib/detect`, `entrenamiento/`, `docs/deteccion-presas.md`, la parte de detección de `HoldEditor` y del asistente de paneles |

La carpeta **`muro-app`** no es un carril: se queda en `main`, sin trabajo propio. Guarda los datos locales ignorados por git (`dev-demo/`, `referencias/`, `.env.local`, `entrenamiento/salida/`) y sirve para operar (por ejemplo, la copia local en el puerto 5190).

## Reglas para no pisarse

1. **Una sesión viva por carril.** Las demás son tareas cortas que se archivan al acabar. Dos sesiones escribiendo en la misma carpeta es lo que más líos ha causado.
2. **Archivos compartidos** (`src/styles.css`, `src/data/types.ts`, `src/routes.tsx`, `vite.csp.ts`, `CLAUDE.md`): cambios pequeños, añadiendo al final, y `git rebase origin/main` justo antes de subir.
3. **Subir** (cualquier carril): `git fetch`, `git rebase origin/main`, `npm test`, `npx tsc -b`, `npm run lint`, `git push origin HEAD:main`. Entregas pequeñas y frecuentes; ninguna rama vive semanas. **Siempre contra `origin/main`**: el `main` local de la carpeta principal se desfasó 180 commits.
4. **Desplegar** = `gh workflow run deploy-cloudflare.yml --ref main`, solo con el OK del usuario y desde un árbol al día con `origin/main`. Un push a `main` no despliega. GitHub Pages solo muestra el aviso de mudanza hasta apagarlo el 2026-12-26.
5. **Migraciones:**
   - Marca de tiempo propia y única (`ls supabase/migrations | tail`). El 2026-12-26 dos ramas usaron `20261226100000`.
   - Se aplican con `npm run db:push` **desde un árbol con todas las migraciones de `main`**; en una rama vieja falla con «Remote migration versions not found».
   - Cada carpeta de trabajo necesita `npx supabase link --project-ref <ref>` (el enlace vive en `supabase/.temp`, ignorado por git; el ref está en la URL del panel de Supabase).
   - Con OK explícito del usuario, y después `npm run test:db`. Ese test corre contra la base **real** (en transacciones que se revierten), así que mide lo ya aplicado.
   - Una migración que redefine un trigger o una función compartida (`guard_climbing`…) copia la **última** versión completa y se prueba con `test:db` antes de dar nada por bueno.
6. **Nunca dejar trabajo sin commitear al cerrar sesión.** Lo no commiteado solo existe en un disco; el 2026-12-13 se encontraron semanas de trabajo del detector así.

## Relevo cuando una conversación se llena

1. Pide a la sesión: «actualiza tu ficha de estado y commitea». La ficha lleva: objetivo, hecho, a medias, pendiente, decisiones y por qué, cómo arrancar y probar, trampas.
2. Abre una sesión nueva en la carpeta del carril con: «lee `CLAUDE.md`, `docs/estado/README.md` y `docs/estado/<carril>.md` y continúa».
3. **Archiva la sesión vieja** y no la vuelvas a usar: dos sesiones sobre el mismo carril se pisan.
4. La memoria de Claude (`~/.claude/projects/…/memory`) guarda decisiones del usuario y lecciones; las fichas guardan el estado del repo. Ambas se actualizan al cerrar.

## Puertos de las vistas previas

| Puerto | Qué es |
|---|---|
| 5173 | `npm run dev`, **contra la base real**: no publicar ni borrar desde ahí |
| 5180 | demo sin Supabase (`muro-demo`) |
| 5190 | copia local con datos reales (`muro-copia`), la de pruebas habituales; desde `../muro-rediseno`, `rediseno-copia` |
| 5195 | datos inventados para el vídeo promocional |
| 5260 | propuestas de mejora sobre la app (`../muro-propuestas`, archivada en `propuestas/estilos`) |
| 5270 | copia de entrenamiento del detector, sin conexión a la base (`muro-entreno` en `launch.json`; **no es la carpeta `muro-entreno`**) |
| 5280 | demo de Entreno |
| 5290 | prototipos de Entreno (31 propuestas) |

## Cómo se decide qué carril es una tarea

Si toca archivos de dos carriles, se hace en el carril que posee la mayor parte y se avisa en la ficha del otro. Si tiene que ver con bloques, muro, paredes, administración, comunidad o perfil: **app**. Si tiene que ver con planes, sesiones, tests físicos, temporizador o animaciones de ejercicios: **entreno**. Si tiene que ver con el modelo, la detección, los contornos o el reentrenamiento: **detector**.
