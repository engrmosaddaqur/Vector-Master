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
  'public/fonts/HindSiliguri-Regular.ttf',
  'public/fonts/HindSiliguri-Bold.ttf',
  'public/fonts/PlusJakartaSans-Regular.ttf',
  'public/fonts/PlusJakartaSans-Bold.ttf',
  'public/fonts/DMSans-Regular.ttf',
  'public/fonts/DMSans-Bold.ttf',
  'public/fonts/Outfit-Regular.ttf',
  'public/fonts/Outfit-Bold.ttf',
  'public/fonts/Oswald-Regular.ttf',
  'public/fonts/Oswald-Bold.ttf',
  'public/fonts/Inter-Regular.ttf',
  'public/fonts/Inter-Bold.ttf',
  'public/fonts/Roboto-Regular.ttf',
  'public/fonts/Roboto-Bold.ttf',
  'public/fonts/Poppins-Regular.ttf',
  'public/fonts/Poppins-Bold.ttf',
  'public/fonts/Montserrat-Regular.ttf',
  'public/fonts/Montserrat-Bold.ttf',
  'public/fonts/SpaceGrotesk-Regular.ttf',
  'public/fonts/SpaceGrotesk-Bold.ttf',
  'public/fonts/PlayfairDisplay-Regular.ttf',
  'public/fonts/PlayfairDisplay-Bold.ttf',
  'public/fonts/Merriweather-Regular.ttf',
  'public/fonts/Merriweather-Bold.ttf',
  'public/fonts/Lora-Regular.ttf',
  'public/fonts/Lora-Bold.ttf',
  'public/fonts/JetBrainsMono-Regular.ttf',
  'public/fonts/JetBrainsMono-Bold.ttf',
  'public/fonts/FiraCode-Regular.ttf',
  'public/fonts/FiraCode-Bold.ttf',
  'public/fonts/DejaVuSerif.ttf',
  'public/fonts/PlusJakartaSans-Italic.ttf',
  'public/fonts/PlusJakartaSans-BoldItalic.ttf',
  'public/fonts/DMSans-Italic.ttf',
  'public/fonts/DMSans-BoldItalic.ttf',
  'public/fonts/Inter-Italic.ttf',
  'public/fonts/Inter-BoldItalic.ttf',
  'public/fonts/PlayfairDisplay-Italic.ttf',
  'public/fonts/PlayfairDisplay-BoldItalic.ttf',
  'public/fonts/Merriweather-Italic.ttf',
  'public/fonts/Merriweather-BoldItalic.ttf',
  'public/fonts/Lora-Italic.ttf',
  'public/fonts/Lora-BoldItalic.ttf',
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
