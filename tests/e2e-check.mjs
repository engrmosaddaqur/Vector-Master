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

const strictBrowser = process.argv.includes('--strict-browser');
const baseUrl = (process.argv.slice(2).find((a) => !a.startsWith('--')) || 'http://127.0.0.1:3000').replace(/\/$/, '');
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
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      const runtimeErrors = [];
      page.on('pageerror', (err) => runtimeErrors.push(`pageerror: ${err.message}`));
      page.on('console', (msg) => {
        if (msg.type() === 'error') runtimeErrors.push(`console.error: ${msg.text()}`);
      });
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await page.waitForSelector('[data-vm-canvas-viewport="true"]', { timeout: 10000 });
      await page.waitForTimeout(300);

      // 1. Default canvas centering check on desktop viewport
      const centering = await page.evaluate(() => {
        const vp = document.querySelector('[data-vm-canvas-viewport="true"]');
        const stage = vp?.querySelector('[class*="shrink-0"]');
        if (!vp || !stage) return null;
        const vr = vp.getBoundingClientRect();
        const sr = stage.getBoundingClientRect();
        return {
          dx: Math.abs(sr.left + sr.width / 2 - (vr.left + vr.width / 2)),
          dy: Math.abs(sr.top + sr.height / 2 - (vr.top + vr.height / 2)),
        };
      });
      if (centering && (centering.dx > 40 || centering.dy > 40)) {
        throw new Error(`Expected default canvas centered, got delta ${JSON.stringify(centering)}`);
      }

      // 2. Loaded core fonts verification
      const loadedFamilies = await page.evaluate(async () => {
        await document.fonts.ready;
        return Array.from(document.fonts)
          .filter((f) => f.status === 'loaded')
          .map((f) => f.family.replace(/['"]/g, ''));
      });
      if (!loadedFamilies.some((f) => /Plus Jakarta Sans|Noto Sans/i.test(f))) {
        console.warn(`Warning: expected core bundled font loaded, saw: ${loadedFamilies.join(', ')}`);
      }

      // 3. Blueprint CAD dark theme computed tokens & Drafting Aids card
      const themeTokens = await page.evaluate(() => {
        const cs = getComputedStyle(document.documentElement);
        return {
          isDark: document.documentElement.classList.contains('dark'),
          voidBg: cs.getPropertyValue('--vm-bg-canvas-void').trim().toLowerCase(),
          panelBg: cs.getPropertyValue('--vm-bg-panel').trim().toLowerCase(),
          appBg: cs.getPropertyValue('--vm-bg-app').trim().toLowerCase(),
          accent: cs.getPropertyValue('--vm-accent').trim().toLowerCase(),
        };
      });
      if (themeTokens.isDark) {
        if (
          themeTokens.voidBg !== '#02060c' ||
          themeTokens.panelBg !== '#071120' ||
          themeTokens.appBg !== '#0a1728' ||
          themeTokens.accent !== '#38bdf8'
        ) {
          throw new Error(`Blueprint CAD dark theme token mismatch: ${JSON.stringify(themeTokens)}`);
        }
      }

      // 3b. Verify light theme toggles cleanly without runtime errors
      await page.evaluate(() => {
        document.documentElement.classList.remove('dark');
      });
      const lightBg = await page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--vm-bg-app').trim()
      );
      if (!lightBg) {
        throw new Error('Light theme --vm-bg-app variable is empty');
      }
      await page.evaluate((restoreDark) => {
        if (restoreDark) document.documentElement.classList.add('dark');
      }, themeTokens.isDark);

      const draftingAidsCount = await page.locator('text=Drafting Aids').count();
      if (draftingAidsCount === 0) {
        const propTab = page.locator('button[title="Properties"], [aria-label="Properties"]').first();
        if ((await propTab.count()) > 0) {
          await propTab.click();
          await page.waitForTimeout(200);
        }
      }
      if ((await page.locator('text=Drafting Aids').count()) === 0) {
        console.warn('Warning: Drafting Aids card not currently visible (an object may be pre-selected).');
      }

      // 4. Command Palette re-homed actions & Document Health modal open/close check
      await page.keyboard.press('Control+k');
      await page.waitForSelector('[aria-label="Command Palette"]', { timeout: 5000 });
      for (const label of [
        'Local Version History Snapshots',
        'Live Collaboration Room',
        'Template Studio',
        'Templates Gallery',
      ]) {
        const input = page.locator('[aria-label="Command Palette"] input').first();
        await input.fill(label);
        const matchCount = await page.locator(`[aria-label="Command Palette"] >> text=${label}`).count();
        if (matchCount === 0) {
          throw new Error(`Command Palette missing re-homed action: ${label}`);
        }
      }
      const paletteInput = page.locator('[aria-label="Command Palette"] input').first();
      await paletteInput.fill('Document Health');
      await page.keyboard.press('Enter');
      await page.waitForSelector('text=Document Health Inspector', { timeout: 5000 });
      await page.keyboard.press('Escape');

      // 5. Lazy-loaded OpenFileDialog sanity check (Ctrl+O) + New Folder / Rename / Cancel flow
      await page.keyboard.press('Control+o');
      await page.waitForSelector('[aria-label="Open File Dialog"]', { timeout: 5000 });
      const openPreviewVisible = await page.locator('[aria-label="File preview pane"]').count();
      if (openPreviewVisible === 0) {
        throw new Error('OpenFileDialog preview pane did not render');
      }
      const renameBtn = page.locator('button[title*="Rename"]').first();
      if ((await renameBtn.count()) > 0) {
        await renameBtn.click();
        const renameInput = page.locator('[aria-label="Open File Dialog"] input[type="text"]').last();
        if ((await renameInput.count()) > 0) {
          await renameInput.press('Escape');
        }
      }
      await page.keyboard.press('Escape');

      // 6. Lazy-loaded SaveFileDialog sanity check (Ctrl+Shift+S or Save As button)
      await page.keyboard.press('Control+Shift+S');
      const saveOpened = await page
        .waitForSelector('#vm-save-format-select', { timeout: 2500 })
        .then(() => true)
        .catch(() => false);
      if (saveOpened) {
        await page.keyboard.press('Escape');
      } else {
        const saveAsBtn = page.locator('text=Save As').first();
        if ((await saveAsBtn.count()) > 0) {
          await saveAsBtn.click();
          await page.waitForSelector('#vm-save-format-select', { timeout: 5000 }).catch(() => {});
          await page.keyboard.press('Escape');
        }
      }

      // 6b. Unified Export dialog Bangla Outline QA controls check
      await page.keyboard.press('Control+Shift+E');
      const exportOpened = await page
        .waitForSelector('[aria-label="Bangla QA test phrase"]', { timeout: 2500 })
        .then(() => true)
        .catch(() => false);
      if (exportOpened) {
        const qaControlsPresent =
          (await page.locator('[aria-label="Bangla QA font family"]').count()) > 0 &&
          (await page.locator('text=Download QA SVG').count()) > 0;
        if (!qaControlsPresent) {
          throw new Error('UnifiedExportDialog missing expected Bangla QA controls');
        }
        await page.keyboard.press('Escape');
      }

      const hasOldRibbon = await page.locator('text=Hide Std').count();
      if (hasOldRibbon > 0) {
        throw new Error('Retired StudioRibbon should not render');
      }

      // 7. Multi-monitor popout check
      await page.goto(`${baseUrl}/?popout=layers`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(250);

      if (runtimeErrors.length > 0) {
        throw new Error(`Browser runtime errors detected:\n${runtimeErrors.join('\n')}`);
      }

      // 8. Mobile viewport sanity (zero horizontal overflow)
      const mobilePage = await browser.newPage({ viewport: { width: 390, height: 844 } });
      await mobilePage.goto(baseUrl, { waitUntil: 'networkidle' });
      await mobilePage.waitForSelector('[data-vm-canvas-viewport="true"]', { timeout: 10000 });
      const overflow = await mobilePage.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      if (overflow > 1) {
        throw new Error(`Mobile horizontal overflow detected: +${overflow}px`);
      }
      await mobilePage.close();
      console.log('Playwright Browser E2E verification passed!');
    } finally {
      await browser.close();
    }
  } catch (err) {
    if (
      !strictBrowser &&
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
