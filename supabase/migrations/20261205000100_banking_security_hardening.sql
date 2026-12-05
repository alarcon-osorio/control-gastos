-- Banking simulator hardening: consent idempotency and per-user rate limiting.
create unique index if not exists idx_consentimientos_bancarios_version_unica
  on public.consentimientos_bancarios(conexion_id, version_politica);

create table if not exists public.banking_sync_rate_limits (
  id bigint generated always as identity primary key,
  usuario_id uuid not null references auth.users(id) on delete cascade,
  solicitado_en timestamptz not null default now()
);
create index if not exists idx_banking_sync_rate_limits_user_time
  on public.banking_sync_rate_limits(usuario_id, solicitado_en desc);
alter table public.banking_sync_rate_limits enable row level security;

create or replace function public.registrar_intento_banking(p_usuario_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_usuario_id is null then
    return false;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_usuario_id::text, 0));
  select count(*) into v_count
  from public.banking_sync_rate_limits
  where usuario_id = p_usuario_id
    and solicitado_en > now() - interval '1 minute';
  if v_count >= 5 then
    return false;
  end if;
  insert into public.banking_sync_rate_limits(usuario_id) values (p_usuario_id);
  return true;
end;
$$;

revoke all on function public.registrar_intento_banking(uuid) from public, anon, authenticated;
grant execute on function public.registrar_intento_banking(uuid) to service_role;
revoke all on public.banking_sync_rate_limits from anon, authenticated;
