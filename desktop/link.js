'use strict';
/* Połączenie z telefonem: szukanie w sieci, kabel USB (adb), parowanie i szyfrowane żądania.
   Telefon ma własny certyfikat bez urzędu, więc zamiast łańcucha zaufania sprawdzamy jego odcisk
   zapamiętany przy parowaniu – zanim wyślemy choć jeden bajt żądania. */
const tls = require('tls'), https = require('https'), dgram = require('dgram'), crypto = require('crypto'), os = require('os'), cp = require('child_process');
const PORT = 47800, UDP = 47801, HELLO = 'PAKER-PHONE-LINK?1';
const sha = (...p) => { const h = crypto.createHash('sha256'); p.forEach((x) => h.update(x)); return h.digest(); };

function connect(host, port, check, cb) {
  const s = tls.connect({ host, port, rejectUnauthorized: false, minVersion: 'TLSv1.2' });
  let done = false; const end = (e) => { if (done) return; done = true; clearTimeout(t); if (e) { s.destroy(); cb(e); } else cb(null, s); };
  const t = setTimeout(() => end(new Error('timeout')), 6000);
  s.once('error', end); s.once('close', () => end(new Error('closed')));
  s.once('secureConnect', () => {
    const c = s.getPeerCertificate(); if (!c || !c.raw) return end(new Error('cert'));
    const fp = sha(c.raw); s.setNoDelay(true); s.pakerFp = fp;
    end(check(fp) ? null : Object.assign(new Error('fingerprint'), { code: 'FINGERPRINT' }));
  });
}
class Peer {
  /** at: {host, port}; fp: odcisk (hex) albo null przed parowaniem (wtedy pilnujemy, by wszystkie połączenia miały ten sam). */
  constructor(at, fp, token) {
    this.at = at; this.fp = fp ? Buffer.from(fp, 'hex') : null; this.token = token || '';
    this.agent = new https.Agent({ keepAlive: true, maxSockets: 24, maxFreeSockets: 8 });
    this.agent.createConnection = (o, cb) => { connect(this.at.host, this.at.port, (f) => { if (!this.fp) this.fp = f; return f.length === this.fp.length && crypto.timingSafeEqual(f, this.fp); }, cb); };
  }
  request(method, path, headers, onRes) {
    const r = https.request({ host: 'phone', method, path, agent: this.agent, headers: { ...(headers || {}), ...(this.token ? { authorization: 'Bearer ' + this.token } : {}) } }, onRes);
    return r;
  }
  call(method, path, timeout = 8000) {
    return new Promise((ok, no) => {
      const r = this.request(method, path, method === 'POST' ? { 'content-length': 0 } : {}, (res) => {
        let s = ''; res.setEncoding('utf8'); res.on('data', (d) => { s += d; if (s.length > 1e6) r.destroy(new Error('big')); });
        res.on('end', () => { if (res.statusCode !== 200) return no(Object.assign(new Error('http ' + res.statusCode), { status: res.statusCode })); try { ok(JSON.parse(s || '{}')); } catch (e) { no(e); } });
        res.on('error', no);
      });
      r.on('error', no); if (timeout) r.setTimeout(timeout, () => r.destroy(new Error('timeout'))); r.end();
    });
  }
  close() { this.agent.destroy(); }
}

const code = (fp, pc, ph, name) => String(sha('paker-phone-link-1', fp, pc, ph, name).readUInt32BE(0) % 1000000).padStart(6, '0');
const cleanName = (n) => String(n).replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim().slice(0, 40) || 'PC';
/** Parowanie. onCode(kod, nazwa telefonu) → obietnica zgody na komputerze. */
async function pair(at, pcName, onCode, signal) {
  const p = new Peer(at, null), nonce = crypto.randomBytes(32), name = cleanName(pcName), q = encodeURIComponent;
  const stop = () => p.close(); if (signal) signal.addEventListener('abort', stop, { once: true });
  try {
    const a = await p.call('POST', `/pair/start?name=${q(name)}&commit=${sha(nonce).toString('hex')}`);
    if (!/^[0-9a-f]{64}$/.test(a.nonce) || !/^[0-9a-f]{32}$/.test(a.sid)) throw new Error('bad');
    await p.call('POST', `/pair/show?sid=${a.sid}&nonce=${nonce.toString('hex')}`);
    const here = onCode(code(p.fp, nonce, Buffer.from(a.nonce, 'hex'), name), String(a.name));
    const there = p.call('GET', `/pair/wait?sid=${a.sid}`, 100000);
    const no = Promise.resolve(here).then((ok) => { if (!ok) throw Object.assign(new Error('declined'), { status: 499 }); });
    const [t] = await Promise.all([there, no]);
    if (!/^[\w-]{40,}$/.test(t.token)) throw new Error('bad');
    return { id: String(a.id).slice(0, 64), name: String(a.name).slice(0, 60), fp: p.fp.toString('hex'), token: t.token, host: at.host, port: at.port };
  } finally { p.close(); if (signal) signal.removeEventListener('abort', stop); }
}

/* ---- szukanie telefonu w sieci ---- */
const ip2n = (s) => s.split('.').reduce((a, b) => a * 256 + +b, 0), n2ip = (n) => [24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) % 256).join('.');
function nets() {
  const o = [];
  for (const l of Object.values(os.networkInterfaces())) for (const a of l || []) if ((a.family === 'IPv4' || a.family === 4) && !a.internal && !a.address.startsWith('169.254.')) o.push(a);
  return o;
}
function discover(ms = 2500, targets) {
  return new Promise((ok) => {
    const found = new Map(), s = dgram.createSocket({ type: 'udp4' });
    s.on('error', () => {});
    s.on('message', (m, r) => { try { const j = JSON.parse(m.toString()); if (j.paker === 'phone-link' && j.id) found.set(String(j.id), { id: String(j.id).slice(0, 64), name: String(j.name || '').slice(0, 60), host: r.address, port: +j.port || PORT }); } catch { /* obca odpowiedź */ } });
    s.bind(0, () => {
      try { s.setBroadcast(true); } catch { /* bez rozgłaszania */ }
      const send = (h) => s.send(HELLO, UDP, h, () => {});
      const ask = () => { if (targets) return targets.forEach(send); send('255.255.255.255'); for (const a of nets()) { const m = ip2n(a.netmask), n = ip2n(a.address); send(n2ip(Math.floor(n / (2 ** 32 - m)) * (2 ** 32 - m) + (2 ** 32 - m) - 1)); } };
      ask(); setTimeout(ask, 500);
      /* routery, które gubią rozgłaszanie: pytamy po kolei każdy adres małej sieci */
      if (!targets) setTimeout(() => { if (found.size) return; for (const a of nets()) if (ip2n(a.netmask) >= ip2n('255.255.255.0')) { const b = Math.floor(ip2n(a.address) / 256) * 256; for (let i = 1; i < 255; i++) send(n2ip(b + i)); } }, 1000);
    });
    setTimeout(() => { try { s.close(); } catch { /* już zamknięte */ } ok([...found.values()]); }, ms);
  });
}

/* ---- kabel USB: adb forward prowadzi lokalny port do telefonu ---- */
class Usb {
  constructor(exe) { this.exe = exe; this.map = new Map(); this.busy = null; this.cables = []; } // cables: telefony na kablu, które zezwoliły na debugowanie
  run(args, timeout = 12000) { return new Promise((ok, no) => cp.execFile(this.exe, args, { windowsHide: true, timeout, maxBuffer: 1 << 20 }, (e, out) => (e ? no(Object.assign(e, { out: String(out) })) : ok(String(out))))); }
  /** → {phones:[{id,name,host,port,usb}], state: 'none'|'unauthorized'|'closed'|'ok'} ; closed = telefon jest, ale program na nim nie działa */
  scan() { return this.busy || (this.busy = this._scan().finally(() => { this.busy = null; })); }
  async _scan() {
    if (!this.exe) return { phones: [], state: 'none' };
    if (!this.up) { this.up = true; await new Promise((ok) => { const p = cp.spawn(this.exe, ['start-server'], { stdio: 'ignore', windowsHide: true }); p.on('error', ok); p.on('exit', ok); setTimeout(ok, 8000); }); }
    let out; try { out = await this.run(['devices']); } catch { this.cables = []; return { phones: [], state: 'none' }; }
    const l = out.split(/\r?\n/).slice(1).map((x) => x.trim().split(/\s+/)).filter((x) => x.length >= 2), phones = []; let state = 'none';
    this.cables = l.filter((x) => x[1] === 'device' && (process.env.PAKER_TEST || !/^emulator-|:\d+$|\._adb/.test(x[0]))).map((x) => x[0]);
    for (const s of [...this.map.keys()]) if (!l.some((x) => x[0] === s && x[1] === 'device')) this.map.delete(s);
    for (const [serial, st] of l) {
      if (st !== 'device') { if (state === 'none') state = 'unauthorized'; continue; }
      if (/^emulator-|:\d+$|\._adb/.test(serial) && !process.env.PAKER_TEST) continue;
      try {
        let port = this.map.get(serial);
        if (!port) { port = parseInt(await this.run(['-s', serial, 'forward', 'tcp:0', 'tcp:' + PORT]), 10); if (!port) continue; this.map.set(serial, port); }
        const p = new Peer({ host: '127.0.0.1', port }, null);
        try { const h = await p.call('GET', '/hello', 4000); phones.push({ id: String(h.id), name: String(h.name || '').slice(0, 60), host: '127.0.0.1', port, usb: true }); state = 'ok'; }
        catch { if (state !== 'ok') state = 'closed'; } finally { p.close(); }
      } catch { this.map.delete(serial); }
    }
    return { phones, state };
  }
  async stop() { for (const [s, p] of this.map) try { await this.run(['-s', s, 'forward', '--remove', 'tcp:' + p]); } catch { /* odłączony */ } this.map.clear();
    /* proces adb zostaje w tle i trzyma plik programu; nazwa jest nasza, więc nie ruszamy adb innych programów */
    if (process.platform === 'win32' && this.up) await new Promise((ok) => cp.execFile('taskkill', ['/im', require('path').basename(this.exe), '/f'], { windowsHide: true, timeout: 5000 }, () => ok()));
  }
}

/** Pyta wprost podany adres (wpisany ręcznie albo ostatnio używany). */
async function probe(host, port = PORT) { const p = new Peer({ host, port }, null); try { const h = await p.call('GET', '/hello', 4000); return h.paker === 'phone-link' ? { id: String(h.id), name: String(h.name || '').slice(0, 60), host, port } : null; } catch { return null; } finally { p.close(); } }

module.exports = { Peer, pair, discover, Usb, probe, nets, code, PORT, UDP };
