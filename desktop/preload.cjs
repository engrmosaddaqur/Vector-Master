const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  minimize: () => ipcRenderer.send('vm:minimize'),
  maximize: () => ipcRenderer.send('vm:maximize'),
  close: () => ipcRenderer.send('vm:close'),
  saveVmpFile: (defaultName, content) => ipcRenderer.invoke('vm:save-vmp', defaultName, content),
  onOpenFile: (callback) => {
    const handler = (_event, content, fileName) => callback(content, fileName);
    ipcRenderer.on('vm:open-file', handler);
    return () => ipcRenderer.removeListener('vm:open-file', handler);
  },
});
