import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { SUPABASE } from './supabase.client';
import { AuthService } from './auth.service';
import { GastosService } from './gastos.service';

/**
 * Servicio de presupuesto mensual.
 * Persiste en Supabase con respaldo local aislado por usuario y mes.
 */
@Injectable({
  providedIn: 'root',
})
export class PresupuestoService {
  private readonly auth = inject(AuthService);
  private readonly gastosService = inject(GastosService);
  private readonly supabase = inject(SUPABASE);

  private readonly presupuestoSignal = signal<number>(0);
  readonly presupuesto = this.presupuestoSignal.asReadonly();

  /** Mes actual en formato YYYY-MM (hora local). */
  private readonly mesActual = (() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  })();

  /** Invalida cargas anteriores al cambiar de usuario o guardar localmente. */
  private solicitudCarga = 0;
  private revisionLocal = 0;

  constructor() {
    effect(() => {
      const usuario = this.auth.usuario();
      this.solicitudCarga++;
      if (usuario) {
        void this.cargar(usuario.id);
      } else {
        this.presupuestoSignal.set(0);
      }
    });
  }

  readonly gastoDelMes = computed(() => {
    const usuario = this.auth.usuario();
    if (!usuario) return 0;
    return this.gastosService
      .gastosPorUsuario(usuario.id)
      .filter((g) => g.fecha.slice(0, 7) === this.mesActual)
      .reduce((sum, g) => sum + Number(g.monto), 0);
  });

  readonly porcentaje = computed(() => {
    const p = this.presupuestoSignal();
    return p > 0 ? Math.round((this.gastoDelMes() / p) * 100) : 0;
  });

  readonly restante = computed(() =>
    Math.max(0, this.presupuestoSignal() - this.gastoDelMes()),
  );

  readonly estado = computed<'sin-presupuesto' | 'ok' | 'cerca' | 'excedido'>(() => {
    if (this.presupuestoSignal() <= 0) return 'sin-presupuesto';
    const pct = this.porcentaje();
    if (pct >= 100) return 'excedido';
    if (pct >= 80) return 'cerca';
    return 'ok';
  });

  setPresupuesto(monto: number): void {
    const valido = Number.isFinite(monto) && monto >= 0 ? monto : 0;
    this.revisionLocal++;
    this.presupuestoSignal.set(valido);
    const usuario = this.auth.usuario();
    if (usuario) {
      this.persistirLocal(valido, usuario.id);
      void this.persistirRemoto(usuario.id, this.mesActual, valido);
    }
  }

  private async cargar(usuarioId: string): Promise<void> {
    const solicitud = ++this.solicitudCarga;
    const revision = this.revisionLocal;
    try {
      const { data, error } = await this.supabase
        .from('presupuestos')
        .select('monto')
        .eq('usuario_id', usuarioId)
        .eq('mes', this.mesActual)
        .maybeSingle();

      if (solicitud !== this.solicitudCarga ||
          this.auth.usuario()?.id !== usuarioId ||
          revision !== this.revisionLocal) return;

      if (!error && data) {
        const monto = Number((data as { monto: number }).monto);
        if (Number.isFinite(monto) && monto >= 0) {
          this.presupuestoSignal.set(monto);
          this.persistirLocal(monto, usuarioId);
          return;
        }
      }
    } catch {
      // Tabla inexistente o sin red: seguimos con el respaldo local.
    }

    if (solicitud !== this.solicitudCarga ||
        this.auth.usuario()?.id !== usuarioId ||
        revision !== this.revisionLocal) return;
    this.presupuestoSignal.set(this.leerDeStorage(usuarioId));
  }

  private async persistirRemoto(usuarioId: string, mes: string, monto: number): Promise<void> {
    try {
      await this.supabase.from('presupuestos').upsert({
        usuario_id: usuarioId,
        mes,
        monto,
        actualizado_en: new Date().toISOString(),
      }, { onConflict: 'usuario_id,mes' });
    } catch {
      // localStorage ya guardó el valor.
    }
  }

  private claveStorage(usuarioId: string, mes = this.mesActual): string {
    return `gastos:presupuesto:${usuarioId}:${mes}`;
  }

  private claveLegacy(usuarioId: string): string {
    return `gastos:presupuesto:${usuarioId}`;
  }

  private leerDeStorage(usuarioId: string): number {
    try {
      const clave = this.claveStorage(usuarioId);
      const data = localStorage.getItem(clave);
      if (data !== null) {
        const valor = Number(data);
        return Number.isFinite(valor) && valor >= 0 ? valor : 0;
      }

      // Migración única del respaldo anterior (sin mes) al mes actual.
      const legacy = localStorage.getItem(this.claveLegacy(usuarioId));
      if (legacy === null) return 0;
      const valorLegacy = Number(legacy);
      if (!Number.isFinite(valorLegacy) || valorLegacy < 0) return 0;
      localStorage.setItem(clave, String(valorLegacy));
      localStorage.removeItem(this.claveLegacy(usuarioId));
      return valorLegacy;
    } catch {
      // El almacenamiento puede estar bloqueado por el navegador.
      return 0;
    }
  }

  private persistirLocal(monto: number, usuarioId: string): void {
    try {
      localStorage.setItem(this.claveStorage(usuarioId), String(monto));
      // Evita que el dato antiguo vuelva a migrarse en el siguiente inicio.
      localStorage.removeItem(this.claveLegacy(usuarioId));
    } catch {
      // La persistencia remota sigue disponible si localStorage está bloqueado.
    }
  }
}
