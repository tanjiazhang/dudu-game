// 音频引擎：实录/预渲染采样驱动 + 程序化兜底。
// 设计对齐主流射击游戏：采样 round-robin 变体、近场/远场分层、voice 优先级与抢占、
// HRTF 双耳定位 + 视线遮挡、分区混响与湿干分离、分类总线 + sidechain ducking + 双级限幅、
// 自适应音乐与环境床、斜坡音量与夜间动态范围、后台中断恢复。
// 采样库由 tools/build-audio.mjs（离线 DSP）与 tools/import-real-audio.py（CC0 实录）生成。

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const dbGain = v => Math.pow(10, v / 20);

// 每个声音实例的最低抢占优先级；高优先级不会被低优先级挤掉
const PRIORITY = {
  shot: 96, enemyShot: 72, hit: 98, hurt: 92, kill: 97, death: 76, boom: 90, flash: 88,
  boss: 84, victory: 84, defeat: 84, stage: 80, swing: 66, beam: 66, shield: 74,
  pickup: 70, heal: 70, reload: 68, switch: 62, arm: 62, throw: 62, impact: 52,
  break: 60, pop: 48, step: 30, jump: 34, land: 40, slide: 38, ui: 64, whizby: 82, fuse: 56,
};
// 同源最小间隔（毫秒）：按事件名 + 声源键区分，不再全局按名字静默
const THROTTLE = {
  shot: 20, enemyShot: 30, hit: 24, hurt: 60, impact: 20, pop: 18, death: 70,
  pickup: 60, shield: 60, step: 38, break: 34, swing: 40, beam: 60, kill: 90,
  arm: 30, throw: 36, boom: 80, flash: 100, whizby: 55, fuse: 60,
};
const ZONES = {
  hall: { decay: 1.3, taps: 7, damp: 0.62, spread: 0.5, wet: 0.26, ambience: 'ambienceHall' },
  forge: { decay: 1.7, taps: 9, damp: 0.5, spread: 0.62, wet: 0.34, ambience: 'ambienceForge' },
  underground: { decay: 2.1, taps: 11, damp: 0.42, spread: 0.7, wet: 0.4, ambience: 'ambienceUnderground' },
  outdoor: { decay: 0.65, taps: 4, damp: 0.8, spread: 0.32, wet: 0.12, ambience: 'ambienceOutdoor' },
};

// 事件 -> 主体采样组 / 增益 / 总线 / 播放速率变化幅度
const SPEC = {
  shot: { group: o => o.w === 2 ? 'blade' : o.w === 1 ? 'sniper' : 'pistol', gain: 0.92, rate: 0.02 },
  enemyShot: { group: 'enemyShot', gain: 0.72, rate: 0.03 },
  hit: { group: o => o.weak ? 'hitWeak' : 'hit', gain: 0.7, bus: 'ui', rate: 0.02 },
  hurt: { group: 'hurt', gain: 0.6, rate: 0.02 },
  death: { group: o => o.elite ? 'deathElite' : 'death', gain: 0.72, rate: 0.03 },
  kill: { group: 'kill', gain: 0.8, bus: 'ui', rate: 0 },
  impact: { group: o => 'impact' + (o.mat ? o.mat[0].toUpperCase() + o.mat.slice(1) : 'Concrete'), gain: 0.62, rate: 0.06 },
  pop: { group: 'pop', gain: 0.6, rate: 0.05 },
  break: { group: 'break', gain: 0.78, rate: 0.04 },
  shield: { group: 'shield', gain: 0.7, rate: 0.03 },
  pickup: { group: 'pickup', gain: 0.6, bus: 'ui', rate: 0.02 },
  heal: { group: 'heal', gain: 0.6, bus: 'ui', rate: 0.02 },
  reload: { group: 'mech', gain: 0.42, rate: 0.04 },
  switch: { group: 'switch', gain: 0.55, rate: 0.04 },
  arm: { group: 'arm', gain: 0.55, bus: 'ui', rate: 0.02 },
  fuse: { group: 'fuse', gain: 0.5, bus: 'ui', rate: 0 },
  throw: { group: 'throw', gain: 0.6, rate: 0.04 },
  boom: { group: 'boom', gain: 0.92, rate: 0.03 },
  flash: { group: 'flash', gain: 0.82, rate: 0 },
  step: { group: o => 'step' + (o.mat ? o.mat[0].toUpperCase() + o.mat.slice(1) : 'Concrete'), gain: 0.62, rate: 0.07 },
  jump: { group: 'jump', gain: 0.45, rate: 0.04 },
  land: { group: 'land', gain: 0.6, rate: 0.04 },
  slide: { group: 'slide', gain: 0.55, rate: 0.03 },
  swing: { group: 'swing', gain: 0.7, rate: 0.05 },
  beam: { group: 'beam', gain: 0.6, rate: 0.04 },
  ui: { group: 'ui', gain: 0.42, bus: 'ui', rate: 0 },
  stage: { group: 'stage', gain: 0.7, bus: 'ui', rate: 0 },
  victory: { group: 'victory', gain: 0.8, bus: 'ui', rate: 0 },
  defeat: { group: 'defeat', gain: 0.8, bus: 'ui', rate: 0 },
  boss: { group: 'boss', gain: 0.9, bus: 'ui', rate: 0 },
  whizby: { group: 'whizby', gain: 0.55, rate: 0.08 },
  lowHealth: { group: 'hurt', gain: 0.22, bus: 'ui', rate: 0 },
  tinnitus: { group: 'beam', gain: 0.18, bus: 'ui', rate: 0 },
};

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.bus = {};
    this.noiseBuf = null;
    this.reverb = null;
    this.reverbIn = null;
    this.wet = null;
    this.irs = {};
    this.samples = new Map();
    this.rr = new Map();
    this.voices = [];
    this.last = new Map();
    this.manifest = null;
    this.loading = null;
    this.loaded = false;
    this.mix = { master: 0.45, sfx: 1, ui: 0.8, ambient: 0.65, music: 0.6 };
    this.zone = 'hall';
    this.intensity = 0;
    this.spatialMode = 'hrtf';
    this.range = 'full';
    this.maxVoices = 56;
    this.listenerState = { x: 0, y: 0, z: 0, yaw: 0 };
    this.ambVoice = null;
    this.musicVoices = null;
  }

  // ---- 图构建 -------------------------------------------------------------

  boot() {
    if (this.ctx) { this._resume(); return; }
    try {
      const AC = (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) ||
        (typeof globalThis !== 'undefined' && globalThis.AudioContext);
      if (!AC) return;
      const ctx = this.ctx = new AC();

      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -1.5;
      limiter.knee.value = 0;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.001;
      limiter.release.value = 0.06;
      limiter.connect(ctx.destination);
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 16;
      comp.ratio.value = 3.2;
      comp.attack.value = 0.004;
      comp.release.value = 0.2;
      comp.connect(limiter);
      const master = this.master = ctx.createGain();
      master.gain.value = this.mix.master;
      master.connect(comp);
      this.comp = comp;
      this.limiter = limiter;

      // 每条总线：input -> duck(闪避) -> mix(分类音量) -> master
      for (const name of ['sfx', 'ui', 'ambient', 'music']) {
        const input = ctx.createGain();
        const duck = ctx.createGain();
        const mix = ctx.createGain();
        mix.gain.value = this.mix[name];
        input.connect(duck).connect(mix).connect(master);
        this.bus[name] = { input, duck, mix };
      }

      // 湿声链：send -> convolver -> wet -> master（UI 不送混响）
      const rev = ctx.createConvolver();
      const wet = ctx.createGain();
      const revIn = ctx.createGain();
      revIn.connect(rev).connect(wet).connect(master);
      this.reverb = rev;
      this.reverbIn = revIn;
      this.wet = wet;
      for (const [name, z] of Object.entries(ZONES)) this.irs[name] = this._ir(z);
      rev.buffer = this.irs[this.zone];
      wet.gain.value = ZONES[this.zone].wet;

      // 程序化兜底用的复用噪声
      const nb = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.6), ctx.sampleRate);
      const nd = nb.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      this.noiseBuf = nb;

      if (typeof document !== 'undefined' && document.addEventListener) {
        document.addEventListener('visibilitychange', () => {
          if (document.hidden) this._duckBeds(-60);
          else { this._ramp(this.bus.ambient.duck.gain, 1); this._ramp(this.bus.music.duck.gain, 1); this._resume(); }
        });
      }
      this._resume();
    } catch {
      this.ctx = null;
    }
  }

  _resume() {
    const ctx = this.ctx;
    if (!ctx) return;
    // iOS Safari 被系统中断后是 'interrupted'，不是 'suspended'
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') ctx.resume?.().catch?.(() => {});
  }

  // 分区脉冲响应：方向性早期反射抽头 + 随时间低通的扩散尾
  _ir(z) {
    const ctx = this.ctx, len = Math.max(1, Math.floor(ctx.sampleRate * z.decay));
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const u = i / len;
        const noise = Math.random() * 2 - 1;
        lp += (noise - lp) * clamp(0.06 + z.damp * 0.5 * (1 - u), 0.02, 0.95);
        d[i] = lp * Math.pow(1 - u, 2.2 + z.spread) * 0.72;
      }
      for (let k = 0; k < z.taps; k++) {
        const dt = 0.009 + k * 0.013 + Math.random() * 0.006 + (c ? 0.002 : 0);
        const idx = Math.floor(dt * ctx.sampleRate);
        if (idx < len) d[idx] += (k % 2 ? -1 : 1) * (c ? 0.82 : 1) * (0.46 / (1 + k * 0.55));
      }
    }
    return ir;
  }

  // ---- 混音 / 状态 ---------------------------------------------------------

  _ramp(param, value, time = 0.024) {
    if (!param) return;
    const t = this.ctx.currentTime;
    try {
      param.cancelScheduledValues(t);
      param.setValueAtTime(param.value, t);
      param.linearRampToValueAtTime(clamp(value, 0, 4), t + time);
    } catch { try { param.value = value; } catch {} }
  }

  setMix(m = {}) {
    for (const k of Object.keys(this.mix)) {
      if (typeof m[k] === 'number' && Number.isFinite(m[k])) this.mix[k] = clamp(m[k], 0, 1);
    }
    if (!this.ctx) return;
    this._ramp(this.master.gain, this.mix.master);
    for (const [name, b] of Object.entries(this.bus)) this._ramp(b.mix.gain, this.mix[name]);
    if (this.range === 'night') {
      this.comp.threshold.value = -20; this.comp.ratio.value = 8; this.limiter.threshold.value = -7;
    } else {
      this.comp.threshold.value = -12; this.comp.ratio.value = 3.2; this.limiter.threshold.value = -1.5;
    }
  }

  // 兼容旧调用
  setVolume(v) { this.setMix({ master: clamp(Number(v) || 0, 0, 1) }); }

  setRange(mode) { this.range = mode === 'night' ? 'night' : 'full'; this.setMix(); }

  setSpatial(mode) { this.spatialMode = mode === 'stereo' ? 'stereo' : 'hrtf'; }

  setZone(name) {
    const zone = ZONES[name] ? name : 'hall';
    if (zone === this.zone && this.reverb?.buffer === this.irs[zone]) return;
    this.zone = zone;
    if (!this.ctx) return;
    const target = ZONES[zone].wet;
    this._ramp(this.wet.gain, 0.0001, 0.05);
    const swap = () => {
      if (!this.ctx || this.zone !== zone) return;
      try { this.reverb.buffer = this.irs[zone]; } catch {}
      this._ramp(this.wet.gain, target, 0.18);
    };
    if (typeof setTimeout === 'function') setTimeout(swap, 70); else swap();
    this._startBeds();
  }

  setListener(pos, yaw = 0) {
    if (!pos || !Number.isFinite(pos.x)) return;
    this.listenerState = { x: pos.x, y: pos.y || 0, z: pos.z, yaw };
    const l = this.ctx?.listener;
    if (!l) return;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), y = (pos.y || 0) + 1.6;
    try {
      if (l.positionX) {
        l.positionX.value = pos.x; l.positionY.value = y; l.positionZ.value = pos.z;
        l.forwardX.value = fx; l.forwardY.value = 0; l.forwardZ.value = fz;
        l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
      } else if (l.setPosition) {
        l.setPosition(pos.x, y, pos.z); l.setOrientation(fx, 0, fz, 0, 1, 0);
      }
    } catch {}
  }

  // 战斗强度 0..1：驱动两层自适应音乐的交叉淡化
  setIntensity(v) {
    this.intensity = clamp(Number(v) || 0, 0, 1);
    if (!this.musicVoices || !this.ctx) return;
    const i = this.intensity;
    this._ramp(this.musicVoices.calm.gain.gain, Math.pow(1 - i, 0.7) * 0.5, 0.5);
    this._ramp(this.musicVoices.combat.gain.gain, Math.pow(i, 0.7) * 0.5, 0.5);
  }

  _duck(db = -7, hold = 0.22) {
    if (!this.ctx) return;
    for (const name of ['ambient', 'music']) {
      const g = this.bus[name]?.duck?.gain;
      if (!g) continue;
      const t = this.ctx.currentTime;
      try {
        g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
        g.linearRampToValueAtTime(dbGain(db), t + 0.02);
        g.setValueAtTime(dbGain(db), t + hold);
        g.linearRampToValueAtTime(1, t + hold + 0.35);
      } catch {}
    }
  }

  _duckBeds(db) {
    if (!this.ctx) return;
    for (const n of ['ambient', 'music']) this._ramp(this.bus[n].duck.gain, dbGain(db), 0.08);
  }

  // ---- 采样库 -------------------------------------------------------------

  async loadLibrary(url = '/audio/manifest.json') {
    if (this.loading) return this.loading;
    this.loading = (async () => {
      try {
        const res = await fetch(url, { cache: 'force-cache' });
        if (!res.ok) return;
        const man = await res.json();
        if (!man?.groups) return;
        this.manifest = man;
        const entries = Object.entries(man.groups);
        const critical = entries.filter(([, g]) => g.critical);
        const rest = entries.filter(([, g]) => !g.critical);
        for (let i = 0; i < critical.length; i += 4) await Promise.all(critical.slice(i, i + 4).map(([k, g]) => this._loadGroup(k, g.files)));
        this.loaded = true;
        this._startBeds();
        for (let i = 0; i < rest.length; i += 4) {
          await Promise.all(rest.slice(i, i + 4).map(([k, g]) => this._loadGroup(k, g.files)));
          this._startBeds();
        }
      } catch { /* 采样库不可用时保持程序化兜底 */ }
    })();
    return this.loading;
  }

  async _loadGroup(key, files) {
    if (this.samples.has(key) || !Array.isArray(files)) return;
    const out = [];
    for (const f of files) {
      try {
        const res = await fetch('/audio/sfx/' + f, { cache: 'force-cache' });
        if (!res.ok) continue;
        const audio = await this._decode(await res.arrayBuffer());
        if (audio) out.push(audio);
      } catch {}
    }
    if (out.length) this.samples.set(key, out);
  }

  _decode(data) {
    const ctx = this.ctx;
    if (!ctx?.decodeAudioData) return Promise.resolve(null);
    try {
      const p = ctx.decodeAudioData(data);
      if (p && typeof p.then === 'function') return p.catch(() => null);
      return new Promise(resolve => { ctx.decodeAudioData(data, resolve, () => resolve(null)); });
    } catch { return Promise.resolve(null); }
  }

  // round-robin：不重复上一个变体，避免连发时听出循环
  _rr(group) {
    const arr = this.samples.get(group);
    if (!arr?.length) return null;
    const prev = this.rr.get(group) ?? -1;
    let i = 0;
    if (arr.length > 1) {
      i = Math.floor(Math.random() * (arr.length - 1));
      if (i >= prev) i++;
    }
    this.rr.set(group, i);
    return arr[i];
  }

  // ---- voice 管理 ---------------------------------------------------------

  _alloc(priority, until) {
    const now = clock();
    for (let i = this.voices.length - 1; i >= 0; i--) {
      const v = this.voices[i];
      if (v.until <= now) v.release();
    }
    if (this.voices.length < this.maxVoices) return true;
    let idx = -1, low = Infinity;
    for (let i = 0; i < this.voices.length; i++) {
      const v = this.voices[i];
      if (v.p < low) { low = v.p; idx = i; }
    }
    if (idx < 0 || low >= priority) return false;
    const v = this.voices[idx];
    const t = this.ctx.currentTime;
    try {
      v.gain.gain.cancelScheduledValues(t);
      v.gain.gain.setValueAtTime(v.gain.gain.value, t);
      v.gain.gain.linearRampToValueAtTime(0.0001, t + 0.008);
    } catch {}
    v.stop?.(t + 0.012);
    v.release();
    return true;
  }

  // 建立一条 voice 链：input -> 空间滤波 -> 定位 -> 总线 (+湿声 send)
  _chain(o, dur, priority) {
    const ctx = this.ctx;
    if (!ctx || !this._alloc(priority, clock() + dur * 1000 + 80)) return null;
    const input = ctx.createGain();
    input.gain.value = clamp(o.gain ?? 0.2, 0, 4);
    const nodes = [input];
    let tail = input;
    if (o.lp) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = clamp(o.lp, 60, 22000); f.Q.value = 0.7;
      tail.connect(f); tail = f; nodes.push(f);
    }
    if (o.hp) {
      const f = ctx.createBiquadFilter();
      f.type = 'highpass'; f.frequency.value = clamp(o.hp, 30, 12000); f.Q.value = 0.7;
      tail.connect(f); tail = f; nodes.push(f);
    }
    if (this.spatialMode === 'hrtf' && o.pos && ctx.createPanner) {
      const p = ctx.createPanner();
      try {
        p.panningModel = 'HRTF';
        p.distanceModel = 'linear';
        p.refDistance = 1; p.maxDistance = 120; p.rolloffFactor = 0; // 距离增益由自定义曲线负责
        if (p.positionX) { p.positionX.value = o.pos.x; p.positionY.value = o.pos.y || 0; p.positionZ.value = o.pos.z; }
        else p.setPosition(o.pos.x, o.pos.y || 0, o.pos.z);
      } catch {}
      tail.connect(p); tail = p; nodes.push(p);
    } else if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(o.pan ?? 0, -1, 1);
      tail.connect(p); tail = p; nodes.push(p);
    }
    const bus = this.bus[o.bus] || this.bus.sfx;
    tail.connect(bus.input);
    if (o.send && this.reverbIn && o.bus !== 'ui') {
      const sg = ctx.createGain();
      sg.gain.value = clamp(o.send, 0, 1);
      tail.connect(sg).connect(this.reverbIn);
      nodes.push(sg);
    }
    const voice = {
      p: priority, gain: input, nodes, until: clock() + dur * 1000 + 80,
      stop: null, release: () => {
        const k = this.voices.indexOf(voice);
        if (k >= 0) this.voices.splice(k, 1);
        for (const n of nodes) try { n.disconnect(); } catch {}
      },
    };
    this.voices.push(voice);
    return { input, voice };
  }

  _sample(group, t, o, priority = 50, loop = false) {
    const buf = this._rr(group);
    if (!buf) return null;
    const ctx = this.ctx, rate = clamp(o.rate ?? 1, 0.5, 2);
    const dur = loop ? 10 : Math.min(buf.duration / rate, 4);
    const chain = this._chain(o, dur, loop ? 4 : priority);
    if (!chain) return null;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = loop;
    try { src.playbackRate.value = rate; } catch {}
    src.connect(chain.input);
    chain.voice.stop = at => { try { src.stop(at); } catch {} };
    src.onended = () => chain.voice.release();
    if (loop) chain.voice.until = Infinity;
    try { src.start(t); } catch { chain.voice.release(); return null; }
    if (!loop) { try { src.stop(t + dur + 0.02); } catch {} }
    return { ...chain.voice, gain: chain.input, group, src, release: chain.voice.release };
  }

  // ---- 空间化 -------------------------------------------------------------

  // 连续的距离曲线（不再 21m 硬钳 650Hz）：远场保留 2kHz 以上用于方位辨认
  spatial(pos, listener, yaw, occluded = false) {
    if (!pos || !listener || !Number.isFinite(pos.x) || !Number.isFinite(listener.x)) return { pan: 0, gain: 1, lp: 0, send: 0, dist: 0, delay: 0 };
    const dx = pos.x - listener.x, dy = (pos.y || 0) - (listener.y || 0), dz = pos.z - listener.z;
    const dist = Math.hypot(dx, dy, dz);
    const sy = Math.sin(yaw || 0), cy = Math.cos(yaw || 0);
    const panDot = dx * cy - dz * sy;
    const fwdDot = -(dx * sy + dz * cy);
    const pan = clamp(panDot / Math.max(dist, 0.01) * 1.25, -1, 1);
    let gain = 0.12 + 0.88 / (1 + Math.pow(dist / 9, 1.65));
    let lp = Math.max(2200, 20000 / (1 + Math.pow(dist / 24, 1.7) * 8));
    let send = 0.1 + 0.18 * Math.min(1, dist / 40);
    const fwd = dist > 0.01 ? fwdDot / dist : 1;
    if (fwd < -0.15) {
      const rear = Math.min(1, (-fwd - 0.15) / 0.85);
      gain *= 1 - 0.18 * rear;
      lp = Math.min(lp, 16000 - 3000 * rear);
    }
    if (Math.abs(dy) > 2.5) { lp = Math.min(lp, 2000); gain *= 0.86; send += 0.08; }
    if (occluded) { lp = Math.min(lp, 1400); gain *= 0.55; send += 0.16; }
    return { pan, gain, lp, send, dist, delay: Math.min(0.11, dist / 340) };
  }

  _mix(o, sp) {
    const r = { ...o };
    r.gain = (o.gain ?? 0.2) * sp.gain;
    r.pan = clamp((o.pan ?? 0) + sp.pan, -1, 1);
    if (o.lp && sp.lp) r.lp = Math.min(o.lp, sp.lp);
    else if (!o.lp && sp.lp) r.lp = sp.lp;
    r.send = clamp((o.send ?? 0) + sp.send, 0, 1);
    return r;
  }

  // ---- 环境床与自适应音乐 --------------------------------------------------

  _startBeds() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const ambient = ZONES[this.zone].ambience;
    if (this.samples.has(ambient) && this.ambVoice?.group !== ambient) {
      const old = this.ambVoice;
      if (old) this._ramp(old.gain.gain, 0.0001, 0.4);
      const v = this._sample(ambient, this.ctx.currentTime + 0.02, { gain: 0.0001, bus: 'ambient' }, 4, true);
      if (v) {
        v.group = ambient;
        this.ambVoice = v;
        this._ramp(v.gain.gain, 0.34, 0.6);
        if (old) setTimeout(() => { try { old.src.stop(); } catch {} old.release(); }, 500);
      }
    }
    if (!this.musicVoices && this.samples.has('musicCalm') && this.samples.has('musicCombat')) {
      const t = this.ctx.currentTime + 0.02;
      const calm = this._sample('musicCalm', t, { gain: 0.0001, bus: 'music' }, 4, true);
      const combat = this._sample('musicCombat', t, { gain: 0.0001, bus: 'music' }, 4, true);
      if (calm && combat) { this.musicVoices = { calm, combat }; this.setIntensity(this.intensity); }
    }
  }

  // ---- 播放 ---------------------------------------------------------------

  play(name, opt = {}) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || this.mix.master <= 0) return;
    const throttle = THROTTLE[name] || 0;
    if (throttle) {
      const key = name + '|' + (opt.key ?? (opt.pos ? `${Math.round(opt.pos.x)},${Math.round(opt.pos.y || 0)},${Math.round(opt.pos.z)}` : 'self'));
      const c = clock(), prev = this.last.get(key) || 0;
      if (c - prev < throttle) return;
      this.last.set(key, c);
    }
    const t = ctx.currentTime + 0.012;
    const sp = opt.pos && opt.listener ? this.spatial(opt.pos, opt.listener, opt.yaw, !!opt.occluded) : { pan: 0, gain: 1, lp: 0, send: 0, dist: 0, delay: 0 };
    const M = o => this._mix(o, sp);
    const spec = SPEC[name];
    if (!spec) return;
    const priority = PRIORITY[name] || 50;
    const group = typeof spec.group === 'function' ? spec.group(opt) : spec.group;
    const bus = spec.bus || 'sfx';
    const rate = 1 + (Math.random() * 2 - 1) * (spec.rate || 0);
    const own = opt.self !== false && !opt.pos;
    const far = sp.dist > 14;
    const base = {
      group, rate, bus, pos: opt.pos || null,
      gain: spec.gain * (name === 'step' ? (opt.loud ?? 1) : 1) * (far ? 1 - 0.3 * Math.min(1, (sp.dist - 14) / 30) : 1),
      send: own ? 0.12 : undefined,
    };
    const first = this._sample(group, own ? t : t + sp.delay, M(base), priority);

    // 附加层：枪机机械层、远场层
    if (name === 'shot' && opt.w !== 2 && opt.self !== false && this.samples.has('mech')) {
      this._sample('mech', t + 0.006, M({ gain: 0.13, bus: 'sfx', rate: 1 + (Math.random() * 2 - 1) * 0.05, pos: null }), priority - 8);
    }
    if (far && ['shot', 'enemyShot', 'boom'].includes(name) && this.samples.has('distant')) {
      this._sample('distant', t + Math.min(0.14, sp.dist / 340 + 0.03), M({
        gain: clamp((sp.dist - 14) / 34, 0.12, 0.62), bus: 'sfx', rate: 1 + (Math.random() * 2 - 1) * 0.04,
        lp: Math.min(sp.lp || 20000, 5200), send: 0.55, pos: opt.pos || null,
      }), priority - 12);
    }
    if (['boom', 'flash', 'boss', 'victory', 'defeat', 'stage'].includes(name)) this._duck(name === 'boom' ? -9 : -5, 0.3);
    if (!first) this._fallback(name, t, M, opt, priority);
  }

  // ---- 程序化兜底（采样库未加载时的降级，保留写实分层方法） -------------------

  _env(g, t, dur, peak, attack) {
    const p = Math.max(0.0002, peak);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(p, t + Math.max(0.0005, attack));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  tone(t, o) {
    const ctx = this.ctx, dur = o.dur || 0.1;
    const chain = this._chain(o, dur, o.priority || 50);
    if (!chain) return;
    const osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    const f0 = Math.max(20, o.freq || 440);
    osc.frequency.setValueAtTime(f0, t);
    if (o.to && o.to !== o.freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
    this._env(chain.input, t, dur, o.gain ?? 0.2, o.attack ?? 0.002);
    osc.connect(chain.input);
    chain.voice.stop = at => { try { osc.stop(at); } catch {} };
    osc.onended = () => chain.voice.release();
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  noise(t, o) {
    const ctx = this.ctx, dur = o.dur || 0.1;
    const chain = this._chain(o, dur, o.priority || 50);
    if (!chain) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = o.type || 'bandpass';
    const f0 = Math.max(30, o.freq || 1200);
    f.frequency.setValueAtTime(f0, t);
    if (o.to && o.to !== o.freq) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.to), t + dur);
    f.Q.value = o.q ?? 1;
    this._env(chain.input, t, dur, o.gain ?? 0.2, o.attack ?? 0.002);
    src.connect(f).connect(chain.input);
    chain.voice.stop = at => { try { src.stop(at); } catch {} };
    src.onended = () => chain.voice.release();
    try { src.start(t, Math.random() * Math.max(0.01, this.noiseBuf.duration - 0.05)); } catch { chain.voice.release(); return; }
    src.stop(t + dur + 0.02);
  }

  _fallback(name, t, mix, opt, priority = 50) {
    const M = o => mix({ ...o, priority });
    const rnd = (a, b) => a + Math.random() * (b - a);
    switch (name) {
      case 'shot': {
        const w = opt.w | 0;
        if (w === 2) {
          this.noise(t, M({ dur: 0.16, gain: 0.14, freq: 700, to: 2600, q: 0.9, attack: 0.035 }));
          this.noise(t + 0.02, M({ dur: 0.05, gain: 0.06, type: 'highpass', freq: 3400, attack: 0.0006 }));
          break;
        }
        const heavy = w === 1;
        this.noise(t, M({ dur: heavy ? 0.055 : 0.035, gain: (heavy ? 0.55 : 0.42) * rnd(0.92, 1.08), type: 'highpass', freq: rnd(2200, 2600), q: 0.7, attack: 0.0006 }));
        this.noise(t + 0.004, M({ dur: 0.02, gain: 0.1, freq: rnd(2600, 3200), q: 1.6, attack: 0.0006 }));
        this.tone(t, M({ freq: heavy ? 78 : 105, type: 'sine', dur: heavy ? 0.14 : 0.095, gain: heavy ? 0.42 : 0.3, attack: 0.001 }));
        this.noise(t, M({ dur: heavy ? 0.16 : 0.1, gain: heavy ? 0.24 : 0.16, freq: heavy ? 1500 : 1900, to: heavy ? 380 : 520, q: 0.8, attack: 0.001 }));
        if (opt.self !== false) this.noise(t + (heavy ? 0.2 : 0.13), M({ dur: 0.02, gain: 0.05, type: 'highpass', freq: rnd(4200, 5200), attack: 0.0006 }));
        break;
      }
      case 'enemyShot':
        this.noise(t, M({ dur: 0.04, gain: 0.2, type: 'highpass', freq: rnd(1600, 2100), q: 0.7, attack: 0.0006 }));
        this.tone(t, M({ freq: 88, type: 'sine', dur: 0.09, gain: 0.16, attack: 0.001 }));
        break;
      case 'hit':
        this.noise(t, M({ dur: 0.012, gain: opt.weak ? 0.1 : 0.075, type: 'highpass', freq: 5200, attack: 0.0005, bus: 'ui' }));
        this.tone(t, M({ freq: opt.weak ? 1500 : 1180, type: 'sine', dur: 0.045, gain: 0.08, attack: 0.001, bus: 'ui' }));
        break;
      case 'hurt':
        this.tone(t, M({ freq: 82, type: 'sine', dur: 0.16, gain: 0.3, attack: 0.001 }));
        this.noise(t, M({ dur: 0.11, gain: 0.18, type: 'lowpass', freq: 560, q: 0.7 }));
        break;
      case 'death':
        this.tone(t, M({ freq: opt.elite ? 58 : 82, type: 'sine', dur: 0.2, gain: 0.3, attack: 0.001 }));
        this.noise(t, M({ dur: 0.3, gain: 0.2, freq: 1400, to: 300, q: 0.7 }));
        break;
      case 'boom':
        this.noise(t, M({ dur: 0.55, gain: 0.3, type: 'lowpass', freq: 520, to: 90, q: 0.7, attack: 0.004 }));
        this.tone(t, M({ freq: 52, type: 'sine', dur: 0.5, gain: 0.22, attack: 0.004 }));
        break;
      case 'flash':
        this.noise(t, M({ dur: 0.2, gain: 0.24, type: 'highpass', freq: 1800, attack: 0.002 }));
        this.tone(t, M({ freq: 3200, type: 'sine', dur: 0.9, gain: 0.07, attack: 0.01 }));
        break;
      case 'step': {
        const mat = opt.mat || 'concrete', loud = opt.loud ?? 1, big = opt.kind === 'boss';
        if (mat === 'water') this.noise(t, M({ dur: 0.12, gain: 0.1 * loud, freq: 2200, to: 900, q: 0.8, attack: 0.004 }));
        else {
          this.noise(t, M({ dur: big ? 0.13 : 0.07, gain: 0.09 * loud, type: 'lowpass', freq: mat === 'metal' ? 1900 : mat === 'sand' ? 700 : 1100, q: 0.6, attack: 0.001 }));
          this.tone(t, M({ freq: big ? 50 : 95, type: 'sine', dur: 0.045, gain: 0.04 * loud, attack: 0.001 }));
        }
        break;
      }
      case 'whizby':
        this.noise(t, M({ dur: 0.16, gain: 0.14, freq: 2600, to: 700, q: 2.2, attack: 0.004 }));
        break;
      case 'fuse': {
        const urgent = !!opt.urgent;
        this.tone(t, M({ freq: urgent ? 1900 : 1450, type: 'square', dur: urgent ? 0.035 : 0.028, gain: urgent ? 0.085 : 0.05, attack: 0.0008, bus: 'ui' }));
        this.noise(t, M({ dur: 0.014, gain: urgent ? 0.06 : 0.035, type: 'highpass', freq: 4200, attack: 0.0005, bus: 'ui' }));
        break;
      }
      case 'ui': case 'pickup': case 'switch': case 'arm': case 'heal': case 'kill':
        this.tone(t, M({ freq: 1000, type: 'sine', dur: 0.035, gain: 0.05, attack: 0.001, bus: 'ui' }));
        this.noise(t, M({ dur: 0.02, gain: 0.06, type: 'highpass', freq: 3000, attack: 0.0006, bus: 'ui' }));
        break;
      case 'impact': case 'break': case 'pop': case 'shield': case 'land': case 'slide': case 'jump': case 'throw': case 'swing': case 'beam': case 'reload':
        this.noise(t, M({ dur: 0.08, gain: 0.14, freq: name === 'impact' ? 1500 : 900, to: 480, q: 0.9, attack: 0.002 }));
        break;
      case 'stage': case 'victory': case 'defeat': case 'boss': {
        const f = name === 'boss' ? [62, 93] : name === 'victory' ? [262, 330, 392] : name === 'defeat' ? [196, 262] : [294, 392];
        for (const x of f) this.tone(t, M({ freq: x, type: 'triangle', dur: 0.55, gain: 0.07, attack: 0.02, bus: 'ui' }));
        break;
      }
    }
  }
}
