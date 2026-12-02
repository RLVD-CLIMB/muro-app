-- La política del administrador cubría también la lectura y se sumaba a la de los miembros
-- (dos políticas para el mismo permiso). Se separa en escribir, cambiar y borrar.

drop policy badge_defs_admin on public.badge_defs;

create policy badge_defs_crear on public.badge_defs for insert to authenticated with check (private.is_admin());
create policy badge_defs_cambiar on public.badge_defs for update to authenticated
  using (private.is_admin()) with check (private.is_admin());
create policy badge_defs_borrar on public.badge_defs for delete to authenticated using (private.is_admin());
