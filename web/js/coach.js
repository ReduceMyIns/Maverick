// The coach: decides which step of the flight Maverick is on, what to say,
// where the throttle should be, and how the invisible co-pilot helps.
(function (root) {
  const FS = root.FS = root.FS || {};
  const D = Math.PI / 180, clamp = FS.clamp, wrap = FS.wrap;

  // t: big words on screen. v: what the voice says. i: picture.
  const say = (t, v, i) => ({ t, v: v || t, i });
  const S = FS.LINES = {
    power: say('Push the throttle up!', 'Push the throttle all the way up!', 'throttleUp'),
    steer: say('Stay on the line', 'Here we go! Tilt left and right to stay on the white line.', 'tiltLR'),
    rotate: say('Tilt back!', 'Tilt the tablet back to take off!', 'tiltBack'),
    airborne: say('You are flying!', 'You are flying, Maverick!', 'star'),
    gearUp: say('Wheels up!', 'Press the wheels button to tuck the wheels away.', 'gear'),
    gearDown: say('Wheels down!', 'Press the wheels button to put the wheels down.', 'gear'),
    gearAuto: say('Co-pilot put the wheels down', 'I put the wheels down for you, Captain.', 'gear'),
    flapsUp: say('Flaps going up', 'Flaps going up.', 'flaps'),
    flapsDown: say('Flaps going down', 'Flaps going down. They help us fly slowly.', 'flaps'),
    flapsUpBtn: say('Flaps up!', 'Press the flaps button to put the flaps up.', 'flaps'),
    flapsDownBtn: say('Flaps down!', 'Press the flaps button to put the flaps down.', 'flaps'),
    rings: say('Fly through the rings', 'Tilt to fly through the rings!', 'ring'),
    cruise: say('Throttle to green', 'Move the throttle to the green mark.', 'throttle'),
    left: say('Tilt left', 'Tilt left.', 'tiltLeft'),
    right: say('Tilt right', 'Tilt right.', 'tiltRight'),
    up: say('Tilt back', 'Tilt back to go up.', 'tiltBack'),
    down: say('Tilt forward', 'Tilt forward to go down.', 'tiltFwd'),
    level: say('Hold it flat', 'Now hold it flat.', 'level'),
    approach: say('Time to land!', 'I can see the runway! Slow down. Move the throttle to the green mark.', 'throttle'),
    follow: say('Follow the green gates', 'Fly through the green gates, down to the runway.', 'gate'),
    flare: say('Tilt back a little', 'Throttle all the way down, and tilt back a little.', 'throttleDown'),
    brake: say('Throttle down to stop', 'Touchdown! Pull the throttle all the way down to stop.', 'throttleDown'),
    slow: say('Too slow!', 'Too slow! Push the throttle up.', 'throttleUp'),
    ground: say('Go up!', 'We are getting low. Tilt back to go up.', 'tiltBack'),
    copThr: say('Co-pilot is helping', 'I will help with the throttle.', 'throttle'),
    around: say('Let us go around', 'We are too high to land. That is okay, pilots do this too. Let us try again.', 'loop'),
    splash: say('Splash!', 'Splash! Let us try that again.', 'loop'),
    bump: say('Oopsie!', 'Oopsie, that was the ground. Let us try that again.', 'loop'),
    bounce: say('Boing!', 'Boing! That was bouncy. Hold it steady.', 'level'),
    edge: say('Turning back', 'That is the end of the map. Turning back to the island.', 'loop'),
    star: say('You found a star!', 'You found a gold star!', 'star'),
    allStars: say('All the stars!', 'Wow Maverick, you found all the stars!', 'star'),
    free: say('Fly anywhere!', 'Push the throttle up, then tilt back to take off. Go and find the gold stars!', 'throttleUp'),
    freeAir: say('Find the gold stars', 'Fly anywhere you like. Can you find the gold stars?', 'star'),
    land: say('Land the plane', 'You are the captain! Follow the green gates and land on the runway.', 'gate')
  };
  const CHEERS = ['Great flying!', 'Got it!', 'Perfect!', 'Nice one, Maverick!', 'Woo hoo!', 'Bullseye!'];

  class Coach {
    constructor(sim, planeId, levelId, mission) {
      this.sim = sim; this.planeId = planeId; this.level = FS.LEVELS[levelId]; this.mission = mission;
      this.route = mission === 'free' ? null : FS.makeRoute(planeId, levelId);
      this.s = 0; this.gate = 0; this.hits = 0; this.missed = 0; this.seen = 0;
      this.phase = ''; this.t = 0; this.pt = 0; this.out = [];
      this.target = null; this.need = null; this.done = null;
      this.lastTip = -99; this.bad = 0; this.badKind = null; this.idleT = 0; this.lift = null; this.tries = 0;
      this.stars = mission === 'free' ? FS.STARS.map(p => Object.assign({ got: false }, p)) : [];
      this.once = {}; this.hint = null; this.gearAsked = -1; this.pending = [];
      this.throttleHeld = false; this.copMove = false;
      if (mission === 'land') {
        const q = Math.max(this.route.sFinal - sim.spec.vApproach * 9, 0);
        sim.gear = sim.gearCmd = 0; if (!sim.spec.retract) sim.gear = sim.gearCmd = 1;
        sim.flaps = sim.flapsCmd = 0;
        sim.placeInAir(this.route.at(q), sim.spec.vApproach * 1.25, 0);
        this.s = q; while (this.gate < this.route.gates.length && this.route.gates[this.gate].s < q + 60) this.gate++;
        this.firstGate = this.gate;
        this.setPhase('approach'); this.speak(S.land, true);
      } else {
        sim.placeOnRunway(FS.AIRPORTS.home); this.firstGate = 0;
        this.setPhase('power'); this.speak(mission === 'free' ? S.free : S.power, true);
      }
      this.total = this.route ? this.route.gates.length - this.firstGate : 0;
    }
    setPhase(p) { this.phase = p; this.pt = 0; this.idleT = 0; this.bad = 0; }
    speak(line, urgent) { this.out.push({ line, urgent: !!urgent }); this.lastSay = this.t; }
    say1(key, line, urgent) { if (!this.once[key]) { this.once[key] = 1; this.speak(line || S[key], urgent); return true; } return false; }
    later(delay, fn) { this.pending.push({ at: this.t + delay, fn }); }
    get final() { return this.route && (this.phase === 'approach' || this.phase === 'glide' || this.phase === 'flare'); }

    // What the plane should be doing to follow the route
    guide() {
      const m = this.sim, r = this.route;
      if (!r || m.onGround || this.phase === 'rollout') return null;
      const look = clamp(m.v * 3.6, 110, 600), p = r.at(this.s + look);
      const dx = p.x - m.x, dz = p.z - m.z, e = wrap(Math.atan2(dx, -dz) - m.hdg);
      const bank = clamp(Math.atan(m.v * e * 0.75 / 9.81 / m.spec.turn), -45 * D, 45 * D);
      const gamma = clamp(Math.atan2(p.y + m.spec.gearHeight - m.y, Math.hypot(dx, dz)), -9 * D, 14 * D);
      const onSlope = this.s + m.v > r.sFinal, ff = onSlope ? -FS.GLIDE : 0;
      return { bank, gamma: gamma - ff, ff, rawGamma: gamma };
    }

    update(dt) {
      const m = this.sim, sp = m.spec, r = this.route;
      this.t += dt; this.pt += dt;
      for (const q of this.pending.filter(q => q.at <= this.t)) q.fn();
      this.pending = this.pending.filter(q => q.at > this.t);
      if (r) this.track();
      this.need = null; this.target = null; this.hint = null;
      const g = this.guide(); this.g = g;

      for (const ev of m.events) this.onEvent(ev);
      m.events.length = 0;

      switch (this.phase) {
        case 'power':
          this.target = 1; this.hint = 'throttleUp';
          if (m.throttle > 0.85) { this.setPhase('roll'); this.speak(S.steer); }
          else this.nag(7, S.power);
          break;
        case 'roll':
          this.target = 1; this.hint = 'tiltLR';
          if (m.throttle < 0.6) this.nag(4, S.power);
          if (m.v > sp.vRotate) { this.setPhase('rotate'); this.speak(S.rotate, true); }
          break;
        case 'rotate':
          this.target = 1; this.hint = 'tiltBack'; this.need = { pitch: 1, roll: 0 };
          this.nag(3.5, S.rotate);
          break;
        case 'climb':
          if (r) this.steerHelp(g);
          if (m.hGround > 30) this.cleanUp();
          if (r && (this.s > r.gates[0].s - m.v * 5 || this.pt > 12)) { this.setPhase('rings'); this.speak(S.rings); this.later(5, () => { if (this.phase === 'rings') this.speak(S.cruise); }); }
          if (!r && this.pt > 7) { this.setPhase('free'); this.speak(S.freeAir); }
          break;
        case 'rings':
          this.cleanUp();
          this.target = m.throttleFor(sp.vCruise, 0);
          this.steerHelp(g); this.throttleHelp();
          if (this.s > r.sFinal - sp.vApproach * 11) { this.setPhase('approach'); this.speak(S.approach, true); }
          break;
        case 'approach':
        case 'glide':
          this.target = m.throttleFor(sp.vApproach * 1.06, 1);
          this.getReady(); this.steerHelp(g); this.throttleHelp();
          if (this.phase === 'approach' && this.s > r.sFinal - m.v * 3) { this.setPhase('glide'); this.speak(S.follow); }
          if (m.hGround < 16 && FS.landable(m.x, m.z)) { this.setPhase('flare'); this.speak(S.flare, true); }
          break;
        case 'flare':
          this.target = 0; this.hint = 'throttleDown';
          if (this.level.copilot && this.pt > 2.5) this.moveThrottle(0, dt);
          if (!this.level.flare && m.hGround > 0) { // Ace flares by hand: show how much to pull
            const want = -(1 + 0.22 * m.hGround) / m.v;
            this.need = { roll: g ? clamp(g.bank / (m.spec.maxBank * D), -0.3, 0.3) : 0, pitch: clamp((want - (g ? g.ff * this.level.ff : 0)) / (m.maxGamma * D), -1, 1) };
          }
          if (m.hGround > 45) this.setPhase('glide');
          break;
        case 'rollout':
          this.target = 0; this.hint = 'throttleDown';
          if (m.throttle > 0.12) { this.nag(4, S.brake); if (this.level.copilot && this.pt > 3) this.moveThrottle(0, dt); }
          if (m.v < 1.5) this.finish();
          break;
        case 'free': this.free(dt); break;
      }
      // Missed the runway: go around
      if (r && !m.onGround && this.final && this.s > r.total - 330) { this.speak(S.around, true); this.retry(); }
      if (r && !m.onGround && this.final && m.hGround > 120 && this.s > r.sThresh) { this.speak(S.around, true); this.retry(); }
      this.safety(dt);
      this.checkStars();
    }

    track() {
      const m = this.sim, r = this.route;
      let best = 1e18, bs = this.s;
      for (let q = this.s - 50; q < this.s + 400; q += 25) {
        const p = r.at(q), d = (p.x - m.x) ** 2 + (p.z - m.z) ** 2;
        if (d < best) { best = d; bs = q; }
      }
      const a = r.at(bs); // refine along the heading
      this.s = clamp(bs + clamp((m.x - a.x) * Math.sin(a.hdg) - (m.z - a.z) * Math.cos(a.hdg), -25, 25), this.s, r.total);
      this.off = Math.sqrt(best);
      while (this.gate < r.gates.length && this.s >= r.gates[this.gate].s) {
        const g = r.gates[this.gate], d = Math.hypot(g.x - m.x, g.y + m.spec.gearHeight - m.y, g.z - m.z) - Math.abs(this.s - g.s) * 0.5;
        g.hit = d < g.r * 1.2; g.passed = true; this.gate++;
        if (m.onGround) continue;
        if (g.hit) {
          this.hits++; this.out.push({ fx: 'ring', gate: g });
          if (this.hits % 3 === 0 && this.t - this.lastSay > 3) { const c = CHEERS[(this.hits / 3 - 1) % CHEERS.length]; this.speak(say(c, c, 'star')); }
        } else { this.missed++; this.out.push({ fx: 'miss', gate: g }); }
      }
    }

    // Say which way to tilt, but only when the plane is really drifting
    steerHelp(g) {
      if (!g) return;
      const m = this.sim, L = this.level, maxB = m.spec.maxBank * D * (L.id === 'ace' ? 1.2 : 1);
      // The tilt to hold right now, after what the co-pilot already does
      const roll = clamp((g.bank - clamp(g.bank, -16 * D, 16 * D) * L.assist) / maxB, -1, 1);
      const pit = clamp((g.rawGamma - g.ff * L.ff - clamp(g.gamma, -3.5 * D, 3.5 * D) * L.assist) / (m.maxGamma * D), -1, 1);
      const dr = roll - m.ail, dp = pit - m.elev, tol = this.final && !L.assist ? 0.13 : 0.24;
      let kind = null;
      if (Math.abs(dr) > tol) kind = Math.abs(roll) < 0.15 ? 'level' : dr > 0 ? 'right' : 'left';
      if (Math.abs(dp) > tol + 0.02 && Math.abs(dp) > Math.abs(dr)) kind = Math.abs(pit) < 0.12 ? 'level' : dp > 0 ? 'up' : 'down';
      if (kind) this.need = { roll: Math.abs(roll) < 0.05 ? 0 : roll, pitch: Math.abs(pit) < 0.05 ? 0 : pit };
      if (kind && kind === this.badKind) this.bad += 1 / 60; else { this.bad = 0; this.badKind = kind; }
      if (this.bad > 1.3 && this.t - this.lastTip > 7 && this.t - this.lastSay > 2.5) { this.lastTip = this.t; this.speak(S[kind]); }
      if (this.off > 1400 && this.pt > 5) { this.speak(S.around, true); this.retry(); }
    }
    throttleHelp() {
      const m = this.sim, e = Math.abs(m.throttle - this.target);
      if (e > 0.13) {
        this.idleT += 1 / 60;
        if (!this.need) this.hint = m.throttle < this.target ? 'throttleUp' : 'throttleDown';
        if (this.level.copilot && this.idleT > (this.final ? 5 : 11) && !this.throttleHeld) {
          if (!this.copMove) { this.copMove = true; this.speak(S.copThr); }
        }
      } else if (e < 0.03) { this.idleT = 0; this.copMove = false; }
      if (this.copMove && !this.throttleHeld) this.moveThrottle(this.target, 1 / 60);
    }
    moveThrottle(to, dt) { if (this.throttleHeld) return; const m = this.sim; m.throttle += clamp(to - m.throttle, -dt * 0.45, dt * 0.45); }
    nag(every, line) { if (this.t - this.lastSay > every) this.speak(line); }

    // After take-off: wheels and flaps up. Before landing: down again.
    cleanUp() {
      const m = this.sim;
      if (m.spec.retract && m.gearCmd === 1 && m.hGround > 30) {
        this.want = 'gearUp';
        if (this.say1('gearUp')) this.gearT = this.t;
        else if (this.t - this.gearT > 14) this.say1('gearUp2', S.gearUp);
      } else if (m.flapsCmd > 0 && m.hGround > 55) {
        if (m.manualFlaps) { this.want = 'flapsUp'; this.say1('flapsUp', S.flapsUpBtn); }
        else if (this.t - this.lastSay > 2.5) { m.flapsCmd = 0; this.say1('flapsUp'); }
      } else this.want = null;
    }
    getReady() {
      const m = this.sim, r = this.route;
      if (m.spec.retract && m.gearCmd === 0) {
        this.want = 'gearDown';
        if (this.t - this.lastSay > 3.2 && this.say1('gearDown')) this.gearT = this.t;
        else if (this.once.gearDown && this.t - this.gearT > 9 || (r && this.s > r.sTouch - m.v * 14)) { m.gearCmd = 1; this.speak(S.gearAuto); }
      } else if (m.flapsCmd < 1 && !m.flapsLock) {
        if (m.manualFlaps) {
          this.want = 'flapsDown';
          if (this.t - this.lastSay > 2.5) this.say1('flapsDown', S.flapsDownBtn);
          if (r && this.s > r.sTouch - m.v * 10) m.flapsCmd = 1;
        } else if (this.t - this.lastSay > 2.5) { m.flapsCmd = 1; this.say1('flapsDown'); }
      } else this.want = null;
    }

    free() {
      const m = this.sim, sp = m.spec;
      this.want = null;
      const low = m.hGround < 260, slow = m.v < sp.vApproach * 1.35 && m.throttle < 0.6, ap = m.aligned;
      if (m.airTime > 25 && ap && low && slow) {
        if (!this.landing) { this.landing = true; this.once.gearDown = this.once.flapsDown = 0; }
        this.getReady();
        // never touch down with the wheels up
        if (sp.retract && m.gearCmd === 0 && m.hGround < 70) { m.gearCmd = 1; this.speak(S.gearAuto); }
      } else if (m.hGround > 55 && (!this.landing || !slow)) {
        if (this.landing) { this.landing = false; this.once.gearUp = this.once.gearUp2 = this.once.flapsUp = 0; }
        this.cleanUp();
      }
      if (m.hGround < 25 && FS.landable(m.x, m.z)) { if (sp.retract) m.gearCmd = 1; if (!this.once.flr && m.airTime > 20 && m.vs < 0) { this.once.flr = 1; this.speak(S.flare, true); } } else if (m.hGround > 60) this.once.flr = 0;
    }
    safety(dt) {
      const m = this.sim, sp = m.spec;
      if (m.onGround || this.phase === 'flare') return;
      if (m.stalling || (this.level.copilot && m.v < sp.vStall * 1.2)) {
        if (!FS.landable(m.x, m.z) || m.hGround > 30) {
          this.hint = 'throttleUp';
          if (this.t - (this.slowT || -9) > 6) { this.slowT = this.t; this.speak(S.slow, true); }
          if (this.level.copilot) this.moveThrottle(Math.max(m.throttle, m.throttleFor(sp.vApproach)), dt);
        }
      }
      if (!this.final && this.phase !== 'climb' && m.hGround < 55 && !m.aligned && m.vs < 0 && this.t - (this.lowT || -9) > 8) { this.lowT = this.t; this.speak(S.ground, true); }
    }
    checkStars() {
      const m = this.sim;
      for (const s of this.stars) if (!s.got && Math.hypot(s.x - m.x, s.y - m.y, s.z - m.z) < 75) {
        s.got = true; const n = this.stars.filter(q => q.got).length;
        this.out.push({ fx: 'star', star: s }); this.speak(n === this.stars.length ? S.allStars : S.star, true);
      }
    }

    onEvent(ev) {
      const m = this.sim;
      if (ev.type === 'liftoff') {
        this.out.push({ fx: 'liftoff' });
        if (this.phase !== 'free') { this.setPhase('climb'); this.speak(S.airborne, true); }
        else m.airTime = 0;
        this.landed = null;
      } else if (ev.type === 'touchdown') {
        this.out.push({ fx: 'touchdown', sink: ev.sink });
        this.landed = ev; this.setPhase('rollout'); this.speak(S.brake, true);
        if (m.spec.retract) m.gear = m.gearCmd = 1;
      } else if (ev.type === 'bounce') { this.out.push({ fx: 'touchdown', sink: ev.sink }); this.bounced = true; this.speak(S.bounce, true); }
      else if (ev.type === 'edge') this.speak(S.edge, true);
      else if (ev.type === 'splash' || ev.type === 'bump') { this.out.push({ fx: ev.type }); this.speak(S[ev.type], true); this.retry(); }
    }
    retry() {
      const m = this.sim, sp = m.spec, r = this.route;
      this.tries++; this.pending = []; this.copMove = false; this.want = null;
      if (r) {
        const fin = this.final || this.s > r.sFinal - sp.vApproach * 9;
        const q = fin ? Math.max(r.sFinal - sp.vApproach * 9, 0) : clamp(this.s - sp.vCruise * 6, r.sLift + sp.vCruise * 9, r.sFinal);
        m.placeInAir(r.at(q), fin ? sp.vApproach * 1.25 : sp.vCruise * 0.9, 0);
        this.s = q;
        while (this.gate > this.firstGate && r.gates[this.gate - 1].s > q) { const g = r.gates[--this.gate]; if (g.hit) this.hits--; else if (g.passed) this.missed--; g.hit = g.passed = false; }
        this.setPhase(fin ? 'approach' : 'rings');
      } else {
        const h = Math.max(FS.ground(m.x, m.z) + 220, 260);
        m.placeInAir({ x: m.x, y: h, z: m.z, hdg: Math.atan2(-m.x, m.z) }, sp.vCruise * 0.9, 0);
        this.setPhase('free');
      }
      this.out.push({ fx: 'respawn' });
    }
    finish() {
      if (this.done) return;
      const l = this.landed || { sink: 0, cross: 0, runway: true };
      let stars = 3;
      if (l.sink > 2.6) stars--; if (l.sink > 4.2) stars--;
      if (l.cross > 14) stars--; if (this.bounced) stars--;
      if (!l.runway) stars = 1;
      this.done = { stars: clamp(stars, 1, 3), hits: this.hits, total: this.total, sink: l.sink, cross: l.cross, runway: l.runway, airport: l.airport, found: this.stars.filter(s => s.got).length, starTotal: this.stars.length };
      this.setPhase('done');
    }
  }
  FS.Coach = Coach;
})(typeof window !== 'undefined' ? window : globalThis);
