import {
  APP_INITIALIZER,
  ApplicationConfig,
  Provider,
  provideBrowserGlobalErrorListeners,
  provideZoneChangeDetection,
} from '@angular/core';
import { provideRouter, withInMemoryScrolling } from '@angular/router';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { routes } from './app.routes';
import { AuthService } from './services/auth.service';
import { BiometricSessionService } from './services/biometric-session.service';

/** Espera a que Supabase resuelva la sesión antes de renderizar la app. */
function initAuth(auth: AuthService): () => Promise<void> {
  return () => auth.listo();
}

function initBiometrico(biometrica: BiometricSessionService): () => Promise<void> {
  return () => biometrica.iniciar();
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes, withInMemoryScrolling({ anchorScrolling: 'enabled' })),
    provideHttpClient(withFetch()),
    {
      provide: APP_INITIALIZER,
      useFactory: initAuth,
      deps: [AuthService],
      multi: true,
    } as Provider,
    {
      provide: APP_INITIALIZER,
      useFactory: initBiometrico,
      deps: [BiometricSessionService],
      multi: true,
    } as Provider,
  ],
};
