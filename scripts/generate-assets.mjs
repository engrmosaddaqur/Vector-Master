import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
 * Fallback procedural emblem renderer used only if the committed brand assets
 * and ImageMagick are both unavailable.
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

      const dLeft = distToSegment(x, y, 16 * s, 46 * s, 32 * s, 14 * s);
      const dRight = distToSegment(x, y, 32 * s, 14 * s, 48 * s, 46 * s);
      const strokeDist = Math.min(dLeft, dRight) - 2.3 * s;
      if (strokeDist <= 0.7) {
        const alpha = Math.max(0, Math.min(255, Math.round((0.7 - strokeDist) * 255)));
        blendPixel(buf, idx, 0x38, 0xbd, 0xf8, alpha);
      }

      const barDist = distToSegment(x, y, 22 * s, 36 * s, 42 * s, 36 * s) - 1.7 * s;
      if (barDist <= 0.7) {
        const alpha = Math.max(0, Math.min(255, Math.round((0.7 - barDist) * 255)));
        blendPixel(buf, idx, 0xe2, 0xe8, 0xf0, alpha);
      }

      const apexDist = Math.hypot(x - 32 * s, y - 14 * s) - 4.4 * s;
      if (apexDist <= 0.7) {
        const alpha = Math.max(0, Math.min(255, Math.round((0.7 - apexDist) * 255)));
        const isRing = apexDist > -1.6 * s;
        blendPixel(buf, idx, isRing ? 0xff : 0x0e, isRing ? 0xff : 0xa5, isRing ? 0xff : 0xe9, alpha);
      }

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
  header.writeUInt32LE(40, 0);
  header.writeInt32LE(size, 4);
  header.writeInt32LE(size * 2, 8);
  header.writeUInt16LE(1, 12);
  header.writeUInt16LE(32, 14);
  header.writeUInt32LE(0, 16);
  header.writeUInt32LE(xorSize + andSize, 20);

  const xorBuf = Buffer.alloc(xorSize);
  const andBuf = Buffer.alloc(andSize, 0);

  for (let y = 0; y < size; y++) {
    const srcY = size - 1 - y;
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
  header.writeUInt16LE(1, 2);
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

function writeFaviconSvgFromPng(root, pngPath) {
  const base64 = fs.readFileSync(pngPath).toString('base64');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <title>VECTOR MASTER</title>
  <image href="data:image/png;base64,${base64}" x="0" y="0" width="64" height="64" preserveAspectRatio="xMidYMid meet" />
</svg>
`;
  fs.writeFileSync(path.join(root, 'public/favicon.svg'), svg);
}

function main() {
  const root = process.cwd();
  fs.mkdirSync(path.join(root, 'desktop'), { recursive: true });
  fs.mkdirSync(path.join(root, 'public/icons'), { recursive: true });

  const uploadedLogo = path.join(root, 'public/assets/aistudio/Vector_Master_Gradient_Icon_c79e809e.png');
  const magickBin = resolveImageMagickBin();
  if (magickBin && fs.existsSync(uploadedLogo)) {
    const tmpMaster = path.join(root, 'public/icons/.master-transparent.png');
    try {
      // Remove only the outer near-white canvas around the rounded squircle using a corner floodfill
      // (enclosed white pen nib and Bezier handle pixels inside the emblem stay untouched).
      execFileSync(magickBin, [
        uploadedLogo,
        '-alpha',
        'set',
        '-bordercolor',
        'white',
        '-border',
        '2',
        '-fuzz',
        '10%',
        '-fill',
        'none',
        '-draw',
        'color 0,0 floodfill',
        '-shave',
        '2x2',
        '-trim',
        '+repage',
        '-background',
        'none',
        '-gravity',
        'center',
        '-resize',
        '512x512',
        '-extent',
        '512x512',
        '-strip',
        tmpMaster,
      ]);

      const icon512Path = path.join(root, 'public/icons/icon-512.png');
      const icon192Path = path.join(root, 'public/icons/icon-192.png');
      const icon64Path = path.join(root, 'public/icons/icon-64.png');
      const fg512Path = path.join(root, 'public/icons/foreground-512.png');
      const desktopPngPath = path.join(root, 'desktop/icon.png');
      const desktopIcoPath = path.join(root, 'desktop/icon.ico');
      const faviconIcoPath = path.join(root, 'public/favicon.ico');

      fs.copyFileSync(tmpMaster, icon512Path);
      execFileSync(magickBin, [tmpMaster, '-resize', '192x192', '-strip', icon192Path]);
      execFileSync(magickBin, [tmpMaster, '-resize', '64x64', '-strip', icon64Path]);
      execFileSync(magickBin, [
        tmpMaster,
        '-resize',
        '360x360',
        '-background',
        'none',
        '-gravity',
        'center',
        '-extent',
        '512x512',
        '-strip',
        fg512Path,
      ]);
      fs.copyFileSync(icon512Path, desktopPngPath);
      execFileSync(magickBin, [tmpMaster, '-define', 'icon:auto-resize=256,128,64,48,32,16', desktopIcoPath]);
      execFileSync(magickBin, [tmpMaster, '-define', 'icon:auto-resize=48,32,16', faviconIcoPath]);
      writeFaviconSvgFromPng(root, icon64Path);

      console.log(`Generated unified transparent-corner app and file icons from brand logo (${magickBin}).`);
      return;
    } catch (err) {
      console.warn('ImageMagick icon generation failed, falling back:', err?.message || err);
    } finally {
      if (fs.existsSync(tmpMaster)) {
        try {
          fs.unlinkSync(tmpMaster);
        } catch {
          // ignore cleanup failure
        }
      }
    }
  }

  const requiredAssets = [
    'desktop/icon.ico',
    'desktop/icon.png',
    'public/icons/icon-512.png',
    'public/icons/icon-192.png',
    'public/icons/icon-64.png',
    'public/icons/foreground-512.png',
    'public/favicon.ico',
    'public/favicon.svg',
  ];
  const allPresent = requiredAssets.every((rel) => {
    const abs = path.join(root, rel);
    return fs.existsSync(abs) && fs.statSync(abs).size > 2048;
  });
  if (allPresent) {
    console.log('Existing unified brand icons already present; preserving committed assets.');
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
  fs.writeFileSync(
    path.join(root, 'public/favicon.ico'),
    buildIcoFromEntries(
      [16, 32, 48].map((size) => ({
        size,
        data: encodeRgbaToIcoBmpDib(size, renderVectorMasterIconRgba(size, false)),
      }))
    )
  );

  const png512 = encodeRgbaToPng(512, 512, renderVectorMasterIconRgba(512, false));
  const png192 = encodeRgbaToPng(192, 192, renderVectorMasterIconRgba(192, false));
  const png64 = encodeRgbaToPng(64, 64, renderVectorMasterIconRgba(64, false));
  const fg512 = encodeRgbaToPng(512, 512, renderVectorMasterIconRgba(512, true));

  fs.writeFileSync(path.join(root, 'desktop/icon.png'), png512);
  fs.writeFileSync(path.join(root, 'public/icons/icon-512.png'), png512);
  fs.writeFileSync(path.join(root, 'public/icons/icon-192.png'), png192);
  fs.writeFileSync(path.join(root, 'public/icons/icon-64.png'), png64);
  fs.writeFileSync(path.join(root, 'public/icons/foreground-512.png'), fg512);
  writeFaviconSvgFromPng(root, path.join(root, 'public/icons/icon-64.png'));

  console.log('Generated fallback desktop/icon.ico, desktop/icon.png, public/favicon.*, and public/icons/*.png');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
