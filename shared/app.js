/* Telefon jako Pendrive, Kamera i Mikrofon by Paker – okno programu na komputerze (window.paker) i na telefonie (window.PakerAndroid). */
(function () {
  'use strict';
  var I = window.PakerI18n, PC = window.paker, PH = window.PakerAndroid, app = document.getElementById('app'), root = document.documentElement;
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { /* bez pamięci */ } return null; }
  /* ---- język: wybrany w ustawieniach, inaczej systemowy, inaczej angielski ---- */
  var sel = document.getElementById('lang'), lang = 'en', T = function (s) { return s; };
  ['system'].concat(Object.keys(I.NAMES)).forEach(function (c) { var o = document.createElement('option'); o.value = c; o.textContent = I.NAMES[c] || c; sel.appendChild(o); });
  sel.value = I.NAMES[ls('paker-lang')] ? ls('paker-lang') : 'system';
  function setLang() {
    lang = I.pick(sel.value, navigator.languages || [navigator.language]); T = I.translator(lang); root.lang = lang; document.title = I.APP_NAMES[lang];
    if (PC) PC.setLang(lang, { open: T('Otwórz'), quit: T('Zakończ'), title: I.APP_NAMES[lang] }); if (PH) PH.setLang(lang);
  }
  sel.addEventListener('change', function () { ls('paker-lang', sel.value); setLang(); shape = ''; render(); });
  function el(tag, attr) {
    var e = document.createElement(tag); for (var k in attr || {}) { if (k === 'on') for (var n in attr.on) e.addEventListener(n, attr.on[n]); else if (k === 'text') e.textContent = attr.text; else if (k === 'html') e.innerHTML = attr.html; else if (attr[k] === true) e.setAttribute(k, ''); else if (attr[k] !== false && attr[k] != null) e.setAttribute(k, attr[k]); }
    for (var i = 2; i < arguments.length; i++) { var c = arguments[i]; if (Array.isArray(c)) c.forEach(function (x) { if (x) e.append(x); }); else if (c) e.append(c); } return e;
  }
  var btn = function (t, f, cls) { return el('button', { type: 'button', class: 'btn ' + (cls || ''), text: t, on: { click: f } }); };
  var sw = function (on, f, label, dis) { return el('label', { class: 'sw' }, el('input', { type: 'checkbox', role: 'switch', 'aria-label': label, checked: !!on, disabled: !!dis, on: { change: function () { f(this.checked, this); } } }), el('i')); };
  var svg = function (d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  var ICON = { drive: svg('<rect x="7" y="9" width="10" height="12" rx="2"/><path d="M9 9V3h6v6M11 5.5v1M13 5.5v1"/>'), cam: svg('<rect x="2" y="6" width="14" height="12" rx="2"/><path d="M16 10.5l6-3.5v10l-6-3.5z"/>'), mic: svg('<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/>'), spk: svg('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a9 9 0 0 1 0 12"/>'),
    home: svg('<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18.5h2"/>'), pad: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 15h18M12 15v5"/>'), keys: svg('<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8"/>'), pilot: svg('<rect x="3" y="4" width="18" height="12" rx="1"/><path d="M10 7.5v5l4-2.5zM12 16v4M8 20h8"/>'), scan: svg('<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10"/>'), clip: svg('<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4V3h6v1M9 11h6M9 15h4"/>') };
  var icon = function (k) { var s = el('span', { html: ICON[k] }); return s.firstChild; };
  var size = function (n) { return new Intl.NumberFormat(lang, { maximumFractionDigits: n > 1e10 ? 0 : 1 }).format(n / 1e9) + ' GB'; };
  var tT; function toast(t, label, f) { var o = document.querySelector('.toast'); if (o) o.remove(); clearTimeout(tT); o = el('div', { class: 'toast', role: 'status' }, el('span', { text: t }), label && btn(label, function () { o.remove(); f(); })); document.body.append(o); tT = setTimeout(function () { o.remove(); }, 6000); }
  var modal = null; function close() { if (modal) { var m = modal; modal = null; m.remove(); if (m.done) m.done(); } }
  function dialog(kids, done) { close(); var d = el('div', { class: 'dlg', role: 'dialog', 'aria-modal': 'true' }, el('button', { type: 'button', class: 'x', 'aria-label': T('Zamknij'), text: '✕', on: { click: close } }), kids); modal = el('div', { class: 'modal', on: { mousedown: function (e) { if (e.target === modal) close(); } } }, d); modal.done = done; document.body.append(modal); var f = d.querySelector('.pri,input'); if (f) f.focus(); }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  function head() { return el('header', {}, el('img', { class: 'logo', src: 'icon.png', alt: '' }), el('div', { class: 'ttl' }, el('h1', { text: I.APP_NAMES[lang] }), el('small', { text: T('telefon zastąpi pendrive, kamerę, mikrofon i głośnik') }))); }
  function codeDialog(title, code, text, yes) {
    var ok = false; dialog([el('h3', { text: title }), el('p', { text: text }), el('div', { class: 'code', text: code.slice(0, 3) + ' ' + code.slice(3), 'aria-label': code.split('').join(' ') }),
      el('div', { class: 'two' }, btn(T('Inne cyfry'), close, 'danger'), btn(T('Cyfry są takie same'), function () { ok = true; close(); }, 'pri'))], function () { yes(ok); });
  }
  var st = null, shape = '', refs = {};
  function put(a) { app.replaceChildren.apply(app, a); }
  var set = function (e, t) { if (e && e.textContent !== t) e.textContent = t; };
  function render() { if (!st) return; if (PC) renderPc(); else renderPhone(); }

  /* ================= komputer ================= */
  var tab = 'dev', expanded = false, addr = '', cable = '', monitor = ls('phone-monitor') === '1', torch = false;
  var cmd = function (n, a) { return PC.cmd(n, a); };
  var errText = function () { return { removed: T('Telefon usunął ten komputer z listy. Sparuj je jeszcze raz.'), changed: T('Ten telefon ma inny klucz niż przy parowaniu. Jeśli program był instalowany od nowa, sparuj je jeszcze raz.'), declined: T('Odmówiono na telefonie.'), wait: T('Telefon czeka na odpowiedź albo chwilę po odmowie. Spróbuj za kilka sekund.'), pair: T('Nie udało się połączyć z telefonem.') }[st.err] || ''; };
  function renderPc() {
    var on = st.phase === 'on' && st.phone;
    var s = [lang, on ? 'on' : 'off', expanded, on ? [tab, st.ctl, st.clip, st.typeCodes, st.keysErr, st.old, JSON.stringify(st.scans), st.info && st.info.clip, st.want.cam, st.want.mic, st.want.spk, st.drive.on, st.drive.busy, st.drive.err, st.drive.need, st.why.cam, st.why.mic, st.why.spk, st.cam.facing, st.cam.size, st.cam.mirror, st.cam.err, torch, st.mute, st.listen && st.listen.url, cable, monitor, st.info && [st.info.drive, st.info.cam, st.info.mic, st.info.spk, st.info.readOnly].join()].join('|') : JSON.stringify([st.found, st.phones, st.err, st.usbState, st.phase])].join('#');
    if (s !== shape) { shape = s; var f = document.activeElement && document.activeElement.id === 'addr'; if (on) build(); else start(); if (f && refs.addr) refs.addr.focus(); }
    if (on) live();
  }
  function start() {
    var l = st.found, show = expanded ? l : l.slice(0, 3), pairing = st.phase === 'pair';
    refs = {}; var rows = show.map(function (f) { return el('li', {}, el('div', { class: 'nm' }, el('b', { text: f.name }), el('small', { text: f.usb ? T('kabel USB') : 'Wi-Fi · ' + f.host })), btn(f.known ? T('Połącz') : T('Sparuj'), function () { cmd('connect', f.id); }, 'pri')); });
    if (pairing) rows.forEach(function (r) { r.querySelector('button').disabled = true; });
    refs.addr = el('input', { type: 'text', id: 'addr', placeholder: '192.168.1.20', 'aria-label': T('Adres z ekranu telefonu'), inputmode: 'decimal', autocomplete: 'off', on: { input: function () { addr = this.value; }, keydown: function (e) { if (e.key === 'Enter') byAddr(); } } }); refs.addr.value = addr; refs.addr.style.flex = '1';
    var usb = { unauthorized: T('Telefon jest podłączony kablem. Odblokuj go i zezwól na debugowanie USB.'), closed: T('Telefon jest podłączony kablem. Otwórz na nim program i włącz udostępnianie.') }[st.usbState];
    var e = errText();
    put([head(), el('main', {}, el('div', { class: 'start' },
      el('div', { class: 'hero' }, el('img', { src: 'anim.webp', alt: '' }), el('h2', { text: l.length ? T('Wybierz telefon') : T('Szukam telefonu') }), el('p', { text: T('Bez chmury i konta. Wszystko idzie prosto między telefonem a komputerem, zaszyfrowane.') })),
      el('div', { class: 'side' }, e && el('div', { class: 'warnb', role: 'alert', text: e }), usb && el('div', { class: 'warnb', text: usb }),
        l.length ? el('div', { class: 'card' }, el('ul', { class: 'list' }, rows), l.length > 3 && el('button', { type: 'button', class: 'more', text: expanded ? T('Pokaż mniej') : T('Pokaż więcej'), on: { click: function () { expanded = !expanded; render(); } } })) : null,
        el('div', { class: 'card' }, el('ol', { class: 'steps' }, [T('Zainstaluj ten program na telefonie z Androidem: przez Menedżera Paker albo ze strony pakersoft.com.'), T('Otwórz go i włącz „Udostępniaj telefon”.'), T('Połącz telefon z tą samą siecią Wi-Fi co komputer albo podłącz kabel USB.')].map(function (t) { return el('li', { text: t }); })),
          el('div', { class: 'row' }, refs.addr, btn(T('Połącz z adresem'), byAddr))))))]);
  }
  function byAddr() { cmd('address', addr).then(function (r) { if (r === 'bad') toast(T('Wpisz adres z ekranu telefonu, np. 192.168.1.20.')); if (r === 'none') toast(T('Pod tym adresem nie ma telefonu z tym programem.')); }); }
  function card(k, title, on, f, kids, dis) { return el('section', { class: 'card' + (on ? ' act' : '') }, el('div', { class: 'ch' }, icon(k), el('b', { text: title }), sw(on, f, title, dis)), kids); }
  function off(k) { return st.info && st.info[k] === false ? el('p', { class: 'warnb', text: T('Ta funkcja jest wyłączona na telefonie. Włącz ją w programie na telefonie.') }) : st.why[k] === 'error' ? el('p', { class: 'warnb', text: T('Telefon nie mógł tego uruchomić. Sprawdź zgody na telefonie i czy nie używa tego inna aplikacja.') }) : null; }
  function tabsPc() { var t = function (k, n) { return el('button', { type: 'button', role: 'tab', 'aria-selected': String(tab === k), class: 'tab' + (tab === k ? ' on' : ''), text: n, on: { click: function () { tab = k; expanded = false; render(); } } }); }; return el('div', { class: 'tabs', role: 'tablist' }, t('dev', T('Sprzęt')), t('ctl', T('Sterowanie, schowek, skaner'))); }
  function buildCtl(bar) {
    var old = st.old && el('p', { class: 'warnb', text: T('Zaktualizuj program na telefonie do wersji 0.10.0 lub nowszej.') });
    var ctl = card('pad', T('Sterowanie z telefonu'), st.ctl, function (v) { cmd('ctl', v); }, [el('p', { text: T('Telefon jako gładzik, klawiatura i pilot do prezentacji. Zakładki są w programie na telefonie.') }), old, st.keysErr && el('p', { class: 'warnb', text: T('Brakuje składnika sterowania. Zainstaluj program jeszcze raz.') }), el('p', { class: 'note', text: T('Okna uruchomione jako administrator i pytania systemu o zgodę trzeba potwierdzić na komputerze.') })]);
    var clip = card('clip', T('Wspólny schowek'), st.clip, function (v) { cmd('clip', v); }, [el('p', { text: T('Skopiuj tekst na jednym urządzeniu i wklej na drugim.') }), st.clip && !st.old && st.info && !st.info.clip && el('p', { class: 'warnb', text: T('Ta funkcja jest wyłączona na telefonie. Włącz ją w programie na telefonie.') }), el('p', { class: 'note', text: T('Android oddaje schowek dopiero, gdy otworzysz program na telefonie.') })]);
    var l = expanded ? st.scans : st.scans.slice(0, 3);
    var scan = el('section', { class: 'card' }, el('div', { class: 'ch' }, icon('scan'), el('b', { text: T('Skaner w telefonie') })), el('p', { text: T('Dokumenty zapisują się jako PDF w folderze Paker, kody trafiają do schowka.') }), old && el('p', { class: 'warnb', text: old.textContent }),
      el('label', { class: 'chk' }, el('input', { type: 'checkbox', checked: st.typeCodes, on: { change: function () { cmd('typeCodes', this.checked); } } }), el('span', { text: T('Wpisuj kod tam, gdzie jest kursor, i naciskaj Enter') })),
      st.scans.length ? el('ul', { class: 'list' }, l.map(function (s, i) { return s.kind === 'fail' ? el('li', {}, el('div', { class: 'nm', text: T('Nie udało się odebrać skanu. Wyślij go jeszcze raz.') })) : el('li', {}, el('div', { class: 'nm' }, el('b', { text: s.text }), el('small', { text: s.kind === 'code' ? s.format.replace(/_/g, ' ') : T('Stron: {n}').replace('{n}', s.pages) })), s.kind === 'doc' ? btn(T('Pokaż w folderze'), function () { cmd('showFile', s.file); }) : null, s.kind === 'code' && /^https?:\/\//i.test(s.text) ? btn(T('Otwórz'), function () { cmd('openCode', i); }) : null, s.kind === 'code' ? btn(T('Kopiuj'), function () { cmd('copy', s.text); toast(T('Skopiowano.')); }) : null); })) : el('p', { class: 'note', text: T('Tu pojawią się ostatnie skany.') }),
      st.scans.length > 3 && el('button', { type: 'button', class: 'more', text: expanded ? T('Pokaż mniej') : T('Pokaż więcej'), on: { click: function () { expanded = !expanded; render(); } } }));
    put([head(), bar, tabsPc(), el('main', { class: 'cards' }, el('div', { class: 'col' }, ctl, clip), el('div', { class: 'col' }, scan))]);
  }
  function build() {
    refs = {}; var c = st.cam, d = st.drive;
    refs.dot = el('span', { class: 'dot' }); refs.name = el('b'); refs.how = el('span', { class: 'muted' });
    var bar = el('div', { class: 'bar' }, refs.dot, refs.name, refs.how, el('span', { class: 'sp' }), btn(T('Usuń telefon'), function () { dialog([el('h3', { text: T('Usunąć ten telefon?') }), el('p', { text: T('Żeby połączyć się znowu, trzeba będzie sparować go od nowa.') }), el('div', { class: 'two' }, btn(T('Anuluj'), close), btn(T('Usuń telefon'), function () { close(); cmd('forget', st.phone.id); }, 'danger'))]); }), btn(T('Rozłącz'), function () { cmd('disconnect'); }));
    if (tab === 'ctl') return buildCtl(bar);
    refs.dtext = el('p', { class: 'note' });
    var derr = { winfsp: T('Brakuje składnika WinFsp. Zainstaluj program jeszcze raz.'), mount: T('Nie udało się podłączyć dysku. Spróbuj jeszcze raz.'), pending: T('Część plików nie zdążyła się zapisać. Zostaną wysłane, gdy włączysz pendrive ponownie.') }[d.err || (d.need ? 'winfsp' : '')];
    var drive = card('drive', T('Pendrive'), d.on || d.busy, function (v) { cmd('drive', v); }, [el('p', { text: T('Pamięć telefonu i karta SD jako dysk w Eksploratorze plików.') }), refs.dtext, derr && el('p', { class: 'warnb', text: derr }), st.info && st.info.readOnly && el('p', { class: 'note', text: T('Telefon pozwala tylko odczytywać pliki.') }), off('drive'), d.on && el('div', { class: 'row' }, btn(T('Otwórz dysk'), function () { cmd('openDrive'); }, 'pri'))], d.busy);
    /* kamera */
    refs.canvas = el('canvas', { class: c.mirror ? 'mir' : '' }); var opt = function (v, t, cur) { return el('option', { value: v, text: t, selected: v === cur }); };
    var cam = card('cam', T('Kamera'), st.want.cam, function (v) { torch = false; cmd('stream', { k: 'cam', on: v }); }, st.want.cam ? [el('div', { class: 'prev' }, refs.canvas),
      el('div', { class: 'row' }, el('select', { class: 's', 'aria-label': T('Aparat'), on: { change: function () { torch = false; cmd('cam', { facing: this.value }); } } }, opt('back', T('Tylna'), c.facing), opt('front', T('Przednia'), c.facing)), el('select', { class: 's', 'aria-label': T('Jakość'), on: { change: function () { cmd('cam', { size: this.value }); } } }, opt('640x480', '480p', c.size), opt('1280x720', '720p', c.size), opt('1920x1080', '1080p', c.size)),
        btn(T('Obróć'), function () { cmd('cam', { turn: 1 }); }), btn(T('Lustro'), function () { cmd('cam', { mirror: !c.mirror }); }, c.mirror ? 'on' : ''), btn(T('Latarka'), function () { torch = !torch; cmd('cam', { torch: torch }); render(); }, torch ? 'on' : ''), btn(T('Zrób zdjęcie'), photo, 'pri')),
      el('p', { class: c.err ? 'warnb' : 'note', text: c.err === 'busy' ? T('Kamerę zajmuje inne okno tego programu.') : c.err ? T('Brakuje składnika kamery. Zainstaluj program jeszcze raz.') : T('W Teams, Zoom, OBS lub przeglądarce wybierz kamerę „{n}”.').replace('{n}', 'Paker Phone Camera') })] : [el('p', { text: T('Aparat telefonu jako kamera internetowa.') }), off('cam')]);
    /* mikrofon */
    refs.meter = el('i');
    var mic = card('mic', T('Mikrofon'), st.want.mic, function (v) { cmd('stream', { k: 'mic', on: v }); }, [el('p', { text: T('Mikrofon telefonu zamiast mikrofonu komputera.') }), off('mic'), st.want.mic && el('div', { class: 'meter', 'aria-hidden': 'true' }, refs.meter),
      cable ? el('p', { class: 'note', text: T('W Teams, Zoom lub innym programie wybierz mikrofon „{n}”.').replace('{n}', 'CABLE Output') }) : el('div', { class: 'warnb' }, el('p', { text: T('Żeby inne programy widziały ten mikrofon, zainstaluj darmowy VB-CABLE i uruchom komputer ponownie.') }), el('div', { class: 'row' }, btn(T('Pobierz VB-CABLE'), function () { PC.openUrl('https://vb-audio.com/Cable/'); }))),
      el('label', { class: 'chk' }, el('input', { type: 'checkbox', checked: monitor, disabled: st.want.spk, on: { change: function () { monitor = this.checked; ls('phone-monitor', monitor ? '1' : '0'); micOut(); } } }), el('span', { text: T('Odtwarzaj też w głośnikach komputera') }))]);
    /* głośnik */
    var qr = null; if (st.listen) { var cv = el('canvas'), q = window.qrcode(0, 'M'); q.addData(st.listen.url); q.make(); var n = q.getModuleCount(), z = 4; cv.width = cv.height = (n + 8) * z; var x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.width); x.fillStyle = '#000'; for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) if (q.isDark(i, j)) x.fillRect((j + 4) * z, (i + 4) * z, z, z); refs.count = el('small', { class: 'muted' }); qr = el('div', { class: 'qr' }, cv, el('div', {}, el('code', { text: st.listen.url }), el('div', { class: 'row' }, btn(T('Kopiuj adres'), function () { cmd('copy', st.listen.url); toast(T('Skopiowano.')); }), refs.count))); }
    var spk = card('spk', T('Głośnik'), st.want.spk, function (v) { cmd('stream', { k: 'spk', on: v }); }, [el('p', { text: T('Dźwięk komputera gra w telefonie.') }), off('spk'),
      el('label', { class: 'chk' }, el('input', { type: 'checkbox', checked: st.mute, on: { change: function () { cmd('mute', this.checked).then(function () { capture(true); }); } } }), el('span', { text: T('Wycisz głośniki komputera') })),
      el('label', { class: 'chk' }, el('input', { type: 'checkbox', checked: !!st.listen, on: { change: function () { cmd('listen', this.checked); } } }), el('span', { text: T('Słuchanie w przeglądarce na innych urządzeniach') })), qr,
      st.listen && el('p', { class: 'note', text: T('Tylko w tej samej sieci. Ten dźwięk nie jest szyfrowany, więc włączaj to w domu, nie w publicznym Wi-Fi.') })]);
    put([head(), bar, tabsPc(), el('main', { class: 'cards' }, el('div', { class: 'col' }, drive, cam), el('div', { class: 'col' }, mic, spk))]);
  }
  function live() {
    var i = st.info || {}, d = st.drive; refs.dot.className = 'dot ' + (st.lost ? 'bad' : 'on'); set(refs.name, st.phone.name);
    set(refs.how, st.lost ? T('Brak połączenia, szukam telefonu…') : (st.phone.usb ? T('kabel USB') : 'Wi-Fi') + (i.battery >= 0 ? ' · ' + T('bateria {n}%').replace('{n}', i.battery) : ''));
    set(refs.dtext, d.busy ? (d.on ? T('Odłączam, zapisuję pliki…') : T('Podłączam dysk…')) : d.on ? T('Dysk {l}').replace('{l}', d.letter + ':') + ' · ' + (d.pending ? T('Zapisuję pliki: {n}. Nie odłączaj telefonu.').replace('{n}', d.pending) : T('wszystko zapisane')) : i.total ? T('Wolne {a} z {b}').replace('{a}', size(i.free)).replace('{b}', size(i.total)) : '');
    if (refs.count) set(refs.count, T('Słucha: {n}').replace('{n}', st.listen ? st.listen.count : 0));
    micOut(); capture();
  }
  /* podgląd aparatu */
  var drawing = false, lastTurn = 0;
  function onCam(b, turn) {
    if (drawing || !refs.canvas || !refs.canvas.isConnected) return; drawing = true;
    createImageBitmap(new Blob([b], { type: 'image/jpeg' })).then(function (m) { paint(refs.canvas, m, turn); m.close(); }).catch(function () {}).then(function () { drawing = false; });
  }
  function paint(c, m, turn) { lastTurn = turn; var s = turn & 1, w = s ? m.height : m.width, h = s ? m.width : m.height; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } var x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, w / 2, h / 2); x.rotate(turn * Math.PI / 2); x.drawImage(m, -m.width / 2, -m.height / 2); }
  function photo() { var c = refs.canvas; if (!c || !c.width) return; c.toBlob(function (b) { b.arrayBuffer().then(function (a) { return cmd('photo', new Uint8Array(a)); }).then(function (f) { toast(T('Zapisano zdjęcie.'), T('Pokaż w folderze'), function () { cmd('showFile', f); }); }); }, 'image/jpeg', .95); }
  /* mikrofon telefonu → wirtualny kabel i opcjonalnie głośniki */
  var outs = {}, level = 0;
  function devices() { return navigator.mediaDevices.enumerateDevices().then(function (l) { var d = l.filter(function (x) { return x.kind === 'audiooutput' && /CABLE Input/i.test(x.label); })[0], id = d ? d.deviceId : ''; if (id !== cable) { cable = id; micOut(); render(); } }).catch(function () {}); }
  function out(key, on, sink) {
    var o = outs[key]; if (o && (!on || o.sink !== sink)) { o.ctx.close(); delete outs[key]; o = null; }
    if (on && !o) { o = outs[key] = { sink: sink }; o.ctx = new AudioContext(sink ? { sampleRate: 48000, latencyHint: 'interactive', sinkId: sink } : { sampleRate: 48000, latencyHint: 'interactive' }); o.ctx.audioWorklet.addModule('audio.js').then(function () { if (outs[key] !== o) return; o.node = new AudioWorkletNode(o.ctx, 'paker-out', { numberOfInputs: 0, outputChannelCount: [2] }); o.node.connect(o.ctx.destination); return o.ctx.resume(); }).catch(function (e) { console.error(e); }); }
  }
  function micOut() { var m = st && st.phase === 'on' && st.want.mic; out('cable', !!(m && cable), cable); out('spk', !!(m && monitor && !st.want.spk), ''); }
  function onMic(b) { var a = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), s = new Int16Array(a), p = 0; for (var i = 0; i < s.length; i += 4) p = Math.max(p, Math.abs(s[i])); level = Math.max(p / 32768, level * .85); for (var k in outs) if (outs[k].node) outs[k].node.port.postMessage(a.slice(0)); }
  setInterval(function () { if (refs.meter && refs.meter.isConnected) refs.meter.style.transform = 'scaleX(' + Math.min(1, Math.sqrt(level)).toFixed(3) + ')'; level *= .8; }, 60);
  /* dźwięk komputera → telefon i przeglądarki */
  var cap = null, capBusy = false;
  function capture(again) {
    var need = !!(st && ((st.phase === 'on' && st.want.spk) || st.listen)); if (again && cap) stopCap();
    if (!need) { stopCap(); return; } if (cap || capBusy) return; capBusy = true;
    navigator.mediaDevices.getDisplayMedia({ video: { width: 16, height: 16, frameRate: 1 }, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }).then(function (s) {
      if (!s.getAudioTracks().length) { s.getTracks().forEach(function (t) { t.stop(); }); throw new Error('audio'); }
      var c = new AudioContext({ sampleRate: 48000 }); cap = { s: s, c: c };
      return c.audioWorklet.addModule('audio.js').then(function () { var n = new AudioWorkletNode(c, 'paker-in', { numberOfOutputs: 1, channelCount: 2, channelCountMode: 'explicit' }), z = c.createGain(); z.gain.value = 0; n.port.onmessage = function (e) { PC.speaker(new Uint8Array(e.data)); }; c.createMediaStreamSource(new MediaStream(s.getAudioTracks())).connect(n); n.connect(z).connect(c.destination); s.getAudioTracks()[0].onended = function () { if (cap && cap.s === s) { stopCap(); setTimeout(function () { capture(); }, 1000); } }; return c.resume(); });
    }).catch(function (e) { console.error(e); stopCap(); toast(T('Nie udało się przechwycić dźwięku komputera.')); if (st.want.spk) cmd('stream', { k: 'spk', on: false }); if (st.listen) cmd('listen', false); }).then(function () { capBusy = false; });
  }
  function stopCap() { if (!cap) return; var c = cap; cap = null; c.s.getTracks().forEach(function (t) { t.stop(); }); c.c.close(); }

  /* ================= telefon ================= */
  var FEAT = function () { return [['drive', T('Pendrive'), T('Komputer widzi pliki z telefonu.')], ['cam', T('Kamera'), T('Komputer używa aparatu telefonu.')], ['mic', T('Mikrofon'), T('Komputer słyszy mikrofon telefonu.')], ['spk', T('Głośnik'), T('Dźwięk komputera gra w telefonie.')], ['clip', T('Wspólny schowek'), T('Skopiowany tekst trafia na drugie urządzenie.')]]; };
  function call(n, a) { return PH.cmd(n, a === undefined ? '' : String(a)); }
  var ptab = 'home', scanner = null, TABS = function () { return [['home', T('Telefon')], ['pad', T('Gładzik')], ['keys', T('Klawisze')], ['pilot', T('Pilot')], ['scan', T('Skaner')]]; };
  function ev(o) { return PH.ev ? PH.ev(JSON.stringify(o)) : false; }
  function go(k) { if (scanner) { scanner.stop(); scanner = null; } ptab = k; shape = ''; call('tab', k); render(); }
  function nav() { return el('nav', { class: 'nav', role: 'tablist' }, TABS().map(function (t) { return el('button', { type: 'button', role: 'tab', 'aria-selected': String(ptab === t[0]), class: ptab === t[0] ? 'on' : '', on: { click: function () { if (ptab !== t[0]) go(t[0]); } } }, icon(t[0]), el('span', { text: t[1] })); })); }
  /** Zakładki sterowania nie rysują się od nowa przy każdej zmianie stanu, bo zgubiłyby pisany tekst i podgląd aparatu. */
  function renderTab() {
    var L = st.link, s = [lang, ptab, !!L, L && L.ctl, st.perm.scan].join(); if (s === shape) return; shape = s; if (scanner) { scanner.stop(); scanner = null; }
    var kit = { el: el, btn: btn, T: T, ev: ev, toast: toast, decode: function (w, h, b) { return PH.decode(w, h, b); }, page: function (b) { return PH.page(b); }, buzz: function () { PH.buzz(); } }, body;
    var need = !L ? T('Połącz się z komputerem: włącz udostępnianie i otwórz program na komputerze.') : ptab !== 'scan' && !L.ctl ? T('Na komputerze „{n}” włącz „Sterowanie z telefonu”.').replace('{n}', L.pc) : '';
    if (need && ptab !== 'scan') body = el('div', { class: 'ctl mid' }, el('span', { class: 'bigi' }, icon(ptab)), el('p', { text: need }), btn(T('Telefon'), function () { go('home'); }));
    else if (ptab === 'scan') { if (!st.perm.scan) body = el('div', { class: 'ctl mid' }, el('span', { class: 'bigi' }, icon('scan')), el('p', { text: T('Żeby skanować, zezwól na używanie aparatu.') }), btn(T('Zezwól'), function () { call('ask', 'scan'); }, 'pri')); else { scanner = window.PakerScan(kit); body = scanner.view(); } }
    else body = window.PakerPad(kit)[ptab]();
    put([head(), nav(), el('main', { class: 'tabm' }, body)]);
  }
  document.addEventListener('visibilitychange', function () { if (!PH || ptab !== 'scan') return; if (document.hidden) { if (scanner) { scanner.stop(); scanner = null; } } else { shape = ''; render(); } });
  function renderPhone() {
    if (ptab !== 'home') return renderTab();
    var s = JSON.stringify([lang, expanded, st]); if (s === shape) return; shape = s; var old = document.querySelector('.lst'), y = old ? old.scrollTop : 0;
    var pcs = expanded ? st.pcs : st.pcs.slice(0, 3);
    put([head(), nav(), el('main', { class: 'phone' },
      el('div', { class: 'big' + (st.running ? ' act' : '') }, el('img', { src: 'anim.webp', alt: '' }), el('div', {}, el('b', { text: T('Udostępniaj telefon') }), el('small', { text: !st.running ? T('Wyłączone. Komputer nie widzi telefonu.') : st.address ? T('Włączone. Adres: {n}').replace('{n}', st.address) : T('Włączone. Połącz się z Wi-Fi albo podłącz kabel USB.') })), sw(st.running, function (v) { call(v ? 'start' : 'stop'); }, T('Udostępniaj telefon'))),
      el('div', { class: 'lst' }, FEAT().map(function (f) { var u = st.using[f[0]]; return el('div', { class: 'feat' }, icon(f[0]), el('div', {}, el('b', { text: f[1] }), el('small', { class: u ? 'use' : '', text: u ? T('Używa: {n}').replace('{n}', u) : f[2] })), sw(st.on[f[0]], function (v, i) { if (v && !st.perm[f[0]]) { i.checked = false; ask(f[0]); } else call('feature', f[0] + ':' + (v ? 1 : 0)); }, f[1])); }),
        el('label', { class: 'chk feat' }, el('input', { type: 'checkbox', checked: st.readOnly, on: { change: function () { call('readOnly', this.checked ? 1 : 0); } } }), el('span', { text: T('Komputer może tylko odczytywać pliki, bez zmieniania i usuwania') })),
        el('h2', { text: T('Sparowane komputery') }), st.pcs.length ? el('ul', { class: 'list' }, pcs.map(function (p) { return el('li', {}, el('div', { class: 'nm' }, el('b', { text: p.name })), btn(T('Usuń'), function () { call('removePc', p.id); }, 'danger')); })) : el('p', { class: 'note', style: 'margin:4px', text: T('Zainstaluj ten program na komputerze z Windows, otwórz go i wybierz ten telefon.') }),
        st.pcs.length > 3 && el('button', { type: 'button', class: 'more', text: expanded ? T('Pokaż mniej') : T('Pokaż więcej'), on: { click: function () { expanded = !expanded; render(); } } }),
        el('h2', { text: T('Kabel USB') }), el('p', { class: 'note', style: 'margin:4px', text: T('Do pracy przez kabel włącz w telefonie debugowanie USB (Opcje programisty). Możesz też włączyć w telefonie „Tethering USB”.') }), el('div', { class: 'row', style: 'margin:6px 4px 12px' }, btn(T('Otwórz Opcje programisty'), function () { call('developer'); }))))]);
    var n = document.querySelector('.lst'); if (n) n.scrollTop = y;
  }
  function ask(k) {
    var t = { drive: T('Żeby komputer widział pliki, zezwól na dostęp do wszystkich plików. Otworzy się ustawienie Androida.'), cam: T('Żeby telefon był kamerą, zezwól na używanie aparatu.'), mic: T('Żeby telefon był mikrofonem, zezwól na nagrywanie dźwięku.'), spk: '', clip: '' }[k];
    if (!t) return call('feature', k + ':1'); dialog([el('h3', { text: T('Potrzebna zgoda') }), el('p', { text: t }), el('div', { class: 'two' }, btn(T('Anuluj'), close), btn(T('Dalej'), function () { close(); call('ask', k); }, 'pri'))]);
  }
  /* pierwsze uruchomienie na telefonie: animowana ikona i język */
  function intro() {
    if (!PH || ls('phone-intro')) return; var o = el('div', { class: 'intro' });
    (function fill() { var s = el('select', { class: 's', 'aria-label': 'Language', on: { change: function () { sel.value = s.value; sel.dispatchEvent(new Event('change')); fill(); } } }, Object.keys(I.NAMES).map(function (c) { return el('option', { value: c, text: I.NAMES[c], selected: c === lang }); }));
      o.replaceChildren(el('img', { src: 'anim.webp', alt: '' }), el('h2', { text: I.APP_NAMES[lang] }), el('p', { class: 'muted', text: T('telefon zastąpi pendrive, kamerę, mikrofon i głośnik') }), s, btn(T('Dalej'), function () { ls('phone-intro', '1'); o.remove(); }, 'pri')); })();
    document.body.append(o);
  }
  window.PakerPhone = {
    state: function (s) { st = s; render(); },
    code: function (c) { if (!c) return close(); codeDialog(T('Komputer „{n}” chce się połączyć').replace('{n}', c.pc), c.code, T('Czy na komputerze widać te same cyfry? Zgódź się tylko na swój komputer.'), function (ok) { call('pair', ok ? 1 : 0); }); },
    back: function () { if (modal) { close(); return true; } var g = document.getElementById('paker-set'); if (g) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true; } if (ptab !== 'home') { go('home'); return true; } return false; }
  };
  setLang();
  if (PC) {
    PC.onState(function (s) { var was = st && st.want.spk; st = s; render(); if (was !== s.want.spk) micOut(); if (!(s.phase === 'on')) { micOut(); capture(); } });
    PC.onCode(function (c) { if (!c) { if (modal && modal.pair) { modal.done = null; close(); } return; } codeDialog(T('Łączenie z „{n}”').replace('{n}', c.name), c.code, T('Czy na telefonie widać te same cyfry? Potwierdź na obu urządzeniach.'), function (ok) { cmd('pairAnswer', ok); if (ok) toast(T('Teraz potwierdź na telefonie.')); }); modal.pair = true; });
    PC.onCam(onCam); PC.onMic(onMic); cmd('state').then(function (s) { st = s; render(); devices(); }); setInterval(devices, 5000); navigator.mediaDevices.addEventListener('devicechange', devices);
  } else if (PH) { st = JSON.parse(PH.state()); render(); intro(); }
})();
