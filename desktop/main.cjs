const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

let mainWindow = null;
let lastSavedVmpPath = null;

const FORMAT_LABELS = {
  svg: 'Scalable Vector Graphics',
  png: 'PNG Image',
  jpg: 'JPEG Image',
  jpeg: 'JPEG Image',
  webp: 'WebP Image',
  pdf: 'Adobe PDF Document',
  eps: 'Encapsulated PostScript',
  ai: 'Adobe Illustrator Artwork',
  dxf: 'AutoCAD DXF Drawing',
  zip: 'ZIP Export Bundle',
  tsx: 'React SVG Component',
  css: 'Design Tokens CSS',
  json: 'JSON Data',
  vmp: 'VECTOR MASTER Project',
  vm: 'VECTOR MASTER Package',
  vmpack: 'VECTOR MASTER Package',
};

function getRecoveryRootDir() {
  const root = path.resolve(app.getPath('userData'), 'recovery', 'sessions');
  fs.mkdirSync(root, { recursive: true });
  return root;
}

function resolveSafeRecoveryPath(inputPath) {
  if (typeof inputPath !== 'string' || !inputPath.trim()) {
    throw new Error('Invalid recovery path');
  }
  const root = getRecoveryRootDir();
  // Strip any logical prefix like "appData/VectorMaster/recovery/sessions/" or "recovery/sessions/"
  const normalized = inputPath.replace(/\\/g, '/').replace(/^.*recovery\/sessions\/?/, '');
  const resolved = path.resolve(root, normalized);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new Error('Recovery path traversal rejected');
  }
  return resolved;
}

function sendVmpFileToRenderer(filePath) {
  if (!mainWindow || !filePath || !fs.existsSync(filePath)) return;
  try {
    app.addRecentDocument(filePath);
    const lower = filePath.toLowerCase();
    const isVmpack = lower.endsWith('.vmpack');
    const buf = fs.readFileSync(filePath);
    if (lower.endsWith('.vmp') || lower.endsWith('.vm') || isVmpack) {
      lastSavedVmpPath = filePath;
    }
    const payload = isVmpack ? buf.toString('base64') : buf.toString('utf-8');
    mainWindow.webContents.send('vm:open-file', payload, path.basename(filePath), filePath, isVmpack);
  } catch (err) {
    console.error('Failed to open project file:', err);
  }
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
      const fileArg = argv.find((arg) => {
        const l = arg.toLowerCase();
        return (l.endsWith('.vmp') || l.endsWith('.vm') || l.endsWith('.vmpack')) && fs.existsSync(arg);
      });
      if (fileArg) {
        sendVmpFileToRenderer(fileArg);
      }
    }
  });
}

if (process.platform === 'win32') {
  app.setAppUserModelId('com.mosaddaq.vectormaster');
}

function resolveAppIconPath() {
  const preferredFile = process.platform === 'win32' ? 'icon.ico' : 'icon.png';
  const unpackedDir = __dirname.includes('app.asar')
    ? __dirname.replace('app.asar', 'app.asar.unpacked')
    : null;
  if (unpackedDir) {
    const unpackedIcon = path.join(unpackedDir, preferredFile);
    if (fs.existsSync(unpackedIcon)) return unpackedIcon;
  }
  const localIcon = path.join(__dirname, preferredFile);
  if (fs.existsSync(localIcon)) return localIcon;
  return path.join(__dirname, 'icon.png');
}

function createWindow(initialFilePath) {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    frame: false,
    backgroundColor: '#121417',
    title: 'VECTOR MASTER',
    icon: resolveAppIconPath(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.webContents.on('did-finish-load', () => {
    if (initialFilePath && fs.existsSync(initialFilePath)) {
      sendVmpFileToRenderer(initialFilePath);
    }
  });
}

ipcMain.on('vm:minimize', () => mainWindow?.minimize());
ipcMain.on('vm:maximize', () => {
  if (!mainWindow) return;
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  else mainWindow.maximize();
});
ipcMain.on('vm:close', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.close();
  } else {
    app.quit();
  }
});
ipcMain.on('vm:reset-vmp-path', () => {
  lastSavedVmpPath = null;
});

function getActiveDialogWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) return mainWindow;
  return BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0] || null;
}

ipcMain.handle('vm:save-vmp', async (_event, defaultName, content, options = {}) => {
  const win = getActiveDialogWindow();
  if (typeof content !== 'string') {
    return { ok: false, canceled: false, error: 'Missing document payload.' };
  }
  const forceDialog = Boolean(options && options.forceDialog);
  const silentIfKnown = Boolean(options && options.silentIfKnown);
  const preserveLastPath = options && typeof options.preserveLastPath === 'boolean' ? options.preserveLastPath : true;
  const dialogTitle =
    options && typeof options.title === 'string' && options.title.trim()
      ? options.title.trim()
      : 'Save VECTOR MASTER Project';
  const dialogFilters =
    options && Array.isArray(options.filters) && options.filters.length > 0
      ? options.filters
      : [
          { name: 'VECTOR MASTER Project (*.vmp)', extensions: ['vmp'] },
          { name: 'All Files', extensions: ['*'] },
        ];

  if (!forceDialog && silentIfKnown && lastSavedVmpPath) {
    try {
      fs.writeFileSync(lastSavedVmpPath, content, 'utf-8');
      app.addRecentDocument(lastSavedVmpPath);
      return {
        ok: true,
        canceled: false,
        filePath: lastSavedVmpPath,
        fileName: path.basename(lastSavedVmpPath),
      };
    } catch (err) {
      console.error('Silent save failed, falling back to Save dialog:', err);
    }
  }

  const fallbackName = typeof defaultName === 'string' && defaultName ? defaultName : 'design.vmp';
  const defaultPath = lastSavedVmpPath && !forceDialog
    ? lastSavedVmpPath
    : path.join(lastSavedVmpPath ? path.dirname(lastSavedVmpPath) : app.getPath('documents'), fallbackName);

  const saveDialogOptions = {
    title: dialogTitle,
    defaultPath,
    filters: dialogFilters,
  };
  const { canceled, filePath } = win
    ? await dialog.showSaveDialog(win, saveDialogOptions)
    : await dialog.showSaveDialog(saveDialogOptions);
  if (canceled || !filePath) {
    return { ok: false, canceled: true };
  }
  try {
    fs.writeFileSync(filePath, content, 'utf-8');
    if (preserveLastPath) {
      lastSavedVmpPath = filePath;
      app.addRecentDocument(filePath);
    }
    return {
      ok: true,
      canceled: false,
      filePath,
      fileName: path.basename(filePath),
    };
  } catch (err) {
    console.error('Failed to write project file:', err);
    return { ok: false, canceled: false, error: err instanceof Error ? err.message : 'Write failed' };
  }
});

const approvedSavePaths = new Set();

ipcMain.handle('vm:pick-save-path', async (_event, options = {}) => {
  const win = getActiveDialogWindow();
  const fallbackName =
    options && typeof options.defaultName === 'string' && options.defaultName
      ? options.defaultName
      : 'design.vmp';
  const dialogTitle =
    options && typeof options.title === 'string' && options.title.trim()
      ? options.title.trim()
      : 'Save As';
  const dialogFilters =
    options && Array.isArray(options.filters) && options.filters.length > 0
      ? options.filters
      : [
          { name: 'VECTOR MASTER Project (*.vmp)', extensions: ['vmp'] },
          { name: 'VECTOR MASTER Package (*.vm)', extensions: ['vm'] },
          { name: 'VECTOR MASTER Archive (*.vmpack)', extensions: ['vmpack'] },
          { name: 'Adobe PDF (*.pdf)', extensions: ['pdf'] },
          { name: 'Adobe Illustrator (*.ai)', extensions: ['ai'] },
          { name: 'Scalable Vector Graphics (*.svg)', extensions: ['svg'] },
          { name: 'Encapsulated PostScript (*.eps)', extensions: ['eps'] },
          { name: 'AutoCAD DXF (*.dxf)', extensions: ['dxf'] },
          { name: 'PNG Image (*.png)', extensions: ['png'] },
          { name: 'JPEG Image (*.jpg; *.jpeg)', extensions: ['jpg', 'jpeg'] },
          { name: 'WebP Image (*.webp)', extensions: ['webp'] },
          { name: 'JSON Document (*.json)', extensions: ['json'] },
          { name: 'All Files', extensions: ['*'] },
        ];
  const baseDir = lastSavedVmpPath ? path.dirname(lastSavedVmpPath) : app.getPath('documents');
  const saveDialogOptions = {
    title: dialogTitle,
    defaultPath: path.join(baseDir, fallbackName),
    filters: dialogFilters,
  };
  const { canceled, filePath } = win
    ? await dialog.showSaveDialog(win, saveDialogOptions)
    : await dialog.showSaveDialog(saveDialogOptions);
  if (canceled || !filePath) {
    return { canceled: true };
  }
  const normalized = path.resolve(filePath);
  approvedSavePaths.add(normalized);
  return {
    canceled: false,
    filePath: normalized,
    fileName: path.basename(normalized),
  };
});

ipcMain.handle('vm:write-saved-file', async (_event, targetPath, base64Data, preserveLastPath = false) => {
  if (typeof targetPath !== 'string' || typeof base64Data !== 'string') {
    return { ok: false, error: 'Missing file payload.' };
  }
  const normalized = path.resolve(targetPath);
  if (!approvedSavePaths.has(normalized)) {
    return { ok: false, error: 'Save path was not approved via Save dialog.' };
  }
  approvedSavePaths.delete(normalized);
  try {
    const buffer = Buffer.from(base64Data, 'base64');
    fs.writeFileSync(normalized, buffer);
    if (preserveLastPath) {
      lastSavedVmpPath = normalized;
      app.addRecentDocument(normalized);
    }
    return {
      ok: true,
      filePath: normalized,
      fileName: path.basename(normalized),
    };
  } catch (err) {
    console.error('Failed to write saved file:', err);
    return { ok: false, error: err instanceof Error ? err.message : 'Write failed' };
  }
});

ipcMain.handle('vm:save-export', async (_event, defaultName, base64Data, _mimeType) => {
  const win = getActiveDialogWindow();
  if (typeof base64Data !== 'string') {
    return { ok: false, canceled: false, error: 'Missing export data.' };
  }
  const safeName = typeof defaultName === 'string' && defaultName ? defaultName : 'export.svg';
  const ext = path.extname(safeName).replace('.', '').toLowerCase() || 'svg';
  const label = FORMAT_LABELS[ext] || `${ext.toUpperCase()} File`;
  const saveDialogOptions = {
    title: 'Save / Export File',
    defaultPath: path.join(lastSavedVmpPath ? path.dirname(lastSavedVmpPath) : app.getPath('documents'), safeName),
    filters: [
      { name: `${label} (*.${ext})`, extensions: [ext] },
      { name: 'All Files', extensions: ['*'] },
    ],
  };
  const { canceled, filePath } = win
    ? await dialog.showSaveDialog(win, saveDialogOptions)
    : await dialog.showSaveDialog(saveDialogOptions);
  if (canceled || !filePath) {
    return { ok: false, canceled: true };
  }
  try {
    const buffer = Buffer.from(base64Data, 'base64');
    fs.writeFileSync(filePath, buffer);
    return {
      ok: true,
      canceled: false,
      filePath,
      fileName: path.basename(filePath),
    };
  } catch (err) {
    console.error('Failed to write export file:', err);
    return { ok: false, canceled: false, error: err instanceof Error ? err.message : 'Export write failed' };
  }
});

ipcMain.handle('vm:open-file-dialog', async () => {
  const win = getActiveDialogWindow();
  const openDialogOptions = {
    title: 'Open or Import Design File',
    properties: ['openFile'],
    filters: [
      {
        name: 'All Supported Vector & Image Files',
        extensions: ['vmp', 'vm', 'vmpack', 'svg', 'ai', 'pdf', 'eps', 'dxf', 'png', 'jpg', 'jpeg', 'webp', 'json'],
      },
      { name: 'VECTOR MASTER Projects (*.vmp, *.vm, *.vmpack)', extensions: ['vmp', 'vm', 'vmpack'] },
      { name: 'Vector Files (*.svg, *.ai, *.pdf, *.eps, *.dxf)', extensions: ['svg', 'ai', 'pdf', 'eps', 'dxf'] },
      { name: 'Raster Images (*.png, *.jpg, *.webp)', extensions: ['png', 'jpg', 'jpeg', 'webp'] },
      { name: 'All Files', extensions: ['*'] },
    ],
  };
  const { canceled, filePaths } = win
    ? await dialog.showOpenDialog(win, openDialogOptions)
    : await dialog.showOpenDialog(openDialogOptions);
  if (canceled || !filePaths || filePaths.length === 0) {
    return { canceled: true };
  }
  const filePath = filePaths[0];
  try {
    const buffer = fs.readFileSync(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const isText = ext === '.vmp' || ext === '.vm' || ext === '.svg' || ext === '.dxf' || ext === '.eps' || ext === '.json';
    if (ext === '.vmp' || ext === '.vm' || ext === '.vmpack') {
      lastSavedVmpPath = filePath;
      app.addRecentDocument(filePath);
    }
    return {
      canceled: false,
      filePath,
      fileName: path.basename(filePath),
      base64Data: buffer.toString('base64'),
      textData: isText ? buffer.toString('utf-8') : undefined,
    };
  } catch (err) {
    console.error('Failed to read selected file:', err);
    return { canceled: true, error: err instanceof Error ? err.message : 'Failed to open file' };
  }
});

ipcMain.handle('vm:get-printers', async () => {
  if (!mainWindow) return [];
  try {
    return await mainWindow.webContents.getPrintersAsync();
  } catch (err) {
    console.error('Failed to list printers:', err);
    return [];
  }
});

ipcMain.handle('vm:print-html', async (_event, payload) => {
  if (!payload || typeof payload.html !== 'string') {
    return { ok: false, error: 'Missing print payload.' };
  }
  let printWin = null;
  try {
    printWin = new BrowserWindow({
      show: false,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      },
    });
    await printWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(payload.html)}`);
    const result = await new Promise((resolve) => {
      const printOpts = {
        silent: false,
        printBackground: true,
        color: payload.color !== false,
        copies: Math.max(1, Number(payload.copies) || 1),
        landscape: Boolean(payload.landscape),
        margins: { marginType: 'none' },
      };
      if (typeof payload.deviceName === 'string' && payload.deviceName) {
        printOpts.deviceName = payload.deviceName;
      }
      if (payload.widthMicrons && payload.heightMicrons) {
        printOpts.pageSize = {
          width: Number(payload.widthMicrons),
          height: Number(payload.heightMicrons),
        };
      }
      printWin.webContents.print(printOpts, (success, failureReason) => {
        resolve(success ? { ok: true } : { ok: false, error: failureReason || 'Cancelled' });
      });
    });
    return result;
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Desktop print failed.' };
  } finally {
    if (printWin && !printWin.isDestroyed()) {
      printWin.close();
    }
  }
});

// Atomic Crash Recovery Storage IPC handlers (strictly sandboxed inside userData/recovery/sessions)
ipcMain.handle('vm:recovery-ensure-dir', async (_event, dirPath) => {
  const safe = resolveSafeRecoveryPath(dirPath);
  fs.mkdirSync(safe, { recursive: true });
});

ipcMain.handle('vm:recovery-write-temp', async (_event, targetPath, content, isBase64) => {
  const safeTarget = resolveSafeRecoveryPath(targetPath);
  fs.mkdirSync(path.dirname(safeTarget), { recursive: true });
  const tempPath = `${safeTarget}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}.tmp`;
  const data = isBase64 ? Buffer.from(String(content || ''), 'base64') : String(content || '');
  fs.writeFileSync(tempPath, data);
  return tempPath;
});

ipcMain.handle('vm:recovery-sha256', async (_event, filePath) => {
  const safe = resolveSafeRecoveryPath(filePath);
  if (!fs.existsSync(safe)) return '';
  const buf = fs.readFileSync(safe);
  return crypto.createHash('sha256').update(buf).digest('hex');
});

ipcMain.handle('vm:recovery-atomic-rename', async (_event, tempPath, targetPath) => {
  const safeTmp = resolveSafeRecoveryPath(tempPath);
  const safeTarget = resolveSafeRecoveryPath(targetPath);
  fs.renameSync(safeTmp, safeTarget);
});

ipcMain.handle('vm:recovery-append-line', async (_event, filePath, line) => {
  const safe = resolveSafeRecoveryPath(filePath);
  fs.mkdirSync(path.dirname(safe), { recursive: true });
  fs.appendFileSync(safe, `${String(line ?? '')}\n`, 'utf-8');
});

ipcMain.handle('vm:recovery-read-text', async (_event, filePath) => {
  const safe = resolveSafeRecoveryPath(filePath);
  if (!fs.existsSync(safe)) return null;
  return fs.readFileSync(safe, 'utf-8');
});

ipcMain.handle('vm:recovery-exists', async (_event, filePath) => {
  const safe = resolveSafeRecoveryPath(filePath);
  return fs.existsSync(safe);
});

ipcMain.handle('vm:recovery-remove-file', async (_event, filePath) => {
  const safe = resolveSafeRecoveryPath(filePath);
  if (fs.existsSync(safe)) fs.unlinkSync(safe);
});

ipcMain.handle('vm:recovery-remove-dir', async (_event, dirPath) => {
  const safe = resolveSafeRecoveryPath(dirPath);
  if (fs.existsSync(safe)) fs.rmSync(safe, { recursive: true, force: true });
});

ipcMain.handle('vm:recovery-list-sessions', async () => {
  const root = getRecoveryRootDir();
  return fs
    .readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
});

const popoutWindows = new Map();
ipcMain.handle('vm:open-popout-panel', async (_event, panelId, title) => {
  try {
    const safeId = String(panelId || 'properties').replace(/[^a-z0-9_-]/gi, '');
    const existing = popoutWindows.get(safeId);
    if (existing && !existing.isDestroyed()) {
      existing.focus();
      return { ok: true };
    }
    const win = new BrowserWindow({
      width: 360,
      height: 540,
      minWidth: 280,
      minHeight: 320,
      backgroundColor: '#181a1f',
      title: String(title || `${safeId} — VECTOR MASTER`),
      icon: resolveAppIconPath(),
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      },
    });
    popoutWindows.set(safeId, win);
    win.on('closed', () => popoutWindows.delete(safeId));
    const baseUrl = process.env.VITE_DEV_SERVER_URL
      ? `${process.env.VITE_DEV_SERVER_URL}?popout=${encodeURIComponent(safeId)}`
      : `file://${path.join(__dirname, '../dist/index.html')}?popout=${encodeURIComponent(safeId)}`;
    await win.loadURL(baseUrl);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
});

app.on('open-file', (event, filePath) => {
  event.preventDefault();
  sendVmpFileToRenderer(filePath);
});

app.whenReady().then(() => {
  const fileArg = process.argv.find((arg) => {
    const l = arg.toLowerCase();
    return l.endsWith('.vmp') || l.endsWith('.vm') || l.endsWith('.vmpack');
  });
  createWindow(fileArg);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
