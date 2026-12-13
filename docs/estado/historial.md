# Historial de estado (archivado el 2026-12-13)

Este es el bloque «Status» que tenía `CLAUDE.md` hasta el 2026-12-13, sin cambios. Se movió aquí al organizar el trabajo en tres carriles
(`docs/estado/README.md`). Es histórico: puede estar desfasado. Lo vivo está en `app.md`, `entreno.md` y `detector.md`.

## Status (2026-11-30)
- **Done:** tasks 1–11, plus 6b (public read, password login, single-use invite code) and 11b:
  - automatic hold detection;
  - multi-photo wall wizard;
  - Salida/Mano/Pie/Top palette with a "Guardar Bloque" sheet;
  - draft problems.
- **On branch `feat/contornos-y-gestion`, not merged and not deployed:**
  - hold contours from MobileSAM, with ellipses as the fallback; "Ajustar contornos" for existing walls, and tap-to-add holds in the hold editor;
  - task 12: the home opens on the active wall, with "Nuevo Bloque" and "Paredes Anteriores", and a filtered problem list at `/bloques`;
  - part of task 14: "Paredes Anteriores" at `/paredes`, read-only;
  - admin: an "Activa" switch per published wall (at most one active; turning off the active one leaves none), and deleting walls and problems.
  - **Not tested:** on a real phone, and with real accounts against Supabase (RLS, triggers, Storage). Checks so far used the local demo (see "Local demo") and the built-in browser.
- **On branch `feat/tareas-13-15` (starts from `feat/contornos-y-gestion`), not merged and not deployed:**
  - task 13: problem detail at `/bloques/:id` and logging ascents;
  - task 14: profile at `/perfil` (Paredes Anteriores was already done);
  - task 15, partial: installable app (manifest and icons) and a manual deploy workflow (`docs/despliegue.md`).
  - **Not tested:** on a real phone, with real accounts, and the GitHub workflows.
  - **To check on a phone:** the wall in the problem detail has `touch-action: none`, so a swipe that starts on it may not scroll the page. Left unchanged.
- **Next:** the rest of task 15: service worker, end-to-end smoke test and publishing.
- **Last:** task 16, the Apple-style redesign. Do not restyle anything before it.

- **Redesign (task 16):** iOS-style light/dark, mostly `src/styles.css`, on branch `feat/diseno-apple` (unmerged, awaiting the user's review; icons not done).
- **Token budget:** the user wants low token use without losing quality: work inline, spawn subagents only when clearly worth it.

- **Hand/feet rule symbols** (branch `feat/diseno-apple`): `problems.no_sharing`, icons in `src/ui/RuleIcons.tsx`, filters on the list. Migration `20261203100000_prohibido_compartir.sql`.

- **Database:** migrations `20261201`–`20261204` were applied to `muro-dev` on 2026-11-30 (run by the owner). The app is now named Spraywall. Branch `feat/diseno-apple` has everything and is still unmerged and unpublished. Preview config `muro-real` (port 5182) runs it against the real project.

- **Wall wizard (current):** face outline on the photo, optional by-eye straightening (4 draggable corners, live preview; untouched = photo as is), holds, then size slider. Faces are always shown separate, bottom-aligned. Face joining and grid measuring were removed (column `panels.joint` stays unused).

- **UI (2026-11-30):** bottom tab bar (`src/ui/TabBar.tsx`: Muro, Bloques, Crear, Perfil), current-problem mini bar under the wall, list filters as chips plus a sheet, Administración inside Perfil. All of the above is on branch `feat/diseno-apple` in the main folder.

- **Published (2026-12-03):** branch `feat/rediseno-recomendada` is pushed to `main` and deployed (redesign, intro, Admin home with status and a darkened wall thumbnail, several drafts published one at a time, thinner hand-drawn hold stroke, larger header logo, invite code only in Admin, profile badges in a horizontal row with mouse drag and inertia). Work continues on that branch; deploy = push to `main` + workflow "Desplegar en GitHub Pages", only with the owner's OK.
- **Published (2026-12-03, `133b08d`):**
  - the list with thumbnails, including blocks of inactive walls (they open their detail page);
  - long-press reactions;
  - Comunidad tabs (Clasificación, Liga, Actividad);
  - Admin → «Puntos de la liga» (table `grade_points`, migration `20261217100000_puntos_liga.sql`, applied to `muro-dev`);
  - `src/ui/MenuSelect.tsx` for every select (floating, animated; the chosen option filled orange);
  - Inter self-hosted.
- **Next tasks, each in its own session:**
  - (1) retrain the hold detector with new walls (`docs/deteccion-presas.md` «Reentrenar», `entrenamiento/`);
  - (2) «entrenamientos»: done and published 2026-12-04 (see **Entreno** below).
- **Promo video:** made with Remotion in `../spraywall-video` (see its README), outside the repo. Demo data with invented people: preview `muro-video`, port 5195.

