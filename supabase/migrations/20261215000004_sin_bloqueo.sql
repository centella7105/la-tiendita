-- Decisión del usuario (2026-12-15): la entrada NO se bloquea por claves malas.
-- Se sigue pudiendo intentar; después de 3 fallos seguidos la app sugiere pedir una clave nueva.
-- Cada clave mala tarda 1,5 segundos en responder: a una persona no le molesta, pero a un
-- programa que prueba claves sin parar lo hace muchísimo más lento.

create or replace function public.entrar(p_nombre text, p_clave text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_nombre text := lower(trim(coalesce(p_nombre, '')));
  v_id     uuid;
  v_correo text;
  v_hash   text;
  v_fallos integer;
begin
  select u.id, a.email, a.encrypted_password into v_id, v_correo, v_hash
    from public.usuarios u join auth.users a on a.id = u.id
    where u.nombre = v_nombre;

  if v_id is not null and v_hash is not null and v_hash = extensions.crypt(coalesce(p_clave, ''), v_hash) then
    delete from public.bloqueos where clave = 'cuenta:' || v_nombre;
    return jsonb_build_object('ok', true, 'correo', v_correo);
  end if;

  perform pg_sleep(1.5);
  insert into public.bloqueos (clave, fallos, primer_fallo) values ('cuenta:' || v_nombre, 1, now())
    on conflict (clave) do update set fallos = public.bloqueos.fallos + 1, actualizado_en = now()
    returning fallos into v_fallos;
  return jsonb_build_object('ok', false, 'fallos', v_fallos);
end $$;

revoke all on function public.entrar(text, text) from public, authenticated;
grant execute on function public.entrar(text, text) to anon;

-- Quitar los bloqueos de entrada que pudieran quedar (los de recuperación por correo se mantienen).
delete from public.bloqueos where clave like 'cuenta:%' or clave like 'ip:%';
