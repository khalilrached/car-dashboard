/* 3D map drive view: a neon city from OpenStreetMap data that follows the car.
   Place()            position source: real GPS, or a sample route in Tunis for the demo. Smooths and dead-reckons between fixes.
   MapView(el, P, on) -> {draw(place, speed, dt), resize(), recentre(), free, screen(), road(), stop()} */
(function () {
  'use strict';
  const RAD = Math.PI / 180, M = 111320, wrap = d => ((d + 540) % 360 + 360) % 360 - 180;
  const metres = (a, b) => [(b[0] - a[0]) * M * Math.cos(a[1] * RAD), (b[1] - a[1]) * M];
  const move = (p, x, y) => [p[0] + x / (M * Math.cos(p[1] * RAD)), p[1] + y / M];
  // Sample route, (c) OpenStreetMap contributors: first point, then steps, in 1e-5 degrees.
  const RAW = [1018129,3680088,-7,0,-6,31,-8,55,-6,47,-10,61,-6,38,-7,48,-6,49,-1,2,-3,21,-9,54,-5,43,-1,12,6,10,3,12,23,38,4,4,4,3,19,3,28,3,29,3,-30,99,-4,19,-1,9,0,11,3,38,-2,3,-6,7,-3,3,-6,6,-9,7,-3,3,-2,3,0,2,-1,1,0,3,-11,62,-1,2,-5,32,-1,4,-3,17,-5,34,-3,37,-3,19,-7,48,-2,12,-4,29,-9,54,-7,43,-7,42,-1,8,-8,51,-11,65,-8,60,-5,33,-4,34,79,8,74,8,45,4,18,2,64,7,42,4,26,3,3,0,5,1,10,0,8,0,9,0,7,1,-1,7,-4,27,-17,104,-6,36,-3,8,-4,10,-9,20,-18,30,-10,14,-2,3,4,1,3,2,8,6,27,13,55,31,36,20,8,4,3,1,21,11,34,20,14,7,26,15,20,11,28,14,26,14,42,24,45,24,54,27,76,34,43,19,33,14,70,28,38,16,50,22,52,22,29,8,6,2,6,0,7,0,7,0,3,-1,4,-1,3,0,4,1,3,2,3,2,1,3,1,3,6,4,2,1,7,5,7,4,2,1,8,4,61,28,177,81,94,40,106,42,44,17,39,14,18,3,21,2,23,0,24,-2,24,-4,33,-6,28,-5,23,-2,36,-2,33,0,7,1,41,3,27,5,24,6,36,17,34,19,38,29,17,20,17,21,49,79,33,42,14,18,5,4,21,19,19,15,16,8,30,16,68,32,35,16,45,20,127,58,131,60,121,53,124,53,57,26,28,12,240,105,114,52,73,29,112,40,405,118,140,42,210,62,121,36,182,53,106,31,155,44,125,37,67,18,126,36,258,76,49,16,38,11,-3,15,-4,17,-20,-6,-20,-6,13,-13,-149,-42,-63,-17,-87,-24,-131,-40,-22,-7,-75,-23,-53,-14,-72,-21,-60,-18,-75,-22,-58,-16,-54,-15,-14,33,-1,2,4,15,6,27,-42,8,-11,2,10,40,0,2,-1,1,-2,1,-17,3,-23,4,-12,-43,23,-4,22,-4,11,-2,42,-8,-6,-27,-4,-15,1,-2,14,-33,-54,-16,-139,-42,-152,-44,-117,-34,-258,-76,-352,-105,-75,-24,-47,-20,-15,-7,-42,-18,-54,-25,-103,-45,-98,-36,-111,-56,-46,-20,-88,-38,-50,-24,-82,-35,-116,-51,-105,-47,-176,-80,-139,-64,-26,-8,-29,-13,-19,-5,-34,-8,-23,-5,-21,-2,-14,0,-18,0,-15,2,-12,3,-14,5,-7,4,-7,4,-12,10,-11,13,-8,14,-2,12,-1,12,-3,38,-6,12,16,218,6,59,2,31,6,91,12,169,5,65,4,72,5,93,7,26,6,24,7,16,5,8,15,17,10,9,11,6,15,9,16,6,46,12,12,2,8,1,4,6,8,10,0,6,-2,4,-3,5,-8,3,-9,3,-36,18,-32,16,-37,18,-70,30,-25,12,-12,7,-13,11,-12,12,-8,10,-8,22,-3,10,-6,18,-6,10,-11,5,-14,8,-8,7,-9,9,-7,9,-50,81,-5,9,-2,6,-4,13,1,10,-3,9,-9,8,-11,4,-9,1,-10,-2,-9,-4,-6,-5,-4,-8,-1,-10,4,-10,-17,-6,-95,-44,-71,-30,-11,17,-12,19,-4,6,-19,31,-43,70,-1,2,1,2,13,5,1,1,108,41,26,10,6,2,12,4,11,5,10,5,4,2,7,3,62,-98,4,-7,3,-6,1,-6,1,-8,-1,-10,4,-10,9,-7,11,-4,8,-1,11,-10,4,-4,5,-6,2,-3,53,-83,18,-31,-2,-5,7,-14,6,-7,9,-10,26,-19,26,-21,21,-17,14,-16,5,-5,10,-11,7,-9,6,-12,7,-12,4,-14,3,-13,-1,-30,7,-27,-3,-65,-5,-67,-2,-52,-2,-35,-3,-42,0,-10,-4,-48,-6,-90,-4,-68,-4,-55,-4,-62,-1,-19,-5,-42,-3,-44,-5,-84,-9,-133,-5,-21,-6,-26,-6,-21,-4,-12,-6,-12,-5,-10,-14,-17,-13,-13,-23,-18,-27,-16,-13,-10,-15,-9,-27,-18,-18,-16,-18,-17,-20,-26,-30,-25,-14,-14,-32,-26,-27,-23,-15,-10,-15,-9,-17,-8,-5,-3,-49,-21,-85,-34,-23,-12,-155,-70,-80,-38,-80,-34,-21,-9,-1,0,-4,-1,-3,-2,-2,-2,-15,-5,-18,-7,-5,-3,-5,-3,-4,-4,-4,-4,-52,-22,-50,-22,-38,-16,-70,-28,-33,-14,-43,-19,-76,-34,-54,-27,-45,-24,-42,-24,-26,-14,-28,-14,-20,-11,-26,-15,-14,-7,-34,-20,-21,-11,-3,-1,-8,-4,-36,-20,-55,-31,-27,-13,-8,-6,-3,-2,-4,-1,-6,-4,10,-16,18,-29,11,-28,4,-12,3,-12,26,-152,1,-7,2,-10,13,-77,15,-92,1,-6,1,-4,0,-7,9,-53,2,-12,4,-25,1,-6,0,-3,29,-170,8,-48,22,-128,5,-35,1,-5,2,-13,25,-148,7,-39,3,-17,1,-10,26,-157,43,-266,7,-48,5,-31,4,-28,1,-10,0,-10,0,-3,0,-3,-4,-6,-1,-3,-18,-33,-2,-5,-3,-5,-2,-6,-3,-5,-10,-3,-6,-2,-8,-1,-46,-4,-61,-6,-49,-5,-14,-1,-86,-9,-57,-6,-14,-2,-13,-1,-75,-7,-11,-2,-3,15,-7,43,-6,44,7,0], ROUTE = [[RAW[0], RAW[1]]];
  for (let i = 2; i < RAW.length; i += 2) { const q = ROUTE[ROUTE.length - 1]; ROUTE.push([q[0] + RAW[i], q[1] + RAW[i + 1]]); }
  for (const p of ROUTE) { p[0] /= 1e5; p[1] /= 1e5; }

  window.Place = function () {
    const me = { at: null, heading: 0, source: '', accuracy: null, speed: null, error: '' };
    let watch = null, fix = null, target = null, aim = 0, leg = 0, along = 0, demo = false;
    const turn = (h, k) => { me.heading = (me.heading + wrap(h - me.heading) * k + 360) % 360; };
    // Exposed for tests: takes a GeolocationPosition.
    me.take = g => {
      const c = g.coords, p = [c.longitude, c.latitude], t = performance.now();
      if (c.accuracy > 150 && fix && t - fix.t < 10000) return;
      const d = fix ? metres(fix.p, p) : [0, 0], far = Math.hypot(...d), v = c.speed ?? (fix ? far / Math.max(0.2, (t - fix.t) / 1000) : 0);
      if (v > 1.4) { if (c.heading != null && !isNaN(c.heading)) aim = c.heading; else if (far > Math.max(5, c.accuracy / 3)) aim = Math.atan2(d[0], d[1]) / RAD; }
      const first = !fix; fix = { p, t, v }; target = p; me.accuracy = c.accuracy; me.speed = v; me.error = '';
      if (first || me.source !== 'gps') { me.at = p; me.heading = aim; } me.source = 'gps';
    };
    me.start = () => {
      if (watch != null) return; if (!navigator.geolocation) { me.error = 'This device has no GPS'; return; }
      me.error = 'Finding GPS'; watch = navigator.geolocation.watchPosition(me.take, e => {
        if (e.code === 1) { me.error = 'Location is blocked. Allow it for this page.'; navigator.geolocation.clearWatch(watch); watch = null; } else if (!me.fresh()) me.error = 'Finding GPS';
      }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
    };
    me.stop = () => { if (watch != null) navigator.geolocation.clearWatch(watch); watch = null; fix = target = null; me.error = ''; if (me.source === 'gps') { me.source = ''; me.at = null; } };
    me.on = () => watch != null;
    me.fresh = () => !!fix && performance.now() - fix.t < 15000;
    me.demo = on => { demo = on; };
    me.step = (speed, dt) => {                                       // speed in m/s, null when the car has not said
      dt = Math.min(dt, 0.25);
      if (watch != null) {
        if (!fix) { if (me.source === 'demo') { me.source = ''; me.at = null; } return; }
        // Keep rolling along the last heading between fixes, but only while the GPS agrees the car moves.
        const age = (performance.now() - fix.t) / 1000, v = fix.v < 0.7 || age > 4 ? 0 : speed ?? fix.v, a = aim * RAD;
        target = move(target, Math.sin(a) * v * dt, Math.cos(a) * v * dt); me.at = move(me.at, Math.sin(a) * v * dt, Math.cos(a) * v * dt);
        const e = metres(me.at, target), k = Math.hypot(...e) > 120 ? 1 : 1 - Math.exp(-dt * 1.8);
        me.at = move(me.at, e[0] * k, e[1] * k); turn(aim, 1 - Math.exp(-dt * 2.5)); return;
      }
      if (!demo) { me.source = ''; me.at = null; return; }
      if (me.source !== 'demo') { me.source = 'demo'; me.at = null; }
      along += (speed || 0) * dt;
      for (let n = 0; n < ROUTE.length; n++) { const d = Math.hypot(...metres(ROUTE[leg], ROUTE[(leg + 1) % ROUTE.length])); if (along < d) break; along -= d; leg = (leg + 1) % ROUTE.length; }
      const a = ROUTE[leg], b = ROUTE[(leg + 1) % ROUTE.length], d = metres(a, b), l = Math.hypot(...d) || 1, was = me.at;
      me.at = move(a, d[0] * along / l, d[1] * along / l);
      // Look a little way ahead so bends are taken smoothly.
      let i = leg, left = 22 + along, q = b; for (;;) { const s = Math.hypot(...metres(ROUTE[i], ROUTE[(i + 1) % ROUTE.length])); if (left < s || s === 0 && i === leg) { const r = metres(ROUTE[i], ROUTE[(i + 1) % ROUTE.length]); q = move(ROUTE[i], r[0] * left / (s || 1), r[1] * left / (s || 1)); break; } left -= s; i = (i + 1) % ROUTE.length; }
      const h = metres(me.at, q); turn(Math.atan2(h[0], h[1]) / RAD, was ? 1 - Math.exp(-dt * 3) : 1);
    };
    return me;
  };

  const road = (classes, extra = []) => ['all', ['match', ['get', 'class'], classes, true, false], ...extra];
  const BIG = ['motorway', 'trunk'], MID = ['primary', 'secondary', 'tertiary'], SMALL = ['minor', 'service', 'residential', 'unclassified'];
  const w = (a, b, c) => ['interpolate', ['exponential', 1.7], ['zoom'], 11, a, 15, b, 18.5, c];
  function style(P) {
    const line = (id, classes, color, width, more = {}) => ({ id, type: 'line', source: 'osm', 'source-layer': 'transportation', filter: road(classes, [['!=', ['get', 'brunnel'], 'tunnel']]), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': width, ...more } });
    const text = (id, layer, more) => ({ id, type: 'symbol', source: 'osm', 'source-layer': layer, ...more, layout: { 'text-field': ['coalesce', ['get', 'name:latin'], ['get', 'name']], 'text-font': ['Noto Sans Bold'], 'text-size': 14, ...more.layout }, paint: { 'text-color': P.ink, 'text-halo-color': P.bg, 'text-halo-width': 1.6, ...more.paint } });
    return {
      version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
      sources: { osm: { type: 'vector', url: 'https://tiles.openfreemap.org/planet', attribution: '' } },
      sky: { 'sky-color': '#12092a', 'horizon-color': '#8a1a63', 'fog-color': '#2b0b45', 'sky-horizon-blend': 0.7, 'horizon-fog-blend': 0.7, 'fog-ground-blend': 0.55, 'atmosphere-blend': 0 },
      light: { anchor: 'viewport', color: '#d9c8ff', intensity: 0.45, position: [1.3, 200, 40] },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#0e0920' } },
        { id: 'green', type: 'fill', source: 'osm', 'source-layer': 'landcover', filter: ['match', ['get', 'class'], ['wood', 'grass'], true, false], paint: { 'fill-color': '#0d2a26', 'fill-opacity': 0.8 } },
        { id: 'park', type: 'fill', source: 'osm', 'source-layer': 'park', paint: { 'fill-color': '#0d2f2a', 'fill-opacity': 0.7 } },
        { id: 'water', type: 'fill', source: 'osm', 'source-layer': 'water', paint: { 'fill-color': '#073049', 'fill-outline-color': P.cy } },
        { id: 'shore', type: 'line', source: 'osm', 'source-layer': 'water', paint: { 'line-color': P.cy, 'line-width': 1.5, 'line-opacity': 0.7, 'line-blur': 1 } },
        { id: 'river', type: 'line', source: 'osm', 'source-layer': 'waterway', paint: { 'line-color': '#0d5674', 'line-width': 2 } },
        { ...line('rail', ['rail', 'transit'], '#6c5a9c', 1.5, { 'line-dasharray': [3, 2] }) },
        line('path', ['path', 'pedestrian', 'track'], '#3a2f5e', w(0.3, 1, 4)),
        line('small-c', SMALL, '#4a3a86', w(0.6, 4.5, 34)), line('small', SMALL, '#1b1436', w(0.3, 3, 28)),
        line('mid-g', MID, P.cy, w(3, 13, 74), { 'line-blur': w(2, 9, 26), 'line-opacity': 0.3 }), line('mid-c', MID, P.cy, w(1.4, 7.5, 50)), line('mid', MID, '#15203c', w(0.6, 5.2, 44)),
        line('big-g', BIG, P.hot, w(5, 18, 100), { 'line-blur': w(3, 12, 34), 'line-opacity': 0.35 }), line('big-c', BIG, P.hot, w(2.2, 10, 66)), line('big', BIG, '#2a1236', w(1.2, 7, 58)),
        { id: 'dash', type: 'line', source: 'osm', 'source-layer': 'transportation', minzoom: 15.5, filter: road([...BIG, ...MID]), paint: { 'line-color': P.acc, 'line-width': w(0, 0.6, 2.4), 'line-dasharray': [7, 8], 'line-opacity': 0.8 } },
        { id: 'named', type: 'line', source: 'osm', 'source-layer': 'transportation_name', paint: { 'line-width': 20, 'line-opacity': 0 } },
        { id: 'towers', type: 'fill-extrusion', source: 'osm', 'source-layer': 'building', minzoom: 13, filter: ['!=', ['get', 'hide_3d'], true], paint: {
          'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 8], 0, '#2c2058', 12, '#453089', 30, '#7a3aa8', 70, '#c23a93', 150, P.hot],
          'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13, 0, 14.5, ['coalesce', ['get', 'render_height'], 8]], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 0.86, 'fill-extrusion-vertical-gradient': true } },
        text('lane', 'transportation_name', { minzoom: 16.8, filter: road(['minor', 'residential']), layout: { 'symbol-placement': 'line', 'text-size': 12, 'text-font': ['Noto Sans Regular'], 'text-pitch-alignment': 'viewport', 'symbol-spacing': 900, 'text-padding': 40 }, paint: { 'text-color': '#a79fc9' } }),
        text('street', 'transportation_name', { minzoom: 14, filter: road([...BIG, ...MID]), layout: { 'symbol-placement': 'line', 'text-size': 14, 'text-pitch-alignment': 'viewport', 'symbol-spacing': 700, 'text-padding': 30 } }),
        text('place', 'place', { filter: ['match', ['get', 'class'], ['city', 'town'], true, false], layout: { 'text-size': ['match', ['get', 'class'], 'city', 24, 'town', 20, 15], 'text-transform': 'uppercase', 'text-letter-spacing': 0.12 }, paint: { 'text-color': P.acc } })
      ]
    };
  }

  window.MapView = function (el, P, on) {
    const L = window.maplibregl; if (!L) throw new Error('No map library');
    let pressing = false, map, alive = true, seen = false, zoom = 17, held = 0, checked = 0, name = '', last = null;
    map = new L.Map({ container: el, style: style(P), center: ROUTE[0], zoom: 17.5, pitch: 60, maxPitch: 80, attributionControl: false, pixelRatio: Math.min(devicePixelRatio || 1, 1.5), fadeDuration: 150, dragRotate: true, touchPitch: true });
    const dot = document.createElement('div'); dot.className = 'pin'; const pin = new L.Marker({ element: dot, rotationAlignment: 'map', pitchAlignment: 'map' });
    const api = {
      free: false,
      resize() { map.resize(); },
      recentre() { api.free = false; map.stop(); pin.remove(); on.free(false); },
      draw(place, speed, dt, still) {
        if (!alive || !place.at) return;
        last = place.at;
        if (api.free) { pin.setLngLat(place.at).setRotation(place.heading).addTo(map); if ((held += dt) > 12 && (speed || 0) > 3) api.recentre(); return; }
        if (pressing) return;
        const h = el.clientHeight, tall = Math.log2(Math.max(0.55, Math.min(1.8, h / 760)));   // same stretch of road on any screen
        zoom += (18.7 + tall - Math.min(1.1, (speed || 0) * 0.03) - zoom) * (still ? 1 : Math.min(1, dt * 0.7));
        map.jumpTo({ center: place.at, bearing: place.heading, pitch: 60, zoom, padding: { top: h * on.drop(), bottom: 0, left: 0, right: 0 } });
        if ((checked += dt) > 1 && map.isStyleLoaded()) { checked = 0; const q = map.project(place.at), f = map.queryRenderedFeatures([[q.x - 14, q.y - 14], [q.x + 14, q.y + 14]], { layers: ['named'] })[0]; name = f ? f.properties['name:latin'] || f.properties.name || f.properties.ref || '' : ''; }
      },
      screen() { if (!last) return null; const q = map.project(last); return [q.x, q.y, 0.62 * 2 ** ((map.getZoom() - 18.2) * 0.5)]; },
      road: () => name, loaded: () => seen,
      stop() { alive = false; map.remove(); }
    };
    map.on('sourcedata', e => { if (!seen && e.tile) { seen = true; on.ready(); } });
    map.on('error', e => { if (!seen) on.fail(e.error); });
    // Following moves the camera every frame, which would cancel a gesture before it starts: pause while touched.
    const box = map.getCanvasContainer(); box.addEventListener('pointerdown', () => { pressing = true; });
    for (const n of ['pointerup', 'pointercancel']) window.addEventListener(n, () => { pressing = false; });
    box.addEventListener('wheel', () => { if (!api.free) { api.free = true; held = 0; on.free(true); } }, { passive: true });
    for (const n of ['dragstart', 'zoomstart', 'rotatestart', 'pitchstart']) map.on(n, e => { if (e.originalEvent) { api.free = true; held = 0; on.free(true); } });
    map.on('move', e => { if (e.originalEvent) held = 0; });
    map.getCanvas().addEventListener('webglcontextlost', () => on.fail(new Error('Graphics lost')));
    return api;
  };
})();
