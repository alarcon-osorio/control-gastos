import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { SUPABASE } from './services/supabase.client';
import { BiometricSessionService } from './services/biometric-session.service';
import { crearSupabaseMock } from '../testing/supabase-mock';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), { provide: SUPABASE, useValue: crearSupabaseMock().client }],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render a router outlet', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('router-outlet')).toBeTruthy();
  });

  it('muestra el desbloqueo biométrico en lugar del router outlet', () => {
    TestBed.inject(BiometricSessionService).requiereDesbloqueo.set(true);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Usa Face ID para entrar en Gastos.');
    expect(compiled.querySelector('router-outlet')).toBeNull();
  });
});
