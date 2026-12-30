'use strict';
/* Program na komputer (link.js, drive.js) z prawdziwym rdzeniem telefonu (tests/fake.jar). */
const cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), http = require('http'), tls = require('tls');
const { Peer, pair, discover, probe } = require('../desktop/link.js'); const { gateway } = require('../desktop/drive.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plink-')), root = path.join(dir, 'root'), sd = path.join(dir, 'sd'), jpg = path.join(dir, 'a.jpg');
for (const d of [root, sd, path.join(root, 'DCIM')]) fs.mkdirSync(d);
fs.writeFileSync(jpg, Buffer.concat([Buffer.from([255, 216]), Buffer.alloc(5000, 7), Buffer.from([255, 217])])); fs.writeFileSync(path.join(root, 'DCIM', 'zdjęcie & 1%.txt'), '0123456789'); fs.writeFileSync(path.join(dir, 'secret.txt'), 'x'); fs.symlinkSync(dir, path.join(root, 'out'));
const here = __dirname, jars = ['fake.jar', 'kotlin-stdlib.jar'].map((f) => path.join(here, f)).filter(fs.existsSync).join(path.delimiter);
const jvm = cp.spawn('java', ['-Dstdout.encoding=UTF-8', '-Dfile.encoding=UTF-8', '-cp', jars, 'FakeKt', root, sd, jpg, '47800'], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, LC_ALL: 'C.UTF-8' } });
let bad = ''; jvm.stderr.on('data', (d) => { bad += d; });
let log = ''; const waits = []; jvm.stdout.on('data', (d) => { log += d; waits.slice().forEach((w) => w()); });
const until = (re) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('brak ' + re + ' w: ' + log)), 15000); const w = () => { const m = re.exec(log); if (m) { clearTimeout(t); waits.splice(waits.indexOf(w), 1); log = log.replace(m[0], ''); ok(m); } }; waits.push(w); w(); });
const say = (s) => jvm.stdin.write(s + '\n'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const raw = (peer, method, p, headers = {}, body) => new Promise((ok, no) => { const r = peer.request(method, p, body != null ? { 'content-length': Buffer.byteLength(body), ...headers } : headers, (a) => { const b = []; a.on('data', (d) => b.push(d)); a.on('end', () => ok({ s: a.statusCode, h: a.headers, b: Buffer.concat(b) })); a.on('error', no); }); r.on('error', no); r.end(body); });
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok  ' + name); };
(async () => {
  await until(/READY 47800/); const at = { host: '127.0.0.1', port: 47800 }; let k, p;
  await t('szukanie telefonu', async () => { assert.equal((await discover(900, ['127.0.0.1']))[0].id, 'fake0001'); assert.equal((await probe('127.0.0.1')).name, 'Telefon „testowy”'); });
  await t('parowanie: ten sam kod po obu stronach', async () => {
    let c; const w = pair(at, 'Komputer Żółw', async (x) => { c = x; const m = await until(/CODE (\d{6}) (.*)\n/); assert.equal(m[1], x); assert.equal(m[2], 'Komputer Żółw'); say('yes'); return true; });
    k = await w; assert.match(c, /^\d{6}$/); p = new Peer(at, k.fp, k.token); assert.equal((await p.call('GET', '/info')).battery, 80);
  });
  await t('odmowa na telefonie i przerwa po niej', async () => {
    await assert.rejects(pair(at, 'Obcy', async () => { await until(/CODE/); say('no'); return true; }), (e) => e.status === 403);
    await assert.rejects(pair(at, 'Obcy', async () => true), (e) => e.status === 429);
  });
  await t('odmowa na komputerze', async () => { await sleep(5200); await assert.rejects(pair(at, 'PC', async () => { await until(/CODE/); return false; }), (e) => e.status === 499); say('no'); await sleep(200); });
  await t('bez klucza i ze złym odciskiem nic nie działa', async () => {
    for (const u of ['/info', '/dav/', '/mic', '/cam']) await assert.rejects(new Peer(at, k.fp, 'zly').call('GET', u), (e) => e.status === 401);
    await assert.rejects(new Peer(at, '00'.repeat(32), k.token).call('GET', '/info'), (e) => e.code === 'FINGERPRINT');
  });
  await t('pośrednik (MITM) daje inny kod', async () => {
    const { execFileSync } = cp; execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-nodes', '-keyout', dir + '/k', '-out', dir + '/c', '-subj', '/CN=x', '-days', '2'], { stdio: 'ignore' });
    const s = tls.createServer({ key: fs.readFileSync(dir + '/k'), cert: fs.readFileSync(dir + '/c') }, (c) => { const u = tls.connect({ ...at, rejectUnauthorized: false }); c.pipe(u).pipe(c); c.on('error', () => {}); u.on('error', () => {}); });
    await new Promise((r) => s.listen(0, r)); await sleep(5200);
    await assert.rejects(pair({ host: '127.0.0.1', port: s.address().port }, 'PC', async (x) => { const m = await until(/CODE (\d{6})/); assert.notEqual(m[1], x); say('no'); return true; })); s.close();
  });
  await t('pliki: lista, odczyt, zakres, zapis, data', async () => {
    let r = await raw(p, 'PROPFIND', '/dav/', { depth: '1' }); assert.equal(r.s, 207); assert.match(r.b + '', /\/dav\/Karta%20SD\//); assert.match(r.b + '', /quota-available-bytes/);
    r = await raw(p, 'PROPFIND', '/dav/DCIM/', { depth: '1' }); const h = /<D:href>(\/dav\/DCIM\/z[^<]+)</.exec(r.b + '')[1]; r = await raw(p, 'GET', h); assert.equal(r.b + '', '0123456789');
    r = await raw(p, 'GET', h, { range: 'bytes=3-5' }); assert.equal(r.s, 206); assert.equal(r.b + '', '345'); r = await raw(p, 'GET', h, { range: 'bytes=-2' }); assert.equal(r.b + '', '89'); assert.equal((await raw(p, 'GET', h, { range: 'bytes=99-' })).s, 416);
    const big = require('crypto').randomBytes(3e6); r = await raw(p, 'PUT', '/dav/Karta%20SD/du%C5%BCy.bin', { 'x-oc-mtime': '1700000000' }, big); assert.equal(r.s, 201); assert.ok(fs.readFileSync(path.join(sd, 'duży.bin')).equals(big)); assert.equal(fs.statSync(path.join(sd, 'duży.bin')).mtimeMs, 1700000000000);
    assert.equal((await raw(p, 'PUT', '/dav/brak/a.txt', {}, 'x')).s, 409); assert.equal((await raw(p, 'PUT', '/dav/pusty.txt', {}, '')).s, 201); assert.equal(fs.statSync(path.join(root, 'pusty.txt')).size, 0);
  });
  await t('pliki: folder, zmiana nazwy, kopia, usuwanie', async () => {
    const d = (x) => ({ destination: 'http://127.0.0.1:1' + x });
    assert.equal((await raw(p, 'MKCOL', '/dav/N')).s, 201); assert.equal((await raw(p, 'MKCOL', '/dav/N')).s, 405); await raw(p, 'PUT', '/dav/N/a', {}, 'A');
    assert.equal((await raw(p, 'MOVE', '/dav/N', d('/dav/M%20x'))).s, 201); assert.equal((await raw(p, 'COPY', '/dav/M%20x', d('/dav/Karta%20SD/C'))).s, 201); assert.equal(fs.readFileSync(path.join(sd, 'C', 'a')) + '', 'A');
    assert.equal((await raw(p, 'MOVE', '/dav/M%20x/a', { ...d('/dav/pusty.txt'), overwrite: 'F' })).s, 412); assert.equal((await raw(p, 'MOVE', '/dav/M%20x/a', d('/dav/pusty.txt'))).s, 204); assert.equal(fs.readFileSync(path.join(root, 'pusty.txt')) + '', 'A');
    assert.equal((await raw(p, 'COPY', '/dav/M%20x', d('/dav/M%20x/w'))).s, 409); assert.equal((await raw(p, 'DELETE', '/dav/M%20x')).s, 204); assert.ok(!fs.existsSync(path.join(root, 'M x')));
  });
  await t('pliki: nic poza pamięcią telefonu', async () => {
    for (const u of ['/dav/../secret.txt', '/dav/%2e%2e/secret.txt', '/dav/out/secret.txt', '/dav/DCIM%2f..%2f..%2fsecret.txt', '/dav/Karta%20SD/%2e%2e/secret.txt']) assert.equal((await raw(p, 'GET', u)).s, 403, u);
    for (const u of ['/dav/', '/dav/Karta%20SD']) assert.equal((await raw(p, 'DELETE', u)).s, 403);
  });
  await t('zerwany zapis nie niszczy starego pliku', async () => {
    const r = p.request('PUT', '/dav/pusty.txt', { 'content-length': 1000000 }, () => {}); r.on('error', () => {}); r.write(Buffer.alloc(200000)); await sleep(300); r.destroy(); await sleep(400);
    assert.equal(fs.readFileSync(path.join(root, 'pusty.txt')) + '', 'A'); assert.deepEqual(fs.readdirSync(root).filter((f) => f.startsWith('.paker')), []);
  });
  await t('tylko do odczytu i wyłączona funkcja', async () => {
    say('ro'); await sleep(150); assert.equal((await raw(p, 'PUT', '/dav/x', {}, 'x')).s, 403); assert.equal((await raw(p, 'DELETE', '/dav/pusty.txt')).s, 403); say('ro');
    say('off drive'); await sleep(150); assert.equal((await raw(p, 'PROPFIND', '/dav/')).s, 423); say('on drive'); await sleep(150);
  });
  await t('pośrednik dysku wymaga hasła i przekazuje pliki', async () => {
    const g = await gateway(() => p); const q = (m, u, h, b) => new Promise((ok, no) => { const r = http.request({ host: '127.0.0.1', port: g.port, method: m, path: u, headers: h }, (a) => { let s = ''; a.on('data', (d) => { s += d; }); a.on('end', () => ok([a.statusCode, s])); }); r.on('error', no); r.end(b); });
    assert.equal((await q('GET', '/dav/pusty.txt'))[0], 401); const h = { authorization: 'Bearer ' + g.secret }; assert.deepEqual(await q('GET', '/dav/pusty.txt', h), [200, 'A']);
    assert.equal((await q('PUT', '/dav/g.txt', h, 'przez pośrednika'))[0], 201); assert.equal(fs.readFileSync(path.join(root, 'g.txt')) + '', 'przez pośrednika'); assert.equal((await q('GET', '/info', h))[0], 503); g.close();
  });
  await t('kamera, mikrofon, głośnik', async () => {
    const take = (u, want) => new Promise((ok, no) => { const r = p.request('GET', u, {}, (a) => { let b = Buffer.alloc(0); a.on('data', (d) => { b = Buffer.concat([b, d]); if (b.length >= want) { ok(b); r.destroy(); } }); a.on('error', () => {}); }); r.on('error', no); r.end(); });
    const c = await take('/cam?w=1280&h=720', 12000); assert.equal(c.readUInt32BE(0), 5005); assert.equal(c[5], 255); assert.equal(c[6], 216); await until(/USING cam true/); await until(/USING cam false/);
    const m = await take('/mic', 9600); let peak = 0; for (let i = 0; i < 9600; i += 2) peak = Math.max(peak, m.readInt16LE(i)); assert.ok(peak > 7000);
    await new Promise((ok, no) => { const r = p.request('POST', '/spk', {}, (a) => { a.resume(); a.on('end', ok); }); r.on('error', no); let i = 0; const v = setInterval(() => { r.write(Buffer.alloc(3840)); if (++i === 25) { clearInterval(v); r.end(); } }, 5); }); await until(/PLAYED 96000/);
  });
  await t('zdarzenia: tylko ostatni słuchacz, kolejność', async () => {
    const hear = (o) => { const x = { l: [], end: false }; const r = p.request('GET', '/events?ctl=' + o, {}, (a) => { let s = ''; a.setEncoding('utf8'); a.on('data', (d) => { s += d; const l = s.split('\n'); s = l.pop(); x.l.push(...l.filter(Boolean)); }); a.on('close', () => { x.end = true; }); a.on('error', () => {}); }); r.on('error', () => {}); r.end(); x.r = r; return x; };
    const a = hear(1); await until(/LISTEN Komputer Żółw \{ctl=1\}/); say('ev {"t":"m","x":1,"y":2}'); await until(/EMIT true/); await sleep(200); assert.deepEqual(a.l, ['{"t":"m","x":1,"y":2}']);
    const b = hear(0); await until(/LISTEN Komputer Żółw \{ctl=0\}/); await sleep(300); assert.ok(a.end); for (let i = 0; i < 50; i++) say('ev {"i":' + i + ',"s":"żół"}'); await sleep(500); assert.deepEqual(b.l.map((x) => JSON.parse(x).i), [...Array(50).keys()]); assert.equal(JSON.parse(b.l[0]).s, 'żół'); b.r.destroy(); await until(/LISTEN null/); say('ev {}'); await until(/EMIT false/);
  });
  await t('schowek i strony skanera', async () => {
    assert.equal((await raw(p, 'POST', '/clip', {}, 'Zażółć\tgęślą')).s, 200); await until(/CLIP Zażółć\tgęślą/); assert.equal((await raw(p, 'POST', '/clip', {}, 'x'.repeat(600000))).s, 413); say('off clip'); await sleep(150); assert.equal((await raw(p, 'POST', '/clip', {}, 'x')).s, 423);
    assert.equal((await raw(p, 'GET', '/page/p1')).b[0], 255); assert.equal((await raw(p, 'GET', '/page/zz')).s, 404);
  });
  await t('powiadomienia: odrzucenie, wyciszenie aplikacji, ukrywanie kodów', async () => {
    assert.equal((await raw(p, 'POST', '/note?dismiss=ab12')).s, 200); await until(/NOTE ab12 null/); assert.equal((await raw(p, 'POST', '/note?mute=com.whatsapp')).s, 200); await until(/NOTE null com\.whatsapp/); say('off note'); await sleep(150); assert.equal((await raw(p, 'POST', '/note?dismiss=ab12')).s, 423); say('on note');
    const is = async (sms, s, want) => { say(`secret ${sms ? 1 : 0} ${s}`); assert.equal((await until(/SECRET (true|false)/))[1], String(want), s); };
    for (const s of ['Twój kod to 482913', 'Kod:482913', '482913: kod logowania', 'KOD BLIK 123 456', 'G-482913 is your verification code', 'HASŁO SMS: 12345678, przelew 1200,50 PLN', 'Ihr Code lautet 4829', 'Ваш код: 4829', '您的验证码是 482913', 'Hasło nr 3: A7B2C9', 'Kod 4 8 2 9 1 3', 'kod: 2024']) { await is(false, s, true); await is(true, s, true); }
    await is(true, 'Wpisz 482913 na stronie', true);
    for (const s of ['Cześć, będę o 18:30', 'Spotkanie 12.03.2026 w szkole', 'Zadzwoń: 501 234 567', 'Do zapłaty 1200,50 zł', 'Nowy rok 2027!']) { await is(false, s, false); await is(true, s, false); }
    await is(false, 'Publikacja ma 4500 odsłon', false); await is(false, 'Szkoda 12000 zł', false);
    for (const [s, want] of [['pl.pkobp.iko', true], ['pl.ing.mojeing', true], ['com.revolut.revolut', true], ['com.whatsapp', false], ['com.google.android.gm', false]]) { say('bank ' + s); assert.equal((await until(/BANK (true|false)/))[1], String(want), s); }
  });
  await t('ekran komputera: klatki, potwierdzenia, zamknięcie na telefonie, wyłączona funkcja', async () => {
    const evs = [], e = p.request('GET', '/events?ctl=0&game=1', {}, (a) => { a.setEncoding('utf8'); let s = ''; a.on('data', (d) => { s += d; const l = s.split('\n'); s = l.pop(); evs.push(...l.filter(Boolean).map((x) => JSON.parse(x))); }); a.on('error', () => {}); }); e.on('error', () => {}); e.end(); await until(/LISTEN \S+ \S+ \{ctl=0, game=1\}/);
    const go = () => { const x = {}; x.r = p.request('POST', '/screen?w=1600&h=720&c=avc&touch=1', {}, (a) => { a.resume(); x.s = a.statusCode; }); x.r.on('error', () => {}); x.f = (k, b) => { const h = Buffer.alloc(5); h.writeUInt32BE(b.length + 1); h[4] = k; x.r.write(h); x.r.write(b); }; return x; };
    const a = go(), big = require('crypto').randomBytes(300000); a.f(1, big); a.f(0, Buffer.from([1, 2, 3])); await until(/SCREEN \{c=avc, h=720, touch=1, w=1600\}/); await until(/FRAME 1 true 300000/); await sleep(300); assert.deepEqual(evs.map((x) => x.n), [1, 2]); assert.ok(fs.readFileSync(path.join(dir, 'ekran.bin')).equals(Buffer.concat([big, Buffer.from([1, 2, 3])]))); a.r.end(); await until(/SCREENEND 2/); await sleep(200); assert.equal(a.s, 200);
    const b = go(); b.f(1, Buffer.alloc(9)); await until(/FRAME 1/); say('shut'); await sleep(200); b.f(0, Buffer.alloc(9)); await until(/SCREENEND/); await sleep(300); assert.equal(b.s, 410);
    say('off screen'); await sleep(150); const c = go(); c.f(1, Buffer.alloc(9)); await sleep(400); assert.equal(c.s, 423); say('on screen'); e.destroy(); await until(/LISTEN null/);
  });
  await t('odłączenie komputera na telefonie', async () => { log = ''; const w = new Promise((ok) => { const r = p.request('GET', '/mic', {}, (a) => { a.resume(); a.on('close', ok); a.on('error', ok); }); r.on('error', ok); r.end(); }); await until(/USING mic true/); say('drop'); await w; await until(/USING mic false/); });
  await t('rozparowanie', async () => { await p.call('POST', '/unpair'); await assert.rejects(p.call('GET', '/info'), (e) => e.status === 401); });
  await t('wyłączenie przy otwartych strumieniach bez wyjątku', async () => {
    say('ev {}'); const w = pair(at, 'PC', async () => { await until(/CODE/); say('yes'); return true; }); const k2 = await w, q = new Peer(at, k2.fp, k2.token); for (const u of ['/events?ctl=1', '/mic', '/cam']) { const r = q.request('GET', u, {}, (a) => { a.resume(); a.on('error', () => {}); }); r.on('error', () => {}); r.end(); }
    await until(/USING cam true/); await sleep(300); say('quit'); await new Promise((r) => jvm.once('exit', r)); assert.doesNotMatch(bad, /Exception in thread/);
  });
  console.log(n + ' testów w porządku');
})().then(() => 0, (e) => { console.error(e); return 1; }).then((c) => { if (jvm.exitCode === null) say('quit'); setTimeout(() => { jvm.kill(); fs.rmSync(dir, { recursive: true, force: true }); process.exit(c); }, 300); });
