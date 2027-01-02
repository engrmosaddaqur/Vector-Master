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
      await page.waitForSelector('[aria-label="Command Palette"]', { timeout: 10000 });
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
      await page.waitForSelector('[aria-label="Document Health Inspector"]', { timeout: 10000 });
      await page.keyboard.press('Escape');

      // 5. Lazy-loaded OpenFileDialog sanity check (Ctrl+O) + New Folder / Rename / Cancel + Multi-select / Select All
      await page.keyboard.press('Control+o');
      await page.waitForSelector('[aria-label="Open File Dialog"]', { timeout: 10000 });
      const openPreviewVisible = await page.locator('[aria-label="File preview pane"]').count();
      if (openPreviewVisible === 0) {
        throw new Error('OpenFileDialog preview pane did not render');
      }
      await page.locator('[aria-label="Open File Dialog"] .vm-cad-dialog').click({ position: { x: 240, y: 180 } }).catch(() => {});
      await page.keyboard.press('Control+a');
      await page.waitForTimeout(150);
      const selectAllBtnCount = await page.locator('[aria-label="Open File Dialog"] >> text=Select All').count();
      const selectedBadgeCount = await page.locator('[aria-label="Open File Dialog"] >> text=/\\d+ selected/').count();
      const emptyStateCount = await page.locator('[aria-label="Open File Dialog"] >> text=No matching files').count();
      const newFolderBtnCount = await page.locator('[aria-label="Open File Dialog"] >> button:has-text("Folder")').count();
      if (selectAllBtnCount === 0 && selectedBadgeCount === 0 && emptyStateCount === 0 && newFolderBtnCount === 0) {
        throw new Error('OpenFileDialog missing Select All / multi-select or empty-state controls');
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
      let saveOpened = await page
        .waitForSelector('#vm-save-format-select', { timeout: 2500 })
        .then(() => true)
        .catch(() => false);
      if (!saveOpened) {
        const saveAsBtn = page.locator('text=Save As').first();
        if ((await saveAsBtn.count()) > 0) {
          await saveAsBtn.click();
          saveOpened = await page
            .waitForSelector('#vm-save-format-select', { timeout: 5000 })
            .then(() => true)
            .catch(() => false);
        }
      }
      if (saveOpened) {
        const saveHasSelectAllOrEmpty =
          (await page.locator('text=Select All').count()) > 0 ||
          (await page.locator('text=Empty folder').count()) > 0 ||
          (await page.locator('#vm-save-filename-input').count()) > 0;
        if (!saveHasSelectAllOrEmpty) {
          throw new Error('SaveFileDialog missing expected file browser controls');
        }
        const recentSectionCount = await page.locator('text=Recent Folders').count();
        if (recentSectionCount > 0) {
          const statusDotCount = await page
            .locator('[aria-label="Ready"], [aria-label="Reconnect needed"], [aria-label="Status unknown"]')
            .count();
          if (statusDotCount === 0) {
            throw new Error('SaveFileDialog Recent Folders section missing permission status indicator');
          }
        }
        // Optional Rename button check when a single renamable folder is selected
        const renameBtn = page.locator('button[title="Rename selected item (F2)"]');
        if ((await renameBtn.count()) > 0) {
          await renameBtn.first().click();
          const renameInput = page.locator('input[placeholder="New name..."]').first();
          if ((await renameInput.count()) > 0) {
            await renameInput.press('Escape');
          }
        }
        await page.keyboard.press('Escape');
      }

      // 6b. Unified Export dialog Bangla Outline QA & Print Preflight strip check
      await page.keyboard.press('Control+Shift+E');
      const exportOpened = await page
        .waitForSelector('[aria-label="Print Preflight Summary"]', { timeout: 10000 })
        .then(() => true)
        .catch(() => false);
      if (exportOpened) {
        const exportDialog = page.locator('[aria-label="Unified Export Pipeline"]');
        const preflightEl = exportDialog.locator('[aria-label="Print Preflight Summary"]');
        const preflightText = (await preflightEl.textContent()) || '';
        if (!preflightText.includes('Print Preflight') || (!preflightText.includes('BN ready') && !preflightText.includes('No BN text'))) {
          throw new Error(`UnifiedExportDialog Print Preflight strip missing expected indicators: ${preflightText}`);
        }
        // Format-switching verification on Print Preflight Summary
        const svgTab = exportDialog.locator('button:has-text("SVG")').first();
        if ((await svgTab.count()) > 0) {
          await svgTab.click();
          const svgPreflight = (await preflightEl.textContent()) || '';
          if (!svgPreflight.includes('Vector SVG')) {
            throw new Error(`Print Preflight strip did not update for SVG format: ${svgPreflight}`);
          }
        }
        const vmpackTab = exportDialog.locator('button:has-text(".vmpack")').first();
        if ((await vmpackTab.count()) > 0) {
          await vmpackTab.click();
          const packPreflight = (await preflightEl.textContent()) || '';
          if (!packPreflight.includes('ZIP archive')) {
            throw new Error(`Print Preflight strip did not update for .vmpack format: ${packPreflight}`);
          }
        }
        const pdfTab = exportDialog.locator('button:has-text("PDF")').first();
        if ((await pdfTab.count()) > 0) {
          await pdfTab.click();
        }
        const gamutBtn = preflightEl.locator('button:has-text("out-of-gamut")');
        if ((await gamutBtn.count()) > 0) {
          await gamutBtn.click();
          await page.waitForSelector('[aria-label="CMYK Gamut Issues"]', { timeout: 2000 });
          if ((await exportDialog.locator('text=Clamp to Safe CMYK').count()) === 0) {
            throw new Error('CMYK Gamut Issues drawer missing Clamp to Safe CMYK button');
          }
        }
        const presetInputVisible = await exportDialog.locator('[aria-label="Export preset name"]').count();
        const savePresetVisible = await exportDialog.locator('button:has-text("Save Preset")').count();
        const importPresetVisible = await exportDialog.locator('[aria-label="Import Presets JSON"]').count();
        const exportPresetVisible = await exportDialog.locator('[aria-label="Export Presets JSON"]').count();
        if (presetInputVisible === 0 || savePresetVisible === 0 || importPresetVisible === 0 || exportPresetVisible === 0) {
          throw new Error('UnifiedExportDialog missing Export Presets controls or Import/Export JSON buttons');
        }
        const readinessVisible = await exportDialog.locator('[aria-label="Print Readiness Score"]').count();
        if (readinessVisible === 0) {
          throw new Error('UnifiedExportDialog missing Print Readiness Score badge');
        }
        const resetDefaultsVisible = await exportDialog.locator('button:has-text("Reset to Defaults")').count();
        const exportStatusVisible = await exportDialog.locator('[aria-label="Export settings status"]').count();
        if (resetDefaultsVisible === 0 || exportStatusVisible === 0) {
          throw new Error('UnifiedExportDialog missing Reset to Defaults button or Export settings status indicator');
        }
        const panelSearchVisible = await page.locator('[aria-label="Search panels"]').count();
        if (panelSearchVisible === 0) {
          throw new Error('RightDockPanels missing Search panels quick-jump button');
        }
        const preflightBtn = preflightEl.locator('button:has-text("preflight"), button:has-text("notice")').first();
        if ((await preflightBtn.count()) > 0) {
          await preflightBtn.click();
          await page.waitForSelector('[aria-label="Export Preflight Issues"]', { timeout: 2000 });
          const warningsOnlyVisible = await exportDialog.locator('[aria-label="Warnings Only"]').count();
          const copyJsonVisible = await exportDialog.locator('button:has-text("Copy Preflight JSON")').count();
          const downloadJsonVisible = await exportDialog.locator('button:has-text("Download Preflight JSON")').count();
          if (warningsOnlyVisible === 0 || copyJsonVisible === 0 || downloadJsonVisible === 0) {
            throw new Error('Export Preflight Issues drawer missing Warnings Only or Copy/Download Preflight JSON controls');
          }
        }
        const qaToggle = exportDialog.locator('text=Preview Bangla outlines').first();
        if ((await qaToggle.count()) > 0) {
          await qaToggle.click();
          await page.waitForSelector('[aria-label="Bangla QA test phrase"]', { timeout: 2500 }).catch(() => {});
          const qaControlsPresent =
            (await exportDialog.locator('[aria-label="Bangla QA font family"]').count()) > 0 &&
            (await exportDialog.locator('text=Download QA SVG').count()) > 0 &&
            (await exportDialog.locator('text=Copy QA SVG').count()) > 0 &&
            (await exportDialog.locator('text=Checkerboard').count()) > 0;
          if (!qaControlsPresent) {
            throw new Error('UnifiedExportDialog missing expected Bangla QA controls');
          }
        }
        if (preflightText.includes('BN ready') && (await exportDialog.locator('text=Fix All to Noto Sans Bengali').count()) > 0) {
          if ((await exportDialog.locator('text=Select Flagged').count()) === 0) {
            throw new Error('UnifiedExportDialog flagged Bangla text missing Select Flagged button');
          }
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
