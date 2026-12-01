# Borrado por el autor y lectura por tandas: plan de implementación

> **Para quien lo programe:** SUB-SKILL: superpowers:executing-plans (en la misma sesión) o superpowers:subagent-driven-development.

**Objetivo:** cada usuario borra sus bloques (publicados o borradores, de cualquier pared) y el administrador cualquiera; ninguna lista se corta al pasar de 1.000 filas.

**Arquitectura:** `delete_problem` pasa a admitir al autor, y es el único camino de borrado de la app. Un ayudante `allRows` pide las consultas largas de 1.000 en 1.000.

**Tecnología:** React 19, TypeScript, Supabase, Vitest, pgTAP.

**Diseño:** `docs/superpowers/specs/2026-12-01-muro-tarjeta-y-borrado-design.md`

## Reglas generales
- Textos en español. Prueba primero.
- `npm test`, `npx tsc -b`, `npm run lint`, `npm run build` en verde antes de cada commit.
- `npm run db:push` solo lo hace el administrador. No se publica sin su permiso.
- Solo el autor o el administrador borran, aunque otros hayan repetido el bloque.

## A vigilar
1. Autor que ya no es miembro, o visitante: no borra.
2. Borrar un bloque con repeticiones de otros en una pared archivada: se borra entero, sin errores a medias.
3. Fuera de la función, la base sigue igual de cerrada: nadie borra un bloque publicado con `delete` directo.
4. Una lista de exactamente 1.000 filas: no se repite ni se pierde ninguna.
5. Falla la segunda tanda: se enseña el error, no media lista.

---

### Tarea 1: La base deja borrar al autor

**Ficheros:** crear `supabase/migrations/20261205100000_borrar_propios.sql` y `supabase/tests/090-borrar-propios.test.sql`; modificar `supabase/tests/050-activar-y-borrar.test.sql` (líneas 66-90).

**Produce:** `delete_problem(p uuid) returns void`: borra si quien llama es el administrador, o miembro y autor. Errores: `'El bloque no existe'` y `'Solo el autor o el admin pueden borrar un bloque'` (`42501`).

- [ ] **Paso 1: pruebas pgTAP** (B autor de PR1, C miembro, A admin, O sin unirse, `anon`):
  - C, O y `anon` llaman a `delete_problem(PR1)` → `42501`.
  - B con ascensiones de C → vive; no quedan filas en `problems`, `problem_holds` ni `ascents`.
  - B con la pared de PR1 apagada y con la pared archivada → vive.
  - B borra un borrador propio de una pared archivada → vive.
  - A borra el bloque de B → vive.
  - C hace `delete from problems` sobre PR1 → 0 filas; B hace `delete from problems` sobre PR1 publicado → 0 filas.
  - tras `delete_problem`, un `delete` directo con ascensiones sigue protegido (la marca interna queda apagada).
  - ajustar en `050` el mensaje nuevo y sacar a B de «no borra bloques».
- [ ] **Paso 2: migración.**
  - `create or replace function public.delete_problem` (`security definer`, `search_path = ''`): lee `setter_id`; exige `private.is_admin()` o (`private.is_member()` y `setter_id = auth.uid()`); marca `muro.admin_delete`, borra y desmarca.
  - `create or replace function public.guard_climbing`: copia íntegra de la de `20261202100000` cambiando solo la excepción inicial, que ahora vale si es admin **o**, en la tabla `problems`, `old.setter_id = auth.uid()` (en un `if` anidado: las otras tablas no tienen esa columna).
- [ ] **Paso 3:** probar migración + `fixture.sql` + pruebas `050` y `090` en una transacción deshecha con `supabase db query` (ver `CLAUDE.md`).
- [ ] **Paso 4:** commit `feat: el autor puede borrar sus bloques`.
- [ ] **Paso 5 (administrador):** `npm run db:push`; después `npm run test:db` y `npx supabase db advisors --remote`.

### Tarea 2: El botón, para el autor y para los borradores antiguos

**Ficheros:** modificar `src/problems/ProblemBrowser.tsx`, `src/problems/ProblemListPage.tsx`, `src/data/problems.ts` y sus pruebas (`HomePage.test.tsx`, `ProblemListPage.test.tsx`); `dev-demo/fakeSupabase.ts` (sin commit).

**Consume:** `delete_problem` de la tarea 1.
**Produce:** `deleteProblem(id)` como único borrado; desaparece `deleteDraft`.

- [ ] **Paso 1: pruebas.**
  - el autor ve «Borrar bloque» en el suyo y no en uno ajeno; el administrador, en todos; un visitante, en ninguno.
  - con 12 repeticiones, la confirmación es `'¿Borrar «Travesía»? Se perderán 12 repeticiones.'`; con 0, `'¿Borrar «Travesía»? No se puede deshacer.'`
  - «Borrar borrador» sale también con una pared anterior y llama a `deleteProblem`.
- [ ] **Paso 2:** en `ProblemBrowser`, mostrar el menú si `isAdmin || current.setter_id === profile?.id`; en `ProblemListPage`, quitar la condición de pared activa del botón.
- [ ] **Paso 3:** probar en la demo como miembro y como administrador. Commit `feat: borrar los bloques propios`.

> No se publica la tarea 2 antes de aplicar la migración: el botón fallaría.

### Tarea 3: Lectura por tandas

**Ficheros:** crear `src/data/allRows.ts` y `allRows.test.ts`; modificar `src/data/problems.ts`, `src/data/ascents.ts`, `src/data/wallsApi.ts`, `src/test/fakeSupabase.ts` y la demo.

**Produce:**
```ts
export const PAGE_SIZE = 1000
export function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]>
```
Pide `[0,999]`, `[1000,1999]`… hasta una tanda con menos de `PAGE_SIZE`. Lanza el `error` tal cual.

- [ ] **Paso 1: pruebas** de `allRows`: 0 filas (una petición), 999 (una), 1000 (dos, sin duplicados), 2500 (tres, en orden), error en la segunda → rechaza.
- [ ] **Paso 2:** implementarlo, con un comentario `shortcut:`: si el proyecto bajara su máximo por debajo de 1.000, habría que bajar `PAGE_SIZE`.
- [ ] **Paso 3:** usarlo en `listProblems`, `myAscentIds`, `listMyAscents`, `listAscents` y en las presas de `loadVersion`. Cada consulta termina su orden con `.order('id')` y usa `.range(from, to)`; se conserva el orden que ya tenía delante.
- [ ] **Paso 4:** todo en verde; en la demo se ven el muro y la lista. Commit `fix: las listas largas se leen enteras`.

### Tarea 4: Cierre

- [ ] Actualizar `CLAUDE.md` (regla de borrado y migración nueva) y, en `2026-12-01-carpetas.md`, renombrar su migración a `20261206100000_carpetas.sql` y su prueba a `100-carpetas.test.sql`.
- [ ] El administrador prueba con cuentas reales: borrar un bloque propio con una cuenta normal, y comprobar que no aparece el botón en los ajenos.
- [ ] Commit `docs: borrado por el autor`. No publicar sin permiso.
