/* 3D garage: one car on a lit turntable. Used by the opening screen and the car picker.
   Garage(canvas, palette) -> {show(id, hex), draw(dt, mode, still), resize(), shot(), stop()}; throws without WebGL 2. */
(function () {
  'use strict';
  const T = window.THREE, lin = c => new T.Color(c).convertSRGBToLinear();
  const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
  const files = {}, need = src => files[src] ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete files[src]; s.remove(); no(new Error(src)); }; document.head.append(s); });

  const models = {};
  async function load(id) {
    if (models[id]) return models[id];
    const pack = id === 'concept' ? 'concept' : 'pack';
    await need(pack === 'concept' ? 'concept.js' : 'cars.js');
    const buf = Uint8Array.from(atob(window.CARBIN[pack]), c => c.charCodeAt(0)).buffer;
    const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n;
    for (const p of head.parts) {
      const g = new T.BufferGeometry();
      const q = new Int16Array(buf, o + p.pos, p.verts * 4), v = new Float32Array(p.verts * 3);
      for (let i = 0; i < p.verts; i++) for (let k = 0; k < 3; k++) v[i * 3 + k] = q[i * 4 + k] / 32767 * head.scale + (p.pivot ? p.pivot[k] : 0);
      g.setAttribute('position', new T.BufferAttribute(v, 3));
      g.setAttribute('normal', new T.BufferAttribute(new Int8Array(buf, o + p.nor, p.verts * 4), 4, true));
      g.setIndex(new T.BufferAttribute(new (p.big ? Uint32Array : Uint16Array)(buf, o + p.idx, p.count), 1));
      (models[p.car || 'concept'] ??= []).push({ g, mat: p.mat });
    }
    return models[id];
  }

  window.Garage = function (canvas, P) {
    const gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
    if (!gl.capabilities.isWebGL2) throw new Error('WebGL 2 is needed');
    gl.outputEncoding = T.sRGBEncoding; gl.localClippingEnabled = true; gl.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    const sc = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, 0.1, 100), room = new T.Group(); sc.add(room);

    // Light boxes for the reflections.
    const studio = new T.Scene(), glow = (x, y, z, w, h, d, c, i) => studio.add(at(new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: lin(c).multiplyScalar(i) })), x, y, z));
    studio.background = lin(0x0d0918);
    for (const x of [-3, 0, 3]) glow(x, 8, 0, 0.9, 0.2, 12, 0xf6f2ff, 6);
    glow(-10, 2.6, 0, 0.2, 1.6, 14, 0xffc9d8, 2.2); glow(10, 2.6, 0, 0.2, 1.6, 14, 0xc9f3ff, 2.2); glow(0, 3.4, -11, 12, 0.7, 0.2, 0xe8e2ff, 6); glow(0, 3.4, 11, 12, 0.7, 0.2, 0xe8e2ff, 6); glow(0, -4, 0, 30, 0.2, 30, 0x05030a, 1);
    const pm = new T.PMREMGenerator(gl), env = pm.fromScene(studio, 0.015); sc.environment = env.texture; pm.dispose();
    sc.add(at(new T.DirectionalLight(0xfff6ee, 0.55), 4, 8, -5), at(new T.DirectionalLight(0xffffff, 0.35), -6, 3, 4));

    // Everything above the scan line is still a hologram, everything below is solid.
    const solid = new T.Plane(new T.Vector3(0, -1, 0), 9), holo = new T.Plane(new T.Vector3(0, 1, 0), -9), solidG = new T.Plane(new T.Vector3(0, 1, 0), 9);
    const std = (color, metalness, roughness, o) => ({ color: lin(color), metalness, roughness, ...o });
    const spec = {
      paint: std(P.acc, 0.25, 0.38, { clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 0.62 }), trim: std(0x0b0b10, 0.4, 0.35), glass: std(0x07070d, 0.2, 0.05), black: std(0x0c0c12, 0.2, 0.55), plate: std(0xcfd0da, 0.6, 0.35), seat: std(0x5a3b22, 0, 0.8),
      chrome: std(0xc8ccd6, 1, 0.16), rim: std(0x9a9caa, 0.9, 0.28), disc: std(0x8a8d96, 1, 0.42), caliper: std(P.acc, 0.1, 0.4), tire: std(0x0b0b0d, 0, 0.85),
      brake: std(0x400008, 0, 0.3, { emissive: lin(P.hot), emissiveIntensity: 1.1 }), signal: std(0x5a2a00, 0, 0.4), head: std(0xffffff, 0, 0.2, { emissive: lin(0xdff4ff), emissiveIntensity: 1 })
    };
    const make = plane => { const m = {}; for (const k in spec) m[k] = new (k === 'paint' ? T.MeshPhysicalMaterial : T.MeshStandardMaterial)({ ...spec[k], side: T.DoubleSide, clippingPlanes: [plane], ...(/head|brake|glass/.test(k) && { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }) }); return m; };
    const mats = make(solid), ghost = make(solidG);
    const wire = new T.LineBasicMaterial({ color: lin(P.cy), transparent: true, opacity: 0.9, clippingPlanes: [holo] }), skin = new T.MeshBasicMaterial({ color: lin(P.cy), transparent: true, opacity: 0.05, depthWrite: false, side: T.DoubleSide, clippingPlanes: [holo], blending: T.AdditiveBlending });
    const car = new T.Group(), mirror = new T.Group(); mirror.scale.y = -1; sc.add(car); room.add(mirror);

    // Floor, turntable and light rings.
    const tex = (s, paint) => { const c = document.createElement('canvas'); c.width = c.height = s; paint(c.getContext('2d'), s); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t; };
    const flat = (r, m, y, order) => { const d = at(new T.Mesh(new T.PlaneGeometry(r * 2, r * 2), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, ...m })), 0, y, 0); d.rotation.x = -Math.PI / 2; d.renderOrder = order; room.add(d); return d; };
    flat(26, { map: tex(512, (c, s) => { const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); g.addColorStop(0, '#151028d8'); g.addColorStop(0.22, '#0e0a1ee6'); g.addColorStop(0.8, '#07060dff'); g.addColorStop(1, '#07060d00'); c.fillStyle = g; c.fillRect(0, 0, s, s); }) }, 0, 1);
    const rings = flat(4.6, { map: tex(1024, (c, s) => { const h = s / 2; c.translate(h, h); const ring = (r, w, col, a = 0, b = 7) => { c.lineWidth = w; c.strokeStyle = col; c.beginPath(); c.arc(0, 0, r * h, a, b); c.stroke(); };
      c.shadowBlur = 22; c.shadowColor = P.cy; ring(0.8, 5, P.cy); c.shadowColor = P.hot; ring(0.95, 7, P.hot, 0.3, 1.5); ring(0.95, 7, P.hot, 3.44, 4.64); c.shadowBlur = 0; for (let i = 0; i < 120; i++) { const a = i * Math.PI / 60; ring(0.87, i % 10 ? 12 : 26, i % 10 ? P.cy + '66' : P.acc, a - 0.004, a + 0.004); } }) }, 0.004, 2);
    const shade = flat(1, { map: tex(128, (c, s) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, '#000e'); g.addColorStop(0.55, '#000a'); g.addColorStop(1, '#0000'); c.fillStyle = g; c.fillRect(0, 0, s, s); }) }, 0.008, 3); shade.scale.set(1.35, 2.7, 1); const ground = shade;
    const beam = flat(3, { color: lin(P.cy), blending: T.AdditiveBlending, opacity: 0, side: T.DoubleSide, map: tex(256, (c, s) => { c.strokeStyle = '#fff'; c.lineWidth = 2; for (let i = 0; i <= 256; i += 16) { c.globalAlpha = 0.22; c.strokeRect(i, -2, 0.1, s + 4); c.strokeRect(-2, i, s + 4, 0.1); } const g = c.createRadialGradient(128, 128, 20, 128, 128, 128); g.addColorStop(0, '#0000'); g.addColorStop(1, '#000'); c.globalAlpha = 1; c.globalCompositeOperation = 'destination-out'; c.fillStyle = g; c.fillRect(0, 0, s, s); }) }, 0, 20);
    // Back wall of light tubes.
    for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, m = new T.Mesh(new T.BoxGeometry(0.07, 5, 0.07), new T.MeshBasicMaterial({ color: lin(i % 6 === 0 ? P.hot : i % 6 === 3 ? P.cy : 0x35245f) })); for (const k of [1, -1]) { const q = m.clone(); at(q, Math.sin(a) * 13, k * 2.9, Math.cos(a) * 13); room.add(q); } }

    let want = '', scan = 1, high = 1.6, turn = 0, spin = 0, drag = null, time = 0, alive = true;
    const fill = (g, id) => { g.clear(); for (const p of models[id]) g.add(new T.Mesh(p.g, (g === car ? mats : ghost)[p.mat])); };
    const api = {
      async show(id, hex) {
        for (const m of [mats, ghost]) m.paint.color.copy(lin(hex));
        if (want === id) return; want = id;
        await load(id); if (!alive || want !== id) return;
        fill(car, id); fill(mirror, id); high = new T.Box3().setFromObject(car).max.y;
        for (const p of models[id]) { car.add(new T.Mesh(p.g, skin)); if (id !== 'concept') car.add(new T.LineSegments(p.edges ??= new T.EdgesGeometry(p.g, 25), wire)); }
        scan = 0;
      },
      resize() { const w = canvas.clientWidth, h = canvas.clientHeight; if (w && h) { gl.setSize(w, h, false); cam.aspect = w / h; } },
      draw(dt, mode, still, lean = 0) {
        if (!alive) return; dt = Math.min(dt, 0.1); time += dt;
        scan = still ? 1 : Math.min(1, scan + dt / 1.3); const y = scan < 1 ? high * (1 - (1 - scan) ** 2) : 9;
        solid.constant = y; holo.constant = -y; solidG.constant = y; beam.position.y = y; beam.material.opacity = scan < 1 ? 0.9 : 0;
        if (!drag) { spin += ((still ? 0 : 0.28) - spin) * Math.min(1, dt * 2); turn += spin * dt; }
        rings.rotation.z = still ? 0 : time * 0.08;
        // Narrow screens stand further back; the opening screen sits lower and closer.
        // On the map: seen from behind and above at the map's own tilt, leaning into bends.
        if (mode === 'road') {
          for (const m of room.children) m.visible = m === ground; sc.fog = null;
          const e = 24 * Math.PI / 180, r = 9.4; cam.fov = 30; cam.position.set(Math.sin(lean) * r * Math.cos(e), 0.6 + r * Math.sin(e), Math.cos(lean) * r * Math.cos(e)); cam.lookAt(0, 0.6, 0); cam.updateProjectionMatrix(); gl.render(sc, cam); return;
        }
        const intro = mode === 'start', a = 2.55 + turn, d = (intro ? 8.2 : 9.6) * Math.max(1, 1.45 / cam.aspect), e = intro ? 0.9 : 1.9;
        cam.position.set(Math.sin(a) * d, e, Math.cos(a) * d); cam.lookAt(0, intro ? 0.75 : 0.3, 0); cam.updateProjectionMatrix(); gl.render(sc, cam);
      },
      // A still of the car on its own, for Setup.
      shot() {
        const s = gl.getSize(new T.Vector2()), r = gl.getPixelRatio(), asp = cam.aspect; room.visible = false; solid.constant = 9; holo.constant = -9;
        gl.setPixelRatio(1); gl.setSize(480, 240, false); cam.aspect = 2; cam.fov = 24; cam.position.set(4.6, 1.7, -6.4); cam.lookAt(0, 0.72, 0); cam.updateProjectionMatrix(); gl.render(sc, cam);
        const url = canvas.toDataURL('image/webp', 0.85); room.visible = true; cam.fov = 32; cam.aspect = asp; gl.setPixelRatio(r); gl.setSize(s.x, s.y, false); return url;
      },
      stop() { alive = false; env.dispose(); gl.dispose(); gl.forceContextLoss(); canvas.remove(); }
    };
    if (canvas.dataset.still) return api;
    canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, turn }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => { if (drag) { turn = drag.turn - (e.clientX - drag.x) / 140; spin = 0; } });
    for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { drag = null; });
    return api;
  };
})();
