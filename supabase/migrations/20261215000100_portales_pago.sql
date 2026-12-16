create table if not exists public.portales_pago (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references auth.users(id) on delete cascade,
  nombre text not null check (char_length(trim(nombre)) between 1 and 80),
  url text not null check (url ~* '^https://'),
  creado_en timestamptz not null default now()
);

create index if not exists idx_portales_pago_usuario
  on public.portales_pago (usuario_id, creado_en);

alter table public.portales_pago enable row level security;

drop policy if exists "portales_pago select propio" on public.portales_pago;
create policy "portales_pago select propio"
  on public.portales_pago for select
  using (auth.uid() = usuario_id);

drop policy if exists "portales_pago insert propio" on public.portales_pago;
create policy "portales_pago insert propio"
  on public.portales_pago for insert
  with check (auth.uid() = usuario_id);

drop policy if exists "portales_pago delete propio" on public.portales_pago;
create policy "portales_pago delete propio"
  on public.portales_pago for delete
  using (auth.uid() = usuario_id);

grant select, insert, delete on public.portales_pago to authenticated;
