// Flight physics. Tilt sets the bank and the climb, throttle sets the speed,
// and the rudder is always coordinated automatically (turning is bank driven).
(function (root) {
  const FS = root.FS = root.FS || {};
  const D = Math.PI / 180, G = 9.81, clamp = FS.clamp, wrap = FS.wrap;

  class Sim {
    constructor(planeId, levelId, opts) {
      opts = opts || {};
      this.spec = FS.PLANES[planeId]; this.level = FS.LEVELS[levelId];
      this.manualFlaps = !!opts.manualFlaps;
      this.x = 0; this.y = 0; this.z = 0; this.v = 0;
      this.hdg = 0; this.bank = 0; this.gamma = 0; this.pitch = 0;
      this.throttle = 0; this.thrust = 0;
      this.flaps = 0.5; this.flapsCmd = 0.5; this.gear = 1; this.gearCmd = 1;
      this.onGround = true; this.landing = false; this.time = 0; this.airTime = 0;
      this.ail = 0; this.elev = 0; this.rud = 0; this.roll360 = 0;
      this.events = []; this.braking = false; this.wasAirborne = false;
      this.hGround = 0; this.vs = 0;
    }
    emit(type, data) { this.events.push(Object.assign({ type }, data)); }
    placeOnRunway(ap) {
      const a = -(ap.len / 2 - 60);
      this.x = ap.x + Math.sin(ap.hdg) * a; this.z = ap.z - Math.cos(ap.hdg) * a;
      this.y = ap.y + this.spec.gearHeight; this.hdg = ap.hdg; this.v = 0; this.bank = this.gamma = this.pitch = 0;
      this.onGround = true; this.throttle = 0; this.thrust = 0; this.gear = this.gearCmd = 1; this.flaps = this.flapsCmd = 0.5;
    }
    placeInAir(p, v, gamma) {
      this.x = p.x; this.y = p.y + this.spec.gearHeight; this.z = p.z; this.hdg = p.hdg; this.v = v;
      this.gamma = gamma || 0; this.bank = 0; this.onGround = false; this.wasAirborne = true; this.airTime = 0; this.roll360 = 0;
      this.throttle = this.thrust = this.throttleFor(v);
    }
    // Speed the plane settles at for a throttle position, and the reverse
    speedFor(thr) { const s = this.spec, f = 1 - 0.22 * this.flapsCmd; return FS.lerp(s.vStall * 0.8, s.vMax, Math.pow(thr, 0.9)) * f; }
    throttleFor(v, flaps) {
      const s = this.spec, f = 1 - 0.22 * (flaps === undefined ? this.flapsCmd : flaps);
      return clamp(Math.pow(clamp((v / f - s.vStall * 0.8) / (s.vMax - s.vStall * 0.8), 0, 1), 1 / 0.9), 0, 1);
    }
    // Flaps out means gentle handling, so landings are not twitchy in the jet
    get maxGamma() { const g = this.spec.maxGamma; return FS.lerp(g, Math.min(g, 9), this.flaps); }
    barrelRoll(dir) { if (!this.onGround && this.roll360 === 0 && this.hGround > 40) { this.roll360 = 0.0001 * (dir || 1); return true; } return false; }
    get aligned() { // lined up with a runway close ahead?
      for (const k in FS.AIRPORTS) {
        const ap = FS.AIRPORTS[k], l = FS.local(ap, this.x, this.z);
        const e = Math.abs(wrap(this.hdg - ap.hdg)), fwd = e < Math.PI / 2;
        const along = fwd ? l.along : -l.along;
        if (Math.min(e, Math.PI - e) < 35 * D && Math.abs(l.cross) < 420 && along > -ap.len / 2 - 4600 && along < ap.len / 2) return ap;
      }
      return null;
    }

    // input: {roll, pitch} each -1..1. guide: {bank, gamma, ff} in radians, or null
    step(dt, input, guide) {
      const s = this.spec, L = this.level;
      this.time += dt;
      this.thrust += (this.throttle - this.thrust) * Math.min(1, dt * 2.2);
      this.flaps += clamp(this.flapsCmd - this.flaps, -dt * 0.35, dt * 0.35);
      this.gear += clamp(this.gearCmd - this.gear, -dt * 0.45, dt * 0.45);
      const gy = FS.ground(this.x, this.z);
      this.hGround = this.y - s.gearHeight - gy;
      if (this.onGround) this.stepGround(dt, input); else this.stepAir(dt, input, guide);
      const c = Math.cos(this.gamma);
      this.vs = this.v * Math.sin(this.gamma);
      this.x += Math.sin(this.hdg) * this.v * c * dt;
      this.z -= Math.cos(this.hdg) * this.v * c * dt;
      this.y += this.vs * dt;
      // Control surfaces for the 3D model. Rudder follows the turn by itself.
      const k = Math.min(1, dt * 9);
      this.ail += (input.roll - this.ail) * k;
      this.elev += (input.pitch - this.elev) * k;
      this.rud += ((this.onGround ? input.roll : clamp(input.roll * 0.45 + this.bank / (s.maxBank * D) * 0.4, -1, 1)) - this.rud) * k;
    }

    stepGround(dt, input) {
      const s = this.spec, L = this.level, ap = FS.landable(this.x, this.z);
      const idle = this.throttle < 0.12;
      this.braking = idle && this.v > 0.5;
      const target = idle ? 0 : this.speedFor(this.thrust);
      if (idle) this.v = Math.max(0, this.v - s.brake * (this.v > 12 ? 1 : 0.6) * dt);
      else this.v += clamp((target - this.v) * 0.5, -s.brake * 0.5, s.accel * clamp(this.thrust * 1.15, 0, 1)) * dt;
      const loc = ap ? FS.local(ap, this.x, this.z) : null;
      const onRwy = ap && FS.onRunway(ap, this.x, this.z);
      if (!onRwy && this.v > 14) this.v -= 7 * dt; // grass is slow
      let turn = input.roll * 0.42 * clamp(this.v / 9, 0, 1) * (1 - 0.72 * clamp(this.v / s.vRotate, 0, 1));
      if (loc && L.assist) {
        const fwd = Math.abs(wrap(this.hdg - ap.hdg)) < Math.PI / 2, rh = fwd ? ap.hdg : ap.hdg + Math.PI, cr = fwd ? loc.cross : -loc.cross;
        const want = -clamp(cr / 90, -0.3, 0.3);
        turn += clamp(wrap(rh + want - this.hdg) * 0.9, -0.1, 0.1) * L.assist * 1.5 * clamp(this.v / 9, 0, 1);
        const al = fwd ? loc.along : -loc.along;
        if (al > ap.len / 2 + 120) this.v = Math.max(0, this.v - 14 * dt);
        if (Math.abs(loc.cross) > 125) { this.v = Math.max(0, this.v - 10 * dt); turn += Math.sign(-cr) * 0.3; }
      }
      if (!ap || (loc && Math.abs(loc.along) > ap.len / 2 + 320)) this.v = Math.max(0, this.v - 25 * dt);
      this.hdg = wrap(this.hdg + turn * dt);
      this.bank += (0 - this.bank) * Math.min(1, dt * 5);
      this.gamma = 0;
      this.y = FS.ground(this.x, this.z) + s.gearHeight;
      const pull = input.pitch > 0.12, fast = this.v > s.vRotate, rolling = this.throttle > 0.6;
      const noseUp = rolling && this.v > s.vRotate * 0.85 && input.pitch > 0 ? input.pitch * 7 * D : 0;
      this.pitch += (noseUp - this.pitch) * Math.min(1, dt * 2.5);
      if (rolling && fast && (pull || (L.copilot && this.v > s.vRotate * 1.35))) {
        this.onGround = false; this.airTime = 0; this.gamma = 1.5 * D; this.y += 0.05; this.wasAirborne = true;
        this.emit('liftoff');
      }
    }

    stepAir(dt, input, guide) {
      const s = this.spec, L = this.level;
      this.airTime += dt; this.braking = false;
      // ---- bank (ailerons) and coordinated turn (auto rudder) ----
      const maxB = s.maxBank * D * (L.id === 'ace' ? 1.2 : 1);
      let bankCmd = input.roll * maxB, gamCmd = input.pitch * this.maxGamma * D * (input.pitch < 0 ? 0.85 : 1);
      if (guide) {
        bankCmd += clamp(guide.bank, -16 * D, 16 * D) * L.assist;
        gamCmd += clamp(guide.gamma, -3.5 * D, 3.5 * D) * L.assist + guide.ff * L.ff;
      }
      if (L.gust) {
        const t = this.time, w = clamp(this.hGround / 60, 0.25, 1) * L.gust;
        bankCmd += (Math.sin(t * 1.3) + Math.sin(t * 2.9 + 1)) * 2.6 * D * w;
        gamCmd += (Math.sin(t * 1.7 + 2) + Math.sin(t * 3.3)) * 0.5 * D * w;
      }
      // Stay on the island
      const r = Math.hypot(this.x + 700, this.z + 3400);
      if (r > FS.WORLD_R) {
        const home = Math.atan2(-700 - this.x, -(-3400 - this.z));
        const e = wrap(home - this.hdg);
        if (Math.abs(e) > 0.5) { bankCmd = clamp(e * 1.5, -1, 1) * maxB; if (!this.edge) { this.edge = true; this.emit('edge'); } }
      } else this.edge = false;
      bankCmd = clamp(bankCmd, -maxB, maxB);
      if (this.hGround < 12) bankCmd = clamp(bankCmd, -12 * D, 12 * D); // wing tips clear of the ground
      this.bank += (bankCmd - this.bank) * Math.min(1, dt * s.rollResp);
      if (this.roll360) {
        this.roll360 += Math.sign(this.roll360) * dt * 4.4;
        if (Math.abs(this.roll360) >= 2 * Math.PI) this.roll360 = 0;
      }
      this.turnRate = s.turn * G * Math.tan(this.bank) / Math.max(this.v, s.vStall);
      this.hdg = wrap(this.hdg + this.turnRate * dt);

      // ---- climb and descent ----
      const land = FS.landable(this.x, this.z), stall = s.vStall * (1 - 0.12 * this.flaps);
      this.stalling = this.v < stall * 1.12;
      if (this.stalling) gamCmd = Math.min(gamCmd, 0) - clamp((stall * 1.12 - this.v) / stall * 60, 0, 9) * D;
      if (L.guard && !land && !this.aligned) {
        let need = -1;
        for (const t of [1.5, 3.5, 6, 9, 12, 16]) {
          const d = this.v * t, a = this.hdg + this.turnRate * Math.min(t, 6) / 2;
          const h = FS.ground(this.x + Math.sin(a) * d, this.z - Math.cos(a) * d) + 45 + s.gearHeight;
          need = Math.max(need, Math.atan2(h - this.y, d));
        }
        if (need > gamCmd) gamCmd = Math.min(need, 30 * D);
      } else if (L.guard && this.aligned && !land && this.hGround < 25) gamCmd = Math.max(gamCmd, 0); // not short of the runway
      if (land && L.flare && this.hGround < 26) {
        const sink = L.flare[0] + L.flare[1] * Math.max(0, this.hGround);
        gamCmd = Math.max(gamCmd, -sink / this.v);
        if (this.hGround < 8 && this.throttle < 0.25 && this.airTime > 5) gamCmd = Math.min(gamCmd, -0.9 / this.v); // settle, don't float
      }
      if (this.y > 1500) gamCmd = Math.min(gamCmd, 0);
      const resp = s.pitchResp * (this.hGround < 26 ? 1.8 : 1);
      this.gamma += (gamCmd - this.gamma) * Math.min(1, dt * resp);
      const aoa = clamp(5.5 * Math.pow(s.vRotate * 1.15 / Math.max(this.v, 10), 2) - 1.2 - 2.5 * this.flaps, -1.5, 9) * D;
      this.pitch += (this.gamma + aoa - this.pitch) * Math.min(1, dt * 5);

      if (L.guard && !land && this.hGround < 14) { // last resort cushion over hills and water
        this.y += (14 - this.hGround) * Math.min(1, dt * 6); this.gamma = Math.max(this.gamma, 4 * D);
        if (this.hGround < 3) this.y += 3 - this.hGround;
      }
      // ---- speed ----
      const target = this.speedFor(this.thrust);
      this.v += clamp((target - this.v) * 0.22, -s.accel * 0.75, s.accel) * dt - 0.25 * G * Math.sin(this.gamma) * dt;
      this.v = clamp(this.v, s.vStall * 0.7, s.vMax * 1.15);

      // ---- touching something ----
      if (this.hGround <= 0.02 && this.gamma <= 0.001) {
        if (land && Math.abs(this.bank) < 0.5) {
          const sink = -this.v * Math.sin(this.gamma), l = FS.local(land, this.x, this.z), rwy = FS.onRunway(land, this.x, this.z);
          const e = Math.abs(wrap(this.hdg - land.hdg)), off = Math.min(e, Math.PI - e) / D;
          if (sink > 5.5 && !L.flare) { this.gamma = 2.5 * D; this.y += 0.2; this.emit('bounce'); return; }
          this.onGround = true; this.roll360 = 0;
          this.emit('touchdown', { sink, cross: Math.abs(l.cross), runway: rwy, airport: land, angle: off });
        } else this.emit(FS.isWater(this.x, this.z) ? 'splash' : 'bump');
      }
    }
  }
  FS.Sim = Sim;
})(typeof window !== 'undefined' ? window : globalThis);
