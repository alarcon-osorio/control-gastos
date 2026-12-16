import { TestBed } from '@angular/core/testing';
import { SUPABASE } from './supabase.client';
import { AuthService } from './auth.service';
import { GastosService } from './gastos.service';
import { PresupuestoService } from './presupuesto.service';

function fechaMesActual(dia: number): string {
  const hoy = new Date();
  return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

function crearSupabasePresupuestoMock() {
  const query = {
    select: vi.fn().mockReturnValue(undefined),
    eq: vi.fn(),
    maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    upsert: vi.fn().mockResolvedValue({ data: null, error: null }),
  };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  return { from: vi.fn().mockReturnValue(query), query };
}

describe('PresupuestoService', () => {
  let service: PresupuestoService;
  let usuarioActual: { id: string; nombre: string; email: string } | null;
  let gastos: { usuarioId: string; fecha: string; monto: string }[];
  let supabaseMock: ReturnType<typeof crearSupabasePresupuestoMock>;

  const authMock = {
    usuario: () => usuarioActual,
    autenticado: () => usuarioActual !== null,
  };
  const gastosMock = {
    gastosPorUsuario: (usuarioId: string) => gastos.filter((g) => g.usuarioId === usuarioId),
    totalPorCategoria: () => () => new Map<string, number>(),
  };

  const claveActual = (usuarioId: string) => {
    const hoy = new Date();
    const mes = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
    return `gastos:presupuesto:${usuarioId}:${mes}`;
  };

  beforeEach(() => {
    localStorage.clear();
    usuarioActual = { id: 'u-1', nombre: 'Test', email: 'test@test.com' };
    gastos = [
      { usuarioId: 'u-1', fecha: fechaMesActual(1), monto: '100000' },
      { usuarioId: 'u-1', fecha: fechaMesActual(10), monto: '50000' },
      { usuarioId: 'u-otro', fecha: fechaMesActual(5), monto: '9999999' },
    ];
    supabaseMock = crearSupabasePresupuestoMock();
    TestBed.configureTestingModule({
      providers: [
        PresupuestoService,
        { provide: SUPABASE, useValue: supabaseMock },
        { provide: AuthService, useValue: authMock },
        { provide: GastosService, useValue: gastosMock },
      ],
    });
    service = TestBed.inject(PresupuestoService);
  });

  afterEach(() => localStorage.clear());

  it('should be created', () => expect(service).toBeTruthy());

  it('debería comenzar con presupuesto 0', () => {
    expect(service.presupuesto()).toBe(0);
  });

  it('debería persistir el respaldo aislado por usuario y mes', () => {
    service.setPresupuesto(500000);
    expect(service.presupuesto()).toBe(500000);
    expect(localStorage.getItem(claveActual('u-1'))).toBe('500000');
    expect(localStorage.getItem('gastos:presupuesto:u-1')).toBeNull();
    expect(supabaseMock.query.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ usuario_id: 'u-1', monto: 500000 }),
      { onConflict: 'usuario_id,mes' },
    );
  });

  it('no debe mezclar respaldos de usuarios diferentes', () => {
    service.setPresupuesto(500000);
    usuarioActual = { id: 'u-2', nombre: 'Otro', email: 'otro@test.com' };
    service.setPresupuesto(250000);
    expect(localStorage.getItem(claveActual('u-1'))).toBe('500000');
    expect(localStorage.getItem(claveActual('u-2'))).toBe('250000');
  });

  it('debería calcular el gasto del mes actual solo del usuario', () => {
    service.setPresupuesto(1000000);
    expect(service.gastoDelMes()).toBe(150000);
  });

  it('debería calcular el porcentaje consumido', () => {
    service.setPresupuesto(500000);
    expect(service.porcentaje()).toBe(30);
  });

  it('debería reportar estado excedido al alcanzar el 100%', () => {
    gastos.push({ usuarioId: 'u-1', fecha: fechaMesActual(15), monto: '350000' });
    service.setPresupuesto(500000);
    expect(service.porcentaje()).toBe(100);
    expect(service.estado()).toBe('excedido');
  });

  it('debería reportar estado cerca con el presupuesto casi agotado', () => {
    service.setPresupuesto(160000);
    expect(service.estado()).toBe('cerca');
  });

  it('debería reportar estado sin-presupuesto con valor 0', () => {
    expect(service.estado()).toBe('sin-presupuesto');
    expect(service.porcentaje()).toBe(0);
  });

  it('debería devolver 0 cuando no hay usuario autenticado', () => {
    usuarioActual = null;
    expect(service.gastoDelMes()).toBe(0);
    expect(service.porcentaje()).toBe(0);
  });

  it('debería migrar el respaldo anterior al mes actual una sola vez', async () => {
    // Crear el servicio después de preparar el respaldo legado, para que
    // la carga inicial lea el dato que existía antes de iniciar la aplicación.
    TestBed.resetTestingModule();
    localStorage.setItem('gastos:presupuesto:u-1', '420000');
    TestBed.configureTestingModule({
      providers: [
        PresupuestoService,
        { provide: SUPABASE, useValue: supabaseMock },
        { provide: AuthService, useValue: authMock },
        { provide: GastosService, useValue: gastosMock },
      ],
    });
    service = TestBed.inject(PresupuestoService);

    // Ejecuta el effect raíz de Angular: la carga inicial no se dispara
    // hasta que el entorno de pruebas vacía la cola de efectos.
    TestBed.flushEffects();

    // La carga remota simulada responde sin fila y usa el respaldo local.
    await Promise.resolve();
    await Promise.resolve();
    expect(service.presupuesto()).toBe(420000);
    expect(localStorage.getItem(claveActual('u-1'))).toBe('420000');
    expect(localStorage.getItem('gastos:presupuesto:u-1')).toBeNull();
  });
});
