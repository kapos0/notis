import fs from 'node:fs';
import path from 'node:path';

export const PORTABLE_DATA_DIR_NAME = 'Notis-Data';
export const PORTABLE_VAULT_DIR_NAME = 'Notis-Kasa';
export const CONFIG_FILE_NAME = 'notis-config.json';

export interface PortableEnvironmentInput {
  env: NodeJS.ProcessEnv;
  isPackaged: boolean;
  execPath: string;
  userDataPath: string;
  documentsPath: string;
}

export interface PortablePaths {
  isPortable: boolean;
  portableRoot?: string;
  configFile: string;
  defaultVaultPath: string;
}

function isDirectoryWritable(dirPath: string): boolean {
  try {
    const stat = fs.statSync(dirPath);
    if (!stat.isDirectory()) return false;
    fs.accessSync(dirPath, fs.constants.W_OK | fs.constants.R_OK);
    // Double-check actual write capability (important on Windows/FAT/exFAT/ACLs)
    const probe = path.join(dirPath, `.notis-write-test-${process.pid}-${Date.now()}`);
    fs.writeFileSync(probe, '');
    fs.unlinkSync(probe);
    return true;
  } catch {
    return false;
  }
}

export function detectPortableRoot(input: Pick<PortableEnvironmentInput, 'env' | 'isPackaged' | 'execPath'>): string | null {
  const explicitDir = input.env.NOTIS_PORTABLE_DIR?.trim();
  if (explicitDir) {
    return path.resolve(explicitDir);
  }

  const winPortableDir = input.env.PORTABLE_EXECUTABLE_DIR?.trim();
  if (winPortableDir) {
    return path.resolve(winPortableDir);
  }

  const appImagePath = input.env.APPIMAGE?.trim();
  if (appImagePath) {
    return path.resolve(path.dirname(appImagePath));
  }

  if (input.isPackaged && input.execPath) {
    const execDir = path.resolve(path.dirname(input.execPath));
    const companionData = path.join(execDir, PORTABLE_DATA_DIR_NAME);
    if (fs.existsSync(companionData)) {
      return execDir;
    }
  }

  return null;
}

export function resolvePortablePaths(input: PortableEnvironmentInput): PortablePaths {
  const detectedRoot = detectPortableRoot(input);

  if (detectedRoot && isDirectoryWritable(detectedRoot)) {
    const dataDir = path.join(detectedRoot, PORTABLE_DATA_DIR_NAME);
    return {
      isPortable: true,
      portableRoot: detectedRoot,
      configFile: path.join(dataDir, CONFIG_FILE_NAME),
      defaultVaultPath: path.join(dataDir, PORTABLE_VAULT_DIR_NAME),
    };
  }

  return {
    isPortable: false,
    configFile: path.join(input.userDataPath, CONFIG_FILE_NAME),
    defaultVaultPath: path.join(input.documentsPath, 'Notis'),
  };
}

/**
 * Serializes a vault path for config storage. If running in portable mode and
 * the vault lives inside portableRoot, stores a portable POSIX relative path
 * (prefixed with "./") so moving a USB drive across drive letters or OSes
 * keeps working automatically.
 */
export function serializeVaultPath(absVaultPath: string, portableRoot?: string): string {
  const resolvedVault = path.resolve(absVaultPath);
  if (!portableRoot) return resolvedVault;

  const resolvedRoot = path.resolve(portableRoot);
  const rel = path.relative(resolvedRoot, resolvedVault);
  const isInsideRoot =
    rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));

  if (!isInsideRoot) return resolvedVault;

  const posixRel = rel.split(path.sep).join('/');
  return posixRel ? `./${posixRel}` : '.';
}

/**
 * Resolves a stored vault path back to an absolute path on the current machine.
 */
export function resolveStoredVaultPath(
  storedPath: string | undefined,
  defaultVaultPath: string,
  portableRoot?: string,
): string {
  const trimmed = storedPath?.trim();
  if (!trimmed) return path.resolve(defaultVaultPath);

  if (portableRoot && (trimmed === '.' || trimmed.startsWith('./') || trimmed.startsWith('.\\'))) {
    const normalizedSegments = trimmed
      .replace(/^\.[\\/]/, '')
      .split(/[\\/]/)
      .filter(Boolean);
    return path.resolve(portableRoot, ...normalizedSegments);
  }

  return path.resolve(trimmed);
}
