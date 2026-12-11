create or replace function public.aceptar_captura_sms(
  p_captura_id uuid,
  p_categoria text,
  p_metodo_pago text,
  p_fecha date
)
returns bigint
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_captura public.capturas_sms%rowtype;
  v_gasto_id bigint;
begin
  select *
    into v_captura
    from public.capturas_sms
   where id = p_captura_id
     and usuario_id = auth.uid()
     and estado = 'pendiente'
     and tipo_movimiento = 'egreso'
     and monto is not null
   for update;

  if not found then
    raise exception 'La captura no existe, ya fue procesada o no corresponde a un gasto válido.';
  end if;

  insert into public.gastos (
    usuario_id, monto, categoria, metodo_pago, fecha, descripcion, moneda
  ) values (
    auth.uid(),
    v_captura.monto,
    coalesce(nullif(trim(p_categoria), ''), 'Otros'),
    coalesce(nullif(trim(p_metodo_pago), ''), 'Por definir'),
    p_fecha,
    coalesce(nullif(trim(v_captura.descripcion), ''), v_captura.entidad),
    'COP'
  )
  returning id into v_gasto_id;

  update public.capturas_sms
     set estado = 'aceptado',
         gasto_id = v_gasto_id
   where id = p_captura_id
     and usuario_id = auth.uid();

  return v_gasto_id;
end;
$$;

revoke all on function public.aceptar_captura_sms(uuid, text, text, date) from public;
grant execute on function public.aceptar_captura_sms(uuid, text, text, date) to authenticated;
