import { Component, OnInit, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { BiometricSessionService } from './services/biometric-session.service';
import { OtaUpdateService } from './services/ota-update.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: `
    @if (biometrica.requiereDesbloqueo()) {
      <div class="unlock" role="dialog" aria-modal="true" aria-label="Desbloquear Gastos">
        <div class="unlock-card">
          <div class="unlock-icon" aria-hidden="true">◉</div>
          <h1>Bienvenido de nuevo</h1>
          <p>Usa Face ID para entrar en Gastos.</p>
          @if (biometrica.mensaje()) {
            <p class="unlock-error" role="alert">{{ biometrica.mensaje() }}</p>
          }
          <button
            type="button"
            class="unlock-primary"
            [disabled]="biometrica.desbloqueando()"
            (click)="biometrica.desbloquear()"
          >
            {{ biometrica.desbloqueando() ? 'Desbloqueando…' : 'Desbloquear con Face ID' }}
          </button>
          <button type="button" class="unlock-secondary" (click)="biometrica.usarPassword()">
            Usar contraseña
          </button>
        </div>
      </div>
    } @else {
      <router-outlet />
    }
  `,
  styleUrl: './app.css',
})
export class App implements OnInit {
  readonly biometrica = inject(BiometricSessionService);
  private readonly ota = inject(OtaUpdateService);

  ngOnInit(): void {
    if (this.biometrica.requiereDesbloqueo()) {
      void this.biometrica.desbloquear();
    }

    // Confirma primero que el bundle actual arrancó correctamente.
    // Solo después consulta si existe una actualización OTA.
    void this.ota.confirmarAppLista().then(() => this.ota.checkForUpdate());
  }
}
