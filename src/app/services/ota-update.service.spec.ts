import { TestBed } from '@angular/core/testing';
import { Capacitor } from '@capacitor/core';
import { vi } from 'vitest';
import { OtaUpdateService } from './ota-update.service';

vi.mock('@capacitor/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@capacitor/core')>();
  return {
    ...actual,
    Capacitor: {
      ...actual.Capacitor,
      isNativePlatform: vi.fn(() => true),
    },
  };
});

vi.mock('@capgo/capacitor-updater', () => ({
  CapacitorUpdater: {
    current: vi.fn(),
    download: vi.fn(),
    next: vi.fn(),
    set: vi.fn(),
    notifyAppReady: vi.fn(),
  },
}));

describe('OtaUpdateService', () => {
  let service: OtaUpdateService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [OtaUpdateService],
    });
    service = TestBed.inject(OtaUpdateService);
    vi.clearAllMocks();
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('no descarga si la versión es la misma', async () => {
    const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
    vi.mocked(CapacitorUpdater.current).mockResolvedValue({
      bundle: { version: '1.0.0' },
    } as Awaited<ReturnType<typeof CapacitorUpdater.current>>);
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ version: '1.0.0', url: 'https://x/bundle.zip', checksum: 'abc123' }),
    }) as unknown as typeof fetch;

    await service.checkForUpdate();

    expect(CapacitorUpdater.current).toHaveBeenCalledOnce();
    expect(CapacitorUpdater.download).not.toHaveBeenCalled();
    expect(CapacitorUpdater.set).not.toHaveBeenCalled();
  });

  it('descarga y aplica inmediatamente si hay versión nueva', async () => {
    const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
    vi.mocked(CapacitorUpdater.current).mockResolvedValue({
      bundle: { version: '1.0.0' },
    } as Awaited<ReturnType<typeof CapacitorUpdater.current>>);
    vi.mocked(CapacitorUpdater.download).mockResolvedValue({ id: 'bundle-1' } as Awaited<ReturnType<typeof CapacitorUpdater.download>>);
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ version: '1.0.1', url: 'https://x/bundle.zip', checksum: 'abc123' }),
    }) as unknown as typeof fetch;

    await service.checkForUpdate();

    expect(CapacitorUpdater.current).toHaveBeenCalledOnce();
    expect(CapacitorUpdater.download).toHaveBeenCalledWith({
      url: 'https://x/bundle.zip',
      version: '1.0.1',
      checksum: 'abc123',
    });
    expect(CapacitorUpdater.set).toHaveBeenCalledWith({ id: 'bundle-1' });
  });

  it('no consulta el manifiesto fuera de la app nativa', async () => {
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false);
    globalThis.fetch = vi.fn() as unknown as typeof fetch;

    await service.checkForUpdate();

    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('no falla si el manifest no responde', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
    }) as unknown as typeof fetch;

    await expect(service.checkForUpdate()).resolves.toBeUndefined();
    const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
    expect(CapacitorUpdater.current).not.toHaveBeenCalled();
  });

  it('no falla si fetch lanza error', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('network')) as unknown as typeof fetch;

    await expect(service.checkForUpdate()).resolves.toBeUndefined();
  });
});
