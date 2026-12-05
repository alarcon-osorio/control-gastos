const mocks = vi.hoisted(() => ({
  esNativo: vi.fn(() => true),
  plugin: {
    isAvailable: vi.fn(),
    hasSession: vi.fn(),
    saveSession: vi.fn(),
    readSession: vi.fn(),
    clearSession: vi.fn(),
  },
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: mocks.esNativo },
}));

vi.mock('capacitor-biometric-session', () => ({
  BiometricSession: mocks.plugin,
}));

import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { SUPABASE } from './supabase.client';
import { BiometricSessionService } from './biometric-session.service';
import { crearSupabaseMock } from '../../testing/supabase-mock';

describe('BiometricSessionService', () => {
  let servicio: BiometricSessionService;
  let cliente: ReturnType<typeof crearSupabaseMock>['client'];

  beforeEach(async () => {
    vi.clearAllMocks();
    mocks.esNativo.mockReturnValue(true);
    cliente = crearSupabaseMock().client;
    await TestBed.configureTestingModule({
      providers: [{ provide: SUPABASE, useValue: cliente }],
    }).compileComponents();
    servicio = TestBed.inject(BiometricSessionService);
  });

  it('detecta la sesión biométrica guardada al iniciar', async () => {
    mocks.plugin.hasSession.mockResolvedValue({ value: true });
    await servicio.iniciar();
    expect(servicio.requiereDesbloqueo()).toBe(true);
  });

  it('descarta el desbloqueo si no hay plugin nativo disponible', async () => {
    mocks.plugin.hasSession.mockRejectedValue(new Error('plugin ausente'));
    await servicio.iniciar();
    expect(servicio.requiereDesbloqueo()).toBe(false);
  });

  it('guarda los tokens de la sesión actual en el plugin nativo', async () => {
    vi.spyOn(cliente.auth, 'getSession').mockResolvedValue({
      data: { session: { access_token: 'access-1', refresh_token: 'refresh-1' } },
      error: null,
    });
    mocks.plugin.saveSession.mockResolvedValue({ value: true });
    await servicio.guardarSesion();
    expect(mocks.plugin.saveSession).toHaveBeenCalledWith({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
    });
  });

  it('no guarda nada cuando no hay sesión de Supabase', async () => {
    vi.spyOn(cliente.auth, 'getSession').mockResolvedValue({ data: { session: null }, error: null });
    await servicio.guardarSesion();
    expect(mocks.plugin.saveSession).not.toHaveBeenCalled();
  });

  it('ignora errores al guardar la sesión biométrica', async () => {
    vi.spyOn(cliente.auth, 'getSession').mockResolvedValue({
      data: { session: { access_token: 'a', refresh_token: 'r' } },
      error: null,
    });
    mocks.plugin.saveSession.mockRejectedValue(new Error('keychain'));
    await expect(servicio.guardarSesion()).resolves.toBeUndefined();
  });

  it('restaura la sesión de Supabase tras Face ID', async () => {
    servicio.requiereDesbloqueo.set(true);
    mocks.plugin.readSession.mockResolvedValue({ accessToken: 'access-2', refreshToken: 'refresh-2' });
    const setSession = vi.spyOn(cliente.auth, 'setSession');
    await servicio.desbloquear();
    expect(mocks.plugin.readSession).toHaveBeenCalled();
    expect(setSession).toHaveBeenCalledWith({
      access_token: 'access-2',
      refresh_token: 'refresh-2',
    });
    expect(servicio.requiereDesbloqueo()).toBe(false);
    expect(servicio.mensaje()).toBe('');
  });

  it('mantiene el bloqueo y explica una cancelación de Face ID', async () => {
    servicio.requiereDesbloqueo.set(true);
    mocks.plugin.readSession.mockRejectedValue(new Error('User canceled the operation'));
    await servicio.desbloquear();
    expect(servicio.requiereDesbloqueo()).toBe(true);
    expect(servicio.mensaje()).toContain('canceló');
    expect(servicio.desbloqueando()).toBe(false);
  });

  it('explica el uso del código de desbloqueo del dispositivo', async () => {
    servicio.requiereDesbloqueo.set(true);
    mocks.plugin.readSession.mockRejectedValue(new Error('LAErrorPasscodeNotSet / fallback'));
    await servicio.desbloquear();
    expect(servicio.mensaje()).toContain('código del dispositivo');
  });

  it('muestra un error genérico si falla la sesión de Supabase', async () => {
    servicio.requiereDesbloqueo.set(true);
    mocks.plugin.readSession.mockResolvedValue({ accessToken: 'a', refreshToken: 'r' });
    vi.spyOn(cliente.auth, 'setSession').mockResolvedValue({
      data: { session: null },
      error: { message: 'expirada' },
    });
    await servicio.desbloquear();
    expect(servicio.mensaje()).toBe('No se pudo desbloquear con Face ID. Vuelve a intentarlo.');
    expect(servicio.requiereDesbloqueo()).toBe(true);
  });

  it('no vuelve a pedir Face ID mientras hay un desbloqueo en curso', async () => {
    servicio.requiereDesbloqueo.set(true);
    servicio.desbloqueando.set(true);
    await servicio.desbloquear();
    expect(mocks.plugin.readSession).not.toHaveBeenCalled();
  });

  it('borra la sesión biométrica y cierra Supabase al usar contraseña', async () => {
    servicio.requiereDesbloqueo.set(true);
    mocks.plugin.clearSession.mockResolvedValue({ value: true });
    const signOut = vi.spyOn(cliente.auth, 'signOut');
    await servicio.usarPassword();
    expect(mocks.plugin.clearSession).toHaveBeenCalled();
    expect(signOut).toHaveBeenCalled();
    expect(servicio.requiereDesbloqueo()).toBe(false);
  });

  it('omite el plugin en la web', async () => {
    TestBed.resetTestingModule();
    mocks.esNativo.mockReturnValue(false);
    await TestBed.configureTestingModule({
      providers: [{ provide: SUPABASE, useValue: cliente }],
    }).compileComponents();
    const web = TestBed.inject(BiometricSessionService);
    await web.iniciar();
    await web.guardarSesion();
    await web.desbloquear();
    await web.limpiar();
    expect(mocks.plugin.hasSession).not.toHaveBeenCalled();
    expect(mocks.plugin.saveSession).not.toHaveBeenCalled();
    expect(mocks.plugin.readSession).not.toHaveBeenCalled();
    expect(mocks.plugin.clearSession).not.toHaveBeenCalled();
  });
});
