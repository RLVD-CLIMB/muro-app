-- Restablecer una contraseña a mano queda solo para el administrador principal: con ella
-- se puede entrar en la cuenta de otro. Para todos los demás está «¿Olvidaste tu contraseña?» por email.
-- La contraseña provisional cumple la misma regla que la app (src/auth/password.ts):
-- 8 caracteres o más, con minúscula, mayúscula, número y símbolo.

create or replace function public.reset_password(u uuid, new_password text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  target public.profiles;
begin
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_owner) then
    raise exception 'Solo el administrador principal puede restablecer contraseñas' using errcode = '42501';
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
  if char_length(coalesce(new_password, '')) < 8 or char_length(new_password) > 72
     or new_password !~ '[a-z]' or new_password !~ '[A-Z]' or new_password !~ '[0-9]'
     or new_password !~ '[]!@#$%^&*()_+=[{};'':"|<>?,./`~\\-]' then
    raise exception 'La contraseña necesita 8 caracteres o más, con mayúscula, minúscula, número y símbolo';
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
