'use strict';
/* Klawisze, PDF i przetwarzanie skanu. */
const assert = require('assert'); const { lines } = require('../desktop/keys.js'), { jpegsToPdf, dims } = require('../desktop/pdf.js'), S = require('../shared/scan.js'), fs = require('fs'), path = require('path');
assert.deepEqual(lines({ t: 'm', x: 3.6, y: -99999 }), ['m 4 -4000']); assert.deepEqual(lines({ t: 'k', k: 'Ctrl+C' }), ['k 17 1', 'k 67 1', 'k 67 0', 'k 17 0']); assert.deepEqual(lines({ t: 'k', k: 'constructor' }), []); assert.deepEqual(lines({ t: 'k', k: 'Ctrl+Foo' }), []);
assert.deepEqual(lines({ t: 'x', s: 'aż\n' }), ['u 97', 'u 380', 'k 13 1', 'k 13 0']); assert.deepEqual(lines({ t: 'x', s: '😀' }), ['u 55357', 'u 56832']); assert.deepEqual(lines({ t: 'b', b: '0 1\nk 91 1' }), []); assert.ok(lines({ t: 'k', k: 'Backspace', n: 1e9 }).length === 400); assert.deepEqual(lines({ t: 'q' }), []);
const j = fs.readFileSync(path.join(__dirname, 'test.jpg')); assert.deepEqual(dims(j), { w: 1280, h: 720, n: 3 }); const pdf = jpegsToPdf([j, j, j]); fs.writeFileSync(path.join(require('os').tmpdir(), 'paker-test.pdf'), pdf); const x = +/startxref\n(\d+)/.exec(pdf.toString('latin1'))[1]; assert.equal(pdf.toString('latin1', x, x + 4), 'xref');
for (const m of pdf.toString('latin1', x).matchAll(/^(\d{10}) 00000 n/gm)) assert.match(pdf.toString('latin1', +m[1], +m[1] + 12), /^\d+ 0 obj/);
/* kartka w perspektywie na ciemnym tle, z cieniem i kreską */
const W = 960, H = 720, q = [[200, 80], [760, 130], [820, 640], [150, 600]], im = { width: W, height: H, data: new Uint8ClampedArray(W * H * 4) }, g = new Uint8Array(240 * 180);
const inside = (x, y) => q.every((a, i) => { const b = q[(i + 1) % 4]; return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) >= 0; });
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = inside(x, y) ? 225 - x / 12 : 45, i = (y * W + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; if (!(x % 4) && !(y % 4)) g[(y / 4) * 240 + x / 4] = v; }
const c = S.corners(g, 240, 180); assert.ok(c); c.forEach((k, i) => assert.ok(Math.hypot(k[0] * W - q[i][0], k[1] * H - q[i][1]) < 14, i + ': ' + k)); assert.equal(S.corners(new Uint8Array(240 * 180).fill(120), 240, 180), null);
const o = S.warp(im, q, 2000); let dark = 0; for (let i = 0; i < o.data.length; i += 4) if (o.data[i] < 100) dark++; assert.ok(dark < o.width * o.height * .01, 'tło w wyniku: ' + dark); S.clean(o, 'doc'); let sum = 0; for (let i = 0; i < o.data.length; i += 4) sum += o.data[i]; assert.ok(sum / (o.data.length / 4) > 235, 'biel ' + sum / (o.data.length / 4));
console.log('klawisze, PDF i skan w porządku');
