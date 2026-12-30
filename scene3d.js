/* 3D drive view: a detailed car in a rainy neon city that reacts to speed.
   Three passes: city (motion-blurred with speed), rev counter hologram, then the car, always sharp.
   Scene3D(canvas, palette) -> {draw(state, dt), resize(), paint(hex)}; throws without WebGL 2. */
(function () {
  'use strict';
  const T = window.THREE, ARC = 41 * Math.PI / 180, R = 15, CZ = 2, BASE = 0.55, BARS = 74, HAZE = 0x2b0b45, WHEEL = 0.38;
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


  // City lights mirrored in paint and glass: each reflected ray is traced to a row of lamps overhead
  // and to lit signs on both sides, all moving with the road.
  const FLOW = `
    uniform float uFar; uniform float uTint; uniform vec3 uA; uniform vec3 uB; uniform vec3 uC;
    vec3 cityLight(vec3 p, vec3 r) {
      vec3 c = vec3(0.);
      if (r.y > .04) {
        float t = (7. - p.y) / r.y; vec3 h = p + r * t; float z = abs(mod(h.z - uFar, 13.) - 6.5);
        c += vec3(1., .93, 1.) * 1.5 * smoothstep(1.5, .15, z) * smoothstep(3.6, 2., abs(h.x)) * exp(-t * .045);
      }
      if (abs(r.x) > .03) {
        float s = sign(r.x), t = (8.4 * s - p.x) / r.x; vec3 h = p + r * t; float u = (h.z - uFar) / 5.5, k = floor(u), f = u - k;
        float n = fract(sin(k * 12.9898 + s * 4.1) * 43758.5453), m = fract(n * 7.31);
        vec3 col = n < .36 ? uA : n < .74 ? uB : uC;
        c += col * step(.25, m) * smoothstep(0., .07, f) * smoothstep(.62, .5, f) * smoothstep(.6, 1.6, h.y) * smoothstep(6.5, 4.6, h.y) * exp(-t * .05) * 1.3;
      }
      return c;
    }`;

  window.Scene3D = function (canvas, P) {
    const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    if (!gl.capabilities.isWebGL2) throw new Error('WebGL 2 is needed');
    gl.outputEncoding = T.sRGBEncoding; gl.autoClear = false; gl.setClearColor(new T.Color(P.bg), 1);
    let ratio = Math.min(devicePixelRatio || 1, 1.5);
    const city0 = new T.Scene(), holo = new T.Scene(), stage = new T.Scene(), blit = new T.Scene();
    const cam = new T.PerspectiveCamera(40, 1, 0.1, 300), fixed = new T.PerspectiveCamera(40, 1, 0.1, 100);
    city0.fog = new T.Fog(lin(HAZE), 14, 105);
    const ink = lin(P.ink), acc = lin(P.acc), cy = lin(P.cy), hot = lin(P.hot), off = lin(P.off), hotOff = hot.clone().lerp(lin(P.bg), 0.78);
    const add = (sc, o, order = 0) => { o.renderOrder = order; o.frustumCulled = false; sc.add(o); return o; }, put = (o, order) => add(city0, o, order);

    // Soft light boxes, rendered once, for the still part of the reflections.
    const studio = new T.Scene(), glow = (x, y, z, w, h, d, c, i) => studio.add(at(new T.Mesh(box(w, h, d), new T.MeshBasicMaterial({ color: lin(c).multiplyScalar(i) })), x, y, z));
    studio.background = lin(0x0c0816);
    glow(0, 9, -3, 1.6, 0.2, 9, 0xd8d0ff, 5); glow(-10, 2.2, 1, 0.2, 0.7, 14, P.hot, 5); glow(10, 2.2, 1, 0.2, 0.7, 14, P.cy, 5); glow(0, 5.5, 11, 7, 0.35, 0.2, 0xe8e2ff, 5); glow(0, -4, 0, 30, 0.2, 30, 0x030206, 1);
    const pm = new T.PMREMGenerator(gl); stage.environment = city0.environment = pm.fromScene(studio, 0.01).texture; pm.dispose();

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
    for (let i = 0; i < lg.attributes.position.count; i++) alpha.push(1, 1, 1, Math.max(0, Math.min(1, (62.5 + lg.attributes.position.getY(i)) / 5)));
    lg.setAttribute('color', new T.Float32BufferAttribute(alpha, 4)); lane.geometry = lg;
    // Road edge lights: cyan, turning pink as you reach the speed warning.
    const edge = new T.MeshBasicMaterial({ color: cy.clone() }), soft = tex(64, 4, c => { const g = c.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, '#fff0'); g.addColorStop(0.5, '#ffff'); g.addColorStop(1, '#fff0'); c.fillStyle = g; c.fillRect(0, 0, 64, 4); });
    const edgeGlow = lit(soft, 0.5); edgeGlow.color = edge.color;
    for (const x of [-5.5, 5.5]) { flat(0.1, 140, edge, 0, -62, 2).position.x = x; flat(2.2, 140, edgeGlow, 0.001, -62, 2).position.x = x; }
    const under = flat(4.4, 6.6, lit(halo(P.cy), 0.6), 0.004, -0.2, 3), redPool = flat(3.6, 3.2, lit(halo(P.hot), 0.6), 0.006, 3.1, 3);
    flat(2.7, 5.2, new T.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, map: tex(128, 128, c => { const g = c.createRadialGradient(64, 64, 20, 64, 64, 64); g.addColorStop(0, 'rgba(0,0,0,.95)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }) }), 0.008, -0.2, 4);

    /* rain and light streaks: both stretch along the direction of travel */
    const lines = (n, color, opacity, make) => {
      const g = new T.BufferGeometry(), a = new T.Float32BufferAttribute(new Float32Array(n * 6), 3); a.usage = T.DynamicDrawUsage; g.setAttribute('position', a);
      const o = put(new T.LineSegments(g, new T.LineBasicMaterial({ color: lin(color), transparent: true, opacity, fog: false, depthWrite: false })), 12);
      return { o, a, p: Array.from({ length: n }, make) };
    };
    const rain = lines(300, 0xa9c9ff, 0.34, () => [rnd() * 20 - 10, rnd() * 8, rnd() * 26 - 20]);
    const dash = [P.cy, P.hot, 0xffffff].map(c => lines(34, c, 0, () => { const s = rnd() < 0.5 ? -1 : 1; return [s * (3.4 + rnd() * 4), 0.15 + rnd() * 5, rnd() * 90 - 80]; }));

    /* rev counter hologram, seen by a camera of its own so it never moves */
    const bg = box(1, 1, 1), col = []; for (const f of [0.5, 0.5, 1, 0.35, 1, 0.5]) for (let i = 0; i < 4; i++) col.push(f, f, f);
    bg.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    const bars = add(holo, new T.InstancedMesh(bg, new T.MeshBasicMaterial({ vertexColors: true }), BARS)), c1 = new T.Color(), c2 = new T.Color();
    const hand = add(holo, new T.Mesh(box(0.1, 1, 0.5), new T.MeshBasicMaterial({ color: ink })), 1);
    const flare = add(holo, new T.Mesh(new T.PlaneGeometry(2.6, 6), lit(halo(P.acc), 0.55)), 2);
    const digits = new T.Group(); holo.add(digits);

    /* car */
    const flow = { uFar: { value: 0 }, uA: { value: hot }, uB: { value: cy }, uC: { value: acc } };
    const shiny = (o, tint) => {
      const m = new T.MeshPhysicalMaterial({ side: T.DoubleSide, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 0.34, ...o });
      m.onBeforeCompile = s => {
        Object.assign(s.uniforms, flow, { uTint: { value: tint } });
        s.fragmentShader = s.fragmentShader.replace('void main() {', FLOW + '\nvoid main() {').replace('#include <tonemapping_fragment>', `
          { vec3 wp = cameraPosition + inverseTransformDirection(-vViewPosition, viewMatrix) * length(vViewPosition);
            vec3 wn = inverseTransformDirection(normal, viewMatrix), wv = normalize(wp - cameraPosition), wr = reflect(wv, wn);
            float fr = .07 + .93 * pow(1. - clamp(dot(-wv, wn), 0., 1.), 4.);
            gl_FragColor.rgb += cityLight(wp, wr) * (vec3(fr) + diffuse * uTint); }
          #include <tonemapping_fragment>`);
      };
      m.customProgramCacheKey = () => 'flow'; return m;
    };
    const std = (color, metalness, roughness) => new T.MeshStandardMaterial({ color: lin(color), metalness, roughness, side: T.DoubleSide });
    const mats = {
      paint: shiny({ metalness: 0.55, roughness: 0.42 }, 0.5), trim: shiny({ color: lin(0x0b0b10), metalness: 0.4, roughness: 0.4 }, 0.2), glass: shiny({ color: lin(0x040408), metalness: 0, roughness: 0.04, envMapIntensity: 0.3 }, 0),
      black: std(0x0a0a0e, 0.2, 0.55), chrome: std(0xc8ccd6, 1, 0.16), rim: std(0x1b1b22, 0.85, 0.32), disc: std(0x8a8d96, 1, 0.42), caliper: std(P.acc, 0.1, 0.4), tire: std(0x0b0b0d, 0, 0.85),
      brake: new T.MeshBasicMaterial({ color: hot.clone(), side: T.DoubleSide }), signal: new T.MeshBasicMaterial({ color: lin(0x5a2a00), side: T.DoubleSide }), head: new T.MeshBasicMaterial({ color: lin(0xdff4ff), side: T.DoubleSide })
    };
    const ghostMat = {}; for (const k in mats) ghostMat[k] = /brake|head|signal/.test(k) ? mats[k] : new T.MeshStandardMaterial({ color: mats[k].color, metalness: mats[k].metalness, roughness: 0.5, side: T.DoubleSide, fog: false });
    const car = new T.Group(), body = new T.Group(), wheels = [], ghost = new T.Group(); car.add(body); stage.add(car); city0.add(ghost); ghost.scale.y = -1;
    const spinTex = tex(128, 128, c => { const g = c.createRadialGradient(64, 64, 6, 64, 64, 63); g.addColorStop(0, '#15151b'); g.addColorStop(0.5, '#33333d'); g.addColorStop(0.8, '#101015'); g.addColorStop(0.93, '#5a5a66'); g.addColorStop(1, '#0000'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
    const spinMat = new T.MeshBasicMaterial({ map: spinTex, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide });
    fetch('car.bin').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(buf => {
      const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o0 = 4 + n, hubs = {};
      for (const p of head.parts) {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.BufferAttribute(new Int16Array(buf, o0 + p.pos, p.verts * 4), 4, true));
        g.setAttribute('normal', new T.BufferAttribute(new Int8Array(buf, o0 + p.nor, p.verts * 4), 4, true));
        g.setIndex(new T.BufferAttribute(new (p.big ? Uint32Array : Uint16Array)(buf, o0 + p.idx, p.count), 1));
        const m = new T.Mesh(g, mats[p.mat]); m.scale.setScalar(head.scale); m.frustumCulled = false;
        if (p.spin === 'body') body.add(m);
        else {
          if (!hubs[p.spin]) {
            const hub = hubs[p.spin] = at(new T.Group(), ...p.pivot), axle = new T.Group(); hub.add(axle); hub.axle = axle; wheels.push(axle); car.add(hub);
            const d = new T.Mesh(new T.CircleGeometry(0.31, 40), spinMat); d.rotation.y = Math.PI / 2; d.position.x = Math.sign(p.pivot[0]) * 0.142; hub.add(d);
          }
          hubs[p.spin].axle.add(m);
        }
        const q = new T.Mesh(g, ghostMat[p.mat]); q.scale.setScalar(head.scale); q.position.set(...p.pivot); q.frustumCulled = false; ghost.add(q);
      }
    }).catch(() => canvas.dispatchEvent(new Event('scenelost')));
    const tail = [[-0.55, 1.3], [0, 2.4], [0.55, 1.3]].map(([x, w]) => { const m = new T.Mesh(new T.PlaneGeometry(w, x ? 0.7 : 0.45), lit(halo(P.hot), 0.6)); m.renderOrder = 11; body.add(at(m, x, 0.99, 2.02)); return m; });

    stage.add(at(new T.DirectionalLight(0xfff4ea, 0.45), -3, 7, 5));
    // Street lights passing over the car.
    const lamps = [P.hot, P.cy, 0xffffff, P.acc].map((c, i) => { const l = new T.PointLight(lin(c), 0.9, 13, 1.8); l.slot = i * 11; l.side = i % 2 ? 1 : -1; stage.add(l); return l; });

    /* city image -> screen: radial motion blur towards the vanishing point, plus bloom */
    let rt = null;
    const post = new T.ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: { t: { value: null }, c: { value: new T.Vector2(0.5, 0.6) }, k: { value: 0 } },
      vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec2 v; uniform sampler2D t; uniform vec2 c; uniform float k;
        void main() {
          float j = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))); vec3 s = vec3(0.);
          for (int i = 0; i < 14; i++) s += texture2D(t, c + (v - c) * (1. - k * (float(i) + j * .4) / 14.)).rgb;
          vec3 g = texture2D(t, v, 3.5).rgb * .5 + texture2D(t, v, 5.).rgb * .6;
          gl_FragColor = vec4(s / 14. + max(g - .1, 0.) * .75, 1.);
        }`
    });
    add(blit, new T.Mesh(new T.PlaneGeometry(2, 2), post));

    const o = new T.Object3D(), vp = new T.Vector3();
    let max = 0, red = 0, far = 0, spd = 0, pitch = 0, yaw = 0, time = 0, idle = 0, tall = 1, wide = 40, zoom = 0, drag = null, slow = 0, seen = 0, lost = false;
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

    const loop = (z, len, near) => near - (((z - far) % len) + len) % len;

    const api = {
      paint(hex) { mats.paint.color.copy(lin(hex)); ghostMat.paint.color.copy(mats.paint.color); },
      resize() {
        const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
        gl.setPixelRatio(ratio); gl.setSize(w, h, false);
        if (rt) rt.dispose();
        rt = new T.WebGLMultisampleRenderTarget(Math.round(w * ratio), Math.round(h * ratio), { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, encoding: T.sRGBEncoding });
        post.uniforms.t.value = rt.texture;
        cam.aspect = fixed.aspect = w / h; tall = Math.min(1, (1.9 / cam.aspect) ** 1.6); max = 0;
        fixed.fov = wide = Math.min(62, 2 * Math.atan(0.675 / cam.aspect) * 180 / Math.PI); fixed.position.set(0, 1.95, 6.4); fixed.lookAt(0, 0.87, 0); fixed.updateProjectionMatrix();
      },
      draw(s, dt) {
        if (lost || !rt) return;
        dt = Math.min(dt, 0.1); if (!s.still) time += dt;
        if (s.max !== max || s.red !== red) { max = s.max; red = s.red; dial(); }
        const before = spd; spd += (s.speed / 3.6 - spd) * Math.min(1, dt * 2.5);
        const g = dt ? (spd - before) / dt : 0; pitch += (Math.max(-6, Math.min(4, g)) - pitch) * Math.min(1, dt * 4);
        if (!s.still) far += spd * dt;
        const k = s.still ? 0 : Math.min(1, spd / 42);                  // 0 parked, 1 at about 150 km/h

        lanes.offset.y = far / 10 % 1;
        for (const { m, slots } of city) { slots.forEach((q, i) => { o.position.set(q.x, 0, loop(q.z, LOOP, 16)); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; }
        for (const q of signs) for (const m of q.pair) m.position.z = loop(q.z, LOOP, 10);
        const over = Math.max(0, Math.min(1, (s.speed / s.limit - 0.8) / 0.2)); edge.color.copy(cy).lerp(hot, over); edgeGlow.opacity = 0.35 + 0.45 * k;

        rain.o.visible = !s.still;
        rain.p.forEach((p, i) => { p[1] -= 12 * dt; p[2] += spd * dt * 0.8; if (p[1] < 0) p[1] += 8; if (p[2] > 6) p[2] -= 26; rain.a.setXYZ(i * 2, p[0], p[1], p[2]); rain.a.setXYZ(i * 2 + 1, p[0], p[1] + 0.3, p[2] - spd * 0.022); });
        rain.a.needsUpdate = true;
        for (const d of dash) { const v = Math.max(0, k - 0.35) / 0.65; d.o.visible = v > 0; d.o.material.opacity = v * 0.75; if (v > 0) { d.p.forEach((p, i) => { p[2] += spd * dt * 1.5; if (p[2] > 8) p[2] -= 90; d.a.setXYZ(i * 2, p[0], p[1], p[2]); d.a.setXYZ(i * 2 + 1, p[0], p[1], p[2] - spd * 0.13 * v); }); d.a.needsUpdate = true; } }

        flow.uFar.value = far;
        for (const l of lamps) { l.position.set(l.side * 4.2, 3.6, loop(l.slot, 44, 14)); }
        for (const w of wheels) w.rotation.x = -far / WHEEL % (Math.PI * 2);
        spinMat.opacity = s.still ? 0 : Math.max(0, Math.min(0.88, (spd - 5) / 12));
        body.rotation.x = -pitch * 0.0065; body.position.y = -0.012 * k + (s.still ? 0 : Math.sin(far * 1.7) * 0.004 * k);
        const brake = pitch < -0.9; mats.brake.color.setRGB(brake ? 1.6 : 0.95, brake ? 0.16 : 0.02, brake ? 0.14 : 0.03);
        for (const m of tail) m.material.opacity = brake ? 0.85 : 0.15; redPool.material.opacity = brake ? 0.32 : 0.08; under.material.opacity = 0.35 + 0.45 * k;

        const f = Math.max(0, Math.min(1, s.rpm / max)), run = s.rpm > 0;
        for (let i = 0; i < BARS; i++) {
          const b = i / (BARS - 1), isHot = b * max >= red - 1, on = run ? Math.max(0, Math.min(1, (f - b) * BARS + 0.5)) : 0;
          c2.copy(isHot ? hot : cy); if (!isHot) c2.lerp(acc, Math.min(1, b / (red / max) * 1.5));
          bars.setColorAt(i, c1.copy(isHot ? hotOff : off).lerp(c2, on));
        }
        bars.instanceColor.needsUpdate = true;
        const h = rise(f) + 0.3; place(hand, f, R - 0.15, BASE + h / 2 - 0.12); hand.scale.y = h; place(flare, f, R - 0.6, BASE + h / 2); flare.visible = run;

        // Camera: closer, lower, wider and shakier with speed; circles the car while parked.
        idle = spd < 0.4 && !s.still ? idle + dt : 0;
        if (!drag) yaw += ((idle > 2.5 ? Math.sin((idle - 2.5) * 0.22) * 2.3 : 0) - yaw) * Math.min(1, dt * 1.4);
        zoom += (k * 15 + Math.max(0, pitch) * 1.3 - zoom) * Math.min(1, dt * 2);
        const d = 6.2 - 1.15 * k, sh = 0.014 * k * k;
        cam.position.set(Math.sin(yaw) * d + Math.sin(time * 31) * sh, 1.85 - 0.3 * k + Math.sin(time * 43) * sh, Math.cos(yaw) * d); cam.lookAt(0, 0.8 - 0.06 * k, 0);
        cam.fov = wide + zoom; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
        vp.set(0, 1.4, -200).project(cam); post.uniforms.c.value.set(vp.z < 1 ? vp.x / 2 + 0.5 : 0.5, vp.z < 1 ? vp.y / 2 + 0.5 : 0.6);
        post.uniforms.k.value = 0.26 * k * k * Math.max(0, Math.cos(yaw)) ** 6;

        gl.setRenderTarget(rt); gl.clear(); gl.render(city0, cam);
        gl.setRenderTarget(null); gl.clear(); gl.render(blit, cam);
        gl.clearDepth(); gl.render(holo, fixed);
        gl.clearDepth(); gl.render(stage, cam);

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
