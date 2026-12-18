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
  openFileDialog: () => ipcRenderer.invoke('vm:open-file-dialog'),
  getPrinters: () => ipcRenderer.invoke('vm:get-printers'),
  printHtml: (payload) => ipcRenderer.invoke('vm:print-html', payload),
  onOpenFile: (callback) => {
    const handler = (_event, content, fileName, filePath) => callback(content, fileName, filePath);
    ipcRenderer.on('vm:open-file', handler);
    return () => ipcRenderer.removeListener('vm:open-file', handler);
  },
});
