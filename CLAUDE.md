# CLAUDE.md

Web app (PWA) for setting, browsing, repeating and rating boulder problems on a climbing gym's multi-hold wall. The wall is reset every few months. The users are a group of friends. All user-facing text and all communication with the user are in **Spanish**.

## Read first
- Estado y reparto del trabajo: `docs/estado/README.md`
- Design: `docs/2026-11-26-diseno.md`
- Phase 1 plan, with the status of each task: `docs/superpowers/plans/2026-11-27-fase-1.md`
- Contours, list and wall management plan: `docs/superpowers/plans/2026-11-30-contornos-lista-gestion.md` (spec: `docs/superpowers/specs/2026-11-29-contornos-lista-y-gestion-design.md`)
- Photo guide: `docs/guia-fotos.md`

## Organización del trabajo (desde 2026-12-13)
Tres carriles, cada uno con su rama, su carpeta de trabajo y su ficha de estado. **Lee primero `docs/estado/README.md` y la ficha de tu carril.**

| Carril | Rama y carpeta | Ficha |
|---|---|---|
| App general (bloques, muro, admin, comunidad) | `carril/app` en `../muro-app-general` | `docs/estado/app.md` |
| Entreno | `carril/entreno` en `../muro-entreno` | `docs/estado/entreno.md` |
| Detector de presas | `carril/detector` en `../muro-detector` | `docs/estado/detector.md` |

Lecciones que aplican a todos: `docs/estado/aprendizajes.md`. El estado anterior a esta organización: `docs/estado/historial.md`.
La carpeta `muro-app` queda limpia en `main` y guarda los datos locales ignorados por git (`dev-demo/`, `referencias/`, `.env.local`).

## Rules
- **Visual identity first:** before drawing a mockup or a new screen, follow `docs/identidad-visual.md` and reuse the existing components.
- **App = approved mockup:** after building, compare every screen and state side by side with the mockup, fix and compare again; do not show it to the user until they match, or say which difference cannot be avoided and why.
- **Ask before each step.** The user approves plans before code is written. Work test-first, and verify in the built-in browser with the real photos in `referencias/` before claiming something works.
- **Public identity:** the repo is public at `RLVD-CLIMB/muro-app`. Commits use the repo-local identity `RLVD <rlvd@muro-app.invalid>`. Never commit personal names, emails, keys or SMTP settings.
- **Never commit** these folders, all gitignored:
  - `referencias/` (real gym photos);
  - `dev-demo/` (local test pages);
  - `.env.local`.
- **Never run `supabase config pull` without reviewing it first:** the remote holds SMTP settings that must stay out of the repo.
- **Never type the user's password.** Anything that needs their admin login, the user tests themselves.
- **No `npm run db:push` without the admin's OK:** `muro-dev` holds real data.
- **Keep the repo free of personal data and LAN addresses.** Docs and code must not contain personal names, emails, or local network addresses (for example `192.168.x.x`). The public repo is read by anyone.

## Tooling
Node 22 is at `~/.local/node/bin`, on PATH via `~/.zprofile`. In tool shells, run `export PATH="$HOME/.local/node/bin:$PATH"` first. There is no Docker.

| Command | Use |
|---|---|
| `npm run dev` | Dev server on port 5173 (`--host`, so it is reachable on the LAN) |
| `npm test`, `npx tsc -b`, `npm run lint`, `npm run build` | Checks; all must pass |
| `npm run test:db` | pgTAP tests against the linked Supabase project `muro-dev`, run through `supabase db query` and rolled back. `supabase/tests/fixture.sql` is prepended. Tests must count only fixture rows, because `muro-dev` holds real data |
| `npm run db:push` | Apply migrations |
| `npm run db:types` | Regenerate `src/data/types.ts` |
| `npx supabase db advisors --remote` | Security advisors. Expected warnings: SECURITY DEFINER RPCs and leaked-password protection (Pro plan only) |

Before pushing a new migration, test it in a rolled-back transaction: concatenate the migration, the fixture and the tests, then run them with `supabase db query`.

## Local demo (`muro-demo`)
- `dev-demo/` (gitignored) is a local copy of the app that runs without Supabase. Its Vite config `dev-demo/vite.demo.config.ts` swaps `src/data/supabase.ts` for `dev-demo/fakeSupabase.ts`, blocks `@supabase/*` imports and reads no `.env` file. Its CSP `connect-src` blocks other hosts, so it cannot reach Supabase. It only loads the detection and segmentation models from Hugging Face and jsDelivr, from the workers.
- Start it with the preview configuration `muro-demo` in `.claude/launch.json` (gitignored). It serves on port 5180, not 5173.
- Roles come from the query string: `?rol=admin`, `?rol=miembro` or `?rol=visitante`. A role selector and a "Reiniciar demo" button are in the purple tab on the left. Each browser keeps its own demo data.
- The seed is `dev-demo/seed.html` (or `/dev-demo/seed.html`). It regenerates the detection and contour cache in `dev-demo/cache/`.
- The demo copies some database rules in JavaScript. It is for checking the interface only; it does not replace tests against the real database.

## Architecture
- **Front end:** Vite, React 19, TypeScript and React Router 7.
- **Back end:** Supabase (Postgres, RLS, Storage bucket `wall-photos`, Auth with email and password).
- **Code layout:**

  | Path | Contents |
  |---|---|
  | `src/lib/geometry` | Homography, shapes, wall coordinates |
  | `src/lib/image` | Rectification worker |
  | `src/lib/detect` | Hold detector: YOLOv8n "freeclimbs" ONNX (AGPL) loaded from Hugging Face; `onnxruntime-web` pinned at 1.31.1, with its `.wasm` files served from the CDN at that version. Contours: MobileSAM (`Acly/MobileSAM` ONNX, MIT, from Hugging Face at a pinned revision; image encoder and single-mask decoder) in `segment.worker.ts`, with the pure logic in `segmentCore.ts` and `contour.ts` |
  | `src/wall/WallViewer.tsx` | Zoomable wall with focus mode and loupe |
  | `src/admin/*` | Walls, panel wizard, layout editor, hold editor |
  | `src/problems/*` | Problem editor |
  | `src/data/*` | Supabase access |

- **Scale:** each panel stores `px_per_step`. Wall units are 100 per grid step.
- **Permissions** are enforced in the database, through RLS, triggers and the RPCs `join_group`, `check_invite_code`, `publish_version`, `rotate_invite_code` and `save_problem`.
- **New RPCs** (admin only, SECURITY DEFINER, in migration `20261201100000_activar_y_borrar.sql`): `set_version_active(v, active)`, `wall_deletion_summary(v)`, `delete_wall(v)` (returns the photo paths for Storage) and `delete_problem(p)`. The same migration adds a Storage SELECT policy so the admin can read wall photos.
- **Deleting problems:** the author or the admin, any wall, even with other people's ascents, always through `delete_problem` (migration `20261205100000_borrar_propios.sql`). Direct `delete` stays limited to your own drafts on the active wall.
- **Main screen (2026-12-01):** the wall fills `/`; a bottom card (`ProblemCard`) holds the block, and swiping it up shows Filtros (with a multi-select **Pared**), Aleatorio (`?azar=seed`) and Lista. `/bloques` and `/paredes*` only redirect. Tabs: Bloques, Crear, Perfil.
- **Folders:** `src/folders/*`, `?carpeta=`; tables `folders`, `folder_problems` (migration `20261206100000_carpetas.sql`).
- **Local copy with real data:** `python3 dev-demo/copia.py` (read-only export), then preview `muro-copia` (port 5190, `?rol=admin|miembro|visitante`). It never writes to Supabase. **Main test mode until a new version exists (2026-12-02):** `python3 dev-demo/copia.py && python3 dev-demo/sembrar_copia.py` (adds 6 test users, 25 problems and ~70 ascents on the active wall, idempotent), then press "Reiniciar demo" on port 5190. Never test against the real project from `npm run dev`: publishing a wall there changes the live wall for everyone.
- **Admin:** `/admin` has two folders, `/admin/paredes` (`VersionsPage`) and `/admin/usuarios` (`UsersPage`). Migration `20261207100000_eliminar_usuarios.sql`: `delete_user(u, heir)` removes drafts, ascents and folders, and published problems move to a **generic user** (a profile with no account, `create_generic_user`). Only the owner (`profiles.is_owner`) grants or revokes admin (`set_admin`). `profiles` no longer has the FK to `auth.users`; a trigger deletes the profile.
- **Community (`/comunidad`):** month ranking (two lists), "rey del bloque" on the problem detail, and one challenge per period; logic in `src/lib/community.ts`, computed on the client. `profiles.hide_ranking` and `profiles.challenges` (migration `20261209100000_comunidad.sql`). Migrations up to `20261209` were applied to `muro-dev` on 2026-12-01.
- **Badges (2026-12-02):** the four default badges live in code (`src/lib/badges.ts`); the admin creates more at `/admin/insignias` (table `badge_defs`, migrations `20261210`–`20261211`, applied to `muro-dev`). Who has each badge is computed on the client from ascents, kings and blocks set. Migrations `20261212100000_nombres.sql` (first/last name and nickname; `display_name` is derived by trigger) and `20261212110000_insignias_veinte.sql` (20 badge kinds, the four defaults seeded as editable rows) were applied to `muro-dev` on 2026-12-02.
- **Security (2026-12-02):** migration `20261213100000_endurecer.sql` (+ `20261213110000`): no TRUNCATE/REFERENCES/TRIGGER for `anon`/`authenticated`; ascent dates limited; a published problem needs a start and a top hold (deferred trigger); caps per day/problem/folder, and totals per user (20,000 ascents, 2,000 problems; migration `20261214100000`, applied 2026-12-02); profiles readable only by members (and each one their own; visitors see only id and name of authors); text constraints that reject control and bidi characters; photo bucket limited to images up to 20 MiB. Attack regression tests: `supabase/tests/160-ataques.test.sql`. The published app gets a CSP `<meta>` (`vite.csp.ts`, build only). The detector model is pinned to a commit. GitHub Actions are pinned by SHA. Email confirmation by 6-digit code (2026-12-02): sign-up shows a "Confirma tu email" step (`verifyOtp`), `join_group` requires `auth.users.email_confirmed_at` (migration `20261215100000`, applied 2026-12-02; Brevo SMTP and "Confirm email" are on, tested end to end), password rules in `src/auth/password.ts`; needs custom SMTP and "Confirm email" on in Supabase. Supabase dashboard checked 2026-12-04: password requirements (8+, four character types) are on, and the Redirect URL `https://rlvd-climb.github.io/muro-app/**` covers `/restablecer`. Leaked-password protection needs the Pro plan; the project is on the free plan, so it stays off.
- **Entreno (`/entreno`, published 2026-12-04, `bd1077a`):** coaching and self-training. Plan design and decisions: `docs/superpowers/plans/2026-12-04-entrenamientos.md`. Roles `is_coach`/`is_self_coached`, granted by the admin in Usuarios (`set_training_roles`); coach invites, client accepts (`invite_client`, `respond_invite`, `end_coaching`). Plans → training blocks → week template (or a retouched week) → sessions → exercises with structured prescription; assigned to a client or a group, «Personalizar» copies it (`copy_plan`). Client: day/week/month calendar, session run with timer (`src/training/Timer.tsx`), marks and max tests with chart, loads in % of the last test. Coach: client panel (`/entreno/clientes/:id`) with compliance, comments and live chat (Realtime, hence `wss://` in the CSP). Wall boulders by grade or chosen; sending one uses the shared «¡Hecho!» sheet (`src/problems/AscentSheet.tsx`, with attempts) and counts as a normal ascent. Opt-in anonymous data consent (`profiles.training_consent_at`). Pure logic in `src/lib/training.ts`, data in `src/data/training.ts`. Migrations `20261220100000_entrenamientos.sql` and `20261220110000` (applied to `muro-dev` 2026-12-04); pgTAP `supabase/tests/200-entrenamientos.test.sql`. Not yet tested on iPhone or with real accounts.
- **Presa sugerida (2026-12-23):** la detección automática solo acepta cajas con confianza ≥0,25. El botón «Sugerir» del editor de presas propone como óvalos cian punteados las de 0,15–0,25 de cualquier tamaño, y desde 0,10 las grandes (lado menor ≥140 px) o largas y finas; solo entran si se tocan, y entonces MobileSAM calcula su contorno (`splitCandidates` en `postprocess.ts`, `suggest()` y `outline()` en `HoldEditor.tsx`). En iPhone, todo MobileSAM va por wasm.
- **Detección, lecciones y pendientes (2026-12-02):** `docs/deteccion-presas.md`. «Sugerir» funde cajas anidadas de la misma presa. Pendiente: fichas de travesía tomadas por presas.
- **Reentrenar el detector (2026-12-02):** `entrenamiento/` (`preparar.py` local, `entrenar.ipynb` para Colab; zips y fotos ignorados por git) y la sección «Reentrenar» de `docs/deteccion-presas.md`. Sin ejecutar todavía: falta subir el zip a Drive y correr el cuaderno. La app sigue con el modelo del autor.
- **2026-12-19:** published on Cloudflare (`https://spraywall-3sg.pages.dev`, main address; Supabase Site URL, no trailing slash) and GitHub Pages (move notice, to be switched off 2026-12-26). A provisional password from the admin opens `/restablecer` with two fields. The anonymous training data consent is asked once, on first entry to Entreno, to athletes and coaches (`ConsentBanner`, migration `20261227100000`). Session audio is `ambient`: mixes with Spotify, silent when the iPhone silent switch is on; the web cannot do both.
- **Long lists** are read in pages of 1,000 with `src/data/allRows.ts`.
- **Activation rule:** at most one active wall. Turning off the active wall leaves none; this replaces the old "never zero active walls" rule.
- **Audit fixes and attempts (published 2026-12-04, `cada115`):** findings in the shared notes `auditoria-2026-12-04.md`.
  - **Attempts:** `ascents.attempts` (migration `20261219100000_intentos.sql`, applied) holds 1 = Flash and 10 = «10 o más». It is null for older ascents. The column stays nullable and the app makes it mandatory (`AscentSheet`), so the 27 DB test inserts did not have to change. Labels come from `src/lib/attempts.ts`, outside `src/data` so module mocks in tests keep working. Profile table: column «Intentos».
  - **Admin → Paredes → «Buscar fotos sueltas»:** `findOrphanPhotos` / `orphanPhotos` in `adminApi.ts` look for Storage photos older than one day that no `panels.image_path` uses, then delete them after a confirm. The demo fake needs `storage.list`.
  - **CSP:** jsDelivr is narrowed to `onnxruntime-web@<ORT_VERSION>/`.
- **Deploy:** Cloudflare Pages (`deploy-cloudflare.yml`, manual, `dist/_headers`; steps in `docs/despliegue.md` §6). `deploy.yml` (GitHub Pages) goes away on 2026-12-26. Both are `workflow_dispatch` only: a push to `main` does not deploy.
- **Redesign (published 2026-12-21):** sites and rooms of access (`sites`, `wall_codes`, `wall_access`, plans without billing), guest map (`src/problems/SitesMap.tsx`), favourites, per-wall public/private (`wall_versions.is_private`, gate `private.can_see_wall`), progress chart weekly/monthly/yearly. Migrations up to `20270110100000` are applied to `muro-dev`. Cloudflare Pages is the main address; deploy with `gh workflow run deploy-cloudflare.yml --ref main` (pushing alone does not deploy). Not built: gym members (site administrator: see below).
- **Second release of 2026-12-23 (`897e868`, Cloudflare only):** centred block card, block info by sections, full-screen «¡Hecho!» with an offline queue (`src/data/pendingAscents.ts`), private `wall-photos` bucket with 24 h signed URLs (`signPhotos`), other people's profiles limited by column (`my_profile()`, `client_levels()`), optional wall end date and `/despedida/:id`, and the 3D exercise figure (`docs/estado/personaje-3d.md`). Migrations up to `20270114110000` are applied to `muro-dev`. Test version: branch `rediseno`, `https://rediseno.spraywall-3sg.pages.dev`, with its own database.
- **Site administrator (published 2026-12-23):** two separate lanes, `site_admins` (who runs a gym) and the `sitio` plan; both are needed (`private.manages_site` and friends; new wall policies must use them, not only `is_admin`). Request with photos at `/mi-rocodromo` (private bucket `site-requests`), review at `/admin/solicitudes/:id` (owner only), single-use invite link `/llevar-rocodromo#token` (only its hash is stored). An approved site without a published wall is hidden from everyone else. Details in `docs/estado/app.md`. Migrations up to `20270115130000` are applied to `muro-dev`.
- **Screen guide (published 2026-12-24):** each screen explains its buttons once per account; steps in `src/lib/guide.ts`, drawn by `src/ui/Guide.tsx`, seen steps in `profiles.guides_seen` (`20270116100000`, applied to `muro-dev`). A new step needs a new `id` and a `data-guia` on its button; never rename an `id`.
- **Account types (published 2026-12-24):** what a person can do depends only on their account; a gym never accepts anyone, and a wall code never gives a plan. No account: entering a code shows «Te falta la cuenta» and keeps the code (`GuestSitePicker`, `/rocodromo?codigo=`). Free: opens private walls with their code and logs ascents. Básica: also creates blocks, appears in Comunidad (`ascents.unranked`, computed field) and saves favourites. Migrations up to `20270117130000` are applied to `muro-dev`. While «Pedir código» is on, nobody can open a free account.
- **Invitations and paid accounts (published 2026-12-24, `fad76d4`):** share icon on the Perfil (`InviteSheet.tsx`, single-use link, 7 days, only its hash is stored). «Activar cuentas de pago» (`group_settings.paid_accounts`, off, only the owner) turns on everything about plans at once; in the app always ask through `usePaid()`. While it is off, every new account gets the Básica and nobody chooses; when on, `/elegir-cuenta` is mandatory after sign-up. Asking to run a gym goes to `manage_requests`; whoever runs that gym, or the owner, answers. No payment gateway yet. Migrations up to `20270120140000` are applied to `muro-dev`.
- **Personal skills with the method and tools:** `metodo-spraywall` (mockups, comparing app and mockup, changes to the real database, starting a similar app) and `personaje-3d` (3D character workshop).
- **Chat (first release published 2026-12-24, `50e8b73`):** full-screen conversation in `src/training/chat/` (reply, edit within 15 min, delete, react, read ticks, «escribiendo…»), pure logic in `src/lib/chat.ts`, offline queue in `src/data/outbox.ts` (IndexedDB; starts with the app, sends only with the author's session). Messages change only through `edit_message`, `delete_message` and `react_message`. Migrations up to `20270119110000` are applied to `muro-dev`. Pending: media in R2, video analysis, voice and push. `src/data/types.ts` is kept by hand: add only what is new.
- **Cristal style (published 2026-12-23):** `src/cristal.css`, View Transitions between screens and sheets (`src/ui/motion.ts`), Bloques header in one line, author page `/autor/:id` (`SetterPage.tsx`; never shows the grade a person climbs, and no screen lists all users). «Pedir código» (`group_settings.require_code`, on by default, only the owner changes it) also blocks Google sign-ups without a code; `delete_my_account` lets anyone delete their own account. Migrations up to `20270112100000` are applied to `muro-dev`.
