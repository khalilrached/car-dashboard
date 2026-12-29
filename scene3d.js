/* 3D drive view: a car on a moving road inside a curved rev counter.
   Scene3D(canvas) -> {draw(state, dt), resize(), theme(colors, night)}; throws without WebGL. */
(function () {
  'use strict';
  const T = window.THREE, ARC = 41 * Math.PI / 180, R = 15, CZ = 2, BASE = 0.55, BARS = 74;

  const box = (w, h, d) => new T.BoxGeometry(w, h, d);
  const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };

  // Skin a closed body through stations [z, halfWidth, bottom, top].
  function loft(st, { exp = 4, taper = 0, rows = 44, seg = 40 } = {}) {
    const pos = [], idx = [], cr = (a, b, c, d, t) =>
      0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    const pick = i => st[Math.max(0, Math.min(st.length - 1, i))];
    for (let r = 0; r <= rows; r++) {
      const f = r / rows * (st.length - 1), i = Math.min(st.length - 2, Math.floor(f)), t = f - i;
      const [z, w, lo, hi] = [0, 1, 2, 3].map(k => cr(pick(i - 1)[k], pick(i)[k], pick(i + 1)[k], pick(i + 2)[k], t));
      for (let s = 0; s < seg; s++) {
        const a = s / seg * Math.PI * 2, c = Math.cos(a), n = Math.sin(a);
        const u = Math.sign(n) * Math.abs(n) ** (2 / exp);
        pos.push(Math.sign(c) * Math.abs(c) ** (2 / exp) * w * (1 - taper * (u + 1) / 2), (lo + hi) / 2 + u * (hi - lo) / 2, z);
      }
    }
    for (let r = 0; r < rows; r++) for (let s = 0; s < seg; s++) {
      const a = r * seg + s, b = r * seg + (s + 1) % seg;
      idx.push(a, b, a + seg, b, b + seg, a + seg);
    }
    for (const r of [0, rows]) {
      const c = pos.length / 3, ring = r * seg; let y = 0;
      for (let s = 0; s < seg; s++) y += pos[(ring + s) * 3 + 1] / seg;
      pos.push(0, y, pos[ring * 3 + 2]);
      for (let s = 0; s < seg; s++) { const a = ring + s, b = ring + (s + 1) % seg; r ? idx.push(a, b, c) : idx.push(b, a, c); }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }

  function canvasTex(w, h, paint) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    paint(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t;
  }

  function makeCar() {
    const car = new T.Group(), body = new T.Group(), M = (o) => new T.MeshStandardMaterial(o);
    const paint = M({ metalness: 0.55, roughness: 0.3 }), glass = M({ color: 0x05090a, metalness: 0.6, roughness: 0.12, envMapIntensity: 0.3 });
    const dark = M({ color: 0x07090a, metalness: 0.1, roughness: 0.75 }), rim = M({ color: 0xaab4b6, metalness: 0.9, roughness: 0.3 });
    const lamp = new T.MeshBasicMaterial({ color: 0xff2a1a, fog: false });
    for (const m of [paint, glass, dark, rim]) m.side = T.DoubleSide;
    const add = (g, m, p = body) => { const o = new T.Mesh(g, m); p.add(o); return o; };

    add(loft([[2.16, 0.74, 0.44, 0.84], [2.08, 0.86, 0.34, 0.97], [1.75, 0.92, 0.27, 1.0], [1.2, 0.94, 0.23, 0.97], [0, 0.91, 0.21, 0.93],
      [-1, 0.91, 0.23, 0.9], [-1.7, 0.88, 0.27, 0.79], [-2.05, 0.78, 0.33, 0.68], [-2.18, 0.6, 0.4, 0.58]]), paint);
    const cab = [[1.85, 0.7, 0.86, 0.97], [1.35, 0.76, 0.84, 1.18], [0.65, 0.79, 0.82, 1.39], [-0.1, 0.79, 0.82, 1.42], [-0.75, 0.77, 0.82, 1.22], [-1.35, 0.68, 0.8, 0.9]];
    add(loft(cab, { exp: 3.4, taper: 0.24 }), glass);
    add(loft([[0.95, 0.5, 1.29, 1.315], [0.65, 0.57, 1.34, 1.405], [-0.1, 0.57, 1.37, 1.437], [-0.42, 0.5, 1.33, 1.36]], { exp: 3 }), paint);
    add(loft([[2.18, 0.6, 0.31, 0.45], [2.1, 0.74, 0.27, 0.47], [1.7, 0.8, 0.25, 0.46]]), dark);

    const curve = new T.CatmullRomCurve3([-0.8, -0.72, -0.5, 0, 0.5, 0.72, 0.8].map(x => new T.Vector3(x, 0, 2.165 - 0.2 * Math.abs(x) ** 4)));
    const strip = add(new T.TubeGeometry(curve, 40, 0.02, 8), lamp); strip.position.y = 0.79;
    for (const s of [-1, 1]) {
      const l = add(new T.SphereGeometry(1, 20, 12), lamp); l.scale.set(0.17, 0.03, 0.06); at(l, s * 0.66, 0.79, 2.12); l.rotation.y = s * 0.35;
      const m = add(new T.SphereGeometry(1, 16, 12), paint); m.scale.set(0.11, 0.07, 0.07); at(m, s * 0.97, 0.99, -0.62);
      const e = add(new T.CylinderGeometry(0.045, 0.045, 0.1, 20), rim); e.rotation.x = Math.PI / 2; at(e, s * 0.45, 0.34, 2.15);
    }
    at(add(box(0.44, 0.1, 0.02), M({ color: 0x7d8886, roughness: 0.9, envMapIntensity: 0.4 })), 0, 0.6, 2.165);

    const wheels = [];
    for (const x of [-1, 1]) for (const z of [-1.36, 1.34]) {
      const arch = add(new T.CylinderGeometry(0.385, 0.385, 0.2, 32), dark); arch.rotation.z = Math.PI / 2; at(arch, x * 0.835, 0.39, z);
      const w = at(new T.Group(), x * 0.83, 0.34, z);
      add(new T.CylinderGeometry(0.34, 0.34, 0.25, 36).rotateZ(Math.PI / 2), dark, w);
      for (let k = 0; k < 5; k++) { const s = add(box(0.02, 0.5, 0.06), rim, w); s.position.x = x * 0.125; s.rotation.x = k * Math.PI / 5; }
      car.add(w); wheels.push(w);
    }
    car.add(body);
    return { car, body, wheels, paint, lamp };
  }

  window.Scene3D = function (canvas) {
    const gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    gl.outputEncoding = T.sRGBEncoding;
    let ratio = Math.min(devicePixelRatio || 1, 1.75);
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(40, 1, 0.1, 200);
    scene.fog = new T.Fog(0, 9, 60);

    // Soft studio reflections for the paint, rendered once.
    const studio = new T.Scene(), glow = (x, y, z, w, h, d, i) => studio.add(at(new T.Mesh(box(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(i, i, i) })), x, y, z));
    studio.background = new T.Color(0.07, 0.1, 0.11);
    glow(0, 9, 2, 7, 0.2, 12, 5); glow(-9, 3, 5, 0.2, 2.4, 9, 3); glow(9, 3, 5, 0.2, 2.4, 9, 3); glow(0, 3.2, 12, 12, 1.2, 0.2, 2.6); glow(0, -4, 0, 30, 0.2, 30, 0.03);
    const pm = new T.PMREMGenerator(gl); scene.environment = pm.fromScene(studio, 0.03).texture; pm.dispose();
    const sun = at(new T.DirectionalLight(0xffffff, 0.9), -4, 8, 6); scene.add(sun);

    /* road */
    const lanes = canvasTex(512, 512, (c) => {
      c.fillStyle = '#fff'; c.fillRect(14, 0, 7, 512); c.fillRect(491, 0, 7, 512);
      c.fillRect(167, 0, 7, 200); c.fillRect(338, 0, 7, 200);
    });
    lanes.wrapT = T.RepeatWrapping; lanes.repeat.set(1, 14); lanes.anisotropy = gl.capabilities.getMaxAnisotropy();
    const flat = (w, l, m, y, z) => { const o = new T.Mesh(new T.PlaneGeometry(w, l), m); o.rotation.x = -Math.PI / 2; at(o, 0, y, z); scene.add(o); return o; };
    const tar = new T.MeshBasicMaterial(), paintLines = new T.MeshBasicMaterial({ map: lanes, transparent: true, depthWrite: false });
    flat(11.4, 140, tar, -0.02, -62);
    // Lane markings fade out before they reach the readouts at the bottom of the screen.
    const lane = flat(11.4, 140, paintLines, -0.01, -62), lg = new T.PlaneGeometry(11.4, 140, 1, 140), alpha = [];
    for (let i = 0; i < lg.attributes.position.count; i++) alpha.push(1, 1, 1, Math.max(0, Math.min(1, (62.5 + lg.attributes.position.getY(i)) / 5)));
    lg.setAttribute('color', new T.Float32BufferAttribute(alpha, 4)); lane.geometry = lg; paintLines.vertexColors = true;
    const shade = flat(3.1, 5.6, new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map: canvasTex(128, 128, (c) => {
      const g = c.createRadialGradient(64, 64, 18, 64, 64, 64); g.addColorStop(0, 'rgba(0,0,0,.85)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    }) }), 0.003, 0);
    const beam = flat(6.5, 17, new T.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending, map: canvasTex(128, 256, (c) => {
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(215,235,230,.3)'); g.addColorStop(1, 'rgba(215,235,230,0)');
      c.translate(64, 150); c.scale(62, 104); c.fillStyle = g; c.fillRect(-2, -2, 4, 4);
    }) }), 0.004, -10.4);
    const N = 26, GAP = 9, posts = new T.InstancedMesh(box(0.09, 0.8, 0.09), new T.MeshBasicMaterial(), N); posts.frustumCulled = false; scene.add(posts);

    /* rev counter: shaded per face, coloured per bar */
    const bg = box(1, 1, 1), faces = [0.55, 0.55, 1.1, 0.4, 1, 0.5], col = [];
    for (const f of faces) for (let i = 0; i < 4; i++) col.push(f, f, f);
    bg.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    const bars = new T.InstancedMesh(bg, new T.MeshBasicMaterial({ vertexColors: true, fog: false }), BARS); bars.frustumCulled = false; scene.add(bars);
    const hand = new T.Mesh(box(0.09, 1, 0.5), new T.MeshBasicMaterial({ fog: false })); scene.add(hand);
    const digits = new T.Group(); scene.add(digits);

    const C = makeCar(); scene.add(C.car);
    const o = new T.Object3D(), c1 = new T.Color(), pal = {};
    let max = 0, red = 0, night = true, far = 0, spd = 0, pitch = 0, yaw = 0, drag = null, tall = 1, slow = 0, seen = 0, lost = false;
    const angle = f => (f * 2 - 1) * ARC, rise = f => (0.6 + 2.35 * f ** 1.7) * tall;
    const place = (ob, f, r, y) => { const a = angle(f); ob.position.set(Math.sin(a) * r, y, CZ - Math.cos(a) * r); ob.rotation.set(0, -a, 0); };

    function dial() {
      for (let i = 0; i < BARS; i++) { const f = i / (BARS - 1), h = rise(f); place(o, f, R, BASE + h / 2); o.scale.set(0.17, h, 0.6); o.updateMatrix(); bars.setMatrixAt(i, o.matrix); }
      bars.instanceMatrix.needsUpdate = true;
      for (const d of digits.children) { d.material.map.dispose(); d.material.dispose(); d.geometry.dispose(); }
      digits.clear();
      for (let k = 0; k * 1000 <= max; k++) {
        const hot = k * 1000 >= red, map = canvasTex(128, 128, c => { c.font = '600 104px "Barlow Semi Condensed","Arial Narrow",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(k, 64, 68); });
        const m = new T.Mesh(new T.PlaneGeometry(0.9, 0.9), new T.MeshBasicMaterial({ map, transparent: true, fog: false, depthWrite: false, color: hot ? pal.hot : pal.ink }));
        m.renderOrder = 2; m.material.depthTest = false; place(m, k * 1000 / max, R, BASE + rise(k * 1000 / max) + 0.52); digits.add(m);
      }
    }

    const api = {
      theme(p, isNight) {
        night = isNight;
        for (const k in p) pal[k] = new T.Color(p[k]).convertSRGBToLinear();
        scene.fog.color.copy(pal.bg);
        tar.color.copy(pal.bg).lerp(night ? new T.Color(0, 0, 0) : pal.ink, night ? 0.3 : 0.1);
        paintLines.color.copy(pal.bg).lerp(pal.ink, night ? 0.32 : 0.55);
        posts.material.color.copy(pal.bg).lerp(pal.ink, 0.45);
        hand.material.color.copy(pal.hot);
        C.paint.color.set(night ? 0xb9c6c6 : 0x14505a).convertSRGBToLinear();
        beam.visible = night; shade.material.opacity = night ? 0.9 : 0.55; sun.intensity = night ? 0.5 : 1.3;
        pal.redOff = pal.hot.clone().lerp(pal.bg, 0.72);
        max = 0;
      },
      resize() {
        const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
        gl.setPixelRatio(ratio); gl.setSize(w, h, false);
        cam.aspect = w / h; tall = Math.min(1, (1.9 / cam.aspect) ** 1.6); max = 0; cam.fov = Math.min(62, 2 * Math.atan(0.675 / cam.aspect) * 180 / Math.PI); cam.updateProjectionMatrix();
      },
      draw(s, dt) {
        if (lost) return;
        dt = Math.min(dt, 0.1);
        if (s.max !== max || s.red !== red) { max = s.max; red = s.red; dial(); }
        const before = spd; spd += (s.speed / 3.6 - spd) * Math.min(1, dt * 2.5);
        const acc = dt ? (spd - before) / dt : 0; pitch += (Math.max(-6, Math.min(4, acc)) - pitch) * Math.min(1, dt * 4);
        if (!s.still) far += spd * dt;
        lanes.offset.y = far / 10 % 1;
        for (let i = 0; i < N; i++) { const z = 6 - (Math.floor(i / 2) * GAP + GAP - far % GAP); at(o, i % 2 ? 6.6 : -6.6, 0.4, z); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.updateMatrix(); posts.setMatrixAt(i, o.matrix); }
        posts.instanceMatrix.needsUpdate = true;
        for (const w of C.wheels) w.rotation.x = -far / 0.34 % (Math.PI * 2);
        C.body.rotation.x = -pitch * 0.006;
        C.body.position.y = s.still ? 0 : Math.sin(far * 1.7) * 0.004 * Math.min(1, spd / 10);
        C.lamp.color.setRGB(pitch < -0.9 ? 1 : 0.5, pitch < -0.9 ? 0.06 : 0.012, pitch < -0.9 ? 0.03 : 0.008);

        const f = Math.max(0, Math.min(1, s.rpm / max));
        for (let i = 0; i < BARS; i++) {
          const b = i / (BARS - 1), hot = b * max >= red - 1, on = Math.max(0, Math.min(1, (f - b) * BARS + 0.5));
          bars.setColorAt(i, c1.copy(hot ? pal.redOff : pal.off).lerp(hot ? pal.hot : pal.ink, s.rpm > 0 ? on : 0));
        }
        bars.instanceColor.needsUpdate = true;
        const h = rise(f) + 0.3; place(hand, f, R - 0.15, BASE + h / 2 - 0.12); hand.scale.y = h;

        if (!drag) yaw += -yaw * Math.min(1, dt * 1.6);
        const d = 6.4; cam.position.set(Math.sin(yaw) * d, 1.95, Math.cos(yaw) * d); cam.lookAt(0, 0.87, 0);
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
