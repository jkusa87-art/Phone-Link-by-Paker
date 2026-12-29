'use strict';
/* Ekran telefonu w oknie na komputerze: obraz, dźwięk, mysz, klawiatura i pliki. Robi to scrcpy (Apache 2.0) przez debugowanie USB,
   więc aplikacja Paker na telefonie nie jest do tego potrzebna. Tu: wybór telefonu, uruchomienie, przejście na Wi-Fi i komunikaty. */
const cp = require('child_process'), fs = require('fs'), path = require('path');
const KEYS = { back: 4, home: 3, recent: 187 }, DIR = '/sdcard/Download/Paker/Telefon/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isWifi = (s) => /:\d+$|\._adb/.test(s);
/** „adb devices -l” → [{serial, name, state, wifi}]; state: ok, ask (telefon czeka na zgodę), off. */
function devices(out) {
  return String(out).split(/\r?\n/).slice(1).map((x) => /^(\S+)\s+(device|unauthorized|authorizing|offline|no permissions|connecting)\b(.*)$/.exec(x.trim())).filter(Boolean)
    .map((m) => ({ serial: m[1], name: ((/\bmodel:(\S+)/.exec(m[3]) || [])[1] || m[1]).replace(/_/g, ' ').slice(0, 60), state: m[2] === 'device' ? 'ok' : /unauth|authorizing/.test(m[2]) ? 'ask' : 'off', wifi: isWifi(m[1]) }));
}
/** Parametry scrcpy. o: serial, title, sdk, sound, dark, fast, hid, pad. */
function args(o) {
  const a = ['--serial=' + o.serial, '--window-title=' + o.title, '--shortcut-mod=lalt', '--keep-active', '--push-target=' + DIR];
  if (o.hid) a.push('--keyboard=uhid'); if (o.pad) a.push('--gamepad=uhid'); if (!o.sound || o.sdk < 30) a.push('--no-audio'); if (o.dark) a.push('--turn-screen-off');
  if (o.fast) a.push('--max-size=1024', '--max-fps=30', '--video-bit-rate=3M'); return a;
}
/** Adres telefonu w sieci Wi-Fi z „ip route”. */
const wifiIp = (s) => { const m = /\bdev wlan\d+\b[^\n]*\bsrc (\d+\.\d+\.\d+\.\d+)/.exec(String(s)); return m ? m[1] : ''; };

class Mirror {
  /** o: exe, adb (z link.js: run, exe), opts() → {sound,dark,fast,wifi}, quiet() → dźwięk komputera idzie już do telefonu, pad() → czy przekazać pad, save(), push(), note({t,n}) */
  constructor(o) { this.o = o; this.devs = []; this.proc = null; this.serial = ''; this.on = false; this.live = false; this.err = ''; this.warn = ''; this.busy = ''; this.log = ''; this.sdk = 0; this.sound = false; this.gen = 0; }
  state() { return { on: this.on, live: this.live, serial: this.serial, err: this.err, warn: this.warn, busy: this.busy, devs: this.devs, sound: this.sound, wifi: this.o.opts().wifi ? this.o.opts().wifi.name : '' }; }
  async list() {
    let l = []; try { l = devices(await this.o.adb.run(['devices', '-l'])); } catch { /* adb nie działa */ }
    if (JSON.stringify(l) !== JSON.stringify(this.devs)) { this.devs = l; this.o.push(); } return l;
  }
  sh(serial, ...a) { return this.o.adb.run(['-s', serial, 'shell', ...a]); }
  fail(e) { this.on = false; this.live = false; this.err = e; this.o.push(); }
  async start(serial, hid = true) {
    if (this.on || this.busy) return; const g = ++this.gen; this.on = true; this.live = false; this.err = ''; this.warn = ''; this.o.push();
    if (!fs.existsSync(this.o.exe)) return this.fail('missing');
    const l = await this.list(), d = l.find((x) => x.serial === serial) || l.find((x) => x.state === 'ok' && !x.wifi) || l.find((x) => x.state === 'ok') || l[0]; if (g !== this.gen) return;
    if (!d) return this.fail('none'); if (d.state !== 'ok') return this.fail(d.state === 'ask' ? 'ask' : 'lost');
    this.serial = d.serial; let sdk = 0; try { sdk = parseInt(await this.sh(d.serial, 'getprop', 'ro.build.version.sdk'), 10) || 0; await this.sh(d.serial, 'mkdir', '-p', DIR); } catch { /* scrcpy samo zgłosi kłopot */ }
    if (g !== this.gen) return; this.sdk = sdk; const c = this.o.opts(), useHid = hid && sdk >= 29; this.sound = !!c.sound && sdk >= 30 && !this.o.quiet();
    const dir = path.dirname(this.o.exe), p = cp.spawn(this.o.exe, args({ serial: d.serial, title: d.name, sdk, sound: this.sound, dark: c.dark, fast: c.fast, hid: useHid, pad: useHid && this.o.pad() }), { cwd: dir, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ADB: this.o.adb.exe, SCRCPY_SERVER_PATH: path.join(dir, 'scrcpy-server'), SCRCPY_ICON_DIR: dir } });
    this.proc = p; let log = '', rest = '';
    const read = (b) => { if (this.proc !== p) return; log = (log + b).slice(-8000); this.log = log; const s = (rest + b).split(/\r?\n/); rest = s.pop().slice(-4000); for (const x of s) this.line(x); };
    for (const s of [p.stdout, p.stderr]) { s.setEncoding('utf8'); s.on('data', read); }
    p.on('error', () => { if (this.proc === p) { this.proc = null; this.fail('missing'); } });
    p.on('close', (code) => {
      if (this.proc !== p) return; this.proc = null; if (code) console.log('ekran telefonu', code, log.slice(-1500));
      if (code && useHid && /uhid/i.test(log)) { this.on = false; return void this.start(d.serial, false); } // starszy Android nie daje udawać klawiatury
      this.fail(!code ? '' : code === 2 || /device .*(offline|not found)|Device disconnected/i.test(log) ? 'lost' : /unauthorized/i.test(log) ? 'ask' : 'show');
    });
  }
  line(x) {
    if (!this.live && /INFO: Renderer:/.test(x)) { this.live = true; this.o.push(); }
    if (this.warn !== 'input' && /INJECT_EVENTS|Injecting (input )?(events|to another)/i.test(x)) { this.warn = 'input'; this.o.push(); }
    let m = /INFO: (.*) successfully (pushed|installed)/.exec(x); if (m) return this.o.note({ ok: true, app: m[2] === 'installed', n: m[1].split(/[\\/]/).pop() });
    m = /ERROR: Failed to (push|install) (.*?)( to \/sdcard\/.*)?$/.exec(x); if (m) this.o.note({ ok: false, app: m[1] === 'install', n: m[2].split(/[\\/]/).pop() });
  }
  /** Zamyka okno łagodnie, żeby telefon odzyskał swój ekran i ustawienia. */
  stop() {
    this.gen++; const p = this.proc; this.proc = null; this.on = false; this.live = false; this.err = ''; this.warn = ''; this.o.push(); if (!p || p.exitCode !== null) return Promise.resolve();
    return new Promise((ok) => { const t = setTimeout(() => p.kill('SIGKILL'), 3000); p.on('close', () => { clearTimeout(t); ok(); }); if (process.platform === 'win32') cp.execFile('taskkill', ['/pid', String(p.pid)], { windowsHide: true }, () => {}); else p.kill('SIGTERM'); });
  }
  /** Zmiana ustawień przy otwartym oknie. */
  async again() { if (!this.on) return; const s = this.serial; await this.stop(); return this.start(s); }
  key(k) { if (this.on && this.serial && Object.hasOwn(KEYS, k)) return this.sh(this.serial, 'input', 'keyevent', String(KEYS[k])).catch(() => {}); }
  /** Ekran układu klawiatury w telefonie: tam wybiera się np. polskie litery. */
  layout() { if (this.serial) return this.sh(this.serial, 'am', 'start', '-a', 'android.settings.HARD_KEYBOARD_SETTINGS').catch(() => {}); }

  /* ---- Wi-Fi: telefon przyjmuje połączenia tylko od komputerów, na które zezwolono; działa do ponownego uruchomienia telefonu ---- */
  async connect(at) { try { return /^(already )?connected to/m.test(await this.o.adb.run(['connect', at])); } catch { return false; } }
  async wifi(serial) {
    if (this.busy) return; const was = this.on; if (was) await this.stop(); this.busy = 'wifi'; this.err = ''; this.o.push(); let at = '';
    try {
      const d = (await this.list()).find((x) => x.state === 'ok' && !x.wifi && (!serial || x.serial === serial));
      if (d) {
        const ip = wifiIp(await this.sh(d.serial, 'ip', 'route')); if (!ip) throw new Error('bez Wi-Fi');
        const port = async () => parseInt(await this.sh(d.serial, 'getprop', 'service.adb.tcp.port').catch(() => ''), 10) || 0;
        let n = await port(); if (!(n > 0)) { await this.o.adb.run(['-s', d.serial, 'tcpip', '5555']); for (let i = 0; i < 40 && !((n = await port()) > 0); i++) await sleep(250); }
        for (let i = 0; i < 5 && !at && n > 0; i++) { if (await this.connect(ip + ':' + n)) at = ip + ':' + n; else await sleep(700); }
        if (at) { this.o.opts().wifi = { at, name: d.name }; this.o.save(); }
      } else { const w = this.o.opts().wifi; if (w && await this.connect(w.at)) at = w.at; }
      if (!at) throw new Error('brak połączenia'); let ok = false; for (let i = 0; i < 10 && !ok; i++) { ok = (await this.list()).some((x) => x.serial === at && x.state === 'ok'); if (!ok) await sleep(500); } if (!ok) throw new Error('brak zgody');
    } catch (e) { console.log('Wi-Fi', e.message); at = ''; }
    this.busy = ''; if (!at) { this.err = 'wifi'; this.o.push(); return; } this.o.push(); return this.start(at);
  }
  /** Telefon przestaje przyjmować połączenia przez Wi-Fi. */
  async wifiOff() {
    if (this.busy) return; const w = this.o.opts().wifi, at = this.devs.filter((d) => /:\d+$/.test(d.serial)).map((d) => d.serial); this.busy = 'off'; if (this.on && isWifi(this.serial)) await this.stop(); this.o.push();
    for (const s of at) { await this.o.adb.run(['-s', s, 'usb']).catch(() => {}); await this.o.adb.run(['disconnect', s]).catch(() => {}); }
    if (w) { this.o.opts().wifi = null; this.o.save(); } this.busy = ''; await this.list(); this.o.push();
  }
}
module.exports = { Mirror, devices, args, wifiIp };
