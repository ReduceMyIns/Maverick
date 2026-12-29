// The view from the pilot's seat. The window frame and panel are painted once;
// needles, screens and the control wheel are redrawn about 20 times a second.
(function () {
  const FS = window.FS, clamp = FS.clamp, PI = Math.PI, D = PI / 180;
  const KT = 1.944, FT = 3.281;
  FS.KT = KT; FS.FT = FT;
  const circle = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, 2 * PI); };
  const rr = (c, x, y, w, h, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
  const text = (c, t, x, y, size, col, align, font) => { c.fillStyle = col; c.font = `${font ? '400' : '700'} ${size}px ${font || 'Lexend'}, sans-serif`; c.textAlign = align || 'center'; c.textBaseline = 'middle'; c.fillText(t, x, y); };

  function horizon(c, x, y, r, sim, round, sky, land) {
    c.save(); if (round) circle(c, x, y, r); else rr(c, x - r, y - r, 2 * r, 2 * r, r * 0.08); c.clip();
    c.translate(x, y); c.rotate(-sim.bank); const off = clamp(sim.pitch / D * r / 26, -r * 1.2, r * 1.2);
    c.fillStyle = sky; c.fillRect(-2 * r, -4 * r, 4 * r, 4 * r + off); c.fillStyle = land; c.fillRect(-2 * r, off, 4 * r, 4 * r);
    c.fillStyle = '#fff'; c.fillRect(-2 * r, off - 1.5, 4 * r, 3); for (const d of [-10, 10, -20, 20]) c.fillRect(-r * (Math.abs(d) / 60 + 0.1), off - d * r / 26 - 1, r * (Math.abs(d) / 30 + 0.2), 2);
    c.restore(); c.strokeStyle = '#ffc400'; c.lineWidth = Math.max(3, r * 0.06); c.beginPath(); c.moveTo(x - r * 0.6, y); c.lineTo(x - r * 0.2, y); c.lineTo(x, y + r * 0.13); c.lineTo(x + r * 0.2, y); c.lineTo(x + r * 0.6, y); c.stroke();
  }
  // Moving map with the plane in the middle, flying up the screen
  FS.drawMap = function (c, x, y, r, sim, coach, o) {
    o = Object.assign({ bg: '#0b2030', land: '#2c5a3c', line: '#ff5ad1', round: true }, o);
    const range = { cessna: 2600, jumbo: 5200, fighter: 6200 }[sim.spec.id], k = r / range;
    c.save(); if (o.round) circle(c, x, y, r); else rr(c, x - r, y - r, 2 * r, 2 * r, r * 0.08); c.fillStyle = o.bg; c.fill(); c.clip(); c.translate(x, y); c.rotate(-sim.hdg);
    const P = (wx, wz) => [(wx - sim.x) * k, (wz - sim.z) * k];
    if (coach && coach.route) { c.strokeStyle = o.line; c.lineWidth = Math.max(2, r * 0.035); c.beginPath(); coach.route.pts.forEach((p, i) => { if (i % 6) return; const q = P(p.x, p.z); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); c.stroke(); }
    for (const id in FS.AIRPORTS) { const a = FS.AIRPORTS[id], q = P(a.x, a.z); c.save(); c.translate(q[0], q[1]); c.rotate(a.hdg); c.fillStyle = '#fff'; const L = Math.max(a.len * k, r * 0.16); c.fillRect(-r * 0.035, -L / 2, r * 0.07, L); c.restore(); }
    if (coach && coach.route) { const g = coach.route.gates[coach.gate]; if (g) { const q = P(g.x, g.z); circle(c, q[0], q[1], r * 0.07); c.fillStyle = g.kind === 'land' ? '#25e06b' : '#ff8a00'; c.fill(); } }
    if (coach) for (const s of coach.stars) if (!s.got) { const q = P(s.x, s.z), d = Math.hypot(q[0], q[1]), f = d > r * 0.88 ? r * 0.88 / d : 1; circle(c, q[0] * f, q[1] * f, r * 0.055); c.fillStyle = '#ffc400'; c.fill(); }
    c.restore();
    c.fillStyle = '#fff'; c.strokeStyle = '#0b2030'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y - r * 0.15); c.lineTo(x + r * 0.1, y + r * 0.1); c.lineTo(x, y + r * 0.04); c.lineTo(x - r * 0.1, y + r * 0.1); c.closePath(); c.fill(); c.stroke();
  };

  FS.Cockpit = class {
    constructor(staticCanvas, liveCanvas) { this.a = staticCanvas; this.b = liveCanvas; this.id = null; }
    layout(id, w, h) {
      if (this.id === id && this.w === w && this.h === h) return;
      this.id = id; this.w = w; this.h = h; const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      for (const c of [this.a, this.b]) { c.width = w * dpr; c.height = h * dpr; c.style.width = w + 'px'; c.style.height = h + 'px'; c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0); }
      this.top = h * (id === 'fighter' ? 0.66 : 0.62); this.paint(this.a.getContext('2d'));
    }
    // Usable width for instruments, clear of the buttons (left) and throttle (right)
    get span() { const l = 104, r = 128; return { l, r: this.w - r, m: (l + this.w - r) / 2, w: this.w - l - r }; }
    paint(c) {
      const { w, h, top, id } = this, s = this.span; c.clearRect(0, 0, w, h);
      const frame = id === 'cessna' ? '#d9d2c3' : id === 'jumbo' ? '#59606a' : '#39424c', dash = id === 'cessna' ? '#2b2f36' : id === 'jumbo' ? '#767066' : '#20262d';
      if (id === 'fighter') { // canopy bow
        c.strokeStyle = '#2a323b'; c.lineWidth = w * 0.028; c.beginPath(); c.moveTo(-w * 0.02, h * 0.75); c.bezierCurveTo(w * 0.08, -h * 0.12, w * 0.92, -h * 0.12, w * 1.02, h * 0.75); c.stroke();
        c.strokeStyle = '#4b5764'; c.lineWidth = w * 0.006; c.stroke();
        c.fillStyle = 'rgba(4,34,24,.34)'; c.strokeStyle = 'rgba(190,220,210,.55)'; c.lineWidth = 3; const hw = Math.min(w * 0.17, h * 0.27); rr(c, s.m - hw, top - h * 0.43, hw * 2, h * 0.45, 14); c.fill(); c.stroke(); this.hud = { x: s.m, y: top - h * 0.22, w: hw, h: h * 0.2 };
      } else {
        c.fillStyle = frame; // side pillars and roof edge
        const pil = id === 'cessna' ? w * 0.055 : w * 0.07;
        c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(w, h); c.lineTo(w - pil * 1.5, h); c.lineTo(w - pil * 0.55, h * 0.09); c.quadraticCurveTo(w - pil * 0.7, h * 0.055, w - pil * 1.4, h * 0.05); c.lineTo(pil * 1.4, h * 0.05); c.quadraticCurveTo(pil * 0.7, h * 0.055, pil * 0.55, h * 0.09); c.lineTo(pil * 1.5, h); c.lineTo(0, h); c.closePath(); c.fill();
        c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 3; c.stroke();
        if (id === 'jumbo') { c.fillStyle = frame; c.beginPath(); c.moveTo(w * 0.7, 0); c.lineTo(w * 0.722, 0); c.lineTo(w * 0.75, top); c.lineTo(w * 0.72, top); c.fill(); }
        else { c.fillStyle = '#fff'; c.globalAlpha = 0.9; c.beginPath(); c.moveTo(0, h * 0.05); c.lineTo(w, h * 0.05); c.lineTo(w, h * 0.075); c.quadraticCurveTo(w / 2, h * 0.055, 0, h * 0.075); c.fill(); c.globalAlpha = 1; }
      }
      // Dashboard with a padded top edge
      const g = c.createLinearGradient(0, top, 0, h); g.addColorStop(0, dash); g.addColorStop(1, '#14171b'); c.fillStyle = g;
      c.beginPath(); c.moveTo(0, top + h * 0.05); c.quadraticCurveTo(w * 0.04, top, w * 0.14, top); c.lineTo(w * 0.86, top); c.quadraticCurveTo(w * 0.96, top, w, top + h * 0.05); c.lineTo(w, h); c.lineTo(0, h); c.fill();
      c.strokeStyle = '#0c0e11'; c.lineWidth = h * 0.024; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, top + h * 0.05); c.quadraticCurveTo(w * 0.04, top, w * 0.14, top); c.lineTo(w * 0.86, top); c.quadraticCurveTo(w * 0.96, top, w, top + h * 0.05); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.18)'; for (let x = s.l; x < s.r; x += 70) { circle(c, x, top + h * 0.032, 2); c.fill(); }
      const ph = h - top;
      if (id === 'cessna') {
        const r = Math.min(ph * 0.29, s.w / 11.2), y = top + ph * 0.17 + r; this.dials = [];
        ['speed', 'height', 'horizon', 'compass', 'map'].forEach((k, i) => {
          const x = s.m + (i - 2) * r * 2.22; this.dials.push({ k, x, y, r }); circle(c, x, y, r * 1.06); c.fillStyle = '#8b9097'; c.fill(); circle(c, x, y, r); c.fillStyle = '#0b0d10'; c.fill();
          const a0 = -135 * D, a1 = 135 * D, mark = (n, f, big) => { for (let j = 0; j <= n; j++) { const a = a0 + (a1 - a0) * j / n - PI / 2; c.strokeStyle = '#fff'; c.lineWidth = big ? 3 : 1.5; c.beginPath(); c.moveTo(x + Math.cos(a) * r * 0.93, y + Math.sin(a) * r * 0.93); c.lineTo(x + Math.cos(a) * r * (big ? 0.78 : 0.85), y + Math.sin(a) * r * (big ? 0.78 : 0.85)); c.stroke(); if (f) text(c, f(j), x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.2, '#fff'); } };
          if (k === 'speed') { const sp = FS.PLANES.cessna, A = v => a0 + (a1 - a0) * v * KT / 140 - PI / 2; c.lineWidth = r * 0.09; c.strokeStyle = '#25e06b'; c.beginPath(); c.arc(x, y, r * 0.93, A(sp.vRotate), A(sp.vCruise * 1.05)); c.stroke(); c.strokeStyle = '#d7263d'; c.beginPath(); c.arc(x, y, r * 0.93, A(sp.vMax), a1 - PI / 2); c.stroke(); mark(7, j => j * 20, true); }
          if (k === 'height') mark(8, j => j * 2, true);
        });
      } else if (id === 'jumbo') {
        const S = Math.min(ph * 0.74, s.w * 0.27), y = top + ph * 0.12; this.scr = [];
        [['pfd', -1], ['eng', 0], ['map', 1]].forEach(q => { const x = s.m + q[1] * S * 1.16; this.scr.push({ k: q[0], x, y: y + S / 2, s: S }); c.fillStyle = '#23272c'; rr(c, x - S / 2 - 7, y - 7, S + 14, S + 14, 12); c.fill(); c.fillStyle = '#05070a'; rr(c, x - S / 2, y, S, S, 6); c.fill(); });
        c.fillStyle = '#3a3f46'; rr(c, s.m - S * 0.9, top - h * 0.03, S * 1.8, h * 0.05, 8); c.fill();
      } else {
        const S = Math.min(ph * 0.84, s.w * 0.24), y = top + ph * 0.13; this.scr = [];
        [['map', -1], ['jet', 1]].forEach(q => { const x = s.m + q[1] * S * 1.2; this.scr.push({ k: q[0], x, y: y + S / 2, s: S }); c.fillStyle = '#11151a'; rr(c, x - S / 2 - 12, y - 12, S + 24, S + 24, 10); c.fill(); c.fillStyle = '#6f7b88'; for (let i = 0; i < 4; i++) for (const e of [-1, 1]) { rr(c, x + e * (S / 2 + 6) - 4, y + S * (0.14 + i * 0.22), 8, S * 0.1, 2); c.fill(); } c.fillStyle = '#021208'; c.fillRect(x - S / 2, y, S, S); });
      }
    }
    draw(sim, coach, input) {
      const c = this.b.getContext('2d'), { w, h, top, id } = this, s = this.span, ph = h - top; c.clearRect(0, 0, w, h);
      const kt = sim.v * KT, ft = Math.max(0, sim.hGround * FT);
      if (id === 'cessna') {
        const needle = (d, a, col, l, wd) => { c.save(); c.translate(d.x, d.y); c.rotate(a); c.fillStyle = col; c.beginPath(); c.moveTo(-wd, d.r * 0.12); c.lineTo(0, -d.r * l); c.lineTo(wd, d.r * 0.12); c.fill(); c.restore(); circle(c, d.x, d.y, d.r * 0.09); c.fillStyle = '#c9ced5'; c.fill(); };
        for (const d of this.dials) {
          if (d.k === 'speed') { needle(d, (-135 + 270 * clamp(kt / 140, 0, 1)) * D, '#fff', 0.76, d.r * 0.06); text(c, 'speed', d.x, d.y + d.r * 0.68, d.r * 0.19, '#fff'); }
          if (d.k === 'height') { needle(d, (-135 + 270 * clamp(ft / 1600, 0, 1)) * D, '#ffc400', 0.76, d.r * 0.06); text(c, 'height', d.x, d.y + d.r * 0.68, d.r * 0.19, '#fff'); }
          if (d.k === 'horizon') horizon(c, d.x, d.y, d.r * 0.95, sim, true, '#3d9be0', '#8a5a2b');
          if (d.k === 'map') FS.drawMap(c, d.x, d.y, d.r * 0.95, sim, coach);
          if (d.k === 'compass') { c.save(); c.translate(d.x, d.y); c.rotate(-sim.hdg); ['N', 'E', 'S', 'W'].forEach((t, i) => { c.save(); c.rotate(i * PI / 2); text(c, t, 0, -d.r * 0.68, d.r * 0.3, i ? '#fff' : '#ff6b5e'); c.restore(); }); for (let i = 0; i < 12; i++) { c.rotate(PI / 6); c.fillStyle = '#9aa3ad'; if (i % 3 !== 2) c.fillRect(-1, -d.r * 0.92, 2, d.r * 0.16); } c.restore(); c.fillStyle = '#ffc400'; c.beginPath(); c.moveTo(d.x, d.y - d.r * 0.34); c.lineTo(d.x + d.r * 0.2, d.y + d.r * 0.26); c.lineTo(d.x, d.y + d.r * 0.12); c.lineTo(d.x - d.r * 0.2, d.y + d.r * 0.26); c.fill(); }
        }
        this.yoke(c, s.m, h * 0.985 + input.pitch * -ph * 0.05, ph * 0.36, sim.ail, '#1d2025', '#ffc400');
      } else if (id === 'jumbo') {
        for (const q of this.scr) {
          const S = q.s, x = q.x, y = q.y;
          if (q.k === 'pfd') {
            horizon(c, x, y, S * 0.3, sim, false, '#2f8be0', '#8a5a2b');
            c.fillStyle = '#262d36'; c.fillRect(x - S * 0.48, y - S * 0.4, S * 0.15, S * 0.8); c.fillRect(x + S * 0.33, y - S * 0.4, S * 0.15, S * 0.8);
            c.fillStyle = '#000'; c.strokeStyle = '#fff'; c.lineWidth = 1.5; for (const e of [-1, 1]) { c.fillRect(x + e * S * 0.405 - S * 0.09, y - S * 0.065, S * 0.18, S * 0.13); c.strokeRect(x + e * S * 0.405 - S * 0.09, y - S * 0.065, S * 0.18, S * 0.13); }
            text(c, Math.round(kt), x - S * 0.405, y, S * 0.082, '#fff'); text(c, Math.round(ft / 10) * 10, x + S * 0.405, y, S * 0.07, '#fff'); text(c, 'speed', x - S * 0.405, y - S * 0.33, S * 0.046, '#8fd3ff'); text(c, 'height', x + S * 0.405, y - S * 0.33, S * 0.046, '#8fd3ff');
          } else if (q.k === 'map') FS.drawMap(c, x, y, S * 0.47, sim, coach, { round: false, bg: '#04121c' });
          else {
            for (const e of [-1, 1]) { const X = x + e * S * 0.22, Y = y - S * 0.2, R = S * 0.16; c.lineWidth = S * 0.03; c.strokeStyle = '#3b444f'; c.beginPath(); c.arc(X, Y, R, 0.75 * PI, 2.25 * PI); c.stroke(); c.strokeStyle = '#25e06b'; c.beginPath(); c.arc(X, Y, R, 0.75 * PI, (0.75 + 1.5 * clamp(0.1 + sim.thrust * 0.9, 0, 1)) * PI); c.stroke(); text(c, Math.round(20 + sim.thrust * 80), X, Y, S * 0.09, '#fff'); }
            text(c, 'engines', x, y + S * 0.0, S * 0.055, '#8fd3ff');
            text(c, 'wheels', x - S * 0.22, y + S * 0.13, S * 0.055, '#8fd3ff'); text(c, 'flaps', x + S * 0.22, y + S * 0.13, S * 0.055, '#8fd3ff');
            const gc = sim.gear > 0.97 ? '#25e06b' : sim.gear < 0.03 ? '#3b444f' : '#ffb000'; for (const p of [[0, -1], [-1, 1], [1, 1]]) { circle(c, x - S * 0.22 + p[0] * S * 0.07, y + S * 0.29 + p[1] * S * 0.05, S * 0.036); c.fillStyle = gc; c.fill(); }
            c.save(); c.translate(x + S * 0.16, y + S * 0.27); c.fillStyle = '#dfe5ea'; c.fillRect(-S * 0.06, -S * 0.015, S * 0.1, S * 0.03); c.translate(S * 0.05, 0); c.rotate(sim.flaps * 0.8); c.fillStyle = '#25e06b'; c.fillRect(0, -S * 0.013, S * 0.11, S * 0.026); c.restore();
          }
        }
        this.yoke(c, s.m, h * 1.0 + input.pitch * -ph * 0.05, ph * 0.33, sim.ail, '#2a2d31', '#e8ecf0');
      } else {
        const H = this.hud, G = '#8dffb4'; c.save(); rr(c, H.x - H.w + 6, H.y - H.h, H.w * 2 - 12, H.h * 2, 10); c.clip(); c.strokeStyle = c.fillStyle = G; c.lineWidth = 2.5;
        c.save(); c.translate(H.x, H.y); c.rotate(-sim.bank); const k = H.h / (14 * D); for (let d = -30; d <= 30; d += 10) { const y = (sim.pitch - d * D) * k; if (Math.abs(y) > H.h * 1.3) continue; const l = d ? H.w * 0.3 : H.w * 0.62; c.beginPath(); c.moveTo(-l, y); c.lineTo(-l * 0.4, y); c.moveTo(l * 0.4, y); c.lineTo(l, y); c.stroke(); if (d) text(c, Math.abs(d), l + 14, y, 13, G); } c.restore();
        const vy = clamp((sim.pitch - sim.gamma) * k, -H.h * 0.8, H.h * 0.8); circle(c, H.x, H.y + vy, 8); c.stroke(); c.beginPath(); c.moveTo(H.x - 22, H.y + vy); c.lineTo(H.x - 8, H.y + vy); c.moveTo(H.x + 8, H.y + vy); c.lineTo(H.x + 22, H.y + vy); c.moveTo(H.x, H.y + vy - 8); c.lineTo(H.x, H.y + vy - 17); c.stroke();
        text(c, Math.round(kt), H.x - H.w * 0.72, H.y - H.h * 0.72, 22, G); text(c, 'speed', H.x - H.w * 0.72, H.y - H.h * 0.5, 13, G); text(c, Math.round(ft / 10) * 10, H.x + H.w * 0.7, H.y - H.h * 0.72, 22, G); text(c, 'height', H.x + H.w * 0.7, H.y - H.h * 0.5, 13, G); c.restore();
        for (const q of this.scr) {
          const S = q.s; if (q.k === 'map') FS.drawMap(c, q.x, q.y, S / 2, sim, coach, { round: false, bg: '#021208', line: '#25e06b' });
          else { c.save(); c.translate(q.x, q.y); c.strokeStyle = G; c.fillStyle = 'rgba(109,255,160,.14)'; c.lineWidth = 2; const u = S * 0.4; c.beginPath(); [[0, -1], [0.13, -0.55], [0.2, -0.2], [0.85, 0.35], [0.85, 0.55], [0.25, 0.5], [0.45, 0.85], [0.1, 0.8], [-0.1, 0.8], [-0.45, 0.85], [-0.25, 0.5], [-0.85, 0.55], [-0.85, 0.35], [-0.2, -0.2], [-0.13, -0.55]].forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p[0] * u, p[1] * u)); c.closePath(); c.fill(); c.stroke(); const gc = sim.gear > 0.97 ? '#25e06b' : sim.gear < 0.03 ? '#12351f' : '#ffb000'; for (const p of [[0, -0.5], [-0.24, 0.3], [0.24, 0.3]]) { circle(c, p[0] * u, p[1] * u, S * 0.04); c.fillStyle = gc; c.fill(); } text(c, 'wheels', -S * 0.3, -S * 0.4, S * 0.075, G); c.restore(); }
        }
        // Side stick
        c.save(); c.translate(s.m, h * 1.05); c.rotate(sim.ail * 0.35); const l = ph * 0.72 * (1 - input.pitch * 0.12); c.fillStyle = '#15181c'; rr(c, -ph * 0.05, -l * 0.7, ph * 0.1, l, 8); c.fill(); c.fillStyle = '#23282e'; rr(c, -ph * 0.085, -l * 1.02, ph * 0.17, l * 0.5, ph * 0.07); c.fill(); circle(c, 0, -l * 0.92, ph * 0.035); c.fillStyle = '#d7263d'; c.fill(); c.restore();
      }
    }
    yoke(c, x, y, r, turn, col, hub) {
      c.save(); c.translate(x, y); c.fillStyle = '#4b5058'; c.fillRect(-r * 0.12, -r * 0.1, r * 0.24, r); c.rotate(turn * 1.0); c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineCap = c.lineJoin = 'round';
      const path = () => { c.beginPath(); c.moveTo(-r * 1.35, -r * 0.95); c.quadraticCurveTo(-r * 1.55, -r * 0.1, -r * 1.1, r * 0.1); c.lineTo(r * 1.1, r * 0.1); c.quadraticCurveTo(r * 1.55, -r * 0.1, r * 1.35, -r * 0.95); };
      c.lineWidth = r * 0.42; path(); c.stroke(); c.strokeStyle = col; c.lineWidth = r * 0.32; path(); c.stroke(); c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = r * 0.06; path(); c.stroke();
      circle(c, 0, r * 0.05, r * 0.34); c.fillStyle = col; c.fill(); text(c, 'M', 0, r * 0.07, r * 0.4, hub, 'center', 'Bungee'); circle(c, -r * 1.33, -r * 0.92, r * 0.1); c.fillStyle = '#d7263d'; c.fill(); c.restore();
    }
  };
})();
