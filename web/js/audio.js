// Engine, wind, chimes and the coach's voice. All sounds are made in code.
(function () {
  const FS = window.FS, N = window.Tablet; // Tablet = bridge to the Android app, when there is one
  FS.Audio = class {
    constructor() { this.sound = true; this.voice = true; this.queue = []; }
    start() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      const c = this.ctx = new A(), m = this.master = c.createGain(); m.gain.value = this.sound ? 0.8 : 0; m.connect(c.destination);
      const len = c.sampleRate * 2, b = this.noiseBuf = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const noise = (type, f, q) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const l = c.createBiquadFilter(); l.type = type; l.frequency.value = f; l.Q.value = q || 0.7; const g = c.createGain(); g.gain.value = 0; s.connect(l); l.connect(g); g.connect(m); s.start(); return { l, g }; };
      const osc = (type, lp) => { const o = c.createOscillator(); o.type = type; const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = lp; const g = c.createGain(); g.gain.value = 0; o.connect(l); l.connect(g); g.connect(m); o.start(); return { o, l, g }; };
      this.wind = noise('bandpass', 500); this.roar = noise('lowpass', 300); this.e1 = osc('sawtooth', 420); this.e2 = osc('triangle', 2600); this.roll = noise('lowpass', 120);
    }
    setSound(on) { this.sound = on; if (this.master) this.master.gain.value = on ? 0.8 : 0; }
    engine(sim, on) {
      const c = this.ctx; if (!c) return; const t = c.currentTime, S = (p, v) => p.setTargetAtTime(v, t, 0.12);
      if (!on) { for (const k of ['wind', 'roar', 'e1', 'e2', 'roll']) S(this[k].g.gain, 0); return; }
      const p = sim.thrust, v = sim.v / sim.spec.vMax, e = sim.spec.engine;
      S(this.wind.g.gain, 0.05 * v + (sim.onGround ? 0 : 0.03)); S(this.wind.l.frequency, 350 + 900 * v); S(this.roll.g.gain, sim.onGround ? Math.min(0.35, sim.v / 60) : 0);
      if (e === 'prop') { S(this.e1.o.frequency, 42 + p * 58); S(this.e1.g.gain, 0.09 + p * 0.1); S(this.e1.l.frequency, 260 + p * 500); S(this.e2.g.gain, 0); S(this.roar.g.gain, 0.04 + p * 0.06); }
      else { const J = e === 'jet'; S(this.e1.g.gain, J ? 0.03 * p : 0); S(this.e1.o.frequency, 55); S(this.e2.o.frequency, (J ? 500 : 330) + p * (J ? 1300 : 700)); S(this.e2.g.gain, 0.012 + p * 0.014); S(this.roar.g.gain, 0.12 + p * (J ? 0.5 : 0.3)); S(this.roar.l.frequency, 180 + p * (J ? 900 : 480)); }
    }
    tone(f, t0, d, type, vol) { const c = this.ctx; if (!c) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + t0; o.type = type || 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.22, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + d + 0.05); }
    puff(f, d, vol) { const c = this.ctx; if (!c) return; const s = c.createBufferSource(), l = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = this.noiseBuf; l.type = 'bandpass'; l.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); s.connect(l); l.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + d); }
    play(k, n) {
      if (k === 'ring') [0, 4, 7].forEach((q, i) => this.tone(660 * Math.pow(2, (q + (n || 0) % 6) / 12), i * 0.07, 0.35));
      if (k === 'star' || k === 'win') [0, 4, 7, 12, 7, 12, 16].forEach((q, i) => this.tone(523 * Math.pow(2, q / 12), i * 0.11, 0.45, 'triangle', 0.2));
      if (k === 'miss') this.tone(220, 0, 0.25, 'sine', 0.12);
      if (k === 'touchdown') { this.puff(1900, 0.35, 0.5); this.puff(140, 0.4, 0.9); }
      if (k === 'splash') this.puff(700, 1.0, 0.7);
      if (k === 'bump') this.puff(120, 0.5, 1);
      if (k === 'tap') this.tone(520, 0, 0.09, 'triangle', 0.14);
      if (k === 'gear') { this.puff(260, 1.4, 0.35); this.tone(130, 1.2, 0.12, 'square', 0.08); }
      if (k === 'beep') this.tone(880, 0, 0.14, 'sine', 0.2);
      if (k === 'go') this.tone(1320, 0, 0.4, 'sine', 0.2);
    }
    // urgent lines cut in; the others wait their turn and are dropped when stale
    speak(text, urgent) {
      if (!this.voice) return;
      if (N && N.speak) { N.speak(text, !!urgent); return; }
      const s = window.speechSynthesis; if (!s) return;
      if (urgent) s.cancel(); else if (s.pending) return;
      const u = new SpeechSynthesisUtterance(text); u.rate = 0.98; u.pitch = 1.1; s.speak(u);
    }
    hush() { if (N && N.speak) N.speak('', true); else if (window.speechSynthesis) window.speechSynthesis.cancel(); }
    pause(on) { if (this.ctx) on ? this.ctx.suspend() : this.ctx.resume(); if (on) this.hush(); }
  };
})();
