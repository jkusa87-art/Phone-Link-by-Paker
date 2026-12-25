'use strict';
/* Pamięć telefonu jako dysk w Windows: rclone + WinFsp montują WebDAV telefonu.
   rclone rozmawia tylko z lokalnym pośrednikiem (127.0.0.1, hasło na jedno uruchomienie), a ten przekazuje
   wszystko do telefonu przypiętym połączeniem TLS. */
const http = require('http'), crypto = require('crypto'), cp = require('child_process'), fs = require('fs'), path = require('path');
const HOP = new Set(['connection', 'keep-alive', 'proxy-authorization', 'te', 'trailer', 'upgrade', 'authorization', 'host']);
const eq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };

/** Pośrednik: getPeer() zwraca bieżące połączenie, więc zmiana Wi-Fi ↔ USB nie odłącza dysku. */
function gateway(getPeer) {
  const secret = crypto.randomBytes(24).toString('hex');
  const srv = http.createServer((q, r) => {
    if (!eq(q.headers.authorization || '', 'Bearer ' + secret)) { r.writeHead(401).end(); return; }
    const peer = getPeer(); if (!peer || !q.url.startsWith('/dav')) { r.writeHead(503).end(); return; }
    const h = {}; for (const [k, v] of Object.entries(q.headers)) if (!HOP.has(k)) h[k] = v;
    const u = peer.request(q.method, q.url, h, (a) => {
      const o = {}; for (const [k, v] of Object.entries(a.headers)) if (!HOP.has(k)) o[k] = v;
      r.writeHead(a.statusCode, o); a.pipe(r); a.on('error', () => r.destroy());
    });
    u.setTimeout(60000, () => u.destroy(new Error('timeout')));
    u.on('error', () => { if (r.headersSent) r.destroy(); else r.writeHead(503).end(); });
    q.on('aborted', () => u.destroy()); r.on('close', () => { if (!r.writableFinished) u.destroy(); });
    q.pipe(u);
  });
  srv.requestTimeout = 0; srv.headersTimeout = 60000;
  return new Promise((ok, no) => { srv.once('error', no); srv.listen(0, '127.0.0.1', () => ok({ port: srv.address().port, secret, close: () => { srv.close(); srv.closeAllConnections(); } })); });
}

const winfsp = () => { for (const p of [process.env['ProgramFiles(x86)'], process.env.ProgramFiles]) if (p && fs.existsSync(path.join(p, 'WinFsp', 'bin', 'winfsp-x64.dll'))) return true; return false; };
const freeLetter = (want) => { const all = [want, ...'PTUVWXYZQRSONMLKJIHGFE'].filter(Boolean); return all.find((l) => { try { fs.accessSync(l + ':\\'); return false; } catch (e) { return e.code === 'ENOENT'; } }) || null; };

class Drive {
  constructor({ exe, cache, getPeer, onState }) { Object.assign(this, { exe, cache, getPeer, onState }); this.p = null; this.letter = null; }
  get on() { return !!this.letter; }
  async start(label, want, key) {
    if (this.p) return this.letter;
    if (!fs.existsSync(this.exe) || !winfsp()) throw Object.assign(new Error('winfsp'), { code: 'WINFSP' });
    const letter = freeLetter(want); if (!letter) throw new Error('letter');
    this.gw = await gateway(this.getPeer);
    this.rcPort = await new Promise((ok) => { const s = http.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
    this.rcPass = crypto.randomBytes(18).toString('hex');
    /* „:” i „/” nie mogą być w etykiecie dysku */
    const vol = String(label).replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').trim().slice(0, 30) || 'Phone';
    /* sekrety idą przez środowisko, nie przez wiersz poleceń widoczny w Menedżerze zadań; stała nazwa zdalnego
       źródła dla telefonu sprawia, że niedokończony zapis jest wznawiany przy następnym podłączeniu */
    const remote = 'PHONE' + String(key).replace(/[^0-9a-z]/gi, '').toUpperCase().slice(0, 24);
    const env = { ...process.env, RCLONE_CONFIG: path.join(this.cache, 'none.conf'), ['RCLONE_CONFIG_' + remote + '_TYPE']: 'webdav', ['RCLONE_CONFIG_' + remote + '_URL']: `http://127.0.0.1:${this.gw.port}/dav`, ['RCLONE_CONFIG_' + remote + '_VENDOR']: 'owncloud', ['RCLONE_CONFIG_' + remote + '_BEARER_TOKEN']: this.gw.secret, RCLONE_RC_USER: 'paker', RCLONE_RC_PASS: this.rcPass, NO_PROXY: '127.0.0.1', HTTP_PROXY: '', HTTPS_PROXY: '' };
    fs.mkdirSync(this.cache, { recursive: true });
    const args = ['mount', remote.toLowerCase() + ':', letter + ':', '--volname', vol, '--vfs-cache-mode', 'full', '--cache-dir', this.cache, '--vfs-cache-max-size', '4G', '--vfs-cache-max-age', '24h', '--vfs-write-back', '1s', '--dir-cache-time', '5s', '--attr-timeout', '1s', '--vfs-read-chunk-size', '8M', '--transfers', '4', '--low-level-retries', '5', '--timeout', '60s', '--no-console', '--rc', '--rc-addr', '127.0.0.1:' + this.rcPort, '--log-level', 'NOTICE'];
    const p = cp.spawn(this.exe, args, { env, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    this.p = p; this.err = ''; p.stderr.on('data', (d) => { this.err = (this.err + d).slice(-4000); });
    let dead = false; p.on('error', () => { dead = true; });
    p.on('exit', () => { dead = true; if (this.p === p) { this.clean(); this.onState(); } });
    for (let i = 0; i < 80 && !dead; i++) { await new Promise((r) => setTimeout(r, 250)); if (fs.existsSync(letter + ':\\')) { this.letter = letter; this.watch = setInterval(() => this.poll(), 2000); this.onState(); return letter; } }
    p.kill(); this.clean(); throw new Error('mount: ' + this.err.slice(-300));
  }
  clean() { clearInterval(this.watch); if (this.gw) this.gw.close(); this.gw = null; this.p = null; this.letter = null; this.pending = 0; }
  rc(cmd) {
    return new Promise((ok, no) => {
      const r = http.request({ host: '127.0.0.1', port: this.rcPort, path: '/' + cmd, method: 'POST', auth: 'paker:' + this.rcPass, headers: { 'content-type': 'application/json', 'content-length': 2 } }, (a) => { let s = ''; a.on('data', (d) => { s += d; }); a.on('end', () => { try { ok(JSON.parse(s)); } catch (e) { no(e); } }); });
      r.on('error', no); r.setTimeout(3000, () => r.destroy(new Error('timeout'))); r.end('{}');
    });
  }
  /** Ile plików czeka jeszcze na zapis w telefonie. */
  async poll() { try { const d = (await this.rc('vfs/stats')).diskCache || {}; const n = (d.uploadsInProgress || 0) + (d.uploadsQueued || 0); if (n !== this.pending) { this.pending = n; this.onState(); } return n; } catch { return this.pending || 0; } }
  /** Odłącza dysk; czeka, aż pliki dotrą do telefonu (najwyżej ms). Zwraca liczbę plików, które nie zdążyły – zostaną wysłane przy następnym podłączeniu. */
  async stop(ms = 30000) {
    const p = this.p; if (!p) return 0; let n = 0;
    await new Promise((r) => setTimeout(r, 1200)); // opóźnienie zapisu rclone (1 s)
    for (const end = Date.now() + ms; this.p === p && (n = await this.poll()) > 0 && Date.now() < end;) await new Promise((r) => setTimeout(r, 400));
    if (this.p !== p) return n;
    const gone = new Promise((r) => { p.once('exit', r); setTimeout(r, 6000); });
    try { await this.rc('core/quit'); } catch { /* kończy się przed odpowiedzią */ }
    await Promise.race([gone, new Promise((r) => setTimeout(r, 4000))]); if (p.exitCode === null) p.kill();
    await gone; if (this.p === p) this.clean(); this.onState(); return n;
  }
}
module.exports = { Drive, gateway, winfsp, freeLetter };
