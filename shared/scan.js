/* Skaner w telefonie: kody (QR i kreskowe) oraz dokumenty. Wszystko liczy się w telefonie, na komputer trafia gotowy kod albo strony. */
(function (root) {
  'use strict';
  /** Rogi kartki na zdjęciu: jasny obszar po progu Otsu, największy spójny kawałek. Zwraca [LG, PG, PD, LD] w ułamkach albo null. */
  function corners(gray, w, h) {
    var hist = new Float64Array(256), n = w * h, i; for (i = 0; i < n; i++) hist[gray[i]]++;
    var sum = 0; for (i = 0; i < 256; i++) sum += i * hist[i]; var sb = 0, wb = 0, best = 0, th = 128;
    for (i = 0; i < 256; i++) { wb += hist[i]; if (!wb || wb === n) continue; sb += i * hist[i]; var d = sb / wb - (sum - sb) / (n - wb), v = wb * (n - wb) * d * d; if (v > best) { best = v; th = i; } }
    var lab = new Int32Array(n), stack = new Int32Array(n), id = 0, top = null;
    for (i = 0; i < n; i++) {
      if (lab[i] || gray[i] <= th) continue; id++; var sp = 0, a = 0, c = [[1e9, 0], [-1e9, 0], [-1e9, 0], [1e9, 0]]; stack[sp++] = i; lab[i] = id;
      while (sp) {
        var p = stack[--sp], x = p % w, y = (p / w) | 0, s = x + y, q = x - y; a++;
        if (s < c[0][0]) c[0] = [s, p]; if (q > c[1][0]) c[1] = [q, p]; if (s > c[2][0]) c[2] = [s, p]; if (q < c[3][0]) c[3] = [q, p];
        if (x > 0 && !lab[p - 1] && gray[p - 1] > th) { lab[p - 1] = id; stack[sp++] = p - 1; } if (x < w - 1 && !lab[p + 1] && gray[p + 1] > th) { lab[p + 1] = id; stack[sp++] = p + 1; }
        if (y > 0 && !lab[p - w] && gray[p - w] > th) { lab[p - w] = id; stack[sp++] = p - w; } if (y < h - 1 && !lab[p + w] && gray[p + w] > th) { lab[p + w] = id; stack[sp++] = p + w; }
      }
      if (!top || a > top.a) top = { a: a, c: c };
    }
    if (!top || top.a < n * .12 || top.a > n * .97) return null;
    var P = top.c.map(function (k) { return [k[1] % w, (k[1] / w) | 0]; }), area = 0; for (i = 0; i < 4; i++) { var A = P[i], B = P[(i + 1) % 4]; area += A[0] * B[1] - B[0] * A[1]; } area = Math.abs(area) / 2;
    if (area < n * .1 || top.a / area < .7 || top.a / area > 1.35) return null; // to nie jest czworokąt
    return P.map(function (k) { return [k[0] / (w - 1), k[1] / (h - 1)]; });
  }
  /** Przekształcenie kwadratu jednostkowego na czworokąt q. */
  function homography(q) {
    var x0 = q[0][0], y0 = q[0][1], x1 = q[1][0], y1 = q[1][1], x2 = q[2][0], y2 = q[2][1], x3 = q[3][0], y3 = q[3][1], dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3, den = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / den, k = (dx1 * sy - sx * dy1) / den;
    return [x1 - x0 + g * x1, x3 - x0 + k * x3, x0, y1 - y0 + g * y1, y3 - y0 + k * y3, y0, g, k];
  }
  /** Prostuje stronę. src: {data,width,height}; q w pikselach. */
  function warp(src, q, maxSide) {
    var L = function (a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }, W = Math.max(L(q[0], q[1]), L(q[3], q[2])), H = Math.max(L(q[0], q[3]), L(q[1], q[2])), k = Math.min(1, maxSide / Math.max(W, H)); W = Math.max(8, Math.round(W * k)); H = Math.max(8, Math.round(H * k));
    var m = homography(q), o = new Uint8ClampedArray(W * H * 4), s = src.data, sw = src.width, sh = src.height, p = 0;
    for (var y = 0; y < H; y++) { var v = (y + .5) / H; for (var x = 0; x < W; x++, p += 4) {
      var u = (x + .5) / W, z = m[6] * u + m[7] * v + 1, fx = (m[0] * u + m[1] * v + m[2]) / z - .5, fy = (m[3] * u + m[4] * v + m[5]) / z - .5; fx = fx < 0 ? 0 : fx > sw - 1.001 ? sw - 1.001 : fx; fy = fy < 0 ? 0 : fy > sh - 1.001 ? sh - 1.001 : fy;
      var ix = fx | 0, iy = fy | 0, ax = fx - ix, ay = fy - iy, i = (iy * sw + ix) * 4, j = i + sw * 4; for (var c = 0; c < 3; c++) o[p + c] = (s[i + c] * (1 - ax) + s[i + 4 + c] * ax) * (1 - ay) + (s[j + c] * (1 - ax) + s[j + 4 + c] * ax) * ay; o[p + 3] = 255;
    } }
    return { data: o, width: W, height: H };
  }
  /** Wyrównuje oświetlenie: tło kartki robi się białe, cienie znikają. mode: 'doc' (kolor) albo 'bw' (odcienie szarości). */
  function clean(im, mode) {
    var d = im.data, w = im.width, h = im.height, S = 24, gw = Math.ceil(w / S), gh = Math.ceil(h / S), bg = new Float32Array(gw * gh), x, y, i, c;
    for (y = 0; y < gh; y++) for (x = 0; x < gw; x++) { var hist = new Uint16Array(64), n = 0; for (var b = y * S; b < Math.min(h, y * S + S); b += 2) for (var a = x * S; a < Math.min(w, x * S + S); a += 2) { i = (b * w + a) * 4; hist[(d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 10]++; n++; } var t = n * .2, k = 63; while (k > 0 && (t -= hist[k]) > 0) k--; bg[y * gw + x] = k * 4 + 2; }
    var bl = new Float32Array(bg.length); for (y = 0; y < gh; y++) for (x = 0; x < gw; x++) { var su = 0, m = 0, mx = 0; for (b = -2; b <= 2; b++) for (a = -2; a <= 2; a++) { var X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= gw || Y >= gh) continue; su += bg[Y * gw + X]; m++; mx = Math.max(mx, bg[Y * gw + X]); } bl[y * gw + x] = Math.max(60, su / m * .4 + mx * .6); }
    for (y = 0; y < h; y++) { var fy = Math.min(gh - 1.001, Math.max(0, y / S - .5)), iy = Math.max(0, fy | 0), ay = fy - iy, jy = Math.min(gh - 1, iy + 1); for (x = 0; x < w; x++) {
      var fx = Math.min(gw - 1.001, Math.max(0, x / S - .5)), ix = Math.max(0, fx | 0), ax = fx - ix, jx = Math.min(gw - 1, ix + 1), B = (bl[iy * gw + ix] * (1 - ax) + bl[iy * gw + jx] * ax) * (1 - ay) + (bl[jy * gw + ix] * (1 - ax) + bl[jy * gw + jx] * ax) * ay, g = 250 / B; i = (y * w + x) * 4;
      if (mode === 'bw') { var l = ((d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) / 256 * g - 128) * 1.45 + 150; d[i] = d[i + 1] = d[i + 2] = l; } else for (c = 0; c < 3; c++) d[i + c] = (d[i + c] * g - 128) * 1.2 + 138;
    } }
    return im;
  }
  var lib = { corners: corners, homography: homography, warp: warp, clean: clean };
  if (typeof module !== 'undefined' && module.exports) { module.exports = lib; return; }

  /* ---- ekran skanera ---- */
  root.PakerScan = function (c) {
    var el = c.el, T = c.T, mode = 'code', pages = [], stream = null, timer = null, seen = '', seenAt = 0, box = null, vid = null, gone = false, wrk = null, turn = 0, nr = 0;
    function stop() { clearTimeout(timer); turn++; if (wrk) { wrk.terminate(); wrk = null; } if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
    function view() {
      gone = false; box = el('div', { class: 'ctl scan' }); live(); return box;
    }
    function live() {
      stop(); vid = el('video', { playsinline: true, muted: true }); vid.muted = true; var msg = el('p', { class: 'note', role: 'status', text: mode === 'code' ? T('Skieruj aparat na kod. Trafi na komputer od razu.') : T('Połóż kartkę na ciemniejszym tle i zrób zdjęcie.') });
      var tab = function (m, t) { return c.btn(t, function () { if (mode !== m) { mode = m; live(); } }, mode === m ? 'on' : ''); };
      box.replaceChildren(el('div', { class: 'seg' }, tab('code', T('Kody')), tab('doc', T('Dokument'))), el('div', { class: 'cam' }, vid, mode === 'code' ? el('i', { class: 'aim' }) : null), msg,
        mode === 'doc' ? el('div', { class: 'kw' }, pages.length ? c.btn(T('Wyślij stron: {n}').replace('{n}', pages.length), finish) : null, c.btn(T('Zrób zdjęcie'), shoot, 'pri')) : el('span'));
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: mode === 'doc' ? 2560 : 1280 }, height: { ideal: mode === 'doc' ? 1440 : 720 } } }).then(function (s) {
        if (gone || !vid.isConnected) { s.getTracks().forEach(function (t) { t.stop(); }); return; } stream = s; vid.srcObject = s; vid.play(); var t = s.getVideoTracks()[0]; try { t.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(function () {}); } catch (e) { /* bez ustawiania ostrości */ } if (mode === 'code') loop(msg);
      }).catch(function () { msg.textContent = T('Aparat jest zajęty albo nie ma na niego zgody. Wyłącz kamerę na komputerze i spróbuj ponownie.'); msg.className = 'warnb'; });
    }
    var cv = document.createElement('canvas');
    function loop(msg) {
      timer = setTimeout(function () {
        if (gone || !stream || mode !== 'code') return; var W = vid.videoWidth, H = vid.videoHeight;
        if (W) { var k = Math.min(1, 720 / Math.min(W, H)), S = Math.round(Math.min(W, H) * .9 * k), s = S / k, x = cv.getContext('2d', { willReadFrequently: true }); cv.width = cv.height = S; x.drawImage(vid, (W - s) / 2, (H - s) / 2, s, s, 0, 0, S, S); var d = x.getImageData(0, 0, S, S).data, g = new Uint8Array(S * S); for (var i = 0, p = 0; i < g.length; i++, p += 4) g[i] = (d[p] * 77 + d[p + 1] * 150 + d[p + 2] * 29) >> 8;
          if (!wrk) wrk = new Worker('scan-worker.js'); var id = turn; wrk.onmessage = function (e) { if (e.data.id !== turn) return; found(e.data.r, msg); loop(msg); }; wrk.onerror = function () { if (id !== turn) return; wrk.terminate(); wrk = null; loop(msg); };
          wrk.postMessage({ id: id, nr: nr++, w: S, h: S, g: g }, [g.buffer]); } else loop(msg);
      }, 120);
    }
    function found(r, msg) {
      if (!r) return; if (r.s !== seen || Date.now() - seenAt > 3000) { seen = r.s; c.buzz(); var ok = c.ev({ t: 'code', s: r.s, f: r.f }); msg.textContent = (ok ? T('Wysłano: {n}') : T('Komputer nie jest połączony. Kod: {n}')).replace('{n}', r.s.slice(0, 120)); msg.className = ok ? 'okb' : 'warnb'; } seenAt = Date.now();
    }
    function shoot() { var W = vid.videoWidth, H = vid.videoHeight; if (!W) return; var s = document.createElement('canvas'); s.width = W; s.height = H; s.getContext('2d', { willReadFrequently: true }).drawImage(vid, 0, 0); stop(); edit(s); }
    function edit(shot) {
      var W = shot.width, H = shot.height, sw = 240, sh = Math.round(240 * H / W); if (W < H) { sh = 240; sw = Math.round(240 * W / H); } var t = document.createElement('canvas'); t.width = sw; t.height = sh; var x = t.getContext('2d'); x.filter = 'blur(1px)'; x.drawImage(shot, 0, 0, sw, sh); var d = x.getImageData(0, 0, sw, sh).data, g = new Uint8Array(sw * sh); for (var i = 0, p = 0; i < g.length; i++, p += 4) g[i] = (d[p] * 77 + d[p + 1] * 150 + d[p + 2] * 29) >> 8;
      var q = corners(g, sw, sh) || [[.04, .04], [.96, .04], [.96, .96], [.04, .96]], kind = 'doc', svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); var R = Math.max(W, H) / 26;
      function draw() { svg.innerHTML = '<polygon points="' + q.map(function (k) { return k[0] * W + ',' + k[1] * H; }).join(' ') + '" fill="#f9731633" stroke="#f97316" stroke-width="' + R / 6 + '"/>' + q.map(function (k) { return '<circle cx="' + k[0] * W + '" cy="' + k[1] * H + '" r="' + R + '" fill="#fffc" stroke="#9a3412" stroke-width="' + R / 5 + '"/>'; }).join(''); } draw();
      var act = -1, at = function (e) { var m = svg.getScreenCTM().inverse(), P = new DOMPoint(e.clientX, e.clientY).matrixTransform(m); return [Math.max(0, Math.min(1, P.x / W)), Math.max(0, Math.min(1, P.y / H))]; };
      svg.addEventListener('pointerdown', function (e) { var a = at(e), bd = 1e9; q.forEach(function (k, n) { var z = Math.hypot((k[0] - a[0]) * W, (k[1] - a[1]) * H); if (z < bd) { bd = z; act = n; } }); if (bd > R * 5) act = -1; try { svg.setPointerCapture(e.pointerId); } catch (z) { /* */ } }); svg.addEventListener('pointermove', function (e) { if (act >= 0) { q[act] = at(e); draw(); } }); svg.addEventListener('pointerup', function () { act = -1; }); svg.addEventListener('pointercancel', function () { act = -1; });
      var seg = el('div', { class: 'seg' }); function kinds() { seg.replaceChildren.apply(seg, [['doc', T('Kolor')], ['bw', T('Czarno-biały')], ['raw', T('Zdjęcie')]].map(function (k) { return c.btn(k[1], function () { kind = k[0]; kinds(); }, kind === k[0] ? 'on' : ''); })); } kinds();
      var hold = el('div', { class: 'cam still' }, shot, svg);
      box.replaceChildren(seg, hold, el('p', { class: 'note', text: T('Przeciągnij kółka na rogi kartki.') }), el('div', { class: 'kw' }, c.btn(T('Powtórz'), live), c.btn(T('Dodaj stronę'), function () { keep(false); }), c.btn(T('Wyślij na komputer'), function () { keep(true); }, 'pri')));
      function keep(end) {
        box.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
        setTimeout(function () { var im = warp(shot.getContext('2d').getImageData(0, 0, W, H), q.map(function (k) { return [k[0] * W, k[1] * H]; }), 2400); if (kind !== 'raw') clean(im, kind); var o = document.createElement('canvas'); o.width = im.width; o.height = im.height; o.getContext('2d').putImageData(new ImageData(im.data, im.width, im.height), 0, 0); var id = c.page(o.toDataURL('image/jpeg', .85).split(',')[1]); if (id) pages.push(id); else c.toast(T('Najpierw włącz udostępnianie telefonu.')); if (end && id) finish(); else live(); }, 40);
      }
    }
    function finish() { if (c.ev({ t: 'doc', ids: pages, pdf: true })) { c.toast(T('Wysłano na komputer. Plik jest w folderze Paker na pulpicie.')); pages = []; } else c.toast(T('Komputer nie jest połączony. Strony czekają.')); live(); }
    return { view: view, stop: function () { gone = true; stop(); } };
  };
})(typeof window === 'undefined' ? globalThis : window);
