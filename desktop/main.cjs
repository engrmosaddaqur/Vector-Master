const { app, BrowserWindow, dialog, ipcMain } = require('electron');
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
};

function sendVmpFileToRenderer(filePath) {
  if (!mainWindow || !filePath || !fs.existsSync(filePath)) return;
  try {
    app.addRecentDocument(filePath);
    const content = fs.readFileSync(filePath, 'utf-8');
    if (filePath.toLowerCase().endsWith('.vmp')) {
      lastSavedVmpPath = filePath;
    }
    mainWindow.webContents.send('vm:open-file', content, path.basename(filePath), filePath);
  } catch (err) {
    console.error('Failed to open .vmp file:', err);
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
      const fileArg = argv.find((arg) => arg.toLowerCase().endsWith('.vmp') && fs.existsSync(arg));
      if (fileArg) {
        sendVmpFileToRenderer(fileArg);
      }
    }
  });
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
    icon: path.join(__dirname, 'icon.png'),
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
ipcMain.on('vm:close', () => mainWindow?.close());
ipcMain.on('vm:reset-vmp-path', () => {
  lastSavedVmpPath = null;
});

ipcMain.handle('vm:save-vmp', async (_event, defaultName, content, options = {}) => {
  if (!mainWindow || typeof content !== 'string') {
    return { ok: false, canceled: false, error: 'Missing document payload.' };
  }
  const forceDialog = Boolean(options && options.forceDialog);
  const silentIfKnown = Boolean(options && options.silentIfKnown);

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

  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: 'Save VECTOR MASTER Project',
    defaultPath,
    filters: [{ name: 'VECTOR MASTER Project (*.vmp)', extensions: ['vmp'] }],
  });
  if (canceled || !filePath) {
    return { ok: false, canceled: true };
  }
  try {
    fs.writeFileSync(filePath, content, 'utf-8');
    lastSavedVmpPath = filePath;
    app.addRecentDocument(filePath);
    return {
      ok: true,
      canceled: false,
      filePath,
      fileName: path.basename(filePath),
    };
  } catch (err) {
    console.error('Failed to write .vmp file:', err);
    return { ok: false, canceled: false, error: err instanceof Error ? err.message : 'Write failed' };
  }
});

ipcMain.handle('vm:save-export', async (_event, defaultName, base64Data, _mimeType) => {
  if (!mainWindow || typeof base64Data !== 'string') {
    return { ok: false, canceled: false, error: 'Missing export data.' };
  }
  const safeName = typeof defaultName === 'string' && defaultName ? defaultName : 'export.svg';
  const ext = path.extname(safeName).replace('.', '').toLowerCase() || 'svg';
  const label = FORMAT_LABELS[ext] || `${ext.toUpperCase()} File`;
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: 'Export Design',
    defaultPath: path.join(app.getPath('documents'), safeName),
    filters: [
      { name: `${label} (*.${ext})`, extensions: [ext] },
      { name: 'All Files', extensions: ['*'] },
    ],
  });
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
  if (!mainWindow) return { canceled: true };
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
    title: 'Open or Import Design File',
    properties: ['openFile'],
    filters: [
      {
        name: 'All Supported Vector & Image Files',
        extensions: ['vmp', 'svg', 'ai', 'pdf', 'eps', 'dxf', 'png', 'jpg', 'jpeg', 'webp', 'json'],
      },
      { name: 'VECTOR MASTER Project (*.vmp)', extensions: ['vmp'] },
      { name: 'Vector Files (*.svg, *.ai, *.pdf, *.eps, *.dxf)', extensions: ['svg', 'ai', 'pdf', 'eps', 'dxf'] },
      { name: 'Raster Images (*.png, *.jpg, *.webp)', extensions: ['png', 'jpg', 'jpeg', 'webp'] },
      { name: 'All Files', extensions: ['*'] },
    ],
  });
  if (canceled || !filePaths || filePaths.length === 0) {
    return { canceled: true };
  }
  const filePath = filePaths[0];
  try {
    const buffer = fs.readFileSync(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const isText = ext === '.vmp' || ext === '.svg' || ext === '.dxf' || ext === '.eps' || ext === '.json';
    if (ext === '.vmp') {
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

app.on('open-file', (event, filePath) => {
  event.preventDefault();
  sendVmpFileToRenderer(filePath);
});

app.whenReady().then(() => {
  const fileArg = process.argv.find((arg) => arg.toLowerCase().endsWith('.vmp'));
  createWindow(fileArg);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
