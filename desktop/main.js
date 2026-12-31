'use strict';
/* Telefon jako Pendrive, Kamera i Mikrofon by Paker – program na komputer.
   Proces główny trzyma połączenie z telefonem (link.js), dysk (drive.js), kamerę (PakerCam.exe) i odsłuch w przeglądarce (listen.js).
   Okno (app/) pokazuje stan i przetwarza dźwięk. */
const { app, BrowserWindow, ipcMain, net, dialog, Menu, shell, session, desktopCapturer, safeStorage, Tray, nativeImage, clipboard, screen } = require('electron');
require('./menu-pol.js'); // Wklej pod prawym przyciskiem
const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
const saveDir = require('./paker-folder')('Telefon', 'Phone');
const { Peer, pair, discover, Usb, probe, nets } = require('./link.js');
const { Drive, winfsp } = require('./drive.js');
const { jpegsToPdf } = require('./pdf.js'), { KEYS, lines, touch, pad, padLine, padKeys, PAD0 } = require('./keys.js');
const { ScreenLink, run: helper } = require('./screen.js');
const { Listen } = require('./listen.js'), { Mirror } = require('./mirror.js'), { Notes } = require('./notes.js'), { PhoneApp } = require('./phoneapp.js'), { Web } = require('./web.js'), crypto = require('crypto');
const isWin = process.platform === 'win32';
const vendor = (...p) => path.join(app.isPackaged ? process.resourcesPath : path.join(__dirname, 'vendor'), ...p);
if (!app.requestSingleInstanceLock()) app.quit();
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

let win = null, tray = null, quitting = false, texts = { open: 'Open', quit: 'Quit', title: 'Phone as USB Drive, Webcam and Mic by Paker', hidden: 'Content hidden', close: 'Close' };
const send = (ch, ...a) => { if (win && !win.isDestroyed()) win.webContents.send(ch, ...a); };

/* ---- pamięć programu: sparowane telefony (klucz zaszyfrowany kontem Windows) i ustawienia ---- */
const file = () => path.join(app.getPath('userData'), 'phones.json');
let mem = { phones: [], letter: '', cam: { facing: 'back', size: '1280x720', turn: 0, mirror: false }, last: '', ctl: false, clip: false, note: false, typeCodes: false, screen: { mode: 'second', size: 720, touch: true }, game: false, gameMode: 'xbox', mirror: { sound: true, dark: false, fast: false, wifi: null }, web: { on: false, key: '', ctl: false, clip: false } };
function load() { try { const o = JSON.parse(fs.readFileSync(file(), 'utf8')); mem = { ...mem, ...o, cam: { ...mem.cam, ...(o.cam || {}) }, screen: { ...mem.screen, ...(o.screen || {}) }, mirror: { ...mem.mirror, ...(o.mirror || {}) }, web: { ...mem.web, ...(o.web || {}) }, phones: Array.isArray(o.phones) ? o.phones : [] }; } catch { /* pierwsze uruchomienie */ } }
function save() { try { fs.mkdirSync(path.dirname(file()), { recursive: true }); fs.writeFileSync(file() + '.tmp', JSON.stringify(mem)); fs.renameSync(file() + '.tmp', file()); } catch (e) { console.error(e); } }
const lock = (t) => (safeStorage.isEncryptionAvailable() ? 'e:' + safeStorage.encryptString(t).toString('base64') : 'p:' + t);
const unlock = (t) => { try { return t.startsWith('e:') ? safeStorage.decryptString(Buffer.from(t.slice(2), 'base64')) : t.slice(2); } catch { return ''; } };

/* ---- stan ---- */
const usb = new Usb((process.env.PAKER_TEST && process.env.PAKER_TEST_ADB) || (isWin ? vendor('adb', 'paker-adb.exe') : 'adb'));
const phoneApp = new PhoneApp({ adb: usb, ver: app.getVersion(), fetch: (u, o) => net.fetch(u, o), push: () => push() }); // program na telefon przez kabel
let peer = null, phone = null, info = null, misses = 0, found = [], usbState = 'none', phase = 'search', pairing = null, err = '';
const want = { cam: false, mic: false, spk: false }, busy = { cam: null, mic: null, spk: null }, live = { cam: false, mic: false, spk: false }, why = {};
let camExe = null, camReady = false, camErr = '', lastFrame = null, browser = null, listeners = 0, mute = false;
const drive = new Drive({ exe: vendor('rclone', 'paker-rclone.exe'), cache: path.join(app.getPath('userData'), 'drive-cache'), getPeer: () => peer, onState: () => push() });
const listen = new Listen((n) => { listeners = n; push(); });
const lanIp = () => { const l = nets(); const good = l.filter((a) => /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))/.test(a.address)); return (good.find((a) => phone && phone.host && a.address.split('.').slice(0, 3).join() === phone.host.split('.').slice(0, 3).join()) || good[0] || l[0] || { address: '' }).address; };
function state() {
  return {
    win: isWin, phase, err, usbState, found: found.map((f) => ({ id: f.id, name: f.name, host: f.host, usb: !!f.usb, known: known(f.id) })), phoneApp: phoneApp.state(), web: webState(),
    phones: mem.phones.map((p) => ({ id: p.id, name: p.name })), phone: phone && { id: phone.id, name: phone.name, usb: !!phone.usb, host: phone.host }, info, lost: misses > 1,
    drive: { on: drive.on, letter: drive.letter, pending: drive.pending || 0, busy: driveBusy, need: isWin && !winfsp(), err: driveErr },
    want, live, why, cam: { ...mem.cam, err: camErr, virtual: camReady }, mute, ctl: mem.ctl, clip: mem.clip, note: mem.note, notes: notes.list, old3: !!(info && info.note === undefined), typeCodes: mem.typeCodes, keysErr, scans, screen: { ...mem.screen, on: scr.on, live: scr.live, err: scr.err, area: scr.area }, game: { on: mem.game, mode: mem.gameMode, err: padErr, ready: padReady }, drivers, installing, driverErr, mirror: { ...mir.state(), opts: { sound: mem.mirror.sound, dark: mem.mirror.dark, fast: mem.mirror.fast } }, old2: !!(info && info.screen === undefined), old: !!(info && info.ctl === undefined), listen: browser && { ...browser, url: `http://${lanIp()}:${browser.port}/${browser.key}/`, count: listeners },
  };
}
let pushT = null; const push = () => { if (!pushT) pushT = setTimeout(() => { pushT = null; send('state', state()); }, 30); };

const notes = new Notes({ texts: () => texts, push: () => push(), open: () => { showWin(); send('tab', 'note'); } });

/* ---- ekran na telefonie i sterowniki (instalowane dopiero na życzenie) ---- */
const scrExe = () => vendor('keys', 'PakerScreen.exe');
let drivers = { screen: false, pad: false }, installing = '', driverErr = '';
const scr = new ScreenLink({
  get exe() { return scrExe(); }, peer: () => peer, info: () => info, usb: () => !!(phone && phone.usb), opts: () => mem.screen, push: () => { needKeys(); push(); },
  primary: () => { const b = screen.getPrimaryDisplay().bounds, r = isWin ? screen.dipToScreenRect(null, b) : b; return { x: r.x, y: r.y, w: r.width, h: r.height }; },
  cast: (m) => { if (!win || win.isDestroyed()) return; if (m.t === 'start') win.webContents.executeJavaScript(`window.PakerCast(${JSON.stringify(m)})`, true).catch((e) => console.error(e.message)); else send('cast', m); }, // przechwytywanie ekranu wymaga „kliknięcia”
});
ipcMain.on('cast', (e, m) => { if (win && e.sender === win.webContents) scr.got(m); });
async function castSource() {
  const a = scr.area; if (!a) return null; const c = { x: a.x + a.w / 2, y: a.y + a.h / 2 }, id = () => String(screen.getDisplayNearestPoint(isWin ? screen.screenToDipPoint(c) : c).id);
  for (let i = 0; i < 12 && scr.on; i++) { const l = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } }), s = l.find((x) => x.display_id === id()); if (s) return s; await new Promise((r) => setTimeout(r, 250)); } return null;
}
async function driverState() { if (!isWin) return; const r = await helper(scrExe(), ['status']), m = /screen (\d+) pad (\d+)/.exec(r.out); if (m) drivers = { screen: m[1] !== '0', pad: m[2] !== '0' }; push(); }

/* ---- ekran telefonu na komputerze ---- */
const mir = new Mirror({
  exe: vendor('mirror', 'paker-scrcpy.exe'), adb: usb, opts: () => mem.mirror, save, push: () => push(), note: (n) => send('mirror', n),
  quiet: () => want.spk, pad: () => !mem.game, // dźwięk komputera grający w telefonie wracałby w kółko, a pad z telefonu wracałby do telefonu
});

/* ---- iPhone i inne telefony przez przeglądarkę ---- */
let webErr = '';
const web = new Web({
  dir: () => saveDir(), name: () => os.hostname(), can: () => ({ ctl: mem.web.ctl, clip: mem.web.clip }), push: () => push(), release: () => keyLine('r'),
  ev: (e) => { startKeys(); for (const l of lines(e)) keyLine(l); }, setClip: (t) => setClip(t), getClip: async () => (isWin && await clipboard.has(PRIVATE) ? null : clipboard.readText()),
});
const webKey = (fresh) => { let k = fresh ? null : Buffer.from(unlock(mem.web.key || 'p:'), 'base64url'); if (!k || k.length !== 32) { k = crypto.randomBytes(32); mem.web.key = lock(k.toString('base64url')); save(); } return k; };
async function webStart() { webErr = ''; try { await web.start(webKey()); needKeys(); } catch (e) { console.error(e.message); webErr = 'start'; } push(); }
const webState = () => ({ on: !!web.srv, ctl: mem.web.ctl, clip: mem.web.clip, err: webErr, url: web.srv ? `http://${lanIp()}:${web.port}/#${webKey().toString('base64url')}` : '', net: !!lanIp(), ...web.state() });

/* ---- pad do gier ---- */
let padExe = null, padReady = false, padErr = '', padWas = PAD0;
function startPad() {
  padErr = ''; needKeys(); if (!isWin || !mem.game || mem.gameMode !== 'xbox' || padExe || !peer) return; const exe = vendor('keys', 'PakerPad.exe'); if (!fs.existsSync(exe)) { padErr = 'missing'; return; }
  const p = cp.spawn(exe, [], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true }); padExe = p; p.stdin.on('error', () => {}); p.on('error', () => { padErr = 'missing'; });
  p.stdout.on('data', () => { padReady = true; push(); }); p.on('exit', (c) => { if (padExe !== p) return; padExe = null; padReady = false; padErr = c === 4 ? 'driver' : c ? 'pad' : ''; push(); });
}
function stopPad() { padRest(); const p = padExe; padExe = null; padReady = false; if (p) p.stdin.end(); needKeys(); }
function onPad(e) { const now = pad(e); if (mem.gameMode === 'xbox') { if (padExe && padExe.stdin.writable) padExe.stdin.write(padLine(now) + '\n'); } else { startKeys(); for (const l of padKeys(padWas, now)) keyLine(l); } padWas = now; }
function padRest() { onPadQuiet(PAD0); }
function onPadQuiet(z) { if (padExe && padExe.stdin.writable) padExe.stdin.write(padLine(z) + '\n'); else if (mem.gameMode === 'keys' && keysExe) for (const l of padKeys(padWas, z)) keyLine(l); padWas = z; }

/* ---- łączenie ---- */
const known = (id) => !changedKey.has(id) && mem.phones.some((p) => p.id === id);
let tick = 0, looking = false;
async function look() {
  if (looking || quitting) return; looking = true;
  try {
    if (!peer) {
      const [u, w] = await Promise.all([usb.scan(), discover(2500)]); if (peer || quitting) return;
      usbState = u.state; const l = [...u.phones]; for (const f of w) if (!l.some((x) => x.id === f.id)) l.push(f);
      for (const p of mem.phones) if (p.host && p.host !== '127.0.0.1' && !l.some((x) => x.id === p.id)) { const h = await probe(p.host, p.port); if (h && h.id === p.id) l.push(h); }
      found = l;
      if (phase !== 'pair' && !manualOff) { const k = l.find((f) => f.id === mem.last && known(f.id)) || l.find((f) => known(f.id)); if (k) await open(k); }
    } else {
      try { info = await peer.call('GET', '/info', 5000); if (misses) { misses = 0; restart(); } err = ''; }
      catch (e) { if (e.status === 401) { forget(phone.id); err = 'removed'; await close(); } else if (peer) { misses++; } }
      if (peer && (misses > 1 || (!phone.usb && tick % 3 === 0))) await reroute();
      if (peer && misses > 12) await close();
      tick++;
    }
  } catch (e) { console.error(e); } finally { looking = false; phoneApp.check().catch((e) => console.error(e.message)); push(); if (!quitting) setTimeout(look, peer ? 3000 : 1500); }
}
let manualOff = false; const changedKey = new Set(); // telefony z innym kluczem: tylko nowe parowanie
/** Telefon zmienił adres albo podłączono kabel: to samo sparowanie, nowa droga. */
async function reroute() {
  const u = await usb.scan(); usbState = u.state; let f = u.phones.find((x) => x.id === phone.id);
  if (!f && misses > 1) f = (await discover(1500)).find((x) => x.id === phone.id);
  if (!f || !peer || (f.host === phone.host && f.port === phone.port)) return;
  const old = peer; peer = make(f); const was = misses;
  try { info = await peer.call('GET', '/info', 5000); phone = { ...phone, host: f.host, port: f.port, usb: !!f.usb }; misses = 0; if (was) { old.close(); restart(); } else setTimeout(() => old.close(), 60000); if (!f.usb) remember(f); }
  catch { peer.close(); peer = old; }
}
const make = (f) => { const k = mem.phones.find((p) => p.id === f.id); return new Peer({ host: f.host, port: f.port }, k.fp, unlock(k.token)); };
function remember(f) { const k = mem.phones.find((p) => p.id === f.id); if (!k) return; if (!f.usb) { k.host = f.host; k.port = f.port; } if (f.name) k.name = f.name; mem.last = f.id; save(); }
async function open(f) {
  const p = make(f);
  try { const i = await p.call('GET', '/info', 6000); peer = p; info = i; misses = 0; tick = 0; phone = { id: f.id, name: i.name || f.name, host: f.host, port: f.port, usb: !!f.usb }; phase = 'on'; err = ''; remember(f); hear(); startPad(); }
  catch (e) { p.close(); if (e.status === 401) { forget(f.id); err = 'removed'; } else if (e.code === 'FINGERPRINT') { err = 'changed'; changedKey.add(f.id); } }
  push();
}
function forget(id) { mem.phones = mem.phones.filter((p) => p.id !== id); if (mem.last === id) mem.last = ''; save(); }
async function close() {
  for (const k of ['cam', 'mic', 'spk']) { want[k] = false; end(k); }
  scr.stop(); notes.clear(); const p = peer; peer = null; stopPad(); hear(); await drive.stop(0).catch(() => {}); if (p) p.close(); phone = null; info = null; misses = 0; phase = 'search'; push();
}
async function doPair(f) {
  if (pairing) return; phase = 'pair'; err = ''; const ac = new AbortController(); pairing = { ac, answer: null }; push();
  try {
    const k = await pair({ host: f.host, port: f.port }, os.hostname(), (code, name) => new Promise((ok) => { pairing.answer = ok; send('code', { code, name }); }), ac.signal);
    mem.phones = mem.phones.filter((p) => p.id !== k.id); mem.phones.push({ id: k.id, name: k.name, fp: k.fp, token: lock(k.token), host: f.usb ? '' : k.host, port: f.usb ? 0 : k.port }); mem.last = k.id; save(); changedKey.delete(k.id); manualOff = false;
    phase = 'search'; await open({ ...f, id: k.id, name: k.name });
  } catch (e) { err = ac.signal.aborted || e.status === 499 ? '' : e.status === 403 ? 'declined' : e.status === 429 ? 'wait' : 'pair'; phase = 'search'; }
  finally { pairing = null; send('code', null); push(); }
}

/* ---- strumienie: kamera, mikrofon, głośnik ---- */
function restart() { hear(); startPad(); scr.again(); for (const k of ['cam', 'mic', 'spk']) if (want[k] && !busy[k]) begin(k); }
/* ---- zdarzenia z telefonu: sterowanie, schowek, skaner ---- */
let ev = null, keysExe = null, keysErr = '', scans = [], lastClip = null, clipT = null;
function hear() {
  const old = ev; ev = null; if (old) old.destroy(); keyLine('r'); padRest();
  if (!peer || !info || info.ctl === undefined) return;
  const r = peer.request('GET', `/events?ctl=${mem.ctl ? 1 : 0}&clip=${mem.clip ? 1 : 0}&game=${mem.game ? 1 : 0}&note=${mem.note ? 1 : 0}`, {}, (a) => {
    if (a.statusCode !== 200) { a.resume(); return; }
    let s = ''; a.setEncoding('utf8'); a.on('data', (d) => { if (ev !== r) return; s += d; const l = s.split('\n'); s = l.pop(); if (s.length > 1e6) return r.destroy(); for (const x of l) if (x) { try { onEvent(JSON.parse(x)); } catch (e) { console.error(e.message); } } });
    a.on('error', () => {});
  });
  ev = r; r.setTimeout(15000, () => r.destroy()); // telefon odzywa się co 5 s
  r.on('error', () => {}); r.on('close', () => { if (ev !== r) return; ev = null; keyLine('r'); padRest(); setTimeout(() => { if (!ev && peer) hear(); }, 1500); }); r.end();
}
function startKeys() {
  if (!isWin || keysExe) return; const exe = vendor('keys', 'PakerKeys.exe'); keysErr = ''; if (!fs.existsSync(exe)) { keysErr = 'missing'; return; }
  const p = cp.spawn(exe, [], { stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true }); keysExe = p; p.stdin.on('error', () => {}); p.on('error', () => { keysErr = 'missing'; }); p.on('exit', () => { if (keysExe === p) keysExe = null; });
}
function keyLine(l) { if (keysExe && keysExe.stdin.writable) keysExe.stdin.write(l + '\n'); }
/** Mysz i klawiatura są potrzebne także dotykowi na ekranie i padowi w trybie klawiatury. */
const wantKeys = () => mem.ctl || (web.srv && mem.web.ctl) || mem.typeCodes || (scr.on && mem.screen.touch) || (mem.game && mem.gameMode === 'keys');
function needKeys() { if (wantKeys()) startKeys(); else stopKeys(); }
function stopKeys() { if (wantKeys()) return; const p = keysExe; keysExe = null; if (p) p.stdin.end(); }
function onEvent(e) {
  if (e.t === 'g') { if (mem.game) onPad(e); return; }
  if (e.t === 's') { if (scr.on && mem.screen.touch) { startKeys(); for (const l of touch(e, scr.area)) keyLine(l); } return; }
  if (e.t === 'ack' || e.t === 'key' || e.t === 'screen') return scr.event(e);
  if (['m', 'b', 'w', 'k', 'x'].includes(e.t)) { if (!mem.ctl) return; startKeys(); for (const l of lines(e)) keyLine(l); return; }
  if (e.t === 'note' || e.t === 'noteoff') { if (mem.note) notes.event(e); return; }
  if (e.t === 'clip' && mem.clip && typeof e.s === 'string') { setClip(e.s); return; }
  if (e.t === 'code' && typeof e.s === 'string' && e.s.length < 8000) {
    scans = [{ kind: 'code', text: e.s, format: String(e.f || '').slice(0, 20) }, ...scans].slice(0, 30); setClip(e.s);
    if (mem.typeCodes) { startKeys(); for (const l of lines({ t: 'x', s: e.s.replace(/[\u0000-\u0008\u000a-\u001f\u007f]/g, ' ') })) keyLine(l); for (const l of lines({ t: 'k', k: 'Enter' })) keyLine(l); }
    push(); return;
  }
  if (e.t === 'doc' && Array.isArray(e.ids) && e.ids.length && e.ids.length <= 100) getDoc(e.ids.map(String), !!e.pdf).catch((x) => { console.error(x); scans = [{ kind: 'fail' }, ...scans]; push(); });
}
const grabPage = (id) => new Promise((ok, no) => { if (!/^[0-9a-z]{2,40}$/.test(id)) return no(new Error('id')); const r = peer.request('GET', '/page/' + id, {}, (a) => { if (a.statusCode !== 200) { a.resume(); return no(new Error('page ' + a.statusCode)); } const b = []; let n = 0; a.on('data', (d) => { b.push(d); n += d.length; if (n > 3e7) r.destroy(new Error('big')); }); a.on('end', () => ok(Buffer.concat(b))); a.on('error', no); }); r.on('error', no); r.setTimeout(30000, () => r.destroy(new Error('timeout'))); r.end(); });
const stamp = () => { const d = new Date(), z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}.${z(d.getMinutes())}.${z(d.getSeconds())}`; };
const freeName = (base, ext) => { const dir = saveDir(); let f = path.join(dir, base + ext); for (let i = 2; fs.existsSync(f); i++) f = path.join(dir, `${base} (${i})${ext}`); return f; };
async function getDoc(ids, pdf) {
  const pages = []; for (const id of ids) pages.push(await grabPage(id)); const base = 'Skan ' + stamp(), out = [];
  if (pdf) { const f = freeName(base, '.pdf'); fs.writeFileSync(f, jpegsToPdf(pages)); out.push(f); } else for (const p of pages) { const f = freeName(base, '.jpg'); fs.writeFileSync(f, p); out.push(f); }
  scans = [...out.map((f) => ({ kind: 'doc', file: f, text: path.basename(f), pages: pdf ? pages.length : 1 })).reverse(), ...scans].slice(0, 30); push();
}
/** Schowek komputera → telefon. Tekstów oznaczonych przez menedżery haseł jako prywatne nie wysyłamy. */
const PRIVATE = 'electron application/osclipboard;format="ExcludeClipboardContentFromMonitorProcessing"';
const setClip = (t) => { lastClip = t; clipboard.writeText(t).catch((e) => console.error('schowek', e.message)); };
async function clipWatch() {
  clearInterval(clipT); clipT = null; if (!mem.clip) return;
  let busyClip = false;
  /* to, co było w schowku przed włączeniem, zostaje na komputerze */
  const mark = lastClip = {}; const start = await clipboard.readText().catch(() => ''); if (lastClip === mark) lastClip = start; if (clipT || !mem.clip) return;
  clipT = setInterval(async () => {
    if (busyClip) return; busyClip = true;
    try {
      const was = lastClip, t = await clipboard.readText(); // w trakcie odczytu mógł przyjść tekst z telefonu
      if (!peer || !info || !info.clip || !t || t === was || t === lastClip) return;
      const hidden = isWin && await clipboard.has(PRIVATE); lastClip = t; if (hidden || t.length > 120000) return;
      const b = Buffer.from(t), r = peer.request('POST', '/clip', { 'content-length': b.length }, (a) => a.resume()); r.on('error', () => {}); r.end(b);
    } catch (e) { console.error('schowek', e.message); } finally { busyClip = false; }
  }, 700);
}
function end(k) { const r = busy[k]; busy[k] = null; live[k] = false; if (r) r.destroy(); if (k === 'cam') { lastFrame = null; stopCam(); } push(); }
function again(k, r, e) {
  if (busy[k] !== r) return; busy[k] = null; live[k] = false; why[k] = e || ''; push();
  if (e === 'off' || e === 'error') { want[k] = false; if (k === 'cam') stopCam(); push(); return; }
  setTimeout(() => { if (want[k] && !busy[k] && peer) begin(k); }, 1200);
}
const reason = (s) => (s === 423 ? 'off' : s === 500 ? 'error' : '');
function begin(k) {
  if (!peer || busy[k]) return; why[k] = '';
  if (k === 'cam') {
    const [w, h] = mem.cam.size.split('x'); startCam();
    const r = peer.request('GET', `/cam?facing=${mem.cam.facing}&w=${w}&h=${h}`, {}, (a) => {
      if (a.statusCode !== 200) { a.resume(); return again(k, r, reason(a.statusCode)); }
      live.cam = true; push(); let parts = [], size = 0, need = 4, body = false;
      a.on('data', (d) => {
        if (busy.cam !== r) return; parts.push(d); size += d.length;
        while (size >= need) {
          const b = parts.length === 1 ? parts[0] : Buffer.concat(parts, size);
          if (!body) { const n = b.readUInt32BE(0); if (n < 2 || n > 32e6) { r.destroy(); return; } need = n; body = true; parts = [b.subarray(4)]; size = b.length - 4; }
          else { const f = b.subarray(0, need); parts = [b.subarray(need)]; size = b.length - need; need = 4; body = false; frame(f); }
        }
      });
      a.on('error', () => {}); a.on('close', () => again(k, r));
    });
    busy.cam = r; r.on('error', () => again(k, r)); r.end();
  } else if (k === 'mic') {
    const r = peer.request('GET', '/mic', {}, (a) => {
      if (a.statusCode !== 200) { a.resume(); return again(k, r, reason(a.statusCode)); }
      live.mic = true; push(); let odd = null;
      a.on('data', (d) => { if (odd) { d = Buffer.concat([odd, d]); odd = null; } if (d.length & 1) { odd = d.subarray(d.length - 1); d = d.subarray(0, d.length - 1); } if (d.length) send('mic', d); });
      a.on('error', () => {}); a.on('close', () => again(k, r));
    });
    busy.mic = r; r.on('error', () => again(k, r)); r.end();
  } else {
    const r = peer.request('POST', '/spk', {}, (a) => { a.resume(); a.on('end', () => again(k, r, reason(a.statusCode))); a.on('error', () => again(k, r)); });
    busy.spk = r; r.on('error', () => again(k, r)); r.flushHeaders(); live.spk = true; push();
  }
}
let shownAt = 0;
function frame(f) {
  const turn = ((f[0] & 3) + mem.cam.turn) & 3, jpg = f.subarray(1); lastFrame = { jpg, turn };
  if (camExe && camReady && !camExe.stdin.writableNeedDrain) { const h = Buffer.alloc(5); h.writeUInt32BE(f.length, 0); h[4] = turn | (mem.cam.mirror ? 4 : 0); camExe.stdin.write(h); camExe.stdin.write(jpg); }
  const now = Date.now(); if (win && win.isVisible() && !win.isMinimized() && now - shownAt > 55) { shownAt = now; send('cam', jpg, turn); }
}
function startCam() {
  if (!isWin || camExe) return; const exe = vendor('cam', 'x64', 'PakerCam.exe'); camErr = '';
  if (!fs.existsSync(exe)) { camErr = 'missing'; return; }
  const p = cp.spawn(exe, [], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true }); camExe = p;
  p.stdout.on('data', () => { camReady = true; push(); }); p.stdin.on('error', () => {}); p.on('error', () => { camErr = 'missing'; });
  p.on('exit', (c) => { if (camExe === p) { camExe = null; camReady = false; } if (c === 3) camErr = 'busy'; else if (c) camErr = 'missing'; push(); });
}
function stopCam() { const p = camExe; camExe = null; camReady = false; if (p) { try { p.stdin.end(); } catch { /* zamknięty */ } setTimeout(() => { if (p.exitCode === null) p.kill(); }, 1500); } }
ipcMain.on('speaker', (e, b) => {
  if (!win || e.sender !== win.webContents) return; const d = Buffer.from(b.buffer || b, b.byteOffset || 0, b.byteLength);
  if (busy.spk && live.spk && busy.spk.writableLength < 40000) busy.spk.write(d); // ok. 0,2 s; dalej wolimy zgubić niż opóźniać
  if (browser) listen.push(d);
});

let driveBusy = false, driveErr = '';
const cmds = {
  state: () => state(),
  pair: (id) => { const f = found.find((x) => x.id === id); if (f) doPair(f); },
  pairAnswer: (ok) => { if (pairing && pairing.answer) pairing.answer(!!ok); if (!ok && pairing) pairing.ac.abort(); },
  connect: async (id) => { manualOff = false; const f = found.find((x) => x.id === id); if (!f || peer) return; if (known(id)) await open(f); else doPair(f); },
  address: async (s) => { const m = /^\s*(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{1,5}))?\s*$/.exec(String(s)); if (!m) return 'bad'; const f = await probe(m[1], +m[2] || undefined); if (!f) return 'none'; found = [f, ...found.filter((x) => x.id !== f.id)]; push(); cmds.connect(f.id); return 'ok'; },
  disconnect: async () => { manualOff = true; driveBusy = drive.on; push(); try { if (drive.on) { const n = await drive.stop(); if (n) { driveErr = 'pending'; } } } finally { driveBusy = false; } await close(); },
  forget: async (id) => { const k = mem.phones.find((p) => p.id === id); if (!k) return; if (phone && phone.id === id && peer) { await peer.call('POST', '/unpair', 4000).catch(() => {}); await cmds.disconnect(); } forget(id); manualOff = false; push(); },
  drive: async (on) => {
    if (driveBusy) return; driveBusy = true; driveErr = ''; push();
    try { if (on) { const l = await drive.start(phone.name, mem.letter, phone.id); mem.letter = l; save(); if (process.env.PAKER_TEST !== '1') shell.openPath(l + ':\\'); } else { const n = await drive.stop(); if (n) driveErr = 'pending'; } }
    catch (e) { console.error(e); driveErr = e.code === 'WINFSP' ? 'winfsp' : 'mount'; } finally { driveBusy = false; push(); }
  },
  openDrive: () => { if (drive.letter) shell.openPath(drive.letter + ':\\'); },
  stream: (a) => { const k = a && a.k; if (!(k in want)) return; want[k] = !!a.on; if (a.on) begin(k); else { why[k] = ''; end(k); } if (k === 'spk' && mir.on && mem.mirror.sound) mir.again(); push(); },
  cam: (o) => {
    const c = mem.cam, was = c.size; if (['back', 'front'].includes(o.facing)) c.facing = o.facing; if (/^(640x480|1280x720|1920x1080)$/.test(o.size)) c.size = o.size;
    if (o.turn) c.turn = (c.turn + 1) & 3; if ('mirror' in o) c.mirror = !!o.mirror; save();
    if (o.facing || (o.size && o.size !== was)) { if (busy.cam) { const r = busy.cam; busy.cam = null; r.destroy(); live.cam = false; setTimeout(() => { if (want.cam && !busy.cam) begin('cam'); }, 500); } }
    if ('torch' in o && peer) peer.call('POST', '/cam/set?torch=' + (o.torch ? 1 : 0)).catch(() => {}); push();
  },
  ctl: (on) => { mem.ctl = !!on; save(); if (on) startKeys(); else { keyLine('r'); stopKeys(); } hear(); push(); },
  clip: (on) => { mem.clip = !!on; save(); clipWatch(); hear(); push(); },
  note: (on) => { mem.note = !!on; save(); if (!on) notes.end(); hear(); push(); },
  noteDrop: async (k) => { if (peer && notes.list.some((n) => n.k === k)) await peer.call('POST', '/note?dismiss=' + encodeURIComponent(k)).catch(() => {}); notes.event({ t: 'noteoff', k }); },
  noteMute: async (p) => { if (!peer || !notes.list.some((n) => n.p === p)) return false; try { await peer.call('POST', '/note?mute=' + encodeURIComponent(p)); } catch { return false; } notes.mute(p); return true; },
  noteClear: () => { notes.clear(); push(); },
  typeCodes: (on) => { mem.typeCodes = !!on; save(); if (on) startKeys(); else stopKeys(); push(); },
  openCode: (i) => { const s = scans[i]; if (s && s.kind === 'code' && /^https?:\/\//i.test(s.text)) shell.openExternal(s.text); },
  photo: (bytes) => { const d = new Date(), z = (n) => String(n).padStart(2, '0'); const f = path.join(saveDir(), `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}.${z(d.getMinutes())}.${z(d.getSeconds())}.jpg`); fs.writeFileSync(f, Buffer.from(bytes)); return f; },
  showFile: (f) => { if (path.dirname(path.resolve(String(f))) === path.resolve(saveDir())) shell.showItemInFolder(path.resolve(String(f))); },
  mute: (on) => { mute = !!on; push(); },
  listen: async (on) => { try { if (on) browser = await listen.start(); else { listen.stop(); browser = null; } } catch { browser = null; } push(); },
  copy: (s) => setClip(String(s)),
  screen: async (o) => {
    const m = mem.screen, on = scr.on; let again = false; if (o.mode === 'second' || o.mode === 'copy') { again = m.mode !== o.mode; m.mode = o.mode; } if (o.size === 720 || o.size === 1080) { again = again || (m.size !== o.size && m.mode === 'second'); m.size = o.size; }
    if ('touch' in o) { again = again || m.touch !== !!o.touch; m.touch = !!o.touch; } save();
    if (o.on === false) scr.stop(); else if (o.on === true || (again && on)) { if (on) await scr.stop(); if (m.mode === 'second' && !drivers.screen) { await driverState(); if (!drivers.screen) { scr.err = 'driver'; return push(); } } scr.start(); } else if (again) scr.err = ''; push();
  },
  game: (o) => { stopPad(); if (o.mode === 'xbox' || o.mode === 'keys') mem.gameMode = o.mode; if ('on' in o) mem.game = !!o.on; save(); startPad(); hear(); push(); },
  web: async (o) => {
    const w = mem.web; for (const k of ['ctl', 'clip']) if (k in o) w[k] = !!o[k]; if (o.on === true) { w.on = true; save(); await webStart(); } else if (o.on === false) { w.on = false; web.stop(); }
    if (o.fresh && web.srv) web.rekey(webKey(true)); if (Number.isSafeInteger(o.drop)) web.unshare(o.drop); save(); if ('ctl' in o && !o.ctl) keyLine('r'); needKeys(); push();
  },
  webPick: async () => { const r = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'] }); if (!r.canceled && web.srv) await web.share(r.filePaths); },
  phoneApp: (s) => phoneApp.install(String(s)),
  mirrorScan: () => { mir.list(); },
  mirror: async (o) => {
    const m = mem.mirror; let again = false; for (const k of ['sound', 'dark', 'fast']) if (k in o) { again = m[k] !== !!o[k]; m[k] = !!o[k]; save(); }
    const id = typeof o.serial === 'string' ? o.serial : ''; if (o.on === true) mir.start(id); else if (o.on === false) mir.stop(); else if (again) mir.again();
    if (o.wifi === true) mir.wifi(id); if (o.wifi === false) mir.wifiOff(); if (o.key) mir.key(o.key); if (o.layout) mir.layout(); push();
  },
  driver: async (k) => {
    if (installing || !['screen', 'pad'].includes(k)) return; installing = k; driverErr = ''; push();
    const r = await helper(scrExe(), ['setup', k]); installing = ''; driverErr = r.code === 10 ? k + ':refused' : r.code ? k + ':failed' : ''; if (r.code) console.log('sterownik', k, r.code, r.out); await driverState();
    if (!r.code) { if (k === 'pad') startPad(); else { scr.err = ''; cmds.screen({ on: true }); } } push();
  },
};
ipcMain.handle('cmd', (e, name, arg) => { if (!win || e.sender !== win.webContents || !Object.hasOwn(cmds, name)) return null; return cmds[name](arg); });
ipcMain.on('sync', (e, k) => { e.returnValue = k === 'version' ? app.getVersion() : null; });
const OK_URL = /^https:\/\/(pakersoft\.com|vb-audio\.com|github\.com\/jkusa87-art)\//;
ipcMain.on('openUrl', (e, u) => { if (OK_URL.test(String(u))) shell.openExternal(String(u)); });
ipcMain.on('setLang', (e, l, t) => { if (t && typeof t === 'object') { texts = { open: String(t.open), quit: String(t.quit), title: String(t.title), hidden: String(t.hidden), close: String(t.close) }; if (win) win.setTitle(texts.title); if (tray) makeTray(); } });

/* ---- okno i zasobnik ---- */
const active = () => drive.on || want.cam || want.mic || want.spk || !!browser || scr.on || mir.on || (!!peer && (mem.ctl || mem.clip || mem.game || mem.note));
const showWin = () => { if (!win) return create(); if (win.isMinimized()) win.restore(); win.show(); win.focus(); };
function makeTray() {
  if (!tray) { tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: 32, height: 32 })); tray.on('click', showWin); }
  tray.setToolTip(texts.title.slice(0, 120)); tray.setContextMenu(Menu.buildFromTemplate([{ label: texts.open, click: showWin }, { type: 'separator' }, { label: texts.quit, click: () => app.quit() }]));
}
function create() {
  win = new BrowserWindow({ width: 1100, height: 740, minWidth: 640, minHeight: 520, backgroundColor: '#0f1420', title: texts.title, icon: path.join(__dirname, 'icon.png'), webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false } });
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { if (OK_URL.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); if (OK_URL.test(url)) shell.openExternal(url); } });
  win.webContents.on('did-finish-load', push);
  /* gdy telefon pracuje jako dysk, kamera albo dźwięk, zamknięcie okna chowa program obok zegara */
  win.on('close', (e) => { if (!quitting && active()) { e.preventDefault(); makeTray(); win.hide(); } });
  win.on('closed', () => { win = null; notes.end(); });
}
app.on('second-instance', showWin);
app.on('window-all-closed', () => app.quit());
let ended = false;
app.on('before-quit', (e) => {
  if (ended) return; e.preventDefault(); if (quitting) return; quitting = true; notes.end();
  for (const k of ['cam', 'mic', 'spk']) { want[k] = false; end(k); } listen.stop(); web.stop(); const dark = scr.stop(), glass = mir.stop(); stopPad(); hear(); clearInterval(clipT); if (keysExe) keysExe.stdin.end(); if (win) win.hide();
  Promise.race([Promise.all([drive.stop(20000), glass, Promise.race([dark, new Promise((r) => setTimeout(r, 7000))])]), new Promise((r) => setTimeout(r, 32000))]).catch(() => {}).then(() => usb.stop()).catch(() => {}).then(() => { if (peer) peer.close(); ended = true; app.quit(); });
});
app.whenReady().then(() => {
  Menu.setApplicationMenu(null); load();
  const mine = (wc) => win && wc === win.webContents;
  session.defaultSession.setPermissionRequestHandler((wc, p, cb) => cb(mine(wc) && ['media', 'display-capture', 'speaker-selection'].includes(p)));
  session.defaultSession.setPermissionCheckHandler((wc, p) => !!mine(wc) && ['media', 'display-capture', 'speaker-selection'].includes(p));
  session.defaultSession.setDisplayMediaRequestHandler((r, cb) => { if (!r.audioRequested) return void castSource().then((s) => cb(s ? { video: s } : {}), () => cb({})); desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } }).then((s) => cb({ video: s[0], audio: mute ? 'loopbackWithMute' : 'loopback' }), () => cb({})); });
  needKeys(); driverState(); clipWatch(); create(); look(); if (mem.web.on) webStart();
});
if (process.env.PAKER_TEST) module.exports = { cmds, state, notes, web };
