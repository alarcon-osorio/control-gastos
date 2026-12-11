import { Injectable, inject } from '@angular/core';
import { SUPABASE } from './supabase.client';

export interface CapturaSms {
  id: string;
  usuario_id: string;
  mensaje_original: string;
  entidad: string;
  monto: number | null;
  tipo_movimiento: 'egreso' | 'ingreso' | 'desconocido';
  descripcion: string;
  fecha_transaccion: string | null;
  estado: 'pendiente' | 'aceptado' | 'descartado';
  creado_en: string;
}

@Injectable({ providedIn: 'root' })
export class CapturaSmsService {
  private readonly supabase = inject(SUPABASE);

  async capturar(message: string): Promise<void> {
    const { error } = await this.supabase.functions.invoke('sms-capture', {
      body: { message },
    });
    if (error) {
      const detail = await error.context?.json?.().catch(() => null);
      throw new Error(detail?.error ?? error.message ?? 'No se pudo capturar el mensaje.');
    }
  }

  async pendientes(usuarioId: string): Promise<CapturaSms[]> {
    const { data, error } = await this.supabase
      .from('capturas_sms')
      .select('*')
      .eq('usuario_id', usuarioId)
      .eq('estado', 'pendiente')
      .order('creado_en', { ascending: false });
    if (error) throw error;
    return (data ?? []) as CapturaSms[];
  }

  async aceptar(id: string, categoria: string, metodoPago: string, fecha: string): Promise<number> {
    const { data, error } = await this.supabase.rpc('aceptar_captura_sms', {
      p_captura_id: id,
      p_categoria: categoria,
      p_metodo_pago: metodoPago,
      p_fecha: fecha,
    });
    if (error) throw error;
    return Number(data);
  }

  async descartar(id: string): Promise<void> {
    const { error } = await this.supabase
      .from('capturas_sms')
      .update({ estado: 'descartado' })
      .eq('id', id)
      .eq('estado', 'pendiente');
    if (error) throw error;
  }
}
