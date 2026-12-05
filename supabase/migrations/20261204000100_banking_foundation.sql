-- Control de Gastos - Banking foundation
-- Additive migration: existing perfiles, gastos, parametros and policies are untouched.
-- Amounts are positive; direction determines inflow/outflow.

create table if not exists public.instituciones_financieras (
  id text primary key,
  nombre text not null,
  codigo text not null unique,
  logo_url text,
  habilitada boolean not null default true,
  entorno text not null default 'simulador'
    check (entorno in ('simulador', 'sandbox', 'produccion')),
  creado_en timestamptz not null default now()
);

create table if not exists public.conexiones_bancarias (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references auth.users(id) on delete cascade,
  institucion_id text not null references public.instituciones_financieras(id),
  proveedor text not null,
  tipo_conexion text not null default 'simulador'
    check (tipo_conexion in ('simulador', 'open_finance', 'api_directa')),
  estado text not null default 'activa'
    check (estado in ('pendiente', 'activa', 'requiere_atencion', 'revocada', 'error')),
  consentimiento_otorgado_en timestamptz,
  revocado_en timestamptz,
  ultima_sincronizacion timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create index if not exists idx_conexiones_bancarias_usuario
  on public.conexiones_bancarias(usuario_id, creado_en desc);

create table if not exists public.cuentas_bancarias (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references auth.users(id) on delete cascade,
  conexion_id uuid not null references public.conexiones_bancarias(id) on delete cascade,
  external_id text not null,
  nombre text not null,
  tipo_cuenta text not null default 'billetera',
  moneda text not null default 'COP',
  saldo numeric(18,2),
  activa boolean not null default true,
  creado_en timestamptz not null default now(),
  unique (conexion_id, external_id),
  unique (id, usuario_id)
);

create index if not exists idx_cuentas_bancarias_usuario
  on public.cuentas_bancarias(usuario_id);

create table if not exists public.movimientos_bancarios (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references auth.users(id) on delete cascade,
  cuenta_id uuid not null,
  proveedor text not null,
  external_id text not null,
  monto numeric(18,2) not null check (monto >= 0),
  moneda text not null default 'COP',
  direccion text not null check (direccion in ('debito', 'credito')),
  tipo_movimiento text not null default 'compra',
  descripcion text not null default '',
  fecha_transaccion timestamptz not null,
  estado text not null default 'completado'
    check (estado in ('pendiente', 'completado', 'anulado')),
  estado_conciliacion text not null default 'pendiente'
    check (estado_conciliacion in ('pendiente', 'convertido', 'ignorado')),
  gasto_id bigint references public.gastos(id) on delete set null,
  es_transferencia_propia boolean not null default false,
  raw_payload jsonb not null default '{}'::jsonb,
  creado_en timestamptz not null default now(),
  foreign key (cuenta_id, usuario_id)
    references public.cuentas_bancarias(id, usuario_id) on delete cascade,
  unique (cuenta_id, proveedor, external_id)
);

create index if not exists idx_movimientos_bancarios_usuario_fecha
  on public.movimientos_bancarios(usuario_id, fecha_transaccion desc);
create index if not exists idx_movimientos_bancarios_pendientes
  on public.movimientos_bancarios(usuario_id, estado_conciliacion)
  where estado_conciliacion = 'pendiente';

create table if not exists public.consentimientos_bancarios (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references auth.users(id) on delete cascade,
  conexion_id uuid not null references public.conexiones_bancarias(id) on delete cascade,
  version_politica text not null,
  alcances text[] not null default array['accounts', 'transactions'],
  otorgado_en timestamptz not null default now(),
  revocado_en timestamptz,
  canal text not null default 'app',
  creado_en timestamptz not null default now()
);

create table if not exists public.registros_sincronizacion (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references auth.users(id) on delete cascade,
  conexion_id uuid not null references public.conexiones_bancarias(id) on delete cascade,
  estado text not null check (estado in ('iniciado', 'exitoso', 'parcial', 'error')),
  iniciada_en timestamptz not null default now(),
  finalizada_en timestamptz,
  movimientos_recibidos integer not null default 0,
  movimientos_nuevos integer not null default 0,
  codigo_error text,
  detalle_error text
);

create index if not exists idx_registros_sincronizacion_usuario
  on public.registros_sincronizacion(usuario_id, iniciada_en desc);

-- Clients can read only their own banking data. Writes go through Edge Functions.
alter table public.instituciones_financieras enable row level security;
alter table public.conexiones_bancarias enable row level security;
alter table public.cuentas_bancarias enable row level security;
alter table public.movimientos_bancarios enable row level security;
alter table public.consentimientos_bancarios enable row level security;
alter table public.registros_sincronizacion enable row level security;

drop policy if exists "instituciones financieras lectura" on public.instituciones_financieras;
create policy "instituciones financieras lectura"
  on public.instituciones_financieras for select to authenticated
  using (habilitada = true);

drop policy if exists "conexiones bancarias lectura propia" on public.conexiones_bancarias;
create policy "conexiones bancarias lectura propia"
  on public.conexiones_bancarias for select to authenticated
  using (auth.uid() = usuario_id);

drop policy if exists "cuentas bancarias lectura propia" on public.cuentas_bancarias;
create policy "cuentas bancarias lectura propia"
  on public.cuentas_bancarias for select to authenticated
  using (auth.uid() = usuario_id);

drop policy if exists "movimientos bancarios lectura propia" on public.movimientos_bancarios;
create policy "movimientos bancarios lectura propia"
  on public.movimientos_bancarios for select to authenticated
  using (auth.uid() = usuario_id);

drop policy if exists "consentimientos bancarios lectura propia" on public.consentimientos_bancarios;
create policy "consentimientos bancarios lectura propia"
  on public.consentimientos_bancarios for select to authenticated
  using (auth.uid() = usuario_id);

drop policy if exists "registros sincronizacion lectura propia" on public.registros_sincronizacion;
create policy "registros sincronizacion lectura propia"
  on public.registros_sincronizacion for select to authenticated
  using (auth.uid() = usuario_id);

insert into public.instituciones_financieras (id, nombre, codigo, habilitada, entorno)
values
  ('nequi-demo', 'Nequi (demostración)', 'NEQUI_DEMO', true, 'simulador'),
  ('bancolombia-demo', 'Bancolombia (demostración)', 'BANCOLOMBIA_DEMO', true, 'simulador'),
  ('davivienda-demo', 'Davivienda (demostración)', 'DAVIVIENDA_DEMO', true, 'simulador'),
  ('nu-demo', 'Nu (demostración)', 'NU_DEMO', true, 'simulador')
on conflict (id) do update
set nombre = excluded.nombre,
    codigo = excluded.codigo,
    habilitada = excluded.habilitada,
    entorno = excluded.entorno;

comment on table public.movimientos_bancarios is
  'Movimientos importados o simulados. No son gastos hasta que se concilien explícitamente.';
comment on column public.movimientos_bancarios.raw_payload is
  'Payload normalizado del proveedor; no almacenar credenciales, tokens ni datos de autenticación.';
