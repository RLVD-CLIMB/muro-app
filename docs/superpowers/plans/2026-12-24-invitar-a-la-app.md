# Invitar a la app desde el Perfil (plan aprobado el 2026-12-24)

**Aprobado por el usuario:** la maqueta entera (`dev-demo/maqueta-invitar/`, 14 pantallas) y publicar al terminar. Rama `claude/revision-2312-119eab`; sale junto con lo que ya espera en ella.

## Reglas decididas por el usuario
- **Cobro apagado (`paid_accounts()` falso), como ahora:** nadie elige tipo de cuenta. **Toda cuenta nueva entra con la Básica**, venga con enlace, con código o sin nada.
- **Cobro encendido:** al crear **cualquier** cuenta sale «¿Qué cuenta quieres?». Entra con la gratuita y lo elegido queda pedido en `plan_requests`.
- **Administrador:** elige rocódromo. Si ya lo lleva alguien, acepta esa persona, con un aviso al abrir la app. Si no, acepta el principal desde «Por hacer».
- Un enlace es para una persona y caduca en 7 días. El icono lo ve el principal; el resto, solo con «Pedir código» apagado.
- Entrenamiento, Entrenador y Administrador incluyen la Básica. Al aceptar a un administrador se activa su suscripción, lo acepte quien lo acepte.
- No enseñar nada de planes con el cobro apagado.

## 1. Base: `20270120140000_invitar_a_la_app.sql` y `530-invitar-a-la-app.test.sql`
Copiar el patrón de `20270115120000_invitar_administrador.sql` (huella del enlace, `for update`, email confirmado, `revoke` a `public, anon`).
- `app_invites(id, token_hash, created_by, created_at, expires_at, used_by, used_at)`, sin políticas ni permisos.
- `create_app_invite() → text`: el principal, o cualquiera con perfil si `not code_required()`. Tope de 20 al día (100 el principal). Borra los suyos caducados.
- `app_invite_from(token) → text`: nombre visible de quien invita, o nulo si no vale. También para `anon`. Nada más que el nombre.
- `accept_app_invite(token, name, last_name, nickname)`: crea el perfil. Si invita el principal, entra como con su código (abre la pared del grupo); si invita otra persona, sin ninguna pared. Quien ya tiene perfil no gasta el enlace.
- **Plan al crear el perfil:** un solo sitio, el disparador que hoy mira `muro.free`: Básica con el cobro apagado; nada y `profiles.choose_plan = true` con él encendido. `muro.free` pasa a decidir solo si se abre la pared. `accept_site_invite` sigue dando lo suyo y no pregunta. Adaptar 470 y las que esperen la gratuita: la regla ha cambiado.
- `profiles.choose_plan boolean not null default false`: solo lo cambian las funciones; tiene que salir en `my_profile()`.
- `choose_plan(plan text, site uuid default null)`: exige `choose_plan` y cobro encendido. `null` = gratuita. Otros: `plan_requests` con `basica` y el elegido. `sitio` con sitio: además crea la petición de abajo; sin sitio («No está en la lista»): deja usar `/mi-rocodromo/nuevo` aunque aún no tenga la Básica (también en la comprobación de la base).
- `manage_requests(id, user_id, site_id, state pendiente|aceptada|rechazada, created_at, decided_by, decided_at, seen_at)`, una pendiente por persona y sitio, tope de 20 pendientes. Lectura: la propia, quien gestiona ese sitio (`private.manages_site`) y el principal. Se escribe solo por funciones: `request_site_management(s)`, `withdraw_manage_request(r)`, `answer_manage_request(r, accept)`, `seen_manage_request(r)`.
- `answer_manage_request`: solo quien gestiona **ese** sitio o el principal; nunca quien lo pide. Al aceptar: `site_admins` y planes `basica` y `sitio`.
- `managed_site_ids() → setof uuid`: sitios aprobados y visibles con un administrador activo que no sea el principal. Sin nombres.
- Pruebas: cada permiso en contra (otro sitio, uno mismo, `anon`, enlace usado, caducado o inventado, dos personas con el mismo enlace), cobro encendido y apagado, y borrar la cuenta de cada parte.

## 2. App (pruebas antes que código)
- `src/data/appInvites.ts`, `src/data/manageRequests.ts`; tipos nuevos a mano en `types.ts`, sin tocar lo demás.
- `src/profile/InviteSheet.tsx` y el icono en `.nav-top` de `ProfilePage`. El enlace se pide **al abrir** la hoja: en iPhone, copiar y compartir fallan si hay una espera después del toque. WhatsApp `https://wa.me/?text=`; Email `mailto:`; Gmail `googlegmail:///co?subject=&body=` en iPhone y `https://mail.google.com/mail/?view=cm&fs=1&su=&body=` en el resto; Más, `navigator.share`, oculto si no existe. A 320 px los círculos no se tocan (`min(56px, 100%)` y hueco de 8).
- `/invitacion#<enlace>`: `AppInvitePage`, como `SiteInvitePage` (guarda el enlace y lo quita de la dirección; vale con Google). Con sesión y perfil: «Ya tienes cuenta». Enlace que no vale: se dice y se ofrece entrar.
- `LoginPage`: `invited` vale para los dos enlaces. Tres pasos con el cobro encendido, dos con él apagado. Revisar los textos que dicen que sin código la cuenta es gratuita (`LoginPage`, `JoinPage`): con el cobro apagado es la Básica.
- `/elegir-cuenta`: obligatoria mientras `profile.choose_plan` y el cobro esté encendido; se retoma si se cierra la app.
- Aviso al abrir (`ManageAlert`, montado una vez en la app): peticiones de los sitios que gestiono, salvo el principal, que las tiene en «Por hacer»; y la respuesta a la mía. «Decidir luego» calla hasta la próxima vez que se abra. Nunca encima de otra hoja ni de la guía.
- `VersionsPage`: tarjeta «Quiere llevarlo contigo». `AdminPage`: «Por hacer», las de sitios sin otro administrador. `/mi-rocodromo`: esperando y no aceptada.
- `public/privacidad.html`: invitaciones (quién invitó a quién, y cuándo) y peticiones para llevar un rocódromo.

## 3. Reparto
| Quién | Qué | Archivos |
|---|---|---|
| Sonnet 1 | Base y pgTAP; ensayo deshecho en la base **de pruebas** | `supabase/**` |
| Sonnet 2 | App, copia local y comparación con la maqueta (390 claro y oscuro, 320), cobro encendido y apagado | `src/**`, `dev-demo/**` |
| Haiku | `privacidad.html`, `docs/estado/app.md` | esos dos |
| Sesión principal | Revisar el SQL y los permisos, pruebas completas, publicar | — |

Sonnet 1 y 2 a la vez: comparten solo los nombres de este plan. Ninguno hace commit, push ni toca la base real.

## 4. Publicar
1. `git fetch`; si `main` avanzó, `git rebase origin/main` y mirar el número de la última migración.
2. Todo en verde: Vitest en 3 partes a la vez, `tsc -b`, `eslint`, `vite build`, pgTAP completo en la base de pruebas.
3. `base-real.sh`: `copia`, `lista` (solo las cinco `202701201*`/`2027012010*` de esta rama), `ensayo`, `lista` otra vez y `aplica`.
4. Comprobar permisos por tipo de persona en una transacción deshecha.
5. Push a `main` sin forzar, `gh workflow run deploy-cloudflare.yml --ref main` y comprobar el código que sirve la web.
6. Documentar como publicado, limpiar `dev-demo` salvo `maqueta-*` y actualizar la memoria.

**Si algo falla o no cuadra, no se publica:** se deja guardado en la rama y se cuenta.

## 5. Convivencia con el carril Entreno (aviso suyo del 2026-12-24)
- Suyas y reservadas: migración `20270122100000` y prueba 560. Las de aquí siguen en `202701201xxxxx` y la prueba 530.
- En la base **de pruebas** aplican `20270119100000`, `20270119110000` y `20270122100000`. Antes de ensayar, mirar cuáles constan ya: las que estén no se incluyen en el ensayo (antes hacía falta añadir las dos del chat).
- Si alguna suya ya consta en la base real por delante de las nuestras, `db push` pedirá `--include-all`: comprobar con `lista` que solo entran las de esta rama. Nunca `migration repair`.
- Adelantan `rediseno` en GitHub: no usarla sin `git fetch`.
- **Orden de publicación:** la rama `ajustes/entrenador` sale a las 22:45 con `20270119120000`, antes que esta (su número va delante y aquí falta programar). Antes del apartado 4, `git fetch` y `lista`: esperar a que su publicación haya terminado en `main` y en la base, nunca dos `db push` a la vez. Si no ha salido ni está en marcha, publicar esta y avisar a esa sesión de que necesitará `--include-all`.
- Al rebasar chocará `src/maquetas.css`: conservar los dos bloques, y repetir todas las pruebas y la comparación con la maqueta.
