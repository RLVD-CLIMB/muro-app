-- El admin pone una contraseña provisional a un usuario, que tiene que cambiarla al entrar.

alter table public.profiles add column must_change_password boolean not null default false;

create function public.reset_password(u uuid, new_password text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  target public.profiles;
begin
  if not private.is_admin() then
    raise exception 'Solo el admin puede restablecer contraseñas' using errcode = '42501';
  end if;
  select * into target from public.profiles p where p.id = u;
  if not found then
    raise exception 'Ese usuario no existe';
  end if;
  if target.is_generic then
    raise exception 'Un usuario genérico no tiene cuenta';
  end if;
  if u = auth.uid() then
    raise exception 'La tuya se cambia desde tu perfil';
  end if;
  -- Si no, un admin podría entrar como el principal u otro admin
  if target.is_owner or (target.is_admin
     and not exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_owner)) then
    raise exception 'No puedes restablecer la contraseña de un administrador';
  end if;
  if char_length(coalesce(new_password, '')) < 8 or char_length(new_password) > 72 then
    raise exception 'La contraseña debe tener entre 8 y 72 caracteres';
  end if;

  perform set_config('muro.password_reset', 'on', true);
  -- Coste 10, el mismo que usa Supabase: con otro la volvería a cifrar al entrar
  update auth.users set encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf', 10)),
    updated_at = now()
  where id = u;
  if not found then
    raise exception 'Ese usuario no existe';
  end if;
  perform set_config('muro.password_reset', '', true);
  -- Fuera las sesiones abiertas con la contraseña anterior
  delete from auth.sessions where user_id = u;
  update public.profiles set must_change_password = true where id = u;
end $$;
revoke all on function public.reset_password(uuid, text) from public, anon;
grant execute on function public.reset_password(uuid, text) to authenticated;

-- En cuanto la contraseña cambia por otra vía, deja de ser obligatorio cambiarla
create function private.password_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.encrypted_password is distinct from old.encrypted_password
     and coalesce(current_setting('muro.password_reset', true), '') <> 'on' then
    update public.profiles set must_change_password = false where id = new.id and must_change_password;
  end if;
  return new;
end $$;
revoke all on function private.password_changed() from public, anon, authenticated;
create trigger on_auth_password_changed after update of encrypted_password on auth.users
for each row execute function private.password_changed();
