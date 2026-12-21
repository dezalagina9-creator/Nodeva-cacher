const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('nodevaBridge', {
  onAdms: (cb) => { ipcRenderer.on('adms', (_e, m) => cb(m)); ipcRenderer.send('adms-ready'); },
  info: () => ipcRenderer.invoke('adms-info'),
  googleLogin: (url) => ipcRenderer.invoke('google-login', url),
});
