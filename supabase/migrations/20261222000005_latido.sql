-- "Latido": GitHub llama a esta función cada 2 días para que Supabase (plan gratis) no pause el
-- proyecto por 7 días sin uso. Solo anota la fecha del último toque; no lee ni entrega datos.
create or replace function public.latido()
returns timestamptz language plpgsql security definer set search_path = '' as $$
begin
  insert into interno.ajustes (clave, valor) values ('ultimo_latido', now()::text)
    on conflict (clave) do update set valor = excluded.valor;
  return now();
end $$;

revoke all on function public.latido() from public, authenticated;
grant execute on function public.latido() to anon;
