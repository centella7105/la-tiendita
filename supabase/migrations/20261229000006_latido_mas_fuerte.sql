-- Supabase avisó (2026-12-29) que pausaría el proyecto aunque el latido corría cada 2 días.
-- Su guía oficial dice que "unas pocas consultas al día" suelen bastar. Ahora el latido corre
-- 4 veces al día y, además de anotar la fecha, lee las tablas reales de la tienda (como haría la app).
-- No entrega ningún dato: solo responde la fecha del toque.
create or replace function public.latido()
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare n bigint;
begin
  select (select count(*) from public.pedidos) + (select count(*) from public.clientes)
       + (select count(*) from public.productos) + (select count(*) from public.abonos)
    into n;
  insert into interno.ajustes (clave, valor) values ('ultimo_latido', now()::text)
    on conflict (clave) do update set valor = excluded.valor;
  insert into interno.ajustes (clave, valor) values ('latidos', '1')
    on conflict (clave) do update set valor = (interno.ajustes.valor::bigint + 1)::text;
  return now();
end $$;

revoke all on function public.latido() from public, authenticated;
grant execute on function public.latido() to anon;
