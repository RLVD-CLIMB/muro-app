-- Una ascensión se apunta o se borra, no se cambia. Las reglas de pared privada y de la Básica solo miran al apuntar:
-- cambiando el bloque de una ya apuntada se colaba en una pared que esa persona no puede ver.
drop policy "cada uno gestiona sus ascensiones (cambio)" on public.ascents;
revoke update on public.ascents from authenticated;
