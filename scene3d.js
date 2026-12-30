/* 3D drive view: a first-person run through a rainy neon city that reacts to speed.
   Scene3D(canvas, palette) -> {draw({speed, limit, still}, dt), resize()}; throws without WebGL 2. */
(function () {
  'use strict';
  const T = window.THREE, HAZE = 0x2b0b45;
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


  window.Scene3D = function (canvas, P) {
    const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    if (!gl.capabilities.isWebGL2) throw new Error('WebGL 2 is needed');
    gl.outputEncoding = T.sRGBEncoding; gl.autoClear = false; gl.setClearColor(new T.Color(P.bg), 1);
    let ratio = Math.min(devicePixelRatio || 1, 1.5);
    const city0 = new T.Scene(), blit = new T.Scene();
    const cam = new T.PerspectiveCamera(40, 1, 0.1, 300);
    city0.fog = new T.Fog(lin(HAZE), 14, 105);
    const cy = lin(P.cy), hot = lin(P.hot);
    const add = (sc, o, order = 0) => { o.renderOrder = order; o.frustumCulled = false; sc.add(o); return o; }, put = (o, order) => add(city0, o, order);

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
      signs.splice(0).forEach(s => s.pair.forEach(m => city0.remove(m)));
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
      c.fillStyle = P.acc; for (const x of [167, 338]) c.fillRect(x, 0, 6, 190);
      c.fillStyle = P.cy + '30'; for (const y of [0, 256]) c.fillRect(18, y, 476, 2);
    });
    lanes.wrapT = T.RepeatWrapping; lanes.repeat.set(1, 14); lanes.anisotropy = gl.capabilities.getMaxAnisotropy();
    const lane = flat(11.4, 140, new T.MeshBasicMaterial({ map: lanes, transparent: true, depthWrite: false, vertexColors: true }), -0.01, -62, 2);
    const lg = new T.PlaneGeometry(11.4, 140, 1, 140), alpha = [];                 // markings fade before they reach the readouts
    for (let i = 0; i < lg.attributes.position.count; i++) alpha.push(1, 1, 1, Math.max(0, Math.min(1, (57 + lg.attributes.position.getY(i)) / 6)));
    lg.setAttribute('color', new T.Float32BufferAttribute(alpha, 4)); lane.geometry = lg;
    // Road edge lights: cyan, turning pink as you reach the speed warning.
    const edge = new T.MeshBasicMaterial({ color: cy.clone() }), soft = tex(64, 4, c => { const g = c.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, '#fff0'); g.addColorStop(0.5, '#ffff'); g.addColorStop(1, '#fff0'); c.fillStyle = g; c.fillRect(0, 0, 64, 4); });
    const edgeGlow = lit(soft, 0.5); edgeGlow.color = edge.color;
    for (const x of [-5.5, 5.5]) { flat(0.1, 140, edge, 0, -62, 2).position.x = x; flat(2.2, 140, edgeGlow, 0.001, -62, 2).position.x = x; }
    flat(8, 30, lit(halo('#cfe6ff'), 0.3), 0.004, -17, 3);                             // headlights
    // Guide chevrons in your lane share the edge colour, so they warn about speed too.
    const chevrons = tex(128, 256, c => { c.strokeStyle = '#fff'; c.lineWidth = 15; c.lineJoin = 'miter'; for (const [y, a] of [[70, 0.9], [112, 0.45], [154, 0.18]]) { c.globalAlpha = a; c.beginPath(); c.moveTo(12, y + 44); c.lineTo(64, y); c.lineTo(116, y + 44); c.stroke(); } });
    chevrons.wrapT = T.RepeatWrapping; chevrons.repeat.set(1, 10); chevrons.anisotropy = 8;
    const guide = flat(1.7, 140, lit(chevrons, 0.55), 0.006, -62, 4), gg = new T.PlaneGeometry(1.7, 140, 1, 140); gg.setAttribute('color', lg.attributes.color); guide.geometry = gg; guide.material.vertexColors = true; guide.material.color = edge.color;
    // Neon gantries to pass under.
    const gantries = [P.hot, P.cy, P.acc, P.cy].map((c, i) => {
      const g = new T.Group(), m = new T.MeshBasicMaterial({ color: lin(c) }), dark = new T.MeshBasicMaterial({ color: lin(0x0d0818) });
      for (const k of [1, -1]) { const h = new T.Group(); h.scale.y = k; for (const x of [-6.5, 6.5]) { h.add(at(new T.Mesh(box(0.45, 6.6, 0.45), dark), x, 3.3, 0), at(new T.Mesh(box(0.1, 6.4, 0.1), m), x * 0.955, 3.2, 0.2)); } h.add(at(new T.Mesh(box(13.6, 0.5, 0.6), dark), 0, 6.7, 0), at(new T.Mesh(box(12.4, 0.12, 0.1), m), 0, 6.42, 0.28)); g.add(h); }
      g.slot = i * 40 + 22; return put(g, 0);
    });

    /* rain and light streaks: both stretch along the direction of travel */
    const lines = (n, color, opacity, make) => {
      const g = new T.BufferGeometry(), a = new T.Float32BufferAttribute(new Float32Array(n * 6), 3); a.usage = T.DynamicDrawUsage; g.setAttribute('position', a);
      const o = put(new T.LineSegments(g, new T.LineBasicMaterial({ color: lin(color), transparent: true, opacity, fog: false, depthWrite: false })), 12);
      return { o, a, p: Array.from({ length: n }, make) };
    };
    const rain = lines(300, 0xa9c9ff, 0.34, () => [rnd() * 20 - 10, rnd() * 8, rnd() * 26 - 20]);
    const dash = [P.cy, P.hot, 0xffffff].map(c => lines(34, c, 0, () => { const s = rnd() < 0.5 ? -1 : 1; return [s * (3.4 + rnd() * 4), 0.15 + rnd() * 5, rnd() * 90 - 80]; }));

    /* city image -> screen: radial motion blur towards the vanishing point, plus bloom */
    let rt = null;
    const post = new T.ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: { t: { value: null }, c: { value: new T.Vector2(0.5, 0.6) }, k: { value: 0 } },
      vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec2 v; uniform sampler2D t; uniform vec2 c; uniform float k;
        void main() {
          vec3 s = vec3(0.);
          for (int i = 0; i < 16; i++) s += texture2D(t, c + (v - c) * (1. - k * float(i) / 16.), k * 7.).rgb;
          vec3 g = texture2D(t, v, 3.5).rgb * .5 + texture2D(t, v, 5.).rgb * .6;
          gl_FragColor = vec4(s / 16. + max(g - .1, 0.) * .75, 1.);
        }`
    });
    add(blit, new T.Mesh(new T.PlaneGeometry(2, 2), post));

    const o = new T.Object3D(), vp = new T.Vector3();
    let far = 0, spd = 0, pitch = 0, yaw = 0, time = 0, idle = 0, wide = 40, zoom = 0, drag = null, slow = 0, seen = 0, lost = false;
    const loop = (z, len, near) => near - (((z - far) % len) + len) % len;

    const api = {
      resize() {
        const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
        gl.setPixelRatio(ratio); gl.setSize(w, h, false);
        if (rt) rt.dispose();
        rt = new T.WebGLMultisampleRenderTarget(Math.round(w * ratio), Math.round(h * ratio), { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, encoding: T.sRGBEncoding });
        post.uniforms.t.value = rt.texture;
        cam.aspect = w / h;
        wide = Math.min(64, 2 * Math.atan(0.8 / cam.aspect) * 180 / Math.PI);
      },
      draw(s, dt) {
        if (lost || !rt) return;
        dt = Math.min(dt, 0.1); if (!s.still) time += dt;
        const before = spd; spd += (s.speed / 3.6 - spd) * Math.min(1, dt * 2.5);
        const g = dt ? (spd - before) / dt : 0; pitch += (Math.max(-6, Math.min(4, g)) - pitch) * Math.min(1, dt * 4);
        if (!s.still) far += spd * dt;
        const k = s.still ? 0 : Math.min(1, spd / 42);                  // 0 parked, 1 at about 150 km/h

        lanes.offset.y = far / 10 % 1; chevrons.offset.y = far / 14 % 1;
        for (const g of gantries) g.position.z = loop(g.slot, LOOP, 8);
        for (const { m, slots } of city) { slots.forEach((q, i) => { o.position.set(q.x, 0, loop(q.z, LOOP, 16)); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; }
        for (const q of signs) for (const m of q.pair) m.position.z = loop(q.z, LOOP, 10);
        const over = Math.max(0, Math.min(1, (s.speed / s.limit - 0.8) / 0.2)); edge.color.copy(cy).lerp(hot, over); edgeGlow.opacity = 0.35 + 0.45 * k;

        rain.o.visible = !s.still;
        rain.p.forEach((p, i) => { p[1] -= 12 * dt; p[2] += spd * dt * 0.8; if (p[1] < 0) p[1] += 8; if (p[2] > 6) p[2] -= 26; rain.a.setXYZ(i * 2, p[0], p[1], p[2]); rain.a.setXYZ(i * 2 + 1, p[0], p[1] + 0.3, p[2] - spd * 0.022); });
        rain.a.needsUpdate = true;
        for (const d of dash) { const v = Math.max(0, k - 0.35) / 0.65; d.o.visible = v > 0; d.o.material.opacity = v * 0.75; if (v > 0) { d.p.forEach((p, i) => { p[2] += spd * dt * 1.5; if (p[2] > 8) p[2] -= 90; d.a.setXYZ(i * 2, p[0], p[1], p[2]); d.a.setXYZ(i * 2 + 1, p[0], p[1], p[2] - spd * 0.13 * v); }); d.a.needsUpdate = true; } }

        // Eye level: wider and shakier with speed, looks around while parked.
        idle = spd < 0.4 && !s.still ? idle + dt : 0;
        if (!drag) yaw += ((idle > 2.5 ? Math.sin((idle - 2.5) * 0.25) * 0.4 : 0) - yaw) * Math.min(1, dt * 1.4);
        zoom += (k * 15 + Math.max(0, pitch) * 1.3 - zoom) * Math.min(1, dt * 2);
        const sh = 0.012 * k * k, y = 1.25 + Math.sin(far * 0.9) * 0.006 * Math.min(1, spd / 8) + Math.sin(time * 43) * sh, dip = pitch * 0.02;
        cam.position.set(Math.sin(time * 31) * sh, y, 0); cam.lookAt(Math.sin(-yaw) * 10, y - 0.75 + dip, -Math.cos(yaw) * 10);
        cam.fov = wide + zoom; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
        vp.set(0, 1.25, -200).project(cam); post.uniforms.c.value.set(vp.z < 1 ? vp.x / 2 + 0.5 : 0.5, vp.z < 1 ? vp.y / 2 + 0.5 : 0.6);
        post.uniforms.k.value = 0.26 * k * k * Math.max(0, Math.cos(yaw)) ** 6;

        gl.setRenderTarget(rt); gl.clear(); gl.render(city0, cam);
        gl.setRenderTarget(null); gl.clear(); gl.render(blit, cam);

        // Slower tablets get fewer pixels rather than fewer frames.
        if (++seen > 40) { slow += ((dt > 0.03 ? 1 : 0) - slow) * 0.03; if (slow > 0.6 && ratio > 0.6) { ratio = Math.max(0.6, ratio * 0.75); slow = 0; seen = 0; api.resize(); } }
      }
    };
    canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, yaw }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => { if (drag) yaw = Math.max(-3.1, Math.min(3.1, drag.yaw - (e.clientX - drag.x) / 160)); });
    for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { drag = null; });
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; canvas.dispatchEvent(new Event('scenelost')); });
    return api;
  };
})();
