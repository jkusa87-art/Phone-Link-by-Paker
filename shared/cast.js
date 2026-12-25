/* Okno programu na komputerze: przechwytuje wybrany ekran, koduje go (H.264, awaryjnie VP8) i oddaje klatki procesowi głównemu.
   Telefon potwierdza każdą klatkę; gdy nie nadąża, klatki pomijamy przed kodowaniem, więc obraz nie zostaje w tyle. */
(function () {
  'use strict';
  var PC = window.paker, run = null; if (!PC || !PC.castSend) return;
  function level(w, h, fps) { var m = Math.ceil(w / 16) * Math.ceil(h / 16), r = m * fps; return m <= 8192 && r <= 245760 ? '28' : m <= 8704 && r <= 522240 ? '2A' : m <= 22080 && r <= 589824 ? '32' : '33'; }
  function stop() { var m = run; run = null; if (!m) return; clearInterval(m.timer); if (m.stream) m.stream.getTracks().forEach(function (t) { t.stop(); }); if (m.enc && m.enc.state !== 'closed') m.enc.close(); if (m.last) m.last.close(); }
  function fail(m, e) { if (run !== m) return; console.error(e); stop(); PC.castSend({ t: 'err', m: String(e && e.message || e) }); }
  function start(o) {
    stop(); var m = run = { sent: 0, ack: 0, key: true, idle: 0, at: 0, skip: 0, seen: 0, fps: 60, tries: 0, usb: o.usb };
    navigator.mediaDevices.getDisplayMedia({ video: { width: { max: 2560 }, height: { max: 1440 }, frameRate: { max: 60 } }, audio: false }).then(function (s) {
      if (run !== m) return s.getTracks().forEach(function (t) { t.stop(); });
      m.stream = s; var t = s.getVideoTracks()[0], rd = new window.MediaStreamTrackProcessor({ track: t }).readable.getReader(); t.onended = function () { if (run === m) { var q = o; stop(); setTimeout(function () { if (!run) start(q); }, 800); } };
      m.timer = setInterval(function () { tick(m); }, 60);
      (function next() { rd.read().then(function (r) { if (r.done) return; if (run !== m) return r.value.close(); m.seen++; m.idle = 0; if (m.last) m.last.close(); m.last = r.value; encode(m); next(); }).catch(function (e) { fail(m, e); }); })();
    }).catch(function (e) { fail(m, e); });
  }
  /** Obraz stoi: ostatnią klatkę wysyłamy jeszcze parę razy (dekoder oddaje ją bez czekania i się wyostrza), potem raz na sekundę. */
  function tick(m) {
    if (run !== m || !m.last) return; var now = performance.now(); if (now - m.at > (m.idle < 4 ? 90 : 1000) || m.key) { if (now - m.at > 50) { m.idle++; encode(m); } }
    if (now - (m.adj || (m.adj = now)) > 2000) { m.adj = now; var bad = m.seen > 10 && m.skip / m.seen > .2, r = bad ? m.rate * .65 : m.skip ? m.rate : m.rate * 1.2; m.skip = m.seen = 0; r = Math.max(m.max / 8, Math.min(m.max, r)); if (m.enc && m.ok && Math.abs(r - m.rate) / m.rate > .15) { m.rate = r; m.cfg.bitrate = Math.round(r); m.enc.configure(m.cfg); } }
  }
  function encode(m) {
    var f = m.last, w = Math.min(4096, f.displayWidth) & ~1, h = Math.min(4096, f.displayHeight) & ~1; if (w < 160 || h < 120) return;
    if (m.w !== w || m.h !== h) { m.w = w; m.h = h; m.tries = 0; return setup(m); }
    if (!m.ok) return; if (m.enc.encodeQueueSize > 1 || m.sent - m.ack > 6) { if (performance.now() - m.at > 1500) m.ack = m.sent; /* zgubione potwierdzenia */ else { m.skip++; return; } }
    var v = new VideoFrame(f, { timestamp: Math.round(performance.now() * 1000) }); m.at = performance.now(); m.sent++;
    try { m.enc.encode(v, { keyFrame: m.key }); m.key = false; } catch (e) { retry(m, e); } v.close();
  }
  function retry(m, e) { if (run !== m) return; console.warn('koder', e && e.message); m.tries++; setup(m); }
  function setup(m) {
    m.ok = false; if (m.enc && m.enc.state !== 'closed') m.enc.close(); var avc = 'avc1.42E0' + level(m.w, m.h, m.fps), L = [[avc, 'prefer-hardware'], [avc, 'no-preference'], ['avc1.42E033', 'no-preference'], ['vp8', 'no-preference']][m.tries]; if (!L) return fail(m, 'encoder');
    m.max = Math.min(16e6, m.w * m.h * m.fps * .075) * (m.usb ? 1.4 : 1); m.rate = m.rate ? Math.min(m.rate, m.max) : m.max * .7;
    var c = m.cfg = { codec: L[0], width: m.w, height: m.h, bitrate: Math.round(m.rate), framerate: m.fps, latencyMode: 'realtime', hardwareAcceleration: L[1] }; if (L[0] !== 'vp8') c.avc = { format: 'annexb' };
    var mine = m.gen = (m.gen || 0) + 1;
    VideoEncoder.isConfigSupported(c).then(function (r) {
      if (run !== m || m.gen !== mine) return; if (!r.supported) return retry(m, new Error(L.join(' ')));
      m.enc = new VideoEncoder({ error: function (e) { if (m.gen === mine) retry(m, e); }, output: function (k) { if (run !== m || m.gen !== mine) return; var b = new Uint8Array(k.byteLength); k.copyTo(b); PC.castSend({ t: 'f', k: k.type === 'key', b: b }); } });
      m.enc.configure(c); m.codec = L.join(' '); console.log('ekran', m.w + 'x' + m.h, m.codec); PC.castSend({ t: 'open', w: m.w, h: m.h, c: L[0] === 'vp8' ? 'vp8' : 'avc' });
    }).catch(function (e) { retry(m, e); });
  }
  window.PakerCast = function (c) {
    if (c.t === 'start') return start(c); if (c.t === 'stop') return stop(); var m = run; if (!m) return;
    if (c.t === 'ack') m.ack = Math.min(m.sent, Math.max(m.ack, c.n)); else if (c.t === 'key') m.key = true; else if (c.t === 'sync') { m.sent = m.ack = 0; m.key = true; m.ok = true; m.at = 0; encode(m); }
  };
  PC.onCast(window.PakerCast);
})();
