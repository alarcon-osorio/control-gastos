import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SUPABASE } from '../../services/supabase.client';
import { crearSupabaseMock } from '../../../testing/supabase-mock';
import { AuthService } from '../../services/auth.service';
import { Gastos } from './gastos';

function fechaRelativa(meses: number, dia: number): string {
  const ahora = new Date();
  const fecha = new Date(ahora.getFullYear(), ahora.getMonth() + meses, dia);
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

describe('Gastos (filtro por mes)', () => {
  it('filtra por mes exacto y permite navegar entre meses', async () => {
    const mock = crearSupabaseMock();
    mock.store['gastos'] = [
      { id: 1, usuario_id: 'uuid-1', monto: 10, categoria: 'Comida', metodo_pago: 'Efectivo', fecha: fechaRelativa(-1, 15), descripcion: '' },
      { id: 2, usuario_id: 'uuid-1', monto: 20, categoria: 'Transporte', metodo_pago: 'Tarjeta', fecha: fechaRelativa(0, 10), descripcion: '' },
    ];

    await TestBed.configureTestingModule({
      imports: [Gastos],
      providers: [provideRouter([]), { provide: SUPABASE, useValue: mock.client }],
    }).compileComponents();

    const auth = TestBed.inject(AuthService);
    await auth.registrar({ nombre: 'Test', email: 'test@mail.com', password: 'secreto1' });

    const fixture = TestBed.createComponent(Gastos);
    await fixture.whenStable();
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const mesAnterior = fechaRelativa(-1, 1).slice(0, 7);
    const mesActual = fechaRelativa(0, 1).slice(0, 7);

    expect(comp.mesesDisponibles()).toEqual([mesActual, mesAnterior]);
    expect(comp.filtroMes()).toBe(mesActual);
    expect(comp.gastosFiltrados().length).toBe(1);
    expect(comp.hayFiltros()).toBe(false);

    comp.filtroMes.set(mesAnterior);
    fixture.detectChanges();
    const limpiar = fixture.nativeElement.querySelector('.btn-clear') as HTMLButtonElement;
    expect(limpiar.disabled).toBe(false);
    expect(fixture.nativeElement.querySelector('.filters-badge')).not.toBeNull();
    expect(comp.gastosFiltrados().length).toBe(1);
    expect(comp.hayFiltros()).toBe(true);

    comp.cambiarMes(1);
    expect(comp.filtroMes()).toBe(mesActual);
    expect(comp.gastosFiltrados().length).toBe(1);

    comp.cambiarMes(-1);
    expect(comp.filtroMes()).toBe(mesAnterior);
    expect(comp.gastosFiltrados().length).toBe(1);

    comp.limpiarFiltros();
    fixture.detectChanges();
    expect(comp.filtroMes()).toBe(mesActual);
    expect(comp.hayFiltros()).toBe(false);
    expect(comp.gastosFiltrados().length).toBe(1);
    expect(fixture.nativeElement.querySelector('.filters-badge')).toBeNull();
  });
});
