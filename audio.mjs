// 程序化音效引擎（写实向）
// 参考主流射击游戏的分层方法：Mech(机械) / Crack(锐利噪声瞬态) / Punch(固定低频短促冲击) / Tail(空间尾音)
// 关键原则：枪声主体由噪声驱动而非有明确音高的振荡器滑音；瞬态 attack 1~3ms；sub 短而紧；每发随机变体。
// 全部 Web Audio 实时合成，无音频文件；带分类总线、温和饱和、距离/方位空间化、随机变体与节流。

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.bus = {};
    this.noiseBuf = null;
    this.reverb = null;
    this.volume = 0.45;
    this.last = new Map();
  }

  // 首次用户手势后调用。幂等，重复调用只恢复挂起的上下文。
  boot() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = this.ctx = new AC();

      // 主总线 -> 压缩限幅 -> 输出，避免密集战斗时削波
      const master = this.master = ctx.createGain();
      master.gain.value = this.volume;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.003;
      comp.release.value = 0.18;
      master.connect(comp).connect(ctx.destination);

      // 温和饱和：只作用于世界音效总线，给枪声/冲击增加厚度与响度，不碰 UI 音
      const shaper = ctx.createWaveShaper();
      const n = 1024, curve = new Float32Array(n), k = 1.7;
      for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * 2 - 1;
        curve[i] = Math.tanh(x * k) / Math.tanh(k);
      }
      shaper.curve = curve;
      shaper.oversample = '2x';

      // 分类总线：玩家/世界音效、界面反馈、环境
      for (const [name, level] of [['sfx', 1], ['ui', 0.72], ['ambient', 0.4]]) {
        const g = ctx.createGain();
        g.gain.value = level;
        if (name === 'sfx') g.connect(shaper).connect(master);
        else g.connect(master);
        this.bus[name] = g;
      }

      // 程序生成混响脉冲响应：少量早期反射抽头 + 指数衰减扩散尾，避免纯噪声的"嘶嘶"感
      const len = Math.floor(ctx.sampleRate * 0.5);
      const ir = ctx.createBuffer(2, len, ctx.sampleRate);
      const taps = [[0.011, 0.5], [0.019, 0.38], [0.031, 0.3], [0.047, 0.22], [0.063, 0.16]];
      for (let c = 0; c < 2; c++) {
        const d = ir.getChannelData(c);
        for (const [dt, amp] of taps) {
          const i = Math.floor(dt * ctx.sampleRate);
          if (i < len) d[i] += amp * (c ? -1 : 1);
        }
        for (let i = 0; i < len; i++) {
          const u = i / len;
          d[i] += (Math.random() * 2 - 1) * Math.pow(1 - u, 2.6) * 0.6;
        }
      }
      const rev = ctx.createConvolver();
      rev.buffer = ir;
      const revGain = ctx.createGain();
      revGain.gain.value = 0.25;
      rev.connect(revGain).connect(master);
      this.reverb = rev;

      // 复用白噪声源，每次触发随机起点以避免重复感
      const nb = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const nd = nb.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      this.noiseBuf = nb;

      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch {
      this.ctx = null;
    }
  }

  setVolume(v) {
    this.volume = clamp(Number(v) || 0, 0, 1);
    if (this.master) this.master.gain.value = this.volume;
  }

  _env(g, t, dur, peak, attack) {
    const p = Math.max(0.0002, peak);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(p, t + Math.max(0.0005, attack));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  _route(node, o) {
    const ctx = this.ctx;
    let tail = node;
    if (o.lp) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.lp;
      tail.connect(f);
      tail = f;
    }
    if (o.hp) {
      const f = ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = o.hp;
      tail.connect(f);
      tail = f;
    }
    if (o.pan) {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(o.pan, -1, 1);
      tail.connect(p);
      tail = p;
    }
    tail.connect(this.bus[o.bus] || this.bus.sfx);
    if (o.send && this.reverb) {
      const sg = ctx.createGain();
      sg.gain.value = clamp(o.send, 0, 1);
      tail.connect(sg).connect(this.reverb);
    }
  }

  // 振荡器：默认固定音高，只有显式传 to 才滑音（本作音效几乎不用，滑音是卡通感来源）
  tone(t, o) {
    const ctx = this.ctx;
    const dur = o.dur || 0.1;
    const osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    const f0 = Math.max(20, o.freq || 440);
    osc.frequency.setValueAtTime(f0, t);
    if (o.to && o.to !== o.freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
    const g = ctx.createGain();
    this._env(g, t, dur, o.gain ?? 0.2, o.attack ?? 0.002);
    osc.connect(g);
    this._route(g, o);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  // 噪声：freq->to 是滤波器频率扫描（枪声主体的"rho"感来自这里，不是音高滑移）
  noise(t, o) {
    const ctx = this.ctx;
    const dur = o.dur || 0.1;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = o.type || 'bandpass';
    const f0 = Math.max(30, o.freq || 1200);
    f.frequency.setValueAtTime(f0, t);
    if (o.to && o.to !== o.freq) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.to), t + dur);
    f.Q.value = o.q ?? 1;
    const g = ctx.createGain();
    this._env(g, t, dur, o.gain ?? 0.2, o.attack ?? 0.002);
    src.connect(f).connect(g);
    this._route(g, o);
    src.start(t, Math.random() * Math.max(0.01, this.noiseBuf.duration - 0.05));
    src.stop(t + dur + 0.02);
  }

  // 距离衰减 + 相对朝向声像 + 高频滚降 + 楼层遮挡
  spatial(pos, listener, yaw) {
    if (!pos || !listener || !Number.isFinite(pos.x) || !Number.isFinite(listener.x)) return { pan: 0, gain: 1, lp: 0 };
    const dx = pos.x - listener.x, dy = (pos.y || 0) - (listener.y || 0), dz = pos.z - listener.z;
    const dist = Math.hypot(dx, dy, dz);
    const sy = Math.sin(yaw || 0), cy = Math.cos(yaw || 0);
    const panDot = dx * cy - dz * sy;          // 右向量 (cos, -sin)
    const fwdDot = -(dx * sy + dz * cy);       // 前向量 (-sin, -cos)，与 aim() 一致
    const pan = clamp(panDot / Math.max(dist, 0.01) * 1.25, -1, 1);
    let gain = 1 / (1 + Math.pow(dist / 11, 1.7));
    let lp = dist < 5 ? 20000 : Math.max(650, 20000 - (dist - 5) * 1200);
    if (Math.abs(dy) > 2.5) lp = Math.min(lp, 1300);
    // 后方声源：头部遮蔽，略降音量并衰减高频，让前后也能分辨（不仅左右）
    const fwd = dist > 0.01 ? fwdDot / dist : 1;
    if (fwd < -0.15) {
      const rear = Math.min(1, (-fwd - 0.15) / 0.85);
      gain *= 1 - 0.2 * rear;
      lp = Math.min(lp, 18000 - 7000 * rear);
    }
    return { pan, gain, lp };
  }

  _mix(o, sp) {
    const r = { ...o };
    r.gain = (o.gain ?? 0.2) * sp.gain;
    r.pan = clamp((o.pan ?? 0) + sp.pan, -1, 1);
    if (o.lp && sp.lp) r.lp = Math.min(o.lp, sp.lp);
    else if (!o.lp && sp.lp) r.lp = sp.lp;
    if (sp.lp && sp.lp < 3000) r.send = (o.send ?? 0) + 0.12;
    return r;
  }

  play(name, opt = {}) {
    if (!this.ctx || this.ctx.state !== 'running' || this.volume <= 0) return;
    const throttle = { shot: 25, enemyShot: 55, hit: 45, hurt: 80, impact: 35, pop: 28, death: 120, pickup: 100, shield: 90, step: 55, break: 55, swing: 60, beam: 80, kill: 120 }[name] || 0;
    if (throttle) {
      const c = clock(), prev = this.last.get(name) || 0;
      if (c - prev < throttle) return;
      this.last.set(name, c);
    }
    const t = this.ctx.currentTime + 0.001;
    const sp = opt.pos && opt.listener ? this.spatial(opt.pos, opt.listener, opt.yaw) : { pan: 0, gain: 1, lp: 0 };
    const M = o => this._mix(o, sp);
    const rnd = (a, b) => a + Math.random() * (b - a);

    switch (name) {
      case 'shot': {
        const w = opt.w | 0;
        if (w === 2) {
          // 短刀：挥砍破空是噪声频率上扫（物理上合理），不是振荡器滑音
          this.noise(t, M({ dur: 0.16, gain: 0.14, type: 'bandpass', freq: 700, to: 2600, q: 0.9, attack: 0.035 }));
          this.noise(t + 0.02, M({ dur: 0.05, gain: 0.06, type: 'highpass', freq: 3400, attack: 0.0006 }));
          break;
        }
        const heavy = w === 1;
        // crack：极短高通噪声瞬态，锐利 attack，提供"啪"的打击感
        this.noise(t, M({ dur: heavy ? 0.055 : 0.035, gain: (heavy ? 0.55 : 0.42) * rnd(0.92, 1.08), type: 'highpass', freq: rnd(2200, 2600), q: 0.7, attack: 0.0006 }));
        // mech：枪机机械咔哒，让枪像真实机械而非一团噪声
        this.noise(t + 0.004, M({ dur: 0.02, gain: 0.1, type: 'bandpass', freq: rnd(2600, 3200), q: 1.6, attack: 0.0006 }));
        // punch：固定低频正弦短促冲击，不滑音，短而紧避免糊
        this.tone(t, M({ freq: heavy ? 78 : 105, type: 'sine', dur: heavy ? 0.14 : 0.095, gain: (heavy ? 0.42 : 0.3) * rnd(0.92, 1.08), attack: 0.001 }));
        // body：带通噪声中频下扫，给厚实感（频率扫描不是音高滑移）
        this.noise(t, M({ dur: heavy ? 0.16 : 0.1, gain: heavy ? 0.24 : 0.16, type: 'bandpass', freq: heavy ? 1500 : 1900, to: heavy ? 380 : 520, q: 0.8, attack: 0.001, send: heavy ? 0.35 : 0.18 }));
        // tail：低通噪声 + 混响尾音，区分室内外空间
        this.noise(t, M({ dur: heavy ? 0.55 : 0.24, gain: heavy ? 0.16 : 0.075, type: 'lowpass', freq: heavy ? 340 : 480, q: 0.6, send: heavy ? 0.5 : 0.28 }));
        // 弹壳落地：仅玩家自己听到
        if (opt.self !== false) {
          const d = heavy ? 0.2 : 0.13;
          this.noise(t + d, M({ dur: 0.02, gain: 0.05, type: 'highpass', freq: rnd(4200, 5200), attack: 0.0006 }));
          this.tone(t + d + 0.005, M({ freq: rnd(1900, 2300), type: 'triangle', dur: 0.035, gain: 0.025, attack: 0.001 }));
        }
        break;
      }
      case 'enemyShot': {
        // 敌方枪声：更闷更短更弱，无滑音，保持方位警示但不压过玩家
        this.noise(t, M({ dur: 0.04, gain: 0.2, type: 'highpass', freq: rnd(1600, 2100), q: 0.7, attack: 0.0006 }));
        this.tone(t, M({ freq: 88, type: 'sine', dur: 0.09, gain: 0.16, attack: 0.001 }));
        this.noise(t, M({ dur: 0.14, gain: 0.12, type: 'bandpass', freq: 1400, to: 450, q: 0.8, send: 0.18 }));
        break;
      }
      case 'hit': {
        // 命中确认：短促干净的高频 tick，无滑音；弱点加第二声更高的 tick
        const weak = !!opt.weak;
        this.noise(t, M({ dur: 0.012, gain: weak ? 0.1 : 0.075, type: 'highpass', freq: 5200, attack: 0.0005 }));
        this.tone(t, M({ freq: weak ? 1500 : 1180, type: 'sine', dur: 0.045, gain: weak ? 0.1 : 0.07, attack: 0.001 }));
        if (weak) this.tone(t + 0.025, M({ freq: 1980, type: 'sine', dur: 0.035, gain: 0.05, attack: 0.001 }));
        break;
      }
      case 'hurt': {
        // 玩家受伤：低频 thud + 肌体闷噪，固定音高不滑
        this.tone(t, M({ freq: 82, type: 'sine', dur: 0.16, gain: 0.3, attack: 0.001 }));
        this.noise(t, M({ dur: 0.11, gain: 0.18, type: 'lowpass', freq: 560, q: 0.7 }));
        this.noise(t, M({ dur: 0.05, gain: 0.07, type: 'bandpass', freq: 1600, q: 1.2 }));
        break;
      }
      case 'death': {
        // 目标击破：固定低频冲击 + 噪声下扫 + 混响尾；精英更厚重
        const big = !!opt.elite;
        this.noise(t, M({ dur: 0.03, gain: big ? 0.22 : 0.14, type: 'highpass', freq: 2800, attack: 0.0006 }));
        this.tone(t, M({ freq: big ? 58 : 82, type: 'sine', dur: big ? 0.26 : 0.16, gain: big ? 0.38 : 0.24, attack: 0.001 }));
        this.noise(t, M({ dur: big ? 0.42 : 0.24, gain: big ? 0.26 : 0.16, type: 'bandpass', freq: big ? 1100 : 1500, to: big ? 220 : 320, q: 0.7, send: big ? 0.5 : 0.32 }));
        if (big) this.noise(t + 0.05, M({ dur: 0.3, gain: 0.12, type: 'lowpass', freq: 400, send: 0.45 }));
        break;
      }
      case 'pickup': {
        // 拾取：短促金属咔哒 + 轻脆点缀，不是大三和弦琶音
        this.noise(t, M({ dur: 0.03, gain: 0.1, type: 'bandpass', freq: 2400, q: 1.6, bus: 'ui', attack: 0.0006 }));
        this.noise(t + 0.055, M({ dur: 0.035, gain: 0.085, type: 'bandpass', freq: 3100, q: 1.6, bus: 'ui', attack: 0.0006 }));
        this.tone(t + 0.01, M({ freq: 1180, type: 'triangle', dur: 0.045, gain: 0.045, attack: 0.001, bus: 'ui' }));
        break;
      }
      case 'impact': {
        // 弹着点：短促中频撞击 + 低频顿感，无振荡器滑音
        this.noise(t, M({ dur: 0.035, gain: 0.13, type: 'bandpass', freq: rnd(1300, 1700), q: 1, attack: 0.0006 }));
        this.noise(t, M({ dur: 0.05, gain: 0.06, type: 'lowpass', freq: 400, q: 0.7 }));
        break;
      }
      case 'pop': {
        // 泡泡破裂：短促清脆的“啵”声，固定音高不滑音
        this.tone(t, M({ freq: 640, type: 'sine', dur: 0.055, gain: 0.13, attack: 0.001 }));
        this.tone(t + 0.012, M({ freq: 960, type: 'triangle', dur: 0.04, gain: 0.06, attack: 0.001 }));
        this.noise(t, M({ dur: 0.035, gain: 0.08, type: 'highpass', freq: 2600, attack: 0.0006 }));
        break;
      }
      case 'break': {
        // 掩体/物件破碎：宽频爆裂 + 短促高频碎片
        this.noise(t, M({ dur: 0.2, gain: 0.22, type: 'bandpass', freq: 1700, to: 500, q: 0.7, send: 0.25, attack: 0.001 }));
        for (let i = 0; i < 3; i++) this.noise(t + 0.02 + i * 0.035, M({ dur: 0.03, gain: 0.05, type: 'highpass', freq: rnd(2800, 4200), attack: 0.0006 }));
        break;
      }
      case 'shield': {
        // 护盾/格挡：金属撞击 + 短促泛音振铃，无方波滑音
        this.noise(t, M({ dur: 0.03, gain: 0.14, type: 'bandpass', freq: 2400, q: 1.2, attack: 0.0006 }));
        this.tone(t, M({ freq: 520, type: 'triangle', dur: 0.12, gain: 0.1, attack: 0.001 }));
        this.tone(t + 0.01, M({ freq: 780, type: 'sine', dur: 0.16, gain: 0.05, attack: 0.001 }));
        break;
      }
      case 'reload': {
        // 换弹三段：退弹匣 -> 上弹匣 -> 拉栓，纯噪声机械声，按换弹时长缩放
        const dur = opt.dur || 1.05;
        this.noise(t, M({ dur: 0.035, gain: 0.11, type: 'bandpass', freq: 900, q: 1.8, attack: 0.0006 }));
        this.noise(t + dur * 0.34, M({ dur: 0.06, gain: 0.13, type: 'bandpass', freq: 1400, to: 800, q: 1.4, attack: 0.001 }));
        this.noise(t + dur * 0.68, M({ dur: 0.09, gain: 0.12, type: 'bandpass', freq: 2000, to: 900, q: 1.8, attack: 0.001 }));
        this.noise(t + dur * 0.68 + 0.08, M({ dur: 0.02, gain: 0.08, type: 'highpass', freq: 3600, attack: 0.0006 }));
        break;
      }
      case 'step': {
        // 脚步：按材质区分。水泥闷击、金属振铃、积水飞溅、沙地摩擦；kind 区分怪物体型（爬怪轻快、精英沉重、首领顿地）
        const mat = opt.mat || 'concrete', kind = opt.kind || '';
        const lite = kind === 'crawler', big = kind === 'boss';
        const loud = (opt.loud ?? 1) * (lite ? 0.62 : big ? 1.35 : kind ? 1.02 : 1);
        if (mat === 'water') {
          this.noise(t, M({ dur: lite ? 0.06 : big ? 0.16 : 0.12, gain: 0.1 * loud, type: 'bandpass', freq: lite ? 2800 : 2200, to: big ? 500 : 900, q: 0.8, attack: lite ? 0.002 : 0.004 }));
          this.noise(t + 0.05, M({ dur: 0.08, gain: 0.05 * loud, type: 'highpass', freq: 3400 }));
        } else {
          const base = mat === 'metal' ? 1900 : mat === 'sand' ? 700 : 1100;
          const f = lite ? base * 1.7 : big ? base * 0.55 : base;
          this.noise(t, M({ dur: lite ? 0.04 : big ? 0.13 : 0.07, gain: 0.09 * loud, type: 'lowpass', freq: f, q: 0.6, attack: 0.001 }));
          this.tone(t, M({ freq: lite ? 210 : big ? 50 : mat === 'metal' ? 180 : 95, type: 'sine', dur: lite ? 0.03 : big ? 0.13 : 0.045, gain: (lite ? 0.028 : 0.04) * loud, attack: 0.001 }));
          if (mat === 'metal') this.tone(t + 0.01, M({ freq: lite ? 1850 : 1350, type: 'sine', dur: 0.11, gain: 0.016 * loud, attack: 0.001 }));
        }
        break;
      }
      case 'jump': {
        // 跳跃发力/布料摩擦：噪声上扫 whoosh
        this.noise(t, M({ dur: 0.09, gain: 0.06, type: 'bandpass', freq: 900, to: 1500, q: 0.8, attack: 0.006 }));
        break;
      }
      case 'land': {
        this.noise(t, M({ dur: 0.1, gain: 0.11, type: 'lowpass', freq: 520, q: 0.6, attack: 0.001 }));
        this.tone(t, M({ freq: 90, type: 'sine', dur: 0.12, gain: 0.12, attack: 0.001 }));
        break;
      }
      case 'slide': {
        this.noise(t, M({ dur: 0.45, gain: 0.1, type: 'bandpass', freq: 1400, to: 420, q: 0.7, attack: 0.05 }));
        this.tone(t, M({ freq: 75, type: 'sine', dur: 0.22, gain: 0.05, attack: 0.02 }));
        break;
      }
      case 'heal': {
        // 治疗：开包机械声 + 两声轻脆 tick，无正弦上滑音
        this.noise(t, M({ dur: 0.04, gain: 0.08, type: 'bandpass', freq: 1800, q: 1.4, bus: 'ui', attack: 0.0006 }));
        this.tone(t + 0.02, M({ freq: 880, type: 'triangle', dur: 0.055, gain: 0.07, attack: 0.001, bus: 'ui' }));
        this.tone(t + 0.075, M({ freq: 1170, type: 'triangle', dur: 0.06, gain: 0.055, attack: 0.001, bus: 'ui' }));
        break;
      }
      case 'switch': {
        // 切枪：短促机械 clack
        this.noise(t, M({ dur: 0.025, gain: 0.08, type: 'bandpass', freq: 1800, q: 1.6, attack: 0.0006 }));
        this.noise(t + 0.02, M({ dur: 0.02, gain: 0.05, type: 'highpass', freq: 3200, attack: 0.0006 }));
        break;
      }
      case 'ui': {
        // 界面点击：极短干净的固定音高 tick，无滑音
        this.tone(t, M({ freq: 1000, type: 'sine', dur: 0.03, gain: 0.05, attack: 0.001, bus: 'ui' }));
        break;
      }
      case 'stage': {
        // 关卡切换：低沉和弦 stab（同时发声），不是上行琶音
        [294, 392].forEach(f => this.tone(t, M({ freq: f, type: 'triangle', dur: 0.4, gain: 0.07, attack: 0.02, send: 0.3, bus: 'ui' })));
        break;
      }
      case 'victory': {
        // 胜利：短促和弦 stab，保留仪式感但去掉八音盒式上行琶音
        [262, 330, 392].forEach(f => this.tone(t, M({ freq: f, type: 'triangle', dur: 0.55, gain: 0.075, attack: 0.02, send: 0.4, bus: 'ui' })));
        break;
      }
      case 'defeat': {
        // 失败：低沉和弦 stab，不是下行小调琶音
        [196, 262].forEach(f => this.tone(t, M({ freq: f, type: 'triangle', dur: 0.6, gain: 0.08, attack: 0.03, send: 0.35, bus: 'ui' })));
        break;
      }
      case 'swing': {
        // 敌方近战挥击破空：噪声上扫，重型怪更低更厚，给玩家预警
        const heavy = !!opt.heavy;
        this.noise(t, M({ dur: heavy ? 0.2 : 0.14, gain: heavy ? 0.16 : 0.11, type: 'bandpass', freq: heavy ? 320 : 620, to: heavy ? 1300 : 2400, q: 0.9, attack: 0.03 }));
        this.noise(t + 0.03, M({ dur: 0.04, gain: 0.05, type: 'highpass', freq: 3200, attack: 0.0008 }));
        break;
      }
      case 'beam': {
        // 精英链接护盾：短促电流嗡鸣，无滑音
        this.noise(t, M({ dur: 0.2, gain: 0.1, type: 'bandpass', freq: 900, to: 1900, q: 2.4, attack: 0.01, send: 0.25 }));
        this.tone(t, M({ freq: 220, type: 'triangle', dur: 0.18, gain: 0.05, attack: 0.02 }));
        break;
      }
      case 'kill': {
        // 击倒玩家确认：干净的低频顿击 + 短高频 tick，区别于普通命中
        this.noise(t, M({ dur: 0.02, gain: 0.1, type: 'highpass', freq: 3000, attack: 0.0005 }));
        this.tone(t, M({ freq: 520, type: 'triangle', dur: 0.09, gain: 0.09, attack: 0.001, bus: 'ui' }));
        this.tone(t, M({ freq: 110, type: 'sine', dur: 0.14, gain: 0.14, attack: 0.001, bus: 'ui' }));
        break;
      }
      case 'boss': {
        // 首领登场：低频轰鸣 + 噪声下扫，无锯齿/方波滑音
        this.tone(t, M({ freq: 62, type: 'sine', dur: 0.9, gain: 0.2, attack: 0.06, send: 0.45, bus: 'ui' }));
        this.noise(t, M({ dur: 0.7, gain: 0.14, type: 'lowpass', freq: 320, to: 140, q: 0.6, attack: 0.08, send: 0.4, bus: 'ui' }));
        this.tone(t + 0.1, M({ freq: 93, type: 'triangle', dur: 0.7, gain: 0.07, attack: 0.1, bus: 'ui' }));
        break;
      }
    }
  }
}
