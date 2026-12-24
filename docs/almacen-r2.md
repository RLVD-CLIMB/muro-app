# Fotos y vídeos del chat en Cloudflare R2

**Estado (2026-12-24):** pasos 1 a 3 hechos en los dos almacenes (comprobado desde fuera: cada uno solo admite su dirección, no deja borrar desde la web y sin llave no enseña nada). Faltan la llave (4), los secretos (5) y publicar (6).

Lo hace una vez el dueño del proyecto. Las llaves van directas de Cloudflare a Supabase: **ni en el repositorio, ni en un chat, ni en una captura**.

Hay dos almacenes con los mismos pasos: `spraywall-chat-pruebas` (para la versión de pruebas) y `spraywall-chat` (el de verdad).

## 1. Activar R2
En [Cloudflare](https://dash.cloudflare.com/?to=/:account/r2/overview): **Storage & databases → R2 → Overview** y completar el alta. Pide tarjeta.

Gratis cada mes: 10 GB guardados, 1 millón de subidas y 10 millones de vistas; descargar no se cobra. La app se para sola en 8 GB. Lo que pase de 10 GB cuesta 0,0185 $ por GB y mes ([precios](https://developers.cloudflare.com/r2/pricing/)).

**Aviso de gasto:** **Manage Account → Billing → Billable Usage**, crear un aviso de 1 $. Avisa por correo; no corta el servicio.

## 2. Crear el almacén
**R2 → Create bucket**
- Nombre: `spraywall-chat-pruebas` (después, `spraywall-chat`).
- Location: **Specify jurisdiction → European Union**. No se puede cambiar después.
- No activar el acceso público (ni «Public Development URL» ni dominio propio).

## 3. Reglas del almacén
Dentro del almacén, **Settings**:

**Object Lifecycle Rules → Add rule**
- Nombre: `videos-60-dias`
- Prefijo: `v60/` (con la barra; sin prefijo borraría también las fotos y lo guardado)
- Acción: borrar los archivos a los **60** días.

**CORS Policy → Add CORS policy → JSON**

En `spraywall-chat`:
```json
[{ "AllowedOrigins": ["https://spraywall-3sg.pages.dev"], "AllowedMethods": ["GET", "PUT"], "AllowedHeaders": ["content-type"], "MaxAgeSeconds": 3600 }]
```
En `spraywall-chat-pruebas`:
```json
[{ "AllowedOrigins": ["https://rediseno.spraywall-3sg.pages.dev", "http://localhost:5280"], "AllowedMethods": ["GET", "PUT"], "AllowedHeaders": ["content-type"], "MaxAgeSeconds": 3600 }]
```

## 4. La llave
**R2 → Overview → Account Details → Manage API Tokens → Create Account API token**
- Permiso: **Object Read & Write**.
- Solo para ese almacén (**Apply to specific buckets only**).
- Sin caducidad.

La clave secreta solo se enseña una vez: dejar esa pestaña abierta hasta terminar el paso 5.

## 5. Guardarla en Supabase
En el proyecto que toca (el de pruebas para `spraywall-chat-pruebas`, el de verdad para `spraywall-chat`): **Edge Functions → Secrets**, y añadir tres:

| Nombre | Qué se pega |
|---|---|
| `R2_URL` | La dirección «S3 API» del almacén (en **Settings**), con esta forma: `https://<número de cuenta>.eu.r2.cloudflarestorage.com/spraywall-chat`. No vale la de **Overview → Account Details**: a esa le falta `.eu.` |
| `R2_KEY_ID` | «Access Key ID» |
| `R2_SECRET` | «Secret Access Key» |

## 6. Publicar (con permiso)
1. Migración `…_chat_archivos.sql`.
2. `npx supabase functions deploy archivos`.
3. En GitHub, **Settings → Secrets and variables → Actions → Variables**: `VITE_R2_ORIGIN`, la dirección de `R2_URL` hasta `.com`. Sin ella el navegador bloquea las subidas.
4. Publicar la app.

## Si algo falla
- **Se sube y da error de origen (CORS):** la dirección de la app no está en la regla, o lleva barra final.
- **`SignatureDoesNotMatch`:** la llave es de otro almacén o falta `.eu.` en `R2_URL`.
- **Cambiar la llave:** crear otra, cambiarla en Supabase y borrar la vieja después.
