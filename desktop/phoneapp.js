'use strict';
/* Instalowanie programu na telefonie prosto z komputera, przez kabel i debugowanie USB. Plik APK w tej samej wersji co program na komputerze
   pobieramy z wydania na GitHubie dopiero po kliknięciu, sprawdzamy sumę SHA-256 i oddajemy go adb. Zgody na telefonie nadal daje właściciel. */
const crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path');
const PKG = 'io.github.jkusa87art.phonelink', BASE = 'https://github.com/jkusa87-art/Phone-Link-by-Paker/releases/', APK = 'Phone-Link-Android.apk';
/** Wersja z „dumpsys package”: '0.13.2', '' gdy programu nie ma, null gdy telefon nic nie powiedział. */
function version(out) {
  const s = String(out); if (!s.trim()) return null; const m = /\bversionName=(\d+(?:\.\d+)*)/.exec(s);
  return !m || /^\s*User 0:.*\binstalled=false\b/m.test(s) ? '' : m[1];
}
const older = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); return false; };
/** Powód odmowy z komunikatu adb. */
const why = (s) => (/USER_RESTRICTED|INSTALL_FAILED_ABORTED|VERIFICATION_FAILURE|canceled by user/i.test(s) ? 'refused' : /INSUFFICIENT_STORAGE|not enough space/i.test(s) ? 'space' : /UPDATE_INCOMPATIBLE|INCONSISTENT_CERTIFICATES/.test(s) ? 'other' : 'fail');

class PhoneApp {
  /** o: adb (run, cables), ver, fetch, push(), base (tylko w testach) */
  constructor(o) { this.o = o; this.have = new Map(); this.busy = ''; this.err = ''; }
  /** Telefon, na którym programu brakuje albo jest starszy: {serial, name, have, busy, err}. */
  state() {
    for (const s of this.o.adb.cables) { const h = this.have.get(s); if (h && (this.busy === s || (h.v !== null && (!h.v || older(h.v, this.o.ver))))) return { serial: s, name: h.name, have: h.v || '', busy: this.busy === s, err: this.err }; }
    return null;
  }
  async check() {
    if (this.busy) return; const l = this.o.adb.cables; for (const s of [...this.have.keys()]) if (!l.includes(s)) { this.have.delete(s); this.err = ''; }
    for (const s of l) { const h = this.have.get(s); if (!h || Date.now() - h.at > 8000) await this.ask(s); }
  }
  async ask(serial) {
    const sh = (...a) => this.o.adb.run(['-s', serial, 'shell', ...a]).catch(() => ''), was = this.have.get(serial);
    const v = version(await sh('dumpsys', 'package', PKG)), name = (was && was.name) || String(await sh('getprop', 'ro.product.model')).trim().slice(0, 60) || serial;
    this.have.set(serial, { v, name, at: Date.now() }); if (!was || was.v !== v) this.o.push();
  }
  async get(file) {
    const base = this.o.base || BASE, load = async (u) => { const r = await this.o.fetch(u, { signal: AbortSignal.timeout(120000) }); if (r.status === 404) return null; if (!r.ok) throw new Error('http ' + r.status); return Buffer.from(await r.arrayBuffer()); };
    for (const dir of [`download/v${this.o.ver}/`, 'latest/download/']) { // wersja testowa nie ma jeszcze wydania: wtedy ostatnie
      const sums = await load(base + dir + 'SHA256SUMS.txt'); if (!sums) continue; const want = new RegExp('^([0-9a-f]{64}) [ *]' + APK.replace(/\./g, '\\.') + '\\s*$', 'm').exec(sums.toString()), apk = want && await load(base + dir + APK);
      if (!apk || crypto.createHash('sha256').update(apk).digest('hex') !== want[1]) throw new Error('suma kontrolna'); return fs.writeFileSync(file, apk);
    }
    throw new Error('brak wydania');
  }
  /** → 'ok' albo powód: net, refused, space, other, fail */
  async install(serial) {
    if (this.busy || !this.o.adb.cables.includes(serial)) return ''; this.busy = serial; this.err = ''; this.o.push(); let dir = '', err = 'net';
    try {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'paker-phone-')); const file = path.join(dir, APK); await this.get(file); err = 'fail';
      const out = await this.o.adb.run(['-s', serial, 'install', '-r', file], 240000); if (!/\bSuccess\b/.test(out)) throw new Error(out);
      err = ''; await this.o.adb.run(['-s', serial, 'shell', 'am', 'start', '-n', PKG + '/.MainActivity']).catch(() => {});
    } catch (e) { const s = `${e.message} ${e.out || ''}`; console.log('program na telefon', s.slice(0, 600)); if (err === 'fail') err = why(s); }
    if (dir) try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* sprzątnie system */ }
    await this.ask(serial); this.err = err; this.busy = ''; this.o.push(); return err || 'ok';
  }
}
module.exports = { PhoneApp, version, older, why };
