-- Recuperar nombre y clave por correo, sin que nadie vea el correo interno (secreto) de cada cuenta.
-- La persona escribe su nombre de usuario o su correo real; la base pide a Supabase que envíe
-- el correo de recuperación. Siempre responde lo mismo, para no revelar si el nombre o correo existe.

create extension if not exists pg_net;

-- Correo real de cada persona (solo lo ve la base, nunca la app).
create table interno.recuperacion (
  usuario_id  uuid primary key references public.usuarios (id) on delete cascade,
  correo_real text not null unique check (correo_real = lower(trim(correo_real)))
);

-- Datos para llamar a Supabase desde la base (la clave pública no es secreta).
create table interno.ajustes (
  clave text primary key,
  valor text not null
);

create or replace function public.pedir_recuperacion(p_texto text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_texto  text := lower(trim(coalesce(p_texto, '')));
  v_ip     text := trim(split_part(coalesce(
                     current_setting('request.headers', true)::json ->> 'x-forwarded-for', 'sin-ip'), ',', 1));
  v_correo text;
  v_url    text;
  v_llave  text;
begin
  -- Máximo 5 pedidos por hora desde una misma conexión.
  if exists (select 1 from public.bloqueos where clave = 'recup-ip:' || v_ip and bloqueado_hasta > now()) then
    return jsonb_build_object('ok', false, 'motivo', 'espera');
  end if;
  perform public.registrar_fallo('recup-ip:' || v_ip, 6, interval '1 hour');

  select a.email into v_correo
    from public.usuarios u
    join auth.users a on a.id = u.id
    left join interno.recuperacion r on r.usuario_id = u.id
    where u.nombre = v_texto or r.correo_real = v_texto;

  if v_correo is not null then
    select valor into v_url   from interno.ajustes where clave = 'url';
    select valor into v_llave from interno.ajustes where clave = 'llave_publica';
    perform net.http_post(
      url     := v_url || '/auth/v1/recover',
      body    := jsonb_build_object('email', v_correo),
      headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', v_llave)
    );
    insert into public.auditoria (tabla, accion, registro_id, despues, usuario)
    values ('entrada', 'cambiar', 'recuperacion', jsonb_build_object('pedido', true), null);
  end if;

  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.pedir_recuperacion(text) from public;
grant execute on function public.pedir_recuperacion(text) to anon, authenticated;
