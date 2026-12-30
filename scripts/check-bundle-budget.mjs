import fs from 'fs';
import path from 'path';

/**
 * Automated bundle-size budget gate inspecting dist/assets/*.js after `vite build`.
 * Budgets are raw byte ceilings (before gzip/brotli) tuned to catch silent chunk bloat.
 */
const ASSETS_DIR = path.resolve(process.cwd(), 'dist/assets');

export const CHUNK_BUDGETS_KB = {
  index: 1550,
  exportWorker: 2250,
  'chunk-export-pdf': 2150,
  'chunk-export-engine': 850,
  'chunk-ai-panel': 800,
  'chunk-dialogs': 340,
  'chunk-file-browser': 260,
  'chunk-start-workspace': 290,
  'chunk-file-importers': 120,
  'chunk-panels-core': 320,
  'chunk-panels-advanced': 260,
  'chunk-panels-illustrator': 200,
  'vendor-pdfjs': 900,
  'vendor-react': 620,
  'vendor-html2canvas': 380,
  'vendor-canvg': 380,
};

function runBudgetCheck() {
  if (!fs.existsSync(ASSETS_DIR)) {
    console.error(`Missing ${ASSETS_DIR} — run npm run build first.`);
    process.exit(1);
  }
  const files = fs.readdirSync(ASSETS_DIR).filter((f) => f.endsWith('.js'));
  const failures = [];
  const summary = [];

  for (const [prefix, maxKb] of Object.entries(CHUNK_BUDGETS_KB)) {
    const match = files.find((f) => f.startsWith(`${prefix}-`) && f.endsWith('.js'));
    if (!match) continue;
    const bytes = fs.statSync(path.join(ASSETS_DIR, match)).size;
    const kb = Math.round(bytes / 1024);
    summary.push(`${prefix}: ${kb}KB / ${maxKb}KB`);
    if (kb > maxKb) {
      failures.push(`${match} is ${kb}KB, exceeding budget of ${maxKb}KB`);
    }
  }

  console.log('Bundle budget check:\n  ' + summary.join('\n  '));
  if (failures.length > 0) {
    console.error('\nBudget exceeded:\n  ' + failures.join('\n  '));
    process.exit(1);
  }
}

runBudgetCheck();
