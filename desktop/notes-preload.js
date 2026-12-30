const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('notes', {
  send: (a, v) => ipcRenderer.send('note', String(a), v),
  on: (ch, cb) => { if (['note', 'off', 'mute', 'clear'].includes(ch)) ipcRenderer.on(ch, (e, v) => cb(v)); },
});
