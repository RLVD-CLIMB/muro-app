# Guía por pantallas (forma A, «Señalar») — plan de implementación

> **Para quien lo ejecute:** usar superpowers:executing-plans, tarea a tarea. Los pasos llevan casilla (`- [ ]`).

**Objetivo:** la primera vez que alguien entra en una pantalla, la app ilumina sus botones uno a uno y dice para qué sirven, en 3 o 4 avisos que se pueden saltar.

**Arquitectura:** un solo componente, `<Guide screen="…" />`, que cada pantalla pone al final. Busca en la página los botones de su lista, espera a que no haya nada más abierto y dibuja la luz y el aviso. Lo ya visto se guarda en una columna del perfil. Los textos y el cálculo de la posición son datos y funciones puras aparte.

**Herramientas:** las del proyecto. Ninguna dependencia nueva.

**Especificación:** maqueta aprobada el 2026-12-23, forma A (`dev-demo/maqueta-tutorial/`, local). `pasos.mjs` tiene los textos exactos y a qué apunta cada aviso; `guia.css`, el estilo; `captura.mjs`, la función `pinta` con la colocación.

## Decisiones del usuario

- Por pantallas, no un recorrido general: hay pantallas, como Entreno, que no todos tienen al principio.
- Forma A: se ilumina el botón del que se habla. Botones «Saltar», «Siguiente» y, en el último, «Entendido».
- Reglas de la maqueta: solo lo que esa persona puede usar; una vez por cuenta, aunque cambie de móvil; saltarla cuenta como vista; se repite desde Perfil → «Ver la guía otra vez»; quien ya usa la app la ve una vez; sin cuenta no sale; nunca dos mensajes a la vez (en Entreno, primero el permiso de datos).

## Restricciones

- Textos copiados tal cual de `pasos.mjs` (`t` y `x`). Repo público: ningún nombre real.
- La app tiene que quedar igual que la maqueta en claro y oscuro, a 390 y 320 px, antes de enseñarla.
- Migración `20270116100000_guia.sql`, solo añade. Se prueba en la base de pruebas; en `muro-dev`, solo con el OK del usuario.
- La app nueva tiene que funcionar también sin la columna: si el perfil no trae `guides_seen`, no hay guía (así las pruebas actuales y los perfiles guardados sin conexión siguen igual).

## Lo que la maqueta no enseña y se decide aquí

- **Se guarda aviso a aviso, no pantalla a pantalla.** Un aviso cuyo botón no está en la página se deja para cuando esté, y la cuenta («1 de 3») solo incluye los que salen. Ejemplo: quien lleva un rocódromo sin paredes solo ve «Monta tus paredes»; «Reparte el código» y «Mira quién entra» salen cuando tenga una pared privada. «Saltar» da por vistos todos los de esa pantalla.
- **Perfil sin ascensiones:** «Tu progreso» ilumina la tarjeta «Tu primera ascensión», que ocupa su sitio.
- **Quien entrena con entrenador** no ve «Empieza por aquí» (habla de pedir un plan): solo «Tu semana» y «Tus marcas».
- **Quien solo puede mirar** (pared privada sin la Básica) no ve «Apúntalo»; con Crear en pausa no hay guía de Crear.
- El administrador general también ve una vez la guía de la carpeta de un rocódromo.
- **Sin conexión no sale:** no se podría guardar y se repetiría en cada apertura.

## Puntos que más pueden fallar

1. **Cuenta nueva con pantallas vacías:** faltan botones. No puede salir un aviso señalando a la nada (tareas 2 y 3).
2. **Letra al máximo o pantalla de 320 px:** el aviso crece y tapa lo que señala. La zona iluminada se recorta por abajo hasta que caben los dos (tarea 2).
3. **Otra cosa abierta:** presentación de inicio, permiso de datos, cualquier hoja. La guía espera (tarea 3).
4. **Red lenta al terminar:** se vuelve a la pantalla antes de que se guarde y saldría otra vez. Lo visto cuenta al momento en el móvil (tarea 3).
5. **La página se mueve con la guía abierta** (llega una foto, se gira el móvil): la luz sigue al botón (tarea 3).

---

### Tarea 1: la columna en la base

**Archivos:** crear `supabase/migrations/20270116100000_guia.sql` y `supabase/tests/430-guia.test.sql`; regenerar `src/data/types.ts` desde la base de pruebas.

**Produce:** `profiles.guides_seen text[] not null default '{}'`, legible solo por su dueño a través de `my_profile()`.

- [ ] Prueba pgTAP, con filas del fixture:
  - B guarda `{muro-bloque,muro-pasar}` en su perfil y `my_profile()` lo devuelve.
  - B no cambia el de C (0 filas) y C no puede leer la columna de B (`42501`).
  - Se rechazan (`23514`) un texto con espacios o mayúsculas y una lista de más de 1.000 caracteres.
  - Una cuenta que ya existía tiene `{}`.
- [ ] Ejecutarla en transacción deshecha contra la base de pruebas. Esperado: falla porque la columna no existe.
- [ ] Migración:

```sql
-- Qué avisos de la guía ha visto cada uno. Solo lo lee su dueño, con my_profile().
alter table public.profiles
  add column guides_seen text[] not null default '{}'
    check (array_to_string(guides_seen, ',') ~ '^[a-z0-9,-]{0,1000}$');
grant update (guides_seen) on public.profiles to authenticated;
```

- [ ] Repetir la prueba. Esperado: pasa, y también las 050, 160 y las del perfil.
- [ ] Aplicar en la base de pruebas, `npm run db:types`, `npx tsc -b`. Commit.

### Tarea 2: textos y colocación

**Archivos:** crear `src/lib/guide.ts` y `src/lib/guide.test.ts`.

**Produce:**

```ts
export type GuideScreen = 'muro' | 'crear' | 'comunidad' | 'perfil' | 'atleta' | 'entrenador' | 'sitio'
/** `at`: selector; si hay varios elementos, se ilumina el conjunto. `box`: cuadrado de ese lado dentro del elemento */
export type GuideStep = { id: string; at: string; round: number; box?: number; title: string; text: string }
export const GUIDE: Record<GuideScreen, GuideStep[]>
export type Box = { x: number; y: number; w: number; h: number }
export function placeGuide(target: Box, noteH: number, view: { w: number; top: number; bottom: number }): { light: Box; noteTop: number; below: boolean; arrow: number }
```

- [ ] Pruebas:
  - los 22 `id` no se repiten y cumplen `^[a-z0-9-]+$`; todos juntos ocupan menos de 1.000 caracteres;
  - botón en la mitad de abajo → aviso encima (`below: false`); en la mitad de arriba → debajo;
  - zona de 500 px de alto en pantalla de 640 con aviso de 190 → `light.h` se recorta y no se pisan (22 px entre los dos);
  - el aviso nunca sale por encima de `view.top + 14` ni por debajo de `view.bottom - 14`;
  - la zona se corta a 6 px de los bordes de la pantalla (la fila de coronas sigue por la derecha);
  - la flecha queda entre 46 px y `w - 46`.
- [ ] Verlas fallar, pasar `pinta` de `captura.mjs` a `placeGuide` con los mismos márgenes (5 de luz, 22 de separación, 14 de borde) y verlas pasar. Commit.

### Tarea 3: el componente

**Archivos:** crear `src/ui/Guide.tsx`, `src/ui/guide.css`, `src/ui/Guide.test.tsx`; modificar `src/data/profiles.ts` (+ su prueba) y `src/ui/useSwipeBack.ts`.

**Consume:** `GUIDE`, `placeGuide`, `profile.guides_seen`. **Produce:** `<Guide screen={GuideScreen} />` y `saveGuide(userId: string, seen: string[]): Promise<void>` (lanza si no se guarda).

- [ ] Pruebas (`Guide.test.tsx`, con relojes falsos y los botones puestos a mano en la página):
  - sale el primer aviso con «1 de 3», «Saltar» y «Siguiente»; el último tiene «Entendido» y no «Saltar»;
  - al terminar guarda los `id` enseñados junto a los que ya había; «Saltar», todos los de la pantalla;
  - si falta un botón, su aviso no sale, la cuenta es «de 2» y no se guarda como visto;
  - no sale con `guides_seen` sin definir, sin perfil, sin conexión, con `.intro` o `.sheet-backdrop` en la página, ni mientras haya `aria-busy="true"`; al cerrarse la hoja, sale;
  - desmontar y volver a montar antes de que termine de guardarse no la repite;
  - Escape equivale a «Saltar»; el foco va al botón principal y al cerrar vuelve a donde estaba.
- [ ] Verlas fallar e implementar:
  - Va en `document.body` con `createPortal`: `.guia` (fija, a toda pantalla, `touch-action: none`, bloquea lo de detrás), `.g-luz` y `.g-nota` con `role="dialog"`, `aria-modal`, título y texto enlazados. CSS de `guia.css`, solo lo de la forma A.
  - Una comprobación cada 250 ms. Antes de abrir: los mismos botones presentes tres veces seguidas; si en 10 s no hay ninguno, se deja para otra visita. Abierta: vuelve a medir y recoloca si algo se ha movido.
  - Cada aviso lleva su botón al centro de la pantalla; al cerrar, la página vuelve a donde estaba.
  - `view.top` y `view.bottom` salen del relleno de `.guia` con `env(safe-area-inset-*)`, para no quedar bajo la cámara del iPhone.
  - La luz se desliza de un botón a otro en 280 ms y el aviso aparece con un fundido; con «reducir movimiento», sin deslizar.
  - Lo visto en este rato se apunta en un `Set` del módulo con `usuario:aviso`, y cuenta como visto antes de que conteste la base.
  - Si no se puede guardar, no se dice nada: saldrá otra vez.
- [ ] Añadir `.guia` a `OPEN_SHEET`, para que deslizar desde el borde la salte en vez de salir de la pantalla. Android: el «atrás» la salta, como en `Sheet`.
- [ ] Verlas pasar. Commit.

### Tarea 4: muro y Crear

**Archivos:** modificar `HomePage.tsx`, `ProblemEditorPage.tsx`, `styles.css` y sus pruebas.

- [ ] Prueba en `HomePage`: con `guides_seen: []` sale «Lee el bloque»; con la tarjeta abierta o sin cuenta, no; en solo lectura el botón de «¡Hecho!» no lleva marca.
- [ ] Muro: `<Guide screen="muro" />` si `pane === null`. Dianas: `[data-hold]` (las presas del bloque), y `data-guia` en la flecha de la derecha, `.grip` y «¡Hecho!».
- [ ] Prueba en `ProblemEditorPage`: en `/bloques/nuevo` sale «Di qué presa es» y no la hoja antigua; en `/bloques/:id/editar` no sale nada.
- [ ] Crear: quitar la hoja «Cómo crear un bloque», su casilla, `HIDE_HELP_KEY`, sus dos pruebas (las sustituyen las de arriba y las de la tarea 3) y `.check-row`. Dianas: los cuatro botones de tipo de presa, un cuadrado de 150 px sobre el muro y «Guardar».
- [ ] Pruebas en verde. Commit.

### Tarea 5: Comunidad y Perfil

**Archivos:** modificar `CommunityPage.tsx`, `Challenges.tsx`, `CommunityExtras.tsx`, `ProfilePage.tsx` y sus pruebas.

- [ ] Pruebas: en Perfil sin ascensiones, «Tu progreso» ilumina «Tu primera ascensión»; «Ver la guía otra vez» guarda `[]` y abre la guía de Perfil al momento; si falla, «No se pudo guardar». En Comunidad sin reyes salen dos avisos.
- [ ] Comunidad: dianas en `.me-card`, el reto (el «+ Nuevo reto» o, si ya están todos puestos, el primero) y la fila de coronas, hasta el borde de la pantalla.
- [ ] Perfil: dianas en «Mi rocódromo», «Mi progreso» o la tarjeta vacía, y la fila nueva «Ver la guía otra vez · Las explicaciones de cada pantalla», debajo de «Mi cuenta», con el icono de la maqueta.
- [ ] Pruebas en verde. Commit.

### Tarea 6: Entreno y rocódromo

**Archivos:** modificar `TrainingPage.tsx`, `Onboarding.tsx`, `CoachHome.tsx`, `TabBar.tsx`, `VersionsPage.tsx` y sus pruebas.

- [ ] Pruebas: sin Entreno activado no sale; con el permiso de datos abierto espera y sale al contestarlo; con entrenador y sin plan propio salen dos avisos; un entrenador ve la suya en «Hoy» de clientes, y si además entrena, cada una en su lado. En la carpeta sin paredes sale un aviso; con una privada activa, los tres.
- [ ] Entreno: `<Guide key={…} screen="atleta" />` cuando el apartado es «Hoy» de quien entrena y `"entrenador"` cuando es «Hoy» de clientes. Dianas: «Prepárame un plan», las cuatro cajas de «Hoy» juntas y los apartados de la barra (`data-guia={id}` en `TrainingBar`).
- [ ] Rocódromo: dianas en «+ Pared nueva» y en los apartados Acceso y Personas.
- [ ] Pruebas en verde. Commit.

### Tarea 7: comparar, repasar y documentar

- [ ] Copia local de pruebas (5191): perfiles con `guides_seen: []`.
- [ ] Capturar en la app los 22 avisos en claro y oscuro, a 390 y 320 px, y ponerlos al lado de la maqueta (`pantallas.mjs`). Corregir y repetir hasta que coincidan; anotar lo que no pueda ser igual y por qué.
- [ ] Capturar lo que la maqueta no tiene: cuenta nueva en las siete pantallas, letra al máximo, móvil girado y «Ver la guía otra vez».
- [ ] `public/privacidad.html`: una línea, «Qué explicaciones de la app has visto, para no repetirlas».
- [ ] `npm test`, `npx tsc -b`, `npm run lint`, `npm run build` y las pruebas de la base. Esperado: todo en verde.
- [ ] Repasar el cambio entero, actualizar `docs/estado/app.md` y subir la rama `rediseno`.

## Publicar (con permiso aparte)

- **Base real:** una columna nueva en los perfiles, vacía. No cambia ni borra nada, y las versiones de la app ya abiertas siguen funcionando.
- **Orden:** primero la base y después la app.
- **Lo que se nota:** el día que se publique, todos los que ya usan la app verán la guía una vez en cada pantalla.
- **Volver atrás:** se publica la versión anterior; la columna puede quedarse.
