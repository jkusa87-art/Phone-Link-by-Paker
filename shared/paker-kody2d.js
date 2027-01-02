/* Odczyt kodów Data Matrix by Paker: napisany od zera według normy ISO/IEC 16022, ECC 200 (pakersoft.com).
   Użycie: PakerKody2D(szary, szer, wys, { formaty: ['DATA_MATRIX'], limit: 1500, jeden: false }) -> [{ data, format, x, y }].
   szary: bajt na piksel (0 = czarny); obraz RGBA zamienia PakerKody.naSzary. Kod może być obrócony, w perspektywie, w lustrze i jasny na ciemnym. */
var PakerKody2D = (function () {
  'use strict';
  /* ---- korekcja Reeda-Solomona w ciele 2^m; pierwszy = wykładnik pierwszego pierwiastka ---- */
  const ciala = {};
  function cialo(m, wiel) { const k = m + '/' + wiel; if (ciala[k]) return ciala[k]; const n = (1 << m) - 1, E = new Int32Array(2 * n + 1), L = new Int32Array(n + 1); for (let i = 0, x = 1; i < n; i++) { E[i] = E[i + n] = x; L[x] = i; x <<= 1; if (x > n) x ^= wiel; } return ciala[k] = { n, E, L, r: (a, b) => (a && b ? E[L[a] + L[b]] : 0) }; }
  function popraw(c, blok, ne, pierwszy) { // poprawia w miejscu; liczba błędów albo -1
    const { n, E, L, r } = c, S = []; let zle = false;
    for (let j = 0; j < ne; j++) { let s = 0; const a = E[(j + pierwszy) % n]; for (const b of blok) s = r(s, a) ^ b; S.push(s); if (s) zle = true; }
    if (!zle) return 0; let C = [1], B = [1], l = 0, m = 1, b = 1;
    for (let k = 0; k < ne; k++) { let d = S[k]; for (let j = 1; j <= l; j++) d ^= r(C[j] || 0, S[k - j]); if (!d) { m++; continue; } const t = C.slice(), q = E[(L[d] - L[b] + n) % n]; for (let j = 0; j < B.length; j++) C[j + m] = (C[j + m] || 0) ^ r(q, B[j]); for (let j = 0; j < C.length; j++) C[j] = C[j] || 0; if (2 * l <= k) { l = k + 1 - l; B = t; b = d; m = 1; } else m++; }
    while (C.length > 1 && !C[C.length - 1]) C.pop(); if (C.length - 1 !== l || 2 * l > ne) return -1;
    const O = []; for (let k = 0; k < ne; k++) { let s = 0; for (let j = 0; j <= k && j < C.length; j++) s ^= r(C[j], S[k - j]); O.push(s); } let ile = 0;
    for (let k = 0; k < blok.length; k++) { const x = E[(n - k % n) % n]; let s = 0; for (let j = C.length - 1; j >= 0; j--) s = r(s, x) ^ C[j]; if (s) continue; let w = 0, d = 0; for (let j = O.length - 1; j >= 0; j--) w = r(w, x) ^ O[j]; for (let j = C.length - 1; j >= 1; j--) { d = r(r(d, x), 1); if (j % 2) d ^= C[j]; } // pochodna
      let q = 0; for (let j = 1; j < C.length; j += 2) q ^= r(C[j], E[L[x] * (j - 1) % n]); if (!q) return -1; const e = r(w, E[(n - L[q]) % n]); blok[blok.length - 1 - k] ^= r(e, E[(k * (1 - pierwszy) % n + n) % n]); ile++; }
    return ile === l ? ile : -1;
  }
  function naTekst(b, strona) { if (strona && strona !== 'utf-8') try { return new TextDecoder(strona).decode(Uint8Array.from(b)); } catch (e) { /* nieznana */ } try { return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(b)); } catch (e) { let s = ''; for (const x of b) s += String.fromCharCode(x); return s; } }
  const STRONY = { 1: 'iso-8859-1', 3: 'iso-8859-1', 4: 'iso-8859-2', 5: 'iso-8859-3', 6: 'iso-8859-4', 7: 'iso-8859-5', 8: 'iso-8859-6', 9: 'iso-8859-7', 11: 'windows-1254', 15: 'iso-8859-13', 17: 'iso-8859-15', 20: 'shift_jis', 21: 'windows-1250', 22: 'windows-1251', 23: 'windows-1252', 24: 'windows-1256', 25: 'utf-16be', 26: 'utf-8', 28: 'big5', 29: 'gb18030', 30: 'euc-kr' };

  /* ---- obraz ---- */
  function mapa(g, w, h, r, odwroc) { // dodatnie = ciemne, względem średniej z okolicy
    const W = w + 1, S = new Float64Array(W * (h + 1)), m = new Int8Array(w * h), z = odwroc ? -1 : 1;
    for (let y = 0; y < h; y++) { let t = 0; for (let x = 0; x < w; x++) { t += g[y * w + x]; S[(y + 1) * W + x + 1] = S[y * W + x + 1] + t; } }
    for (let y = 0; y < h; y++) { const a = Math.max(0, y - r) * W, b = Math.min(h, y + r + 1) * W, wy = (b - a) / W; for (let x = 0; x < w; x++) { const c = x > r ? x - r : 0, d = x + r + 1 < w ? x + r + 1 : w, q = ((S[b + d] - S[a + d] - S[b + c] + S[a + c]) / ((d - c) * wy) - g[y * w + x]) * z - 3; m[y * w + x] = q > 127 ? 127 : q < -127 ? -127 : q; } }
    return { m, w, h, g, odwroc };
  }
  const pole = (o, x, y) => { x |= 0; y |= 0; return x < 0 || y < 0 || x >= o.w || y >= o.h ? 0 : o.m[y * o.w + x]; };
  function rzut(z, na) { // przekształcenie z czterech par punktów
    const M = []; for (let k = 0; k < 4; k++) { const [u, v] = z[k], x = na[2 * k], y = na[2 * k + 1]; M.push([u, v, 1, 0, 0, 0, -u * x, -v * x, x], [0, 0, 0, u, v, 1, -u * y, -v * y, y]); }
    for (let k = 0; k < 8; k++) { let p = k; for (let j = k + 1; j < 8; j++) if (Math.abs(M[j][k]) > Math.abs(M[p][k])) p = j; if (Math.abs(M[p][k]) < 1e-9) return null; [M[k], M[p]] = [M[p], M[k]]; for (let j = 0; j < 8; j++) if (j !== k && M[j][k]) { const f = M[j][k] / M[k][k]; for (let i = k; i < 9; i++) M[j][i] -= f * M[k][i]; } }
    return M.map((r, k) => r[8] / r[k]);
  }
  const punkt = (H, u, v) => { const d = H[6] * u + H[7] * v + 1; return [(H[0] * u + H[1] * v + H[2]) / d, (H[3] * u + H[4] * v + H[5]) / d]; };
  const PR = [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]];
  function zgodnosc(o, H, wz, gesto) { // jak stałe wzory (lista: kolumna, wiersz, +1 ciemne / -1 jasne) pasują do obrazu
    let s = 0, n = 0; for (let j = 0; j < wz.length; j += 3) for (let k = 0; k < (gesto ? 5 : 1); k++) { const u = wz[j] + PR[k][0], v = wz[j + 1] + PR[k][1], d = H[6] * u + H[7] * v + 1; if (!(d > 0)) return -1; const q = pole(o, (H[0] * u + H[1] * v + H[2]) / d, (H[3] * u + H[4] * v + H[5]) / d); s += wz[j + 2] * (q > 16 ? 16 : q < -16 ? -16 : q); n++; } return s / 16 / n;
  }
  function dostroj(o, rogi, na, wz, m) { // przesuwa cztery rogi, aż wzory pasują najlepiej
    let H = rzut(rogi, na), naj = H ? zgodnosc(o, H, wz, true) : -1; for (let krok = m; krok > m * 0.08; krok /= 2) for (let ob = 0; ob < 5; ob++) { let lepiej = false; for (let k = 0; k < 8; k++) for (const z of [-1, 1]) { const t = na[k]; na[k] += z * krok; const G = rzut(rogi, na), q = G ? zgodnosc(o, G, wz, true) : -1; if (q > naj + 1e-6) { naj = q; H = G; lepiej = true; } else na[k] = t; } if (!lepiej) break; } return H ? { H, o: naj } : null;
  }
  function* probki(o, H, kol, wie) { // pola kodu: najpierw według mapy, potem z wyostrzaniem nieostrego zdjęcia
    const p = new Uint8Array(kol * wie), K = kol + 2, g = new Float64Array(K * (wie + 2)), X = [[0, 0, 2], [0.2, 0, 1], [-0.2, 0, 1], [0, 0.2, 1], [0, -0.2, 1]];
    for (let r = 0; r < wie; r++) for (let c = 0; c < kol; c++) { let s = 0; for (const [a, b, w] of X) { const q = punkt(H, c + 0.5 + a, r + 0.5 + b); s += pole(o, q[0], q[1]) * w; } p[r * kol + c] = s > 0 ? 1 : 0; } yield p;
    for (let r = -1; r <= wie; r++) for (let c = -1; c <= kol; c++) { let s = 0; for (const [a, b, w] of X) { const q = punkt(H, c + 0.5 + a, r + 0.5 + b); s += w * o.g[Math.max(0, Math.min(o.h - 1, q[1] | 0)) * o.w + Math.max(0, Math.min(o.w - 1, q[0] | 0))]; } g[(r + 1) * K + c + 1] = s / 6; }
    for (const sila of [0, 1, 2.5]) { const e = new Float64Array(kol * wie); for (let r = 0; r < wie; r++) for (let c = 0; c < kol; c++) { const i = (r + 1) * K + c + 1; e[r * kol + c] = g[i] + sila * (g[i] - (g[i - 1] + g[i + 1] + g[i - K] + g[i + K]) / 4); }
      for (let r = 0; r < wie; r++) for (let c = 0; c < kol; c++) { let a = 1e9, b = -1e9, s = 0, n = 0; for (let y = Math.max(0, r - 3); y <= Math.min(wie - 1, r + 3); y++) for (let x = Math.max(0, c - 3); x <= Math.min(kol - 1, c + 3); x++) { const q = e[y * kol + x]; s += q; n++; if (q < a) a = q; if (q > b) b = q; } p[r * kol + c] = (e[r * kol + c] < (s / n + (a + b) / 2) / 2) !== o.odwroc ? 1 : 0; } yield p; }
  }

  /* ---- Data Matrix: z pól na tekst ---- */
  // wiersze, kolumny, bok obszaru danych (wiersze, kolumny), bajty danych, korekcji, bloki
  const DM = '10,10,8,8,3,5,1 12,12,10,10,5,7,1 14,14,12,12,8,10,1 16,16,14,14,12,12,1 18,18,16,16,18,14,1 20,20,18,18,22,18,1 22,22,20,20,30,20,1 24,24,22,22,36,24,1 26,26,24,24,44,28,1 32,32,14,14,62,36,1 36,36,16,16,86,42,1 40,40,18,18,114,48,1 44,44,20,20,144,56,1 48,48,22,22,174,68,1 52,52,24,24,204,84,2 64,64,14,14,280,112,2 72,72,16,16,368,144,4 80,80,18,18,456,192,4 88,88,20,20,576,224,4 96,96,22,22,696,272,4 104,104,24,24,816,336,6 120,120,18,18,1050,408,6 132,132,20,20,1304,496,8 144,144,22,22,1558,620,10 8,18,6,16,5,7,1 8,32,6,14,10,11,1 12,26,10,24,16,14,1 12,36,10,16,22,18,1 16,36,14,16,32,24,1 16,48,14,22,49,28,1'.split(' ').map(s => { const [w, k, dw, dk, d, e, b] = s.split(',').map(Number); return { w, k, dw, dk, d, e, b }; });
  function dmWzor(t) { // obramowania każdego obszaru i jasny margines dookoła
    if (t.wz) return t.wz; const l = [], H = t.dw + 2, W = t.dk + 2; for (let R = 0; R < t.w; R += H) for (let C = 0; C < t.k; C += W) { for (let c = 0; c < W; c++) { l.push(C + c, R + H - 1, 1, C + c, R, c % 2 ? -1 : 1); } for (let r = 1; r < H - 1; r++) l.push(C, R + r, 1, C + W - 1, R + r, r % 2 ? 1 : -1); }
    for (let c = 0; c < t.k; c++) l.push(c, -1, -1, c, t.w, -1); for (let r = 0; r < t.w; r++) l.push(-1, r, -1, t.k, r, -1); return t.wz = Int16Array.from(l);
  }
  function dmUklad(W, K) { // gdzie leży każdy bit: układ znaków po przekątnej i cztery przypadki rogów według normy
    const a = new Int32Array(W * K).fill(-1), b = new Int32Array(W * K).fill(-1); let n = 0;
    const m = (r, c, i) => { if (r < 0) { r += W; c += 4 - (W + 4) % 8; } if (c < 0) { c += K; r += 4 - (K + 4) % 8; } a[r * K + c] = n; b[r * K + c] = i; };
    const znak = (r, c) => { [[-2, -2], [-2, -1], [-1, -2], [-1, -1], [-1, 0], [0, -2], [0, -1], [0, 0]].forEach((q, i) => m(r + q[0], c + q[1], 7 - i)); n++; };
    const rog = l => { l.forEach((q, i) => m(q[0] < 0 ? W + q[0] : q[0], q[1] < 0 ? K + q[1] : q[1], 7 - i)); n++; }; let r = 4, c = 0;
    do {
      if (r === W && c === 0) rog([[-1, 0], [-1, 1], [-1, 2], [0, -2], [0, -1], [1, -1], [2, -1], [3, -1]]);
      if (r === W - 2 && c === 0 && K % 4) rog([[-3, 0], [-2, 0], [-1, 0], [0, -4], [0, -3], [0, -2], [0, -1], [1, -1]]);
      if (r === W - 2 && c === 0 && K % 8 === 4) rog([[-3, 0], [-2, 0], [-1, 0], [0, -2], [0, -1], [1, -1], [2, -1], [3, -1]]);
      if (r === W + 4 && c === 2 && !(K % 8)) rog([[-1, 0], [-1, -1], [0, -3], [0, -2], [0, -1], [1, -3], [1, -2], [1, -1]]);
      do { if (r < W && c >= 0 && a[r * K + c] < 0) znak(r, c); r -= 2; c += 2; } while (r >= 0 && c < K); r++; c += 3;
      do { if (r >= 0 && c < K && a[r * K + c] < 0) znak(r, c); r += 2; c -= 2; } while (r < W && c >= 0); r += 3; c++;
    } while (r < W || c < K);
    return { a, b, n };
  }
  function dmZPol(p, t) {
    const gw = t.w / (t.dw + 2), gk = t.k / (t.dk + 2), W = gw * t.dw, K = gk * t.dk, u = t.uklad || (t.uklad = dmUklad(W, K)), cw = new Uint8Array(t.d + t.e);
    for (let r = 0; r < W; r++) for (let c = 0; c < K; c++) { const i = r * K + c; if (u.a[i] >= 0 && u.a[i] < cw.length && p[(r + 2 * (r / t.dw | 0) + 1) * t.k + c + 2 * (c / t.dk | 0) + 1]) cw[u.a[i]] |= 1 << u.b[i]; }
    const wy = new Uint8Array(t.d), F = cialo(8, 0x12d), ne = t.e / t.b; for (let b = 0; b < t.b; b++) { const bl = [], gdzie = []; for (let i = b; i < cw.length; i += t.b) { bl.push(cw[i]); gdzie.push(i); } if (popraw(F, bl, ne, 1) < 0) return null; bl.forEach((v, j) => { if (gdzie[j] < t.d) wy[gdzie[j]] = v; }); }
    return dmTekst(wy);
  }
  function dmTekst(d) {
    let s = '', i = 0, gora = 0, koniec = '', strona = ''; const bufor = [], wypchnij = () => { if (bufor.length) s += bufor.every(x => x < 128) ? String.fromCharCode(...bufor) : naTekst(bufor.splice(0), strona); bufor.length = 0; }, daj = k => { bufor.push(k + gora & 255); gora = 0; };
    const SHIFT2 = '!"#$%&\'()*+,-./:;<=>?@[\\]^_';
    while (i < d.length) {
      const b = d[i++];
      if (!b) return null; if (b <= 128) daj(b - 1); else if (b === 129) break; else if (b < 230) { const q = b - 130; daj(48 + (q / 10 | 0)); daj(48 + q % 10); } else if (b === 232) { wypchnij(); s += '\x1d'; } else if (b === 233) i += 3; else if (b === 234) { /* ustawienia czytnika */ } else if (b === 235) gora = 128;
      else if (b === 236 || b === 237) { s += b === 236 ? '[)>\x1e05\x1d' : '[)>\x1e06\x1d'; koniec = '\x1e\x04'; }
      else if (b === 241) { wypchnij(); let e = d[i++]; if (e < 128) e--; else if (e < 192) e = (e - 128) * 254 + 127 + d[i++] - 1; else { e = (e - 192) * 64516 + 16383 + (d[i] - 1) * 254 + d[i + 1] - 1; i += 2; } strona = STRONY[e] || ''; }
      else if (b === 230 || b === 239 || b === 238) { // C40, Text, X12: trzy znaki w dwóch bajtach
        let sh = 0; while (i < d.length) {
          if (d[i] === 254) { i++; break; } if (i + 1 >= d.length) break; const v = (d[i] << 8 | d[i + 1]) - 1; i += 2; const tr = [v / 1600 | 0, (v / 40 | 0) % 40, v % 40];
          for (const c of tr) {
            if (b === 238) { if (c > 39) return null; daj(c < 4 ? [13, 42, 62, 32][c] : c < 14 ? 44 + c : 51 + c); continue; }
            if (sh === 0) { if (c < 3) sh = c + 1; else if (c === 3) daj(32); else if (c < 14) daj(44 + c); else daj((b === 230 ? 51 : 83) + c); }
            else { const t = sh; sh = 0; if (t === 1) daj(c); else if (t === 2) { if (c < 27) daj(SHIFT2.charCodeAt(c)); else if (c === 27) { wypchnij(); s += '\x1d'; } else if (c === 30) gora = 128; else return null; } else daj(b === 230 ? 96 + c : c === 0 ? 96 : c < 27 ? 64 + c : 96 + c); }
          }
        }
      } else if (b === 240) { let stop = false; while (!stop && i < d.length) { if (d.length - i <= 2) break; const v = d[i] << 16 | d[i + 1] << 8 | (d[i + 2] || 0); for (let k = 0; k < 4; k++) { let c = v >> 18 - 6 * k & 63; if (c === 31) { i += k === 0 ? 1 : k === 1 ? 2 : 3; stop = true; break; } if (!(c & 32)) c |= 64; daj(c); } if (!stop) i += 3; } }
      else if (b === 231) { const los = () => { const q = d[i++] - (149 * i % 255 + 1); return q < 0 ? q + 256 : q; }; let n = los(); if (n === 0) n = d.length - i; else if (n >= 250) n = 250 * (n - 249) + los(); if (n < 0 || i + n > d.length) return null; wypchnij(); const x = []; while (n--) x.push(los()); s += naTekst(x, strona); }
      else return null;
    }
    wypchnij(); return s + koniec;
  }

  /* ---- Data Matrix: szukanie na obrazie. Lewy i dolny bok kodu to pełne kreski: spójna plama, której otoczka ma dwa proste, ciemne boki ---- */
  function plamy(o) {
    const { m, w, h } = o, et = [], pop = []; let prev = []; const nowa = () => { et.push(et.length); pop.push({ n: 0, x0: 1e9, x1: -1, y0: 1e9, y1: -1, r: [] }); return et.length - 1; }, kto = a => { while (et[a] !== a) a = et[a] = et[et[a]]; return a; };
    for (let y = 0; y < h; y++) {
      const akt = []; let x = 0, q = 0; while (x < w) {
        while (x < w && m[y * w + x] <= 0) x++; if (x >= w) break; const a = x; while (x < w && m[y * w + x] > 0) x++; const b = x - 1; let e = -1;
        while (q < prev.length && prev[q][1] < a - 1) q++; for (let t = q; t < prev.length && prev[t][0] <= b + 1; t++) { const f = kto(prev[t][2]); if (e < 0) e = f; else if (f !== e) { let c = e, d = f; if (pop[d].r.length > pop[c].r.length) [c, d] = [d, c]; const A = pop[c], B = pop[d]; et[d] = c; for (const z of B.r) A.r.push(z); A.n += B.n; A.x0 = Math.min(A.x0, B.x0); A.x1 = Math.max(A.x1, B.x1); A.y0 = Math.min(A.y0, B.y0); A.y1 = Math.max(A.y1, B.y1); pop[d] = null; e = c; } }
        if (e < 0) e = nowa(); const P = pop[e]; P.n += b - a + 1; if (a < P.x0) P.x0 = a; if (b > P.x1) P.x1 = b; if (y < P.y0) P.y0 = y; P.y1 = y; P.r.push(a, b, y); akt.push([a, b, e]);
      } prev = akt;
    }
    return pop.filter(p => p && Math.max(p.x1 - p.x0, p.y1 - p.y0) >= 12 && Math.min(p.x1 - p.x0, p.y1 - p.y0) >= 6 && p.n > 30);
  }
  function otoczka(p) { const l = new Map(); if (!(p.r.length % 3)) for (let i = 0; i < p.r.length; i += 3) { const y = p.r[i + 2], z = l.get(y); if (!z) l.set(y, [p.r[i], p.r[i + 1]]); else { z[0] = Math.min(z[0], p.r[i]); z[1] = Math.max(z[1], p.r[i + 1]); } }
    const pk = []; for (const [y, [a, b]] of l) pk.push([a, y], [b + 1, y], [a, y + 1], [b + 1, y + 1]); pk.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const kr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), pol = q => { const s = []; for (const z of q) { while (s.length > 1 && kr(s[s.length - 2], s[s.length - 1], z) <= 0) s.pop(); s.push(z); } s.pop(); return s; }; return pol(pk).concat(pol(pk.reverse())); }
  function uprosc(l, tol) { l = l.slice(); for (;;) { let naj = 1e9, k = -1; if (l.length <= 4) return l; for (let i = 0; i < l.length; i++) { const a = l[(i + l.length - 1) % l.length], b = l[i], c = l[(i + 1) % l.length], d = Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / (Math.hypot(c[0] - a[0], c[1] - a[1]) || 1); if (d < naj) { naj = d; k = i; } } if (naj > tol && l.length <= 10) return l; l.splice(k, 1); } }
  function ciemny(o, a, b, c) { // jaka część boku a-b, tuż po stronie punktu c, jest ciemna
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d, z = (c[0] - a[0]) * nx + (c[1] - a[1]) * ny > 0 ? 1 : -1, wc = Math.max(1, Math.min(4, d / 60)), n = Math.min(80, Math.ceil(d)); let s = 0; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; if (pole(o, a[0] + (b[0] - a[0]) * t + nx * z * wc, a[1] + (b[1] - a[1]) * t + ny * z * wc) > 0) s++; } return s / n;
  }
  function naroznikiL(o, p) {
    const q = otoczka(p), wy = []; if (q.length < 3) return wy; const obw = (p.x1 - p.x0 + p.y1 - p.y0) * 2, l = uprosc(q, Math.max(0.8, obw * 0.006)), n = l.length;
    for (let i = 0; i < n; i++) for (let j = 1; j <= 2; j++) for (let k = 1; k <= 2 && j + k < n; k++) { const A = l[i], B = l[(i + j) % n], C = l[(i - k + n) % n], ab = Math.hypot(B[0] - A[0], B[1] - A[1]), ac = Math.hypot(C[0] - A[0], C[1] - A[1]); if (Math.min(ab, ac) < 6 || ab + ac < obw * 0.22 || Math.max(ab, ac) > 6 * Math.min(ab, ac)) continue; const cos = Math.abs((B[0] - A[0]) * (C[0] - A[0]) + (B[1] - A[1]) * (C[1] - A[1])) / (ab * ac); if (cos > 0.6) continue; const s1 = ciemny(o, A, B, C), s2 = ciemny(o, A, C, B); if (s1 < 0.82 || s2 < 0.82) continue; wy.push({ A, B, C, o: (ab + ac) * (s1 + s2 - 1) * (1 - cos * 0.5), ab, ac }); }
    return wy.sort((a, b) => b.o - a.o).slice(0, 4);
  }
  function dmZL(o, L, koniec) { // dwa pełne boki znane; czwarty róg i rozmiar z obrysu z naprzemiennych pól
    for (const lustro of [0, 1]) {
      const A = L.A, G = lustro ? L.C : L.B, P = lustro ? L.B : L.C, D0 = [G[0] + P[0] - A[0], G[1] + P[1] - A[1]], e1 = [G[0] - A[0], G[1] - A[1]], e2 = [P[0] - A[0], P[1] - A[1]], st = (lustro ? L.ac : L.ab) / (lustro ? L.ab : L.ac), kand = [];
      // zwykłe położenie: G nad A, P na prawo od A
      if (!lustro !== (e2[0] * e1[1] - e2[1] * e1[0] < 0)) continue;
      for (const t of DM) { const s = t.w / t.k; if (st > s * 1.9 || st < s / 1.9) continue; const min = Math.min(L.ab, L.ac) / Math.min(t.w, t.k); if (min < 1.4) continue; const wz = dmWzor(t), rg = [[0, t.w], [0, 0], [t.k, t.w], [t.k, 0]]; let naj = -1, na = null; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const q = [A[0], A[1], G[0], G[1], P[0], P[1], D0[0] + e1[0] * a * 0.07 + e2[0] * b * 0.07, D0[1] + e1[1] * a * 0.07 + e2[1] * b * 0.07], H = rzut(rg, q); if (!H) continue; const z = zgodnosc(o, H, wz, false); if (z > naj) { naj = z; na = q; } } if (na) kand.push({ t, na, rg, wz, z: naj, min }); }
      kand.sort((a, b) => b.z - a.z);
      for (const k of kand.slice(0, 5)) { if (Date.now() > koniec) return null; if (k.z < 0.15) break; const d = dostroj(o, k.rg, k.na.slice(), k.wz, Math.max(k.min, 2)); if (!d || d.o < 0.5) continue; for (const p of probki(o, d.H, k.t.k, k.t.w)) { const s = dmZPol(p, k.t); if (s) { const sr = punkt(d.H, k.t.k / 2, k.t.w / 2); return { data: s, format: 'DATA_MATRIX', x: sr[0], y: sr[1], pol: Math.max(L.ab, L.ac) }; } } }
    }
    return null;
  }
  function szukajDM(o, koniec, wy, max) {
    const pl = plamy(o).map(p => ({ p, v: (p.x1 - p.x0) * (p.y1 - p.y0) })).filter(z => { const r = z.p.n / z.v; return r > 0.08 && r < 0.98; }).sort((a, b) => b.v - a.v).slice(0, 60), L = []; for (const { p } of pl) { if (p.r.length > 90000) continue; for (const l of naroznikiL(o, p)) L.push(l); if (Date.now() > koniec) return; }
    L.sort((a, b) => b.o - a.o); for (const l of L.slice(0, 60)) { if (Date.now() > koniec) return; const mx = (l.B[0] + l.C[0]) / 2, my = (l.B[1] + l.C[1]) / 2; if (wy.some(z => Math.hypot(z.x * o.k - mx, z.y * o.k - my) < z.pol * o.k * 0.7)) continue; const r = dmZL(o, l, koniec); if (r) { r.x /= o.k; r.y /= o.k; r.pol /= o.k; wy.push(r); if (wy.length >= max) return; } }
  }

  function PakerKody2D(g, w, h, o) {
    o = o || {}; const f = o.formaty || ['DATA_MATRIX'], koniec = Date.now() + (o.limit || 1500), max = o.jeden ? 1 : 12, wy = []; if (!(w > 10 && h > 10) || g.length < w * h) return wy;
    const obrazy = [{ g, w, h, k: 1 }]; while (Math.min(obrazy[0].w, obrazy[0].h) > 260 && Math.max(obrazy[0].w, obrazy[0].h) > 500 && obrazy.length < 3) { const a = obrazy[0], W = a.w >> 1, H = a.h >> 1, n = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = 2 * y * a.w + 2 * x; n[y * W + x] = a.g[i] + a.g[i + 1] + a.g[i + a.w] + a.g[i + a.w + 1] + 2 >> 2; } obrazy.unshift({ g: n, w: W, h: H, k: a.k / 2 }); }
    for (const odwroc of [false, true]) for (const ob of obrazy) for (const dz of [10, 30, 70]) { if (Date.now() > koniec || odwroc && wy.length) return wynik(); const m = mapa(ob.g, ob.w, ob.h, Math.max(6, Math.round(Math.max(ob.w, ob.h) / dz)), odwroc); m.k = ob.k; if (f.includes('DATA_MATRIX')) szukajDM(m, koniec, wy, max); if (wy.length && (o.jeden || o.dokladnie === false)) return wynik(); }
    return wynik();
    function wynik() { const s = new Set(); return wy.filter(z => !s.has(z.format + z.data) && s.add(z.format + z.data)).map(z => ({ data: z.data, format: z.format, x: Math.round(z.x), y: Math.round(z.y) })); }
  }
  PakerKody2D.DM = DM; PakerKody2D.czesci = { cialo, popraw, mapa, pole, rzut, punkt, zgodnosc, dostroj, naTekst, STRONY };
  return PakerKody2D;
})();
if (typeof module === 'object' && module.exports) module.exports = PakerKody2D;
else if (typeof self !== 'undefined') self.PakerKody2D = PakerKody2D;
