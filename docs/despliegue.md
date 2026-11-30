# Despliegue

La app se publica en GitHub Pages, en `https://rlvd-climb.github.io/muro-app/`. Los workflows están en `.github/workflows/`.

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

Si además se quiere el email de recuperar contraseña, hay que tener configurado el SMTP propio y poner `VITE_PASSWORD_RESET_ENABLED=true` en el entorno de construcción. Por defecto está desactivado.

## 4. Primer despliegue

1. En la pestaña **Actions** del repositorio, elige **Desplegar en GitHub Pages**.
2. **Run workflow**, rama `main`.
3. Cuando termine, la app está en `https://rlvd-climb.github.io/muro-app/`.

## 5. Comprobar el keepalive

En **Actions → Mantener Supabase activo → Run workflow**. Tiene que quedar en verde. Las ejecuciones programadas solo se lanzan desde la rama por defecto.

## Notas

- Si cambia el nombre del repositorio, cambia `VITE_BASE` en `.github/workflows/deploy.yml`, el `Site URL` y las `Redirect URLs`.
- `dist/404.html` es una copia de `index.html`, para que las rutas de la app funcionen al abrirlas directamente en Pages.
- Los `.wasm` de onnxruntime no se publican: la app los carga desde el CDN de jsDelivr, con la versión fijada en `ORT_VERSION`.
