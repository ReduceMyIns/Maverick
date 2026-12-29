// Puts it all together: menu, flight loop, cameras and buttons.
(function () {
  const FS = window.FS, T = THREE, $ = id => document.getElementById(id), clamp = FS.clamp, D = Math.PI / 180;
  const N = window.Tablet; // Android app bridge
  const STAR = '<svg viewBox="0 0 24 24"><path d="M12 1.5l3.2 6.9 7.5.9-5.5 5.2 1.4 7.4L12 18.2l-6.6 3.7 1.4-7.4L1.3 9.3l7.5-.9z"/></svg>';
  const ICON = {
    star: STAR, ring: '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M12 1.5a10.5 10.5 0 1 0 0 21 10.5 10.5 0 0 0 0-21Zm0 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13Z"/></svg>',
    gate: '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M1 4h22v16H1zm4 4v8h14V8z"/></svg>', loop: '<svg viewBox="0 0 24 24"><path d="M12 4a8 8 0 1 1-7.7 5.8l2.8.8A5 5 0 1 0 12 7v3L6.5 5.5 12 1z"/></svg>'
  };
  const MISSIONS = [
    { id: 'guided', t: 'Take off and land', v: 'Take off, fly through the rings, and land.', i: '<svg viewBox="0 0 24 24"><path d="M2 20h20v2.5H2zM3 14l2.2-.6 2.3 1.5 4.6-1.3L7.5 6l2.6-.7 7.2 6.8 3.3-.9c1.9-.5 2.7 2.2.8 2.8L6.2 18z"/></svg>' },
    { id: 'land', t: 'Just land it', v: 'Practice landing.', i: '<svg viewBox="0 0 24 24"><path d="M2 20h20v2.5H2zM2.5 6.5l2 .5 1.4 2.4 4.6 1.3L10.3 2l2.6.7 3.1 9.5 3.3.9c1.9.5 1.2 3.2-.8 2.8L3.5 11.8z"/></svg>' },
    { id: 'free', t: 'Fly anywhere', v: 'Fly anywhere and find the gold stars.', i: STAR }
  ];

  // ---- saved choices and stars ----
  const DEF = { plane: 'cessna', level: 'cadet', view: 'out', sound: true, voice: true, flapsBtn: false, sens: 'normal', flip: false, stick: false, best: {} };
  let S = Object.assign({}, DEF); try { S = Object.assign(S, JSON.parse(localStorage.getItem('maverick') || '{}')); } catch (e) { /* first run */ }
  if (!FS.PLANES[S.plane]) S.plane = 'cessna'; if (!FS.LEVELS[S.level]) S.level = 'cadet';
  const save = () => { try { localStorage.setItem('maverick', JSON.stringify(S)); } catch (e) { /* play on without saving */ } };

  const audio = new FS.Audio(), input = new FS.Input(S); audio.sound = S.sound; audio.voice = S.voice;
  let renderer, scene, cam, world, cockpit, planes = {}, mode = 'menu', sim = null, coach = null, mission = 'guided', time = 0, last = 0, acc = 0;
  let orbit = { yaw: 0, pitch: 0, t: -9 }, camHdg = 0, camPitch = 0, menuA = 0.6, sayT = 0, lastIcon = '', cockpitT = 0, shake = 0, ratio = 1, slow = 0, frames = 0, holdT = 0;

  // ---- start up ----
  function boot() {
    const cv = $('view'); renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
    ratio = Math.min(window.devicePixelRatio || 1, 1.5); renderer.setPixelRatio(ratio);
    scene = new T.Scene(); cam = new T.PerspectiveCamera(58, 1, 1.5, 24000);
    const low = (navigator.hardwareConcurrency || 4) < 4 || (navigator.deviceMemory || 4) < 2;
    world = new FS.Scenery(scene, low); for (const id of FS.PLANE_ORDER) { planes[id] = FS.buildPlane(id); planes[id].visible = false; scene.add(planes[id]); }
    cockpit = new FS.Cockpit($('panel'), $('live'));
    makeThumbs(); buildMenu(); bind(); resize(); toMenu();
    requestAnimationFrame(t => { last = t; frame(t); });
    setTimeout(() => $('loading').remove(), 60);
  }
  function makeThumbs() {
    const s = new T.Scene(), c = new T.PerspectiveCamera(26, 1.8, 0.5, 400); s.add(new T.HemisphereLight(0xffffff, 0x8899aa, 2.4)); const l = new T.DirectionalLight(0xffffff, 2.2); l.position.set(-1, 2, -1.5); s.add(l);
    renderer.setPixelRatio(1); renderer.setSize(360, 200, false); renderer.setClearColor(0, 0); FS.thumbs = {};
    for (const id of FS.PLANE_ORDER) { const p = planes[id], q = { cessna: 17, jumbo: 60, fighter: 27 }[id]; s.add(p); p.visible = true; p.position.set(0, 0, 0); p.rotation.set(0, 0, 0); c.position.set(-q * 0.62, q * 0.26, -q * 0.74); c.lookAt(0, 0, 0); renderer.render(s, c); FS.thumbs[id] = renderer.domElement.toDataURL(); p.visible = false; scene.add(p); }
    renderer.setPixelRatio(ratio);
  }
  function resize() {
    const w = innerWidth, h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    if (sim) cockpit.layout(sim.spec.id, w, h);
  }

  // ---- menu ----
  const starRow = n => '<div class="stars">' + [1, 2, 3].map(i => STAR.replace('<svg', `<svg class="${i <= n ? 'on' : ''}"`)).join('') + '</div>';
  function buildMenu() {
    $('missions').innerHTML = MISSIONS.map(m => `<button data-m="${m.id}">${m.i}<span>${m.t}</span></button>`).join('');
    $('missions').querySelectorAll('button').forEach(b => b.onclick = () => { audio.start(); audio.play('tap'); input.ask(); fillScreen(); startFlight(b.dataset.m); });
    drawChoices();
  }
  function drawChoices() {
    $('planes').innerHTML = FS.PLANE_ORDER.map(id => `<button data-p="${id}" aria-pressed="${S.plane === id}"><img alt="" src="${FS.thumbs[id]}"><b>${FS.PLANES[id].name}</b>${starRow(Math.max(0, ...FS.LEVEL_ORDER.map(l => S.best[id + '-' + l] || 0)))}</button>`).join('');
    $('levels').innerHTML = FS.LEVEL_ORDER.map(id => `<button data-l="${id}" aria-pressed="${S.level === id}">${FS.LEVELS[id].name}</button>`).join('');
    $('planes').querySelectorAll('button').forEach(b => b.onclick = () => { audio.start(); audio.play('tap'); S.plane = b.dataset.p; save(); drawChoices(); audio.speak(`${FS.PLANES[S.plane].sayName}. ${FS.PLANES[S.plane].tag}!`, true); });
    $('levels').querySelectorAll('button').forEach(b => b.onclick = () => { audio.start(); audio.play('tap'); S.level = b.dataset.l; save(); drawChoices(); audio.speak({ cadet: 'Cadet. The co-pilot helps you.', pilot: 'Pilot. You do more of the flying.', ace: 'Ace! It is bumpy, and you do it all.' }[S.level], true); });
  }
  const show = (...ids) => ['menu', 'hud', 'hold', 'paused', 'result', 'settings', 'panel', 'live'].forEach(i => { $(i).hidden = !ids.includes(i); });
  // ---- in a web browser: full screen, no flipping over, and the screen stays lit ----
  const touch = matchMedia('(pointer: coarse)').matches; let awake = null;
  function fillScreen() {
    if (N || !touch) return; const e = document.documentElement, go = e.requestFullscreen || e.webkitRequestFullscreen;
    const lock = () => { try { screen.orientation.lock('landscape').catch(() => {}); } catch (x) { /* not offered here */ } };
    if (!go || document.fullscreenElement) { lock(); return; }
    try { const p = go.call(e, { navigationUI: 'hide' }); p && p.then ? p.then(lock, () => {}) : lock(); } catch (x) { /* play in the window */ }
  }
  function stayAwake() { if (N || awake || !navigator.wakeLock) return; navigator.wakeLock.request('screen').then(w => { awake = w; w.addEventListener('release', () => { awake = null; }); }).catch(() => {}); }
  if (!N && 'serviceWorker' in navigator && location.protocol.startsWith('http')) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));

  function toMenu() { mode = 'menu'; sim = coach = null; audio.engine(null, false); audio.hush(); N && N.lock && N.lock(false); show('menu'); drawChoices(); for (const id in planes) planes[id].visible = false; cam.clearViewOffset(); }

  // ---- begin a flight ----
  function startFlight(m) {
    mission = m; sim = new FS.Sim(S.plane, S.level, { manualFlaps: S.flapsBtn }); coach = new FS.Coach(sim, S.plane, S.level, m);
    for (const id in planes) planes[id].visible = id === S.plane;
    camHdg = sim.hdg; camPitch = 0; orbit = { yaw: 0, pitch: 0, t: -9 }; acc = 0; cockpit.layout(S.plane, innerWidth, innerHeight);
    $('gear').hidden = !sim.spec.retract; $('flaps').hidden = !S.flapsBtn; $('roll').hidden = S.plane !== 'fighter'; $('coach').className = 'quiet'; lastIcon = ''; setThrottleUI();
    N && N.lock && N.lock(true);
    if (S.stick || !input.hasTilt) { input.calibrate(); fly(); return; }
    mode = 'hold'; holdT = 3.2; applyView(); $('hold').hidden = false; $('hud').hidden = true; $('holdPose').innerHTML = '<div class="tab"></div>'; audio.speak('Hold the tablet like a steering wheel.', true);
  }
  function fly() { stayAwake(); mode = 'fly'; applyView(); $('hold').hidden = true; $('stick').hidden = !input.usingStick; $('gauges').hidden = $('map').hidden = S.view === 'in'; }
  function applyView() {
    show('hud', ...(S.view === 'in' ? ['panel', 'live'] : [])); if (mode === 'hold') $('hold').hidden = false;
    $('camLabel').textContent = S.view === 'in' ? 'Outside' : 'Cockpit'; $('gauges').hidden = $('map').hidden = S.view === 'in';
  }

  // ---- coach messages and effects ----
  function tell(line, urgent) {
    $('say').textContent = line.t; $('coach').className = line.i === 'star' ? 'good' : ''; setIcon(line.i); sayT = 4.5; audio.speak(line.v, urgent);
  }
  function setIcon(i) {
    const n = coach && coach.need, pose = { tiltBack: [0, -38], tiltFwd: [0, 38], tiltLeft: [-28, 0], tiltRight: [28, 0], tiltLR: [24, 0], level: [0, 0] }[i];
    let h; if (pose) { const r = n && i !== 'level' && i !== 'tiltLR' ? clamp(n.roll * 34, -34, 34) : pose[0], p = n && i !== 'level' && i !== 'tiltLR' ? clamp(-n.pitch * 46, -46, 46) : pose[1]; h = `<div class="tab" style="--r:${Math.abs(r) < 3 && Math.abs(p) < 3 ? pose[0] : Math.round(r)};--p:${Math.abs(r) < 3 && Math.abs(p) < 3 ? pose[1] : Math.round(p)}"></div>`; }
    else if (/throttle/.test(i)) h = `<div class="lev ${i === 'throttleDown' ? 'down' : ''}"></div>`;
    else if (i === 'gear' || i === 'flaps') h = $(i).querySelector('svg').outerHTML; else h = ICON[i] || STAR;
    if (h !== lastIcon) { $('pose').innerHTML = h; lastIcon = h; }
  }
  function handleOut() {
    const P = [0xffc400, 0xff8a00, 0xffffff];
    for (const o of coach.out) {
      if (o.line) tell(o.line, o.urgent);
      const f = { x: Math.sin(sim.hdg) * sim.v * 0.8, y: sim.vs, z: -Math.cos(sim.hdg) * sim.v * 0.8 };
      if (o.fx === 'ring') { audio.play('ring', coach.hits); world.burst(o.gate.x, o.gate.y, o.gate.z, o.gate.kind === 'land' ? [0x25e06b, 0xffffff] : P, 34, 26 * sim.spec.gateScale, f); }
      if (o.fx === 'star') { audio.play('star'); world.burst(o.star.x, o.star.y, o.star.z, P, 60, 40, f); }
      if (o.fx === 'touchdown') { audio.play('touchdown'); shake = clamp(0.25 + (o.sink || 1) * 0.15, 0, 1); world.burst(sim.x, FS.RUNWAY_Y + 0.5, sim.z, [0xffffff, 0xd6dbe0], 24, 6, { x: f.x * 0.3, y: 3, z: f.z * 0.3 }); }
      if (o.fx === 'splash' || o.fx === 'bump') { audio.play(o.fx); shake = 0.8; }
      if (o.fx === 'miss') audio.play('miss');
      if (o.fx === 'respawn') { camHdg = sim.hdg; }
    }
    coach.out.length = 0;
  }
  function finish() {
    const r = coach.done; mode = 'result'; audio.play('win'); const key = S.plane + '-' + S.level; S.best[key] = Math.max(S.best[key] || 0, r.stars); save();
    const t = ['Safe landing!', 'Great landing!', 'Perfect landing!'][r.stars - 1]; $('rTitle').textContent = t; $('rStars').innerHTML = [1, 2, 3].map(i => STAR.replace('<svg', `<svg class="${i <= r.stars ? 'on' : ''}"`)).join('');
    const extra = r.total ? `${r.hits} of ${r.total} rings` : `${r.found} of ${r.starTotal} gold stars`; $('rText').textContent = extra + (r.airport ? ` · ${r.airport.name}` : ''); show('result', ...(S.view === 'in' ? ['panel', 'live'] : []));
    audio.speak(`${t} ${r.stars === 3 ? 'Three stars! You are amazing, Maverick!' : r.stars === 2 ? 'Two stars! Well done, Maverick!' : 'You did it, Maverick! One star.'}`, true);
  }

  // ---- buttons ----
  function setThrottle(clientY) { const r = $('track').getBoundingClientRect(); sim.throttle = clamp((r.bottom - clientY) / r.height, 0, 1); if (sim.throttle > 0.96) sim.throttle = 1; if (sim.throttle < 0.05) sim.throttle = 0; if (coach.target !== null && Math.abs(sim.throttle - coach.target) < 0.035) sim.throttle = coach.target; }
  function setThrottleUI() {
    const h = $('track').clientHeight, q = sim.throttle; $('lever').style.bottom = 60 + q * h + 'px'; $('fill').style.height = Math.max(0, q * h - 5) + 'px'; $('throttle').setAttribute('aria-valuenow', Math.round(q * 100));
    const m = coach.target; $('mark').hidden = m === null; if (m !== null) { $('mark').style.bottom = m * 100 + '%'; $('mark').classList.toggle('pulse', Math.abs(q - m) > 0.08); }
  }
  function bind() {
    const th = $('throttle'); let tid = null;
    th.addEventListener('pointerdown', e => { if (mode !== 'fly') return; tid = e.pointerId; try { th.setPointerCapture(tid); } catch (x) { /* synthetic */ } coach.throttleHeld = true; coach.copMove = false; coach.idleT = 0; setThrottle(e.clientY); });
    th.addEventListener('pointermove', e => { if (e.pointerId === tid && mode === 'fly') setThrottle(e.clientY); });
    const tup = e => { if (e.pointerId === tid) { tid = null; if (coach) coach.throttleHeld = false; } }; th.addEventListener('pointerup', tup); th.addEventListener('pointercancel', tup);
    const st = $('stick'); let sid = null; const sm = e => { const r = st.getBoundingClientRect(), x = clamp((e.clientX - r.left - r.width / 2) / 60, -1, 1), y = clamp((e.clientY - r.top - r.height / 2) / 60, -1, 1); input.stick = { roll: x, pitch: y }; st.firstElementChild.style.transform = `translate(${x * 50}px,${y * 50}px)`; };
    st.addEventListener('pointerdown', e => { sid = e.pointerId; try { st.setPointerCapture(sid); } catch (x) { /* synthetic */ } sm(e); }); st.addEventListener('pointermove', e => { if (e.pointerId === sid) sm(e); });
    const sup = e => { if (e.pointerId === sid) { sid = null; input.stick = { roll: 0, pitch: 0 }; st.firstElementChild.style.transform = ''; } }; st.addEventListener('pointerup', sup); st.addEventListener('pointercancel', sup);
    // Drag the sky to look around the plane from outside
    let look = null; $('hud').addEventListener('pointerdown', e => { if (e.target === $('hud') && S.view === 'out') look = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: orbit.yaw, pitch: orbit.pitch }; });
    $('hud').addEventListener('pointermove', e => { if (look && e.pointerId === look.id) { orbit.yaw = look.yaw - (e.clientX - look.x) * 0.007; orbit.pitch = clamp(look.pitch + (e.clientY - look.y) * 0.004, -0.15, 1.1); orbit.t = time; } });
    const lup = e => { if (look && e.pointerId === look.id) look = null; }; $('hud').addEventListener('pointerup', lup); $('hud').addEventListener('pointercancel', lup);
    const tap = (id, f) => { $(id).onclick = () => { audio.play('tap'); f(); }; };
    tap('cam', () => { S.view = S.view === 'in' ? 'out' : 'in'; save(); applyView(); cockpitT = 0; });
    tap('gear', () => { if (sim.onGround) return; sim.gearCmd = sim.gearCmd ? 0 : 1; audio.play('gear'); if (coach.want && coach.want.startsWith('gear')) coach.want = null; });
    tap('flaps', () => { sim.flapsCmd = sim.flapsCmd > 0 ? 0 : 1; audio.play('gear'); });
    tap('roll', () => { if (sim.barrelRoll(input.roll < -0.1 ? -1 : 1)) audio.speak('Barrel roll!', true); });
    tap('pause', pause); tap('resume', resume); tap('restart', () => startFlight(mission)); tap('quit', toMenu); tap('home', toMenu); tap('again', () => startFlight(mission));
    tap('recenter', () => { resume(); mode = 'hold'; holdT = 3.2; $('hold').hidden = false; });
    let hold = null; const g = $('grown'); g.addEventListener('pointerdown', () => { g.classList.add('press'); hold = setTimeout(() => { g.classList.remove('press'); openSettings(); }, 1200); }); for (const k of ['pointerup', 'pointerleave', 'pointercancel']) g.addEventListener(k, () => { clearTimeout(hold); g.classList.remove('press'); });
    tap('closeSet', () => show('menu'));
    let wipe = 0; $('wipe').onclick = () => { if (!wipe) { wipe = 1; $('wipe').textContent = 'Tap again to clear'; setTimeout(() => { wipe = 0; $('wipe').textContent = 'Clear stars'; }, 3000); } else { S.best = {}; save(); drawChoices(); $('wipe').textContent = 'Cleared'; } };
    $('update').hidden = !(N && N.update); $('update').onclick = () => N.update(); $('ver').textContent = 'Version ' + (window.APP_VERSION || '');
    addEventListener('resize', resize); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); }); document.addEventListener('contextmenu', e => e.preventDefault());
  }
  function pause() { if (mode !== 'fly' && mode !== 'hold') { audio.pause(true); return; } mode = 'paused'; $('hold').hidden = true; $('paused').hidden = false; audio.pause(true); }
  function resume() { stayAwake(); fillScreen(); $('paused').hidden = true; audio.pause(false); mode = 'fly'; $('hud').hidden = false; $('stick').hidden = !input.usingStick; }
  FS.back = () => { if (mode === 'fly' || mode === 'hold') pause(); else if (mode === 'menu') { if ($('settings').hidden) return false; show('menu'); } else toMenu(); return true; };
  FS.appPaused = pause; FS.appResumed = () => { if (mode !== 'paused') audio.pause(false); };

  const OPTS = [['voice', 'Coach talks', [true, false], ['On', 'Off']], ['sound', 'Engine and sounds', [true, false], ['On', 'Off']], ['flapsBtn', 'Flaps', [false, true], ['Automatic', 'Own button']], ['sens', 'Tilt feel', ['gentle', 'normal', 'quick'], ['Gentle', 'Normal', 'Quick']], ['flip', 'Tilt back means', [false, true], ['Go up', 'Go down']], ['stick', 'Steer with', [false, true], ['Tilt', 'Touch stick']]];
  function openSettings() { $('opts').innerHTML = OPTS.map((o, i) => `<button data-i="${i}"><span>${o[1]}</span><b>${o[3][Math.max(0, o[2].indexOf(S[o[0]]))]}</b></button>`).join(''); $('opts').querySelectorAll('button').forEach(b => b.onclick = () => { const o = OPTS[b.dataset.i]; S[o[0]] = o[2][(o[2].indexOf(S[o[0]]) + 1) % o[2].length]; save(); audio.start(); audio.voice = S.voice; audio.setSound(S.sound); if (!S.voice) audio.hush(); openSettings(); }); show('menu', 'settings'); }

  // ---- cameras ----
  const v1 = new T.Vector3(), v2 = new T.Vector3(), eul = new T.Euler(0, 0, 0, 'YXZ');
  function placePlane() { const p = planes[S.plane]; p.position.set(sim.x, sim.y, sim.z); p.rotation.set(sim.pitch, -sim.hdg, -(sim.bank + sim.roll360), 'YXZ'); p.visible = S.view === 'out' || mode === 'menu'; }
  function setCamera(dt) {
    const w = innerWidth, h = innerHeight, sp = sim.spec, jolt = shake > 0.01 ? (Math.random() - 0.5) * shake : 0; shake *= Math.exp(-dt * 4);
    if (S.view === 'in') {
      cam.fov = 60; cam.setViewOffset(w, h, 0, h * (sp.id === 'fighter' ? 0.13 : 0.17), w, h);
      eul.set(sim.pitch, -sim.hdg, -(sim.bank + sim.roll360), 'YXZ'); cam.quaternion.setFromEuler(eul); v1.fromArray(sp.eye).applyQuaternion(cam.quaternion); cam.position.set(sim.x + v1.x, sim.y + v1.y + jolt * 0.4, sim.z + v1.z); return;
    }
    cam.fov = 58; cam.setViewOffset(w, h, 0, 0, w, h);
    camHdg += FS.wrap(sim.hdg - camHdg) * Math.min(1, dt * 3.2); camPitch += (sim.gamma - camPitch) * Math.min(1, dt * 2.5);
    if (time - orbit.t > 2.5) { orbit.yaw *= Math.exp(-dt * 2.5); orbit.pitch *= Math.exp(-dt * 2.5); }
    const a = camHdg + orbit.yaw, el = clamp(sp.chase[1] / sp.chase[0] + orbit.pitch - camPitch * 0.75, -0.2, 1.35), d = sp.chase[0] * (1 + 0.12 * sim.v / sp.vMax);
    cam.position.set(sim.x - Math.sin(a) * d * Math.cos(el), Math.max(sim.y + Math.sin(el) * d, FS.ground(sim.x, sim.z) + 1.6), sim.z + Math.cos(a) * d * Math.cos(el));
    v2.set(sim.x, sim.y + sp.chase[1] * 0.42 + jolt, sim.z); cam.up.set(Math.cos(a) * Math.sin(sim.bank * 0.25), Math.cos(sim.bank * 0.25), Math.sin(a) * Math.sin(sim.bank * 0.25)); cam.lookAt(v2);
  }
  function menuCamera(dt) {
    menuA += dt * 0.16; const id = S.plane, p = planes[id], q = { cessna: 15, jumbo: 58, fighter: 25 }[id], w = innerWidth, h = innerHeight, gh = FS.PLANES[id].gearHeight, z = 700;
    for (const k in planes) planes[k].visible = k === id; p.position.set(0, FS.RUNWAY_Y + gh, z); p.rotation.set(0, 0, 0);
    p.animate({ ail: Math.sin(time), elev: Math.sin(time * 0.7), rud: Math.sin(time * 0.8), flaps: 0.5 + 0.5 * Math.sin(time * 0.5), thrust: 0.1, gear: 1, spec: FS.PLANES[id] }, dt, time);
    const a = Math.PI + 0.75 * Math.sin(menuA * 1.3) + 0.55; cam.fov = 44; cam.up.set(0, 1, 0); cam.position.set(Math.sin(a) * -q * 1.25, FS.RUNWAY_Y + q * 0.3 + 1, z + Math.cos(a) * q * 1.25); cam.lookAt(0, FS.RUNWAY_Y + gh * 0.9, z); cam.setViewOffset(w, h, w * 0.17, h * 0.03, w, h);
    world.shadow.visible = true; world.shadow.position.set(0, FS.RUNWAY_Y + 0.3, z); world.shadow.rotation.y = 0; const s = { cessna: 12, jumbo: 42, fighter: 18 }[id]; world.shadow.scale.set(s, 1, s); world.shadow.material.opacity = 0.8;
  }
  // Orange arrow at the screen edge when the next ring is out of sight
  function guideArrow() {
    const A = $('arrow'), g = coach.route ? coach.route.gates[coach.gate] : null; if (!g || sim.onGround || mode !== 'fly') { A.hidden = true; return; }
    v1.set(g.x, g.y + sim.spec.gearHeight, g.z).project(cam); v2.set(g.x - cam.position.x, 0, g.z - cam.position.z); const behind = v1.z > 1; let x = v1.x, y = v1.y; if (behind) { x = -x; y = -y; }
    if (!behind && Math.abs(x) < 0.86 && Math.abs(y) < 0.92) { A.hidden = true; return; }
    const m = Math.max(Math.abs(x) / 0.7, Math.abs(y) / 0.55, 0.01); x /= m; y /= m; A.hidden = false; A.style.left = (x * 0.5 + 0.5) * 100 + '%'; A.style.top = (0.5 - y * 0.5) * 100 + '%'; A.style.transform = `rotate(${Math.atan2(-y * innerHeight, x * innerWidth)}rad)`;
  }

  // ---- the loop ----
  function frame(t) {
    requestAnimationFrame(frame); const raw = (t - last) / 1000; last = t; const dt = clamp(raw, 0, 0.1); if (mode === 'paused') return; time += dt;
    tick(dt); render(dt);
    // Drop the picture sharpness a step if the tablet is struggling
    if (document.hidden || FS.fixedQuality) return; if (raw > 0.031) slow++; if (++frames >= 90) { if (slow > 55 && ratio > 0.6) { ratio = Math.max(0.6, ratio * 0.82); resize(); } frames = slow = 0; }
  }
  function tick(dt) {
    input.update(dt);
    if (mode === 'hold') { const c = Math.ceil(holdT); holdT -= dt; const n = Math.ceil(holdT); if (n !== c && n > 0 && n < 4) audio.play('beep'); $('count').textContent = Math.min(3, Math.max(1, n)); if (holdT <= 0) { input.calibrate(); audio.play('go'); fly(); } }
    if (mode === 'fly') {
      acc += dt; const h = 1 / 60; let n = 0; while (acc >= h && n++ < 7) { acc -= h; sim.step(h, input, coach.guide()); coach.update(h); handleOut(); if (coach.done) { finish(); break; } } if (n >= 7) acc = 0;
      if (mode === 'fly') hud(dt);
    }
    if (sim) audio.engine(sim, mode === 'fly' || mode === 'result');
  }
  function hud(dt) {
    setThrottleUI(); sayT -= dt;
    if (sayT <= 0) { const n = coach.need, h = coach.hint; if (n) { const i = Math.abs(n.roll) > Math.abs(n.pitch) ? (n.roll > 0 ? 'tiltRight' : 'tiltLeft') : n.pitch > 0 ? 'tiltBack' : n.pitch < 0 ? 'tiltFwd' : 'level'; $('say').textContent = { tiltRight: 'Tilt right', tiltLeft: 'Tilt left', tiltBack: 'Tilt back', tiltFwd: 'Tilt forward', level: 'Hold it flat' }[i]; setIcon(i); $('coach').className = ''; } else if (h) { $('say').textContent = { throttleUp: 'Throttle up', throttleDown: 'Throttle down', tiltLR: 'Stay on the line', tiltBack: 'Tilt back' }[h]; setIcon(h); $('coach').className = ''; } else $('coach').className = 'quiet'; }
    $('gear').classList.toggle('want', !!coach.want && coach.want.startsWith('gear')); $('gear').classList.toggle('on', sim.gear > 0.97); $('flaps').classList.toggle('want', !!coach.want && coach.want.startsWith('flaps')); $('flaps').classList.toggle('on', sim.flaps > 0.3);
    const free = !coach.route, n = free ? coach.stars.filter(s => s.got).length + '/' + coach.stars.length : coach.hits + ''; if ($('score').dataset.n !== n + free) { $('score').dataset.n = n + free; $('score').innerHTML = (free ? STAR : ICON.ring) + n; }
    cockpitT -= dt; if (cockpitT <= 0) {
      cockpitT = 0.05; if (S.view === 'in') cockpit.draw(sim, coach, input);
      else { const c = $('map').getContext('2d'); c.clearRect(0, 0, 220, 220); FS.drawMap(c, 110, 110, 108, sim, coach); $('kt').textContent = Math.round(sim.v * FS.KT); $('ft').textContent = Math.round(Math.max(0, sim.hGround * FS.FT) / 10) * 10; }
    }
    guideArrow();
  }
  function render(dt) {
    if (mode === 'menu') menuCamera(dt); else { placePlane(); planes[S.plane].animate(sim, dt, time); setCamera(dt); }
    world.update(dt, time, cam, mode === 'menu' ? null : sim, coach); renderer.render(scene, cam);
  }
  FS.game = { get sim() { return sim; }, get coach() { return coach; }, get mode() { return mode; }, S, input, startFlight, tick, render, toMenu, openSettings, info: () => renderer.info.render, setView(v) { S.view = v; applyView(); cockpitT = 0; } };

  const fonts = document.fonts && document.fonts.load ? Promise.all([document.fonts.load('40px Bungee'), document.fonts.load('700 20px Lexend')]).catch(() => {}) : Promise.resolve();
  Promise.race([fonts, new Promise(r => setTimeout(r, 1500))]).then(() => setTimeout(boot, 30));
})();
