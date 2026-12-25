'use strict';
/* Zrzuty okna na komputerze i telefonie na zmyślonych danych + kontrola ucięć. Użycie: node tests/ui.shots.js <folder> */
const { chromium } = require(process.env.PW || 'playwright'), http = require('http'), fs = require('fs'), path = require('path');
const out = process.argv[2] || '/tmp/ui', dir = path.join(__dirname, '..', 'shared');
const srv = http.createServer((q, r) => { const f = path.join(dir, path.basename(q.url.split('?')[0]) || 'index.html'); fs.readFile(f, (e, b) => { if (e) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' }[path.extname(f)] }).end(b); }); }).listen(0);
const pcOff = { win: true, phase: 'search', err: '', usbState: 'none', found: [], phones: [], phone: null, info: null, drive: {}, want: {}, live: {}, why: {}, cam: { facing: 'back', size: '1280x720' }, mute: false, listen: null, ctl: false, clip: false, typeCodes: false, scans: [], keysErr: '', old: false, screen: { mode: 'second', size: 720, touch: true, on: false, live: false, err: '' }, game: { on: false, mode: 'xbox', err: '', ready: false }, drivers: { screen: false, pad: false }, installing: '', driverErr: '', old2: false };
const pcFound = { ...pcOff, err: 'changed', usbState: 'unauthorized', found: [1, 2, 3, 4].map((i) => ({ id: 'p' + i, name: 'Samsung Galaxy S2' + i, host: '192.168.1.' + (20 + i), usb: i === 1, known: i === 2 })) };
const pcOn = { ...pcOff, phase: 'on', phone: { id: 'p1', name: 'Samsung Galaxy S24', usb: false, host: '192.168.1.21' }, info: { battery: 78, free: 81e9, total: 256e9, drive: true, cam: true, mic: true, spk: true, readOnly: false }, drive: { on: true, letter: 'P', pending: 2 }, want: { cam: true, mic: true, spk: true }, live: { cam: true, mic: true, spk: true }, cam: { facing: 'back', size: '1280x720', virtual: true }, listen: { url: 'http://192.168.1.10:47810/Ab3dE5fGh1Jk/', count: 2 } };
const pcCtl = { ...pcOff, phase: 'on', phone: { id: 'p1', name: 'Samsung Galaxy S24', usb: true, host: '127.0.0.1' }, info: { battery: 78, free: 81e9, total: 256e9, drive: true, cam: true, mic: true, spk: true, clip: false, ctl: true }, ctl: true, clip: true, typeCodes: true, scans: [{ kind: 'doc', text: 'Skan 2026-12-25 18.40.11.pdf', file: 'x', pages: 3 }, { kind: 'code', text: 'https://pakersoft.com/?app=phone-link', format: 'QR_CODE' }, { kind: 'code', text: '5901234123457', format: 'EAN_13' }, { kind: 'fail' }] };
const pcScr = { ...pcCtl, driverErr: 'screen:failed', screen: { ...pcOff.screen, err: 'monitor' } }, pcScrOn = { ...pcCtl, drivers: { screen: true, pad: true }, screen: { ...pcOff.screen, on: true }, game: { on: true, mode: 'keys', err: '', ready: false } };
const pcIdle = { ...pcOn, drive: {}, want: {}, live: {}, listen: null, info: { ...pcOn.info, cam: false } };
const phOff = { running: false, address: '', readOnly: false, on: { drive: false, cam: false, mic: false, spk: true }, perm: { spk: true }, using: {}, pcs: [] };
const phOn = { running: true, address: '192.168.1.21', readOnly: false, on: { drive: true, cam: true, mic: true, spk: true }, perm: { drive: true, cam: true, mic: true, spk: true, clip: true, scan: true }, link: { pc: 'KOMPUTER-SKLEP', ctl: true, clip: true, game: true }, using: { cam: 'KOMPUTER-SKLEP', drive: 'KOMPUTER-SKLEP' }, pcs: ['KOMPUTER-SKLEP', 'LAPTOP-DOM', 'SERWIS-1', 'SERWIS-2'].map((n, i) => ({ id: 'k' + i, name: n })) };
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }); let bad = 0; const langs = (process.env.LANGS || 'pl,de').split(',');
  const shot = async (name, kind, st, vp, lang, scheme, act) => {
    const c = await b.newContext({ viewport: vp, locale: lang, colorScheme: scheme }); const p = await c.newPage(); p.on('pageerror', (e) => { bad++; console.log('BŁĄD', name, e.message); }); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load|getDisplayMedia|NotFound|NotSupported|NotAllowed|audio/i.test(m.text())) { bad++; console.log('konsola', name, m.text()); } });
    await p.route('https://**', (r) => r.abort());
    await p.addInitScript(({ kind, st }) => {
      try { localStorage.setItem('phone-intro', '1'); } catch (e) { /* */ }
      if (kind === 'pc') window.paker = { version: () => '0.9.0', openUrl() {}, setLang() {}, cmd: (n) => Promise.resolve(n === 'state' ? st : null), onState() {}, onCode: (f) => { window.code = f; }, onCam: (f) => { window.cam = f; }, onMic() {}, onCast() {}, castSend() {}, speaker() {} };
      else window.PakerAndroid = { state: () => JSON.stringify(st), setLang() {}, cmd() {}, openUrl() {}, ev: (l) => { (window.evs = window.evs || []).push(JSON.parse(l)); return true; }, page: () => 'a1b2', decode: () => '', buzz() {} };
    }, { kind, st });
    await p.goto(`http://127.0.0.1:${srv.address().port}/index.html`); await p.waitForTimeout(500);
    if (st.want && st.want.cam) await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 1280, 720); g.addColorStop(0, '#7ab'); g.addColorStop(1, '#cb7'); x.fillStyle = g; x.fillRect(0, 0, 1280, 720); const bl = await new Promise((r) => c.toBlob(r, 'image/jpeg')); window.cam(new Uint8Array(await bl.arrayBuffer()), 0); });
    if (act) await p.evaluate(act); await p.waitForTimeout(400);
    const over = await p.evaluate(() => { const o = []; if (document.documentElement.scrollHeight > innerHeight + 1 || document.documentElement.scrollWidth > innerWidth + 1) o.push('strona się przewija'); document.querySelectorAll('.btn,.card,.start,.side,.hero,main,.bar,.lst,.nav button,.ctl,.cam,.kw,.kg,.gamebox,.game').forEach((e) => { if (e.scrollWidth > e.clientWidth + 1) o.push('szerokość: ' + e.className + ' ' + e.textContent.slice(0, 30)); if (/card|side|start/.test(e.className) && e.scrollHeight > e.clientHeight + 2) o.push('wysokość: ' + (e.querySelector('b') || e).textContent.slice(0, 30) + ' ' + (e.scrollHeight - e.clientHeight)); }); return o; });
    if (over.length) console.log(name, lang, over.join(' | ')); if (langs.indexOf(lang) < 2) await p.screenshot({ path: path.join(out, `${name}-${lang}-${scheme}.png`) }); await c.close();
  };
  const PC = { width: 1100, height: 712 }, V = { width: 390, height: 780 }, H = { width: 800, height: 360 };
  for (const l of langs) {
    await shot('pc-start', 'pc', pcOff, PC, l, 'dark'); await shot('pc-found', 'pc', pcFound, PC, l, 'light'); await shot('pc-on', 'pc', pcOn, PC, l, 'dark'); await shot('pc-idle', 'pc', pcIdle, PC, l, 'light');
    await shot('pc-code', 'pc', pcFound, PC, l, 'dark', () => window.code({ code: '482913', name: 'Samsung Galaxy S24' }));
    await shot('pc-ctl', 'pc', pcCtl, PC, l, 'light', () => document.querySelectorAll('.tab')[1].click());
    await shot('pc-scr', 'pc', pcScr, PC, l, 'light', () => document.querySelectorAll('.tab')[2].click()); await shot('pc-scr-on', 'pc', pcScrOn, PC, l, 'dark', () => document.querySelectorAll('.tab')[2].click());
    const T = (i) => new Function(`document.querySelectorAll('.nav button')[${i}].click()`); for (const [n, i] of [['pad', 1], ['keys', 2], ['pilot', 3], ['code', 4], ['game', 5]]) { await shot('ph-' + n, 'ph', phOn, V, l, i % 2 ? 'dark' : 'light', T(i)); await shot('ph-' + n + '-side', 'ph', phOn, H, l, 'dark', T(i)); }
    await shot('ph-need', 'ph', phOff, V, l, 'light', T(1)); await shot('ph-doc', 'ph', phOn, V, l, 'light', async () => { const w = (n) => new Promise((r) => setTimeout(r, n)); document.querySelectorAll('.nav button')[4].click(); await w(300); document.querySelectorAll('.seg button')[1].click(); await w(900); document.querySelector('.ctl .pri').click(); await w(400); });
    await shot('ph-off', 'ph', phOff, V, l, 'light'); await shot('ph-on', 'ph', phOn, V, l, 'dark'); await shot('ph-side', 'ph', phOn, H, l, 'light');
    await shot('ph-code', 'ph', phOn, V, l, 'light', () => window.PakerPhone.code({ pc: 'KOMPUTER-SKLEP', code: '482913' }));
  }
  await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
