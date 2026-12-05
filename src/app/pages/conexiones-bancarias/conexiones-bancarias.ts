import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { AuthService } from '../../services/auth.service';
import { SUPABASE } from '../../services/supabase.client';

interface BankConnection {
  id: string;
  institucion_id: string;
  proveedor: string;
  estado: string;
  ultima_sincronizacion: string | null;
}
interface BankTransaction {
  id: string;
  monto: number;
  moneda: string;
  direccion: 'debito' | 'credito';
  tipo_movimiento: string;
  descripcion: string;
  fecha_transaccion: string;
  estado_conciliacion: string;
  es_transferencia_propia: boolean;
}

@Component({
  selector: 'app-conexiones-bancarias',
  imports: [DatePipe, DecimalPipe],
  templateUrl: './conexiones-bancarias.html',
  styleUrl: './conexiones-bancarias.css',
})
export class ConexionesBancarias {
  private readonly supabase: SupabaseClient = inject(SUPABASE);
  private readonly auth = inject(AuthService);
  private readonly usuarioId = this.auth.usuario()!.id;

  readonly cargando = signal(true);
  readonly sincronizando = signal(false);
  readonly error = signal('');
  readonly mensaje = signal('');
  readonly conexion = signal<BankConnection | null>(null);
  readonly movimientos = signal<BankTransaction[]>([]);
  readonly totalDebitos = computed(() =>
    this.movimientos()
      .filter((m) => m.direccion === 'debito' && !m.es_transferencia_propia && m.estado_conciliacion !== 'ignorado')
      .reduce((total, m) => total + Number(m.monto), 0),
  );
  readonly pendientes = computed(() =>
    this.movimientos().filter((m) => m.estado_conciliacion === 'pendiente' && !m.es_transferencia_propia).length,
  );

  constructor() {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set('');
    try {
      const { data: connections, error: connectionError } = await this.supabase
        .from('conexiones_bancarias')
        .select('id, institucion_id, proveedor, estado, ultima_sincronizacion')
        .eq('usuario_id', this.usuarioId)
        .eq('institucion_id', 'nequi-demo')
        .order('creado_en', { ascending: false })
        .limit(1);
      if (connectionError) throw connectionError;
      const current = (connections?.[0] as BankConnection | undefined) ?? null;
      this.conexion.set(current);
      if (!current) {
        this.movimientos.set([]);
        return;
      }
      const { data, error: transactionsError } = await this.supabase
        .from('movimientos_bancarios')
        .select('id, monto, moneda, direccion, tipo_movimiento, descripcion, fecha_transaccion, estado_conciliacion, es_transferencia_propia')
        .eq('usuario_id', this.usuarioId)
        .eq('proveedor', 'simulator')
        .order('fecha_transaccion', { ascending: false });
      if (transactionsError) throw transactionsError;
      this.movimientos.set((data ?? []) as BankTransaction[]);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No fue posible consultar las conexiones bancarias.');
    } finally {
      this.cargando.set(false);
    }
  }

  async sincronizar(): Promise<void> {
    this.sincronizando.set(true);
    this.error.set('');
    this.mensaje.set('');
    try {
      const { data, error } = await this.supabase.functions.invoke('banking-simulator', { method: 'POST' });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error ?? 'El simulador no pudo completar la operación.');
      this.mensaje.set(`Simulación completada: ${data.inserted} movimientos nuevos de ${data.received} recibidos. Son datos ficticios.`);
      await this.cargar();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No fue posible ejecutar el simulador.');
    } finally {
      this.sincronizando.set(false);
    }
  }
}
