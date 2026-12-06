import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = process.cwd();
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf-8'));

const version = pkg.version || '1.0.0';
const unpackedDir = path.join(root, 'release', 'linux-unpacked');
const stubSource = path.join(root, 'scripts', 'linux-portable-stub.c');
const outFile = path.join(root, 'release', `Notis-${version}-Linux-Portable`);

if (!fs.existsSync(path.join(unpackedDir, 'notis'))) {
  console.error('Hata: release/linux-unpacked/notis bulunamadı. Önce electron-builder --linux dir çalıştırın.');
  process.exit(1);
}

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'notis-linux-pkg-'));

try {
  const stubBin = path.join(tempDir, 'stub');
  const payloadTarGz = path.join(tempDir, 'payload.tar.gz');

  console.log('1/3 Statik Linux ELF başlatıcı derleniyor (sıfır FUSE / sıfır GLIBC bağımlılığı)…');
  execFileSync(
    'gcc',
    ['-static', '-no-pie', '-O2', '-s', '-Wall', '-Wextra', '-o', stubBin, stubSource],
    { stdio: 'inherit' },
  );

  console.log('2/3 Uygulama paketi sıkıştırılıyor (.tar.gz)…');
  execFileSync(
    'tar',
    ['-C', unpackedDir, '-czf', payloadTarGz, '.'],
    {
      stdio: 'inherit',
      env: { ...process.env, GZIP: '-6' },
    },
  );

  console.log('3/3 Tek dosya taşınabilir Linux çalıştırılabilir paketi birleştiriliyor…');
  const stubStat = fs.statSync(stubBin);
  const payloadStat = fs.statSync(payloadTarGz);

  // Hash payload for deterministic cache invalidation across builds
  const hash = crypto.createHash('sha256');
  const payloadFd = fs.openSync(payloadTarGz, 'r');
  try {
    const chunk = Buffer.allocUnsafe(1024 * 1024);
    let readBytes = 0;
    while ((readBytes = fs.readSync(payloadFd, chunk, 0, chunk.length, null)) > 0) {
      hash.update(chunk.subarray(0, readBytes));
    }
  } finally {
    fs.closeSync(payloadFd);
  }
  const buildId = hash.digest('hex').slice(0, 16);

  // Construct 64-byte trailer
  const trailer = Buffer.alloc(64, 0);
  trailer.write('NOTIS_PORTABLE1', 0, 'ascii');
  trailer.writeBigUInt64LE(BigInt(stubStat.size), 16);
  trailer.writeBigUInt64LE(BigInt(payloadStat.size), 24);
  trailer.write(buildId, 32, 16, 'ascii');
  trailer.write(version.slice(0, 15), 48, 15, 'ascii');

  // Stream stub + payload + trailer into final single binary
  const outFd = fs.openSync(outFile, 'w', 0o755);
  try {
    const appendFile = (srcPath) => {
      const fd = fs.openSync(srcPath, 'r');
      try {
        const buf = Buffer.allocUnsafe(1024 * 1024);
        let n = 0;
        while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
          fs.writeSync(outFd, buf, 0, n);
        }
      } finally {
        fs.closeSync(fd);
      }
    };
    appendFile(stubBin);
    appendFile(payloadTarGz);
    fs.writeSync(outFd, trailer);
  } finally {
    fs.closeSync(outFd);
  }

  fs.chmodSync(outFile, 0o755);
  const finalSizeMb = (fs.statSync(outFile).size / (1024 * 1024)).toFixed(1);
  console.log(
    `Linux taşınabilir tek dosya hazır: ${path.relative(root, outFile)} (${finalSizeMb} MB, build=${buildId})`,
  );
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
