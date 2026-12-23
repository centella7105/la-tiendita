-- Ajustes pedidos por el revisor de seguridad y rendimiento de Supabase.

-- pg_net va en su propio esquema, no en "public".
drop extension if exists pg_net;
create extension pg_net with schema extensions;

-- Las funciones de entrada solo las usa quien NO tiene sesión.
revoke execute on function public.entrar(text, text) from authenticated;
revoke execute on function public.pedir_recuperacion(text) from authenticated;

-- Índices para las llaves que apuntan a otras tablas.
create index on public.clientes (creado_por);
create index on public.pedidos (creado_por);
create index on public.pedido_items (producto_id);
create index on public.abonos (creado_por);
