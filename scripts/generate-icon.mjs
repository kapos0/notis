import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

/**
 * Generates a crisp 512x512 desktop application icon (build/icon.png + build/icon.svg)
 * for Notis using pure Node.js so electron-builder packages a real icon on macOS,
 * Windows, and Linux without external image-tool dependencies.
 */
const root = process.cwd();
const buildDir = path.join(root, 'build');
fs.mkdirSync(buildDir, { recursive: true });

const svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect x="24" y="24" width="464" height="464" rx="108" fill="#1A1918" />
  <rect x="40" y="40" width="432" height="432" rx="94" fill="none" stroke="#2F333E" stroke-width="4" />
  <path d="M148 372V140h46l124 162V140h46v232h-44L194 208v164h-46z" fill="#FAF9F6" />
  <rect x="334" y="330" width="38" height="42" rx="8" fill="#3B82F6" />
</svg>
`;
fs.writeFileSync(path.join(buildDir, 'icon.svg'), svgMarkup, 'utf-8');

const size = 512;
const raw = Buffer.alloc((size * 4 + 1) * size);

function blendPixel(x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= size || y >= size || a <= 0) return;
  const idx = y * (size * 4 + 1) + 1 + x * 4;
  const srcA = a / 255;
  const dstA = raw[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) return;
  raw[idx] = Math.round((r * srcA + raw[idx] * dstA * (1 - srcA)) / outA);
  raw[idx + 1] = Math.round((g * srcA + raw[idx + 1] * dstA * (1 - srcA)) / outA);
  raw[idx + 2] = Math.round((b * srcA + raw[idx + 2] * dstA * (1 - srcA)) / outA);
  raw[idx + 3] = Math.round(outA * 255);
}

function roundedRectSignedDist(px, py, x0, y0, x1, y1, radius) {
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const hx = (x1 - x0) / 2 - radius;
  const hy = (y1 - y0) / 2 - radius;
  const dx = Math.abs(px - cx) - hx;
  const dy = Math.abs(py - cy) - hy;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - radius;
}

function pointToSegmentDist(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const c1 = wx * vx + wy * vy;
  if (c1 <= 0) return Math.hypot(px - ax, py - ay);
  const c2 = vx * vx + vy * vy;
  if (c2 <= c1) return Math.hypot(px - bx, py - by);
  const t = c1 / c2;
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

for (let y = 0; y < size; y++) {
  raw[y * (size * 4 + 1)] = 0;
  for (let x = 0; x < size; x++) {
    const px = x + 0.5;
    const py = y + 0.5;

    // 1. Rounded editorial obsidian tile
    const tileDist = roundedRectSignedDist(px, py, 24, 24, 488, 488, 108);
    if (tileDist <= 1) {
      const alpha = Math.max(0, Math.min(1, 0.5 - tileDist)) * 255;
      blendPixel(x, y, 26, 25, 24, alpha);
    }

    // 2. Subtle inner hairline ring
    const borderDist = Math.abs(roundedRectSignedDist(px, py, 40, 40, 472, 472, 94)) - 2;
    if (borderDist <= 1 && tileDist <= 0) {
      const alpha = Math.max(0, Math.min(1, 0.5 - borderDist)) * 255;
      blendPixel(x, y, 52, 56, 68, alpha);
    }

    // 3. Geometric "N" monogram (left stem, right stem, diagonal)
    const leftStem = roundedRectSignedDist(px, py, 148, 140, 194, 372, 6);
    const rightStem = roundedRectSignedDist(px, py, 318, 140, 364, 316, 6);
    const diagDist = pointToSegmentDist(px, py, 174, 166, 340, 344) - 22;
    const nDist = Math.min(leftStem, rightStem, diagDist);
    if (nDist <= 1 && py >= 140 && py <= 372 && px >= 148 && px <= 364) {
      const alpha = Math.max(0, Math.min(1, 0.5 - nDist)) * 255;
      blendPixel(x, y, 250, 249, 246, alpha);
    }

    // 4. Cobalt editorial accent block (bottom-right of N)
    const accentDist = roundedRectSignedDist(px, py, 318, 328, 364, 372, 8);
    if (accentDist <= 1) {
      const alpha = Math.max(0, Math.min(1, 0.5 - accentDist)) * 255;
      blendPixel(x, y, 59, 130, 246, alpha);
    }
  }
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(size, 0);
ihdr.writeUInt32BE(size, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;

const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  pngChunk('IHDR', ihdr),
  pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
  pngChunk('IEND', Buffer.alloc(0)),
]);

fs.writeFileSync(path.join(buildDir, 'icon.png'), png);
console.log('Notis masaüstü uygulama simgesi oluşturuldu: build/icon.png (512x512)');
