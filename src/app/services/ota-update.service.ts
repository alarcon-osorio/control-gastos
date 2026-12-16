import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';

/**
 * Servicio de actualización OTA (Over-The-Air) para la app Capacitor.
 *
 * Confirma el arranque del bundle activo antes de consultar el manifiesto.
 * Si existe una versión nueva, la descarga y la activa mediante Capgo.
 */
@Injectable({ providedIn: 'root' })
export class OtaUpdateService {
  private readonly manifestUrl = 'https://control-gastos-seven-beige.vercel.app/updates/manifest.json';

  async confirmarAppLista(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;

    try {
      await CapacitorUpdater.notifyAppReady();
      console.info('[OTA] Bundle actual confirmado como funcional.');
    } catch (error) {
      console.warn('[OTA] No se pudo confirmar el arranque del bundle:', error);
    }
  }

  async checkForUpdate(): Promise<void> {
    // Las actualizaciones OTA solo aplican dentro del contenedor nativo.
    if (!Capacitor.isNativePlatform()) return;

    try {
      const res = await fetch(this.manifestUrl, { cache: 'no-store' });
      if (!res.ok) {
        console.warn('[OTA] Manifiesto no disponible:', res.status);
        return;
      }

      const manifest = (await res.json()) as { version?: string; url?: string; checksum?: string };
      if (!manifest.version || !manifest.url || !manifest.checksum) {
        console.warn('[OTA] El manifiesto no contiene version, url y checksum.');
        return;
      }

      const current = await CapacitorUpdater.current();
      const currentVersion = current?.bundle?.version ?? 'builtin';

      if (manifest.version === currentVersion) return;

      const bundle = await CapacitorUpdater.download({
        url: manifest.url,
        version: manifest.version,
        checksum: manifest.checksum,
      });

      await CapacitorUpdater.set({ id: bundle.id });
      console.info('[OTA] Bundle descargado y activado:', manifest.version);
    } catch (error) {
      console.warn('[OTA] Update failed:', error);
    }
  }
}
