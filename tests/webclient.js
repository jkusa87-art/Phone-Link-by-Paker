'use strict';
/* Mały klient strony dla iPhone’a (ten sam protokół co shared/web.js) do testów. */
const S = require('../shared/seal.js'), crypto = require('crypto');
const pack = (o, data) => { const j = Buffer.from(JSON.stringify(o)), h = Buffer.alloc(4); h.writeUInt32BE(j.length); return Buffer.concat([h, j, data || Buffer.alloc(0)]); };
const unpack = (u) => { const b = Buffer.from(u), n = b.readUInt32BE(0); return { o: JSON.parse(b.toString('utf8', 4, 4 + n)), data: b.subarray(4 + n) }; };
module.exports = async function (url) {
  const u = new URL(url), key = Buffer.from(u.hash.slice(1), 'base64url'), base = u.origin, post = async (p, b) => { const r = await fetch(base + p, { method: 'POST', body: b }); if (!r.ok) throw Object.assign(new Error('http ' + r.status), { status: r.status }); return Buffer.from(await r.arrayBuffer()); };
  const cn = crypto.randomBytes(16), r = await post('/s', Buffer.concat([cn, S.seal(S.derive(key, cn, 'paker-web-hello', 32), 0, 'hello', new Uint8Array(1))])), sid = r.subarray(0, 16), k = S.derive(key, Buffer.concat([cn, sid]), 'paker-web-1', 64); if (!Buffer.from(S.open(k.slice(32), 0, 'hello', r.subarray(16))).equals(cn)) throw new Error('komputer');
  let n = 0; const make = (o, d) => { const c = Buffer.alloc(8); c.writeUInt32BE(++n, 4); return Buffer.concat([sid, c, S.seal(k.slice(0, 32), n, 'm', pack(o, d))]); }, read = (b, m) => unpack(S.open(k.slice(32), m, 'm', b));
  return { base, post, make, call: async (o, d) => { const b = make(o, d), m = n; return read(await post('/m', b), m); } };
};
