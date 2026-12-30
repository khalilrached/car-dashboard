/* OBD-II link: ELM327 protocol, Bluetooth transports and a simulated car.
   Plain script: exposes `OBD` in the browser and module.exports in Node. */
(function (root) {
  'use strict';
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  // key: [pid, bytes, decode]. Formulas are the SAE J1979 mode 01 definitions.
  const PIDS = {
    rpm: ['0C', 2, (a, b) => (a * 256 + b) / 4],
    speed: ['0D', 1, a => a],
    load: ['04', 1, a => a / 2.55],
    coolant: ['05', 1, a => a - 40],
    map: ['0B', 1, a => a],
    timing: ['0E', 1, a => a / 2 - 64],
    intake: ['0F', 1, a => a - 40],
    maf: ['10', 2, (a, b) => (a * 256 + b) / 100],
    throttle: ['11', 1, a => a / 2.55],
    fuel: ['2F', 1, a => a / 2.55],
    volts: ['42', 2, (a, b) => (a * 256 + b) / 1000],
    ambient: ['46', 1, a => a - 40],
    oil: ['5C', 1, a => a - 40],
    fuelRate: ['5E', 2, (a, b) => (a * 256 + b) / 20]
  };

  const BAD = /NO DATA|UNABLE|ERROR|STOPPED|BUSY|\?/;

  // Raw ELM text -> array of hex payloads (one per ECU reply, multi-frame joined).
  function payloads(raw) {
    const lines = raw.toUpperCase().split(/[\r\n]+/).map(l => l.replace(/\s/g, '')).filter(Boolean);
    const out = [];
    let len = 0, multi = null;
    for (const l of lines) {
      if (/^[0-9A-F]{3}$/.test(l)) { len = parseInt(l, 16) * 2; multi = ''; continue; }
      const m = l.match(/^[0-9A-F]:([0-9A-F]+)$/);
      if (m) { multi = (multi || '') + m[1]; continue; }
      if (/^([0-9A-F]{2})+$/.test(l)) out.push(l);
    }
    if (multi) out.push(len ? multi.slice(0, len) : multi);
    return out;
  }
  const bytes = h => (h.match(/../g) || []).map(x => parseInt(x, 16));

  function decode(key, raw) {
    const [pid, n, fn] = PIDS[key];
    const p = payloads(raw).find(x => x.startsWith('41' + pid) && x.length >= 4 + n * 2);
    return p ? fn(...bytes(p.slice(4, 4 + n * 2))) : null;
  }

  // Bitmask replies of PID 00/20/40 -> set of supported PIDs.
  function supported(base, raw) {
    const set = new Set();
    for (const p of payloads(raw)) {
      if (!p.startsWith('41' + base) || p.length < 12) continue;
      bytes(p.slice(4, 12)).forEach((b, i) => {
        for (let k = 0; k < 8; k++) if (b & (128 >> k))
          set.add((parseInt(base, 16) + i * 8 + k + 1).toString(16).toUpperCase().padStart(2, '0'));
      });
    }
    return set;
  }

  // Trouble codes. CAN replies carry a count byte after the mode, older buses do not.
  function dtcs(raw, mode, can) {
    const id = (0x40 + parseInt(mode, 16)).toString(16).toUpperCase(), out = [];
    for (const p of payloads(raw)) {
      if (!p.startsWith(id)) continue;
      const body = p.slice(can ? 4 : 2), max = can ? parseInt(p.slice(2, 4), 16) : 99;
      const codes = (body.match(/.{4}/g) || []).slice(0, max);
      for (const c of codes) {
        if (c === '0000') continue;
        const a = parseInt(c[0], 16);
        const code = 'PCBU'[a >> 2] + (a & 3) + c.slice(1);
        if (!out.includes(code)) out.push(code);
      }
    }
    return out;
  }

  class Elm {
    constructor(write, log = () => {}) {
      this.write = write; this.log = log; this.buf = ''; this.wait = null;
      this.chain = Promise.resolve(); this.closed = false;
    }
    feed(text) {
      this.buf += text.replace(/\0/g, '');
      let i;
      while ((i = this.buf.indexOf('>')) >= 0) {
        const r = this.buf.slice(0, i).trim();
        this.buf = this.buf.slice(i + 1);
        if (this.wait) this.wait.done(r);
      }
    }
    // Commands are queued: an ELM327 handles one at a time.
    cmd(c, timeout = 2500) {
      const run = async () => {
        if (this.closed) throw new Error('Connection closed');
        this.buf = '';
        const reply = new Promise((res, rej) => {
          const end = fn => x => { clearTimeout(t); if (this.wait === w) this.wait = null; fn(x); };
          const w = { done: end(res), fail: end(rej) };
          const t = setTimeout(() => w.fail(new Error('No reply to ' + c)), timeout);
          this.wait = w;
        });
        reply.catch(() => {});
        try {
          await this.write(c + '\r');
          const r = await reply;
          this.log(c, r);
          return r;
        } catch (e) {
          if (this.wait) this.wait.fail(e);
          this.log(c, e.message);
          if (!this.closed) await sleep(300);     // let a late answer arrive and be discarded
          throw e;
        }
      };
      const p = this.chain.then(run);
      this.chain = p.catch(() => {});
      return p;
    }
    close() {
      this.closed = true;
      if (this.wait) this.wait.fail(new Error('Connection closed'));
    }
    async init() {
      await this.cmd('ATZ', 5000).catch(() => {});       // some clones reset without a prompt
      for (const c of ['ATE0', 'ATL0', 'ATS0', 'ATH0', 'ATAT1', 'ATSP0']) await this.cmd(c, 3000);
      const first = await this.cmd('0100', 15000);       // protocol search can be slow
      const sup = supported('00', first);
      if (!sup.size) throw new Error('The adapter works, but the car is not answering. Turn the ignition on and try again.');
      for (const b of ['20', '40']) {
        if (!sup.has(b)) break;
        for (const x of supported(b, await this.cmd('01' + b))) sup.add(x);
      }
      const proto = (await this.cmd('ATDPN')).trim().replace(/^A(?=.)/, '');
      this.can = /^[6-9A-C]/.test(proto);
      this.keys = Object.keys(PIDS).filter(k => sup.has(PIDS[k][0]));
    }
    async read(key) {
      const r = await this.cmd('01' + PIDS[key][0]);
      return BAD.test(r) ? null : decode(key, r);
    }
    async battery() {
      const m = (await this.cmd('ATRV')).match(/(\d+\.\d+)/);
      return m ? +m[1] : null;
    }
    async faults() {
      const ask = async m => {
        const r = await this.cmd(m, 8000);
        if (/NO DATA/.test(r)) return [];
        if (BAD.test(r)) throw new Error('The car did not answer the fault request.');
        return dtcs(r, m, this.can);
      };
      return { stored: await ask('03'), pending: await ask('07') };
    }
    async clear() {
      const r = await this.cmd('04', 8000);
      if (!payloads(r).some(p => p.startsWith('44'))) throw new Error('The car refused to clear the codes. Try with the ignition on and the engine off.');
    }
  }

  /* ---------- transports: open(onText, onDrop) -> {write, close, name} ---------- */
  const uuid = s => '0000' + s + '-0000-1000-8000-00805f9b34fb';
  const SERVICES = [uuid('fff0'), uuid('ffe0'), uuid('18f0'), uuid('ffb0'),
    'e7810a71-73ae-499d-8c15-faa9aef0c3f2', '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
    '49535343-fe7d-4ae5-8fa9-9fafd205e455'];

  function ble() {
    let device;
    return {
      pick: async () => {
        device = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: SERVICES });
      },
      open: async (onText, onDrop) => {
        const gatt = await device.gatt.connect();
        let tx, rx;
        try {
          for (const s of await gatt.getPrimaryServices()) {
            if (!SERVICES.includes(s.uuid)) continue;
            const cs = await s.getCharacteristics();
            const n = cs.find(c => c.properties.notify || c.properties.indicate);
            const w = cs.find(c => c.properties.write || c.properties.writeWithoutResponse);
            if (n && w) { rx = n; tx = w; break; }
          }
        } catch (e) {
          if (e.name !== 'NotFoundError') { gatt.disconnect(); throw e; }
        }
        if (!tx) { gatt.disconnect(); throw new Error('This device does not look like an OBD-II adapter.'); }
        const dec = new TextDecoder(), enc = new TextEncoder();
        const onVal = e => onText(dec.decode(e.target.value));
        rx.addEventListener('characteristicvaluechanged', onVal);
        await rx.startNotifications();
        device.addEventListener('gattserverdisconnected', onDrop);
        return {
          name: device.name || 'Bluetooth adapter',
          write: async t => {
            const d = enc.encode(t);
            for (let i = 0; i < d.length; i += 20) {
              const part = d.slice(i, i + 20);
              if (tx.properties.write) await tx.writeValueWithResponse(part);
              else await tx.writeValueWithoutResponse(part);
            }
          },
          close: async () => {
            rx.removeEventListener('characteristicvaluechanged', onVal);
            device.removeEventListener('gattserverdisconnected', onDrop);
            if (gatt.connected) gatt.disconnect();
          }
        };
      }
    };
  }

  // Classic Bluetooth (serial port profile) through Web Serial.
  function serial() {
    let port;
    return {
      pick: async () => { port = await navigator.serial.requestPort(); },
      open: async (onText, onDrop) => {
        await port.open({ baudRate: 38400 });
        const reader = port.readable.getReader(), writer = port.writable.getWriter();
        const dec = new TextDecoder(), enc = new TextEncoder();
        let closing = false;
        const loop = (async () => {
          try {
            for (;;) {
              const { value, done } = await reader.read();
              if (done) break;
              onText(dec.decode(value));
            }
          } catch (e) { /* reported as a drop below */ }
          reader.releaseLock();
          if (!closing) onDrop();
        })();
        return {
          name: 'Bluetooth serial adapter',
          write: t => writer.write(enc.encode(t)),
          close: async () => {
            closing = true;
            await reader.cancel().catch(() => {});
            await loop;
            writer.releaseLock();
            await port.close().catch(() => {});
          }
        };
      }
    };
  }

  /* ---------- live session: connects, polls, reconnects ---------- */
  class Car {
    // on.value(key, v)  on.state(state, text)  on.log(cmd, reply)
    constructor(transport, on) { this.t = transport; this.on = on; this.live = true; }
    async start() {
      await this.t.pick();
      this.on.state('connecting', 'Connecting');
      try { await this.link(); } catch (e) { await this.stop(); throw e; }
      this.poll();
    }
    async link() {
      let elm = null;
      this.io = await this.t.open(x => elm && elm.feed(x), () => elm && elm.close());
      this.elm = elm = new Elm(this.io.write, this.on.log);
      await elm.init();
      if (this.live) this.on.state('live', this.io.name);
    }
    async unlink() {
      if (this.elm) this.elm.close();
      const io = this.io; this.io = null;
      if (io) await io.close().catch(() => {});
    }
    async poll() {
      while (this.live) {
        const elm = this.elm, keys = elm.keys;
        const fast = ['rpm', 'speed'].filter(k => keys.includes(k));
        const slow = keys.filter(k => !fast.includes(k)).concat(keys.includes('volts') ? [] : ['battery']);
        let i = 0, misses = 0;
        while (this.live && !elm.closed && misses < 4) {
          for (const k of [...fast, slow[i++ % slow.length]]) {
            try {
              const v = k === 'battery' ? await elm.battery() : await elm.read(k);
              if (v != null && this.live) this.on.value(k === 'battery' ? 'volts' : k, v);
              misses = 0;
            } catch (e) { misses++; }
            if (elm.closed || !this.live) break;
          }
          await sleep(15);
        }
        if (this.live) await this.retry();
      }
    }
    async retry() {
      for (let n = 1; this.live; n++) {
        this.on.state('connecting', 'Reconnecting');
        await this.unlink();
        await sleep(Math.min(1000 * n, 8000));
        if (!this.live) return;
        try { await this.link(); return; } catch (e) { this.on.log('link', e.message); }
      }
    }
    faults() { return this.elm.faults(); }
    clear() { return this.elm.clear(); }
    async stop() { this.live = false; await this.unlink(); }
  }

  /* ---------- simulated car: town, open road, town ---------- */
  class Demo {
    constructor(on) { this.on = on; this.codes = { stored: ['P0133'], pending: ['P0442'] }; }
    async start() {
      const route = [[0, 4], [32, 9], [50, 14], [24, 6], [58, 10], [92, 18], [118, 22], [86, 9], [104, 14], [48, 8], [30, 6]];
      const ratios = [118, 66, 45, 34, 27.5];             // rpm per km/h
      const upAt = [2900, 2900, 2800, 2700];
      let leg = 5, t = 0, v = 71, g = 3, tick = 0, fuel = 64, cool = 89, thr = 20, rpm = 2400;
      const step = dt => {
        t += dt;
        if (t > route[leg][1]) { t = 0; leg = (leg + 1) % route.length; }
        const err = route[leg][0] - v;
        const acc = Math.max(-11, Math.min(9.5 - v * 0.045, err * 0.9));
        v = Math.max(0, v + acc * dt);
        const at = v * ratios[g];
        if (g < 4 && at > upAt[g]) g++;
        else if (g > 0 && at < 1350) g--;
        rpm = Math.max(820 + Math.sin(tick / 7) * 12, v * ratios[g]);
        thr += (Math.max(13, Math.min(86, 17 + acc * 6 + v * 0.09)) - thr) * 0.2;
        const load = Math.max(16, Math.min(94, thr * 1.05 + 4));
        cool += (88 + load / 22 - cool) * 0.004;
        fuel -= dt * 0.0006;
        const maf = rpm / 120 * 1.6 * 0.82 * (load / 100) * 1.16;
        const s = { fuelRate: maf / 14.7 / 745 * 3600, rpm, speed: Math.round(v), throttle: thr, load, coolant: cool, fuel, maf,
          volts: 14.1 + Math.sin(tick / 40) * 0.08, intake: 31 - v * 0.03, ambient: 24,
          map: 24 + load * 0.72, timing: 11 + rpm / 260 - load / 14, oil: cool + 5 };
        for (const k in s) this.on.value(k, s[k]);
        tick++;
      };
      step(0.1);
      this.timer = setInterval(() => step(0.1), 100);
      this.on.state('demo', 'Demo drive');
    }
    async faults() { await sleep(700); return this.codes; }
    async clear() { await sleep(700); this.codes = { stored: [], pending: [] }; }
    async stop() { clearInterval(this.timer); }
  }

  const FAULTS = {
    P0101: 'Air flow sensor out of range', P0113: 'Intake air temperature signal high',
    P0117: 'Coolant temperature signal low', P0118: 'Coolant temperature signal high',
    P0128: 'Engine warms up too slowly, often the thermostat', P0130: 'Oxygen sensor circuit, bank 1 sensor 1',
    P0133: 'Oxygen sensor responds slowly, bank 1 sensor 1', P0135: 'Oxygen sensor heater, bank 1 sensor 1',
    P0141: 'Oxygen sensor heater, bank 1 sensor 2', P0171: 'Mixture too lean, bank 1',
    P0172: 'Mixture too rich, bank 1', P0299: 'Turbo pressure too low', P0300: 'Random misfires',
    P0301: 'Misfire in cylinder 1', P0302: 'Misfire in cylinder 2', P0303: 'Misfire in cylinder 3',
    P0304: 'Misfire in cylinder 4', P0325: 'Knock sensor circuit', P0335: 'Crankshaft position sensor',
    P0340: 'Camshaft position sensor', P0401: 'Exhaust gas recirculation flow too low',
    P0420: 'Catalytic converter efficiency low, bank 1', P0442: 'Small leak in the fuel vapour system',
    P0455: 'Large leak in the fuel vapour system', P0500: 'Vehicle speed sensor',
    P0505: 'Idle control system', P0562: 'System voltage low'
  };
  const AREA = { P: 'Engine or gearbox', C: 'Chassis: brakes, steering or suspension', B: 'Body: airbags, comfort or lighting', U: 'Communication between control units' };
  const describe = c => FAULTS[c] || AREA[c[0]] + ' fault. Look up this code for your make.';

  // Fuel use in L/h, or null when it cannot be known from what the car reports.
  function fuelFlow(s, set) {
    if (s.fuelRate != null) return s.fuelRate;
    if (set.fuelType !== 'petrol') return null;            // diesels run lean: air flow says nothing about fuel
    let air = s.maf;
    if (air == null && s.map != null && s.rpm != null && s.intake != null)
      air = s.rpm / 120 * s.map * set.litres * 0.8 / (8.314 * (s.intake + 273.15)) * 28.97;
    return air == null ? null : air / 14.7 / 745 * 3600;
  }

  const OBD = { PIDS, payloads, decode, supported, dtcs, Elm, Car, Demo, ble, serial, describe, fuelFlow };
  if (typeof module !== 'undefined' && module.exports) module.exports = OBD; else root.OBD = OBD;
})(typeof window !== 'undefined' ? window : globalThis);
