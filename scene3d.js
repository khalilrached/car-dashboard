/* 3D drive view: an angular car in a rainy neon city, inside a holographic rev counter.
   Scene3D(canvas, palette) -> {draw(state, dt), resize()}; throws without WebGL. */
(function () {
  'use strict';
  const T = window.THREE, ARC = 41 * Math.PI / 180, R = 15, CZ = 2, BASE = 0.55, BARS = 74, HAZE = 0x2b0b45;
  const lin = c => new T.Color(c).convertSRGBToLinear();
  const box = (w, h, d) => new T.BoxGeometry(w, h, d);
  const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;

  function tex(w, h, paint) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    paint(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t;
  }
  const halo = color => tex(128, 128, c => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, color); g.addColorStop(0.35, color + '66'); g.addColorStop(1, color + '00');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  });
  const lit = (map, opacity = 1) => new T.MeshBasicMaterial({ map, opacity, transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending, side: T.DoubleSide });

  // Faceted body: each station is z plus a half outline from sill to roofline, mirrored.
  function facets(stations) {
    const rings = stations.map(([z, ...h]) => [...h.map(([x, y]) => [x, y, z]), ...h.slice().reverse().map(([x, y]) => [-x, y, z])]);
    const v = [], tri = (a, b, c) => v.push(...a, ...b, ...c), n = rings[0].length;
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) {
      const a = rings[r][i], b = rings[r][(i + 1) % n], c = rings[r + 1][i], d = rings[r + 1][(i + 1) % n];
      tri(a, c, b); tri(b, c, d);
    }
    const first = rings[0], last = rings[rings.length - 1];
    for (let i = 1; i < n - 1; i++) { tri(first[0], first[i], first[i + 1]); tri(last[0], last[i + 1], last[i]); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g;
  }

  function makeCar(P) {
    const car = new T.Group(), body = new T.Group(); car.add(body);
    const std = o => new T.MeshStandardMaterial({ side: T.DoubleSide, transparent: true, ...o });
    const neon = c => new T.MeshBasicMaterial({ color: lin(c), fog: false, transparent: true });
    const paint = std({ color: lin(0x3a3650), metalness: 0.75, roughness: 0.32 }), glass = std({ color: 0x030308, metalness: 0.8, roughness: 0.1 });
    const dark = std({ color: 0x050508, metalness: 0.2, roughness: 0.7 }), rim = std({ color: 0x55506a, metalness: 0.9, roughness: 0.3 });
    const yellow = neon(P.acc), cyan = neon(P.cy), lamp = neon(P.hot);
    const add = (g, m, x = 0, y = 0, z = 0, p = body) => { const o = at(new T.Mesh(g, m), x, y, z); p.add(o); return o; };

    add(facets([
      [2.2, [0.6, 0.36], [0.84, 0.44], [0.93, 0.66], [0.9, 0.86], [0.7, 0.92]],
      [1.95, [0.68, 0.22], [0.96, 0.32], [1.02, 0.62], [0.97, 0.93], [0.74, 1.0]],
      [1.0, [0.7, 0.18], [0.98, 0.28], [1.0, 0.58], [0.95, 0.88], [0.76, 0.94]],
      [-0.1, [0.7, 0.18], [0.9, 0.26], [0.9, 0.52], [0.9, 0.8], [0.76, 0.86]],
      [-1.3, [0.7, 0.18], [0.97, 0.28], [0.99, 0.52], [0.95, 0.74], [0.58, 0.77]],
      [-2.3, [0.5, 0.24], [0.84, 0.28], [0.86, 0.38], [0.7, 0.46], [0.4, 0.48]]]), paint);
    add(facets([[1.9, [0.64, 0.95], [0.5, 0.99]], [0.75, [0.77, 0.88], [0.54, 1.3]], [-0.15, [0.77, 0.84], [0.54, 1.29]], [-1.4, [0.6, 0.72], [0.46, 0.75]]]), glass);
    add(facets([[1.0, [0.42, 1.22], [0.4, 1.25]], [0.72, [0.5, 1.3], [0.46, 1.335]], [-0.12, [0.5, 1.29], [0.46, 1.325]], [-0.3, [0.42, 1.24], [0.4, 1.26]]]), paint);
    for (const y of [0, 1, 2, 3]) add(box(1.05 - y * 0.1, 0.02, 0.1), dark, 0, 1.03 + y * 0.068, 1.66 - y * 0.2);      // rear louvres

    // spoiler, diffuser, tail lights
    add(box(1.86, 0.035, 0.3), paint, 0, 1.17, 2.08); add(box(1.86, 0.018, 0.02), yellow, 0, 1.17, 2.24);
    for (const s of [-1, 1]) {
      add(box(0.04, 0.2, 0.2), dark, s * 0.62, 1.07, 2.04);
      add(box(0.03, 0.22, 0.36), paint, s * 0.93, 1.17, 2.06);
      add(box(0.3, 0.045, 0.04), lamp, s * 0.7, 0.8, 2.2); add(box(0.045, 0.17, 0.04), lamp, s * 0.84, 0.72, 2.18);
      add(box(0.012, 0.03, 2.2), cyan, s * 0.955, 0.24, 0);                                                         // sill light
      add(box(0.02, 0.09, 0.5), yellow, s * 0.985, 0.62, 0.95);
      add(box(0.16, 0.05, 0.12), paint, s * 0.98, 0.95, -0.62);
      add(box(0.3, 0.03, 0.05), cyan, s * 0.6, 0.45, -2.27);
      for (const k of [0.16, 0.36]) add(box(0.025, 0.2, 0.34), dark, s * k, 0.32, 2.12);
      const e = add(new T.CylinderGeometry(0.07, 0.07, 0.06, 6), rim, s * 0.56, 0.42, 2.22); e.rotation.x = Math.PI / 2;
    }
    add(box(1.12, 0.022, 0.04), lamp, 0, 0.8, 2.2);
    add(box(1.3, 0.14, 0.05), dark, 0, 0.4, 2.17); add(box(0.4, 0.1, 0.02), dark, 0, 0.62, 2.22); add(box(0.24, 0.02, 0.02), cyan, 0, 0.62, 2.235);

    const wheels = [];
    for (const x of [-1, 1]) for (const z of [-1.4, 1.38]) {
      const a = add(new T.CylinderGeometry(0.4, 0.4, 0.2, 10), dark, x * 0.9, 0.4, z); a.rotation.z = Math.PI / 2;
      const w = at(new T.Group(), x * 0.89, 0.35, z); car.add(w); wheels.push(w);
      add(new T.CylinderGeometry(0.35, 0.35, 0.28, 28).rotateZ(Math.PI / 2), dark, 0, 0, 0, w);
      add(new T.TorusGeometry(0.245, 0.012, 6, 30).rotateY(Math.PI / 2), cyan, x * 0.142, 0, 0, w);
      for (let k = 0; k < 3; k++) add(box(0.02, 0.46, 0.08), rim, x * 0.14, 0, 0, w).rotation.x = k * Math.PI / 3;
    }
    return { car, body, wheels, lamp };
  }

  window.Scene3D = function (canvas, P) {
    const gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    gl.outputEncoding = T.sRGBEncoding;
    let ratio = Math.min(devicePixelRatio || 1, 1.75);
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(40, 1, 0.1, 300);
    scene.fog = new T.Fog(lin(HAZE), 14, 105);
    const ink = lin(P.ink), acc = lin(P.acc), cy = lin(P.cy), hot = lin(P.hot), off = lin(P.off), hotOff = hot.clone().lerp(lin(P.bg), 0.78);
    const put = (o, order) => { o.renderOrder = order; o.frustumCulled = false; scene.add(o); return o; };

    // Coloured light boxes, rendered once, give the paint its neon reflections.
    const studio = new T.Scene(), glow = (x, y, z, w, h, d, c, i) => studio.add(at(new T.Mesh(box(w, h, d), new T.MeshBasicMaterial({ color: lin(c).multiplyScalar(i) })), x, y, z));
    studio.background = lin(0x120a22);
    glow(0, 9, 2, 5, 0.2, 12, 0xb9a6ff, 3); glow(-9, 3, 4, 0.2, 3, 10, P.hot, 6); glow(9, 3, 4, 0.2, 3, 10, P.cy, 5); glow(0, 4, 12, 10, 1, 0.2, 0xd6c8ff, 2.4); glow(0, -4, 0, 30, 0.2, 30, 0x05030a, 1);
    const pm = new T.PMREMGenerator(gl); scene.environment = pm.fromScene(studio, 0.02).texture; pm.dispose();

    /* sky and distant skyline */
    const sky = tex(2048, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(43,11,69,0)'); g.addColorStop(0.55, '#2b0b45'); g.addColorStop(0.93, '#8a1a63'); g.addColorStop(1, '#2b0b45');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      for (const [col, n, lo, hi] of [['#3a1052', 60, 90, 250], ['#1d0a33', 70, 50, 180]]) for (let i = 0; i < n; i++) {
        const bw = 18 + rnd() * 46, bh = lo + rnd() * (hi - lo), x = Math.floor(rnd() * w); c.fillStyle = col; c.fillRect(x, h - bh, bw, bh);
        if (rnd() < 0.3) c.fillRect(x + bw / 2, h - bh - 30, 2, 30);
        for (let y = h - bh + 6; y < h - 6; y += 7) for (let u = x + 4; u < x + bw - 4; u += 6) if (rnd() < 0.16) { c.fillStyle = ['#ff2e6399', '#27e7ff88', '#fcee0a77'][Math.floor(rnd() * 3)]; c.fillRect(u, y, 3, 3); }
      }
    });
    sky.wrapS = T.RepeatWrapping; sky.repeat.x = 2;
    at(put(new T.Mesh(new T.CylinderGeometry(150, 150, 62, 40, 1, true), new T.MeshBasicMaterial({ map: sky, side: T.BackSide, transparent: true, depthWrite: false, fog: false })), -2), 0, 31, 0);

    /* streaming city: three building shapes plus signs, each mirrored in the wet road */
    const LOOP = 160, city = [];
    [[7, 26, 8], [6, 16, 8], [8, 38, 8]].forEach(([w, h, d], n) => {
      const map = tex(128, 256, (c) => {
        c.fillStyle = ['#0f0a1f', '#130b24', '#0c0a1c'][n]; c.fillRect(0, 0, 128, 256);
        for (let y = 6; y < 250; y += 10) { const on = rnd() < 0.8; for (let x = 6; x < 120; x += 10) if (on && rnd() < 0.36) { c.fillStyle = ['#ffd9a0', '#27c8e8', '#e0508f', '#8d7bd8'][Math.floor(rnd() ** 1.4 * 4)]; c.globalAlpha = 0.25 + rnd() * 0.6; c.fillRect(x, y, 6, 5); c.globalAlpha = 1; } }
        c.fillStyle = [P.hot, P.cy, P.acc][n]; c.fillRect(0, 0, 128, 2); c.fillRect(0, 0, 3, 256);
      });
      map.wrapT = T.RepeatWrapping; map.repeat.y = h / 22;
      const geo = box(w, h, d).translate(0, h / 2, 0), mat = new T.MeshBasicMaterial({ map, color: new T.Color(0.5, 0.5, 0.5) }), slots = [];
      for (let k = 0; k < 32; k++) if (k % 2 ? (k >> 1) % 3 === n : ((k >> 1) + 1) % 3 === n) slots.push({ x: (k % 2 ? 1 : -1) * (11.5 + rnd() * 3), z: (k >> 1) * 10 });
      const m = put(new T.InstancedMesh(geo, mat, slots.length), 0), r = put(new T.InstancedMesh(geo, mat, slots.length), 0);
      r.instanceMatrix = m.instanceMatrix; r.scale.y = -1; city.push({ m, slots });
    });
    const words = ['RAMEN', 'HOTEL', '24H', 'ARCADE', 'TAXI', 'NOODLES', 'SYNTH BAR', 'GARAGE'], signs = [];
    const drawSigns = () => {
      signs.splice(0).forEach(s => s.pair.forEach(m => scene.remove(m)));
      words.forEach((word, i) => {
        const col = [P.hot, P.cy, P.acc][i % 3], tall = i % 2 === 0;
        const map = tex(tall ? 128 : 512, tall ? 512 : 128, (c, w, h) => {
          c.fillStyle = '#0a0616'; c.fillRect(0, 0, w, h); c.strokeStyle = c.fillStyle = col; c.lineWidth = 6; c.strokeRect(9, 9, w - 18, h - 18);
          c.shadowColor = col; c.shadowBlur = 16; c.textAlign = 'center'; c.textBaseline = 'middle';
          const size = tall ? Math.min(92, 440 / word.length) : Math.min(88, 640 / word.length); c.font = `700 ${size}px "Chakra Petch",sans-serif`;
          if (tall) [...word].forEach((ch, j) => c.fillText(ch, w / 2, h / 2 + (j - (word.length - 1) / 2) * size * 1.02)); else c.fillText(word, w / 2, h / 2 + 4);
        });
        const geo = new T.PlaneGeometry(tall ? 1.5 : 4.4, tall ? 6 : 1.1), mat = new T.MeshBasicMaterial({ map, side: T.DoubleSide });
        const x = (i % 2 ? 1 : -1) * (tall ? 8 : 8.6), y = tall ? 6.4 : 5.2 + (i % 3);
        const a = at(put(new T.Mesh(geo, mat), 0), x, y, 0), b = at(put(new T.Mesh(geo, mat), 0), x, -y, 0); b.scale.y = -1;
        signs.push({ pair: [a, b], z: i * LOOP / words.length + 6 });
      });
    };
    drawSigns();

    /* wet road */
    const flat = (w, l, m, y, z, order) => { const o = new T.Mesh(new T.PlaneGeometry(w, l), m); o.rotation.x = -Math.PI / 2; return at(put(o, order), 0, y, z); };
    flat(300, 300, new T.MeshBasicMaterial({ color: lin(0x07050f), transparent: true, opacity: 0.84, depthWrite: false }), -0.03, 0, 1);
    const lanes = tex(512, 512, c => {
      for (const [x, col] of [[10, P.cy], [494, P.cy]]) { c.fillStyle = col; c.shadowColor = col; c.shadowBlur = 22; c.fillRect(x, -20, 8, 552); }
      c.shadowBlur = 0; c.fillStyle = P.acc; for (const x of [167, 338]) c.fillRect(x, 0, 6, 190);
      c.fillStyle = P.cy + '30'; for (const y of [0, 256]) c.fillRect(18, y, 476, 2);
    });
    lanes.wrapT = T.RepeatWrapping; lanes.repeat.set(1, 14); lanes.anisotropy = gl.capabilities.getMaxAnisotropy();
    const lane = flat(11.4, 140, new T.MeshBasicMaterial({ map: lanes, transparent: true, depthWrite: false, vertexColors: true }), -0.01, -62, 2);
    const lg = new T.PlaneGeometry(11.4, 140, 1, 140), alpha = [];                 // markings fade before they reach the readouts
    for (let i = 0; i < lg.attributes.position.count; i++) alpha.push(1, 1, 1, Math.max(0, Math.min(1, (62.5 + lg.attributes.position.getY(i)) / 5)));
    lg.setAttribute('color', new T.Float32BufferAttribute(alpha, 4)); lane.geometry = lg;
    flat(4.6, 7.4, lit(halo(P.cy), 0.75), 0.004, 0, 3); const redPool = flat(3.4, 3, lit(halo(P.hot), 0.6), 0.006, 3, 3);

    /* rev counter hologram: always in front of the city, always behind the car */
    const bg = box(1, 1, 1), col = []; for (const f of [0.5, 0.5, 1, 0.35, 1, 0.5]) for (let i = 0; i < 4; i++) col.push(f, f, f);
    bg.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    const barMat = new T.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true });
    const bars = put(new T.InstancedMesh(bg, barMat, BARS), 5), barsLow = put(new T.InstancedMesh(bg, barMat, BARS), 0);
    bars.onBeforeRender = r => { r.state.buffers.depth.setMask(true); r.clearDepth(); };   // a masked depth buffer ignores clears
    const c1 = new T.Color(), c2 = new T.Color(); for (let i = 0; i < BARS; i++) bars.setColorAt(i, c1);
    barsLow.instanceMatrix = bars.instanceMatrix; barsLow.instanceColor = bars.instanceColor; barsLow.scale.y = -1;
    const hand = put(new T.Mesh(box(0.1, 1, 0.5), new T.MeshBasicMaterial({ fog: false, transparent: true, color: ink })), 6);
    const flare = put(new T.Mesh(new T.PlaneGeometry(2.6, 6), lit(halo(P.acc), 0.55)), 6);
    const digits = new T.Group(); scene.add(digits);

    const C = makeCar(P), ghost = C.car.clone(); ghost.scale.y = -1; scene.add(C.car, ghost);
    C.car.traverse(o => { o.renderOrder = 10; }); ghost.traverse(o => { o.renderOrder = 0; });
    const tail = [-0.72, 0, 0.72].map(x => { const m = new T.Mesh(new T.PlaneGeometry(x ? 1.5 : 2.6, x ? 1.1 : 0.7), lit(halo(P.hot), 0.6)); m.renderOrder = 11; C.body.add(at(m, x, 0.8, 2.3)); return m; });

    const drops = []; for (let i = 0; i < 260; i++) { const x = rnd() * 18 - 9, y = rnd() * 8, z = rnd() * 20 - 15; for (const k of [0, 8]) drops.push(x, y + k, z, x, y + k + 0.34, z - 0.1); }
    const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.Float32BufferAttribute(drops, 3));
    const rain = put(new T.LineSegments(rg, new T.LineBasicMaterial({ color: lin(0xa9c9ff), transparent: true, opacity: 0.3, fog: false, depthWrite: false })), 12);

    const o = new T.Object3D();
    let max = 0, red = 0, far = 0, spd = 0, pitch = 0, yaw = 0, time = 0, tall = 1, drag = null, slow = 0, seen = 0, lost = false;
    const angle = f => (f * 2 - 1) * ARC, rise = f => (0.6 + 2.35 * f ** 1.7) * tall;
    const place = (ob, f, r, y) => { const a = angle(f); ob.position.set(Math.sin(a) * r, y, CZ - Math.cos(a) * r); ob.rotation.set(0, -a, 0); };
    function dial() {
      for (let i = 0; i < BARS; i++) { const f = i / (BARS - 1), h = rise(f); place(o, f, R, BASE + h / 2); o.scale.set(0.17, h, 0.6); o.updateMatrix(); bars.setMatrixAt(i, o.matrix); }
      bars.instanceMatrix.needsUpdate = true;
      for (const d of digits.children) { d.material.map.dispose(); d.material.dispose(); d.geometry.dispose(); }
      digits.clear();
      for (let k = 0; k * 1000 <= max; k++) {
        const map = tex(128, 128, c => { c.font = '700 96px "Chakra Petch","Arial Narrow",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 18; c.strokeStyle = P.bg; c.strokeText(k, 64, 68); c.fillStyle = '#fff'; c.fillText(k, 64, 68); });
        const m = new T.Mesh(new T.PlaneGeometry(0.95, 0.95), new T.MeshBasicMaterial({ map, transparent: true, fog: false, depthWrite: false, depthTest: false, color: k * 1000 >= red ? hot : ink }));
        m.renderOrder = 7; place(m, k * 1000 / max, R, BASE + rise(k * 1000 / max) + 0.52); digits.add(m);
      }
    }

    const api = {
      resize() {
        const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
        gl.setPixelRatio(ratio); gl.setSize(w, h, false);
        cam.aspect = w / h; tall = Math.min(1, (1.9 / cam.aspect) ** 1.6); max = 0;
        cam.fov = Math.min(62, 2 * Math.atan(0.675 / cam.aspect) * 180 / Math.PI); cam.updateProjectionMatrix();
      },
      draw(s, dt) {
        if (lost) return;
        dt = Math.min(dt, 0.1); if (!s.still) time += dt;
        if (s.max !== max || s.red !== red) { max = s.max; red = s.red; dial(); }
        const before = spd; spd += (s.speed / 3.6 - spd) * Math.min(1, dt * 2.5);
        const acc1 = dt ? (spd - before) / dt : 0; pitch += (Math.max(-6, Math.min(4, acc1)) - pitch) * Math.min(1, dt * 4);
        if (!s.still) far += spd * dt;
        lanes.offset.y = far / 10 % 1;
        for (const { m, slots } of city) { slots.forEach((q, i) => { o.position.set(q.x, 0, 16 - ((q.z - far) % LOOP + LOOP) % LOOP); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; }
        for (const q of signs) for (const m of q.pair) m.position.z = 10 - ((q.z - far) % LOOP + LOOP) % LOOP;
        rain.visible = !s.still; rain.position.y = -(time * 13 % 8);
        for (const w of C.wheels) w.rotation.x = -far / 0.35 % (Math.PI * 2);
        C.body.rotation.x = -pitch * 0.006;
        const brake = pitch < -0.9; C.lamp.color.copy(hot).multiplyScalar(brake ? 1.6 : 0.8);
        for (const m of tail) m.material.opacity = brake ? 1 : 0.5; redPool.material.opacity = brake ? 0.95 : 0.45;

        const f = Math.max(0, Math.min(1, s.rpm / max)), run = s.rpm > 0;
        for (let i = 0; i < BARS; i++) {
          const b = i / (BARS - 1), isHot = b * max >= red - 1, on = run ? Math.max(0, Math.min(1, (f - b) * BARS + 0.5)) : 0;
          c2.copy(isHot ? hot : cy); if (!isHot) c2.lerp(acc, Math.min(1, b / (red / max) * 1.5));
          bars.setColorAt(i, c1.copy(isHot ? hotOff : off).lerp(c2, on));
        }
        bars.instanceColor.needsUpdate = true;
        const h = rise(f) + 0.3; place(hand, f, R - 0.15, BASE + h / 2 - 0.12); hand.scale.y = h; place(flare, f, R - 0.6, BASE + h / 2); flare.visible = run;

        if (!drag) yaw += -yaw * Math.min(1, dt * 1.6);
        cam.position.set(Math.sin(yaw) * 6.4, 1.95, Math.cos(yaw) * 6.4); cam.lookAt(0, 0.87, 0);
        gl.render(scene, cam);

        // Slower tablets get fewer pixels rather than fewer frames.
        if (++seen > 40) { slow += ((dt > 0.03 ? 1 : 0) - slow) * 0.03; if (slow > 0.6 && ratio > 0.75) { ratio = Math.max(0.75, ratio * 0.75); slow = 0; seen = 0; api.resize(); } }
      }
    };
    canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, yaw }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => { if (drag) yaw = Math.max(-2.6, Math.min(2.6, drag.yaw - (e.clientX - drag.x) / 160)); });
    for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { drag = null; });
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; canvas.dispatchEvent(new Event('scenelost')); });
    return api;
  };
})();
