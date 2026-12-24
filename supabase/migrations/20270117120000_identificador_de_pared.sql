-- El identificador de una pared decide qué fotos son suyas (private.manages_photo), así que no lo elige quien la crea:
-- lo pone la base, y no se cambia después. Si no, se podrían reclamar las fotos que dejó una pared borrada de otro.
-- Única diferencia con la función de 20270115100000: los dos «if» sobre new.id.
create or replace function public.guard_wall_versions()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'DELETE' then
    if coalesce(current_setting('muro.admin_delete', true), '') = 'on' then
      if private.manages_site(old.site_id) then
        return old;
      end if;
    end if;
    if old.published_at is not null then
      raise exception 'Una versión publicada no se puede borrar';
    end if;
    return old;
  end if;
  if tg_op = 'UPDATE' and new.id is distinct from old.id then
    raise exception 'El identificador de una pared no se cambia';
  end if;
  if tg_op = 'INSERT' and auth.uid() is not null and not private.is_admin() then
    new.id := gen_random_uuid();
  end if;
  if coalesce(current_setting('muro.publishing', true), '') <> 'on' then
    if tg_op = 'INSERT' and (new.is_active or new.published_at is not null) then
      raise exception 'Una versión nueva empieza como borrador; publícala con publish_version()';
    end if;
    if tg_op = 'UPDATE' and (new.is_active is distinct from old.is_active
                             or new.published_at is distinct from old.published_at) then
      raise exception 'Activar una versión solo se hace publicándola';
    end if;
  end if;
  return new;
end $function$;
