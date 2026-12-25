'use strict';
/* Ekran komputera na telefonie. Tryb „second”: PakerScreen.exe włącza wirtualny monitor (Virtual Display Driver), tryb „copy”: główny ekran.
   Okno programu przechwytuje i koduje obraz (app/cast.js), a tu idzie on do telefonu: 4 bajty długości, 1 bajt znaczników, klatka. */
const cp = require('child_process'), fs = require('fs');
/** Uruchamia pomocnika i oddaje jego kod wyjścia i wypis. */
const run = (exe, args) => new Promise((ok) => { if (!fs.existsSync(exe)) return ok({ code: 5, out: '' }); cp.execFile(exe, args, { windowsHide: true }, (e, out) => ok({ code: e ? (typeof e.code === 'number' ? e.code : 6) : 0, out: String(out) })); });

class ScreenLink {
  /** o: exe, peer(), info(), opts() → {mode,size,touch}, primary() → {x,y,w,h}, cast(polecenie), push() */
  constructor(o) { this.o = o; this.on = false; this.live = false; this.err = ''; this.area = null; this.req = null; this.proc = null; this.fmt = null; this.off = Promise.resolve(); }
  /** Szerokość i wysokość wirtualnego monitora: kształt ekranu telefonu, wysokość według wybranej wielkości liter. */
  want() { const i = this.o.info() || {}, h = this.o.opts().size === 1080 ? 1080 : 720, k = i.sw > 0 && i.sh > 0 ? Math.max(1.25, Math.min(2.4, i.sw / i.sh)) : 16 / 9; return { w: Math.round(h * k / 8) * 8, h }; }
  async start() {
    if (this.on) return; this.on = true; this.err = ''; this.o.push(); await this.off; if (!this.on) return;
    if (this.o.opts().mode === 'copy') { this.area = this.o.primary(); return this.cast(); }
    const { w, h } = this.want(); if (!fs.existsSync(this.o.exe)) return this.fail('missing');
    const p = cp.spawn(this.o.exe, ['run', String(w), String(h)], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }); this.proc = p; p.stdin.on('error', () => {}); p.stderr.on('data', (d) => console.log('ekran', String(d).trim()));
    let s = ''; p.stdout.on('data', (d) => { s += d; const l = s.split(/\r?\n/); s = l.pop(); for (const x of l) { const m = /^ON (-?\d+) (-?\d+) (\d+) (\d+)$/.exec(x); if (!m || this.proc !== p) continue; const first = !this.area; this.area = { x: +m[1], y: +m[2], w: +m[3], h: +m[4] }; if (first) this.cast(); } });
    p.on('error', () => { if (this.proc === p) this.fail('missing'); });
    this.off = new Promise((ok) => p.on('close', ok)); p.on('exit', (c) => { if (this.proc !== p) return; this.proc = null; this.fail(c === 4 ? 'driver' : 'monitor'); });
  }
  cast() { if (this.on && this.o.peer()) this.o.cast({ t: 'start', w: this.area.w, h: this.area.h, usb: !!this.o.usb() }); }
  fail(e) { this.stop(); this.err = e; this.o.push(); }
  stop() {
    const was = this.on; this.on = false; this.live = false; this.area = null; this.fmt = null; if (was) this.o.cast({ t: 'stop' });
    const r = this.req; this.req = null; if (r) { r.end(); setTimeout(() => r.destroy(), 800); }
    const p = this.proc; this.proc = null; if (p) { p.stdin.end(); setTimeout(() => { if (p.exitCode === null) p.kill(); }, 6000).unref(); } this.o.push(); return this.off;
  }
  /** Wiadomości z okna: open (nowy rozmiar lub kodek), f (klatka), err. */
  got(m) {
    if (!this.on || !m) return;
    if (m.t === 'open') { this.fmt = { w: m.w | 0, h: m.h | 0, c: m.c === 'vp8' ? 'vp8' : 'avc' }; this.open(); }
    else if (m.t === 'f' && this.req) { const b = Buffer.from(m.b.buffer || m.b, m.b.byteOffset || 0, m.b.byteLength), h = Buffer.alloc(5); h.writeUInt32BE(b.length + 1, 0); h[4] = m.k ? 1 : 0; this.req.write(h); this.req.write(b); if (!this.live) { this.live = true; this.o.push(); } }
    else if (m.t === 'err') { console.error('ekran', m.m); this.fail('capture'); }
  }
  open() {
    const old = this.req; this.req = null; if (old) old.end(); const peer = this.o.peer(), f = this.fmt; if (!peer || !f) return;
    const r = peer.request('POST', `/screen?w=${f.w}&h=${f.h}&c=${f.c}&touch=${this.o.opts().touch ? 1 : 0}`, {}, (a) => { a.resume(); ended(a.statusCode); });
    let done = false; const ended = (s) => {
      if (done) return; done = true; if (this.req !== r) return; this.req = null; this.live = false; if (s && s !== 200) r.destroy();
      if (s === 410) return void this.stop(); if (s === 423) return this.fail('off'); if (s === 404) return this.fail('old'); if (s === 400 || s === 500) return this.fail('phone');
      this.o.push(); setTimeout(() => this.again(), 1200);
    };
    this.req = r; r.on('error', () => ended(0)); r.on('close', () => ended(0)); r.flushHeaders(); this.o.cast({ t: 'sync' });
  }
  /** Po przerwie w sieci: to samo okno i monitor, nowe połączenie. */
  again() { if (this.on && !this.req && this.fmt && this.o.peer()) this.open(); else if (this.on && this.area && !this.fmt) this.cast(); }
  event(e) { if (!this.on) return; if (e.t === 'screen') this.stop(); else if (e.t === 'ack') this.o.cast({ t: 'ack', n: e.n | 0 }); else if (e.t === 'key') this.o.cast({ t: 'key' }); }
}
module.exports = { ScreenLink, run };
