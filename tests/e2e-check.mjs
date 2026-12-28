/**
 * Live Server + Browser E2E Verification (run against a live dev/preview server).
 * Usage: node tests/e2e-check.mjs [baseUrl]
 *
 * Verifies:
 *  - Core web/PWA assets & manifest compliance
 *  - API health, JSON validation (400), and 404 boundaries
 *  - Real two-peer WebSocket collaboration (/api/collab) including join, peer presence,
 *    coordinate clamping, doc:sync + dangerous-key stripping, request:sync, obj:upsert/delete, and leave
 *  - Optional Playwright browser interactions (mount, Ctrl+K Command Palette, popout URL, no retired ribbon)
 */
import WebSocket from 'ws';

const baseUrl = (process.argv[2] || 'http://127.0.0.1:3000').replace(/\/$/, '');
const wsBaseUrl = baseUrl.replace(/^http/i, 'ws');

async function checkHttpAssets() {
  const paths = [
    '/',
    '/manifest.webmanifest',
    '/sw.js',
    '/icons/icon-192.png',
    '/icons/icon-512.png',
    '/fonts/NotoSansBengali-Regular.ttf',
    '/fonts/NotoSans-Regular.ttf',
  ];
  for (const p of paths) {
    const res = await fetch(`${baseUrl}${p}`);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${p}`);
    }
    if (p === '/manifest.webmanifest') {
      const m = await res.json();
      if (!m.id || !m.scope || !m.short_name || m.short_name.length > 12) {
        throw new Error(`Manifest failed PWA checks: ${JSON.stringify(m)}`);
      }
    }
  }
}

async function checkApiBoundaries() {
  const healthRes = await fetch(`${baseUrl}/api/health`);
  if (!healthRes.ok) throw new Error(`/api/health returned ${healthRes.status}`);
  const health = await healthRes.json();
  if (!health.ok) throw new Error(`/api/health payload invalid: ${JSON.stringify(health)}`);

  const badJsonRes = await fetch(`${baseUrl}/api/ai/assist`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{invalid-json',
  });
  if (badJsonRes.status !== 400) {
    throw new Error(`Expected 400 for malformed JSON, got ${badJsonRes.status}`);
  }

  const missingRes = await fetch(`${baseUrl}/api/does-not-exist`);
  if (missingRes.status !== 404) {
    throw new Error(`Expected 404 for unknown API route, got ${missingRes.status}`);
  }
}

function waitForMsg(ws, predicate, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', onMessage);
      reject(new Error('Timed out waiting for WebSocket message'));
    }, timeoutMs);
    const onMessage = (raw) => {
      let msg;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (predicate(msg)) {
        clearTimeout(timer);
        ws.off('message', onMessage);
        resolve(msg);
      }
    };
    ws.on('message', onMessage);
  });
}

async function checkRealtimeCollab() {
  const room = `e2e_${Date.now()}`;
  const url = `${wsBaseUrl}/api/collab?room=${room}`;
  const a = new WebSocket(url);
  const b = new WebSocket(url);

  try {
    await Promise.all([
      new Promise((res, rej) => {
        a.once('open', res);
        a.once('error', rej);
      }),
      new Promise((res, rej) => {
        b.once('open', res);
        b.once('error', rej);
      }),
    ]);

    const welcomeA = waitForMsg(a, (m) => m.type === 'welcome');
    a.send(JSON.stringify({ type: 'join', peerId: 'peer-a', name: 'Alice', color: '#38bdf8' }));
    await welcomeA;

    const peerJoinedOnA = waitForMsg(a, (m) => m.type === 'peer:joined' && m.peer?.id === 'peer-b');
    const welcomeB = waitForMsg(b, (m) => m.type === 'welcome');
    b.send(JSON.stringify({ type: 'join', peerId: 'peer-b', name: 'Bob', color: '#f59e0b' }));
    await Promise.all([peerJoinedOnA, welcomeB]);

    // Cursor clamping check
    const clampedCursor = waitForMsg(b, (m) => m.type === 'cursor:move' && m.peerId === 'peer-a');
    a.send(JSON.stringify({ type: 'cursor:move', x: 9_999_999, y: -9_999_999 }));
    const cursorMsg = await clampedCursor;
    if (cursorMsg.x !== 100_000 || cursorMsg.y !== -100_000) {
      throw new Error(`Expected clamped cursor coords, got ${JSON.stringify(cursorMsg)}`);
    }

    // doc:sync + dangerous key stripping
    const syncOnB = waitForMsg(b, (m) => m.type === 'doc:sync' && m.peerId === 'peer-a');
    a.send(
      `{"type":"doc:sync","doc":{"id":"doc1","objects":{"rect1":{"id":"rect1","type":"rect"}},"__proto__":{"polluted":true}}}`
    );
    const syncMsg = await syncOnB;
    if (Object.prototype.hasOwnProperty.call(syncMsg.doc, '__proto__') || syncMsg.doc.polluted) {
      throw new Error('Dangerous __proto__ key was not stripped from doc:sync');
    }

    // request:sync on demand
    const reqSyncReply = waitForMsg(b, (m) => m.type === 'doc:sync' && m.peerId === 'server');
    b.send(JSON.stringify({ type: 'request:sync' }));
    const snap = await reqSyncReply;
    if (!snap.doc || !snap.doc.objects || !snap.doc.objects.rect1) {
      throw new Error('request:sync did not return latest server document snapshot');
    }

    // obj:upsert & obj:delete
    const upsertOnA = waitForMsg(a, (m) => m.type === 'obj:upsert' && m.object?.id === 'circle1');
    b.send(JSON.stringify({ type: 'obj:upsert', object: { id: 'circle1', type: 'ellipse' } }));
    await upsertOnA;

    const deleteOnA = waitForMsg(a, (m) => m.type === 'obj:delete' && m.objectId === 'circle1');
    b.send(JSON.stringify({ type: 'obj:delete', objectId: 'circle1' }));
    await deleteOnA;

    // peer:left on close
    const leftOnA = waitForMsg(a, (m) => m.type === 'peer:left' && m.peerId === 'peer-b');
    b.close();
    await leftOnA;
  } finally {
    if (a.readyState === WebSocket.OPEN) a.close();
    if (b.readyState === WebSocket.OPEN) b.close();
  }
}

async function checkPlaywrightIfAvailable() {
  try {
    const { chromium } = await import('playwright');
    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-vm-canvas-viewport="true"]', { timeout: 10000 });
    await page.keyboard.press('Control+k');
    await page.waitForSelector('[aria-label="Command Palette"]', { timeout: 5000 });
    await page.keyboard.press('Escape');
    const hasOldRibbon = await page.locator('text=Hide Std').count();
    if (hasOldRibbon > 0) {
      throw new Error('Retired StudioRibbon should not render');
    }
    await page.goto(`${baseUrl}/?popout=layers`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(250);
    await browser.close();
    console.log('Playwright Browser E2E verification passed!');
  } catch (err) {
    if (
      err &&
      (err.code === 'ERR_MODULE_NOT_FOUND' || String(err).includes("Cannot find package 'playwright'"))
    ) {
      console.log('Playwright not installed in this shell; skipped headless browser step.');
      return;
    }
    throw err;
  }
}

async function run() {
  await checkHttpAssets();
  await checkApiBoundaries();
  await checkRealtimeCollab();
  await checkPlaywrightIfAvailable();
  console.log(`E2E assets + API boundaries + live 2-peer WebSocket collab passed against ${baseUrl}`);
}

run().catch((err) => {
  console.error('E2E check failed:', err);
  process.exit(1);
});
