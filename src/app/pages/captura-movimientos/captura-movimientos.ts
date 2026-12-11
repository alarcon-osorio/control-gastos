import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../services/auth.service';
import { CapturaSms, CapturaSmsService } from '../../services/captura-sms.service';
import { GastosService } from '../../services/gastos.service';

@Component({
  selector: 'app-captura-movimientos',
  imports: [FormsModule],
  templateUrl: './captura-movimientos.html',
  styleUrl: './captura-movimientos.css',
})
export class CapturaMovimientos {
  private readonly auth = inject(AuthService);
  private readonly capturasService = inject(CapturaSmsService);
  private readonly gastosService = inject(GastosService);

  readonly mensaje = signal('');
  readonly pendientes = signal<CapturaSms[]>([]);
  readonly categoria = signal('Otros');
  readonly metodoPago = signal('Tarjeta');
  readonly cargando = signal(false);
  readonly procesandoId = signal<string | null>(null);
  readonly aviso = signal('');
  readonly error = signal('');

  constructor() {
    void this.cargarPendientes();
  }

  async cargarPendientes(): Promise<void> {
    const usuario = this.auth.usuario();
    if (!usuario) return;
    this.cargando.set(true);
    try {
      this.pendientes.set(await this.capturasService.pendientes(usuario.id));
    } catch {
      this.error.set('No fue posible consultar las capturas pendientes.');
    } finally {
      this.cargando.set(false);
    }
  }

  async capturar(): Promise<void> {
    const message = this.mensaje().trim();
    if (message.length < 8) {
      this.error.set('Pega el contenido completo del mensaje bancario.');
      return;
    }
    this.cargando.set(true);
    this.error.set('');
    this.aviso.set('');
    try {
      await this.capturasService.capturar(message);
      this.mensaje.set('');
      this.aviso.set('Mensaje capturado. Revisa los datos antes de aceptarlo.');
      await this.cargarPendientes();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No se pudo capturar el mensaje.');
    } finally {
      this.cargando.set(false);
    }
  }

  async aceptar(captura: CapturaSms): Promise<void> {
    if (!captura.monto || captura.tipo_movimiento !== 'egreso') return;
    const usuario = this.auth.usuario();
    if (!usuario) return;
    this.procesandoId.set(captura.id);
    this.error.set('');
    try {
      const gastoId = await this.gastosService.agregar({
        usuarioId: usuario.id,
        monto: captura.monto,
        categoria: this.categoria(),
        metodoPago: this.metodoPago(),
        fecha: new Date().toLocaleDateString('en-CA'),
        descripcion: captura.descripcion || captura.entidad,
      });
      await this.capturasService.actualizarEstado(captura.id, 'aceptado', gastoId);
      await this.cargarPendientes();
      this.aviso.set('Movimiento agregado a tus gastos.');
    } catch {
      this.error.set('No se pudo aceptar el movimiento. Verifica tus gastos antes de volver a intentarlo.');
    } finally {
      this.procesandoId.set(null);
    }
  }

  async descartar(captura: CapturaSms): Promise<void> {
    this.procesandoId.set(captura.id);
    try {
      await this.capturasService.actualizarEstado(captura.id, 'descartado');
      await this.cargarPendientes();
      this.aviso.set('Mensaje descartado.');
    } catch {
      this.error.set('No se pudo descartar el mensaje.');
    } finally {
      this.procesandoId.set(null);
    }
  }

  formatearMonto(monto: number | null): string {
    if (monto === null) return 'Monto no identificado';
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(monto);
  }
}
