/* Battery pack 3D / VR view  —  classic script, needs lib/three.min.js (r152)
 * Public API:  BatteryVR.set({...state})   BatteryVR.onSim(soc,final)   BatteryVR.onReset()
 * Modes: desktop/mobile 3D (drag to orbit) | WebXR headset | Phone-VR split screen (Cardboard style)
 */
(function () {
  'use strict';
  const T = window.THREE;
  const host = document.getElementById('vr-stage');
  if (!host) return;
  const ui = {
    vr: document.getElementById('btn-vr'), cb: document.getElementById('btn-cardboard'),
    fs: document.getElementById('btn-full'), exit: document.getElementById('btn-exit'),
    toast: document.getElementById('vr-toast')
  };
  const API = { set() {}, onSim: null, onReset: null };
  window.BatteryVR = API;

  if (!T) { fail('3D library could not be loaded.'); return; }
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch (e) { fail('WebGL is not available in this browser.'); return; }
  function fail(msg) { host.classList.add('no-webgl'); const d = document.createElement('div'); d.className = 'vr-fail'; d.textContent = msg + ' The 2D estimator below still works.'; host.appendChild(d); }

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local-floor');
  host.insertBefore(renderer.domElement, host.firstChild);

  /* ---------- state ---------- */
  const S = { soc: 75, soh: 92, ns: 4, np: 5, cellV: 3.6, cellAh: 4, current: 2, capacity: 20, rated: 20, measured: 18.4, trace: [75] };
  const D = { soc: 75, soh: 92 };            // smoothed values shown in 3D
  const sim = { mode: null };               // 'discharge' | 'charge' | null
  const SIM_MIN_PER_SEC = 20;               // 1 real second = 20 simulated minutes

  /* ---------- scene ---------- */
  const scene = new T.Scene();
  scene.background = new T.Color(0x050b16);
  scene.fog = new T.FogExp2(0x050b16, 0.045);
  const camera = new T.PerspectiveCamera(52, 1, 0.05, 80);
  const rig = new T.Group(); rig.add(camera); scene.add(rig);

  scene.add(new T.HemisphereLight(0x9cc8ff, 0x0b1424, 0.9));
  const key = new T.DirectionalLight(0xffffff, 1.1); key.position.set(3, 6, 4); scene.add(key);
  const pTeal = new T.PointLight(0x55d6be, 14, 9); pTeal.position.set(-3, 2.2, 2); scene.add(pTeal);
  const pBlue = new T.PointLight(0x5a8cff, 12, 9); pBlue.position.set(3.2, 1.8, -2.5); scene.add(pBlue);

  // floor
  const grid = new T.GridHelper(40, 80, 0x1d5a66, 0x10263a); grid.position.y = 0; scene.add(grid);
  const plat = new T.Mesh(new T.CylinderGeometry(3.3, 3.4, 0.12, 64), new T.MeshStandardMaterial({ color: 0x0c1626, metalness: 0.85, roughness: 0.35 }));
  plat.position.y = 0.06; scene.add(plat);
  const platRing = new T.Mesh(new T.TorusGeometry(3.36, 0.025, 8, 128), new T.MeshBasicMaterial({ color: 0x55d6be }));
  platRing.rotation.x = Math.PI / 2; platRing.position.y = 0.125; scene.add(platRing);
  function glowTex(c0, c1) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, c0); g.addColorStop(1, c1);
    x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  }
  const floorGlow = new T.Mesh(new T.PlaneGeometry(7, 7), new T.MeshBasicMaterial({ map: glowTex('rgba(255,255,255,.55)', 'rgba(255,255,255,0)'), transparent: true, depthWrite: false, blending: T.AdditiveBlending, color: 0x55d6be }));
  floorGlow.rotation.x = -Math.PI / 2; floorGlow.position.y = 0.14; scene.add(floorGlow);

  // ambient particles
  const dotTex = glowTex('rgba(255,255,255,1)', 'rgba(255,255,255,0)');
  const AMB = 320, ambPos = new Float32Array(AMB * 3);
  for (let i = 0; i < AMB; i++) { const a = Math.random() * 6.283, r = 2 + Math.random() * 9; ambPos[i * 3] = Math.cos(a) * r; ambPos[i * 3 + 1] = Math.random() * 6; ambPos[i * 3 + 2] = Math.sin(a) * r; }
  const ambGeo = new T.BufferGeometry(); ambGeo.setAttribute('position', new T.BufferAttribute(ambPos, 3));
  const amb = new T.Points(ambGeo, new T.PointsMaterial({ size: 0.07, map: dotTex, transparent: true, opacity: 0.7, depthWrite: false, blending: T.AdditiveBlending, color: 0x7db8ff }));
  scene.add(amb);

  /* ---------- battery pack ---------- */
  const packGroup = new T.Group(); scene.add(packGroup);
  const H = 1.3, R = 0.19, PITCH = 0.46, BASE_Y = 0.13;
  const gCell = new T.CylinderGeometry(R, R, H, 28, 1, true);
  const gCap = new T.CylinderGeometry(R * 0.55, R * 0.55, 0.06, 20);
  const gFill = new T.CylinderGeometry(1, 1, 1, 28);
  const gLost = new T.CylinderGeometry(1, 1, 1, 12, 1, false);
  const mShell = new T.MeshPhysicalMaterial({ color: 0xa8dcff, transparent: true, opacity: 0.16, roughness: 0.1, metalness: 0.1, side: T.DoubleSide, depthWrite: false });
  const mMetal = new T.MeshStandardMaterial({ color: 0xc9d4e2, metalness: 1, roughness: 0.25 });
  const mCopper = new T.MeshStandardMaterial({ color: 0xd98a4f, metalness: 1, roughness: 0.3 });
  const mFill = new T.MeshStandardMaterial({ color: 0x55d6be, emissive: 0x55d6be, emissiveIntensity: 0.6, roughness: 0.4, transparent: true, opacity: 0.93 });
  const mLost = new T.MeshBasicMaterial({ color: 0x8190a3, wireframe: true, transparent: true, opacity: 0.45 });
  const cells = [];
  let packScale = 1, packTop = H + BASE_Y;
  const flow = { points: null, rows: 0, n: 0, geo: null, mat: null };

  function label(text, color, size) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    x.fillStyle = color; x.font = 'bold ' + (size || 100) + 'px system-ui,Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 64, 70);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    return new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  }

  function buildPack() {
    while (packGroup.children.length) packGroup.remove(packGroup.children[0]);
    cells.length = 0;
    const ns = clamp(Math.round(S.ns) || 1, 1, 16), np = clamp(Math.round(S.np) || 1, 1, 12);
    const w = (ns - 1) * PITCH, d = (np - 1) * PITCH;
    packScale = Math.min(1, 3.3 / (w + 1.4), 3.3 / (d + 1.4));
    packGroup.scale.setScalar(packScale);
    // tray
    const tray = new T.Mesh(new T.BoxGeometry(w + 1.5, 0.1, d + 1.1), new T.MeshStandardMaterial({ color: 0x131f33, metalness: 0.8, roughness: 0.4 }));
    tray.position.y = BASE_Y - 0.05; packGroup.add(tray);
    const edge = new T.LineSegments(new T.EdgesGeometry(tray.geometry), new T.LineBasicMaterial({ color: 0x55d6be }));
    edge.position.copy(tray.position); packGroup.add(edge);
    // cells: columns along x = cells in SERIES, rows along z = PARALLEL strings
    for (let j = 0; j < np; j++) for (let i = 0; i < ns; i++) {
      const g = new T.Group(); g.position.set(i * PITCH - w / 2, BASE_Y, j * PITCH - d / 2);
      const shell = new T.Mesh(gCell, mShell); shell.position.y = H / 2; g.add(shell);
      const fill = new T.Mesh(gFill, mFill); g.add(fill);
      const lost = new T.Mesh(gLost, mLost); g.add(lost);
      const capT = new T.Mesh(gCap, mMetal); capT.position.y = H + 0.03; g.add(capT);
      const capB = new T.Mesh(gCap, mMetal); capB.position.y = -0.03; g.add(capB);
      packGroup.add(g); cells.push({ fill, lost, i, j });
    }
    // series straps (alternate top / bottom like a real zig-zag)
    for (let j = 0; j < np; j++) for (let i = 0; i < ns - 1; i++) {
      const top = i % 2 === 0;
      const s = new T.Mesh(new T.BoxGeometry(PITCH, 0.025, 0.1), mCopper);
      s.position.set(i * PITCH - w / 2 + PITCH / 2, BASE_Y + (top ? H + 0.07 : -0.07), j * PITCH - d / 2); packGroup.add(s);
    }
    // terminals
    const tx = w / 2 + 0.55;
    [['+', -1, 0xff5a6a], ['-', 1, 0x5aa0ff]].forEach(([sym, sgn, col]) => {
      const bus = new T.Mesh(new T.BoxGeometry(0.12, 0.12, d + 0.55), new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35, metalness: 0.7, roughness: 0.4 }));
      bus.position.set(sym === '+' ? tx : -tx, BASE_Y + 0.35, 0); packGroup.add(bus);
      const sp = label(sym === '+' ? '+' : '−', sym === '+' ? '#ff6b7a' : '#6aa9ff', 110); sp.scale.setScalar(0.5);
      sp.position.set(sym === '+' ? tx : -tx, BASE_Y + 0.85, 0); packGroup.add(sp);
    });
    packTop = (H + BASE_Y + 0.2) * packScale;
    // current-flow particles
    if (flow.points) scene.remove(flow.points);
    flow.rows = np; flow.n = ns * 4; flow.w = w; flow.d = d; flow.tx = tx;
    const arr = new Float32Array(flow.rows * flow.n * 3);
    flow.geo = new T.BufferGeometry(); flow.geo.setAttribute('position', new T.BufferAttribute(arr, 3));
    flow.mat = new T.PointsMaterial({ size: 0.11, map: dotTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, color: 0xffb04d, opacity: 0 });
    flow.points = new T.Points(flow.geo, flow.mat); flow.points.frustumCulled = false; packGroup.add(flow.points);
    refreshCells(true); drawAllPanels();
  }

  const socColor = v => v < 20 ? new T.Color(0xff4d5e) : v < 50 ? new T.Color(0xffb84d) : new T.Color(0x55d6be);
  const sohCss = v => v >= 80 ? '#55d6be' : v >= 60 ? '#ffb84d' : '#ff4d5e';
  const socCss = v => v < 20 ? '#ff4d5e' : v < 50 ? '#ffb84d' : '#55d6be';
  function refreshCells() {
    const soc = D.soc / 100, soh = clamp(D.soh, 1, 100) / 100;
    const usable = H * soh, fillH = Math.max(0.002, usable * soc), lostH = H * (1 - soh);
    const col = socColor(D.soc);
    mFill.color.copy(col); mFill.emissive.copy(col);
    floorGlow.material.color.copy(col); platRing.material.color.copy(col);
    for (const c of cells) {
      c.fill.scale.set(R * 0.84, fillH, R * 0.84); c.fill.position.y = fillH / 2;
      c.lost.visible = lostH > 0.004;
      c.lost.scale.set(R * 0.9, Math.max(0.001, lostH), R * 0.9); c.lost.position.y = usable + lostH / 2;
    }
  }

  /* ---------- canvas HUD panels ---------- */
  function rr(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
  function mkPanel(w, h, unit, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d'); const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
    const mesh = new T.Mesh(new T.PlaneGeometry(w * unit, h * unit), new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
    const o = { mesh, group: new T.Group(), redraw() { ctx.clearRect(0, 0, w, h); draw(ctx, w, h, o); tex.needsUpdate = true; } };
    o.group.add(mesh); scene.add(o.group); return o;
  }
  function frame(x, w, h, accent) {
    rr(x, 4, 4, w - 8, h - 8, 28); x.fillStyle = 'rgba(8,18,34,.82)'; x.fill();
    x.lineWidth = 3; x.strokeStyle = accent; x.globalAlpha = .75; x.stroke(); x.globalAlpha = 1;
    x.fillStyle = accent; rr(x, 4, 4, 10, h - 8, 5); x.fill();
  }
  function gauge(x, cx, cy, r, pct, col) {
    const a0 = Math.PI * 0.75, span = Math.PI * 1.5;
    x.lineCap = 'round'; x.lineWidth = 26; x.strokeStyle = '#1d2f48'; x.beginPath(); x.arc(cx, cy, r, a0, a0 + span); x.stroke();
    x.strokeStyle = col; x.shadowColor = col; x.shadowBlur = 22; x.beginPath(); x.arc(cx, cy, r, a0, a0 + span * clamp(pct, 0, 100) / 100); x.stroke(); x.shadowBlur = 0;
  }
  const txt = (x, s, px, py, size, col, weight, align) => { x.font = (weight || '600') + ' ' + size + 'px system-ui,Segoe UI,Arial'; x.fillStyle = col || '#edf4ff'; x.textAlign = align || 'left'; x.textBaseline = 'alphabetic'; x.fillText(s, px, py); };

  const pSoc = mkPanel(560, 420, 0.0027, (x, w, h) => {
    const col = socCss(D.soc); frame(x, w, h, col);
    txt(x, 'STATE OF CHARGE', 36, 56, 28, '#9db0c9', '700');
    gauge(x, 175, 245, 108, D.soc, col);
    txt(x, D.soc.toFixed(1) + '%', 175, 262, 56, '#edf4ff', '800', 'center');
    txt(x, 'SoC', 175, 300, 24, '#9db0c9', '600', 'center');
    const I = S.current, mode = sim.mode ? (sim.mode === 'charge' ? 'CHARGING' : 'DISCHARGING') : (I >= 0 ? 'discharge' : 'charge');
    txt(x, 'Coulomb counting', 330, 130, 22, col, '700');
    txt(x, 'Current', 330, 180, 22, '#9db0c9'); txt(x, Math.abs(I).toFixed(1) + ' A', 330, 214, 34, '#edf4ff', '700');
    txt(x, 'Usable', 330, 262, 22, '#9db0c9'); txt(x, S.capacity.toFixed(1) + ' Ah', 330, 296, 34, '#edf4ff', '700');
    const left = (D.soc / 100 * S.capacity) / Math.max(0.1, Math.abs(I));
    txt(x, sim.mode === 'charge' ? 'to full  ' + ((100 - D.soc) / 100 * S.capacity / Math.max(0.1, Math.abs(I))).toFixed(1) + ' h' : 'to empty  ' + left.toFixed(1) + ' h', 36, 380, 24, '#c8d7e9', '600');
    txt(x, mode, w - 36, 380, 22, sim.mode ? '#ffb04d' : '#6f86a3', '800', 'right');
  });
  const pSoh = mkPanel(560, 420, 0.0027, (x, w, h) => {
    const col = sohCss(D.soh); frame(x, w, h, col);
    txt(x, 'STATE OF HEALTH', 36, 56, 28, '#9db0c9', '700');
    gauge(x, 175, 245, 108, D.soh, col);
    txt(x, D.soh.toFixed(1) + '%', 175, 262, 56, '#edf4ff', '800', 'center');
    txt(x, 'SoH', 175, 300, 24, '#9db0c9', '600', 'center');
    txt(x, 'Capacity method', 330, 130, 22, col, '700');
    txt(x, 'Measured', 330, 180, 22, '#9db0c9'); txt(x, S.measured.toFixed(1) + ' Ah', 330, 214, 34, '#edf4ff', '700');
    txt(x, 'Rated', 330, 262, 22, '#9db0c9'); txt(x, S.rated.toFixed(1) + ' Ah', 330, 296, 34, '#edf4ff', '700');
    const lab = D.soh >= 90 ? 'Excellent' : D.soh >= 80 ? 'Good' : D.soh >= 70 ? 'Aging' : 'Near end of life';
    txt(x, lab, 36, 380, 26, col, '800'); txt(x, 'grey zone = lost capacity', w - 36, 380, 20, '#6f86a3', '600', 'right');
  });
  const pPack = mkPanel(560, 420, 0.0027, (x, w, h) => {
    frame(x, w, h, '#7db8ff');
    const ns = Math.round(S.ns), np = Math.round(S.np), V = ns * S.cellV, C = np * S.cellAh;
    txt(x, 'PACK CONFIGURATION', 36, 56, 28, '#9db0c9', '700');
    txt(x, ns + 'S' + np + 'P', 36, 150, 84, '#7db8ff', '800');
    txt(x, ns * np + ' cells', w - 36, 150, 34, '#edf4ff', '700', 'right');
    txt(x, 'Nominal voltage', 36, 215, 22, '#9db0c9'); txt(x, V.toFixed(2) + ' V', 36, 252, 36, '#edf4ff', '700');
    txt(x, 'Capacity', 300, 215, 22, '#9db0c9'); txt(x, C.toFixed(1) + ' Ah', 300, 252, 36, '#edf4ff', '700');
    txt(x, 'Energy', 36, 305, 22, '#9db0c9'); txt(x, (V * C).toFixed(0) + ' Wh', 36, 342, 36, '#edf4ff', '700');
    txt(x, 'series → voltage · parallel → capacity', 36, 392, 20, '#6f86a3', '600');
  });
  const pTrace = mkPanel(560, 420, 0.0027, (x, w, h) => {
    frame(x, w, h, '#55d6be');
    txt(x, 'SoC TRACE', 36, 56, 28, '#9db0c9', '700');
    const L = 70, Rr = w - 36, Tp = 90, Bt = h - 50;
    x.strokeStyle = '#27405e'; x.lineWidth = 1.5; x.fillStyle = '#6f86a3'; x.font = '600 18px system-ui';
    for (let k = 0; k <= 4; k++) { const y = Tp + k * (Bt - Tp) / 4; x.beginPath(); x.moveTo(L, y); x.lineTo(Rr, y); x.stroke(); x.textAlign = 'right'; x.fillText((100 - k * 25) + '', L - 10, y + 6); }
    const tr = S.trace.length ? S.trace : [S.soc];
    x.strokeStyle = '#55d6be'; x.lineWidth = 5; x.lineJoin = 'round'; x.shadowColor = '#55d6be'; x.shadowBlur = 14; x.beginPath();
    tr.forEach((v, i) => { const px = L + i * (Rr - L) / Math.max(1, tr.length - 1), py = Tp + (100 - clamp(v, 0, 100)) * (Bt - Tp) / 100; i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke(); x.shadowBlur = 0;
    const lv = tr[tr.length - 1], lx = L + (tr.length - 1) * (Rr - L) / Math.max(1, tr.length - 1), ly = Tp + (100 - clamp(lv, 0, 100)) * (Bt - Tp) / 100;
    x.fillStyle = '#fff'; x.beginPath(); x.arc(lx, ly, 8, 0, 7); x.fill();
    txt(x, 'SoC(t) = SoC(0) − 100·∫I dt / (3600·C)', 36, h - 16, 18, '#6f86a3', '600');
  });

  // interactive 3D buttons
  const buttons = [];
  function mkButton(id, text, icon, color, onPress) {
    const b = mkPanel(360, 150, 0.0023, (x, w, h, o) => {
      const active = (id === 'discharge' && sim.mode === 'discharge') || (id === 'charge' && sim.mode === 'charge');
      const hot = o.hover > 0;
      rr(x, 6, 6, w - 12, h - 12, 34);
      x.fillStyle = active ? color : hot ? 'rgba(40,66,100,.98)' : 'rgba(14,28,50,.92)'; x.fill();
      x.lineWidth = hot ? 7 : 4; x.strokeStyle = color; x.stroke();
      if (hot && !active) { x.shadowColor = color; x.shadowBlur = 24; x.stroke(); x.shadowBlur = 0; }
      txt(x, icon, 64, 92, 56, active ? '#06221f' : color, '800', 'center');
      txt(x, active ? 'STOP' : text, 220, 90, 40, active ? '#06221f' : '#edf4ff', '800', 'center');
      if (o.dwell > 0) { x.strokeStyle = '#fff'; x.lineWidth = 8; x.beginPath(); x.moveTo(30, h - 14); x.lineTo(30 + (w - 60) * o.dwell, h - 14); x.stroke(); }
    });
    b.hover = 0; b.dwell = 0; b.mesh.userData.btn = b; b.press = onPress; b.id = id; buttons.push(b); return b;
  }
  const bDis = mkButton('discharge', 'DISCHARGE', '▼', '#ffb04d', () => toggleSim('discharge'));
  const bChg = mkButton('charge', 'CHARGE', '▲', '#55d6be', () => toggleSim('charge'));
  const bRst = mkButton('reset', 'RESET', '↺', '#7db8ff', () => { sim.mode = null; if (API.onReset) API.onReset(); drawAllPanels(); });
  function toggleSim(m) { sim.mode = sim.mode === m ? null : m; if (sim.mode && S.soc >= 99.95 && m === 'charge') S.soc = 99.9; if (sim.mode && S.soc <= 0.05 && m === 'discharge') S.soc = 0.1; drawAllPanels(); }

  const panels = [
    { p: pSoc, off: 0.62, r: 3.1, y: 1.45, s: 0.85 }, { p: pSoh, off: -0.62, r: 3.1, y: 1.45, s: 0.85 },
    { p: pPack, off: 3.14 - 0.5, r: 3.0, y: 2.1, s: 1.3 }, { p: pTrace, off: 3.14 + 0.5, r: 3.0, y: 2.1, s: 1.3 },
    { p: bDis, off: 0.3, r: 2.75, y: 0.8, s: 0.9 }, { p: bChg, off: 0, r: 2.85, y: 0.8, s: 0.9 }, { p: bRst, off: -0.3, r: 2.75, y: 0.8, s: 0.9 }
  ];
  function drawAllPanels() { for (const q of panels) q.p.redraw(); }

  /* ---------- camera control: orbit / gyro / XR ---------- */
  const orb = { theta: 0.55, phi: 0.33, radius: 5.8, tx: 0, ty: 0.75, tz: 0, auto: true, idle: 0 };
  let stereoMode = false, gyro = { have: false, a0: null, q: new T.Quaternion() };
  const stereo = new T.StereoCamera(); stereo.aspect = 0.5;
  const reticle = new T.Mesh(new T.RingGeometry(0.018, 0.03, 32), new T.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true }));
  reticle.renderOrder = 999; reticle.visible = false; camera.add(reticle);
  let panelAz = 0.55;

  function updateOrbit(dt) {
    if (orb.auto && !stereoMode) { orb.idle += dt; if (orb.idle > 3) orb.theta += dt * 0.12; }
    const cp = Math.cos(orb.phi);
    camera.position.set(orb.tx + Math.sin(orb.theta) * cp * orb.radius, orb.ty + Math.sin(orb.phi) * orb.radius, orb.tz + Math.cos(orb.theta) * cp * orb.radius);
    camera.lookAt(orb.tx, orb.ty, orb.tz);
  }
  const zee = new T.Vector3(0, 0, 1), eul = new T.Euler(), q0 = new T.Quaternion(), q1 = new T.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
  window.addEventListener('deviceorientation', e => {
    if (e.alpha == null || !stereoMode) return;
    if (gyro.a0 === null) gyro.a0 = e.alpha;
    const d = T.MathUtils.degToRad, o = d((screen.orientation && screen.orientation.angle) || window.orientation || 0);
    eul.set(d(e.beta), d(e.alpha - gyro.a0), -d(e.gamma), 'YXZ'); gyro.q.setFromEuler(eul); gyro.q.multiply(q1); gyro.q.multiply(q0.setFromAxisAngle(zee, -o)); gyro.have = true;
  });

  // pointer: orbit, pinch, click
  const cv = renderer.domElement, ptrs = new Map(); let moved = 0, pinch0 = 0;
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; orb.idle = 0; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); } });
  cv.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId);
    if (p && !stereoMode || (p && stereoMode && !gyro.have)) {
      if (ptrs.size === 1) { const dx = e.clientX - p.x, dy = e.clientY - p.y; moved += Math.abs(dx) + Math.abs(dy); orb.theta -= dx * 0.006; orb.phi = clamp(orb.phi + dy * 0.006, -0.15, 1.35); orb.idle = 0; }
      p.x = e.clientX; p.y = e.clientY;
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y); orb.radius = clamp(orb.radius * pinch0 / Math.max(1, d), 2.5, 14); pinch0 = d; moved = 99; }
    } else if (!p) { mouseNDC(e); }
  });
  const endPtr = e => { const had = ptrs.has(e.pointerId); ptrs.delete(e.pointerId); if (had && moved < 6 && e.type === 'pointerup') { mouseNDC(e); const b = pickFromCamera(); if (b) b.press(); } };
  cv.addEventListener('pointerup', endPtr); cv.addEventListener('pointercancel', endPtr);
  cv.addEventListener('wheel', e => { e.preventDefault(); orb.radius = clamp(orb.radius * (1 + Math.sign(e.deltaY) * 0.08), 2.5, 14); orb.idle = 0; }, { passive: false });
  cv.addEventListener('pointerleave', () => { mouse.set(9, 9); });

  /* ---------- picking ---------- */
  const ray = new T.Raycaster(), mouse = new T.Vector2(9, 9), tmpM = new T.Matrix4();
  function mouseNDC(e) { orb.idle = 0; const r = cv.getBoundingClientRect(); mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); }
  const btnMeshes = () => buttons.map(b => b.mesh);
  function hit(r) { const h = ray.intersectObjects(btnMeshes(), false)[0]; return h || null; }
  function pickFromCamera() { ray.setFromCamera(mouse, camera); const h = hit(); return h ? h.object.userData.btn : null; }

  /* ---------- XR ---------- */
  const controllers = [];
  for (let i = 0; i < 2; i++) {
    const c = renderer.xr.getController(i);
    const line = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(0, 0, -1)]), new T.LineBasicMaterial({ color: 0x55d6be }));
    line.scale.z = 4; c.add(line); c.userData.line = line;
    c.addEventListener('selectstart', () => { const b = pickFromController(c); if (b) b.press(); });
    rig.add(c); controllers.push(c);
  }
  function pickFromController(c) { tmpM.identity().extractRotation(c.matrixWorld); ray.ray.origin.setFromMatrixPosition(c.matrixWorld); ray.ray.direction.set(0, 0, -1).applyMatrix4(tmpM); ray.near = 0; ray.far = 10; const h = hit(); return h ? (c.userData.line.scale.z = h.distance, h.object.userData.btn) : (c.userData.line.scale.z = 4, null); }

  let xrSession = null;
  renderer.xr.addEventListener('sessionstart', () => { rig.position.set(0, 0, 4.2); camera.position.set(0, 0, 0); camera.quaternion.identity(); host.classList.add('in-xr'); });
  renderer.xr.addEventListener('sessionend', () => { rig.position.set(0, 0, 0); xrSession = null; host.classList.remove('in-xr'); setSize(); ui.vr.textContent = '🥽 Enter VR'; });
  function toast(msg, ms) { ui.toast.textContent = msg; ui.toast.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => ui.toast.classList.remove('show'), ms || 4500); }
  let xrOK = false;
  (async function () { try { xrOK = !!(navigator.xr && await navigator.xr.isSessionSupported('immersive-vr')); } catch (e) { xrOK = false; } ui.vr.classList.toggle('off', !xrOK); })();
  ui.vr.addEventListener('click', async () => {
    if (xrSession) { xrSession.end(); return; }
    if (!xrOK) { toast('No VR headset detected. On a Meta Quest / PC-VR browser open this page over HTTPS and press Enter VR. On a phone, use “Phone VR” with a Cardboard viewer.', 7000); return; }
    try {
      xrSession = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
      await renderer.xr.setSession(xrSession); ui.vr.textContent = '🥽 Exit VR';
    } catch (err) { xrSession = null; toast('Could not start VR: ' + err.message, 6000); }
  });

  /* ---------- stereo (Cardboard) + fullscreen ---------- */
  function setFull(on) {
    host.classList.toggle('stage-full', on); document.body.classList.toggle('lock', on);
    try { if (on && host.requestFullscreen) host.requestFullscreen().catch(() => {}); else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (e) {}
    setTimeout(setSize, 60);
  }
  async function setStereo(on) {
    stereoMode = on; host.classList.toggle('stereo', on); setFull(on); reticle.visible = on; gyro.a0 = null; gyro.have = false;
    if (on) {
      orb.theta = 0; orb.phi = 0.08; orb.radius = 5.2; orb.auto = false;
      try { if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) await DeviceOrientationEvent.requestPermission(); } catch (e) {}
      try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); } catch (e) {}
      toast('Put the phone in a Cardboard-style viewer. Look at a button for 1.5 s to press it. Tap ✕ to exit.', 6000);
    } else { orb.auto = true; orb.idle = 0; try { screen.orientation && screen.orientation.unlock && screen.orientation.unlock(); } catch (e) {} }
  }
  ui.cb.addEventListener('click', () => setStereo(true));
  ui.exit.addEventListener('click', () => setStereo(false));
  ui.fs.addEventListener('click', () => setFull(!host.classList.contains('stage-full')));
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && host.classList.contains('stage-full') && !stereoMode) { host.classList.remove('stage-full'); document.body.classList.remove('lock'); setSize(); } });
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && stereoMode) setStereo(false); });

  function setSize() {
    if (renderer.xr.isPresenting) return;
    const w = host.clientWidth || 800, h = host.clientHeight || 500;
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  if (window.ResizeObserver) new ResizeObserver(setSize).observe(host); window.addEventListener('resize', setSize);

  /* ---------- main loop ---------- */
  const clock = new T.Clock(), camW = new T.Vector3(), v3 = new T.Vector3();
  let acc = 0, lastKey = '', dwellTarget = null, dwellT = 0, flowT = 0, simEmit = 0;
  function hoverUpdate(dt) {
    // find hovered button from the active input source
    let hov = null;
    if (renderer.xr.isPresenting) { for (const c of controllers) { const b = pickFromController(c); if (b) hov = b; } }
    else if (stereoMode) {
      ray.setFromCamera(new T.Vector2(0, 0), camera); const h = hit();
      if (h) { hov = h.object.userData.btn; reticle.position.z = -h.distance * 0.98; reticle.scale.setScalar(h.distance * 0.98 / 2.2); } else { reticle.position.z = -2.2; reticle.scale.setScalar(1); }
      if (hov && hov === dwellTarget) { dwellT += dt; if (dwellT >= 1.5) { hov.press(); dwellT = -1; } } else { dwellTarget = hov; dwellT = 0; }
    } else { ray.setFromCamera(mouse, camera); const h = hit(); hov = h ? h.object.userData.btn : null; cv.style.cursor = hov ? 'pointer' : ''; }
    for (const b of buttons) {
      const nh = b === hov ? 1 : 0, nd = (stereoMode && b === dwellTarget && dwellT > 0) ? dwellT / 1.5 : 0;
      if (nh !== b.hover || Math.abs(nd - b.dwell) > 0.02) { b.hover = nh; b.dwell = nd; b.redraw(); }
    }
  }
  function updateFlow(t) {
    const on = !!sim.mode, tgt = on ? 0.95 : 0; flow.mat.opacity += (tgt - flow.mat.opacity) * 0.15;
    if (flow.mat.opacity < 0.02) return;
    flow.mat.color.set(sim.mode === 'charge' ? 0x55d6be : 0xffb04d);
    const dir = sim.mode === 'charge' ? -1 : 1, a = flow.geo.attributes.position.array, n = flow.n, span = flow.w + 1.1;
    for (let j = 0; j < flow.rows; j++) for (let k = 0; k < n; k++) {
      let u = ((k / n) + dir * t * 0.35) % 1; if (u < 0) u += 1;
      const idx = (j * n + k) * 3; a[idx] = -span / 2 + u * span; a[idx + 1] = BASE_Y + H + 0.17; a[idx + 2] = j * PITCH - flow.d / 2;
    }
    flow.geo.attributes.position.needsUpdate = true;
  }

  function frameFn() {
    const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime;
    // simulation
    if (sim.mode) {
      const I = Math.max(0.1, Math.abs(S.current) || 2), dSoc = 100 * I * (dt * SIM_MIN_PER_SEC / 60) / Math.max(0.1, S.capacity);
      S.soc = clamp(S.soc + (sim.mode === 'charge' ? dSoc : -dSoc), 0, 100);
      const done = (sim.mode === 'charge' && S.soc >= 100) || (sim.mode === 'discharge' && S.soc <= 0);
      if (done) { sim.mode = null; drawAllPanels(); }
      if (API.onSim) API.onSim(S.soc, done);
    }
    // smooth display values
    D.soc += (S.soc - D.soc) * Math.min(1, dt * 5); D.soh += (S.soh - D.soh) * Math.min(1, dt * 5);
    if (Math.abs(D.soc - S.soc) < 0.02) D.soc = S.soc; if (Math.abs(D.soh - S.soh) < 0.02) D.soh = S.soh;
    const k = D.soc.toFixed(1) + '|' + D.soh.toFixed(1);
    if (k !== lastKey) { lastKey = k; refreshCells(); pSoc.redraw(); pSoh.redraw(); }
    acc += dt; if (acc > 0.5 && sim.mode) { acc = 0; pTrace.redraw(); }
    // camera
    const xr = renderer.xr.isPresenting;
    if (!xr) {
      if (stereoMode && gyro.have) camera.quaternion.copy(gyro.q); else updateOrbit(dt);
      if (stereoMode && gyro.have) camera.position.set(0, 1.5, 5.2);
    }
    camera.getWorldPosition(camW);
    // panels wrap around the pack facing the viewer
    const az = (xr || stereoMode) ? 0 : Math.atan2(camW.x, camW.z);
    let d = az - panelAz; d = Math.atan2(Math.sin(d), Math.cos(d)); panelAz += d * Math.min(1, dt * 3);
    for (const q of panels) {
      const a = panelAz + q.off; q.p.group.position.set(Math.sin(a) * q.r, q.y, Math.cos(a) * q.r);
      q.p.group.scale.setScalar(q.s || 1); q.p.group.rotation.y = Math.atan2(camW.x - q.p.group.position.x, camW.z - q.p.group.position.z);
    }
    for (const b of buttons) b.group.rotation.x = -0.35;
    hoverUpdate(dt);
    // anim
    flowT += dt; updateFlow(flowT);
    const pulse = sim.mode ? 0.6 + 0.2 * Math.sin(t * 6) : 0.6 + 0.05 * Math.sin(t * 1.6); mFill.emissiveIntensity = pulse;
    amb.rotation.y += dt * 0.02; floorGlow.material.opacity = 0.75 + 0.2 * Math.sin(t * 1.3);
    // render
    if (stereoMode && !xr) {
      const w = renderer.domElement.width, h = renderer.domElement.height;
      camera.updateMatrixWorld(); stereo.focus = 5; stereo.update(camera);
      renderer.setScissorTest(true); renderer.setViewport(0, 0, w / 2 / renderer.getPixelRatio(), h / renderer.getPixelRatio());
      renderer.setScissor(0, 0, w / 2 / renderer.getPixelRatio(), h / renderer.getPixelRatio()); renderer.render(scene, stereo.cameraL);
      renderer.setViewport(w / 2 / renderer.getPixelRatio(), 0, w / 2 / renderer.getPixelRatio(), h / renderer.getPixelRatio());
      renderer.setScissor(w / 2 / renderer.getPixelRatio(), 0, w / 2 / renderer.getPixelRatio(), h / renderer.getPixelRatio()); renderer.render(scene, stereo.cameraR);
      renderer.setScissorTest(false);
    } else { renderer.render(scene, camera); }
  }

  /* ---------- public API ---------- */
  API.set = function (n) {
    const rebuild = (n.ns !== undefined && Math.round(n.ns) !== Math.round(S.ns)) || (n.np !== undefined && Math.round(n.np) !== Math.round(S.np));
    for (const k in n) if (n[k] !== undefined && !(typeof n[k] === 'number' && !isFinite(n[k]))) S[k] = n[k];
    if (rebuild) buildPack();
    if (!sim.mode) { /* external update */ }
    drawAllPanels(); orb.idle = 0;
  };
  API.state = S;

  D.soc = S.soc; D.soh = S.soh; setSize(); buildPack();
  renderer.setAnimationLoop(frameFn);
})();
