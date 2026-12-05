-- Prevent duplicate active connections for the same user/institution/provider.
create unique index if not exists idx_conexiones_bancarias_activas_unicas
  on public.conexiones_bancarias(usuario_id, institucion_id, proveedor)
  where estado = 'activa';
