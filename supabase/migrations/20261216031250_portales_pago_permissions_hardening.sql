-- Endurece el acceso a portales_pago: solo usuarios autenticados.
-- Alineado con la migracion aplicada en Supabase (version 20261216031250).

drop policy if exists "portales_pago select propio" on public.portales_pago;
create policy "portales_pago select propio"
  on public.portales_pago for select
  to authenticated
  using (auth.uid() = usuario_id);

drop policy if exists "portales_pago insert propio" on public.portales_pago;
create policy "portales_pago insert propio"
  on public.portales_pago for insert
  to authenticated
  with check (auth.uid() = usuario_id);

drop policy if exists "portales_pago delete propio" on public.portales_pago;
create policy "portales_pago delete propio"
  on public.portales_pago for delete
  to authenticated
  using (auth.uid() = usuario_id);

revoke all on public.portales_pago from anon, public;
grant select, insert, delete on public.portales_pago to authenticated;
