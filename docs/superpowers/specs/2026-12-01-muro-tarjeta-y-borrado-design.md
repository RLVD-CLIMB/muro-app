# Pantalla principal con tarjeta, y borrado de bloques

Estado: pantalla aprobada sobre maqueta el 2026-12-01; borrado confirmado; programado; falta aplicar las migraciones y probar en el móvil.

## Para qué
Que el muro tenga el mayor protagonismo, con las opciones a mano, y que cada uno gestione solo sus bloques.

## Pantalla principal
- El muro llega arriba del todo: sin barra superior. Pestañas: Bloques, Crear, Perfil (entrar se hace desde Perfil).
- Tarjeta inferior cerrada: ‹ nombre · grado ›, estrellas y repeticiones, Detalle, ¡Hecho!, Guardar. El muro encoge para que ninguna presa quede debajo.
- Arrastrando hacia arriba (o tocando el asa): Filtros, Aleatorio, Lista. Filtros crece lo justo; Lista sube hasta arriba, con las carpetas.
- Aleatorio baraja los bloques filtrados, sin repetir hasta acabarlos, y cierra la tarjeta.
- Filtros: **Pared** (la actual por defecto; se pueden marcar varias), grado, estrellas, repeticiones mínimas, hechos, pies y manos.
- Viendo una pared anterior: etiqueta «nombre ✕» sobre el muro para volver; sus bloques son de solo consulta.
- Desaparecen «Paredes Anteriores» y las pantallas `/paredes`.

## Borrado
- Cada usuario borra sus bloques (publicados o borradores, de cualquier pared). El administrador borra cualquiera.
- Si otros lo han repetido, se avisa de cuántas repeticiones se pierden.
- Lo hace cumplir la base: `delete_problem` admite al autor además del administrador.

## Crecimiento
Supabase devuelve como máximo 1.000 filas por consulta: los bloques, las ascensiones y las presas se leen por páginas.

## Fuera
Cola compartida, intentos, borrado automático de paredes antiguas. Para una fase posterior: que el sistema proponga bloques nuevos de un grado.
