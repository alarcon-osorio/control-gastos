import { registerPlugin } from '@capacitor/core';

export type TokensBiometricos = {
  accessToken: string;
  refreshToken: string;
};

export interface BiometricSessionPlugin {
  isAvailable(): Promise<{ value: boolean }>;
  hasSession(): Promise<{ value: boolean }>;
  saveSession(options: TokensBiometricos): Promise<{ value: boolean }>;
  readSession(): Promise<TokensBiometricos>;
  clearSession(): Promise<{ value: boolean }>;
}

export const BiometricSession = registerPlugin<BiometricSessionPlugin>('BiometricSession');
