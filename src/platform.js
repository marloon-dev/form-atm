import { Capacitor } from '@capacitor/core';

export function isTauri() {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}
export function isNative() {
  return Capacitor.isNativePlatform();
}
export function platformName() {
  if (isTauri()) return 'macos';
  if (isNative()) return Capacitor.getPlatform(); // 'ios' | 'android'
  return 'web';
}
