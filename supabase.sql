-- ====================================================================
--  PEDIDOS DE LA LANDING N7  →  SUPABASE
--  Cópialo COMPLETO y pégalo en Supabase > SQL Editor > Run.
--  Se puede correr varias veces sin dañar nada.
-- ====================================================================

-- 1. La tabla donde caen los pedidos -----------------------------------
create table if not exists public.pedidos (
  id            text primary key,                          -- N7-XXXXXX, lo pone la página
  creado        timestamptz not null default now(),
  nombre        text not null,
  celular       text not null,
  departamento  text,
  ciudad        text not null,
  direccion     text not null,
  detalle       text,
  cantidad      integer not null,
  total         integer not null,
  estado        text not null default 'Por confirmar',     -- lo cambias tú a mano
  notas         text                                       -- para tus apuntes
);

-- 2. Que no entre basura: la base revisa cada pedido --------------------
--    (si ya existen, no pasa nada: el bloque los ignora)
do $$
begin
  alter table public.pedidos add constraint pedidos_nombre_ok
    check (char_length(nombre) between 3 and 80);
  exception when duplicate_object then null;
end $$;
do $$
begin
  alter table public.pedidos add constraint pedidos_celular_ok
    check (celular ~ '^3[0-9]{9}$');                       -- celular colombiano
  exception when duplicate_object then null;
end $$;
do $$
begin
  alter table public.pedidos add constraint pedidos_ciudad_ok
    check (char_length(ciudad) between 2 and 60);
  exception when duplicate_object then null;
end $$;
do $$
begin
  alter table public.pedidos add constraint pedidos_direccion_ok
    check (char_length(direccion) between 4 and 200);
  exception when duplicate_object then null;
end $$;
do $$
begin
  alter table public.pedidos add constraint pedidos_detalle_ok
    check (detalle is null or char_length(detalle) <= 200);
  exception when duplicate_object then null;
end $$;
do $$
begin
  alter table public.pedidos add constraint pedidos_cantidad_ok
    check (cantidad between 1 and 20);
  exception when duplicate_object then null;
end $$;
do $$
begin
  alter table public.pedidos add constraint pedidos_total_ok
    check (total between 1000 and 100000000);
  exception when duplicate_object then null;
end $$;

-- Los más nuevos de primeras cuando mires la tabla
create index if not exists pedidos_creado_idx on public.pedidos (creado desc);

-- 3. EL CANDADO. Esto es lo importante ---------------------------------
--    Con esto, la llave publicable que va en la página SOLO puede
--    crear pedidos. No puede leerlos, ni cambiarlos, ni borrarlos.
alter table public.pedidos enable row level security;

drop policy if exists "la pagina solo puede crear pedidos" on public.pedidos;
create policy "la pagina solo puede crear pedidos"
  on public.pedidos
  for insert
  to anon
  with check (true);

-- Y por si acaso, le quitamos de raíz todo permiso que no sea insertar.
revoke all on public.pedidos from anon, authenticated;
grant insert (id, nombre, celular, departamento, ciudad, direccion, detalle, cantidad, total)
  on public.pedidos to anon;

-- Tú sí ves todo: entras con tu cuenta a supabase.com > Table Editor > pedidos.
-- ====================================================================
