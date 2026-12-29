// The island you fly over, plus rings, gates, stars and sparkles.
(function () {
  const FS = window.FS, T = THREE, at = FS.at, Kit = FS.Kit, clamp = FS.clamp;
  const HAZE = 0xbfe3f5;
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const dot = () => { // soft round dot, so lights and sparkles are not squares
    if (dot.t) return dot.t; const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 2, 16, 16, 16);
    g.addColorStop(0, '#fff'); g.addColorStop(0.55, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return dot.t = new T.CanvasTexture(c);
  };
  const flat = () => new T.MeshLambertMaterial({ vertexColors: true });

  function runwayTexture(ap) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 2048; const x = c.getContext('2d'), W = 256, H = 2048;
    x.fillStyle = '#4a5058'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 5000; i++) { x.fillStyle = i % 2 ? 'rgba(255,255,255,.03)' : 'rgba(0,0,0,.05)'; x.fillRect(Math.random() * W, Math.random() * H, 3, 8); }
    x.fillStyle = '#fff'; x.fillRect(6, 0, 5, H); x.fillRect(W - 11, 0, 5, H);
    for (let y = 300; y < H - 300; y += 74) x.fillRect(W / 2 - 4, y, 8, 44);
    const end = () => {
      for (let i = 0; i < 5; i++) { x.fillRect(26 + i * 19, H - 78, 11, 60); x.fillRect(W - 37 - i * 19, H - 78, 11, 60); }
      x.fillStyle = '#ffd21f'; x.fillRect(58, H - 370, 26, 70); x.fillRect(W - 84, H - 370, 26, 70); x.fillStyle = '#fff';
      for (const q of [470, 580]) { x.fillRect(66, H - q, 12, 44); x.fillRect(W - 78, H - q, 12, 44); }
    };
    const num = t => { x.save(); x.translate(W / 2, H - 150); x.scale(1, 1.5); x.font = '78px Bungee, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 0, 0); x.restore(); };
    end(); num(ap.num[0]);
    x.save(); x.translate(W, H); x.rotate(Math.PI); end(); num(ap.num[1]); x.restore();
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
  }

  function airport(ap) {
    const g = new T.Group(); g.position.set(ap.x, ap.y, ap.z); g.rotation.y = -ap.hdg;
    const rw = new T.Mesh(new T.PlaneGeometry(ap.w, ap.len, 1, 12).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ map: runwayTexture(ap), polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
    g.add(rw);
    const pave = new Kit(), side = 1;
    pave.add(new T.PlaneGeometry(170, 420).rotateX(-Math.PI / 2), 0x8b929a, at(side * 215, -0.25, 0));
    pave.add(new T.PlaneGeometry(130, 26).rotateX(-Math.PI / 2), 0x7d848c, at(side * 90, -0.2, 150)); pave.add(new T.PlaneGeometry(130, 26).rotateX(-Math.PI / 2), 0x7d848c, at(side * 90, -0.2, -150));
    const pm = pave.mesh(new T.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); g.add(pm);
    const b = new Kit(), X = side * 290;
    b.add(new T.BoxGeometry(40, 16, 150), 0xf4f6f8, at(X, 8, -40)); b.add(new T.BoxGeometry(41, 6, 146), 0x2f77c9, at(X, 9, -40)); b.add(new T.BoxGeometry(46, 2, 156), 0xd7263d, at(X, 17, -40));
    b.add(new T.CylinderGeometry(5, 7, 38, 10), 0xffffff, at(X, 19, 75)); b.add(new T.CylinderGeometry(11, 8, 9, 10), 0x22425f, at(X, 42, 75)); b.add(new T.CylinderGeometry(12, 12, 2, 10), 0xffc400, at(X, 47.5, 75)); b.add(new T.CylinderGeometry(0.4, 0.4, 12, 5), 0xd7263d, at(X, 54, 75));
    for (const z of [130, 185]) { b.add(new T.CylinderGeometry(22, 22, 46, 16, 1, false, 0, Math.PI), 0xb9c3cd, at(X, 0, z, 0, 0, Math.PI / 2)); b.add(new T.BoxGeometry(1, 15, 30), 0x3a4653, at(X - 23.2, 7.5, z)); }
    for (const e of [1, -1]) { // windsock and end lights
      b.add(new T.CylinderGeometry(0.4, 0.4, 14, 6), 0xffffff, at(-58, 7, e * 620)); b.add(new T.CylinderGeometry(2.2, 1, 11, 8), 0xff6a00, at(-52, 13, e * 620, 0, 0, Math.PI / 2 + 0.12));
    }
    g.add(b.mesh(flat()));
    const lp = [], lc = [], L = (x, z, c) => { lp.push(x, 1.2, z); const q = new T.Color(c); lc.push(q.r, q.g, q.b); };
    for (let z = -ap.len / 2; z <= ap.len / 2; z += 60) { L(-33, z, 0xfff3b0); L(33, z, 0xfff3b0); }
    for (let x = -30; x <= 30; x += 7.5) { L(x, ap.len / 2 + 4, 0x3dff7a); L(x, -ap.len / 2 - 4, 0x3dff7a); }
    for (let i = 1; i < 9; i++) for (const e of [1, -1]) for (const x of i % 4 ? [0] : [-14, -7, 0, 7, 14]) L(x, e * (ap.len / 2 + i * 34), 0xffffff);
    const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.Float32BufferAttribute(lp, 3)); pg.setAttribute('color', new T.Float32BufferAttribute(lc, 3));
    g.add(new T.Points(pg, new T.PointsMaterial({ size: 3.2, vertexColors: true, map: dot(), transparent: true, depthWrite: false })));
    const sign = new T.Mesh(new T.PlaneGeometry(90, 13), new T.MeshBasicMaterial({ map: FS.label(ap.name, '#1b1400', '#ffc400', 1024, 148), side: T.DoubleSide })); sign.position.set(X - 24, 27, -40); sign.rotation.y = -Math.PI / 2; g.add(sign);
    return g;
  }

  function terrain(scene) {
    const N = FS.GRID_N, C = 32, cell = FS.GRID_SPAN / N, ox = FS.GRID_CX - FS.GRID_SPAN / 2, oz = FS.GRID_CZ - FS.GRID_SPAN / 2, G = FS.grid, id = (i, j) => G[clamp(j, 0, N) * (N + 1) + clamp(i, 0, N)];
    const mat = new T.MeshLambertMaterial({ vertexColors: true }), c = new T.Color(), c2 = new T.Color();
    const farm = FS.AIRPORTS.farm, crop = [0xd9c04a, 0x8fbf3f, 0x6fae3a, 0xb98f4a, 0xa6cc55, 0xe6d06a];
    for (let bj = 0; bj < N; bj += C) for (let bi = 0; bi < N; bi += C) {
      const pos = [], nor = [], col = [], idx = []; let top = -99;
      for (let j = 0; j <= C; j++) for (let i = 0; i <= C; i++) {
        const gi = bi + i, gj = bj + j, h = id(gi, gj), x = ox + gi * cell, z = oz + gj * cell; top = Math.max(top, h);
        pos.push(x, h, z);
        const nx = id(gi - 1, gj) - id(gi + 1, gj), nz = id(gi, gj - 1) - id(gi, gj + 1), l = Math.hypot(nx, 2 * cell, nz); nor.push(nx / l, 2 * cell / l, nz / l);
        const v = FS.noise(x / 330 + 50, z / 330), steep = 1 - 2 * cell / l;
        c.setHex(0x74b84a).lerp(c2.setHex(0x4f9a3f), v);
        if (Math.hypot(x - farm.x, z - farm.z) < 2300 && h > 4 && h < 60) c.lerp(c2.setHex(crop[(Math.abs(Math.imul(Math.floor(gi / 2), 7) + Math.imul(Math.floor(gj / 2), 13)) >>> 0) % 6]), 0.75);
        if (h < 7) c.lerp(c2.setHex(0xf0dca0), clamp((7 - h) / 4, 0, 1));
        c.lerp(c2.setHex(0x8d8577), clamp((h - 190) / 200 + steep * 2.2, 0, 1) * (h > 60 ? 1 : 0));
        c.lerp(c2.setHex(0xffffff), clamp((h - 470) / 90, 0, 1));
        col.push(c.r, c.g, c.b);
        if (i && j) { const b = j * (C + 1) + i, a = b - C - 1; idx.push(a - 1, b - 1, a, a, b - 1, b); }
      }
      if (top < -2) continue;
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx);
      const m = new T.Mesh(g, mat); m.matrixAutoUpdate = false; scene.add(m);
    }
  }

  const routePts = []; for (const p of FS.PLANE_ORDER) { const r = FS.makeRoute(p, 'cadet'); for (let i = 0; i < r.pts.length; i += 6) routePts.push(r.pts[i]); }
  const clear = (x, z, d) => { for (const p of routePts) if (Math.abs(p.x - x) < d && Math.abs(p.z - z) < d) return false; for (const k in FS.AIRPORTS) { const l = FS.local(FS.AIRPORTS[k], x, z); if (Math.abs(l.cross) < 420 && Math.abs(l.along) < 1500) return false; } return true; };

  function scatter(scene, kit, list) {
    const m = new T.InstancedMesh(kit.geometry(), flat(), list.length), c = new T.Color(); list.forEach((q, i) => { m.setMatrixAt(i, at(q.x, q.y, q.z, 0, q.r || 0, 0, q.s, q.sy || q.s, q.s)); if (q.c) m.setColorAt(i, c.setHex(q.c)); });
    m.frustumCulled = false; scene.add(m); return m;
  }

  FS.Scenery = class {
    constructor(scene, low) {
      this.scene = scene; this.low = low;
      scene.fog = new T.Fog(HAZE, 3200, 15500); scene.background = new T.Color(HAZE);
      scene.add(new T.HemisphereLight(0xffffff, 0x8fae7a, 2.0)); const sun = new T.DirectionalLight(0xfff1d0, 2.1); sun.position.set(-0.5, 0.75, 0.55); scene.add(sun);
      // Sky dome
      const sg = new T.SphereGeometry(15000, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), p = sg.attributes.position, col = [], c = new T.Color(), top = new T.Color(0x2a86dc), mid = new T.Color(0x7cc4ee), hz = new T.Color(HAZE);
      for (let i = 0; i < p.count; i++) { const h = clamp(p.getY(i) / 15000, 0, 1); c.copy(hz).lerp(mid, clamp(h * 4.5, 0, 1)).lerp(top, clamp((h - 0.15) * 1.6, 0, 1)); col.push(c.r, c.g, c.b); }
      sg.setAttribute('color', new T.Float32BufferAttribute(col, 3)); this.sky = new T.Mesh(sg, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false })); this.sky.renderOrder = -2; scene.add(this.sky);
      const sc = document.createElement('canvas'); sc.width = sc.height = 128; const x = sc.getContext('2d'), gr = x.createRadialGradient(64, 64, 6, 64, 64, 64); gr.addColorStop(0, '#fff'); gr.addColorStop(0.22, '#fff6c8'); gr.addColorStop(0.3, 'rgba(255,236,160,.45)'); gr.addColorStop(1, 'rgba(255,236,160,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
      this.sun = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(sc), fog: false, depthWrite: false, transparent: true })); this.sun.scale.setScalar(4200); this.sun.renderOrder = -1; scene.add(this.sun);
      // Sea
      const wc = document.createElement('canvas'); wc.width = wc.height = 128; const w = wc.getContext('2d'); w.fillStyle = '#2f9bd0'; w.fillRect(0, 0, 128, 128); for (let i = 0; i < 70; i++) { w.fillStyle = i % 3 ? 'rgba(255,255,255,.10)' : 'rgba(0,50,110,.12)'; w.fillRect(rnd() * 128, rnd() * 128, 8 + rnd() * 26, 2); }
      this.waterTex = new T.CanvasTexture(wc); this.waterTex.colorSpace = T.SRGBColorSpace; this.waterTex.wrapS = this.waterTex.wrapT = T.RepeatWrapping; this.waterTex.repeat.set(260, 260); this.waterTex.anisotropy = 4;
      const sea = new T.Mesh(new T.PlaneGeometry(52000, 52000).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: this.waterTex })); sea.position.set(FS.GRID_CX, 0, FS.GRID_CZ); scene.add(sea);
      terrain(scene);
      for (const k in FS.AIRPORTS) scene.add(airport(FS.AIRPORTS[k]));
      this.props(); this.gates(); this.fx();
    }
    props() {
      const s = this.scene, F = FS.ground;
      // Trees
      const tree = new Kit(); tree.add(new T.CylinderGeometry(1, 1.3, 5, 5), 0x7a5a3a, at(0, 2.5, 0)); tree.add(new T.ConeGeometry(6, 12, 6), 0x2f7a3c, at(0, 10, 0)); tree.add(new T.ConeGeometry(4.4, 10, 6), 0x3b8f47, at(0, 16, 0));
      const round = new Kit(); round.add(new T.CylinderGeometry(1, 1.3, 6, 5), 0x7a5a3a, at(0, 3, 0)); round.add(new T.IcosahedronGeometry(6.5, 0), 0x58a83c, at(0, 11, 0));
      const A = [], B = [], want = this.low ? 700 : 1300;
      for (let i = 0; i < 20000 && A.length + B.length < want; i++) {
        const x = FS.GRID_CX + (rnd() - 0.5) * 19000, z = FS.GRID_CZ + (rnd() - 0.5) * 19000, h = FS.terrain(x, z);
        if (h < 9 || h > 330 || FS.noise(x / 700, z / 700) < 0.42 || !clear(x, z, 130)) continue;
        for (let q = 0; q < 4; q++) { const X = x + (rnd() - 0.5) * 120, Z = z + (rnd() - 0.5) * 120; if (FS.landable(X, Z)) continue; const y = FS.terrain(X, Z); if (y > 6) (h > 90 || rnd() < 0.3 ? A : B).push({ x: X, y: y - 1, z: Z, s: 1 + rnd() * 1.1, r: rnd() * 6 }); }
      }
      scatter(s, tree, A); scatter(s, round, B);
      // Villages
      const house = new Kit(); house.add(new T.BoxGeometry(14, 9, 18), 0xffffff, at(0, 4.5, 0)); const roof = new Kit(); roof.add(new T.ConeGeometry(14, 8, 4, 1).rotateY(Math.PI / 4), 0xffffff, at(0, 13, 0, 0, 0, 0, 0.86, 1, 1.08));
      const H = [], R = [], wall = [0xfff4dc, 0xffe0c2, 0xd8ecff, 0xffffff, 0xffd9dc], rf = [0xc94f3a, 0xb5452f, 0x3f6fae, 0x8a4a35];
      for (const v of [[950, -900, 26], [-1100, -2300, 24], [2300, -4200, 22], [-4200, -5600, 20], [4400, -5300, 22]]) for (let i = 0; i < v[2]; i++) {
        const x = v[0] + (i % 6 - 2.5) * 62 + rnd() * 16, z = v[1] + ((i / 6 | 0) - 2) * 66 + rnd() * 16, y = FS.terrain(x, z); if (y < 8 || !clear(x, z, 60)) continue;
        const q = { x, y: y - 1, z, s: 1.2 + rnd() * 0.6, r: (rnd() * 4 | 0) * Math.PI / 2 }; H.push(Object.assign({ c: wall[i % 5] }, q)); R.push(Object.assign({ c: rf[i % 4] }, q));
      }
      scatter(s, house, H); scatter(s, roof, R);
      // City by the beach
      const tower = new Kit(); tower.add(new T.BoxGeometry(1, 1, 1), 0xffffff, at(0, 0.5, 0)); for (let i = 0; i < 6; i++) tower.add(new T.BoxGeometry(1.02, 0.06, 1.02), 0x37597a, at(0, 0.12 + i * 0.145, 0));
      const C = []; for (let i = 0; i < 34; i++) { const x = 6300 + (i % 7) * 95, z = -7900 + (i / 7 | 0) * 105, y = FS.terrain(x, z); if (y > 5 && clear(x, z, 60)) C.push({ x, y: y - 3, z, s: 44, sy: 60 + rnd() * 130, c: [0xffe9c9, 0xcfe4f7, 0xf7c9b4, 0xffffff, 0xbfd8c9][i % 5] }); }
      if (C.length) scatter(s, tower, C);
      // Barn and silo at Farm Field
      const k = new Kit(), put = (x, z) => FS.terrain(x, z);
      { const x = 3100, z = -2350, y = put(x, z); k.add(new T.BoxGeometry(34, 18, 50), 0xc0392b, at(x, y + 9, z)); k.add(new T.CylinderGeometry(20, 20, 52, 4, 1), 0x6b2a22, at(x, y + 20, z, Math.PI / 2, Math.PI / 4, 0, 1, 1, 0.6)); k.add(new T.CylinderGeometry(9, 9, 40, 12), 0xdfe5ea, at(x + 34, y + 20, z)); k.add(new T.SphereGeometry(9, 12, 6), 0xb8c2cb, at(x + 34, y + 40, z)); }
      // Lighthouse
      for (let r = 500; r < 9000; r += 60) { const x = 1200 + r, z = 700 + r * 0.25; if (FS.terrain(x, z) < 4) { const y = 0; for (let i = 0; i < 5; i++) k.add(new T.CylinderGeometry(9 - i * 0.9, 10 - i * 0.9, 14, 12), i % 2 ? 0xd7263d : 0xffffff, at(x - 60, y + 9 + i * 14, z)); k.add(new T.CylinderGeometry(6, 6, 8, 10), 0xfff2a0, at(x - 60, 80, z)); k.add(new T.ConeGeometry(8, 8, 10), 0xd7263d, at(x - 60, 88, z)); break; } }
      s.add(k.mesh(flat()));
      // Friendly lake monster
      const M = new Kit(), g = 0x3fae7a; for (let i = 0; i < 4; i++) M.add(new T.TorusGeometry(26 - i * 4, 8 - i * 1.3, 8, 14, Math.PI), g, at(i * 52, -4, 0));
      M.add(new T.CylinderGeometry(6, 9, 62, 10), g, at(-52, 28, 0, 0, 0, 0.18)); M.add(new T.SphereGeometry(13, 12, 8), g, at(-64, 62, 0, 0, 0, 0, 1.5, 0.9, 1)); for (const e of [1, -1]) { M.add(new T.SphereGeometry(3.6, 8, 6), 0xffffff, at(-66, 71, e * 7)); M.add(new T.SphereGeometry(1.9, 8, 6), 0x111111, at(-69, 72, e * 7.6)); }
      this.monster = M.mesh(flat()); this.monster.position.set(FS.LAKE.x, 0, FS.LAKE.z); s.add(this.monster);
      // Balloons
      this.balloons = []; [[1500, 330, -1200], [-900, 420, -4300], [3600, 480, -5600], [-3600, 520, -6100], [5200, 420, -3600], [-2500, 260, 100]].forEach((b, i) => {
        const q = new Kit(), cs = [[0xd7263d, 0xffc400], [0x0f5fd0, 0xffffff], [0xff7a00, 0xffffff], [0x17a673, 0xffc400], [0x8e3bbf, 0xffc400], [0xd7263d, 0xffffff]][i];
        for (let a = 0; a < 10; a++) q.add(new T.SphereGeometry(26, 3, 12, a * Math.PI / 5, Math.PI / 5), cs[a % 2], at(0, 40, 0, 0, 0, 0, 1, 1.12, 1)); q.add(new T.BoxGeometry(9, 7, 9), 0x8a5a2b, at(0, 0, 0)); for (const u of [1, -1]) for (const v of [1, -1]) q.add(new T.CylinderGeometry(0.3, 0.3, 14, 3), 0x333333, at(u * 5, 8, v * 5));
        const m = q.mesh(flat()); m.position.set(b[0], b[1], b[2]); m.base = b[1]; s.add(m); this.balloons.push(m);
      });
      // Clouds
      const puff = new Kit(); puff.add(new T.IcosahedronGeometry(1, 1), 0xffffff); const L = []; for (let i = 0; i < (this.low ? 26 : 46); i++) { const x = FS.GRID_CX + (rnd() - 0.5) * 24000, z = FS.GRID_CZ + (rnd() - 0.5) * 24000, y = 620 + rnd() * 500, w = 90 + rnd() * 120; for (let j = 0; j < 5; j++) L.push({ x: x + (j - 2) * w * 0.75, y: y + rnd() * 25, z: z + (rnd() - 0.5) * w, s: w * (1 - Math.abs(j - 2) * 0.22), sy: w * 0.42 * (1 - Math.abs(j - 2) * 0.2) }); }
      const cl = scatter(s, puff, L); cl.material = new T.MeshLambertMaterial({ color: 0xffffff, emissive: 0x8a9aa8 });
      // Gold stars
      const st = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, r = i % 2 ? 17 : 38; st[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); }
      const sg = new T.ExtrudeGeometry(st, { depth: 9, bevelEnabled: false }).translate(0, 0, -4.5), sm = new T.MeshLambertMaterial({ color: 0xffc400, emissive: 0x9a6a00, fog: false });
      this.stars = FS.STARS.map(p => { const m = new T.Mesh(sg, sm); m.position.set(p.x, p.y, p.z); m.visible = false; s.add(m); return m; });
      // Blob shadow
      const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
      this.shadow = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -16 })); s.add(this.shadow);
    }
    gates() {
      this.gatePool = []; const ring = new T.TorusGeometry(1, 0.075, 8, 36), k = new Kit(); for (const e of [1, -1]) { k.add(new T.BoxGeometry(0.14, 1.9, 0.14), 0xffffff, at(e * 1.25, 0, 0)); k.add(new T.BoxGeometry(2.64, 0.14, 0.14), 0xffffff, at(0, e * 0.95, 0)); } const sq = k.geometry();
      for (let i = 0; i < 4; i++) { const mk = g => new T.Mesh(g, new T.MeshBasicMaterial({ color: 0xffc400, transparent: true, fog: false })); const G = new T.Group(), a = mk(ring), b = mk(sq); G.add(a, b); G.ring = a; G.sq = b; G.visible = false; this.scene.add(G); this.gatePool.push(G); }
    }
    showGates(coach, time) {
      const r = coach && coach.route;
      this.gatePool.forEach((G, i) => {
        const g = r && r.gates[coach.gate + i]; G.visible = !!g && coach.phase !== 'rollout' && coach.phase !== 'done'; if (!G.visible) return;
        const m = g.kind === 'land' ? G.sq : G.ring; G.sq.visible = g.kind === 'land'; G.ring.visible = !G.sq.visible;
        G.position.set(g.x, g.y + coach.sim.spec.gearHeight, g.z); G.rotation.y = -g.hdg; G.scale.setScalar(g.r * (i ? 1 : 1 + 0.05 * Math.sin(time * 6)));
        m.material.color.setHex(g.kind === 'land' ? 0x25e06b : i ? 0xffd75a : 0xff8a00); m.material.opacity = i ? 0.75 - i * 0.17 : 1;
      });
    }
    fx() {
      const n = 160; this.fxN = n; this.fxi = 0; this.fp = new Float32Array(n * 3).fill(-9999); this.fc = new Float32Array(n * 3); this.fv = []; for (let i = 0; i < n; i++) this.fv.push({ x: 0, y: 0, z: 0, t: 0 });
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(this.fp, 3)); g.setAttribute('color', new T.BufferAttribute(this.fc, 3)); this.fg = g;
      const p = new T.Points(g, new T.PointsMaterial({ size: 11 * Math.min(window.devicePixelRatio || 1, 1.5), sizeAttenuation: false, vertexColors: true, map: dot(), transparent: true, depthWrite: false, fog: false })); p.frustumCulled = false; this.scene.add(p);
    }
    burst(x, y, z, colors, n, speed, vel) {
      const c = new T.Color(); for (let i = 0; i < n; i++) { const k = this.fxi = (this.fxi + 1) % this.fxN, a = Math.random() * 6.28, b = Math.random() * 2 - 1, r = Math.sqrt(1 - b * b), s = speed * (0.4 + Math.random() * 0.6); this.fp.set([x, y, z], k * 3); c.setHex(colors[i % colors.length]); this.fc.set([c.r, c.g, c.b], k * 3); Object.assign(this.fv[k], { x: Math.cos(a) * r * s + (vel ? vel.x : 0), y: b * s + (vel ? vel.y : 0), z: Math.sin(a) * r * s + (vel ? vel.z : 0), t: 1.3 }); }
    }
    update(dt, time, cam, sim, coach) {
      this.sky.position.set(cam.position.x, 0, cam.position.z); this.sun.position.set(cam.position.x - 7600, 7600, cam.position.z - 9800);
      this.waterTex.offset.set(time * 0.004, time * 0.006);
      this.balloons.forEach((b, i) => { b.position.y = b.base + Math.sin(time * 0.4 + i) * 14; b.rotation.y = time * 0.1 + i; });
      this.monster.position.y = Math.sin(time * 0.8) * 5 - 3; this.monster.rotation.y = time * 0.05; this.monster.position.x = FS.LAKE.x + Math.sin(time * 0.05) * 200;
      this.stars.forEach((m, i) => { const s = coach && coach.stars[i]; m.visible = !!s && !s.got; m.rotation.y = time * 1.5; });
      this.showGates(coach, time);
      for (let i = 0; i < this.fxN; i++) { const v = this.fv[i]; if (v.t <= 0) continue; v.t -= dt; if (v.t <= 0) { this.fp[i * 3 + 1] = -9999; continue; } this.fp[i * 3] += v.x * dt; this.fp[i * 3 + 1] += v.y * dt; this.fp[i * 3 + 2] += v.z * dt; v.y -= 14 * dt; }
      this.fg.attributes.position.needsUpdate = this.fg.attributes.color.needsUpdate = true;
      if (sim) { const h = sim.hGround, k = clamp(1 - h / 220, 0, 1), sz = { cessna: 11, jumbo: 40, fighter: 17 }[sim.spec.id]; this.shadow.visible = k > 0; this.shadow.position.set(sim.x, FS.ground(sim.x, sim.z) + 0.35, sim.z); this.shadow.rotation.y = -sim.hdg; this.shadow.scale.set(sz, 1, sz * 1.05); this.shadow.material.opacity = k * 0.8; }
    }
  };
})();
