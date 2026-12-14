const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');

let mainWindow = null;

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
      try {
        app.addRecentDocument(initialFilePath);
        const content = fs.readFileSync(initialFilePath, 'utf-8');
        mainWindow?.webContents.send('vm:open-file', content, path.basename(initialFilePath));
      } catch (err) {
        console.error('Failed to open .vmp file:', err);
      }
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

ipcMain.handle('vm:save-vmp', async (_event, defaultName, content) => {
  if (!mainWindow || typeof content !== 'string') return false;
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: 'Save VECTOR MASTER Project',
    defaultPath: typeof defaultName === 'string' && defaultName ? defaultName : 'design.vmp',
    filters: [{ name: 'VECTOR MASTER Project', extensions: ['vmp'] }],
  });
  if (canceled || !filePath) return false;
  try {
    fs.writeFileSync(filePath, content, 'utf-8');
    app.addRecentDocument(filePath);
    return true;
  } catch (err) {
    console.error('Failed to write .vmp file:', err);
    return false;
  }
});

ipcMain.handle('vm:save-export', async (_event, defaultName, base64Data) => {
  if (!mainWindow || typeof base64Data !== 'string') return false;
  const safeName = typeof defaultName === 'string' && defaultName ? defaultName : 'export.svg';
  const ext = path.extname(safeName).replace('.', '').toLowerCase() || 'svg';
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: 'Export Design',
    defaultPath: safeName,
    filters: [{ name: `${ext.toUpperCase()} File`, extensions: [ext] }],
  });
  if (canceled || !filePath) return false;
  try {
    const buffer = Buffer.from(base64Data, 'base64');
    fs.writeFileSync(filePath, buffer);
    return true;
  } catch (err) {
    console.error('Failed to write export file:', err);
    return false;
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
  if (mainWindow && fs.existsSync(filePath)) {
    try {
      app.addRecentDocument(filePath);
      const content = fs.readFileSync(filePath, 'utf-8');
      mainWindow.webContents.send('vm:open-file', content, path.basename(filePath));
    } catch (err) {
      console.error('Failed to open file:', err);
    }
  }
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
