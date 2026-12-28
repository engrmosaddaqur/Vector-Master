const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  minimize: () => ipcRenderer.send('vm:minimize'),
  maximize: () => ipcRenderer.send('vm:maximize'),
  close: () => ipcRenderer.send('vm:close'),
  resetVmpPath: () => ipcRenderer.send('vm:reset-vmp-path'),
  saveVmpFile: (defaultName, content, options) =>
    ipcRenderer.invoke('vm:save-vmp', defaultName, content, options),
  saveExportFile: (defaultName, base64Data, mimeType) =>
    ipcRenderer.invoke('vm:save-export', defaultName, base64Data, mimeType),
  pickSavePath: (options) => ipcRenderer.invoke('vm:pick-save-path', options),
  writeSavedFile: (filePath, base64Data, preserveLastPath) =>
    ipcRenderer.invoke('vm:write-saved-file', filePath, base64Data, Boolean(preserveLastPath)),
  openFileDialog: () => ipcRenderer.invoke('vm:open-file-dialog'),
  openPopoutPanel: (panelId, title) => ipcRenderer.invoke('vm:open-popout-panel', panelId, title),
  getPrinters: () => ipcRenderer.invoke('vm:get-printers'),
  printHtml: (payload) => ipcRenderer.invoke('vm:print-html', payload),
  onOpenFile: (callback) => {
    const handler = (_event, content, fileName, filePath, isVmpack) =>
      callback(content, fileName, filePath, Boolean(isVmpack));
    ipcRenderer.on('vm:open-file', handler);
    return () => ipcRenderer.removeListener('vm:open-file', handler);
  },
  recovery: {
    ensureDir: (dirPath) => ipcRenderer.invoke('vm:recovery-ensure-dir', dirPath),
    writeTempFile: (targetPath, content, isBase64) =>
      ipcRenderer.invoke('vm:recovery-write-temp', targetPath, content, Boolean(isBase64)),
    computeSha256: (filePath) => ipcRenderer.invoke('vm:recovery-sha256', filePath),
    atomicRename: (tempPath, targetPath) =>
      ipcRenderer.invoke('vm:recovery-atomic-rename', tempPath, targetPath),
    appendLine: (filePath, line) => ipcRenderer.invoke('vm:recovery-append-line', filePath, line),
    readText: (filePath) => ipcRenderer.invoke('vm:recovery-read-text', filePath),
    exists: (filePath) => ipcRenderer.invoke('vm:recovery-exists', filePath),
    removeFile: (filePath) => ipcRenderer.invoke('vm:recovery-remove-file', filePath),
    removeDirRecursive: (dirPath) => ipcRenderer.invoke('vm:recovery-remove-dir', dirPath),
    listSessions: () => ipcRenderer.invoke('vm:recovery-list-sessions'),
  },
});
