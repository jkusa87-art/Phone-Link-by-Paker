/* Czytanie kodów z obrazu aparatu w osobnym wątku, żeby podgląd się nie zacinał. Własne czytniki Paker, bez internetu. */
(function (root) {
  'use strict';
  var we = typeof module !== 'undefined' && module.exports; if (!we) importScripts('paker-kody.js', 'paker-kody2d.js', 'paker-pdf-aztec.js', 'paker-qr-odczyt.js');
  var K1 = we ? require('./paker-kody.js') : root.PakerKody, K2 = we ? require('./paker-kody2d.js') : root.PakerKody2D, K3 = we ? require('./paker-pdf-aztec.js') : root.PakerPdfAztec, Q = we ? require('./paker-qr-odczyt.js') : root.qrOdczyt;
  var PEWNE = ['CODE_128', 'CODE_39', 'CODE_93', 'EAN_13', 'EAN_8', 'UPC_A', 'UPC_E', 'CODABAR']; // bez ITF: nie ma sumy kontrolnej, więc z kawałka kodu wychodziłby inny numer
  function qr(g, w, h) { var d = new Uint8ClampedArray(w * h * 4); for (var i = 0, p = 0; i < w * h; i++, p += 4) { d[p] = d[p + 1] = d[p + 2] = g[i]; d[p + 3] = 255; } var r = Q(d, w, h); return r && r.data ? { s: r.data, f: 'QR_CODE' } : null; }
  function one(l) { return l.length ? { s: l[0].data, f: l[0].format } : null; }
  /** Jeden kod z klatki albo null. QR i kreskowe w każdej klatce, pozostałe i dokładniejsze szukanie kreskowych na zmianę: nr to numer klatki. */
  function read(g, w, h, nr) {
    return qr(g, w, h) || one(K1(g, w, h, { dokladnie: false, jeden: true, limit: 400 })) || one(nr % 3 === 0 ? K2(g, w, h, { jeden: true, dokladnie: false, limit: 400 }) : nr % 3 === 1 ? K3(g, w, h, { jeden: true, limit: 600 }) : K1(g, w, h, { jeden: true, limit: 600, formaty: PEWNE }));
  }
  if (we) { module.exports = { read: read }; return; }
  root.onmessage = function (e) { var r = null, m = e.data; try { r = read(m.g, m.w, m.h, m.nr); } catch (x) { /* następna klatka */ } root.postMessage({ id: m.id, r: r }); };
})(typeof self === 'undefined' ? globalThis : self);
