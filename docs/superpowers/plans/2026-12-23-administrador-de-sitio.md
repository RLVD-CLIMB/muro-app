# Fase 8 · Administrador de sitio — plan de implementación

> **Para quien lo ejecute:** usar superpowers:executing-plans, tarea a tarea. Los pasos llevan casilla (`- [ ]`).

**Objetivo:** que otra persona pueda pedir su rocódromo con fotos, que el administrador general lo revise (y monte él la pared si quiere) y que, con la suscripción de administrador activa, gestione solo lo suyo.

**Arquitectura:** el permiso vive en la base: `private.manages_site()` sustituye a `is_admin()` en todo lo que es de una pared, y sigue valiendo para el administrador general. La solicitud es una tabla aparte con sus fotos en un almacén privado. Las pantallas reutilizan la carpeta del sitio, el asistente de paneles y las hojas que ya existen.

**Herramientas:** las del proyecto. Ninguna dependencia nueva.

**Especificación:** maqueta aprobada el 2026-12-23 (`dev-demo/maqueta-sitios/`, local) y las decisiones de abajo.

## Decisiones del usuario

- **Dos carriles separados.** Aprobar el rocódromo no toca la suscripción; activar la suscripción no aprueba nada. Para gestionar hacen falta las dos cosas.
- La solicitud lleva de 1 a 6 fotos. El administrador general aprueba, rechaza con motivo o pide otras marcando cuál falla.
- El administrador general puede **montar él la pared con esas fotos** (contorno, enderezar, detector, presas), antes o después de aprobar.
- Alta por solicitud desde la app o por enlace de un solo uso. En el enlace se elige si activa también la suscripción.
- El administrador de sitio hace todo lo de su rocódromo sin preguntar: paredes, códigos, carteles y borrar bloques de sus paredes. No ve ni toca los demás.
- De las personas ve nombre, paredes y desde cuándo, y puede quitarlas. Sin grados ni correo.
- **No se toca:** el código de invitación, «Pedir código», ni que la invitación abra la pared del primer sitio. No hay un tercer código.

## Restricciones

- Repo público: sin nombres reales de personas ni rocódromos.
- Migraciones a partir de `20270115100000`, solo aditivas o que amplían quién puede. Compatibles con la app publicada: `is_admin()` sigue incluido en cada regla.
- Se prueban en la base de pruebas. En `muro-dev`, solo con el OK del usuario.
- La app tiene que quedar igual que la maqueta en claro y oscuro, a 390 y 320 px, antes de enseñarla.
- La interfaz solo oculta; quien impide es la base.

## Puntos que más pueden fallar

1. **Crear la pared y leerla en la misma orden.** `can_see_wall(id)` no ve la fila recién insertada: a un administrador de sitio le fallaría «Pared nueva». La regla de lectura de `wall_versions` mira `site_id` directamente (tarea 1).
2. **Pierde la suscripción con paredes activas.** Deja de gestionar al momento; la gente sigue escalando igual (tarea 1).
3. **Mover una pared o un panel a un sitio ajeno** cambiando `site_id` o `version_id` (tarea 1).
4. **Se corta la conexión enviando la solicitud.** Las fotos se suben antes y la solicitud se crea de una vez: o está entera o no está; reintentar no la duplica (tareas 3 y 4).
5. **La foto lleva la ubicación GPS dentro.** Se vuelve a codificar en el móvil antes de subirla, a 4096 px como máximo, que es lo que usa el asistente (tarea 4).

---

### Tarea 1: permisos por sitio

**Archivos:** crear `supabase/migrations/20270115100000_administrador_de_sitio.sql` y `supabase/tests/390-administrador-de-sitio.test.sql`.

**Produce:**
- `public.site_admins(site_id, user_id, created_at)`, clave doble, en cascada con sitio y perfil. Lee: el interesado y el administrador general. Escribe: solo funciones.
- `private.manages_site(s uuid) → boolean`: `is_admin()`, o fila en `site_admins` **y** `has_plan('sitio')` **y** sitio `aprobado`.
- `private.manages_wall(v uuid)`, `private.manages_panel(p uuid)`, `private.manages_photo(name text)` (la primera carpeta de la ruta es la pared; una ruta rara devuelve falso, no error).
- `public.rename_site(s uuid, name text)`.
- `public.site_people(s uuid) → (user_id, name, walls text[], since timestamptz)` y `public.remove_from_site(s uuid, u uuid)`.
- `public.my_sites() → (site_id, name, active boolean)`: lo que llevo; `active` = `manages_site`.

**Reglas que pasan de `is_admin()` a la nueva función:**

| Tabla | Función |
|---|---|
| `wall_versions` alta, cambio, baja y lectura de borradores | `manages_site(site_id)`, también en el `with check` |
| `wall_versions.wall_gate` | `can_see_wall(id) or manages_site(site_id)` |
| `panels` alta, cambio, baja y borradores | `manages_wall(version_id)`, también en el `with check` |
| `holds`, `panel_detections` | `manages_panel(panel_id)`, también en el `with check` |
| `wall_codes` lectura | `manages_wall(version_id)` |
| `storage.objects` de `wall-photos` (4 reglas) | `manages_photo(name)` |

`can_see_wall` añade `or manages_wall(v)`. Las funciones `publish_version`, `set_version_active`, `rotate_wall_code`, `wall_deletion_summary` y `delete_wall` cambian su comprobación por `manages_wall(v)`; `delete_problem`, por autor o `manages_wall(pared del bloque)`; `guard_wall_versions` y la rama de borrado de `guard_climbing`, por `manages_site`/`manages_wall`. Partir siempre de la última versión completa de cada una. `publish_version` rechaza además un sitio sin aprobar. Editar bloques ajenos sigue siendo solo del administrador general.

- [ ] **Paso 1: escribir la prueba** `test_390_administrador_de_sitio()`. B lleva el sitio S1 (de V1); hay otro sitio S2 con V3. Casos:
  - solo con la fila, sin suscripción: `manages_site(S1)` falso; solo con suscripción, falso; con las dos y sitio pendiente, falso; con todo, verdadero;
  - B crea una pared en S1 con `insert … returning` y la lee; en S2, `42501`;
  - B añade un panel, una presa y una detección en su borrador; en V3, `42501`;
  - B intenta pasar su pared a S2 y su panel a V3: `42501`;
  - B publica, activa, cambia el código, lee el código y borra la suya; con V3, `42501` en cada una;
  - B borra un bloque de C en V1; no puede editarlo ni borrar uno de V3;
  - `site_people(S1)` devuelve nombre, paredes y fecha, y nada de quien solo entró en S2; con S2, `42501`; `remove_from_site` quita todas sus paredes de S1 y ninguna de S2;
  - B no puede leer ni escribir `site_admins` de otros, ni darse la suscripción, ni aprobar S1;
  - se le quita la suscripción: ya no gestiona y C sigue viendo V1 y apuntando;
  - A (administrador general) sigue pudiendo todo.
- [ ] **Paso 2:** `npm run test:db` → falla porque `site_admins` no existe.
- [ ] **Paso 3:** escribir la migración.
- [ ] **Paso 4:** `npm run test:db` → las 39 pruebas, sin fallos.
- [ ] **Paso 5:** aplicar en la base de pruebas, `npm run db:types`, commit.

### Tarea 2: su carpeta en la app

**Archivos:** crear `src/data/siteAdmin.ts`, `src/admin/SitePeople.tsx` y sus pruebas; cambiar `src/auth/guards.tsx`, `src/routes.tsx`, `src/admin/VersionsPage.tsx`, `src/admin/PosterPage.tsx`, `src/profile/ProfilePage.tsx`.

**Produce:** `listMySites()`, `listSitePeople(siteId)`, `removeFromSite(siteId, userId)`, `renameSite(siteId, name)`; `RequireSiteAdmin`, que deja pasar al administrador general o a quien tenga algún sitio `active`.

- `/admin/paredes/:siteId` y `/admin/paredes/cartel/:versionId` usan `RequireSiteAdmin`; el resto de `/admin` no cambia.
- «Volver» lleva a Perfil si no es administrador general, y a «Sitios y paredes» si lo es.
- Tercera pestaña «Personas» (las tres salen con paredes privadas). «Quitar» pregunta: «¿Quitar a Nerea? Dejará de ver tus paredes. Si conoce el código puede volver a entrar: cámbialo si no quieres.»
- Al borrar una pared, sus fotos quedan para «Borrar fotos sin usar» del administrador general (`shortcut`: la pared ya no existe cuando se borran, así que el permiso no se puede comprobar). A quien lleva el sitio no se le avisa de ello.

- [ ] **Paso 1: pruebas:** la guarda deja pasar a B con sitio activo y manda a `/` a quien no; `VersionsPage` enseña «Personas» y quita tras confirmar; sin ser administrador general no salen «Aprobar» ni el enlace a «Sitios y paredes»; el Perfil enseña la fila con el nombre del rocódromo.
- [ ] **Paso 2:** verlas fallar. **Paso 3:** construir. **Paso 4:** verlas pasar, con `tsc` y `lint`. **Paso 5:** comparar con la maqueta (c1–c4), commit.

### Tarea 3: solicitudes en la base

**Archivos:** crear `supabase/migrations/20270115110000_solicitudes_de_sitio.sql` y `supabase/tests/400-solicitudes-de-sitio.test.sql`.

**Produce:**
- `site_requests(id, site_id, user_id, name, state, note, created_at, decided_at)`; `state` en `pendiente | cambios | aprobado | rechazado`; `site_id` pasa a nulo si se borra el sitio.
- `site_request_photos(path, request_id, position, issue)`. Las dos tablas las leen el interesado y el administrador principal; escriben solo las funciones.
- Almacén privado `site-requests`, solo imágenes, 20 MiB. Ruta `<usuario>/<solicitud>/<uuid>.jpg`. Sube y borra el dueño de la carpeta; lee él y el administrador principal. Tope de 12 archivos por persona.
- `request_site(id uuid, name text, kind text, lat float8, lng float8, photos text[]) → uuid`: el identificador lo pone el móvil y repetirla devuelve la misma. Una abierta por persona y tres en 30 días. Crea el sitio `pendiente`, privado si es rocódromo.
- `replace_request_photo(r uuid, old text, new text)`: al no quedar fotos marcadas, vuelve a `pendiente`.
- `withdraw_site_request(r uuid)`.
- Del administrador principal: `approve_site_request(r)` (aprueba el sitio y añade a la persona a `site_admins`; **no toca `subscriptions`**), `ask_request_photos(r, issues jsonb, note text)` y `reject_site_request(r, note text)` (borra el sitio; si ya tiene una pared montada, pide borrarla antes).

- [ ] **Paso 1: escribir la prueba** `test_400_solicitudes()`: crea con 1 foto y con 6; con 0, con 7 o con una ruta de otra persona, error; la segunda abierta, error; repetir el mismo identificador no duplica; C no ve la de B ni sus fotos; un administrador que no es el principal no decide; aprobar deja las suscripciones de B **idénticas** y crea su fila en `site_admins`; pedir otras marca solo las indicadas; cambiarlas devuelve a `pendiente`; rechazar guarda el motivo y borra el sitio; sin cuenta, nada.
- [ ] **Pasos 2–5:** fallar, migración, pasar, aplicar en pruebas y commit.

### Tarea 4: pedir el rocódromo

**Archivos:** crear `src/lib/image/requestPhoto.ts`, `src/data/siteRequests.ts`, `src/sites/MySitePage.tsx`, `src/sites/SiteRequestForm.tsx`, `src/ui/PhotoGrid.tsx` y sus pruebas; cambiar `src/routes.tsx` (`/mi-rocodromo`), `src/profile/ProfilePage.tsx`, `public/privacidad.html`.

**Produce:** `requestPhoto(file: File): Promise<Blob>` (JPEG sin datos ocultos, lado máximo `MAX_PHOTO_SIDE`, calidad 0,92); `sendSiteRequest(draft)`, `myRequest()`, `replacePhoto()`, `withdrawRequest()`; `PhotoGrid({ photos, selected?, onRemove?, onSelect?, onAdd? })`, compartida con la revisión.

- El Perfil enseña una sola fila: «¿Llevas un rocódromo?», el estado de la solicitud, o el rocódromo si ya se puede gestionar.
- Los textos y estados son los de la maqueta (a1–a5). Rechazada: el motivo y «Pedir otra vez».
- Si falla una subida, dice cuál y se reintenta sin perder lo escrito.
- Privacidad: qué fotos se piden, quién las ve y que se borran al rechazar o retirar.

- [ ] **Paso 1: pruebas:** «Enviar» apagado sin nombre, sin ubicación o sin fotos, con «Te falta…»; sube y luego crea; reintenta con el mismo identificador; cada estado enseña sus dos filas; `requestPhoto` no deja pasar un archivo que no es imagen.
- [ ] **Pasos 2–5:** fallar, construir, pasar, comparar con la maqueta (a1–a5) y commit.

### Tarea 5: revisar y montar la pared

**Archivos:** crear `src/admin/SiteRequestPage.tsx` (`/admin/solicitudes/:id`), `src/admin/MountWallSheet.tsx`, `src/admin/AskPhotosSheet.tsx` y sus pruebas; cambiar `src/admin/AdminPage.tsx`, `src/admin/PanelWizard.tsx`, `src/admin/VersionsPage.tsx`, `src/admin/UsersPage.tsx`, `src/routes.tsx`.

**Produce:** `PanelWizard` acepta `initialFiles?: File[]` y empieza con ellas en la cola, igual que si se hubieran elegido a mano.

- «Por hacer» lista las solicitudes («Lo pide … · 3 fotos», Revisar) y, aparte, a quien tiene el rocódromo aprobado y no la suscripción («Activar», que abre su hoja en Usuarios).
- Tocar la foto grande la abre a pantalla completa con zoom, para juzgar la nitidez.
- «Montar la pared con estas fotos» → nombre y fotos → crea el borrador en ese sitio y abre el asistente con ellas. Al terminar deja en la carpeta del sitio, con la pared «En preparación». Publicar pide que el sitio esté aprobado, y lo dice.
- Salir a medias conserva los paneles ya guardados, como hoy.

- [ ] **Paso 1: pruebas:** aprobar no llama a `set_subscription`; «Pedir otras fotos» exige marcar una y un motivo; montar crea **una** pared en el sitio de la solicitud y pasa solo las fotos elegidas; el asistente con `initialFiles` va al contorno de la primera; «Por hacer» separa los dos carriles.
- [ ] **Pasos 2–5:** fallar, construir, pasar, comparar con la maqueta (b1–b4, b6) y commit.
- [ ] **Paso 6:** en el navegador, con fotos reales de `referencias/`: solicitud → montar → detectar → corregir → aprobar → publicar.

### Tarea 6: invitar con enlace

**Archivos:** crear `supabase/migrations/20270115120000_invitar_administrador.sql`, `supabase/tests/410-invitar-administrador.test.sql`, `src/admin/InviteAdminSheet.tsx`, `src/auth/SiteInvitePage.tsx` y sus pruebas; cambiar `src/routes.tsx`, `src/admin/VersionsPage.tsx`.

**Produce:**
- `site_invites(id, site_id, token_hash, with_plan, expires_at, used_by, used_at)`: se guarda solo la huella del enlace, de 128 bits. Caduca a los 7 días.
- `create_site_invite(s uuid, with_plan boolean) → text`, solo el administrador principal.
- `accept_site_invite(token text, name text) → jsonb`: exige correo confirmado; crea el perfil con la Básica si no lo tiene, **sin abrir ninguna pared**; añade a `site_admins`; suma `sitio` a sus planes solo si `with_plan`, sin quitarle los que tenga.
- `/llevar-rocodromo#<enlace>`: va detrás de `#` para que no quede en registros. Se guarda en el móvil mientras confirma el correo.
- En la carpeta del sitio, solo para el administrador general: «Quién lo lleva», con la lista, «Invitar» y «Quitar».

- [ ] **Paso 1: escribir la prueba** `test_410_invitar()`: sirve una vez; caducado o inventado, error; sin correo confirmado, error; con y sin suscripción; quien ya entrenaba conserva sus planes; el perfil nuevo no tiene filas en `wall_access`; vale con «Pedir código» encendido, sin gastar el código de invitación.
- [ ] **Pasos 2–5:** fallar, construir, pasar, comparar con la maqueta (b5) y commit.

### Tarea 7: repaso y publicación

- [ ] `npm test` por partes, `npx tsc -b`, `npm run lint`, `npm run build`, `npm run test:db`.
- [ ] Revisión de código y de seguridad de toda la fase. Avisos de `supabase db advisors`.
- [ ] Recorrido en la versión de prueba (`rediseno`) con tres cuentas de prueba: quien pide, administrador principal y escalador que entra con el código.
- [ ] El usuario lo prueba en su iPhone.
- [ ] Con su OK: copia de la base real, ensayo, las tres migraciones y después la app. No se borra ni cambia ningún dato, y la app anterior sigue funcionando mientras tanto.
- [ ] Actualizar `CLAUDE.md`, `docs/estado/app.md` y la memoria.

## Fuera de esta fase

Que el rocódromo dé la Básica a su gente («Socios»), cobrar, avisos en el móvil al recibir una solicitud, varios administradores nombrados por el propio rocódromo y el tutorial por pantallas (va después, con su maqueta).
