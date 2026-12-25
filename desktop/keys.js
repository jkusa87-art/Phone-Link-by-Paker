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
module.exports = { KEYS, lines };
