create table if not exists public.capturas_sms (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references auth.users(id) on delete cascade,
  mensaje_original text not null,
  huella text not null,
  entidad text not null default 'Desconocida',
  monto numeric null check (monto is null or monto > 0),
  tipo_movimiento text not null default 'desconocido'
    check (tipo_movimiento in ('egreso', 'ingreso', 'desconocido')),
  descripcion text not null default '',
  fecha_transaccion date null,
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'aceptado', 'descartado')),
  gasto_id bigint null references public.gastos(id) on delete set null,
  creado_en timestamptz not null default now(),
  constraint capturas_sms_usuario_huella_unique unique (usuario_id, huella)
);

create index if not exists idx_capturas_sms_usuario_estado_fecha
  on public.capturas_sms (usuario_id, estado, creado_en desc);

alter table public.capturas_sms enable row level security;

drop policy if exists "capturas_sms select propio" on public.capturas_sms;
create policy "capturas_sms select propio"
  on public.capturas_sms for select
  using (auth.uid() = usuario_id);

drop policy if exists "capturas_sms insert propio" on public.capturas_sms;
create policy "capturas_sms insert propio"
  on public.capturas_sms for insert
  with check (auth.uid() = usuario_id);

drop policy if exists "capturas_sms update propio" on public.capturas_sms;
create policy "capturas_sms update propio"
  on public.capturas_sms for update
  using (auth.uid() = usuario_id)
  with check (auth.uid() = usuario_id);

drop policy if exists "capturas_sms delete propio" on public.capturas_sms;
create policy "capturas_sms delete propio"
  on public.capturas_sms for delete
  using (auth.uid() = usuario_id);
