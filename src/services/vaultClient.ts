import type { NotisElectronAPI } from '../types/notis';

export function isRunningInElectron(): boolean {
  return typeof window !== 'undefined' && typeof window.notisAPI !== 'undefined';
}

export function resolveVaultAssetUrl(href: string): string {
  const cleaned = href.replace(/^\.?\//, '');
  if (!cleaned.startsWith('assets/')) {
    return href;
  }
  const fileName = cleaned.slice('assets/'.length);
  return `notis-asset://assets/${encodeURIComponent(fileName)}`;
}

export function getVaultClient(): NotisElectronAPI {
  if (typeof window !== 'undefined' && window.notisAPI) {
    return window.notisAPI;
  }
  throw new Error('Notis yalnızca Electron masaüstü uygulaması içinde çalışır.');
}
