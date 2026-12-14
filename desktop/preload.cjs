const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  minimize: () => ipcRenderer.send('vm:minimize'),
  maximize: () => ipcRenderer.send('vm:maximize'),
  close: () => ipcRenderer.send('vm:close'),
  saveVmpFile: (defaultName, content) => ipcRenderer.invoke('vm:save-vmp', defaultName, content),
  saveExportFile: (defaultName, base64Data, mimeType) =>
    ipcRenderer.invoke('vm:save-export', defaultName, base64Data, mimeType),
  getPrinters: () => ipcRenderer.invoke('vm:get-printers'),
  printHtml: (payload) => ipcRenderer.invoke('vm:print-html', payload),
  onOpenFile: (callback) => {
    const handler = (_event, content, fileName) => callback(content, fileName);
    ipcRenderer.on('vm:open-file', handler);
    return () => ipcRenderer.removeListener('vm:open-file', handler);
  },
});
