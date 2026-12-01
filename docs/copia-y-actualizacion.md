# Copia de seguridad y cambios de base de datos

El plan gratuito de Supabase no hace copias. Hazla antes de aplicar cambios y de vez en cuando.

## Copia

    python3 scripts/copia_seguridad.py

Guarda en `~/Spraywall-copias/<fecha>/` las tablas, las cuentas y las fotos del muro. Solo lee.
Contiene correos y contraseñas cifradas: no la compartas, y no la dejes dentro del proyecto,
porque los servidores de desarrollo sirven esa carpeta a quien esté en la misma red.

Restaurar no es automático: los datos están en ficheros JSON, uno por tabla.

## Aplicar los cambios

    npx supabase db push --remote --dry-run    # qué se va a aplicar
    npm run db:push                            # aplica sin volver a preguntar

Después:

    npm run test:db
    npm run db:types
    npx supabase db advisors --remote

La web publicada hasta ahora sigue funcionando con la base ya cambiada. La nueva versión de la
web no debe publicarse antes de aplicar los cambios.

## Aplicados el 2026-12-01

| Migración | Qué hace |
|---|---|
| `20261205100000_borrar_propios` | Cada uno borra sus bloques |
| `20261206100000_carpetas` | Favoritos y carpetas |
| `20261207100000_eliminar_usuarios` | Usuarios genéricos, permisos y borrado de cuentas |
| `20261208100000_contrasenas` | Contraseña provisional |
| `20261209100000_comunidad` | Ocultarse del ranking y retos |

## Prueba con cuentas reales (usa una cuenta de pruebas)

1. Entrar con tu cuenta: ves Administración, Usuarios y «Administrador principal».
2. Con la cuenta de pruebas: crear un bloque, guardarlo en Favoritos, apuntar una ascensión y borrarlo.
3. Restablecerle la contraseña, entrar con la provisional y comprobar que obliga a cambiarla.
4. Crear un usuario genérico y borrar la cuenta de pruebas pasándole sus bloques.
