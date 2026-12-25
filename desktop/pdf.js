'use strict';
/* Strony JPEG → jeden PDF. Każda strona dostaje A4 (pion albo poziom), obraz mieści się w całości i nie traci jakości. */
function dims(b) {
  if (b.length < 4 || b.readUInt16BE(0) !== 0xffd8) throw new Error('jpeg');
  for (let i = 2; i + 9 < b.length;) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; if (m === 0xff) { i++; continue; } if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7), n: b[i + 9] }; if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 1) { i += 2; continue; } i += 2 + b.readUInt16BE(i + 2); }
  throw new Error('jpeg');
}
function jpegsToPdf(pages) {
  const out = [], at = []; let len = 0; const put = (x) => { const b = Buffer.isBuffer(x) ? x : Buffer.from(x, 'latin1'); out.push(b); len += b.length; }, obj = (n, f) => { at[n] = len; put(n + ' 0 obj\n'); f(); put('\nendobj\n'); };
  put('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'); obj(1, () => put('<</Type/Catalog/Pages 2 0 R>>')); obj(2, () => put(`<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => 3 + i * 3 + ' 0 R').join(' ')}]>>`));
  pages.forEach((b, i) => {
    const d = dims(b), n = 3 + i * 3, wide = d.w > d.h, W = wide ? 841.89 : 595.28, H = wide ? 595.28 : 841.89, k = Math.min(W / d.w, H / d.h), w = d.w * k, h = d.h * k, c = `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${((W - w) / 2).toFixed(2)} ${((H - h) / 2).toFixed(2)} cm /I Do Q`;
    obj(n, () => put(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</XObject<</I ${n + 1} 0 R>>>>/Contents ${n + 2} 0 R>>`));
    obj(n + 1, () => { put(`<</Type/XObject/Subtype/Image/Width ${d.w}/Height ${d.h}/ColorSpace/${d.n === 1 ? 'DeviceGray' : 'DeviceRGB'}/BitsPerComponent 8/Filter/DCTDecode/Length ${b.length}>>stream\n`); put(b); put('\nendstream'); });
    obj(n + 2, () => put(`<</Length ${c.length}>>stream\n${c}\nendstream`));
  });
  const x = len, N = at.length; put(`xref\n0 ${N}\n0000000000 65535 f \n`); for (let i = 1; i < N; i++) put(String(at[i]).padStart(10, '0') + ' 00000 n \n'); put(`trailer<</Size ${N}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF\n`);
  return Buffer.concat(out);
}
module.exports = { jpegsToPdf, dims };
