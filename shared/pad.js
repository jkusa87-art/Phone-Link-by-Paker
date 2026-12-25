/* Telefon jako gładzik, klawiatura i pilot komputera. c: narzędzia z app.js (el, btn, T, ev). */
window.PakerPad = function (c) {
  'use strict';
  var el = c.el, T = c.T, ev = c.ev;
  function key(k, t, cls, n) { return el('button', { type: 'button', class: 'btn ' + (cls || ''), text: t, on: { click: function () { ev({ t: 'k', k: k, n: n }); } } }); }
  /* ---- gładzik: palec = ruch, stuknięcie = klik, dwa palce = przewijanie lub prawy klik, stuknięcie i przytrzymanie = przeciąganie ---- */
  function pad() {
    var pts = new Map(), moved = 0, max = 0, t0 = 0, lastTap = 0, drag = false, sx = 0, sy = 0, wx = 0, wy = 0;
    var area = el('div', { class: 'pad', role: 'application', 'aria-label': T('Gładzik') }, el('p', { class: 'note', text: T('Jeden palec: ruch i klik. Dwa palce: przewijanie i prawy klik. Stuknij i przytrzymaj, żeby przeciągać.') }));
    area.addEventListener('pointerdown', function (e) {
      try { area.setPointerCapture(e.pointerId); } catch (x) { /* dotyk zakończony */ } e.preventDefault(); if (!pts.size) { moved = 0; max = 0; t0 = e.timeStamp; if (e.timeStamp - lastTap < 280) { drag = true; ev({ t: 'b', b: 0, d: 1 }); } }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); max = Math.max(max, pts.size);
    });
    area.addEventListener('pointermove', function (e) {
      var p = pts.get(e.pointerId); if (!p) return; var dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
      if (pts.size === 1 && max === 1) { if (moved < 4) return; var v = Math.hypot(dx, dy), g = 1.3 + Math.min(2.4, v / 9); sx += dx * g; sy += dy * g; var x = Math.trunc(sx), y = Math.trunc(sy); sx -= x; sy -= y; if (x || y) ev({ t: 'm', x: x, y: y }); }
      else if (pts.size >= 2) { wy += dy * 2.4; wx -= dx * 2.4; var a = Math.trunc(wy / 20) * 20, b = Math.trunc(wx / 20) * 20; if (Math.abs(wx) > Math.abs(wy)) a = 0; else b = 0; if (a || b) { wy -= a; wx -= b; ev({ t: 'w', y: a, x: b }); } }
    });
    function up(e) {
      if (!pts.delete(e.pointerId) || pts.size) return; var tap = e.type === 'pointerup' && moved < 12 && e.timeStamp - t0 < 260;
      if (drag) { drag = false; ev({ t: 'b', b: 0, d: 0 }); if (tap) { lastTap = 0; } return; }
      if (tap) { if (max === 1) { ev({ t: 'b', b: 0 }); lastTap = e.timeStamp; } else if (max === 2) ev({ t: 'b', b: 1 }); else if (max === 3) ev({ t: 'b', b: 2 }); }
    }
    area.addEventListener('pointerup', up); area.addEventListener('pointercancel', up);
    function mouse(b, t) { var e = el('button', { type: 'button', class: 'btn', text: t }); var d = false, on = function (x) { x.preventDefault(); if (!d) { d = true; ev({ t: 'b', b: b, d: 1 }); } }, off = function () { if (d) { d = false; ev({ t: 'b', b: b, d: 0 }); } }; e.addEventListener('pointerdown', on); e.addEventListener('pointerup', off); e.addEventListener('pointercancel', off); e.addEventListener('pointerleave', off); e.addEventListener('click', function (x) { if (x.detail === 0) ev({ t: 'b', b: b }); }); return e; }
    return el('div', { class: 'ctl' }, area, el('div', { class: 'mb' }, mouse(0, T('Lewy')), mouse(1, T('Prawy'))));
  }
  /* ---- klawiatura: klawiatura telefonu pisze na komputerze; poprawki autokorekty też tam trafiają ---- */
  function keys() {
    var was = ''; var f = el('textarea', { class: 'typing', rows: 2, placeholder: T('Dotknij i pisz. Tekst pojawia się na komputerze.'), 'aria-label': T('Pisanie na komputerze'), autocapitalize: 'off', autocomplete: 'off', spellcheck: 'false' });
    f.addEventListener('input', function () {
      var a = Array.from(was), b = Array.from(f.value), i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
      if (a.length > i) ev({ t: 'k', k: 'Backspace', n: a.length - i }); if (b.length > i) ev({ t: 'x', s: b.slice(i).join('') }); was = f.value;
      if (/\n$/.test(was) || was.length > 400) { was = ''; f.value = ''; }
    });
    f.addEventListener('keydown', function (e) { if (e.key === 'Backspace' && !f.value) ev({ t: 'k', k: 'Backspace' }); });
    var g = function (l) { return el('div', { class: 'kg' }, l); };
    return el('div', { class: 'ctl scroll' }, f, g([key('Escape', 'Esc'), key('Tab', 'Tab'), key('Backspace', '⌫'), key('Delete', 'Del'), key('Enter', 'Enter', 'pri')]),
      g([key('Home', 'Home'), key('ArrowUp', '↑'), key('End', 'End'), key('PageUp', 'PgUp'), key('Win', 'Win')]), g([key('ArrowLeft', '←'), key('ArrowDown', '↓'), key('ArrowRight', '→'), key('PageDown', 'PgDn'), key('Alt+Tab', 'Alt+Tab')]),
      el('div', { class: 'kw' }, key('Ctrl+C', T('Kopiuj')), key('Ctrl+V', T('Wklej')), key('Ctrl+X', T('Wytnij')), key('Ctrl+Z', T('Cofnij')), key('Ctrl+A', T('Zaznacz wszystko')), key('Ctrl+S', T('Zapisz')), key('Alt+F4', T('Zamknij okno')), key('Win+D', T('Pulpit')), key('Lock', T('Zablokuj komputer'))));
  }
  /* ---- pilot: slajdy i odtwarzanie ---- */
  var t0 = 0, tick = null;
  function show() {
    var clock = el('button', { type: 'button', class: 'btn clock', 'aria-label': T('Stoper') }), z = function (n) { return String(n).padStart(2, '0'); };
    function draw() { if (!clock.isConnected && tick) { clearInterval(tick); tick = null; return; } var s = t0 ? Math.floor((Date.now() - t0) / 1000) : 0; clock.textContent = (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + z(Math.floor(s / 60) % 60) + ':' + z(s % 60); }
    clock.addEventListener('click', function () { t0 = t0 ? 0 : Date.now(); draw(); }); clearInterval(tick); setTimeout(function () { draw(); tick = setInterval(draw, 500); }, 0);
    return el('div', { class: 'ctl' }, el('div', { class: 'slides' }, key('PageUp', T('Poprzedni')), key('PageDown', T('Następny'), 'pri')), el('div', { class: 'kw' }, key('F5', T('Start pokazu')), key('B', T('Czarny ekran')), key('Escape', T('Koniec')), clock),
      el('p', { class: 'note', text: T('Slajdy zmieniają też przyciski głośności telefonu. Dotknij zegara, żeby włączyć stoper.') }),
      el('div', { class: 'kg media' }, key('MediaPrev', '⏮'), key('MediaPlay', '⏯'), key('MediaNext', '⏭')), el('div', { class: 'kg media' }, key('VolumeDown', T('Ciszej')), key('VolumeMute', T('Wycisz')), key('VolumeUp', T('Głośniej'))));
  }
  return { pad: pad, keys: keys, pilot: show };
};
