import { Injectable, inject, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { BiometricSession } from 'capacitor-biometric-session';
import { SUPABASE } from './supabase.client';

@Injectable({ providedIn: 'root' })
export class BiometricSessionService {
  private readonly supabase = inject(SUPABASE);
  readonly nativo = Capacitor.isNativePlatform();
  readonly requiereDesbloqueo = signal(false);
  readonly desbloqueando = signal(false);
  readonly mensaje = signal('');

  async iniciar(): Promise<void> {
    if (!this.nativo) return;
    try {
      const resultado = await BiometricSession.hasSession();
      this.requiereDesbloqueo.set(resultado.value);
    } catch {
      this.requiereDesbloqueo.set(false);
    }
  }

  async guardarSesion(): Promise<void> {
    if (!this.nativo) return;
    try {
      const { data } = await this.supabase.auth.getSession();
      if (!data.session) return;
      await BiometricSession.saveSession({
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
      });
    } catch {
      return;
    }
  }

  async desbloquear(): Promise<void> {
    if (!this.nativo || this.desbloqueando() || !this.requiereDesbloqueo()) return;
    this.desbloqueando.set(true);
    this.mensaje.set('');
    try {
      const tokens = await BiometricSession.readSession();
      const { error } = await this.supabase.auth.setSession({
        access_token: tokens.accessToken,
        refresh_token: tokens.refreshToken,
      });
      if (error) throw error;
      this.requiereDesbloqueo.set(false);
    } catch (error: unknown) {
      this.mensaje.set(this.describeError(error));
      this.requiereDesbloqueo.set(true);
    } finally {
      this.desbloqueando.set(false);
    }
  }

  async usarPassword(): Promise<void> {
    await this.limpiar();
    await this.supabase.auth.signOut();
    this.requiereDesbloqueo.set(false);
    this.mensaje.set('');
  }

  async limpiar(): Promise<void> {
    if (!this.nativo) return;
    try {
      await BiometricSession.clearSession();
    } catch {
      return;
    }
  }

  private describeError(error: unknown): string {
    const detalle = error instanceof Error ? error.message : String(error);
    const lower = detalle.toLowerCase();
    if (lower.includes('cancel') || lower.includes('canceled') || lower.includes('cancelled')) {
      return 'Face ID se canceló. Vuelve a intentarlo o usa tu contraseña.';
    }
    if (lower.includes('passcode') || lower.includes('fallback')) {
      return 'Usa el código del dispositivo o vuelve a intentarlo con Face ID.';
    }
    return 'No se pudo desbloquear con Face ID. Vuelve a intentarlo.';
  }
}
