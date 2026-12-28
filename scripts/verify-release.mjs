/**
 * Release Readiness Audit Script (Windows, macOS, Android & Offline PWA).
 * Usage: node scripts/verify-release.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const requiredFiles = [
  'public/manifest.webmanifest',
  'public/sw.js',
  'public/favicon.ico',
  'public/favicon.svg',
  'public/icons/icon-64.png',
  'public/icons/icon-192.png',
  'public/icons/icon-512.png',
  'public/icons/foreground-512.png',
  'public/fonts/NotoSans-Regular.ttf',
  'public/fonts/NotoSans-Bold.ttf',
  'public/fonts/NotoSansBengali-Regular.ttf',
  'public/fonts/NotoSansBengali-Bold.ttf',
  'public/fonts/DejaVuSerif.ttf',
  'public/fonts/JetBrainsMono-Regular.ttf',
  'desktop/icon.ico',
  'desktop/icon.png',
  'desktop/main.cjs',
  'desktop/preload.cjs',
];

const errors = [];
const warnings = [];

for (const rel of requiredFiles) {
  const full = path.resolve(rel);
  if (!fs.existsSync(full) || fs.statSync(full).size === 0) {
    errors.push(`Missing or empty release asset: ${rel}`);
  }
}

try {
  const manifest = JSON.parse(fs.readFileSync(path.resolve('public/manifest.webmanifest'), 'utf8'));
  if (!manifest.id) errors.push('manifest.webmanifest missing "id"');
  if (!manifest.scope) errors.push('manifest.webmanifest missing "scope"');
  if (!manifest.short_name || manifest.short_name.length > 12) {
    errors.push(`manifest.webmanifest short_name must be <= 12 chars (got "${manifest.short_name}")`);
  }
  const hasAny = manifest.icons?.some((i) => i.purpose === 'any');
  const hasMaskable = manifest.icons?.some((i) => i.purpose === 'maskable');
  if (!hasAny || !hasMaskable) {
    errors.push('manifest.webmanifest must define separate "any" and "maskable" icons');
  }
} catch (err) {
  errors.push(`Invalid manifest.webmanifest: ${err.message}`);
}

const mainCjs = fs.readFileSync(path.resolve('desktop/main.cjs'), 'utf8');
if (!mainCjs.includes('vm:open-popout-panel')) {
  errors.push('desktop/main.cjs missing vm:open-popout-panel IPC handler');
}
if (!mainCjs.includes('setAppUserModelId')) {
  warnings.push('Windows AppUserModelId is not set in desktop/main.cjs');
}

// Check code-signing environment readiness (never hardcode secrets!)
const hasWinSigning = Boolean(process.env.CSC_LINK && process.env.CSC_KEY_PASSWORD);
if (!hasWinSigning) {
  warnings.push('Windows/macOS code-signing env vars (CSC_LINK / CSC_KEY_PASSWORD) not set in this shell — installers will be unsigned unless supplied in CI.');
}

if (errors.length > 0) {
  console.error('Release verification FAILED:\n' + errors.map((e) => `  - ${e}`).join('\n'));
  process.exit(1);
}

console.log(`Release verification PASSED (${requiredFiles.length} required assets verified).`);
if (warnings.length > 0) {
  console.log('Notes:\n' + warnings.map((w) => `  - ${w}`).join('\n'));
}
