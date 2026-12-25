/* Dźwięk w osobnym wątku okna programu. „out”: gra PCM z telefonu z małym zapasem; „in”: zbiera dźwięk komputera po 20 ms. */
class Out extends AudioWorkletProcessor {
  constructor() { super(); this.q = []; this.n = 0; this.at = 0; this.run = false; this.port.onmessage = (e) => { const s = new Int16Array(e.data); this.q.push(s); this.n += s.length; while (this.n > 9600 && this.q.length > 1) { this.n -= this.q.shift().length - this.at; this.at = 0; } }; }
  process(inp, out) {
    const o = out[0]; const len = o[0].length;
    if (!this.run && this.n >= 1920) this.run = true; // 40 ms zapasu
    let i = 0;
    if (this.run) for (; i < len; i++) { const b = this.q[0]; if (!b) { this.run = false; break; } const v = b[this.at++] / 32768; this.n--; if (this.at >= b.length) { this.q.shift(); this.at = 0; } for (const c of o) c[i] = v; }
    for (; i < len; i++) for (const c of o) c[i] = 0;
    return true;
  }
}
class In extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Int16Array(1920); this.i = 0; }
  process(inp) {
    const c = inp[0]; if (!c || !c.length) return true; const r = c[1] || c[0], f = (v) => Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
    for (let k = 0; k < c[0].length; k++) { this.b[this.i++] = f(c[0][k]); this.b[this.i++] = f(r[k]); if (this.i === 1920) { this.port.postMessage(this.b.buffer, [this.b.buffer]); this.b = new Int16Array(1920); this.i = 0; } }
    return true;
  }
}
registerProcessor('paker-out', Out); registerProcessor('paker-in', In);
