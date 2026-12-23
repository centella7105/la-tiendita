-- La Tiendita: base de datos inicial (2026-12-15).
-- Seguridad igual que Conteo de Pasajeros: reglas en TODAS las tablas, nada abierto a visitantes sin sesión,
-- auditoría de cada cambio y bloqueo por intentos fallidos al entrar.
-- Montos en pesos chilenos enteros (sin decimales).

create extension if not exists pgcrypto with schema extensions;

-- ---------- usuarios de la tienda (solo 2: agape y centella) ----------
create table public.usuarios (
  id             uuid primary key references auth.users (id) on delete cascade,
  nombre         text not null unique check (nombre ~ '^[a-z0-9._-]{3,30}$'),  -- con lo que entra (ej. "centella")
  nombre_visible text not null,                                              -- cómo se muestra (ej. "Danaes")
  cambiar_clave  boolean not null default true,                              -- true = debe poner su propia clave
  creado_en      timestamptz not null default now()
);

-- ¿La persona con sesión es usuaria de la tienda? (security definer: evita vueltas en las reglas)
create or replace function public.es_usuario()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.usuarios where id = auth.uid());
$$;

-- ---------- catálogos ----------
create table public.clientes (
  id             uuid primary key default gen_random_uuid(),  -- el celular puede crear el código sin internet
  nombre         text not null check (length(trim(nombre)) > 0),
  telefono       text,
  notas          text,
  activo         boolean not null default true,
  creado_por     uuid default auth.uid() references auth.users (id) on delete set null,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create table public.productos (
  id             uuid primary key default gen_random_uuid(),
  nombre         text not null check (length(trim(nombre)) > 0),
  precio         integer not null check (precio >= 0),
  activo         boolean not null default true,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create unique index productos_nombre_unico on public.productos (lower(trim(nombre)));

-- ---------- pedidos y abonos ----------
create table public.pedidos (
  id             uuid primary key,                              -- lo crea el celular: enviar dos veces no duplica
  cliente_id     uuid not null references public.clientes (id) on delete restrict,
  fecha          date not null default current_date,
  fecha_pago     date,                                          -- fecha de pago acordada
  notas          text,
  total          integer not null default 0 check (total >= 0), -- se calcula solo con los productos
  creado_por     uuid default auth.uid() references auth.users (id) on delete set null,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index pedidos_cliente on public.pedidos (cliente_id);
create index pedidos_fecha on public.pedidos (fecha);

create table public.pedido_items (
  id          uuid primary key default gen_random_uuid(),
  pedido_id   uuid not null references public.pedidos (id) on delete cascade,
  producto_id uuid references public.productos (id) on delete set null,
  nombre      text not null,                                    -- se guarda el nombre y precio del momento
  cantidad    numeric(10, 2) not null check (cantidad > 0),
  precio_unit integer not null check (precio_unit >= 0),
  subtotal    integer generated always as (round(cantidad * precio_unit)::integer) stored
);
create index pedido_items_pedido on public.pedido_items (pedido_id);

create table public.abonos (
  id         uuid primary key,                                  -- lo crea el celular: enviar dos veces no duplica
  pedido_id  uuid not null references public.pedidos (id) on delete cascade,
  monto      integer not null check (monto > 0),
  fecha      date not null default current_date,
  notas      text,
  creado_por uuid default auth.uid() references auth.users (id) on delete set null,
  creado_en  timestamptz not null default now()
);
create index abonos_pedido on public.abonos (pedido_id);

-- El total del pedido siempre es la suma de sus productos.
create or replace function public.recalcular_total()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_id uuid := coalesce(new.pedido_id, old.pedido_id);
begin
  update public.pedidos
    set total = coalesce((select sum(subtotal) from public.pedido_items where pedido_id = v_id), 0)
    where id = v_id;
  return null;
end $$;
create trigger pedido_items_total after insert or update or delete on public.pedido_items
  for each row execute function public.recalcular_total();

-- Fecha de última modificación.
create or replace function public.marcar_actualizado()
returns trigger language plpgsql set search_path = '' as $$
begin new.actualizado_en := now(); return new; end $$;
create trigger clientes_actualizado before update on public.clientes for each row execute function public.marcar_actualizado();
create trigger productos_actualizado before update on public.productos for each row execute function public.marcar_actualizado();
create trigger pedidos_actualizado before update on public.pedidos for each row execute function public.marcar_actualizado();

-- Estado de cada pedido: pendiente / abonado / pagado.
create view public.pedidos_estado with (security_invoker = true) as
  select p.*,
         coalesce(a.abonado, 0)            as abonado,
         p.total - coalesce(a.abonado, 0)  as saldo,
         case when p.total > 0 and coalesce(a.abonado, 0) >= p.total then 'pagado'
              when coalesce(a.abonado, 0) > 0 then 'abonado'
              else 'pendiente' end          as estado
  from public.pedidos p
  left join (select pedido_id, sum(monto) as abonado from public.abonos group by pedido_id) a on a.pedido_id = p.id;

-- ---------- auditoría: quién creó, cambió o borró qué, y cuándo ----------
create table public.auditoria (
  id          bigint generated always as identity primary key,
  tabla       text not null,
  accion      text not null,           -- crear / cambiar / borrar / bloqueo
  registro_id text,
  antes       jsonb,
  despues     jsonb,
  usuario     uuid default auth.uid(),
  fecha       timestamptz not null default now()
);
create index auditoria_fecha on public.auditoria (fecha desc);

create or replace function public.auditar()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.auditoria (tabla, accion, registro_id, antes, despues)
  values (tg_table_name,
          case tg_op when 'INSERT' then 'crear' when 'UPDATE' then 'cambiar' else 'borrar' end,
          coalesce(new.id, old.id)::text,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null;
end $$;
create trigger auditar_clientes after insert or update or delete on public.clientes for each row execute function public.auditar();
create trigger auditar_productos after insert or update or delete on public.productos for each row execute function public.auditar();
create trigger auditar_pedidos after insert or update or delete on public.pedidos for each row execute function public.auditar();
create trigger auditar_pedido_items after insert or update or delete on public.pedido_items for each row execute function public.auditar();
create trigger auditar_abonos after insert or update or delete on public.abonos for each row execute function public.auditar();
create trigger auditar_usuarios after insert or update or delete on public.usuarios for each row execute function public.auditar();

-- ---------- reglas de seguridad (RLS) ----------
alter table public.usuarios     enable row level security;
alter table public.clientes     enable row level security;
alter table public.productos    enable row level security;
alter table public.pedidos      enable row level security;
alter table public.pedido_items enable row level security;
alter table public.abonos       enable row level security;
alter table public.auditoria    enable row level security;

-- Visitantes sin sesión: nada de nada.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

-- Con sesión y siendo usuaria/o de la tienda: puede trabajar.
grant select, insert, update, delete on public.clientes, public.productos, public.pedidos,
  public.pedido_items, public.abonos to authenticated;
grant select on public.usuarios, public.auditoria, public.pedidos_estado to authenticated;
grant execute on function public.es_usuario() to authenticated;

create policy tienda on public.clientes     for all to authenticated using (public.es_usuario()) with check (public.es_usuario());
create policy tienda on public.productos    for all to authenticated using (public.es_usuario()) with check (public.es_usuario());
create policy tienda on public.pedidos      for all to authenticated using (public.es_usuario()) with check (public.es_usuario());
create policy tienda on public.pedido_items for all to authenticated using (public.es_usuario()) with check (public.es_usuario());
create policy tienda on public.abonos       for all to authenticated using (public.es_usuario()) with check (public.es_usuario());
create policy ver on public.usuarios  for select to authenticated using (public.es_usuario());
create policy ver on public.auditoria for select to authenticated using (public.es_usuario());
-- auditoria y usuarios no se pueden escribir desde la app (solo los disparadores y el administrador).

-- ---------- entrada con nombre y clave + bloqueo por intentos fallidos (como Conteo) ----------
--  * 3 intentos fallidos seguidos de una cuenta -> bloqueada 15 min; cada nuevo bloqueo dura el doble (máx. 24 h).
--  * 10 fallos desde una misma conexión en 15 min -> esa conexión bloqueada 15 min.
--  * Mientras dura el bloqueo ni siquiera se revisa la clave. Cada bloqueo queda en la auditoría.
--  * Solo si la clave es correcta se entrega el correo interno con el que la app abre la sesión;
--    sin ese correo (que es secreto y al azar) no se puede intentar entrar por otro camino.
create table public.bloqueos (
  clave           text primary key,      -- 'cuenta:<nombre>' o 'ip:<dirección>'
  fallos          integer not null default 0,
  primer_fallo    timestamptz,
  bloqueado_hasta timestamptz,
  veces           integer not null default 0,
  actualizado_en  timestamptz not null default now()
);
alter table public.bloqueos enable row level security;
revoke all on public.bloqueos from anon, authenticated;

create or replace function public.registrar_fallo(p_clave text, p_max integer, p_ventana interval)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare v public.bloqueos; v_hasta timestamptz;
begin
  insert into public.bloqueos (clave) values (p_clave) on conflict (clave) do nothing;
  select * into v from public.bloqueos where clave = p_clave for update;
  if v.primer_fallo is null or v.primer_fallo < now() - p_ventana then
    v.fallos := 0; v.primer_fallo := now();
  end if;
  v.fallos := v.fallos + 1;
  if v.fallos >= p_max then
    v.veces := v.veces + 1;
    v_hasta := now() + least(interval '15 minutes' * power(2, v.veces - 1), interval '24 hours');
    update public.bloqueos set fallos = 0, primer_fallo = null, bloqueado_hasta = v_hasta,
      veces = v.veces, actualizado_en = now() where clave = p_clave;
    insert into public.auditoria (tabla, accion, registro_id, despues, usuario)
    values ('entrada', 'bloqueo', p_clave,
            jsonb_build_object('minutos', round(extract(epoch from v_hasta - now()) / 60), 'intentos', p_max), null);
    return v_hasta;
  end if;
  update public.bloqueos set fallos = v.fallos, primer_fallo = v.primer_fallo, actualizado_en = now()
    where clave = p_clave;
  return null;
end $$;

create or replace function public.entrar(p_nombre text, p_clave text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_nombre text := lower(trim(coalesce(p_nombre, '')));
  v_ip     text := trim(split_part(coalesce(
                     current_setting('request.headers', true)::json ->> 'x-forwarded-for', 'sin-ip'), ',', 1));
  v_hasta  timestamptz;
  v_id     uuid;
  v_correo text;
  v_hash   text;
begin
  select max(bloqueado_hasta) into v_hasta from public.bloqueos
    where clave in ('cuenta:' || v_nombre, 'ip:' || v_ip) and bloqueado_hasta > now();
  if v_hasta is not null then
    return jsonb_build_object('ok', false, 'bloqueado_hasta', v_hasta);
  end if;

  select u.id, a.email, a.encrypted_password into v_id, v_correo, v_hash
    from public.usuarios u join auth.users a on a.id = u.id
    where u.nombre = v_nombre;

  if v_id is not null and v_hash is not null and v_hash = extensions.crypt(coalesce(p_clave, ''), v_hash) then
    delete from public.bloqueos where clave = 'cuenta:' || v_nombre;
    return jsonb_build_object('ok', true, 'correo', v_correo);
  end if;

  v_hasta := greatest(public.registrar_fallo('cuenta:' || v_nombre, 3, interval '15 minutes'),
                      public.registrar_fallo('ip:' || v_ip, 10, interval '15 minutes'));
  return jsonb_build_object('ok', false, 'bloqueado_hasta', v_hasta);
end $$;

-- La persona ya puso su propia clave.
create or replace function public.clave_cambiada()
returns void language sql security definer set search_path = '' as $$
  update public.usuarios set cambiar_clave = false where id = auth.uid();
$$;

revoke all on function public.registrar_fallo(text, integer, interval) from public, anon, authenticated;
revoke all on function public.entrar(text, text) from public;
revoke all on function public.clave_cambiada() from public, anon;
revoke all on function public.recalcular_total() from public, anon, authenticated;
revoke all on function public.auditar() from public, anon, authenticated;
grant execute on function public.entrar(text, text) to anon, authenticated;
grant execute on function public.clave_cambiada() to authenticated;
