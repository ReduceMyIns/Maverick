// The island: airports, flight routes and ground height. No graphics in here,
// so the automated tests can fly the same world.
// Axes: +x east, +y up, -z north. Headings are radians clockwise from north.
(function (root) {
  const FS = root.FS = root.FS || {};
  const D = Math.PI / 180;
  const clamp = FS.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  FS.lerp = (a, b, t) => a + (b - a) * t;
  FS.wrap = a => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  FS.smooth = smooth;

  const RY = FS.RUNWAY_Y = 12, LEN = FS.RUNWAY_LEN = 1800;
  FS.RUNWAY_W = 60;
  const airport = (id, name, x, z, deg, num) => ({ id, name, x, z, hdg: deg * D, y: RY, len: LEN, w: FS.RUNWAY_W, num });
  FS.AIRPORTS = {
    home: airport('home', 'Maverick Field', 0, 0, 0, ['36', '18']),
    farm: airport('farm', 'Farm Field', 3500, -2900, 90, ['09', '27']),
    beach: airport('beach', 'Sunny Beach', 6500, -6500, 90, ['09', '27']),
    eagle: airport('eagle', 'Eagle Base', -8200, -7300, 270, ['27', '09'])
  };
  FS.local = (ap, x, z) => {
    const dx = x - ap.x, dz = z - ap.z, s = Math.sin(ap.hdg), c = Math.cos(ap.hdg);
    return { along: dx * s - dz * c, cross: dx * c + dz * s };
  };
  FS.onRunway = (ap, x, z) => { const l = FS.local(ap, x, z); return Math.abs(l.along) < ap.len / 2 + 15 && Math.abs(l.cross) < ap.w / 2 + 3; };
  FS.landable = (x, z) => {
    for (const k in FS.AIRPORTS) {
      const l = FS.local(FS.AIRPORTS[k], x, z);
      if (Math.abs(l.along) < LEN / 2 + 350 && Math.abs(l.cross) < 170) return FS.AIRPORTS[k];
    }
    return null;
  };

  // ---- routes: climb out north, one big turn, then a straight final ----
  const GLIDE = FS.GLIDE = 4 * D, STEP = 25;
  const ROUTE_DEF = {
    cessna: { to: 'farm', z0: 2000, r: 900, dir: 1, alt: 120 },
    jumbo: { to: 'beach', z0: 4000, r: 2500, dir: 1, alt: 240 },
    fighter: { to: 'eagle', z0: 4500, r: 2800, dir: -1, alt: 330 }
  };
  FS.makeRoute = function (planeId, level) {
    const d = ROUTE_DEF[planeId], spec = FS.PLANES[planeId], ap = FS.AIRPORTS[d.to], lv = FS.LEVELS[level];
    const pts = [];
    const start = LEN / 2 - 60;
    for (let z = start; z > -d.z0; z -= STEP) pts.push({ x: 0, z, hdg: 0 });
    const arc = Math.PI / 2 * d.r, n = Math.round(arc / STEP);
    for (let i = 0; i <= n; i++) {
      const a = i / n * Math.PI / 2;
      pts.push({ x: d.dir * d.r * (1 - Math.cos(a)), z: -d.z0 - d.r * Math.sin(a), hdg: d.dir * a });
    }
    const endX = ap.x + d.dir * LEN / 2;
    for (let x = pts[pts.length - 1].x + d.dir * STEP; (endX - x) * d.dir > 0; x += d.dir * STEP) pts.push({ x, z: ap.z, hdg: d.dir * Math.PI / 2 });
    let s = 0;
    pts.forEach((p, i) => { if (i) s += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z); p.s = s; });
    const total = s, sTouch = total - LEN + 260, tg = Math.tan(GLIDE);
    const top = RY + d.alt, sFinal = sTouch - d.alt / tg;
    const lift = spec.vRotate * spec.vRotate / (2 * spec.accel) + spec.vRotate * 2.5;
    const wig0 = lift + d.alt / Math.tan(spec.climb * D) + 300, wig1 = sFinal - 700;
    for (const p of pts) {
      const up = RY + Math.max(0, (p.s - lift) * Math.tan(spec.climb * D));
      const dn = RY + Math.max(0, (sTouch - p.s) * tg);
      p.y = Math.min(up, top, dn);
      // Harder levels wander gently off the straight line
      if (lv.wiggle && p.s > wig0 && p.s < wig1) {
        const u = (p.s - wig0) / (wig1 - wig0), e = Math.sin(Math.PI * u), waves = Math.max(1, Math.round((wig1 - wig0) / (spec.vCruise * 28)));
        const w = lv.wiggle * spec.gateScale, o = Math.sin(u * waves * 2 * Math.PI) * e * w * 1.6;
        p.x += Math.cos(p.hdg) * o; p.z += Math.sin(p.hdg) * o;
        p.y += Math.sin(u * waves * 2 * Math.PI + 1) * e * w * 0.8;
      }
    }
    const route = { pts, total, sLift: lift, sFinal, sTouch, sThresh: total - LEN, alt: d.alt, from: FS.AIRPORTS.home, to: ap, dir: d.dir };
    route.at = q => {
      const t = clamp(q, 0, total); let i = clamp(Math.floor(t / STEP), 0, pts.length - 2);
      while (i > 0 && pts[i].s > t) i--; while (i < pts.length - 2 && pts[i + 1].s < t) i++;
      const a = pts[i], b = pts[i + 1], f = clamp((t - a.s) / (b.s - a.s || 1), 0, 1);
      return { x: FS.lerp(a.x, b.x, f), y: FS.lerp(a.y, b.y, f), z: FS.lerp(a.z, b.z, f), hdg: a.hdg };
    };
    const gates = [], gap = spec.vCruise * 6.5, R = lv.gate * spec.gateScale * 0.62;
    let q0 = lift + spec.vCruise * 5;
    while (route.at(q0).y - RY < R + 8) q0 += STEP; // rings never touch the runway
    for (let q = q0; q < sFinal - gap * 0.4; q += gap) gates.push({ s: q, r: R, kind: 'ring' });
    const fg = 5; // landing gates down the slope
    for (let i = 0; i < fg; i++) gates.push({ s: sFinal + (sTouch - 330 - sFinal) * (i + 0.35) / fg, r: R * (1 - 0.07 * i), kind: 'land' });
    for (const g of gates) Object.assign(g, route.at(g.s));
    route.gates = gates;
    return route;
  };

  // ---- ground height ----
  const hash = (i, j) => { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  const noise = (x, z) => {
    const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    return FS.lerp(FS.lerp(hash(i, j), hash(i + 1, j), a), FS.lerp(hash(i, j + 1), hash(i + 1, j + 1), a), b);
  };
  FS.noise = noise;
  FS.LAKE = { x: -2300, z: 900, r: 900 };
  const corridors = [];
  for (const k in ROUTE_DEF) {
    const r = FS.makeRoute(k, 'cadet');
    for (let i = 0; i < r.pts.length; i += 12) corridors.push(r.pts[i]);
  }
  const airportsArr = Object.keys(FS.AIRPORTS).map(k => FS.AIRPORTS[k]);
  function rawHeight(x, z) {
    const cx = x + 700, cz = z + 3400;
    const r = Math.hypot(cx, cz * 1.05) + (noise(x / 2600 + 9, z / 2600 + 4) - 0.5) * 4200;
    const land = 1 - smooth(8600, 11200, r);
    let h = -30 + land * 45 + (noise(x / 900, z / 900) - 0.35) * 26 * land;
    let near = 1e9;
    for (const p of corridors) { const d = Math.hypot(p.x - x, p.z - z); if (d < near) near = d; }
    const ridge = 1 - Math.abs(noise(x / 1900 + 31, z / 1900 + 17) * 2 - 1);
    const hills = Math.pow(ridge, 2.2) * 760 + noise(x / 420, z / 420) * 90;
    h += hills * smooth(900, 2900, near) * smooth(0.55, 1, land);
    const L = FS.LAKE, ld = Math.hypot(x - L.x, z - L.z) + (noise(x / 350, z / 350) - 0.5) * 300;
    h = FS.lerp(-16, h, smooth(L.r * 0.75, L.r * 1.35, ld));
    for (const ap of airportsArr) {
      const l = FS.local(ap, x, z);
      const d = Math.max((Math.abs(l.cross) - 300) / 650, (Math.abs(l.along) - 1300) / 800);
      h = FS.lerp(RY - 0.9, h, smooth(0, 1, d));
    }
    return h;
  }
  const N = FS.GRID_N = 192, SPAN = FS.GRID_SPAN = 28000, OX = -700, OZ = -3400, CELL = SPAN / N;
  FS.GRID_CX = OX; FS.GRID_CZ = OZ;
  const grid = FS.grid = new Float32Array((N + 1) * (N + 1));
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) grid[j * (N + 1) + i] = rawHeight(OX - SPAN / 2 + i * CELL, OZ - SPAN / 2 + j * CELL);
  FS.terrain = (x, z) => {
    const u = (x - OX + SPAN / 2) / CELL, v = (z - OZ + SPAN / 2) / CELL;
    if (u < 0 || v < 0 || u >= N || v >= N) return -30;
    const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * (N + 1) + i;
    // Same diagonal split that the graphics mesh uses
    const h00 = grid[k], h10 = grid[k + 1], h01 = grid[k + N + 1], h11 = grid[k + N + 2];
    return a + b < 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b);
  };
  FS.ground = (x, z) => {
    const l = FS.landable(x, z);
    return l ? RY : Math.max(0, FS.terrain(x, z));
  };
  FS.isWater = (x, z) => !FS.landable(x, z) && FS.terrain(x, z) <= 0;
  FS.WORLD_R = 11500;

  // Gold stars to find in free flight
  FS.STARS = [[-300, 200, -2600], [2100, 260, -1500], [-2300, 180, 900], [5200, 300, -4600], [900, 420, -7200], [-4200, 380, -4300], [-6000, 330, -7000], [3600, 230, 1700]]
    .map(p => ({ x: p[0], z: p[2], y: Math.max(p[1], FS.ground(p[0], p[2]) + 130) }));
})(typeof window !== 'undefined' ? window : globalThis);
