/* Odczyt kodów kreskowych by Paker: napisany od zera według norm ISO/IEC 15417 (Code 128), 16388 (Code 39), 15420 (EAN/UPC), 16390 (ITF),
   opisów Code 93 i Codabar (pakersoft.com).
   Użycie: PakerKody(rgba, szer, wys, { formaty: ['CODE_128', …], dokladnie: true, limit: 2000 }) -> [{ data: 'tekst', format: 'CODE_128', x, y }], najpewniejsze pierwsze.
   Czyta wiele kodów z jednego zdjęcia, także obrócone, nieostre i nierówno oświetlone. */
var PakerKody = (function () {
  'use strict';
  const wszystkie = ['CODE_128', 'CODE_39', 'CODE_93', 'EAN_13', 'EAN_8', 'UPC_A', 'UPC_E', 'ITF', 'CODABAR'];
  const cyfry = s => s.split(' ').map(w => Array.from(w, Number));
  const C128 = cyfry('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232');
  const C93 = cyfry('131112 111213 111312 111411 121113 121212 121311 111114 131211 141111 211113 211212 211311 221112 221211 231111 112113 112212 112311 122112 132111 111123 111222 111321 121122 131121 212112 212211 211122 211221 221121 222111 112122 112221 122121 123111 121131 311112 311211 321111 112131 113121 211131 121221 312111 311121 122211 111141');
  const Z93 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%abcd*';
  const EL = cyfry('3211 2221 2122 1411 1132 1231 1114 1312 1213 3112'), EG = EL.map(w => w.slice().reverse()), ELG = EL.concat(EG);
  const PAR13 = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'], PARE = ['GGGLLL', 'GGLGLL', 'GGLLGL', 'GGLLLG', 'GLGGLL', 'GLLGGL', 'GLLLGG', 'GLGLGL', 'GLGLLG', 'GLLGLG'];
  const Z25 = { 6: 0, 17: 1, 9: 2, 24: 3, 5: 4, 20: 5, 12: 6, 3: 7, 18: 8, 10: 9 }; // dwa szerokie z pięciu
  const Z39 = { 4: '1234567890', 2: 'ABCDEFGHIJ', 1: 'KLMNOPQRST', 8: 'UVWXYZ-. *' }, Z39S = { 14: '$', 13: '/', 11: '+', 7: '%' };
  const ZCB = { 3: '0', 6: '1', 9: '2', 96: '3', 18: '4', 66: '5', 33: '6', 36: '7', 48: '8', 72: '9', 12: '-', 24: '$', 69: ':', 81: '/', 84: '.', 21: '+', 26: 'A', 41: 'B', 11: 'C', 14: 'D' };

  /* ---- linia obrazu -> szerokości kolejnych pól; parzyste jasne, nieparzyste ciemne ---- */
  function pola(p, n, czulosc, sposob) {
    const BL = 32, ile = Math.ceil(n / BL), mi = new Float32Array(ile).fill(255), ma = new Float32Array(ile), szczyty = [];
    for (let i = 0; i < n; i++) { const b = i / BL | 0; if (p[i] < mi[b]) mi[b] = p[i]; if (p[i] > ma[b]) ma[b] = p[i]; }
    if (sposob === 2) return naProgu(p, n, mi, ma, ile, czulosc);
    const prog = b => { let a = 255, c = 0; for (let j = Math.max(0, b - 2); j <= Math.min(ile - 1, b + 2); j++) { if (mi[j] < a) a = mi[j]; if (ma[j] > c) c = ma[j]; } return Math.max(7, (c - a) * czulosc); };
    let kier = 0, naj = 0, t = prog(0), bt = 0;
    let lo = 0, hi = 0; // najciemniejszy i najjaśniejszy punkt, dopóki nie wiadomo, od czego się zaczyna
    for (let i = 1; i < n; i++) {
      const b = i / BL | 0; if (b !== bt) { bt = b; t = prog(b); }
      if (!kier) { if (p[i] < p[lo]) lo = i; if (p[i] > p[hi]) hi = i; if (p[i] > p[lo] + t) { szczyty.push(lo); kier = 1; naj = i; } else if (p[i] < p[hi] - t) { szczyty.push(hi); kier = -1; naj = i; } continue; }
      if ((p[i] - p[naj]) * kier > 0) naj = i; else if ((p[naj] - p[i]) * kier > t) { szczyty.push(naj); kier = -kier; naj = i; }
    }
    if (!kier) return null; szczyty.push(naj);
    const ciemnePierwsze = p[szczyty[0]] < p[szczyty[1]], k = [0]; if (ciemnePierwsze) k.push(0);
    for (let j = 0; j + 1 < szczyty.length; j++) {
      const a = szczyty[j], c = szczyty[j + 1]; let e;
      if (sposob) { let g = 0, w = a; for (let i = a; i < c; i++) { const d = Math.abs(p[i + 1] - p[i]); if (d > g) { g = d; w = i; } } const l = w > a ? Math.abs(p[w] - p[w - 1]) : 0, r = w + 2 <= c ? Math.abs(p[w + 2] - p[w + 1]) : 0, m = l - 2 * g + r; e = w + 0.5 + (m < 0 ? 0.5 * (l - r) / m : 0); }
      else { const s = (p[a] + p[c]) / 2; let i = a; while (i < c - 1 && (p[i + 1] - s) * (p[a] - s) > 0) i++; const d = p[i] - p[i + 1]; e = i + (d ? (p[i] - s) / d : 0.5); }
      k.push(Math.max(e, k[k.length - 1]));
    }
    k.push(n); const w = new Float32Array(k.length - 1 + (k.length % 2)); for (let j = 0; j + 1 < k.length; j++) w[j] = k[j + 1] - k[j]; // zawsze kończy się polem jasnym
    return w;
  }

  function naProgu(p, n, mi, ma, ile, polozenie) { // zwykły próg między najciemniejszym a najjaśniejszym miejscem okolicy
    const t = new Float32Array(ile); for (let b = 0; b < ile; b++) { let a = 255, c = 0; for (let j = Math.max(0, b - 3); j <= Math.min(ile - 1, b + 3); j++) { a = Math.min(a, mi[j]); c = Math.max(c, ma[j]); } t[b] = c - a < 14 ? a - 1 : a + (c - a) * polozenie; }
    const k = [0]; let ciemne = false; for (let i = 0; i < n; i++) { const q = t[i / 32 | 0]; if (p[i] < q === ciemne) continue; const d = i ? p[i - 1] - p[i] : 0; k.push(Math.max(k[k.length - 1], i && d ? i - 1 + Math.max(0, Math.min(1, (p[i - 1] - q) / d)) : i)); ciemne = !ciemne; }
    if (k.length < 20) return null; k.push(n); const w = new Float32Array(k.length - 1 + (k.length % 2)); for (let j = 0; j + 1 < k.length; j++) w[j] = k[j + 1] - k[j]; return w;
  }

  /* ---- dopasowanie znaku o stałej liczbie modułów; farba rozlana albo prześwietlona przesuwa wszystkie krawędzie tak samo ---- */
  const wyn = { k: -1, e: 9 };
  function znak(w, i, wzory, mod, ciemnyPierwszy, max) {
    const n = wzory[0].length; let s = 0; for (let j = 0; j < n; j++) s += w[i + j]; const u = s / mod; let naj = 9, drugi = 9, k = -1;
    for (let z = 0; z < wzory.length; z++) {
      const q = wzory[z]; let d = 0; for (let j = 0; j < n; j++) { const r = w[i + j] / u - q[j]; d += (j & 1) === 0 ? r : -r; } d /= n;
      if (d > 0.6 || d < -0.6) continue; let e = 0; for (let j = 0; j < n; j++) { const r = w[i + j] / u - q[j] - ((j & 1) === 0 ? d : -d); e += r * r; }
      e = e / n + d * d * 0.35; if (e < naj) { drugi = naj; naj = e; k = z; } else if (e < drugi) drugi = e;
    }
    wyn.e = naj; wyn.k = naj < max && naj < drugi * 0.9 ? k : -1; wyn.u = u; return wyn.k;
  }
  const brzeg = (w, i, min) => i <= 0 || i >= w.length - 1 || w[i] >= min; // jasny margines; na krawędzi zdjęcia nie da się go zmierzyć
  // Sposoby szukania krawędzi: jaką część miejscowego kontrastu musi mieć kreska, czy liczyć największą stromość, jak mocno wyostrzyć
  const SZYBKO = [[0.22, 0, 0], [0.16, 0, 1], [0.35, 2, 1], [0.5, 2, 2], [0.65, 2, 1]], DOKLADNIE = [[0.22, 0, 0], [0.16, 0, 1], [0.16, 0, 3], [0.35, 2, 1], [0.5, 2, 2], [0.65, 2, 1]]; let ostre = new Float32Array(0);
  function ostrzej(p, n, r) { // nieostre zdjęcie: wąskie kreski zlewają się z sąsiednimi
    if (ostre.length < n) ostre = new Float32Array(n); for (let i = 0; i < n; i++) { const a = p[i < r ? 0 : i - r], b = p[i + r < n ? i + r : n - 1]; ostre[i] = p[i] + 1.2 * (p[i] - (a + b) / 2); } return ostre;
  }
  const suma = (w, i, n) => { let s = 0; for (let j = 0; j < n; j++) s += w[i + j]; return s; };
  const MAX = 0.11;

  function code128(w, i) {
    if (i + 25 > w.length) return null; let z = znak(w, i, C128, 11, 1, MAX); if (z < 103 || z > 105 || !brzeg(w, i - 1, wyn.u * 4)) return null;
    const c = [z]; let u = wyn.u, p = i + 6, zle = wyn.e;
    for (;;) {
      if (p + 7 > w.length) return null; const s = suma(w, p, 6) / 11;
      if (s > u * 1.35 || s < u * 0.74) return null; u = (u + s) / 2;
      // znak końca: 2331112, w środku wygląda jak każdy inny
      if (p + 7 <= w.length) { const t = suma(w, p, 7) / 13; if (Math.abs(t - u) < u * 0.25 && Math.abs(w[p] + w[p + 1] - 5 * t) < t * 0.9 && Math.abs(w[p + 1] + w[p + 2] - 6 * t) < t * 0.9 && Math.abs(w[p + 2] + w[p + 3] - 4 * t) < t * 0.9 && Math.abs(w[p + 3] + w[p + 4] - 2 * t) < t * 0.9 && Math.abs(w[p + 4] + w[p + 5] - 2 * t) < t * 0.9 && Math.abs(w[p + 5] + w[p + 6] - 3 * t) < t * 0.9 && brzeg(w, p + 7, t * 3.5)) break; }
      z = znak(w, p, C128, 11, 1, MAX * 1.6); if (z < 0 || z > 102) return null; zle += wyn.e; c.push(z); p += 6; if (c.length > 90) return null;
    }
    if (c.length < 3) return null; let sp = c[0]; for (let j = 1; j < c.length - 1; j++) sp += j * c[j]; if (sp % 103 !== c[c.length - 1]) return null;
    let set = c[0] - 103, przes = false, gora = false, goraRaz = false, s = '';
    for (let j = 1; j < c.length - 1; j++) {
      const v = c[j]; let t = set; if (przes) { t = 1 - set; przes = false; }
      if (t === 2) { if (v < 100) s += (v < 10 ? '0' : '') + v; else if (v === 100) set = 1; else if (v === 101) set = 0; continue; }
      if (v < 96) { let k = t === 0 && v >= 64 ? v - 64 : v + 32; if (gora !== goraRaz) k += 128; goraRaz = false; s += String.fromCharCode(k); }
      else if (v === 98) przes = true; else if (v === 99) set = 2; else if (v === (t ? 101 : 100)) set = t ? 0 : 1; else if (v === (t ? 100 : 101)) { if (goraRaz) { gora = !gora; goraRaz = false; } else goraRaz = true; }
    }
    return s ? { data: s, format: 'CODE_128', koniec: p + 7, pewnosc: c.length > 5 ? 2 : 1, zle: zle / c.length } : null;
  }

  function code93(w, i) {
    if (i + 30 > w.length || znak(w, i, C93, 9, 1, MAX) !== 47 || !brzeg(w, i - 1, wyn.u * 4)) return null;
    let p = i + 6, u = wyn.u, zle = 0; const c = [];
    for (;;) { if (p + 7 > w.length) return null; const s = suma(w, p, 6) / 9; if (s > u * 1.35 || s < u * 0.74) return null; u = (u + s) / 2; const z = znak(w, p, C93, 9, 1, MAX * 1.5); if (z < 0) return null; zle += wyn.e; p += 6; if (z === 47) break; c.push(z); if (c.length > 90) return null; }
    if (c.length < 3 || w[p] > u * 1.8 || !brzeg(w, p + 1, u * 3)) return null; // za końcem jest jeszcze jedna wąska kreska
    for (const [max, ile] of [[20, 2], [15, 1]]) { let s = 0; const n = c.length - ile; for (let j = 0; j < n; j++) s += c[j] * ((n - 1 - j) % max + 1); if (s % 47 !== c[n]) return null; }
    const t = pelny(c.slice(0, -2).map(z => Z93[z]).join(''), 'abcd'); return t ? { data: t, format: 'CODE_93', koniec: p + 1, pewnosc: 2, zle: zle / c.length } : null;
  }
  function pelny(s, zn) { // zapis pełnego ASCII: ($) (%) (/) (+) i litera
    let o = ''; for (let j = 0; j < s.length; j++) {
      const t = zn.indexOf(s[j]); if (t < 0) { o += s[j]; continue; } const c = (s.charCodeAt(++j) || 0) - 64; let k = -1;
      if (c < 1 || c > 26) return null; if (t === 0) k = c; else if (t === 3) k = 96 + c; else if (t === 2) k = c <= 15 ? 32 + c : c === 26 ? 58 : -1; else k = c <= 5 ? 26 + c : c <= 10 ? 53 + c : c <= 15 ? 80 + c : c <= 20 ? 107 + c : c === 21 ? 0 : c === 22 ? 64 : c === 23 ? 96 : 127;
      if (k < 0) return null; o += String.fromCharCode(k);
    } return o;
  }

  // Które pola są szerokie: ile największych, pod warunkiem wyraźnej różnicy; wynik to maska, a -1 = nie wiadomo
  function szerokie(w, i, n, krok, ile) {
    let m = 0, min = 1e9, max = 0; for (let t = 0; t < ile; t++) { let b = -1; for (let j = 0; j < n; j++) if (!(m >> (n - 1 - j) & 1) && (b < 0 || w[i + j * krok] > w[i + b * krok])) b = j; m |= 1 << (n - 1 - b); min = Math.min(min, w[i + b * krok]); }
    for (let j = 0; j < n; j++) if (!(m >> (n - 1 - j) & 1)) max = Math.max(max, w[i + j * krok]); return min > max * 1.35 ? m : -1;
  }
  function rozrzut(w, i, n, krok, m) { let a = 1e9, b = 0, c = 1e9, d = 0; for (let j = 0; j < n; j++) { const v = w[i + j * krok]; if (m >> (n - 1 - j) & 1) { c = Math.min(c, v); d = Math.max(d, v); } else { a = Math.min(a, v); b = Math.max(b, v); } } return b > a * 2.2 + 1.5 || d > c * 1.7 + 1.5; }
  function znak39(w, p) {
    const b = szerokie(w, p, 5, 2, 2), s = szerokie(w, p + 1, 4, 2, 1);
    if (b >= 0 && s >= 0) { if (rozrzut(w, p, 5, 2, b) || rozrzut(w, p + 1, 4, 2, s)) return ''; const g = Z39[s], k = Z25[b]; return g && k !== undefined ? g[(k + 9) % 10] : ''; }
    const s3 = szerokie(w, p + 1, 4, 2, 3); if (s3 < 0) return ''; let a = 1e9, c = 0; for (let j = 0; j < 9; j += 2) { a = Math.min(a, w[p + j]); c = Math.max(c, w[p + j]); } return c < a * 2 + 1 ? Z39S[s3] || '' : '';
  }
  function code39(w, i) {
    if (i + 29 > w.length || znak39(w, i) !== '*') return null; const r = suma(w, i, 9); if (!brzeg(w, i - 1, r * 0.3)) return null;
    let p = i, s = '', u = r; for (;;) { const o = w[p + 9]; p += 10; if (p + 9 > w.length || o > u * 0.35) return null; const t = suma(w, p, 9); if (t > u * 1.3 || t < u * 0.77) return null; u = (u + t) / 2; const z = znak39(w, p); if (!z) return null; if (z === '*') break; s += z; if (s.length > 80) return null; }
    return s && brzeg(w, p + 9, u * 0.3) ? { data: s, format: 'CODE_39', koniec: p + 9, pewnosc: s.length > 3 ? 1 : 0.7, zle: 0.05 } : null;
  }
  function codabar(w, i) {
    const zn = p => { for (const [b, s] of [[1, 1], [0, 2], [3, 0], [1, 2]]) { const mb = b ? szerokie(w, p, 4, 2, b) : rowne(w, p, 4, 2) ? 0 : -1, ms = s ? szerokie(w, p + 1, 3, 2, s) : rowne(w, p + 1, 3, 2) ? 0 : -1; if (mb < 0 || ms < 0) continue; let m = 0; for (let j = 0; j < 4; j++) { m |= (mb >> (3 - j) & 1) << (6 - 2 * j); if (j < 3) m |= (ms >> (2 - j) & 1) << (5 - 2 * j); } if (ZCB[m]) return ZCB[m]; } return ''; };
    if (i + 23 > w.length || !/[A-D]/.test(zn(i))) return null; const r = suma(w, i, 7); if (!brzeg(w, i - 1, r * 0.45)) return null;
    let p = i, s = '', u = r; for (;;) { const o = w[p + 7]; p += 8; if (p + 7 > w.length || o > u * 0.4) return null; const t = suma(w, p, 7); if (t > u * 1.45 || t < u * 0.65) return null; const z = zn(p); if (!z) return null; if (/[A-D]/.test(z)) break; s += z; if (s.length > 80) return null; }
    return s.length > 1 && brzeg(w, p + 7, u * 0.45) ? { data: s, format: 'CODABAR', koniec: p + 7, pewnosc: s.length > 4 ? 0.7 : 0.4, zle: 0.08 } : null;
  }
  const rowne = (w, i, n, k) => { let a = 1e9, b = 0; for (let j = 0; j < n; j++) { a = Math.min(a, w[i + j * k]); b = Math.max(b, w[i + j * k]); } return b < a * 1.7 + 0.5; };
  function itf(w, i) {
    if (i + 4 + 30 + 3 > w.length) return null; const u = suma(w, i, 4) / 4; for (let j = 0; j < 4; j++) if (w[i + j] > u * 1.7 || w[i + j] < u * 0.4) return null; if (!brzeg(w, i - 1, u * 7)) return null;
    let p = i + 4, s = '', par = 0, zle = 0;
    for (;;) {
      if (s.length >= 6 && p + 3 < w.length && w[p] > w[p + 2] * 1.5 && w[p] > w[p + 1] * 1.4 && w[p + 1] < u * 1.8 && w[p + 2] < u * 1.8 && brzeg(w, p + 3, u * 7)) break;
      if (p + 10 > w.length) return null; const t = suma(w, p, 10); if (par && (t > par * 1.25 || t < par * 0.8)) return null; par = par ? (par + t) / 2 : t;
      const a = szerokie(w, p, 5, 2, 2), b = szerokie(w, p + 1, 5, 2, 2); if (a < 0 || b < 0 || rozrzut(w, p, 5, 2, a) || rozrzut(w, p + 1, 5, 2, b) || Z25[a] === undefined || Z25[b] === undefined) return null; s += Z25[a] + '' + Z25[b]; p += 10; if (s.length > 80) return null;
    }
    if (par < u * 10 * 1.15 || par > u * 21) return null; let k = 0; for (let j = s.length - 2, m = 3; j >= 0; j--, m = 4 - m) k += +s[j] * m; zle = (10 - k % 10) % 10 === +s[s.length - 1];
    return { data: s, format: 'ITF', koniec: p + 3, pewnosc: zle && s.length === 14 ? 1 : s.length > 8 ? 0.7 : 0.5, zle: 0.08 };
  }

  const kontrola = s => { let k = 0; for (let j = s.length - 2, m = 3; j >= 0; j--, m = 4 - m) k += +s[j] * m; return (10 - k % 10) % 10 === +s[s.length - 1]; };
  function straz(w, i, n, u) { for (let j = 0; j < n; j++) if (Math.abs(w[i + j] - u) > u * 0.75) return false; for (let j = 0; j + 1 < n; j++) if (Math.abs(w[i + j] + w[i + j + 1] - 2 * u) > u * 0.75) return false; return true; }
  function ean(w, i, f) {
    if (i + 24 > w.length) return null; let u = suma(w, i, 3) / 3; if (!brzeg(w, i - 1, u * 3) || !straz(w, i, 3, u)) return null;
    let d = '', par = '', p = i + 3, zle = 0; const cyfra = (wz, max) => { const s = suma(w, p, 4) / 7; if (s > u * 1.45 || s < u * 0.69) return -1; const k = znak(w, p, wz, 7, 0, max); if (k >= 0) { u = (u * 2 + s) / 3; zle += wyn.e; p += 4; } return k; };
    const lewe = []; for (let j = 0; j < 6; j++) { const k = cyfra(ELG, 0.14); if (k < 0) break; lewe.push(k); }
    if (lewe.length === 6 && i + 59 < w.length + 1 && (f.EAN_13 || f.UPC_A) && straz(w, p, 5, suma(w, p, 5) / 5) && Math.abs(suma(w, p, 5) / 5 - u) < u * 0.4) {
      const q = p; p += 5; const pr = []; for (let j = 0; j < 6; j++) { const k = cyfra(EL, 0.14); if (k < 0) break; pr.push(k); }
      if (pr.length === 6 && p + 3 < w.length + 1 && straz(w, p, 3, u) && brzeg(w, p + 3, u * 2.5)) { par = lewe.map(k => (k > 9 ? 'G' : 'L')).join(''); const x = PAR13.indexOf(par); if (x >= 0) { d = x + lewe.map(k => k % 10).join('') + pr.join(''); if (kontrola(d)) return x === 0 && f.UPC_A ? { data: d.slice(1), format: 'UPC_A', koniec: p + 3, pewnosc: 1.5, zle: zle / 12 } : f.EAN_13 ? { data: d, format: 'EAN_13', koniec: p + 3, pewnosc: 1.5, zle: zle / 12 } : null; } }
      p = q;
    }
    if (f.EAN_8 && lewe.length >= 4 && lewe.slice(0, 4).every(k => k < 10)) {
      p = i + 3 + 16; u = suma(w, i, 3 + 16) / 31; zle = 0; const s5 = suma(w, p, 5) / 5; if (p + 5 + 16 + 3 < w.length + 1 && straz(w, p, 5, s5) && Math.abs(s5 - u) < u * 0.4) { p += 5; const pr = []; for (let j = 0; j < 4; j++) { const k = cyfra(EL, 0.12); if (k < 0) break; pr.push(k); } if (pr.length === 4 && straz(w, p, 3, u) && brzeg(w, p + 3, u * 4) && brzeg(w, i - 1, u * 4)) { d = lewe.slice(0, 4).join('') + pr.join(''); if (kontrola(d)) return { data: d, format: 'EAN_8', koniec: p + 3, pewnosc: 0.8, zle: zle / 4 }; } }
    }
    if (f.UPC_E && lewe.length === 6) { // koniec: 010101
      p = i + 27; const s6 = suma(w, p, 6) / 6; if (p + 6 < w.length && straz(w, p, 6, s6) && Math.abs(s6 - u) < u * 0.4 && brzeg(w, p + 6, u * 4) && brzeg(w, i - 1, u * 4)) {
        par = lewe.map(k => (k > 9 ? 'G' : 'L')).join(''); let n = 0, k = PARE.indexOf(par); if (k < 0) { n = 1; k = PARE.indexOf(par.replace(/./g, z => (z === 'G' ? 'L' : 'G'))); } if (k < 0) return null;
        const e = lewe.map(z => z % 10), o = e[5]; const pelne = n + (o < 3 ? `${e[0]}${e[1]}${o}0000${e[2]}${e[3]}${e[4]}` : o === 3 ? `${e[0]}${e[1]}${e[2]}00000${e[3]}${e[4]}` : o === 4 ? `${e[0]}${e[1]}${e[2]}${e[3]}00000${e[4]}` : `${e[0]}${e[1]}${e[2]}${e[3]}${e[4]}0000${o}`) + k;
        if (kontrola(pelne)) return { data: n + e.join('') + k, format: 'UPC_E', koniec: p + 6, pewnosc: 0.6, zle: zle / 6 };
      }
    }
    return null;
  }

  function odczytaj(w, f) {
    const wy = [];
    for (let i = 1; i < w.length - 20; i += 2) {
      if (i > 1 && w[i - 1] < w[i] * 1.1) continue; let r = null; // przed kodem jest jasny margines
      if (f.CODE_128) r = code128(w, i); if (!r && f.ean) r = ean(w, i, f); if (!r && f.CODE_39) r = code39(w, i); if (!r && f.CODE_93) r = code93(w, i); if (!r && f.ITF) r = itf(w, i); if (!r && f.CODABAR) r = codabar(w, i);
      if (r) { r.od = i; wy.push(r); i = r.koniec - (r.koniec % 2 ? 0 : 1); }
    }
    return wy;
  }

  function naSzary(d, w, h) { const g = new Uint8Array(w * h); for (let k = 0, j = 0; k < g.length; k++, j += 4) { const a = d[j + 3]; g[k] = a === 255 ? d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29 >> 8 : (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29 >> 8) * a / 255 + 255 - a; } return g; }
  function polowa(g, w, h) { const W = w >> 1, H = h >> 1, o = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = 2 * y * w + 2 * x; o[y * W + x] = g[a] + g[a + 1] + g[a + w] + g[a + w + 1] + 2 >> 2; } return { g: o, w: W, h: H }; }

  function PakerKody(d, w, h, o) {
    o = o || {}; if (!(w > 20 && h > 2) || d.length < w * h) return [];
    const f = {}; (o.formaty || wszystkie).forEach(x => { f[x] = true; }); f.ean = f.EAN_13 || f.EAN_8 || f.UPC_A || f.UPC_E; if (!Object.keys(f).some(x => wszystkie.includes(x))) return [];
    const g0 = d.length >= w * h * 4 ? naSzary(d, w, h) : d, koniec = Date.now() + (o.limit || 2500), glosy = new Map(), bufor = new Float32Array(Math.ceil(Math.sqrt(w * w + h * h)) + 4);
    const gotowe = z => z.glosy >= 2;
    function linia(ob, x0, y0, dx, dy, n, gr) { // n próbek co 1 piksel; gr: ile sąsiednich linii uśredniamy
      const { g, w: W, h: H } = ob, p = bufor, prosto = dy === 0 || dx === 0;
      if (prosto) { const k = dy === 0 ? 1 : W, s = dy === 0 ? W : 1, max = dy === 0 ? H : W, q = dy === 0 ? y0 : x0, a = Math.max(0, q - gr), b = Math.min(max - 1, q + gr), ile = b - a + 1; for (let i = 0; i < n; i++) { let v = 0; for (let t = a; t <= b; t++) v += g[t * s + i * k]; p[i] = v / ile; } }
      else for (let i = 0; i < n; i++) { let v = 0; for (let t = -gr; t <= gr; t++) { const X = Math.max(0, Math.min(W - 1.001, x0 + dx * i - dy * t)), Y = Math.max(0, Math.min(H - 1.001, y0 + dy * i + dx * t)), a = X | 0, b = Y | 0, fx = X - a, fy = Y - b, j = b * W + a; v += (g[j] * (1 - fx) + (a + 1 < W ? g[j + 1] : g[j]) * fx) * (1 - fy) + (b + 1 < H ? g[j + W] * (1 - fx) + (a + 1 < W ? g[j + W + 1] : g[j + W]) * fx : g[j]) * fy; } p[i] = v / (2 * gr + 1); }
      const juz = new Set();
      for (const [cz, sp, os] of o.dokladnie === false ? SZYBKO : DOKLADNIE) {
        const r = pola(os ? ostrzej(p, n, os) : p, n, cz, sp); if (!r || r.length < 20) continue;
        for (let kier = 0; kier < 2; kier++) {
          if (kier) r.reverse();
          for (const z of odczytaj(r, f)) {
            const key = z.format + '|' + z.data; if (juz.has(key)) continue; juz.add(key); let s = 0; for (let j = 0; j < z.od; j++) s += r[j]; let e = s; for (let j = z.od; j < z.koniec && j < r.length; j++) e += r[j]; let sr = (s + e) / 2; if (kier) sr = n - sr;
            const k = ob.w / w, v = glosy.get(key) || { data: z.data, format: z.format, glosy: 0, x: Math.round((x0 + dx * sr) / k), y: Math.round((y0 + dy * sr) / k), pol: (e - s) / 2 / k, dx, dy }; v.glosy += z.pewnosc * (z.zle > 0.1 ? 0.6 : 1); glosy.set(key, v);
          }
        }
      }
    }
    const pelna = { g: g0, w, h }, obrazy = [pelna]; if (o.dokladnie !== false && Math.min(w, h) >= 300) { const m = polowa(g0, w, h); obrazy.push(m); if (Math.min(w, h) >= 1200) obrazy.push(polowa(m.g, m.w, m.h)); }
    const koniecCzasu = () => Date.now() > koniec; let jest = () => [...glosy.values()].some(gotowe);
    for (const ob of obrazy) { // od środka na zewnątrz: poziomo i pionowo
      const krok = Math.max(1, Math.round(Math.min(ob.w, ob.h) / (o.dokladnie === false ? 45 : 70)));
      for (const pion of [0, 1]) { const ile = pion ? ob.w : ob.h, sr = ile >> 1; for (let t = 0; t * krok <= sr; t++) for (const q of t ? [sr - t * krok, sr + t * krok] : [sr]) { if (q < 0 || q >= ile) continue; if (pion) linia(ob, q, 0, 0, 1, ob.h, 1); else linia(ob, 0, q, 1, 0, ob.w, 1); if (koniecCzasu() || o.jeden && jest()) return wynik(); } }
    }
    if (!jest() && o.dokladnie !== false) { // kod przekrzywiony: linie pod kątem przez cały obraz
      const ob = obrazy[Math.min(w, h) >= 1000 ? 1 : 0], R = Math.sqrt(ob.w * ob.w + ob.h * ob.h) / 2, krok = Math.max(2, Math.round(Math.min(ob.w, ob.h) / 30));
      for (const kat of [6, -6, 84, 96, 15, -15, 75, 105, 30, -30, 60, 120, 45, -45]) { const c = Math.cos(kat * Math.PI / 180), s = Math.sin(kat * Math.PI / 180); for (let t = -Math.floor(R / krok); t * krok < R; t++) {
        const mx = ob.w / 2 - s * t * krok, my = ob.h / 2 + c * t * krok; let a = -R, b = R; for (const [m, v, max] of [[mx, c, ob.w - 1], [my, s, ob.h - 1]]) if (Math.abs(v) > 1e-6) { const q = (0 - m) / v, r = (max - m) / v; a = Math.max(a, Math.min(q, r)); b = Math.min(b, Math.max(q, r)); }
        if (b - a < 40) continue; linia(ob, mx + c * a, my + s * a, c, s, Math.floor(b - a), 1); if (koniecCzasu()) return wynik(); } if (jest()) break; }
    }
    return wynik();
    function wynik() { const l = [...glosy.values()].sort((a, b) => b.glosy - a.glosy).filter(z => z.glosy > 1.5); return l.filter(z => !l.some(y => y !== z && y.glosy > z.glosy * 3 && Math.abs((y.x - z.x) * y.dx + (y.y - z.y) * y.dy) < y.pol && Math.abs((y.y - z.y) * y.dx - (y.x - z.x) * y.dy) < Math.min(w, h) / 12)).map(z => ({ data: z.data, format: z.format, x: z.x, y: z.y, glosy: z.glosy })); } // w tym samym miejscu zostaje pewniejszy
  }
  PakerKody.pola = pola; PakerKody.ostrzej = ostrzej; PakerKody.naSzary = naSzary; PakerKody.polowa = polowa;
  return PakerKody;
})();
if (typeof module === 'object' && module.exports) module.exports = PakerKody;
else if (typeof self !== 'undefined') self.PakerKody = PakerKody;
