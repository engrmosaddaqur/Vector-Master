/**
 * End-to-End Test Specification for VECTOR MASTER (Playwright-compatible).
 *
 * Run against the live dev/preview server after installing Playwright:
 *   npm install -D @playwright/test && npx playwright install chromium
 *   npx playwright test tests/e2e/vector-master.spec.mjs
 */

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:3000';

export const E2E_SCENARIOS = [
  {
    name: 'Health endpoint and app shell load cleanly',
    async run(page) {
      const health = await page.request.get(`${BASE_URL}/api/health`);
      if (!health.ok()) throw new Error(`Health check failed: ${health.status()}`);
      await page.goto(BASE_URL, { waitUntil: 'networkidle' });
      const title = await page.title();
      if (!title.toUpperCase().includes('VECTOR MASTER')) {
        throw new Error(`Unexpected title: ${title}`);
      }
    },
  },
  {
    name: 'Live shape widgets, non-destructive Free Distort & Reset flow',
    steps: [
      'Create or select a rectangle on the canvas',
      'Drag a blue corner dot inward to round all corners uniformly',
      'Hold Alt and drag a single corner dot to round independently',
      'Switch to Free Distort tool, click Taper Top, then click Reset to verify original rect returns',
    ],
  },
  {
    name: 'Version History offline snapshot create, diff, and restore',
    steps: [
      'Open Version History from the top bar',
      'Save a named snapshot before editing',
      'Add a shape on canvas and reopen Version History to verify +1 object diff',
      'Click Restore and verify the canvas returns to the saved checkpoint',
    ],
  },
  {
    name: 'Live Collaboration Room WebSocket sync',
    steps: [
      'Open two browser tabs to the app',
      'Open Live Room in Tab A, join room "e2e-test", click Sync Current Document',
      'Join room "e2e-test" in Tab B and verify participant count shows 2',
      'Move mouse in Tab A and verify collaborator cursor renders in Tab B',
    ],
  },
  {
    name: 'Docking stability & mobile dynamic ribbon controls',
    steps: [
      'Expand and collapse the right panel rail and verify canvas center stays stationary',
      'Resize viewport to 390x844 and verify MobileWorkspace ribbon shows shape/tool controls',
    ],
  },
];

// Direct smoke check when executed via `node tests/e2e/vector-master.spec.mjs`
if (typeof process !== 'undefined' && process.argv[1]?.endsWith('vector-master.spec.mjs')) {
  console.log(`VECTOR MASTER E2E Scenarios defined (${E2E_SCENARIOS.length} flows) for ${BASE_URL}`);
}
