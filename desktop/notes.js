'use strict';
/* Powiadomienia z telefonu: okienka w rogu ekranu i lista ostatnich. Treść jest tylko w pamięci programu, nigdy na dysku.
   Własne okno zamiast powiadomień Windows: działa bez wpisów w systemie, a treść nie zostaje w centrum powiadomień. */
const { BrowserWindow, ipcMain, screen } = require('electron'), path = require('path');
const MAX = 30, W = 380;
const text = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, n);
/** Zdarzenie z telefonu → wpis na liście albo null. */
function clean(e) {
  if (!/^[0-9a-f]{8,64}$/.test(e.k) || typeof e.p !== 'string' || !/^[\w.]{1,200}$/.test(e.p)) return null;
  return { k: e.k, p: e.p, app: text(e.app, 60) || e.p, title: text(e.h, 160), text: e.hid ? '' : text(e.s, 1000), hid: !!e.hid, icon: typeof e.i === 'string' && e.i.length < 60000 && /^[A-Za-z0-9+/]+=*$/.test(e.i) ? 'data:image/png;base64,' + e.i : '', at: Date.now(), live: true };
}
class Notes {
  constructor(o) {
    this.o = o; this.list = []; this.win = null;
    ipcMain.on('note', (e, a, v) => {
      if (!this.win || e.sender !== this.win.webContents) return;
      if (a === 'ready') { this.ready = true; for (const n of this.wait.splice(0)) this.show(n); }
      else if (a === 'open') o.open(); else if (a === 'size') this.place(+v || 0);
    });
    this.wait = [];
  }
  event(e) {
    if (e.t === 'noteoff') { const n = this.list.find((x) => x.k === e.k); if (n) n.live = false; if (this.win) this.win.webContents.send('off', String(e.k)); this.o.push(); return; }
    const n = clean(e); if (!n) return; this.list = [n, ...this.list.filter((x) => x.k !== n.k)].slice(0, MAX); this.show(n); this.o.push();
  }
  show(n) {
    if (!this.win) this.make(); if (!this.ready) { this.wait.push(n); return; }
    const t = this.o.texts(); this.win.webContents.send('note', { ...n, text: n.hid ? t.hidden : n.text, close: t.close });
  }
  make() {
    this.ready = false;
    const w = new BrowserWindow({ width: W, height: 10, show: false, frame: false, transparent: true, resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, focusable: false, hasShadow: false, alwaysOnTop: true, webPreferences: { preload: path.join(__dirname, 'notes-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false } });
    this.win = w; w.setAlwaysOnTop(true, 'pop-up-menu'); w.setContentProtection(true); // nie widać ich przy udostępnianiu ekranu i na zrzutach
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.webContents.on('will-navigate', (e) => e.preventDefault());
    w.on('closed', () => { if (this.win === w) { this.win = null; this.ready = false; } }); w.loadFile(path.join(__dirname, 'notes.html'));
  }
  /** Okno ma dokładnie wysokość okienek, więc nie zasłania niczego poza nimi. */
  place(h) {
    const w = this.win; if (!w) return; if (h < 1) { w.hide(); return; }
    const a = screen.getPrimaryDisplay().workArea, H = Math.min(Math.ceil(h), a.height); w.setBounds({ x: a.x + a.width - W, y: a.y + a.height - H, width: W, height: H }); if (!w.isVisible()) { w.showInactive(); w.setContentProtection(true); }
  }
  mute(p) { this.list = this.list.filter((n) => n.p !== p); if (this.win) this.win.webContents.send('mute', p); this.o.push(); }
  clear() { this.list = []; this.wait = []; if (this.win) this.win.webContents.send('clear'); }
  end() { this.clear(); const w = this.win; this.win = null; if (w && !w.isDestroyed()) w.destroy(); }
}
module.exports = { Notes, clean };
