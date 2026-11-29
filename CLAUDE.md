# CLAUDE.md

Web app (PWA) for setting, browsing, repeating and rating boulder problems on a climbing gym's multi-hold wall. The wall is reset every few months. The users are a group of friends. All user-facing text and all communication with the user are in **Spanish**.

## Read first
- Design: `docs/2026-11-26-diseno.md`
- Phase 1 plan, with the status of each task: `docs/superpowers/plans/2026-11-27-fase-1.md`
- Photo guide: `docs/guia-fotos.md`

## Status (2026-11-30)
- **Done:** tasks 1–11, plus 6b (public read, password login, single-use invite code) and 11b:
  - automatic hold detection;
  - multi-photo wall wizard;
  - Salida/Mano/Pie/Top palette with a "Guardar Bloque" sheet;
  - draft problems.
- **Next:** task 12 (home opens on the current wall with "Nuevo Bloque" and "Paredes Anteriores", plus the filtered problem list), then 13 (problem detail and ascents), 14 (profile and archive), 15 (publish and deploy).
- **Last:** task 16, the Apple-style redesign. Do not restyle anything before it.

## Rules
- **Ask before each step.** The user approves plans before code is written. Work test-first, and verify in the built-in browser with the real photos in `referencias/` before claiming something works.
- **Public identity:** the repo is public at `RLVD-CLIMB/muro-app`. Commits use the repo-local identity `RLVD <rlvd@muro-app.invalid>`. Never commit personal names, emails, keys or SMTP settings.
- **Never commit** these folders, all gitignored:
  - `referencias/` (real gym photos);
  - `dev-demo/` (local test pages);
  - `.env.local`.
- **Never run `supabase config pull` without reviewing it first:** the remote holds SMTP settings that must stay out of the repo.
- **Never type the user's password.** Anything that needs their admin login, the user tests themselves.

## Tooling
Node 22 is at `~/.local/node/bin`, on PATH via `~/.zprofile`. In tool shells, run `export PATH="$HOME/.local/node/bin:$PATH"` first. There is no Docker.

| Command | Use |
|---|---|
| `npm run dev` | Dev server on port 5173 (`--host`, so it is reachable on the LAN) |
| `npm test`, `npx tsc -b`, `npm run lint`, `npm run build` | Checks; all must pass |
| `npm run test:db` | pgTAP tests against the linked Supabase project `muro-dev`, run through `supabase db query` and rolled back. `supabase/tests/fixture.sql` is prepended. Tests must count only fixture rows, because `muro-dev` holds real data |
| `npm run db:push` | Apply migrations |
| `npm run db:types` | Regenerate `src/data/types.ts` |
| `npx supabase db advisors --remote` | Security advisors. Expected warnings: SECURITY DEFINER RPCs and leaked-password protection |

Before pushing a new migration, test it in a rolled-back transaction: concatenate the migration, the fixture and the tests, then run them with `supabase db query`.

## Architecture
- **Front end:** Vite, React 19, TypeScript and React Router 7.
- **Back end:** Supabase (Postgres, RLS, Storage bucket `wall-photos`, Auth with email and password).
- **Code layout:**

  | Path | Contents |
  |---|---|
  | `src/lib/geometry` | Homography, shapes, wall coordinates |
  | `src/lib/image` | Rectification worker |
  | `src/lib/detect` | Hold detector: YOLOv8n "freeclimbs" ONNX (AGPL) loaded from Hugging Face; `onnxruntime-web` pinned at 1.31.1, with its `.wasm` files served from the CDN at that version |
  | `src/wall/WallViewer.tsx` | Zoomable wall with focus mode and loupe |
  | `src/admin/*` | Walls, panel wizard, layout editor, hold editor |
  | `src/problems/*` | Problem editor |
  | `src/data/*` | Supabase access |

- **Scale:** each panel stores `px_per_step`. Wall units are 100 per grid step.
- **Permissions** are enforced in the database, through RLS, triggers and the RPCs `join_group`, `check_invite_code`, `publish_version`, `rotate_invite_code` and `save_problem`.
