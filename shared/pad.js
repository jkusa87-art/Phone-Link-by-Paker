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
      el('p', { class: 'note', text: c.web ? T('Dotknij zegara, żeby włączyć stoper.') : T('Slajdy zmieniają też przyciski głośności telefonu. Dotknij zegara, żeby włączyć stoper.') }),
      el('div', { class: 'kg media' }, key('MediaPrev', '⏮'), key('MediaPlay', '⏯'), key('MediaNext', '⏭')), el('div', { class: 'kg media' }, key('VolumeDown', T('Ciszej')), key('VolumeMute', T('Wycisz')), key('VolumeUp', T('Głośniej'))));
  }
  /* ---- pad do gier: gałki, krzyżak i przyciski jak w padzie Xbox; wszystko naraz jednym zdarzeniem ---- */
  function game() {
    var s = { t: 'g', b: 0, l: 0, r: 0, x: 0, y: 0, u: 0, v: 0 }, sent = '', wait = false;
    function push() { if (wait) return; wait = true; requestAnimationFrame(function () { wait = false; var j = JSON.stringify(s); if (j !== sent) { sent = j; ev(s); } }); }
    function hold(e, down, up) { var id = null; e.addEventListener('contextmenu', function (x) { x.preventDefault(); }); e.addEventListener('pointerdown', function (x) { x.preventDefault(); if (id !== null) return; id = x.pointerId; try { e.setPointerCapture(id); } catch (z) { /* koniec dotyku */ } e.classList.add('down'); down(x); push(); });
      e.addEventListener('pointermove', function (x) { if (x.pointerId === id && e.track) { down(x); push(); } }); ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) { e.addEventListener(n, function (x) { if (x.pointerId !== id) return; id = null; e.classList.remove('down'); up(); push(); }); }); return e; }
    function b(bit, t, cls, name) { return hold(el('button', { type: 'button', class: 'gb ' + (cls || ''), text: t, 'aria-label': name || t }), function () { s.b |= bit; }, function () { s.b &= ~bit; }); }
    function trig(k, t) { return hold(el('button', { type: 'button', class: 'gb sh', text: t }), function () { s[k] = 255; }, function () { s[k] = 0; }); }
    function from(e, x) { var r = e.getBoundingClientRect(), h = r.width / 2; return [(x.clientX - r.left - h) / h, (x.clientY - r.top - h) / h]; }
    function stick(kx, ky, name) { var k = el('i'), e = el('div', { class: 'stick', role: 'application', 'aria-label': name }, k); e.track = true;
      return hold(e, function (x) { var p = from(e, x), l = Math.hypot(p[0], p[1]), m = Math.min(1, l / .8), a = l ? p[0] / l * m : 0, c = l ? p[1] / l * m : 0; if (m < .08) a = c = 0; s[kx] = Math.round(a * 32767); s[ky] = Math.round(-c * 32767); k.style.transform = 'translate(' + a * 60 + '%,' + c * 60 + '%)'; }, function () { s[kx] = s[ky] = 0; k.style.transform = ''; }); }
    var cross = el('div', { class: 'cross', role: 'application', 'aria-label': T('Krzyżak') }, el('i'), el('i')); cross.track = true;
    hold(cross, function (x) { var p = from(cross, x), a = Math.atan2(p[1], p[0]) * 4 / Math.PI, d = Math.hypot(p[0], p[1]) < .18 ? -1 : (Math.round(a) + 8) % 8; s.b = (s.b & ~15) | (d < 0 ? 0 : [8, 10, 2, 6, 4, 5, 1, 9][d]); }, function () { s.b &= ~15; });
    return el('div', { class: 'gamebox' }, el('div', { class: 'game' }, el('div', { class: 'gs a1' }, trig('l', 'LT'), b(0x100, 'LB', 'sh')), el('div', { class: 'gs a2' }, b(0x200, 'RB', 'sh'), trig('r', 'RT')), el('div', { class: 'gc' }, b(0x20, 'Back', 'sm'), b(0x10, 'Start', 'sm')),
      el('div', { class: 'gl' }, stick('x', 'y', T('Lewa gałka'))), el('div', { class: 'gd' }, cross), el('div', { class: 'gr' }, stick('u', 'v', T('Prawa gałka'))), el('div', { class: 'gf' }, el('div', { class: 'face' }, b(0x8000, 'Y', 'fy'), b(0x4000, 'X', 'fx'), b(0x2000, 'B', 'fb'), b(0x1000, 'A', 'fa')))));
  }
  return { pad: pad, keys: keys, pilot: show, game: game };
};
