import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { GastosService } from '../../services/gastos.service';
import { ParametrosService } from '../../services/parametros.service';
import { MonedasService } from '../../services/monedas.service';
import { Gasto } from '../../models/gasto';

/** Mes actual en formato YYYY-MM. */
function mesActual(): string {
  const ahora = new Date();
  return `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}`;
}

@Component({
  selector: 'app-gastos',
  imports: [RouterLink, FormsModule],
  templateUrl: './gastos.html',
  styleUrl: './gastos.css',
})
export class Gastos {
  private readonly auth = inject(AuthService);
  private readonly gastosService = inject(GastosService);
  private readonly parametros = inject(ParametrosService);
  readonly monedas = inject(MonedasService);

  private readonly usuarioId = this.auth.usuario()!.id;

  /** Filtros. */
  readonly filtroCategoria = signal('');
  readonly filtroMetodo = signal('');
  readonly filtroMes = signal(mesActual());
  /** Alias para compatibilidad con distintos nombres de filtro por fecha/mes. */
  readonly filtroFecha = this.filtroMes;
  readonly filtroMesAnio = this.filtroMes;
  readonly mesFiltro = this.filtroMes;
  readonly fechaFiltro = this.filtroMes;

  /** Listas reactivas (se llenan al cargar los parámetros). */
  readonly categorias = computed(() =>
    this.parametros.nombresPorTipo('categoria'),
  );
  readonly metodos = computed(() =>
    this.parametros.nombresPorTipo('metodoPago'),
  );

  /** Indica si los datos aún se están cargando. */
  readonly cargando = signal(true);

  constructor() {
    // Cargamos gastos y parámetros del usuario autenticado.
    void Promise.all([
      this.gastosService.cargar(this.usuarioId),
      this.parametros.cargar(this.usuarioId),
    ]).catch((e: unknown) => this.error.set(e instanceof Error ? e.message : 'No fue posible cargar la información.'))
      .finally(() => this.cargando.set(false));
  }

  /** Todos los gastos del usuario. */
  private readonly todos = computed(() =>
    this.gastosService.gastosPorUsuario(this.usuarioId),
  );

  /** Meses con registros, conservado como API interna para compatibilidad. */
  readonly mesesDisponibles = computed(() => {
    const meses = new Set(this.todos().map((g) => g.fecha.slice(0, 7)));
    return [...meses].sort((a, b) => b.localeCompare(a));
  });
  readonly meses = this.mesesDisponibles;
  readonly mesesFiltro = this.mesesDisponibles;

  /** Gastos filtrados. */
  readonly gastosFiltrados = computed(() => {
    const cat = this.filtroCategoria();
    const met = this.filtroMetodo();
    const mes = this.filtroMes();
    return this.todos().filter((g) =>
      (!cat || g.categoria === cat) &&
      (!met || g.metodoPago === met) &&
      (!mes || g.fecha.slice(0, 7) === mes),
    );
  });

  readonly totalFiltrado = computed(() =>
    this.gastosFiltrados().reduce((sum, g) => sum + Number(g.monto), 0),
  );

  readonly hayFiltros = computed(
    () =>
      this.filtroCategoria() !== '' ||
      this.filtroMetodo() !== '' ||
      this.filtroMes() !== mesActual(),
  );

  async eliminar(gasto: Gasto): Promise<void> {
    await this.gastosService.eliminar(gasto.id);
  }

  cambiarMes(pasos: number): void {
    const [anio, mes] = this.filtroMes().split('-').map(Number);
    const fecha = new Date(anio, mes - 1 + pasos, 1);
    this.filtroMes.set(`${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`);
  }

  get mesLegible(): string {
    const [anio, mes] = this.filtroMes().split('-').map(Number);
    return new Date(anio, mes - 1, 1).toLocaleDateString('es-CO', { month: 'long', year: 'numeric' });
  }

  limpiarFiltros(): void {
    this.filtroCategoria.set('');
    this.filtroMetodo.set('');
    this.filtroMes.set(mesActual());
  }

  formatearMoneda(montoCOP: number): string {
    return this.monedas.formatearDesdeCOP(montoCOP);
  }
}
