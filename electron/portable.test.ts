import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  PORTABLE_DATA_DIR_NAME,
  PORTABLE_VAULT_DIR_NAME,
  resolvePortablePaths,
  resolveStoredVaultPath,
  serializeVaultPath,
} from './portable';

test('resolvePortablePaths uses NOTIS_PORTABLE_DIR and PORTABLE_EXECUTABLE_DIR when writable', async () => {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'notis-portable-'));
  try {
    const linuxPortable = resolvePortablePaths({
      env: { NOTIS_PORTABLE_DIR: tempRoot },
      isPackaged: true,
      execPath: '/tmp/extracted/notis',
      userDataPath: '/tmp/userData',
      documentsPath: '/tmp/Documents',
    });

    assert.equal(linuxPortable.isPortable, true);
    assert.equal(linuxPortable.portableRoot, tempRoot);
    assert.equal(
      linuxPortable.configFile,
      path.join(tempRoot, PORTABLE_DATA_DIR_NAME, 'notis-config.json'),
    );
    assert.equal(
      linuxPortable.defaultVaultPath,
      path.join(tempRoot, PORTABLE_DATA_DIR_NAME, PORTABLE_VAULT_DIR_NAME),
    );

    const winPortable = resolvePortablePaths({
      env: { PORTABLE_EXECUTABLE_DIR: tempRoot },
      isPackaged: true,
      execPath: 'C:\\Temp\\Notis.exe',
      userDataPath: '/tmp/userData',
      documentsPath: '/tmp/Documents',
    });
    assert.equal(winPortable.isPortable, true);
    assert.equal(winPortable.portableRoot, tempRoot);
  } finally {
    await fs.rm(tempRoot, { recursive: true, force: true });
  }
});

test('resolvePortablePaths falls back to standard OS paths when not portable or non-existent dir', () => {
  const fallback = resolvePortablePaths({
    env: {},
    isPackaged: false,
    execPath: '/usr/bin/electron',
    userDataPath: '/home/user/.config/Notis',
    documentsPath: '/home/user/Documents',
  });

  assert.equal(fallback.isPortable, false);
  assert.equal(fallback.portableRoot, undefined);
  assert.equal(fallback.configFile, path.join('/home/user/.config/Notis', 'notis-config.json'));
  assert.equal(fallback.defaultVaultPath, path.join('/home/user/Documents', 'Notis'));

  const unwritable = resolvePortablePaths({
    env: { NOTIS_PORTABLE_DIR: '/nonexistent-notis-portable-dir-12345' },
    isPackaged: true,
    execPath: '/tmp/notis',
    userDataPath: '/home/user/.config/Notis',
    documentsPath: '/home/user/Documents',
  });
  assert.equal(unwritable.isPortable, false);
});

test('serializeVaultPath and resolveStoredVaultPath keep relative USB/portable paths cross-platform', () => {
  const usbRoot = path.resolve('/media/usb/Notis');
  const insideVault = path.join(usbRoot, 'Notis-Data', 'Notis-Kasa');
  const outsideVault = path.resolve('/home/user/MyOtherNotes');

  const storedInside = serializeVaultPath(insideVault, usbRoot);
  assert.equal(storedInside, './Notis-Data/Notis-Kasa');

  // Reopen on another machine where USB is mounted at a different path
  const otherMachineUsb = path.resolve('/mnt/drive-g/Notis');
  const resolvedOnOtherMachine = resolveStoredVaultPath(
    storedInside,
    path.join(otherMachineUsb, 'Notis-Data', 'Notis-Kasa'),
    otherMachineUsb,
  );
  assert.equal(resolvedOnOtherMachine, path.join(otherMachineUsb, 'Notis-Data', 'Notis-Kasa'));

  // External vault path stays absolute
  const storedOutside = serializeVaultPath(outsideVault, usbRoot);
  assert.equal(storedOutside, outsideVault);
  assert.equal(resolveStoredVaultPath(storedOutside, insideVault, usbRoot), outsideVault);
});
