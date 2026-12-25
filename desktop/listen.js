'use strict';
/* Dźwięk komputera w przeglądarce dowolnego telefonu lub tabletu w tej samej sieci: http://adres:47810/<klucz>/
   Strona gra strumień PCM. Adres zawiera losowy klucz; bez niego serwer odpowiada 404. */
const http = require('http'), crypto = require('crypto'), fs = require('fs'), path = require('path');
const PORT = 47810;
class Listen {
  constructor(onCount) { this.onCount = onCount; this.clients = new Set(); this.srv = null; }
  start(lang) {
    if (this.srv) return Promise.resolve(this.info());
    this.key = crypto.randomBytes(9).toString('base64url'); this.lang = lang;
    const page = fs.readFileSync(path.join(__dirname, 'listen.html'));
    const srv = http.createServer((q, r) => {
      const base = '/' + this.key + '/'; const u = q.url.split('?')[0];
      if (q.method !== 'GET' || !u.startsWith(base)) { r.writeHead(404).end(); return; }
      const h = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };
      if (u === base) { r.writeHead(200, { ...h, 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'" }).end(page); return; }
      if (u === base + 'pcm') {
        if (this.clients.size >= 16) { r.writeHead(503).end(); return; }
        r.writeHead(200, { ...h, 'content-type': 'application/octet-stream' }); r.flushHeaders(); q.socket.setNoDelay(true);
        this.clients.add(r); this.onCount(this.clients.size); r.on('error', () => {});
        r.on('close', () => { this.clients.delete(r); this.onCount(this.clients.size); }); return;
      }
      r.writeHead(404).end();
    });
    srv.requestTimeout = 0;
    return new Promise((ok, no) => {
      const go = (port) => { srv.once('error', (e) => (port && e.code === 'EADDRINUSE' ? go(0) : no(e))); srv.listen(port, () => { srv.removeAllListeners('error'); srv.on('error', () => {}); this.srv = srv; ok(this.info()); }); };
      go(PORT);
    });
  }
  info() { return { port: this.srv.address().port, key: this.key }; }
  /** Kto nie nadąża, traci fragment dźwięku zamiast zbierać opóźnienie. */
  push(buf) { for (const r of this.clients) if (r.writableLength < 60000) r.write(buf); }
  stop() { if (!this.srv) return; for (const r of this.clients) r.destroy(); this.srv.close(); this.srv.closeAllConnections(); this.srv = null; this.clients.clear(); this.onCount(0); }
}
module.exports = { Listen };
