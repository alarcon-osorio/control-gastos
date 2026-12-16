import { Component, computed, inject, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../services/auth.service';
import { ParametrosService } from '../../services/parametros.service';
import { MonedasService } from '../../services/monedas.service';
import { TasasService } from '../../services/tasas.service';
import { Parametro, TipoParametro } from '../../models/parametro';
import { PortalesPagoService, PortalPago } from '../../services/portales-pago.service';
import { SUPABASE } from '../../services/supabase.client';

interface PresupuestoMensual {
  mes: string;
  monto: number;
  actualizado_en?: string;
}

type Seccion = 'presupuesto' | 'parametros' | 'moneda' | 'portales';

@Component({
  selector: 'app-parametros',
  imports: [FormsModule, DatePipe, DecimalPipe],
  templateUrl: './parametros.html',
  styleUrl: './parametros.css',
})
export class Parametros {
  private readonly parametrosService = inject(ParametrosService);
  private readonly auth = inject(AuthService);
  readonly monedas = inject(MonedasService);
  readonly tasas = inject(TasasService);
  private readonly portalesService = inject(PortalesPagoService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly supabase = inject(SUPABASE);

  private readonly usuarioId = this.auth.usuario()!.id;
  readonly seccion = signal<Seccion>('presupuesto');
  readonly tipo = signal<TipoParametro>('categoria');
  readonly nuevo = signal('');
  readonly editandoId = signal<number | null>(null);
  readonly editandoValor = signal('');
  readonly mensaje = signal('');
  readonly error = signal('');
  readonly cargando = signal(true);
  readonly guardando = signal(false);
  readonly portalFormAbierto = signal(false);
  readonly portalNombre = signal('');
  readonly portalUrl = signal('');
  readonly portalEditandoId = signal<string | null>(null);
  readonly portalSeleccionado = signal<PortalPago | null>(null);
  readonly portales = this.portalesService.portales;
  readonly cargandoPortales = signal(false);
  readonly guardandoPortal = signal(false);
  readonly presupuestosMensuales = signal<PresupuestoMensual[]>([]);
  readonly mesPresupuesto = signal(new Date().toISOString().slice(0, 7));
  readonly montoPresupuesto = signal<number | ''>('');
  readonly cargandoPresupuestos = signal(false);
  readonly guardandoPresupuesto = signal(false);


  readonly lista = computed(() =>
    this.parametrosService.parametros().filter((p) => p.tipo === this.tipo()),
  );

  constructor() {
    void this.parametrosService.cargar(this.usuarioId)
      .catch(() => this.error.set('No fue posible cargar los parámetros.'))
      .finally(() => this.cargando.set(false));
    void this.cargarPortales();
    void this.cargarPresupuestos();
  }

  async cargarPresupuestos(): Promise<void> {
    this.cargandoPresupuestos.set(true);
    this.error.set('');
    try {
      const { data, error } = await this.supabase
        .from('presupuestos')
        .select('mes, monto, actualizado_en')
        .eq('usuario_id', this.usuarioId)
        .order('mes', { ascending: false });
      if (error) throw error;
      const registros = (data ?? []) as PresupuestoMensual[];
      this.presupuestosMensuales.set(registros);
      const actual = registros.find((item) => item.mes === this.mesPresupuesto());
      this.montoPresupuesto.set(actual ? Number(actual.monto) : '');
    } catch {
      this.error.set('No fue posible consultar los presupuestos mensuales en Supabase.');
    } finally {
      this.cargandoPresupuestos.set(false);
    }
  }

  moverMesPresupuesto(delta: number): void {
    const [year, month] = this.mesPresupuesto().split('-').map(Number);
    const fecha = new Date(year, month - 1 + delta, 1);
    const mes = `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`;
    this.cambiarMesPresupuesto(mes);
  }

  cambiarMesPresupuesto(mes: string): void {
    this.mesPresupuesto.set(mes);
    const existente = this.presupuestosMensuales().find((item) => item.mes === mes);
    this.montoPresupuesto.set(existente ? Number(existente.monto) : '');
  }

  seleccionarMesPresupuesto(presupuesto: PresupuestoMensual): void {
    this.mesPresupuesto.set(presupuesto.mes);
    this.montoPresupuesto.set(Number(presupuesto.monto));
  }

  formatearMes(mes: string): string {
    const [year, month] = mes.split('-').map(Number);
    return new Date(year, month - 1, 1).toLocaleDateString('es-CO', {
      month: 'long',
      year: 'numeric',
    });
  }

  async guardarPresupuesto(): Promise<void> {
    const monto = Number(this.montoPresupuesto());
    const mes = this.mesPresupuesto();
    if (!mes || this.montoPresupuesto() === '' || !Number.isFinite(monto) || monto < 0) {
      this.error.set('Ingresa un mes y un presupuesto válido.');
      return;
    }
    this.error.set('');
    this.mensaje.set('');
    this.guardandoPresupuesto.set(true);
    try {
      const { error } = await this.supabase.from('presupuestos').upsert({
        usuario_id: this.usuarioId,
        mes,
        monto,
        actualizado_en: new Date().toISOString(),
      }, { onConflict: 'usuario_id,mes' });
      if (error) throw error;
      this.mensaje.set('Presupuesto mensual guardado correctamente.');
      await this.cargarPresupuestos();
    } catch {
      this.error.set('No fue posible guardar el presupuesto en Supabase.');
    } finally {
      this.guardandoPresupuesto.set(false);
    }
  }

  cambiarSeccion(seccion: Seccion): void {
    this.seccion.set(seccion);
    this.error.set('');
    this.mensaje.set('');
  }

  cambiarTipo(tipo: TipoParametro): void {
    this.tipo.set(tipo);
    this.cancelarEdicion();
    this.error.set('');
    this.mensaje.set('');
  }

  async agregar(): Promise<void> {
    this.error.set('');
    this.mensaje.set('');
    this.guardando.set(true);
    try {
      const res = await this.parametrosService.agregar({
        usuarioId: this.usuarioId,
        tipo: this.tipo(),
        nombre: this.nuevo(),
      });
      if (!res.ok) {
        this.error.set(res.mensaje);
        return;
      }
      this.nuevo.set('');
      this.mensaje.set(res.mensaje);
    } catch {
      this.error.set('No fue posible guardar el parámetro.');
    } finally {
      this.guardando.set(false);
    }
  }

  empezarEdicion(param: Parametro): void {
    this.editandoId.set(param.id);
    this.editandoValor.set(param.nombre);
    this.error.set('');
    this.mensaje.set('');
  }

  async guardarEdicion(): Promise<void> {
    const id = this.editandoId();
    if (id === null) return;
    this.guardando.set(true);
    try {
      const res = await this.parametrosService.actualizar(id, this.editandoValor());
      if (!res.ok) {
        this.error.set(res.mensaje);
        return;
      }
      this.mensaje.set(res.mensaje);
      this.cancelarEdicion();
    } catch {
      this.error.set('No fue posible actualizar el parámetro.');
    } finally {
      this.guardando.set(false);
    }
  }

  async eliminar(param: Parametro): Promise<void> {
    try {
      await this.parametrosService.eliminar(param.id);
      this.mensaje.set('Eliminado correctamente.');
    } catch {
      this.error.set('No fue posible eliminar el parámetro.');
    }
  }

  cancelarEdicion(): void {
    this.editandoId.set(null);
    this.editandoValor.set('');
  }

  async cargarPortales(): Promise<void> {
    this.cargandoPortales.set(true);
    try { await this.portalesService.cargar(this.usuarioId); }
    catch { this.error.set('No fue posible cargar los portales de pago.'); }
    finally { this.cargandoPortales.set(false); }
  }

  abrirNuevoPortal(): void {
    this.portalEditandoId.set(null);
    this.portalNombre.set('');
    this.portalUrl.set('');
    this.portalFormAbierto.set(true);
    this.error.set('');
    this.mensaje.set('');
  }

  async guardarPortal(): Promise<void> {
    this.error.set(''); this.mensaje.set(''); this.guardandoPortal.set(true);
    try {
      const id = this.portalEditandoId();
      const resultado = id
        ? await this.portalesService.actualizar(this.usuarioId, id, this.portalNombre(), this.portalUrl())
        : await this.portalesService.agregar(this.usuarioId, this.portalNombre(), this.portalUrl());
      if (!resultado.ok) { this.error.set(resultado.mensaje); return; }
      this.mensaje.set(resultado.mensaje);
      this.cancelarEdicionPortal();
    } catch { this.error.set('No fue posible guardar el portal.'); }
    finally { this.guardandoPortal.set(false); }
  }

  editarPortal(portal: PortalPago): void {
    this.portalEditandoId.set(portal.id);
    this.portalNombre.set(portal.nombre);
    this.portalUrl.set(portal.url);
    this.portalSeleccionado.set(null);
    this.portalFormAbierto.set(true);
    this.error.set('');
    this.mensaje.set('');
  }

  cancelarEdicionPortal(): void {
    this.portalEditandoId.set(null);
    this.portalNombre.set('');
    this.portalUrl.set('');
    this.portalFormAbierto.set(false);
    this.error.set('');
  }

  seleccionarPortal(portal: PortalPago): void { this.portalSeleccionado.set(portal); }

  urlSegura(url: string): SafeResourceUrl {
    return this.sanitizer.bypassSecurityTrustResourceUrl(url);
  }

  async eliminarPortal(portal: PortalPago): Promise<void> {
    this.error.set('');
    try {
      await this.portalesService.eliminar(portal.id);
      if (this.portalSeleccionado()?.id === portal.id) this.portalSeleccionado.set(null);
      if (this.portalEditandoId() === portal.id) this.cancelarEdicionPortal();
      this.mensaje.set('Portal eliminado.');
    } catch { this.error.set('No fue posible eliminar el portal.'); }
  }

  async actualizarTasas(): Promise<void> {
    await this.tasas.actualizar();
    this.mensaje.set(this.tasas.sonReales()
      ? 'Tasas de cambio actualizadas.'
      : 'No se obtuvo una tasa en línea; se mantienen los valores de referencia.');
  }


}
