import type { NotisElectronAPI } from '../types/notis';

export function isRunningInElectron(): boolean {
  return typeof window !== 'undefined' && typeof window.notisAPI !== 'undefined';
}

export function resolveVaultAssetUrl(href: string): string {
  const cleaned = href.trim().replace(/^(?:\.\.?\/)+/, '');
  if (!cleaned.startsWith('assets/')) {
    return href;
  }
  const rawFileName = cleaned.slice('assets/'.length);
  let decodedName = rawFileName;
  try {
    decodedName = decodeURIComponent(rawFileName);
  } catch {
    decodedName = rawFileName;
  }
  return `notis-asset://assets/${encodeURIComponent(decodedName)}`;
}

export function resolveVaultFileUrl(relativePath: string, cacheBust?: number): string {
  const normalized = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const encodedPath = normalized
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  const suffix = typeof cacheBust === 'number' ? `?v=${cacheBust}` : '';
  return `notis-asset://vault/${encodedPath}${suffix}`;
}

export function getVaultClient(): NotisElectronAPI {
  if (typeof window !== 'undefined' && window.notisAPI) {
    return window.notisAPI;
  }
  throw new Error('Notis yalnızca Electron masaüstü uygulaması içinde çalışır.');
}
