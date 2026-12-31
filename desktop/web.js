'use strict';
/* iPhone, iPad i każdy inny telefon przez zwykłą przeglądarkę: http://adres:47812/#<klucz z kodu QR>.
   Klucz jest po znaku #, więc przeglądarka nie wysyła go przez sieć. Po nim obie strony wyliczają klucze sesji, a wszystkie polecenia, teksty
   i pliki idą zaszyfrowane (shared/seal.js). Sama strona przychodzi zwykłym http, dlatego program każe używać tego w zaufanej sieci. */
const http = require('http'), crypto = require('crypto'), fs = require('fs'), path = require('path'), S = require('./app/seal.js');
const PORT = 47812, CHUNK = 1 << 20, MAXBODY = CHUNK + 65536, MAXFILE = 50e9;
const PAGE = { '/': ['web.html', 'text/html; charset=utf-8'], '/web.js': ['web.js', 'text/javascript; charset=utf-8'], '/seal.js': ['seal.js', 'text/javascript; charset=utf-8'], '/pad.js': ['pad.js', 'text/javascript; charset=utf-8'], '/i18n.js': ['i18n.js', 'text/javascript; charset=utf-8'], '/style.css': ['style.css', 'text/css; charset=utf-8'], '/icon.png': ['icon.png', 'image/png'], '/apple-touch-icon.png': ['icon.png', 'image/png'] };
const HEAD = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY' };
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'";
/** Nazwa pliku z telefonu bez ścieżek i znaków, których nie przyjmie Windows. */
function cleanName(n) {
  let s = String(n || '').split(/[\\/]/).pop().replace(/[<>:"|?*\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '_').replace(/[. ]+$/, '').trim(); const e = path.extname(s).slice(0, 20); s = s.slice(0, s.length - path.extname(s).length).slice(0, 120) + e;
  return !s || /^\.+$/.test(s) ? 'plik' : /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s) ? '_' + s : s;
}
/** Nagłówek JSON + dane: 4 bajty długości, JSON, reszta. */
const pack = (o, data) => { const j = Buffer.from(JSON.stringify(o)), h = Buffer.alloc(4); h.writeUInt32BE(j.length); return Buffer.concat(data ? [h, j, data] : [h, j]); };
function unpack(u) { const b = Buffer.from(u.buffer, u.byteOffset, u.length), n = b.readUInt32BE(0); if (n > b.length - 4) throw new Error('długość'); return { o: JSON.parse(b.toString('utf8', 4, 4 + n)), data: b.subarray(4 + n) }; }

class Web {
  /** o: dir() folder zapisu, name() nazwa komputera, can() → {ctl, clip}, ev(zdarzenie), release(), getClip(), setClip(t), push(), got(plik) */
  constructor(o) { this.o = o; this.srv = null; this.key = null; this.sess = new Map(); this.files = []; this.ups = new Map(); this.recv = []; this.next = 1; }
  start(key) {
    this.key = Buffer.from(key); if (this.srv) return Promise.resolve();
    const srv = http.createServer((q, r) => { r.on('error', () => {}); this.serve(q, r).catch((e) => { if (!r.headersSent) r.writeHead(e.http || 400, HEAD); r.end(); }); }); srv.requestTimeout = 60000; srv.headersTimeout = 15000; srv.maxConnections = 64;
    return new Promise((ok, no) => {
      const go = (port) => { srv.once('error', (e) => (port && e.code === 'EADDRINUSE' ? go(0) : no(e))); srv.listen(port, () => { srv.removeAllListeners('error'); srv.on('error', () => {}); this.srv = srv; this.port = srv.address().port; this.t = setInterval(() => this.tidy(), 1000); ok(); }); }; go(PORT);
    });
  }
  /** Nowy klucz odcina wszystkie telefony, które zeskanowały poprzedni kod. */
  rekey(key) { this.key = Buffer.from(key); for (const s of this.sess.values()) this.drop(s); this.sess.clear(); this.o.push(); }
  stop() { clearInterval(this.t); for (const s of this.sess.values()) this.drop(s); this.sess.clear(); for (const u of this.ups.values()) this.cancel(u); const s = this.srv; this.srv = null; this.files = []; if (s) { s.close(); s.closeAllConnections(); } }
  get count() { let n = 0; for (const s of this.sess.values()) if (s.live) n++; return n; }
  state() { return { count: this.count, files: this.files.map((f) => ({ id: f.id, name: f.name, size: f.size })), recv: this.recv, busy: [...this.ups.values()].map((u) => ({ name: u.name, part: u.size ? u.at / u.size : 0 })) }; }
  drop(s) { if (s.held) { s.held = false; this.o.release(); } s.live = false; }
  tidy() {
    const now = Date.now(); let ch = false; for (const [k, s] of this.sess) { if (s.held && now - s.at > 3000) { s.held = false; this.o.release(); } if (s.live && now - s.at > 8000) { s.live = false; ch = true; } if (now - s.at > 12 * 3600e3) this.sess.delete(k); }
    for (const u of this.ups.values()) if (now - u.t > 120000) { this.cancel(u); ch = true; } if (ch) this.o.push();
  }
  cancel(u) { this.ups.delete(u.id); u.gone = true; u.fh.close().catch(() => {}).then(() => fs.promises.rm(u.part, { force: true })).catch(() => {}); }
  async body(q, max) { const l = []; let n = 0; for await (const d of q) { n += d.length; if (n > max) throw Object.assign(new Error('za duże'), { http: 413 }); l.push(d); } return Buffer.concat(l); }
  async serve(q, r) {
    const u = q.url.split('?')[0];
    if (q.method === 'GET') { const p = Object.hasOwn(PAGE, u) && PAGE[u]; if (!p) return void r.writeHead(404, HEAD).end(); const b = await fs.promises.readFile(path.join(__dirname, 'app', p[0])); return void r.writeHead(200, { ...HEAD, 'content-type': p[1], ...(u === '/' ? { 'content-security-policy': CSP } : {}) }).end(b); }
    if (q.method !== 'POST' || (u !== '/s' && u !== '/m')) return void r.writeHead(404, HEAD).end();
    const send = (b) => r.writeHead(200, { ...HEAD, 'content-type': 'application/octet-stream' }).end(Buffer.from(b));
    if (u === '/s') {
      const b = await this.body(q, 256), cn = b.subarray(0, 16); try { if (cn.length !== 16) throw 0; S.open(S.derive(this.key, cn, 'paker-web-hello', 32), 0, 'hello', b.subarray(16)); } catch { throw Object.assign(new Error('klucz'), { http: 403 }); }
      const sid = crypto.randomBytes(16), k = S.derive(this.key, Buffer.concat([cn, sid]), 'paker-web-1', 64), s = { sid: sid.toString('hex'), a: k.slice(0, 32), b: k.slice(32), max: 0, seen: new Set(), at: Date.now(), live: false, held: false };
      if (this.sess.size >= 32) { const old = [...this.sess.values()].sort((x, y) => x.at - y.at)[0]; this.drop(old); this.sess.delete(old.sid); } this.sess.set(s.sid, s); return send(Buffer.concat([sid, S.seal(s.b, 0, 'hello', cn)]));
    }
    const b = await this.body(q, MAXBODY), s = b.length > 40 && this.sess.get(b.toString('hex', 0, 16)); if (!s) throw Object.assign(new Error('sesja'), { http: 401 });
    const n = b.readUInt32BE(16) * 2 ** 32 + b.readUInt32BE(20); if (!Number.isSafeInteger(n) || n < 1 || n <= s.max - 1000 || s.seen.has(n)) throw Object.assign(new Error('powtórka'), { http: 401 });
    let m; try { m = unpack(S.open(s.a, n, 'm', b.subarray(24))); } catch { throw Object.assign(new Error('szyfr'), { http: 401 }); }
    if (s.seen.has(n)) throw Object.assign(new Error('powtórka'), { http: 401 }); s.seen.add(n); if (n > s.max) { s.max = n; for (const x of s.seen) if (x <= n - 1000) s.seen.delete(x); }
    s.at = Date.now(); if (!s.live) { s.live = true; this.o.push(); }
    let a; try { a = await this.op(m.o, m.data, s); } catch (e) { console.log('przeglądarka', e.message); a = [{ err: e.code === 'ENOSPC' ? 'space' : 'fail' }]; } send(S.seal(s.b, n, 'm', pack(a[0], a[1])));
  }
  /** Polecenie z telefonu → [odpowiedź, dane] */
  async op(o, data, s) {
    const can = this.o.can();
    switch (o.op) {
      case 'st': return [{ name: this.o.name(), ctl: can.ctl, clip: can.clip, files: this.files.map((f) => ({ id: f.id, name: f.name, size: f.size })) }];
      case 'ev': if (!can.ctl) return [{ err: 'off' }]; for (const e of (Array.isArray(o.l) ? o.l : []).slice(0, 400)) if (e && ['m', 'b', 'w', 'k', 'x'].includes(e.t)) { if (e.t === 'b' && e.d !== undefined) s.held = !!e.d; this.o.ev(e); } return [{}];
      case 'getclip': if (!can.clip) return [{ err: 'off' }]; { const t = await this.o.getClip(); return [t === null ? { err: 'hidden' } : { s: t.slice(0, 200000) }]; }
      case 'setclip': if (!can.clip) return [{ err: 'off' }]; if (typeof o.s !== 'string' || o.s.length > 200000) return [{ err: 'fail' }]; await this.o.setClip(o.s); return [{}];
      case 'up': return this.up(o, data, s);
      case 'cancel': { const u = this.ups.get(s.sid + ':' + o.id); if (u) { this.cancel(u); this.o.push(); } return [{}]; }
      case 'dn': {
        const f = this.files.find((x) => x.id === o.id); if (!f || !Number.isSafeInteger(o.at) || o.at < 0) return [{ err: 'gone' }]; const n = Math.max(0, Math.min(CHUNK, f.size - o.at)), b = Buffer.alloc(n), h = await fs.promises.open(f.path, 'r').catch(() => null); if (!h) return [{ err: 'gone' }];
        try { let i = 0; while (i < n) { const { bytesRead } = await h.read(b, i, n - i, o.at + i); if (!bytesRead) return [{ err: 'gone' }]; i += bytesRead; } } finally { await h.close(); } return [{ size: f.size }, b];
      }
      default: return [{ err: 'fail' }];
    }
  }
  async up(o, data, s) {
    const id = s.sid + ':' + o.id; let u = this.ups.get(id);
    if (!u) {
      if (o.at !== 0 || !Number.isSafeInteger(o.id) || !Number.isSafeInteger(o.size) || o.size < 0 || o.size > MAXFILE || this.ups.size >= 16) return [{ err: 'fail' }];
      const dir = this.o.dir(), name = cleanName(o.name), part = path.join(dir, '.' + crypto.randomBytes(6).toString('hex') + '.part'); u = { id, name, dir, part, size: o.size, at: 0, t: Date.now(), busy: true }; this.ups.set(id, u);
      try { u.fh = await fs.promises.open(part, 'wx'); } catch (e) { this.ups.delete(id); throw e; } u.busy = false;
    }
    u.t = Date.now(); if (u.busy || u.gone) return [{ err: 'fail' }]; if (o.at + data.length === u.at && data.length) return [{ at: u.at }]; // odpowiedź zginęła po drodze
    if (o.at !== u.at || u.at + data.length > u.size || (!data.length && u.size)) return [{ err: 'fail' }];
    u.busy = true; try { let i = 0; while (i < data.length) i += (await u.fh.write(data, i, data.length - i, u.at + i)).bytesWritten; } catch (e) { this.cancel(u); throw e; } u.at += data.length; u.busy = false;
    if (u.at < u.size) { this.o.push(); return [{ at: u.at }]; }
    this.ups.delete(id); await u.fh.close(); const e = path.extname(u.name), base = u.name.slice(0, u.name.length - e.length); let f = path.join(u.dir, u.name); for (let i = 2; fs.existsSync(f); i++) f = path.join(u.dir, `${base} (${i})${e}`);
    await fs.promises.rename(u.part, f); this.recv = [{ name: path.basename(f), file: f, size: u.size }, ...this.recv].slice(0, 30); this.o.push(); return [{ at: u.at, done: path.basename(f) }];
  }
  /** Pliki, które komputer daje telefonowi. */
  async share(list) { for (const p of list.slice(0, 200)) { const st = await fs.promises.stat(p).catch(() => null); if (st && st.isFile() && !this.files.some((f) => f.path === p)) this.files.push({ id: this.next++, path: p, name: path.basename(p), size: st.size }); } this.o.push(); }
  unshare(id) { this.files = id ? this.files.filter((f) => f.id !== id) : []; this.o.push(); }
}
module.exports = { Web, cleanName, pack, unpack };
