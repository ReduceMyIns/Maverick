// Tilt steering. Fire Kids tablets have an accelerometer but no gyroscope, so
// tilt is worked out from the direction of gravity.
(function (root) {
  const FS = root.FS, clamp = FS.clamp, D = Math.PI / 180;
  // Gravity in screen axes (x right, y up, z out of the screen) to angles
  FS.tiltAngles = (x, y, z) => ({ roll: Math.atan2(-x, Math.hypot(y, z)) / D, pitch: Math.atan2(z, y) / D });
  FS.toScreen = (x, y, z, rot) => rot === 90 ? [-y, x, z] : rot === 180 ? [-x, -y, z] : rot === 270 ? [y, -x, z] : [x, y, z];
  const curve = (deg, full) => { const s = Math.sign(deg), a = Math.max(0, Math.abs(deg) - 1.8) / full; return s * Math.min(1, a * (0.72 + 0.28 * Math.min(1, a))); };
  FS.tiltToStick = (a, zero, sens, flip) => {
    const k = { gentle: 1.3, normal: 1, quick: 0.75 }[sens] || 1; let dp = zero.pitch - a.pitch; dp = (dp + 540) % 360 - 180; // lean the top towards you = nose up
    return { roll: curve(a.roll - zero.roll, 27 * k), pitch: curve(dp, 19 * k) * (flip ? -1 : 1) };
  };
  if (!root.document) return;

  FS.Input = class {
    constructor(opts) {
      this.o = opts; this.g = null; this.zero = { roll: 0, pitch: 45 }; this.roll = 0; this.pitch = 0; this.stick = { roll: 0, pitch: 0 }; this.keys = {}; this.lastTilt = -1e9;
      const ios = /iPad|iPhone/.test(navigator.userAgent) ? -1 : 1;
      this.onMotion = e => { const a = e.accelerationIncludingGravity; if (!a || a.x === null) return; const r = ((screen.orientation ? screen.orientation.angle : window.orientation || 0) + 360) % 360; this.feed(...FS.toScreen(a.x * ios, a.y * ios, a.z * ios, r)); };
      window.addEventListener('devicemotion', this.onMotion);
      window.addEventListener('keydown', e => { this.keys[e.key] = 1; }); window.addEventListener('keyup', e => { this.keys[e.key] = 0; });
    }
    ask() { const M = window.DeviceMotionEvent; if (M && M.requestPermission) M.requestPermission().catch(() => {}); }
    feed(x, y, z) { if (Math.hypot(x, y, z) < 2) return; this.lastTilt = performance.now(); if (!this.g) this.g = [x, y, z]; else { this.g[0] += (x - this.g[0]) * 0.4; this.g[1] += (y - this.g[1]) * 0.4; this.g[2] += (z - this.g[2]) * 0.4; } }
    poll() { const N = window.Tablet; if (N && N.gravity) { const s = N.gravity(); if (s) { const p = s.split(','); this.feed(+p[0], +p[1], +p[2]); } } }
    get hasTilt() { return performance.now() - this.lastTilt < 1500; }
    get usingStick() { return this.o.stick || !this.hasTilt; }
    calibrate() { if (this.g) { const a = FS.tiltAngles(...this.g); this.zero = { roll: clamp(a.roll, -12, 12), pitch: a.pitch }; } this.roll = this.pitch = 0; }
    update(dt) {
      this.poll(); let t = { roll: 0, pitch: 0 };
      if (!this.usingStick) t = FS.tiltToStick(FS.tiltAngles(...this.g), this.zero, this.o.sens, this.o.flip); else t = { roll: this.stick.roll, pitch: this.stick.pitch * (this.o.flip ? -1 : 1) };
      const K = this.keys; if (K.ArrowLeft || K.a) t.roll = -0.8; if (K.ArrowRight || K.d) t.roll = 0.8; if (K.ArrowDown || K.s) t.pitch = 0.7; if (K.ArrowUp || K.w) t.pitch = -0.7;
      const k = Math.min(1, dt * 11); this.roll += (t.roll - this.roll) * k; this.pitch += (t.pitch - this.pitch) * k;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
