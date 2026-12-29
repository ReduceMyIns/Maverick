// Robot pilots fly every plane on every level using only what the coach shows.
// Run with: node --test tests/
const test = require('node:test'), assert = require('node:assert');
for (const f of ['planes', 'world', 'sim', 'coach']) require('../web/js/' + f + '.js');
const FS = globalThis.FS, DT = 1 / 60;

// A pretend 6 year old: slow to react, wobbly hands, copies the tilt picture,
// drags the throttle toward the green mark, presses the button that lights up.
function fly(plane, level, mission, kid, seed, opts) {
  let r = seed || 1; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const sim = new FS.Sim(plane, level, opts), c = new FS.Coach(sim, plane, level, mission);
  const inp = { roll: 0, pitch: 0 }; let want = { roll: 0, pitch: 0 }, next = 0, wob = 0, log = { minClear: 1e9, says: [] };
  for (let i = 0; i < 60 * 600 && !c.done; i++) {
    if (sim.time >= next) {
      next = sim.time + kid.react * (0.7 + rnd() * 0.6);
      const n = c.need;
      if (kid.follow) { if (n) want = { roll: n.roll, pitch: n.pitch }; else if (!c.g) want = { roll: 0, pitch: 0 }; }
      else want = { roll: 0, pitch: c.phase === 'rotate' ? 0.6 : 0 };
      wob = (rnd() - 0.5) * 2 * kid.wobble;
    }
    inp.roll += (FS.clamp(want.roll + wob, -1, 1) - inp.roll) * DT * 5;
    inp.pitch += (FS.clamp(want.pitch + wob * 0.6, -1, 1) - inp.pitch) * DT * 5;
    if (kid.throttle && c.target !== null) sim.throttle += FS.clamp(c.target - sim.throttle, -DT * 0.5, DT * 0.5);
    else if (!kid.throttle && c.phase === 'power') sim.throttle = 1;
    if (kid.buttons && c.want) { if (c.want.startsWith('gear')) sim.gearCmd = c.want === 'gearDown' ? 1 : 0; else sim.flapsCmd = c.want === 'flapsDown' ? 1 : 0; }
    sim.step(DT, inp, c.guide()); c.update(DT);
    for (const o of c.out) if (o.line) log.says.push([+c.t.toFixed(1), o.line.t]);
    c.out.length = 0;
    assert.ok(Number.isFinite(sim.x + sim.y + sim.z + sim.v + sim.pitch), 'numbers stay sane');
  }
  return { sim, c, log };
}
const GOOD = { react: 0.35, wobble: 0.12, follow: true, throttle: true, buttons: true };
const WOBBLY = { react: 0.7, wobble: 0.35, follow: true, throttle: true, buttons: true };
const FORGETFUL = { react: 0.5, wobble: 0.15, follow: true, throttle: false, buttons: false };
FS.fly = fly; FS.KIDS = { GOOD, WOBBLY, FORGETFUL };

for (const p of FS.PLANE_ORDER) {
  for (const l of FS.LEVEL_ORDER) for (const m of ['guided', 'land']) test(`${p} ${l} ${m}: good pilot lands`, () => {
    const { c } = fly(p, l, m, GOOD, 7);
    assert.ok(c.done, 'finished, stuck in ' + c.phase);
    assert.ok(c.done.runway, 'on the runway');
    assert.ok(c.hits / c.total > (l === 'cadet' ? 0.8 : 0.5), `rings ${c.hits}/${c.total}`);
  });
  for (const m of ['guided', 'land']) test(`${p} cadet ${m}: wobbly hands land every time`, () => {
    for (let s = 1; s <= 12; s++) {
      const { c } = fly(p, 'cadet', m, WOBBLY, s * 991);
      assert.ok(c.done && c.done.runway, 'seed ' + s + ' phase ' + c.phase); assert.ok(c.tries <= 1, 'tries ' + c.tries);
    }
  });
  test(`${p} cadet: forgets throttle and buttons, co-pilot saves it`, () => {
    const { c, sim } = fly(p, 'cadet', 'guided', FORGETFUL, 5);
    assert.ok(c.done && c.done.runway, c.phase); assert.equal(sim.gear, 1);
  });
  test(`${p}: flaps button option works`, () => {
    const { c, sim } = fly(p, 'cadet', 'guided', GOOD, 3, { manualFlaps: true });
    assert.ok(c.done && c.done.runway); assert.equal(sim.flapsCmd, 1); assert.ok(c.once.flapsUp);
  });
}
test('routes stay clear of the ground', () => {
  for (const p of FS.PLANE_ORDER) for (const l of FS.LEVEL_ORDER) {
    const r = FS.makeRoute(p, l);
    for (const g of r.gates) assert.ok(g.y - g.r > FS.ground(g.x, g.z) + 3, `${p} ${l} gate at ${g.s | 0}: ${g.y - g.r - FS.ground(g.x, g.z)}`);
  }
});
test('cadet cannot hit hills in free flight', () => {
  for (const p of FS.PLANE_ORDER) for (let s = 0; s < 12; s++) {
    const sim = new FS.Sim(p, 'cadet'), c = new FS.Coach(sim, p, 'cadet', 'free');
    sim.placeInAir({ x: 0, y: 200, z: -1500, hdg: s * 0.52 }, sim.spec.vCruise); c.setPhase('free');
    let bad = 0;
    for (let i = 0; i < 60 * 180; i++) {
      sim.step(DT, { roll: Math.sin(i / 700 + s) * 0.7, pitch: -0.5 }, null);
      bad += sim.events.filter(e => e.type === 'bump' || e.type === 'splash').length; c.update(DT); c.out.length = 0;
    }
    assert.equal(bad, 0, `${p} heading ${s}`);
  }
});
test('neutral tilt flies level and turning is coordinated', () => {
  const sim = new FS.Sim('cessna', 'ace'); sim.level = Object.assign({}, sim.level, { gust: 0 });
  sim.placeInAir({ x: 0, y: 300, z: 0, hdg: 0 }, 50);
  for (let i = 0; i < 600; i++) sim.step(DT, { roll: 0, pitch: 0 }, null);
  assert.ok(Math.abs(sim.y - 301.35) < 2 && Math.abs(sim.hdg) < 0.001);
  for (let i = 0; i < 180; i++) sim.step(DT, { roll: 0.8, pitch: 0 }, null);
  assert.ok(sim.hdg > 0.2 && sim.bank > 0.3 && sim.rud > 0.3, 'right tilt, right bank, right turn, right rudder');
});
test('free flight take-off does not talk about landing', () => {
  for (const p of FS.PLANE_ORDER) {
    const sim = new FS.Sim(p, 'cadet'), c = new FS.Coach(sim, p, 'cadet', 'free'), said = [];
    sim.throttle = 1;
    for (let i = 0; i < 60 * 40; i++) { sim.step(DT, { roll: 0, pitch: 0.5 }, null); c.update(DT); for (const o of c.out) if (o.line) said.push(o.line); c.out.length = 0; }
    assert.ok(sim.hGround > 60 && !said.includes(FS.LINES.flare), p);
  }
});
require('../web/js/input.js');
test('tilt: right is right, leaning the top back is up, in every screen rotation', () => {
  const g = 9.81, r = Math.PI / 180, hold = (roll, lean) => [-g * Math.sin(roll * r), g * Math.cos(roll * r) * Math.cos(lean * r), g * Math.cos(roll * r) * Math.sin(lean * r)];
  const toDevice = { 0: ([x, y, z]) => [x, y, z], 90: ([x, y, z]) => [y, -x, z], 180: ([x, y, z]) => [-x, -y, z], 270: ([x, y, z]) => [-y, x, z] };
  for (const rot of [0, 90, 180, 270]) for (const lean of [20, 45, 80]) {
    const ang = (a, b) => FS.tiltAngles(...FS.toScreen(...toDevice[rot](hold(a, b)), rot)), zero = ang(0, lean);
    const right = FS.tiltToStick(ang(20, lean), zero, 'normal', false), back = FS.tiltToStick(ang(0, lean - 12), zero, 'normal', false);
    assert.ok(right.roll > 0.4 && Math.abs(right.pitch) < 0.01, `right ${rot} ${lean}`);
    assert.ok(back.pitch > 0.4 && Math.abs(back.roll) < 0.01, `back ${rot} ${lean}`);
  }
});
