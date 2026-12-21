# Despliegue

La app se publica en **Cloudflare Pages**, en `https://spraywall-3sg.pages.dev` (§6). GitHub Pages (`https://rlvd-climb.github.io/muro-app/`) solo avisa de la mudanza y se apaga el 2026-12-26. Los workflows están en `.github/workflows/`.

- `deploy.yml`: solo se lanza a mano. Pasa `npm test`, construye con `VITE_BASE=/muro-app/` y publica `dist/` en Pages.
- `keepalive.yml`: cada día a las 06:00 UTC (y a mano) consulta varias veces `wall_versions` en Supabase. Si la respuesta no es 200, el workflow falla y GitHub manda un email. Así el proyecto gratuito de Supabase no se pausa por inactividad. GitHub puede desactivar las tareas programadas si el repositorio pasa unos 60 días sin cambios; se reactivan en la pestaña Actions.

Los pasos siguientes los hace el dueño del repositorio. Ninguno necesita tocar código.

## 1. Secretos del repositorio

En GitHub: **Settings → Secrets and variables → Actions → New repository secret**. Crea estos dos:

| Nombre | Valor |
|---|---|
| `VITE_SUPABASE_URL` | URL del proyecto (`https://….supabase.co`) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Clave "publishable" del proyecto (Project Settings → API Keys). Nunca la "secret". |

Los dos workflows leen estos mismos secretos. No hace falta nada más.

## 2. Activar GitHub Pages

**Settings → Pages → Build and deployment → Source: GitHub Actions.**

## 3. Autenticación de Supabase

En el panel de Supabase: **Authentication → URL Configuration**.

- **Site URL:** `https://rlvd-climb.github.io/muro-app/`
- **Redirect URLs:** añade `https://rlvd-climb.github.io/muro-app/restablecer` (el enlace de recuperar contraseña) y, si se usa, `https://rlvd-climb.github.io/muro-app/**`.

El email de recuperar contraseña está activado en los dos workflows (`VITE_PASSWORD_RESET_ENABLED=true`); necesita el SMTP propio configurado en Supabase.

**Requisitos de contraseña** (Authentication → Sign In / Providers → Email → Password requirements): longitud mínima 8 y «Lowercase, uppercase letters, digits and symbols», igual que la app y `reset_password`. **Leaked password protection** solo existe en el plan Pro de Supabase; en el plan gratuito queda desactivada y el aviso de los advisors es esperado.

## 4. Primer despliegue

1. En la pestaña **Actions** del repositorio, elige **Desplegar en GitHub Pages**.
2. **Run workflow**, rama `main`.
3. Cuando termine, la app está en `https://rlvd-climb.github.io/muro-app/`.

## 5. Comprobar el keepalive

En **Actions → Mantener Supabase activo → Run workflow**. Tiene que quedar en verde. Las ejecuciones programadas solo se lanzan desde la rama por defecto.

## 6. Cloudflare Pages (sustituye a GitHub Pages)

Cloudflare deja poner cabeceras: el build genera `dist/_headers` con la CSP, `frame-ancestors 'none'` y `X-Frame-Options: DENY`, así ninguna web puede meter la app en un iframe. La app vive en la raíz del dominio y las rutas profundas responden 200.

1. Crea una cuenta en Cloudflare. En **Workers & Pages → Create → Pages → Direct Upload**, crea el proyecto `spraywall` (si el nombre está cogido, usa otro y cámbialo en `--project-name` de `deploy-cloudflare.yml`). La app quedará en `https://spraywall.pages.dev`.
2. **My Profile → API Tokens → Create Token → Custom token**, con el permiso *Account → Cloudflare Pages → Edit* sobre tu cuenta. Copia el token.
3. El *Account ID* sale en la barra lateral de **Workers & Pages**.
4. En GitHub, añade los secretos `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID`.
5. Actions → **Desplegar en Cloudflare Pages** → Run workflow, rama `main`.
6. En Supabase (Authentication → URL Configuration) cambia **Site URL** a la dirección del proyecto (hoy `https://spraywall-3sg.pages.dev`, **sin barra final**: con ella el enlace de recuperar contraseña se rompe) y añade a **Redirect URLs** esa dirección con `/**`.
7. Comprueba que funciona y, después, en GitHub **Settings → Pages**, desactiva Pages. La app instalada en los móviles hay que volver a instalarla desde la dirección nueva.

## Notas

- Si cambia el nombre del repositorio, cambia `VITE_BASE` en `.github/workflows/deploy.yml`, el `Site URL` y las `Redirect URLs`.
- `dist/404.html` es una copia de `index.html`, para que las rutas de la app funcionen al abrirlas directamente en Pages.
- Los `.wasm` de onnxruntime no se publican: la app los carga desde el CDN de jsDelivr, con la versión fijada en `ORT_VERSION`.
