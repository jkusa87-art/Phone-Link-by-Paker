const { contextBridge, ipcRenderer } = require('electron');
const sync = (k) => ipcRenderer.sendSync('sync', k);
contextBridge.exposeInMainWorld('paker', {
  version: () => sync('version'),
  openUrl: (u) => ipcRenderer.send('openUrl', String(u)),
  setLang: (l, t) => ipcRenderer.send('setLang', String(l), t),
  cmd: (name, arg) => ipcRenderer.invoke('cmd', String(name), arg),
  onState: (cb) => ipcRenderer.on('state', (e, s) => cb(s)),
  onCode: (cb) => ipcRenderer.on('code', (e, s) => cb(s)),
  onCam: (cb) => ipcRenderer.on('cam', (e, b, turn) => cb(b, turn)),
  onMic: (cb) => ipcRenderer.on('mic', (e, b) => cb(b)),
  castSend: (m) => ipcRenderer.send('cast', m),
  onCast: (cb) => ipcRenderer.on('cast', (e, m) => cb(m)),
  onMirror: (cb) => ipcRenderer.on('mirror', (e, n) => cb(n)),
  onTab: (cb) => ipcRenderer.on('tab', (e, k) => cb(k)),
  speaker: (b) => ipcRenderer.send('speaker', b),
});
contextBridge.exposeInMainWorld('pakerFolder', (a) => ipcRenderer.invoke('paker-folder', a));
