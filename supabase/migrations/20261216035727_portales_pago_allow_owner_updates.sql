-- Permite que cada usuario autenticado edite únicamente sus propios portales.
-- UPDATE requiere tanto permiso SQL como política RLS de propiedad.
drop policy if exists "portales_pago update propio" on public.portales_pago;

create policy "portales_pago update propio"
  on public.portales_pago
  for update
  to authenticated
  using ((select auth.uid()) = usuario_id)
  with check ((select auth.uid()) = usuario_id);

grant update on public.portales_pago to authenticated;
revoke update on public.portales_pago from anon, public;
