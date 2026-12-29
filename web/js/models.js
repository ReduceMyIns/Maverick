// The three aircraft, built from simple shapes. Nose points to -z.
(function () {
  const FS = window.FS, T = THREE;

  // Collects coloured shapes into one mesh, so a plane costs few draw calls
  class Kit {
    constructor() { this.p = []; this.n = []; this.c = []; }
    add(geo, color, m) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone(), c = new T.Color(color);
      if (m) g.applyMatrix4(m);
      const p = g.attributes.position.array, n = g.attributes.normal.array;
      for (let i = 0; i < p.length; i++) { this.p.push(p[i]); this.n.push(n[i]); }
      for (let i = 0; i < p.length / 3; i++) this.c.push(c.r, c.g, c.b);
      return this;
    }
    geometry() {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
      return g;
    }
    mesh(mat) { return new T.Mesh(this.geometry(), mat || Kit.paint()); }
  }
  Kit.paint = () => Kit._m || (Kit._m = new T.MeshPhongMaterial({ vertexColors: true, shininess: 45, specular: 0x333333, side: T.DoubleSide }));
  FS.Kit = Kit;
  const at = (x, y, z, rx, ry, rz, sx, sy, sz) => new T.Matrix4().compose(new T.Vector3(x || 0, y || 0, z || 0),
    new T.Quaternion().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0)), new T.Vector3(sx || 1, sy || sx || 1, sz || sx || 1));
  FS.at = at;

  // Skin over rings: [z, y, rx, ry]. a0..a1 picks part of the way round (0 = top, clockwise from behind)
  function loft(rings, o) {
    o = o || {}; const seg = o.seg || 16, a0 = o.a0 || 0, a1 = o.a1 === undefined ? Math.PI * 2 : o.a1, k = o.grow || 1;
    const pos = [], uv = [], idx = [];
    rings.forEach((r, i) => {
      for (let j = 0; j <= seg; j++) {
        const a = a0 + (a1 - a0) * j / seg;
        pos.push(Math.sin(a) * r[2] * k, r[1] + Math.cos(a) * r[3] * k, r[0]);
        uv.push(o.flip ? 1 - i / (rings.length - 1) : i / (rings.length - 1), o.flip ? 1 - j / seg : 1 - j / seg);
        if (i && j) { const b = i * (seg + 1) + j, c = b - seg - 1; idx.push(c - 1, b - 1, c, c, b - 1, b); }
      }
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  // Slice of a ring list between two z values
  function cut(rings, z0, z1, n) {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const z = z0 + (z1 - z0) * i / n; let k = 0; while (k < rings.length - 2 && rings[k + 1][0] < z) k++;
      const a = rings[k], b = rings[k + 1], f = (z - a[0]) / (b[0] - a[0]);
      out.push([z, 0, 0, 0].map((v, q) => q ? a[q] + (b[q] - a[q]) * f : z));
    }
    return out;
  }
  // Wing between two ribs: {x,y,z,c,t} = position of leading edge, chord, thickness
  function panel(a, b) {
    const prof = [[0, 0], [0.12, 0.5], [0.4, 0.55], [1, 0.04], [1, -0.04], [0.4, -0.4], [0.12, -0.4]], n = prof.length;
    const up = Math.abs(b.y - a.y) > Math.abs(b.x - a.x); // fins stand up, wings lie flat
    const P = (r, q) => up ? [r.x + q[1] * r.t, r.y, r.z + q[0] * r.c] : [r.x, r.y + q[1] * r.t, r.z + q[0] * r.c];
    const pos = [], tri = (u, v, w) => pos.push(...u, ...v, ...w);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, A = P(a, prof[i]), B = P(a, prof[j]), C = P(b, prof[i]), E = P(b, prof[j]); tri(A, B, C); tri(B, E, C); }
    for (const r of [a, b]) for (let i = 1; i < n - 1; i++) tri(P(r, prof[0]), P(r, prof[i]), P(r, prof[i + 1]));
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
  }
  const mir = r => Object.assign({}, r, { x: -r.x });
  // A moving surface: hinge line runs from a to b (leading edges of the panel)
  function flapper(a, b, color) {
    const g = new T.Group(), k = new Kit(), o = { x: a.x, y: a.y, z: a.z };
    k.add(panel(Object.assign({}, a, { x: 0, y: 0, z: 0 }), Object.assign({}, b, { x: b.x - o.x, y: b.y - o.y, z: b.z - o.z })), color);
    const m = k.mesh(); g.add(m); g.position.set(o.x, o.y, o.z);
    const axis = new T.Vector3(b.x - a.x, b.y - a.y, b.z - a.z).normalize(); if (axis.x < 0) axis.negate();
    g.turn = ang => m.setRotationFromAxisAngle(axis, ang);
    return g;
  }
  function label(text, color, bg, w, h, font) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
    if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); }
    x.fillStyle = color; x.font = font || `${h * 0.72}px Bungee, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, w / 2, h * 0.54, w * 0.96);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  FS.label = label;
  const decal = (tex, geo) => new T.Mesh(geo, new T.MeshPhongMaterial({ map: tex, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: T.DoubleSide }));
  // Name painted on both sides, wrapped to the body
  function nameOn(g, rings, z0, z1, a0, a1, tex) {
    const c = cut(rings, z0, z1, 10);
    g.add(decal(tex, loft(c, { seg: 5, a0, a1, grow: 1.02, flip: false })));
    const L = loft(c, { seg: 5, a0: -a0, a1: -a1, grow: 1.02 }), u = L.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i)); L.attributes.uv.needsUpdate = true;
    // left side reads nose to tail, right side has to be flipped
    const R = g.children[g.children.length - 1].geometry.attributes.uv; for (let i = 0; i < R.count; i++) R.setX(i, 1 - R.getX(i));
    g.add(decal(tex, L));
  }
  const wheel = (k, x, y, z, r, w) => { k.add(new T.CylinderGeometry(r, r, w, 14), 0x1b1d22, at(x, y, z, 0, 0, Math.PI / 2)); k.add(new T.CylinderGeometry(r * 0.5, r * 0.5, w * 1.06, 10), 0xd9dde3, at(x, y, z, 0, 0, Math.PI / 2)); };
  const star = (r) => { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, q = i % 2 ? r * 0.42 : r; s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * q, Math.cos(a) * q); } return new T.ShapeGeometry(s); };

  function finish(g, parts, sim) {
    g.parts = parts;
    g.animate = (s, dt, time) => {
      const p = parts, d = 0.42;
      p.ailL && p.ailL.turn(s.ail * d); p.ailR && p.ailR.turn(-s.ail * d);
      (p.elev || []).forEach(e => e.turn(-s.elev * 0.4));
      (p.rud || []).forEach(e => e.turn(s.rud * 0.4));
      (p.flap || []).forEach(e => e.turn(s.flaps * 0.7));
      if (p.prop) { p.prop.rotation.z += dt * (6 + s.thrust * 34); p.disc.material.opacity = 0.1 + 0.16 * Math.min(1, s.thrust * 2 + 0.2); }
      (p.fans || []).forEach(f => { f.rotation.z += dt * (3 + s.thrust * 20); });
      if (p.gear && s.spec.retract) p.gear.forEach(q => { q.visible = s.gear > 0.03; q.rotation.x = q.fold * (1 - s.gear); q.scale.setScalar(0.35 + 0.65 * s.gear); });
      if (p.glow) { const t = Math.max(0, s.thrust - 0.35) / 0.65; p.glow.forEach(q => { q.visible = t > 0.02; q.scale.set(1, 1, 0.25 + t * (0.9 + 0.12 * Math.sin(time * 60))); }); }
    };
    return g;
  }

  function cessna() {
    const g = new T.Group(), k = new Kit(), W = 0xffffff, Y = 0xffc400, R = 0xd7263d, N = 0x22303f;
    const body = [[-2.62, -0.05, 0.2, 0.22], [-2.45, -0.05, 0.42, 0.4], [-1.6, -0.02, 0.54, 0.52], [-1.0, 0.1, 0.57, 0.66], [-0.5, 0.2, 0.58, 0.78], [0.7, 0.2, 0.58, 0.78], [1.7, 0.16, 0.44, 0.55], [3.6, 0.22, 0.2, 0.27], [5.0, 0.3, 0.06, 0.12]];
    k.add(loft(body), Y);
    k.add(loft(cut(body, -2.45, 4.6, 14), { a0: 1.75, a1: 4.53, grow: 1.025, seg: 14 }), W);
    k.add(loft(cut(body, -0.98, -0.42, 3), { a0: -1.05, a1: 1.05, grow: 1.035, seg: 10 }), N);
    for (const s of [1, -1]) {
      k.add(loft(cut(body, -0.36, 0.5, 3), { a0: s * 0.62, a1: s * 1.3, grow: 1.035, seg: 5 }), N);
      k.add(loft(cut(body, 0.6, 1.35, 3), { a0: s * 0.62, a1: s * 1.2, grow: 1.035, seg: 5 }), N);
      k.add(new T.CylinderGeometry(0.035, 0.05, 2.75, 6), W, at(s * 1.65, 0.3, -0.15, 0, 0, s * -1.13));
      const tip = { x: s * 5.5, y: 1.12, z: -0.5, c: 0.86, t: 0.12 };
      k.add(panel({ x: 0, y: 0.99, z: -0.75, c: 1.2, t: 0.2 }, { x: s * 2.7, y: 1.04, z: -0.72, c: 1.17, t: 0.19 }), W);
      k.add(panel({ x: s * 2.7, y: 1.04, z: -0.72, c: 1.17, t: 0.19 }, tip), W);
      k.add(panel({ x: s * 4.6, y: 1.095, z: -0.55, c: 0.95, t: 0.15 }, { x: s * 5.53, y: 1.12, z: -0.51, c: 0.88, t: 0.14 }), R);
      k.add(panel({ x: 0, y: 0.36, z: 4.1, c: 0.55, t: 0.08 }, { x: s * 1.7, y: 0.36, z: 4.3, c: 0.4, t: 0.06 }), W);
      k.add(new T.BoxGeometry(0.07, 1.25, 0.14), W, at(s * 0.85, -0.72, 0.25, 0, 0, s * 0.95));
      wheel(k, s * 1.28, -1.1, 0.25, 0.25, 0.16);
      k.add(new T.SphereGeometry(0.3, 10, 6), Y, at(s * 1.28, -0.98, 0.3, 0, 0, 0, 0.42, 0.75, 1.5));
    }
    k.add(new T.CylinderGeometry(0.05, 0.05, 0.6, 6), W, at(0, -0.7, -1.9)); wheel(k, 0, -1.13, -1.9, 0.22, 0.14);
    k.add(panel({ x: 0, y: 0.35, z: 3.55, c: 1.0, t: 0.1 }, { x: 0, y: 1.75, z: 4.5, c: 0.42, t: 0.06 }), Y);
    k.add(new T.SphereGeometry(0.2, 12, 8), R, at(0, -0.05, -2.68, 0, 0, 0, 1, 1, 1.6));
    g.add(k.mesh());
    nameOn(g, body, 1.45, 3.5, 0.95, 1.75, label('MAVERICK', '#d7263d', null, 512, 96));
    const P = { elev: [], rud: [], flap: [] };
    for (const s of [1, -1]) {
      const f = flapper({ x: s * 0.6, y: 1.0, z: 0.44, c: 0.4, t: 0.09 }, { x: s * 2.65, y: 1.04, z: 0.44, c: 0.38, t: 0.09 }, W);
      const a = flapper({ x: s * 2.75, y: 1.045, z: 0.44, c: 0.37, t: 0.08 }, { x: s * 5.4, y: 1.115, z: 0.36, c: 0.28, t: 0.06 }, Y);
      const e = flapper({ x: s * 0.1, y: 0.36, z: 4.66, c: 0.4, t: 0.05 }, { x: s * 1.68, y: 0.36, z: 4.7, c: 0.3, t: 0.04 }, Y);
      P.flap.push(f); P[s > 0 ? 'ailR' : 'ailL'] = a; P.elev.push(e); g.add(f, a, e);
    }
    const r = flapper({ x: 0, y: 0.4, z: 4.56, c: 0.5, t: 0.05 }, { x: 0, y: 1.73, z: 4.93, c: 0.32, t: 0.04 }, R); P.rud.push(r); g.add(r);
    const prop = new T.Group(), pk = new Kit(); pk.add(new T.BoxGeometry(0.13, 1.9, 0.04), 0x2a2f38); pk.add(new T.BoxGeometry(0.135, 0.22, 0.045), Y, at(0, 0.86, 0)); pk.add(new T.BoxGeometry(0.135, 0.22, 0.045), Y, at(0, -0.86, 0)); prop.add(pk.mesh()); prop.position.set(0, -0.05, -2.74); g.add(prop);
    const disc = new T.Mesh(new T.CircleGeometry(0.96, 28), new T.MeshBasicMaterial({ color: 0xdfe7ee, transparent: true, opacity: 0.2, side: T.DoubleSide, depthWrite: false })); disc.position.set(0, -0.05, -2.76); g.add(disc);
    P.prop = prop; P.disc = disc;
    return finish(g, P);
  }

  function jumbo() {
    const g = new T.Group(), k = new Kit(), W = 0xffffff, B = 0x0f5fd0, R = 0xd7263d, N = 0x1c2734, S = 0xc9d1da;
    const body = [[-19.2, -0.75, 0.05, 0.05], [-18.9, -0.7, 0.55, 0.5], [-18.2, -0.55, 1.05, 0.95], [-17.2, -0.25, 1.5, 1.45], [-16.2, 0, 1.75, 1.8], [-14.5, 0.05, 1.88, 1.95], [7, 0.05, 1.88, 1.95], [11, 0.35, 1.6, 1.6], [15.5, 0.95, 0.85, 0.9], [18.6, 1.4, 0.25, 0.3]];
    k.add(loft(body, { seg: 22 }), W);
    k.add(loft(cut(body, -18.7, 15, 22), { a0: 1.98, a1: 4.3, grow: 1.018, seg: 16 }), B);
    k.add(loft(cut(body, -17.45, -16.45, 3), { a0: -1.02, a1: 1.02, grow: 1.022, seg: 14 }), N);
    k.add(new T.BoxGeometry(0.12, 1.1, 1.3), W, at(0, 1.35, -16.9, -0.55));
    for (const s of [1, -1]) {
      for (let z = -13.6; z < 9.5; z += 0.86) { const c = cut(body, z, z + 0.36, 1); k.add(loft(c, { a0: s * 1.1, a1: s * 1.33, grow: 1.012, seg: 2 }), N); }
      for (const z of [-15, 10.2]) k.add(loft(cut(body, z, z + 0.85, 1), { a0: s * 0.95, a1: s * 1.75, grow: 1.022, seg: 4 }), S);
      const r0 = { x: s * 1.0, y: -1.0, z: -4.6, c: 6.6, t: 0.8 }, r1 = { x: s * 6, y: -0.55, z: -1.6, c: 3.7, t: 0.5 }, r2 = { x: s * 16.6, y: 0.45, z: 4.3, c: 1.35, t: 0.2 };
      k.add(panel(r0, r1), S); k.add(panel(r1, r2), S);
      k.add(panel(Object.assign({}, r2, { y: 0.4 }), { x: s * 17.3, y: 2.9, z: 5.8, c: 0.75, t: 0.1 }), R);
      k.add(panel({ x: 0, y: 1.3, z: 14.3, c: 2.6, t: 0.3 }, { x: s * 6.6, y: 1.75, z: 17.2, c: 1.0, t: 0.12 }), W);
      const e = [[-6.9, 0, 0.86, 0.82], [-6.6, 0, 1.06, 1.0], [-5.2, 0, 1.12, 1.06], [-3.6, 0, 0.9, 0.86], [-2.7, 0, 0.62, 0.62]].map(q => q);
      k.add(loft(e, { seg: 18 }), B, at(s * 5.1, -1.75, 0.5)); k.add(loft(e.slice(0, 2), { seg: 18, grow: 1.01 }), S, at(s * 5.1, -1.75, 0.5));
      k.add(new T.CylinderGeometry(0.45, 0.2, 1.3, 12), 0x555d68, at(s * 5.1, -1.75, -1.7, Math.PI / 2));
      k.add(new T.BoxGeometry(0.22, 0.8, 3), S, at(s * 5.1, -0.85, -3.4));
    }
    k.add(panel({ x: 0, y: 1.5, z: 11.4, c: 5.2, t: 0.5 }, { x: 0, y: 8.4, z: 16.7, c: 1.9, t: 0.25 }), B);
    k.add(panel({ x: 0, y: 1.7, z: 8.2, c: 5, t: 0.3 }, { x: 0, y: 3, z: 12.6, c: 2, t: 0.3 }), B);
    g.add(k.mesh());
    for (const s of [1, -1]) { const m = new T.Mesh(star(1.15), new T.MeshPhongMaterial({ color: 0xffc400, side: T.DoubleSide })); m.position.set(s * 0.26, 5.3, 16.1); m.rotation.y = s * Math.PI / 2; g.add(m); }
    nameOn(g, body, -12.5, -2.5, 0.52, 1.0, label('MAVERICK AIR', '#0f5fd0', null, 1024, 128));
    const P = { elev: [], rud: [], flap: [], fans: [], gear: [] };
    for (const s of [1, -1]) {
      const f = flapper({ x: s * 1.9, y: -0.92, z: 1.75, c: 1.25, t: 0.3 }, { x: s * 9.5, y: -0.22, z: 3.45, c: 0.95, t: 0.22 }, W);
      const a = flapper({ x: s * 10, y: -0.17, z: 3.6, c: 0.9, t: 0.16 }, { x: s * 16.3, y: 0.42, z: 5.45, c: 0.55, t: 0.1 }, B);
      const e = flapper({ x: s * 0.7, y: 1.34, z: 16.75, c: 0.95, t: 0.12 }, { x: s * 6.5, y: 1.74, z: 18.15, c: 0.5, t: 0.08 }, B);
      P.flap.push(f); P[s > 0 ? 'ailR' : 'ailL'] = a; P.elev.push(e); g.add(f, a, e);
      const fk = new Kit(); for (let i = 0; i < 10; i++) fk.add(new T.BoxGeometry(0.13, 0.78, 0.04), i % 5 ? 0x39424e : 0xffffff, new T.Matrix4().makeRotationZ(i * Math.PI / 5).multiply(at(0, 0.42, 0, 0, 0.5, 0)));
      fk.add(new T.ConeGeometry(0.22, 0.4, 10), 0x222833, at(0, 0, -0.1, -Math.PI / 2)); fk.add(new T.CircleGeometry(0.86, 18), 0x10151c, at(0, 0, 0.12));
      const fan = fk.mesh(); fan.position.set(s * 5.1, -1.75, -6.15); P.fans.push(fan); g.add(fan);
      const G = new T.Group(), gk = new Kit(); gk.add(new T.CylinderGeometry(0.14, 0.14, 1.9, 8), S, at(0, -0.95, 0)); wheel(gk, 0.35, -2.0, 0, 0.6, 0.36); wheel(gk, -0.35, -2.0, 0, 0.6, 0.36); G.add(gk.mesh()); G.position.set(s * 2.6, -1.0, 1.0); G.fold = -1.2; P.gear.push(G); g.add(G);
    }
    { const G = new T.Group(), gk = new Kit(); gk.add(new T.CylinderGeometry(0.1, 0.1, 1.7, 8), S, at(0, -0.85, 0)); wheel(gk, 0.22, -1.65, 0, 0.4, 0.24); wheel(gk, -0.22, -1.65, 0, 0.4, 0.24); G.add(gk.mesh()); G.position.set(0, -1.55, -14.6); G.fold = 1.4; P.gear.push(G); g.add(G); }
    const r = flapper({ x: 0, y: 2.2, z: 16.5, c: 1.7, t: 0.16 }, { x: 0, y: 8.3, z: 18.5, c: 0.75, t: 0.1 }, R); P.rud.push(r); g.add(r);
    return finish(g, P);
  }

  function fighter() {
    const g = new T.Group(), k = new Kit(), A = 0x8fa3b8, B = 0x5f7389, R = 0xd7263d, N = 0x1d2a38, K = 0x2b323c;
    const body = [[-9.6, -0.1, 0.03, 0.03], [-8.6, -0.05, 0.3, 0.27], [-7, 0.05, 0.58, 0.55], [-5, 0.15, 0.78, 0.78], [-3, 0.15, 0.95, 0.85], [0, 0.1, 1.5, 0.85], [4, 0.1, 1.6, 0.8], [7.2, 0.1, 1.45, 0.62]];
    k.add(loft(body, { seg: 18 }), A);
    k.add(loft(cut(body, -9.6, -8.2, 3), { grow: 1.03, seg: 18 }), R);
    const can = [[-6.3, 0.52, 0.05, 0.05], [-5.5, 0.62, 0.46, 0.52], [-4.3, 0.72, 0.56, 0.78], [-3.0, 0.72, 0.5, 0.62], [-1.4, 0.72, 0.2, 0.2]];
    k.add(loft(can, { a0: -1.75, a1: 1.75, seg: 12 }), N);
    k.add(loft(cut(can, -4.75, -4.6, 1), { a0: -1.7, a1: 1.7, grow: 1.02, seg: 12 }), A);
    for (const s of [1, -1]) {
      k.add(new T.BoxGeometry(0.95, 1.05, 5), B, at(s * 1.45, -0.18, -0.6)); k.add(new T.BoxGeometry(0.75, 0.85, 0.1), 0x0d1116, at(s * 1.45, -0.18, -3.12));
      k.add(panel({ x: s * 0.8, y: 0.12, z: -5.4, c: 5, t: 0.1 }, { x: s * 1.95, y: 0.12, z: -1.6, c: 5, t: 0.16 }), A);
      const r0 = { x: s * 1.6, y: 0.1, z: -1.8, c: 6.1, t: 0.3 }, r1 = { x: s * 6.4, y: 0.02, z: 2.9, c: 1.5, t: 0.1 };
      k.add(panel(r0, r1), A); k.add(panel({ x: s * 5.5, y: 0.04, z: 2.02, c: 2.36, t: 0.135 }, { x: s * 6.44, y: 0.02, z: 2.94, c: 1.49, t: 0.12 }), R);
      k.add(new T.CylinderGeometry(0.1, 0.1, 2.9, 8), 0xffffff, at(s * 6.5, 0, 3.4, Math.PI / 2)); k.add(new T.ConeGeometry(0.1, 0.5, 8), R, at(s * 6.5, 0, 1.72, -Math.PI / 2));
      k.add(panel({ x: s * 1.3, y: 0.6, z: 3.4, c: 2.6, t: 0.2 }, { x: s * 2.2, y: 3.5, z: 5.6, c: 1.1, t: 0.1 }), A);
      k.add(panel({ x: s * 1.99, y: 2.8, z: 5.07, c: 1.5, t: 0.15 }, { x: s * 2.22, y: 3.55, z: 5.62, c: 1.12, t: 0.13 }), R);
      k.add(new T.CylinderGeometry(0.66, 0.52, 1.5, 16, 1, true), K, at(s * 0.76, 0.1, 7.7, Math.PI / 2)); k.add(new T.CircleGeometry(0.52, 14), 0x120c0a, at(s * 0.76, 0.1, 7.6));
    }
    g.add(k.mesh());
    for (const s of [1, -1]) { const m = new T.Mesh(star(0.72), new T.MeshPhongMaterial({ color: 0xffc400, side: T.DoubleSide })); m.position.set(s * 3.6, 0.27, 2.7); m.rotation.x = -Math.PI / 2; g.add(m); }
    nameOn(g, body, -7.2, -5.1, 1.15, 1.75, label('MAVERICK', '#ffffff', null, 512, 110));
    const P = { elev: [], rud: [], flap: [], gear: [], glow: [] };
    for (const s of [1, -1]) {
      const f = flapper({ x: s * 1.7, y: 0.1, z: 4.3, c: 1.0, t: 0.16 }, { x: s * 3.9, y: 0.06, z: 4.35, c: 0.85, t: 0.12 }, B);
      const a = flapper({ x: s * 4.0, y: 0.06, z: 4.36, c: 0.82, t: 0.11 }, { x: s * 6.2, y: 0.02, z: 4.4, c: 0.6, t: 0.07 }, B);
      const e = flapper({ x: s * 1.6, y: 0.0, z: 6.2, c: 2.4, t: 0.12 }, { x: s * 4.2, y: -0.05, z: 7.9, c: 1.1, t: 0.07 }, A);
      const r = flapper({ x: s * 1.34, y: 0.7, z: 6.0, c: 0.75, t: 0.09 }, { x: s * 2.19, y: 3.4, z: 6.68, c: 0.5, t: 0.06 }, B);
      P.flap.push(f); P[s > 0 ? 'ailR' : 'ailL'] = a; P.elev.push(e); P.rud.push(r); g.add(f, a, e, r);
      const q = new T.Mesh(new T.ConeGeometry(0.46, 5, 14, 1, true).translate(0, -2.5, 0).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0xffa030, transparent: true, opacity: 0.75, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
      q.position.set(s * 0.76, 0.1, 7.7); q.visible = false; P.glow.push(q); g.add(q);
      const G = new T.Group(), gk = new Kit(); gk.add(new T.CylinderGeometry(0.09, 0.09, 1.25, 8), 0xe5e9ee, at(0, -0.6, 0)); wheel(gk, 0, -1.2, 0, 0.42, 0.26); G.add(gk.mesh()); G.position.set(s * 1.55, -0.48, 2.0); G.fold = -1.3; P.gear.push(G); g.add(G);
    }
    { const G = new T.Group(), gk = new Kit(); gk.add(new T.CylinderGeometry(0.07, 0.07, 1.3, 8), 0xe5e9ee, at(0, -0.65, 0)); wheel(gk, 0, -1.3, 0, 0.32, 0.2); G.add(gk.mesh()); G.position.set(0, -0.48, -5.0); G.fold = 1.4; P.gear.push(G); g.add(G); }
    return finish(g, P);
  }
  FS.buildPlane = id => ({ cessna, jumbo, fighter })[id]();
})();
