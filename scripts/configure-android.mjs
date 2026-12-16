import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const root = process.cwd();
const androidResDir = path.join(root, 'android/app/src/main/res');
const manifestPath = path.join(root, 'android/app/src/main/AndroidManifest.xml');

if (!fs.existsSync(androidResDir)) {
  console.log('Android platform directory not present yet; skipping Android customization.');
  process.exit(0);
}

// Re-use generator helper from generate-assets.mjs via dynamic import if available
const { renderVectorMasterIconRgba } = await import('./generate-assets.mjs').catch(() => ({ renderVectorMasterIconRgba: null }));

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const t = Buffer.from(type, 'ascii');
  const l = Buffer.alloc(4);
  l.writeUInt32BE(data.length, 0);
  const c = Buffer.alloc(4);
  c.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([l, t, data, c]);
}

function encodePng(w, h, rgba) {
  const stride = w * 4 + 1;
  const raw = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// 1. Write adaptive launcher mipmaps
if (renderVectorMasterIconRgba) {
  const legacyDrawables = [
    path.join(androidResDir, 'drawable', 'ic_launcher_background.xml'),
    path.join(androidResDir, 'drawable', 'ic_launcher_foreground.xml'),
    path.join(androidResDir, 'drawable-v24', 'ic_launcher_foreground.xml'),
    path.join(androidResDir, 'drawable-anydpi-v24', 'ic_launcher_foreground.xml'),
  ];
  for (const filePath of legacyDrawables) {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }

  const densities = [
    { dir: 'mipmap-mdpi', size: 48, fgSize: 108 },
    { dir: 'mipmap-hdpi', size: 72, fgSize: 162 },
    { dir: 'mipmap-xhdpi', size: 96, fgSize: 216 },
    { dir: 'mipmap-xxhdpi', size: 144, fgSize: 324 },
    { dir: 'mipmap-xxxhdpi', size: 192, fgSize: 432 },
  ];

  const brandFull = path.join(root, 'public/icons/icon-512.png');
  const brandFg = path.join(root, 'public/icons/foreground-512.png');
  const uploadedLogo = path.join(root, 'public/assets/aistudio/Vector_Master_Gradient_Icon_c79e809e.png');
  const magickBin = (() => {
    for (const bin of process.platform === 'win32' ? ['magick'] : ['magick', 'convert']) {
      try {
        execFileSync(bin, ['-version'], { stdio: 'ignore' });
        return bin;
      } catch {
        // continue
      }
    }
    return null;
  })();

  const srcFull = fs.existsSync(brandFull) ? brandFull : uploadedLogo;
  const srcFg = fs.existsSync(brandFg) ? brandFg : srcFull;
  let generatedBrandMipmaps = false;

  if (magickBin && fs.existsSync(srcFull)) {
    try {
      for (const d of densities) {
        const outDir = path.join(androidResDir, d.dir);
        fs.mkdirSync(outDir, { recursive: true });
        execFileSync(magickBin, [srcFull, '-resize', `${d.size}x${d.size}`, '-strip', path.join(outDir, 'ic_launcher.png')]);
        execFileSync(magickBin, [srcFull, '-resize', `${d.size}x${d.size}`, '-strip', path.join(outDir, 'ic_launcher_round.png')]);
        execFileSync(magickBin, [srcFg, '-resize', `${d.fgSize}x${d.fgSize}`, '-strip', path.join(outDir, 'ic_launcher_foreground.png')]);
      }
      generatedBrandMipmaps = true;
    } catch {
      generatedBrandMipmaps = false;
    }
  }

  if (!generatedBrandMipmaps) {
    for (const d of densities) {
      const outDir = path.join(androidResDir, d.dir);
      fs.mkdirSync(outDir, { recursive: true });
      const fullPng = encodePng(d.size, d.size, renderVectorMasterIconRgba(d.size, false));
      const fgPng = encodePng(d.fgSize, d.fgSize, renderVectorMasterIconRgba(d.fgSize, true));
      fs.writeFileSync(path.join(outDir, 'ic_launcher.png'), fullPng);
      fs.writeFileSync(path.join(outDir, 'ic_launcher_round.png'), fullPng);
      fs.writeFileSync(path.join(outDir, 'ic_launcher_foreground.png'), fgPng);
    }
  }

  const anyDpiDir = path.join(androidResDir, 'mipmap-anydpi-v26');
  fs.mkdirSync(anyDpiDir, { recursive: true });
  const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <background android:drawable="@color/ic_launcher_background"/>
  <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;
  fs.writeFileSync(path.join(anyDpiDir, 'ic_launcher.xml'), adaptiveXml);
  fs.writeFileSync(path.join(anyDpiDir, 'ic_launcher_round.xml'), adaptiveXml);

  const valuesDir = path.join(androidResDir, 'values');
  fs.mkdirSync(valuesDir, { recursive: true });
  for (const entry of fs.readdirSync(valuesDir)) {
    if (entry.endsWith('.xml') && entry !== 'ic_launcher_background.xml') {
      const xmlPath = path.join(valuesDir, entry);
      const xmlText = fs.readFileSync(xmlPath, 'utf8');
      if (xmlText.includes('name="ic_launcher_background"')) {
        const cleaned = xmlText.replace(/\s*<color\s+name="ic_launcher_background">[^<]*<\/color>/g, '');
        fs.writeFileSync(xmlPath, cleaned);
      }
    }
  }
  fs.writeFileSync(
    path.join(valuesDir, 'ic_launcher_background.xml'),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <color name="ic_launcher_background">#121417</color>\n</resources>\n`
  );
  console.log('Configured Android adaptive launcher icons.');
}

// 2. Inject .vmp file association intent-filter into AndroidManifest.xml
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  if (!manifest.includes('pathPattern=".*\\\\.vmp"')) {
    const vmpIntentFilter = `
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="file" />
                <data android:scheme="content" />
                <data android:host="*" />
                <data android:mimeType="*/*" />
                <data android:pathPattern=".*\\\\.vmp" />
            </intent-filter>`;
    manifest = manifest.replace('</activity>', `${vmpIntentFilter}\n        </activity>`);
    fs.writeFileSync(manifestPath, manifest);
    console.log('Added .vmp intent-filter to AndroidManifest.xml');
  }
}
