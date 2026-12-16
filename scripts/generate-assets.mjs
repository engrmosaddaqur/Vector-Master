import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodeRgbaToPng(width, height, rgba) {
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function blendPixel(buf, idx, r, g, b, a) {
  if (a <= 0) return;
  const sa = a / 255;
  const da = buf[idx + 3] / 255;
  const outA = sa + da * (1 - sa);
  if (outA <= 0) return;
  buf[idx] = Math.round((r * sa + buf[idx] * da * (1 - sa)) / outA);
  buf[idx + 1] = Math.round((g * sa + buf[idx + 1] * da * (1 - sa)) / outA);
  buf[idx + 2] = Math.round((b * sa + buf[idx + 2] * da * (1 - sa)) / outA);
  buf[idx + 3] = Math.round(outA * 255);
}

/**
 * Renders the original VECTOR MASTER emblem at arbitrary pixel size.
 */
export function renderVectorMasterIconRgba(size, transparentBackground = false) {
  const buf = Buffer.alloc(size * size * 4, 0);
  const s = size / 64;

  const roundRectSdf = (x, y, rx, ry, w, h, rad) => {
    const cx = rx + w / 2;
    const cy = ry + h / 2;
    const qx = Math.abs(x - cx) - (w / 2 - rad);
    const qy = Math.abs(y - cy) - (h / 2 - rad);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad;
  };

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const idx = (py * size + px) * 4;
      const x = px + 0.5;
      const y = py + 0.5;

      // 1. Background rounded badge (#121417 with #2C313A hairline)
      if (!transparentBackground) {
        const bgDist = roundRectSdf(x, y, 0, 0, size, size, 14 * s);
        if (bgDist <= 0.6) {
          const alpha = Math.max(0, Math.min(255, Math.round((0.6 - bgDist) * 255)));
          const isBorder = bgDist > -2.2 * s;
          blendPixel(
            buf,
            idx,
            isBorder ? 0x2c : 0x12,
            isBorder ? 0x31 : 0x14,
            isBorder ? 0x3a : 0x17,
            alpha
          );
        }
      }

      // 2. Primary Cyan Vector Chevron (16,46 -> 32,14 -> 48,46)
      const dLeft = distToSegment(x, y, 16 * s, 46 * s, 32 * s, 14 * s);
      const dRight = distToSegment(x, y, 32 * s, 14 * s, 48 * s, 46 * s);
      const strokeDist = Math.min(dLeft, dRight) - 2.3 * s;
      if (strokeDist <= 0.7) {
        const alpha = Math.max(0, Math.min(255, Math.round((0.7 - strokeDist) * 255)));
        blendPixel(buf, idx, 0x38, 0xbd, 0xf8, alpha);
      }

      // 3. Crossbar (22,36 -> 42,36)
      const barDist = distToSegment(x, y, 22 * s, 36 * s, 42 * s, 36 * s) - 1.7 * s;
      if (barDist <= 0.7) {
        const alpha = Math.max(0, Math.min(255, Math.round((0.7 - barDist) * 255)));
        blendPixel(buf, idx, 0xe2, 0xe8, 0xf0, alpha);
      }

      // 4. Apex Anchor Dot (32,14)
      const apexDist = Math.hypot(x - 32 * s, y - 14 * s) - 4.4 * s;
      if (apexDist <= 0.7) {
        const alpha = Math.max(0, Math.min(255, Math.round((0.7 - apexDist) * 255)));
        const isRing = apexDist > -1.6 * s;
        blendPixel(buf, idx, isRing ? 0xff : 0x0e, isRing ? 0xff : 0xa5, isRing ? 0xff : 0xe9, alpha);
      }

      // 5. Bottom Corner Anchor Squares
      for (const bx of [16 * s, 48 * s]) {
        const sqDist = roundRectSdf(x, y, bx - 3.2 * s, 46 * s - 3.2 * s, 6.4 * s, 6.4 * s, 1 * s);
        if (sqDist <= 0.7) {
          const alpha = Math.max(0, Math.min(255, Math.round((0.7 - sqDist) * 255)));
          const isOutline = sqDist > -1.7 * s;
          blendPixel(buf, idx, isOutline ? 0x38 : 0x12, isOutline ? 0xbd : 0x14, isOutline ? 0xf8 : 0x17, alpha);
        }
      }
    }
  }

  return buf;
}

function encodeRgbaToIcoBmpDib(size, rgba) {
  const andRowStride = Math.ceil(size / 32) * 4;
  const xorSize = size * size * 4;
  const andSize = andRowStride * size;
  const header = Buffer.alloc(40, 0);
  header.writeUInt32LE(40, 0); // biSize
  header.writeInt32LE(size, 4); // biWidth
  header.writeInt32LE(size * 2, 8); // biHeight (XOR + AND mask)
  header.writeUInt16LE(1, 12); // biPlanes
  header.writeUInt16LE(32, 14); // biBitCount
  header.writeUInt32LE(0, 16); // BI_RGB
  header.writeUInt32LE(xorSize + andSize, 20); // biSizeImage

  const xorBuf = Buffer.alloc(xorSize);
  const andBuf = Buffer.alloc(andSize, 0);

  for (let y = 0; y < size; y++) {
    const srcY = size - 1 - y; // ICO DIB rows are stored bottom-up
    for (let x = 0; x < size; x++) {
      const srcIdx = (srcY * size + x) * 4;
      const dstIdx = (y * size + x) * 4;
      const r = rgba[srcIdx];
      const g = rgba[srcIdx + 1];
      const b = rgba[srcIdx + 2];
      const a = rgba[srcIdx + 3];
      xorBuf[dstIdx] = b;
      xorBuf[dstIdx + 1] = g;
      xorBuf[dstIdx + 2] = r;
      xorBuf[dstIdx + 3] = a;
      if (a < 128) {
        const byteIdx = y * andRowStride + (x >> 3);
        andBuf[byteIdx] |= 0x80 >> (x & 7);
      }
    }
  }

  return Buffer.concat([header, xorBuf, andBuf]);
}

function buildIcoFromEntries(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // ICON
  header.writeUInt16LE(entries.length, 4);

  const dirEntries = [];
  let offset = 6 + entries.length * 16;

  for (const { size, data } of entries) {
    const dir = Buffer.alloc(16);
    dir[0] = size >= 256 ? 0 : size;
    dir[1] = size >= 256 ? 0 : size;
    dir[2] = 0;
    dir[3] = 0;
    dir.writeUInt16LE(1, 4);
    dir.writeUInt16LE(32, 6);
    dir.writeUInt32LE(data.length, 8);
    dir.writeUInt32LE(offset, 12);
    dirEntries.push(dir);
    offset += data.length;
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.data)]);
}

import { execFileSync } from 'node:child_process';

function resolveImageMagickBin() {
  const candidates = process.platform === 'win32' ? ['magick'] : ['magick', 'convert'];
  for (const bin of candidates) {
    try {
      execFileSync(bin, ['-version'], { stdio: 'ignore' });
      return bin;
    } catch {
      // try next candidate
    }
  }
  return null;
}

function main() {
  const root = process.cwd();
  fs.mkdirSync(path.join(root, 'desktop'), { recursive: true });
  fs.mkdirSync(path.join(root, 'public/icons'), { recursive: true });

  const uploadedLogo = path.join(root, 'public/assets/aistudio/Vector_Master_Gradient_Icon_c79e809e.png');
  const magickBin = resolveImageMagickBin();
  if (magickBin && fs.existsSync(uploadedLogo)) {
    try {
      execFileSync(magickBin, [uploadedLogo, '-resize', '512x512', '-strip', path.join(root, 'public/icons/icon-512.png')]);
      execFileSync(magickBin, [uploadedLogo, '-resize', '192x192', '-strip', path.join(root, 'public/icons/icon-192.png')]);
      execFileSync(magickBin, [
        uploadedLogo,
        '-resize',
        '392x392',
        '-background',
        'none',
        '-gravity',
        'center',
        '-extent',
        '512x512',
        '-strip',
        path.join(root, 'public/icons/foreground-512.png'),
      ]);
      fs.copyFileSync(path.join(root, 'public/icons/icon-512.png'), path.join(root, 'desktop/icon.png'));
      execFileSync(magickBin, [uploadedLogo, '-define', 'icon:auto-resize=256,48,32,16', path.join(root, 'desktop/icon.ico')]);
      console.log(`Generated desktop and mobile icons from uploaded brand logo (${magickBin}).`);
      return;
    } catch {
      // Fall through cleanly
    }
  }

  const requiredAssets = [
    'desktop/icon.ico',
    'desktop/icon.png',
    'public/icons/icon-512.png',
    'public/icons/icon-192.png',
    'public/icons/foreground-512.png',
  ];
  const allPresent = requiredAssets.every((rel) => {
    const abs = path.join(root, rel);
    return fs.existsSync(abs) && fs.statSync(abs).size > 4096;
  });
  if (allPresent) {
    console.log('Existing high-resolution brand icons already present; preserving committed assets.');
    return;
  }

  const icoSizes = [16, 32, 48, 256];
  const icoEntries = icoSizes.map((size) => {
    const rgba = renderVectorMasterIconRgba(size, false);
    return {
      size,
      data: size >= 256 ? encodeRgbaToPng(size, size, rgba) : encodeRgbaToIcoBmpDib(size, rgba),
    };
  });
  fs.writeFileSync(path.join(root, 'desktop/icon.ico'), buildIcoFromEntries(icoEntries));

  const png512 = encodeRgbaToPng(512, 512, renderVectorMasterIconRgba(512, false));
  const png192 = encodeRgbaToPng(192, 192, renderVectorMasterIconRgba(192, false));
  const fg512 = encodeRgbaToPng(512, 512, renderVectorMasterIconRgba(512, true));

  fs.writeFileSync(path.join(root, 'desktop/icon.png'), png512);
  fs.writeFileSync(path.join(root, 'public/icons/icon-512.png'), png512);
  fs.writeFileSync(path.join(root, 'public/icons/icon-192.png'), png192);
  fs.writeFileSync(path.join(root, 'public/icons/foreground-512.png'), fg512);

  console.log('Generated desktop/icon.ico, desktop/icon.png, and public/icons/*.png');
}

import { fileURLToPath } from 'node:url';

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
