/* Strona dla iPhone’a i innych telefonów bez aplikacji (serwer: desktop/web.js). Klucz jest w adresie po znaku #. */
(function () {
  'use strict';
  var I = window.PakerI18n, S = window.PakerSeal, app = document.getElementById('app'), root = document.documentElement, lang = I.pick('', navigator.languages || [navigator.language]), T = I.translator(lang), CHUNK = 1 << 20;
  root.lang = lang; document.title = I.APP_NAMES[lang];
  var dark = window.matchMedia('(prefers-color-scheme: light)'); function theme() { root.dataset.theme = dark.matches ? 'light' : 'dark'; } theme(); if (dark.addEventListener) dark.addEventListener('change', theme);
  function el(tag, attr) { var e = document.createElement(tag); for (var k in attr || {}) { if (k === 'on') for (var n in attr.on) e.addEventListener(n, attr.on[n]); else if (k === 'text') e.textContent = attr.text; else if (k === 'html') e.innerHTML = attr.html; else if (attr[k] === true) e.setAttribute(k, ''); else if (attr[k] !== false && attr[k] != null) e.setAttribute(k, attr[k]); }
    for (var i = 2; i < arguments.length; i++) { var c = arguments[i]; if (Array.isArray(c)) c.forEach(function (x) { if (x) e.append(x); }); else if (c) e.append(c); } return e; }
  var btn = function (t, f, cls) { return el('button', { type: 'button', class: 'btn ' + (cls || ''), text: t, on: { click: f } }); };
  var svg = function (d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  var ICON = { files: svg('<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'), clip: svg('<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4V3h6v1M9 11h6M9 15h4"/>'), pad: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 15h18M12 15v5"/>'), keys: svg('<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8"/>'), pilot: svg('<rect x="3" y="4" width="18" height="12" rx="1"/><path d="M10 7.5v5l4-2.5zM12 16v4M8 20h8"/>') };
  var tT; function toast(t) { var o = document.querySelector('.toast'); if (o) o.remove(); clearTimeout(tT); o = el('div', { class: 'toast', role: 'status' }, el('span', { text: t })); document.body.append(o); tT = setTimeout(function () { o.remove(); }, 4500); }
  var size = function (n) { var u = n >= 1e9 ? [1e9, 'GB'] : n >= 1e6 ? [1e6, 'MB'] : [1e3, 'kB']; return new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(n / u[0]) + ' ' + u[1]; };

  /* ---- zaszyfrowane połączenie ---- */
  var secret = null; function readKey() { try { var s = location.hash.slice(1).replace(/-/g, '+').replace(/_/g, '/'), b = atob(s); secret = b.length === 32 ? Uint8Array.from(b, function (c) { return c.charCodeAt(0); }) : null; } catch (e) { secret = null; } } readKey();
  window.addEventListener('hashchange', function () { readKey(); sess = null; fatal = ''; tick(); });
  var enc = new TextEncoder(), dec = new TextDecoder(), sess = null, making = null, fatal = '';
  function post(u, b) { var c = new AbortController(), t = setTimeout(function () { c.abort(); }, 20000); return fetch(u, { method: 'POST', body: b, cache: 'no-store', signal: c.signal }).then(function (r) { if (!r.ok) throw Object.assign(new Error('http'), { status: r.status }); return r.arrayBuffer(); }).then(function (a) { clearTimeout(t); return new Uint8Array(a); }, function (e) { clearTimeout(t); throw e; }); }
  function join() { var n = 0, i, l = arguments; for (i = 0; i < l.length; i++) n += l[i].length; var o = new Uint8Array(n); n = 0; for (i = 0; i < l.length; i++) { o.set(l[i], n); n += l[i].length; } return o; }
  function hello() {
    if (sess) return Promise.resolve(sess); if (making) return making; var cn = crypto.getRandomValues(new Uint8Array(16)), key = secret;
    making = post('/s', join(cn, S.seal(S.derive(key, cn, 'paker-web-hello', 32), 0, 'hello', new Uint8Array(1)))).then(function (r) {
      var sid = r.slice(0, 16), k = S.derive(key, join(cn, sid), 'paker-web-1', 64), back = S.open(k.slice(32), 0, 'hello', r.subarray(16)); if (back.join() !== cn.join()) throw new Error('komputer'); if (key !== secret) throw new Error('klucz'); return (sess = { sid: sid, a: k.slice(0, 32), b: k.slice(32), n: 0 });
    }).finally(function () { making = null; }); return making;
  }
  /** Polecenie → {o: odpowiedź, data: dane}. Po restarcie komputera sesja zakłada się sama od nowa. */
  function call(o, data, again) {
    return hello().then(function (s) {
      var n = ++s.n, j = enc.encode(JSON.stringify(o)), h = new Uint8Array(4), c = new Uint8Array(8), v = new DataView(c.buffer); new DataView(h.buffer).setUint32(0, j.length); v.setUint32(0, Math.floor(n / 4294967296)); v.setUint32(4, n >>> 0);
      return post('/m', join(s.sid, c, S.seal(s.a, n, 'm', data ? join(h, j, data) : join(h, j)))).then(function (r) { var p = S.open(s.b, n, 'm', r), l = new DataView(p.buffer, p.byteOffset).getUint32(0); return { o: JSON.parse(dec.decode(p.subarray(4, 4 + l))), data: p.slice(4 + l) }; }, function (e) { if (e.status === 401) { if (sess === s) sess = null; if (!again) return call(o, data, true); } throw e; });
    });
  }

  /* ---- stan ---- */
  var st = null, tab = 'files', shape = '', lost = false, note = '';
  function tick() {
    if (!secret) { fatal = 'key'; return render(); }
    call({ op: 'st' }).then(function (r) { st = r.o; lost = false; fatal = ''; }, function (e) { if (e.status === 403) fatal = 'key'; else lost = true; }).then(render);
  }
  setInterval(function () { if (!document.hidden && !fatal) tick(); }, 2000); document.addEventListener('visibilitychange', function () { if (!document.hidden) tick(); });

  /* ---- gładzik, klawiatura, pilot: zdarzenia idą paczkami, ruch myszy się sumuje ---- */
  var q = [], flying = false;
  function ev(e) { var l = q[q.length - 1]; if (l && l.t === e.t && (e.t === 'm' || e.t === 'w')) { l.x = (l.x || 0) + (e.x || 0); l.y = (l.y || 0) + (e.y || 0); } else if (q.length < 400) q.push(Object.assign({}, e)); fly(); return true; }
  function fly() { if (flying || !q.length) return; flying = true; var l = q; q = []; call({ op: 'ev', l: l }).then(function (r) { if (r.o.err === 'off' && st) { st.ctl = false; render(); } }, function () { lost = true; render(); }).then(function () { flying = false; if (q.length) fly(); }); }

  /* ---- pliki ---- */
  var ups = [], nextUp = Date.now(), sending = false, dns = {};
  function pick(list) { Array.prototype.forEach.call(list, function (f) { ups.unshift({ f: f, id: nextUp++, at: 0, st: 'wait' }); }); redraw(); send(); }
  function send() {
    if (sending) return; var u = ups.filter(function (x) { return x.st === 'wait'; }).pop(); if (!u) return; sending = true; u.st = 'go'; var fails = 0;
    (function next() {
      if (u.st === 'stop') return call({ op: 'cancel', id: u.id }).catch(function () {}).then(end);
      var s = sess; u.f.slice(u.at, u.at + CHUNK).arrayBuffer().then(function (b) { return call({ op: 'up', id: u.id, name: u.f.name, size: u.f.size, at: u.at }, new Uint8Array(b)); }).then(function (r) {
        if (r.o.err) { if (u.at && s && sess !== s && fails++ < 2) { u.at = 0; return next(); } u.st = 'bad'; u.why = r.o.err; return end(); } // nowa sesja: plik od początku
        fails = 0; u.at = r.o.at; if (r.o.done !== undefined) { u.st = 'ok'; u.f = { name: r.o.done, size: u.f.size }; return end(); } prog(); next();
      }, function (e) { if (e && e.name === 'NotReadableError' || ++fails > 15) { u.st = 'bad'; return end(); } setTimeout(next, 1500); });
    })();
    function end() { sending = false; if (u.st === 'stop') ups = ups.filter(function (x) { return x !== u; }); redraw(); send(); }
  }
  function save(d) { var a = el('a', { href: d.url, download: d.name }); document.body.append(a); a.click(); a.remove(); }
  function get(f) {
    if (dns[f.id]) return; var d = dns[f.id] = { name: f.name, size: f.size, at: 0, st: 'go' }, parts = [], fails = 0; redraw();
    (function next() {
      if (d.at >= f.size) { d.url = URL.createObjectURL(new Blob(parts, { type: 'application/octet-stream' })); d.st = 'ok'; redraw(); return save(d); }
      call({ op: 'dn', id: f.id, at: d.at }).then(function (r) { if (r.o.err || !r.data.length) { d.st = 'bad'; return redraw(); } fails = 0; parts.push(new Blob([r.data])); d.at += r.data.length; prog(); next(); }, function () { if (++fails > 15) { d.st = 'bad'; return redraw(); } setTimeout(next, 1500); });
    })();
  }
  function bar(x) { return el('progress', { max: 1, value: x.size === 0 ? 1 : x.at / (x.size || (x.f && x.f.size) || 1), 'data-id': String(x.id || x.name), 'aria-label': T('Postęp') }); }
  function prog() { ups.concat(Object.keys(dns).map(function (k) { return dns[k]; })).forEach(function (x) { if (x.st !== 'go') return; document.querySelectorAll('progress').forEach(function (p) { if (p.dataset.id === String(x.id || x.name)) p.value = x.at / ((x.f && x.f.size) || x.size || 1); }); }); }
  var all = false;
  function filesView() {
    var inp = el('input', { type: 'file', multiple: true, hidden: true, on: { change: function () { pick(inp.files); inp.value = ''; } } }), show = all ? ups : ups.slice(0, 3);
    var up = el('section', { class: 'card' }, el('h2', { text: T('Z telefonu na komputer') }), inp, btn(T('Wybierz zdjęcia lub pliki'), function () { inp.click(); }, 'pri'),
      ups.length ? el('ul', { class: 'list' }, show.map(function (u) { return el('li', {}, el('div', { class: 'nm' }, el('b', { text: u.f.name }), u.st === 'go' ? bar(u) : el('small', { class: u.st === 'bad' ? 'badt' : '', text: u.st === 'ok' ? T('Jest na komputerze') : u.st === 'bad' ? (u.why === 'space' ? T('Na komputerze brakuje miejsca.') : T('Nie udało się wysłać.')) : T('Czeka') })), u.st === 'bad' && u.f.slice ? btn(T('Ponów'), function () { u.st = 'wait'; u.at = 0; u.why = ''; u.id = nextUp++; redraw(); send(); }) : u.st === 'go' || u.st === 'wait' ? btn(T('Anuluj'), function () { if (u.st === 'go') u.st = 'stop'; else ups = ups.filter(function (x) { return x !== u; }); redraw(); }) : null); })) : null,
      ups.length > 3 && el('button', { type: 'button', class: 'more', text: all ? T('Pokaż mniej') : T('Pokaż więcej'), on: { click: function () { all = !all; redraw(); } } }), sending && el('p', { class: 'note', text: T('Nie wygaszaj ekranu, dopóki trwa wysyłanie.') }));
    var dn = el('section', { class: 'card' }, el('h2', { text: T('Z komputera na telefon') }), st.files.length ? el('ul', { class: 'list' }, st.files.map(function (f) { var d = dns[f.id]; return el('li', {}, el('div', { class: 'nm' }, el('b', { text: f.name }), d && d.st === 'go' ? bar(d) : el('small', { class: d && d.st === 'bad' ? 'badt' : '', text: d && d.st === 'bad' ? T('Nie udało się pobrać.') : size(f.size) })), d && d.st === 'go' ? null : btn(d && d.st === 'ok' ? T('Zapisz') : T('Pobierz'), function () { if (d && d.st === 'ok') return save(d); delete dns[f.id]; get(f); }, 'pri')); })) : el('p', { class: 'note', text: T('Na komputerze kliknij „Wybierz pliki dla telefonu”. Pojawią się tutaj.') }));
    return el('div', { class: 'ctl scroll' }, up, dn);
  }
  /* ---- schowek ---- */
  function copy(t) { var a = el('textarea', { readonly: true, style: 'position:fixed;left:0;top:0;opacity:0;font-size:16px' }); a.value = t; document.body.append(a); a.focus(); a.setSelectionRange(0, t.length); var ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* poniżej */ } a.remove(); return ok; }
  function clipView() {
    var a = el('textarea', { class: 'typing', rows: 4, placeholder: T('Wklej tu tekst z telefonu'), 'aria-label': T('Wklej tu tekst z telefonu') }), b = el('textarea', { class: 'typing', rows: 4, readonly: true, 'aria-label': T('Tekst z komputera') });
    var c = btn(T('Kopiuj'), function () { toast(copy(b.value) ? T('Skopiowano.') : T('Przytrzymaj tekst i wybierz „Kopiuj”.')); }); c.hidden = b.hidden = true;
    var err = function (e) { toast(e === 'hidden' ? T('Tego tekstu program nie wysyła, bo wygląda na hasło z menedżera haseł.') : T('Brak połączenia z komputerem. Spróbuj jeszcze raz.')); };
    return el('div', { class: 'ctl scroll' }, el('section', { class: 'card' }, el('h2', { text: T('Z telefonu na komputer') }), a, btn(T('Wyślij do schowka komputera'), function () { if (!a.value) return a.focus(); call({ op: 'setclip', s: a.value }).then(function (r) { if (r.o.err) return err(r.o.err); toast(T('Tekst jest w schowku komputera.')); a.value = ''; }, err); }, 'pri')),
      el('section', { class: 'card' }, el('h2', { text: T('Z komputera na telefon') }), btn(T('Pokaż tekst ze schowka komputera'), function () { call({ op: 'getclip' }).then(function (r) { if (r.o.err) return err(r.o.err); if (!r.o.s) return toast(T('W schowku komputera nie ma tekstu.')); b.value = r.o.s; b.hidden = c.hidden = false; }, err); }, 'pri'), b, c));
  }
  /* ---- ekran ---- */
  function redraw() { shape = ''; render(); }
  function render() {
    var s = [fatal, !!st, lost, tab, st && [st.name, st.ctl, st.clip].join(), tab === 'files' && st ? JSON.stringify(st.files) : ''].join('|'); if (s === shape) return; shape = s;
    var head = el('header', {}, el('img', { class: 'logo', src: 'icon.png', alt: '' }), el('div', { class: 'ttl' }, el('h1', { text: st ? st.name : I.APP_NAMES[lang] }), el('p', { class: 'stt' + (lost ? ' badt' : ''), text: fatal ? '' : lost ? T('Brak połączenia z komputerem') : st ? T('Połączono') : T('Łączę…') })));
    if (fatal || !st) return app.replaceChildren(head, el('main', { class: 'tabm' }, el('div', { class: 'ctl mid' }, el('span', { class: 'bigi', html: ICON.files }), el('p', { text: fatal ? T('Ten kod już nie działa. Zeskanuj aparatem nowy kod QR z programu na komputerze.') : lost ? T('Nie widzę komputera. Sprawdź, czy telefon jest w tej samej sieci Wi-Fi, a program na komputerze jest otwarty.') : T('Łączę…') }))));
    var old = document.querySelector('.ctl.scroll'), y = old ? old.scrollTop : 0, live = tab !== 'files' && old && old.dataset.k === [tab, st.ctl, st.clip].join() ? old : null; // pisany tekst nie znika przy zmianie stanu
    var need = tab === 'clip' ? (st.clip ? '' : T('Na komputerze „{n}” włącz „Wspólny schowek”.')) : tab !== 'files' && !st.ctl ? T('Na komputerze „{n}” włącz „Sterowanie z telefonu”.') : '', body;
    if (need) body = el('div', { class: 'ctl mid' }, el('span', { class: 'bigi', html: ICON[tab] }), el('p', { text: need.replace('{n}', function () { return st.name; }) }));
    else if (live) body = live; else body = tab === 'files' ? filesView() : tab === 'clip' ? clipView() : window.PakerPad({ el: el, btn: btn, T: T, ev: ev, web: true })[tab]();
    body.dataset.k = [tab, st.ctl, st.clip].join();
    app.replaceChildren(head, el('nav', { class: 'nav', role: 'tablist' }, [['files', T('Pliki')], ['clip', T('Schowek')], ['pad', T('Gładzik')], ['keys', T('Klawisze')], ['pilot', T('Pilot')]].map(function (t) { return el('button', { type: 'button', role: 'tab', 'aria-selected': String(tab === t[0]), class: tab === t[0] ? 'on' : '', on: { click: function () { if (tab !== t[0]) { tab = t[0]; redraw(); } } } }, el('span', { html: ICON[t[0]], class: 'ic' }), el('span', { text: t[1] })); })), el('main', { class: 'tabm' }, body));
    if (body.classList.contains('scroll')) body.scrollTop = y;
  }
  render(); tick();
})();
