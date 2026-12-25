'use strict';
/* Zdarzenia z telefonu → polecenia dla PakerKeys.exe (jedna linia ASCII na polecenie). Wszystko spoza listy jest pomijane. */
const KEYS = { Enter: 0x0d, Backspace: 0x08, Tab: 0x09, Escape: 0x1b, Space: 0x20, Delete: 0x2e, Insert: 0x2d, Home: 0x24, End: 0x23, PageUp: 0x21, PageDown: 0x22, ArrowLeft: 0x25, ArrowUp: 0x26, ArrowRight: 0x27, ArrowDown: 0x28, Win: 0x5b, Ctrl: 0x11, Alt: 0x12, Shift: 0x10, F4: 0x73, F5: 0x74, F11: 0x7a, PrintScreen: 0x2c, VolumeMute: 0xad, VolumeDown: 0xae, VolumeUp: 0xaf, MediaNext: 0xb0, MediaPrev: 0xb1, MediaPlay: 0xb3 };
for (let i = 65; i < 91; i++) KEYS[String.fromCharCode(i)] = i;
const num = (v, m) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(-m, Math.min(m, n)) : 0; };
function press(names, rep = 1) { const v = names.map((n) => (Object.hasOwn(KEYS, n) ? KEYS[n] : 0)); if (!v.length || v.some((x) => !x) || v.length > 4) return []; const o = []; for (let i = 0; i < rep; i++) { v.forEach((k) => o.push('k ' + k + ' 1')); v.slice().reverse().forEach((k) => o.push('k ' + k + ' 0')); } return o; }
function lines(e) {
  switch (e.t) {
    case 'm': return ['m ' + num(e.x, 4000) + ' ' + num(e.y, 4000)];
    case 'w': return ['w ' + num(e.y, 2400) + ' ' + num(e.x || 0, 2400)];
    case 'b': return [0, 1, 2].includes(e.b) ? (e.d === undefined ? ['b ' + e.b + ' 1', 'b ' + e.b + ' 0'] : ['b ' + e.b + ' ' + (e.d ? 1 : 0)]) : [];
    case 'k': if (e.k === 'Lock') return ['l']; return press(String(e.k).split('+'), Math.max(1, Math.min(200, num(e.n || 1, 200))));
    case 'x': { const o = []; const s = String(e.s).slice(0, 8000).replace(/\r\n?/g, '\n'); for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (c === 10) o.push(...press(['Enter'])); else if (c === 9) o.push(...press(['Tab'])); else if (c >= 32) o.push('u ' + c); } return o; }
    default: return [];
  }
}
/** Dotyk na obrazie ekranu: x, y od 0 do 1 → piksele pokazywanego monitora r = {x, y, w, h}. */
function touch(e, r) {
  if (!r) return []; if (e.a === 'w') return lines({ t: 'w', x: e.x, y: e.y });
  const f = (v) => { const n = Number(v); return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0; }, at = 'a ' + Math.min(r.x + r.w - 1, Math.round(r.x + f(e.x) * r.w)) + ' ' + Math.min(r.y + r.h - 1, Math.round(r.y + f(e.y) * r.h));
  const o = { m: [at], d: [at, 'b 0 1'], u: [at, 'b 0 0'], c: [at, 'b 0 1', 'b 0 0'], r: [at, 'b 1 1', 'b 1 0'] }; return Object.hasOwn(o, e.a) ? o[e.a] : [];
}
/* ---- pad: b – przyciski XInput, l r – spusty 0..255, x y u v – gałki -32767..32767 (y w górę dodatnie) ---- */
const PAD0 = { b: 0, l: 0, r: 0, x: 0, y: 0, u: 0, v: 0 };
const pad = (e) => ({ b: num(e.b, 65535) & 0xf3ff, l: Math.max(0, num(e.l || 0, 255)), r: Math.max(0, num(e.r || 0, 255)), x: num(e.x || 0, 32767), y: num(e.y || 0, 32767), u: num(e.u || 0, 32767), v: num(e.v || 0, 32767) });
const padLine = (p) => ['g', p.b, p.l, p.r, p.x, p.y, p.u, p.v].join(' ');
/** Pad udający klawiaturę: krzyżak = strzałki, lewa gałka = WSAD, A = spacja, B = Esc, X = Ctrl, Y = Shift, LB/RB = Q/E, Start = Enter, Back = Tab. */
const PADKEYS = [[1, 'ArrowUp'], [2, 'ArrowDown'], [4, 'ArrowLeft'], [8, 'ArrowRight'], [0x10, 'Enter'], [0x20, 'Tab'], [0x100, 'Q'], [0x200, 'E'], [0x1000, 'Space'], [0x2000, 'Escape'], [0x4000, 'Ctrl'], [0x8000, 'Shift'], [0x40, 'C'], [0x80, 'V']];
function padHeld(p) { const s = new Set(); for (const [m, k] of PADKEYS) if (p.b & m) s.add(k); if (p.y > 14000) s.add('W'); if (p.y < -14000) s.add('S'); if (p.x < -14000) s.add('A'); if (p.x > 14000) s.add('D'); return s; }
function padKeys(was, now) { const a = padHeld(was), b = padHeld(now), o = []; for (const k of a) if (!b.has(k)) o.push('k ' + KEYS[k] + ' 0'); for (const k of b) if (!a.has(k)) o.push('k ' + KEYS[k] + ' 1'); if ((was.r > 60) !== (now.r > 60)) o.push('b 0 ' + (now.r > 60 ? 1 : 0)); if ((was.l > 60) !== (now.l > 60)) o.push('b 1 ' + (now.l > 60 ? 1 : 0)); return o; }
module.exports = { KEYS, lines, touch, pad, padLine, padKeys, PAD0 };
