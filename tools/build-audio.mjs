// Offline DSP sample-library builder for the Web FPS audio engine.
// Run: node tools/build-audio.mjs
// Outputs: audio/sfx/*.wav (mono / 16-bit PCM / 32000 Hz) and audio/manifest.json
// Everything is generated from a fixed-seed PRNG: byte-identical on every run.
// No external dependencies, no network, no source assets.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const AUDIO_DIR = path.join(ROOT, 'audio');
// Optional output root (for reproducible-build verification without touching the
// live library): node tools/build-audio.mjs /tmp/audio-out
const OUT_DIR = process.argv[2] ? path.resolve(process.argv[2]) : AUDIO_DIR;
const SFX_DIR = path.join(OUT_DIR, 'sfx');
const MANIFEST_PATH = path.join(OUT_DIR, 'manifest.json');

const SR = 32000;
const TAU = Math.PI * 2;
const PEAK_SHORT = Math.pow(10, -1 / 20);   // -1.0 dBFS
const PEAK_LOOP = Math.pow(10, -6 / 20);    // -6.0 dBFS
const METAL_RATIOS = [1, 1.41, 1.93, 2.37, 2.83, 3.42, 4.11, 4.87, 5.63, 6.41];

const s = (v) => Math.round(v * SR);
const m = (v) => Math.round(v * SR / 1000);
const clamp = (v, a, b) => (v < a ? a : (v > b ? b : v));
const buf = (n) => new Float64Array(Math.max(1, Math.floor(n)));
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- PRNG -----
function hash32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rr = (rng, lo, hi) => lo + (hi - lo) * rng();
const rj = (rng, base, frac) => base * (1 + frac * (rng() * 2 - 1));
function rngFor(key, variant) {
  return mulberry32(hash32('fps-audio-v1/' + key + '/' + variant));
}

// --------------------------------------------------------------- buffers ----
function addInto(dst, src, off = 0, gain = 1) {
  let si = 0, di = Math.round(off);
  if (di < 0) { si = -di; di = 0; }
  for (; si < src.length && di < dst.length; si++, di++) dst[di] += src[si] * gain;
  return dst;
}
function scale(x, g) {
  for (let i = 0; i < x.length; i++) x[i] *= g;
  return x;
}
function white(rng, n) {
  const x = buf(n);
  for (let i = 0; i < n; i++) x[i] = rng() * 2 - 1;
  return x;
}
function pink(rng, n) {
  const x = buf(n);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < n; i++) {
    const w = rng() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.96900 * b2 + w * 0.1538520;
    b3 = 0.86650 * b3 + w * 0.3104856;
    b4 = 0.55000 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.0168980;
    x[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
  }
  return x;
}
function smoothRand(n, rng, stepMs) {
  const step = Math.max(1, m(stepMs));
  const y = buf(n);
  let a = rng(), b = rng();
  for (let i = 0; i < n; i++) {
    if (i > 0 && i % step === 0) { a = b; b = rng(); }
    y[i] = lerp(a, b, (i % step) / step);
  }
  return y;
}

// ------------------------------------------------------------- envelopes ----
function envPerc(n, attack, tau, preDelay = 0) {
  const e = buf(n);
  const a = Math.max(1, Math.round(attack * SR));
  const pd = Math.round(preDelay * SR);
  const dec = Math.exp(-1 / (Math.max(1e-6, tau) * SR));
  for (let i = 0; i < n; i++) {
    const j = i - pd;
    if (j < 0) { e[i] = 0; continue; }
    const atk = j < a ? (j + 1) / a : 1;
    const d = j < a ? 1 : Math.pow(dec, j - a);
    e[i] = atk * d;
  }
  return e;
}
function envADSR(n, a, d, sus, r, hold = 0) {
  const e = buf(n);
  const A = Math.max(1, s(a)), D = Math.max(1, s(d));
  const H = s(hold), R = Math.max(1, s(r));
  const startR = Math.max(0, n - R);
  for (let i = 0; i < n; i++) {
    let v;
    if (i < A) v = (i + 1) / A;
    else if (i < A + D) v = 1 - (1 - sus) * (i - A) / D;
    else v = sus;
    if (i > A + H && i > startR) v *= Math.max(0, (n - 1 - i) / R);
    e[i] = clamp(v, 0, 1);
  }
  return e;
}
function applyEnv(x, e) {
  const n = Math.min(x.length, e.length);
  for (let i = 0; i < n; i++) x[i] *= e[i];
  for (let i = n; i < x.length; i++) x[i] = 0;
  return x;
}
function fadeShort(x, inMs = 0.1, outMs = 1.5) {
  const n = x.length;
  const A = clamp(m(inMs), 1, Math.floor(n / 4));
  const B = clamp(m(outMs), 1, Math.floor(n / 4));
  for (let i = 0; i < A; i++) x[i] *= (i + 1) / A;
  for (let i = 0; i < B; i++) x[n - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * (i + 1) / B);
  return x;
}

// --------------------------------------------------------------- filters ----
function onePole(x, fc, type = 'lp') {
  const a = Math.exp(-TAU * clamp(fc, 10, SR * 0.49) / SR);
  const y = buf(x.length);
  let lp = 0;
  for (let i = 0; i < x.length; i++) {
    lp = (1 - a) * x[i] + a * lp;
    y[i] = type === 'hp' ? x[i] - lp : lp;
  }
  return y;
}
function coeffs(type, f0, Q, gainDb) {
  const f = clamp(f0, 20, SR * 0.45);
  const q = clamp(Q, 0.1, 24);
  const w0 = TAU * f / SR, cw = Math.cos(w0), sw = Math.sin(w0), al = sw / (2 * q);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'lp') { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = (1 - cw) / 2; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; }
  else if (type === 'hp') { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = (1 + cw) / 2; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; }
  else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; }
  else if (type === 'notch') { b0 = 1; b1 = -2 * cw; b2 = 1; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; }
  else if (type === 'peak') {
    const A = Math.pow(10, gainDb / 40);
    b0 = 1 + al * A; b1 = -2 * cw; b2 = 1 - al * A;
    a0 = 1 + al / A; a1 = -2 * cw; a2 = 1 - al / A;
  } else if (type === 'ls') {
    const A = Math.pow(10, gainDb / 40), sq = 2 * Math.sqrt(A) * al;
    b0 = A * ((A + 1) - (A - 1) * cw + sq); b1 = 2 * A * ((A - 1) - (A + 1) * cw);
    b2 = A * ((A + 1) - (A - 1) * cw - sq);
    a0 = (A + 1) + (A - 1) * cw + sq; a1 = -2 * ((A - 1) + (A + 1) * cw); a2 = (A + 1) + (A - 1) * cw - sq;
  } else {
    const A = Math.pow(10, gainDb / 40), sq = 2 * Math.sqrt(A) * al;
    b0 = A * ((A + 1) + (A - 1) * cw + sq); b1 = -2 * A * ((A - 1) + (A + 1) * cw);
    b2 = A * ((A + 1) + (A - 1) * cw - sq);
    a0 = (A + 1) - (A - 1) * cw + sq; a1 = 2 * ((A - 1) - (A + 1) * cw); a2 = (A + 1) - (A - 1) * cw - sq;
  }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}
// f0 may be a number or a function of normalized position (0..1) -> swept filter.
function biquad(x, type, f0, Q = 0.707, gainDb = 0) {
  const n = x.length;
  const y = buf(n);
  const isFn = typeof f0 === 'function';
  const step = 16;
  const cNow = new Float64Array(5);
  let cA = coeffs(type, isFn ? f0(0) : f0, Q, gainDb);
  let cB = cA;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < n; i++) {
    if (isFn && i % step === 0) {
      cA = cB.slice();
      cB = coeffs(type, f0((i + step) / Math.max(1, n - 1)), Q, gainDb);
    }
    if (isFn) {
      const t = (i % step) / step;
      for (let k = 0; k < 5; k++) cNow[k] = lerp(cA[k], cB[k], t);
    } else {
      for (let k = 0; k < 5; k++) cNow[k] = cA[k];
    }
    const v = cNow[0] * x[i] + cNow[1] * x1 + cNow[2] * x2 - cNow[3] * y1 - cNow[4] * y2;
    y2 = y1; y1 = v; x2 = x1; x1 = x[i];
    y[i] = v;
  }
  return y;
}
function allpass(x, delay, g) {
  const d = Math.max(1, Math.round(delay));
  const y = buf(x.length);
  const line = new Float64Array(d);
  let idx = 0;
  for (let i = 0; i < x.length; i++) {
    const v = line[idx];
    const out = -g * x[i] + v;
    line[idx] = x[i] + g * out;
    idx = (idx + 1) % d;
    y[i] = out;
  }
  return y;
}

// --------------------------------------------------- FFT / spectral shape ----
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -TAU / len, wr = Math.cos(ang), wi = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < half; k++) {
        const ur = re[i + k], ui = im[i + k];
        const a = i + k + half;
        const vr = re[a] * cr - im[a] * ci;
        const vi = re[a] * ci + im[a] * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi;
        re[a] = ur - vr; im[a] = ui - vi;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}
function ifft(re, im) {
  const n = re.length;
  for (let i = 0; i < n; i++) im[i] = -im[i];
  fft(re, im);
  for (let i = 0; i < n; i++) { re[i] /= n; im[i] = -im[i] / n; }
}
// Overlap-add STFT magnitude shaping; gainFn(hz) -> linear gain.
function spectralShape(x, gainFn, N = 1024) {
  const n = x.length;
  const hop = n < 32768 ? 256 : 512;
  const out = buf(n), norm = buf(n);
  const win = new Float64Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(TAU * i / N);
  const g = new Float64Array(N / 2 + 1);
  for (let k = 0; k <= N / 2; k++) g[k] = clamp(gainFn(k * SR / N), 0, 8);
  for (let p = 0; p < n; p += hop) {
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const idx = p + i;
      if (idx < n) { re[i] = x[idx] * win[i]; norm[idx] += win[i] * win[i]; }
    }
    fft(re, im);
    for (let k = 0; k <= N / 2; k++) {
      const gg = g[k];
      re[k] *= gg; im[k] *= gg;
      if (k > 0 && k < N / 2) { re[N - k] *= gg; im[N - k] *= gg; }
    }
    ifft(re, im);
    for (let i = 0; i < N; i++) {
      const idx = p + i;
      if (idx < n) out[idx] += re[i] * win[i];
    }
  }
  for (let i = 0; i < n; i++) out[i] = norm[i] > 1e-9 ? out[i] / norm[i] : 0;
  return out;
}
const tiltCurve = (tiltDbPerOct, lpHz = 14000, hpHz = 20) => (f) => {
  const hz = clamp(f, 20, 15000);
  let g = Math.pow(10, (tiltDbPerOct * Math.log2(hz / 1000)) / 20);
  if (hz > lpHz) g *= Math.exp(-(hz - lpHz) / Math.max(200, lpHz * 0.6));
  if (hz < hpHz) g *= Math.max(0.02, hz / hpHz);
  return g;
};
function bandEQ(x, bands) {
  let y = x;
  for (const b of bands) y = biquad(y, b[0], b[1], b[2] || 0.8, b[3] || 0);
  return y;
}

// ------------------------------------------------------ modal synthesis -----
// Damped sinusoids at fixed frequencies (no pitch glide).
function modal(n, partials) {
  const x = buf(n);
  for (const p of partials) {
    const f = clamp(p.f, 20, SR * 0.45);
    const w = TAU * f / SR;
    const cr = Math.cos(w), ci = Math.sin(w);
    let zr = Math.cos(p.ph || 0), zi = Math.sin(p.ph || 0);
    let a = p.a;
    const dec = Math.exp(-1 / (Math.max(1e-5, p.tau) * SR));
    for (let i = 0; i < n; i++) {
      x[i] += a * zi;
      const nr = zr * cr - zi * ci;
      zi = zr * ci + zi * cr; zr = nr;
      a *= dec;
    }
  }
  return x;
}
function metalPartials(baseF, count, tau, rng, spread = 0.03) {
  const out = [];
  for (let k = 0; k < count; k++) {
    out.push({
      f: baseF * METAL_RATIOS[k % METAL_RATIOS.length] * rj(rng, 1, spread),
      a: rr(rng, 0.55, 1) / Math.pow(1 + k, 0.6),
      tau: tau * rr(rng, 0.55, 1.25) / (1 + k * 0.18),
      ph: rng() * TAU,
    });
  }
  return out;
}
function saturate(x, drive = 1.5, mix = 1) {
  const d = Math.tanh(drive);
  const y = buf(x.length);
  for (let i = 0; i < x.length; i++) {
    const v = Math.tanh(x[i] * drive) / d;
    y[i] = x[i] * (1 - mix) + v * mix;
  }
  return y;
}
function softClip(x, k = 0.6) {
  const y = buf(x.length);
  for (let i = 0; i < x.length; i++) {
    const v = clamp(x[i], -1.5, 1.5);
    y[i] = v - (k / 3) * v * v * v / 2.25;
  }
  return y;
}

// ------------------------------------------ early reflections + diffuse -----
const ROOMS = {
  hall:        { taps: [11, 17, 26, 38, 54, 73, 101], gain: 0.42, spread: 0.18, tau: 0.26, lp: 6500, hp: 180, diffuse: 1.5, pre: 0.004 },
  forge:       { taps: [7, 12, 19, 27, 41, 58],       gain: 0.50, spread: 0.15, tau: 0.18, lp: 4200, hp: 260, diffuse: 1.3, pre: 0.003 },
  underground: { taps: [13, 22, 34, 49, 71, 97, 133], gain: 0.46, spread: 0.20, tau: 0.42, lp: 3000, hp: 120, diffuse: 1.9, pre: 0.008 },
  outdoor:     { taps: [29, 61, 104, 163],            gain: 0.26, spread: 0.25, tau: 0.16, lp: 5200, hp: 200, diffuse: 0.9, pre: 0.020 },
  tight:       { taps: [4, 7, 11, 16],                gain: 0.32, spread: 0.12, tau: 0.07, lp: 8000, hp: 300, diffuse: 0.8, pre: 0.001 },
};
function reflections(x, roomName, rng, amount = 1) {
  const P = ROOMS[roomName] || ROOMS.hall;
  const n = x.length;
  const wet = buf(n);
  const pre = s(P.pre);
  const bright = biquad(x, 'hp', P.hp, 0.7);
  const dark = biquad(onePole(x, P.lp, 'lp'), 'lp', P.lp, 0.7);
  for (let k = 0; k < P.taps.length; k++) {
    const d = s((P.taps[k] / 1000) * rj(rng, 1, P.spread));
    const g = P.gain * Math.pow(0.72, k) * rj(rng, 1, 0.3);
    const src = k % 2 ? dark : bright;
    addInto(wet, src, d + pre, g);
  }
  // Exponentially decaying diffuse tail driven by an energy follower of the dry signal.
  const env = buf(n);
  const a = Math.exp(-1 / (P.tau * SR));
  let e = 0;
  for (let i = 0; i < n; i++) { e = a * e + (1 - a) * Math.abs(x[i]); env[i] = e; }
  let dn = allpass(onePole(white(rng, n), P.lp * 1.05, 'lp'), rr(rng, 41, 83), 0.55);
  dn = allpass(dn, rr(rng, 17, 37), 0.45);
  dn = biquad(dn, 'hp', P.hp, 0.7);
  for (let i = 0; i < n; i++) wet[i] += dn[i] * env[i] * P.diffuse;
  return scale(wet, amount);
}

// ------------------------------------------------------ loop crossfade ------
// Source has length L+F. Head [0,F) is crossfaded with the continuation [L,L+F),
// so loop end (src[L-1]) joins loop start (src[L]) on a continuous source.
function makeLoop(src, L, F) {
  const y = buf(L);
  for (let i = F; i < L; i++) y[i] = src[i];
  for (let i = 0; i < F; i++) {
    const w = i / F;
    y[i] = src[i] * w + src[L + i] * (1 - w);
  }
  const R = Math.min(m(2), Math.floor(L / 8));
  for (let i = 0; i < R; i++) {
    const w = 0.5 - 0.5 * Math.cos(Math.PI * i / R);
    y[i] *= w; y[L - 1 - i] *= w;
  }
  return y;
}

// ------------------------------------------------------------- gunshots -----
const GUNS = {
  // Bright, short, sharp mechanical action.
  pistol: {
    dur: 0.40, crackMs: 5, crackHP: 3200, crackTau: 0.0022, crackGain: 0.9, crackAt: 0, crackLP: 0,
    boltF: 1750, boltModes: 5, boltTau: 0.013, mechGain: 0.32, bolts: [0.0016, 0.0125], boltGain: 0.5,
    bodyF0: 2700, bodyF1: 680, bodyQ: 0.85, bodyTau: 0.055, sweepSpeed: 2.4, bodyGain: 0.95, tilt: -1.5,
    punchF: 96, punchTau: 0.042, punchGain: 0.85,
    tailLP: 1600, tailTau: 0.075, tailAt: 0.004, tailGain: 0.42, room: 'hall', wet: 0.55, drive: 1.55,
  },
  // Heavier low-mid body, longer mechanical ring and much longer reflection tail.
  sniper: {
    dur: 0.60, crackMs: 8, crackHP: 2500, crackTau: 0.0030, crackGain: 0.95, crackAt: 0, crackLP: 0,
    boltF: 1320, boltModes: 7, boltTau: 0.035, mechGain: 0.5, bolts: [0.0022, 0.019, 0.043], boltGain: 0.6,
    bodyF0: 1800, bodyF1: 420, bodyQ: 0.75, bodyTau: 0.13, sweepSpeed: 1.6, bodyGain: 1.1, tilt: -3.5,
    punchF: 64, punchTau: 0.095, punchGain: 1.15,
    tailLP: 1100, tailTau: 0.24, tailAt: 0.006, tailGain: 0.6, room: 'underground', wet: 1.05, drive: 1.8,
  },
  // Distant: dark, muffled, but retains a recognizable crack and a clear reflection tail.
  distant: {
    dur: 0.55, crackMs: 7, crackHP: 1300, crackTau: 0.0026, crackGain: 0.62, crackAt: 0.006, crackLP: 4800,
    boltF: 980, boltModes: 4, boltTau: 0.014, mechGain: 0.16, bolts: [0.010], boltGain: 0.22,
    bodyF0: 1150, bodyF1: 330, bodyQ: 0.7, bodyTau: 0.12, sweepSpeed: 1.4, bodyGain: 0.95, tilt: -6.5,
    punchF: 78, punchTau: 0.06, punchGain: 0.42,
    tailLP: 700, tailTau: 0.20, tailAt: 0.012, tailGain: 0.55, room: 'outdoor', wet: 1.35, drive: 1.25,
  },
  // Enemy fire: shorter, weaker, tighter, less low-end sustain.
  enemyShot: {
    dur: 0.28, crackMs: 4, crackHP: 3900, crackTau: 0.0016, crackGain: 0.75, crackAt: 0, crackLP: 0,
    boltF: 2150, boltModes: 4, boltTau: 0.008, mechGain: 0.28, bolts: [0.0014, 0.009], boltGain: 0.38,
    bodyF0: 3200, bodyF1: 900, bodyQ: 0.9, bodyTau: 0.032, sweepSpeed: 3.0, bodyGain: 0.85, tilt: -0.5,
    punchF: 112, punchTau: 0.026, punchGain: 0.6,
    tailLP: 2200, tailTau: 0.045, tailAt: 0.003, tailGain: 0.3, room: 'tight', wet: 0.28, drive: 1.35,
  },
};
function gunshot(cfg, rng) {
  const n = s(cfg.dur);
  const out = buf(n);
  // 1) Supersonic crack: high-pass noise transient, attack well below 1 ms.
  {
    const len = m(cfg.crackMs * 2.6);
    let c = biquad(white(rng, len), 'hp', rj(rng, cfg.crackHP, 0.18), 0.8);
    applyEnv(c, envPerc(len, 0.00012, rj(rng, cfg.crackTau, 0.3)));
    if (cfg.crackLP) c = biquad(c, 'lp', rj(rng, cfg.crackLP, 0.15), 0.7);
    addInto(out, c, s(cfg.crackAt), cfg.crackGain * rj(rng, 1, 0.15));
  }
  // 2) Mechanical layer: bolt impulses plus inharmonic resonant modes.
  {
    const parts = [];
    for (let k = 0; k < cfg.boltModes; k++) {
      parts.push({
        f: cfg.boltF * METAL_RATIOS[k % METAL_RATIOS.length] * rj(rng, 1, 0.05),
        a: 0.9 / Math.pow(1 + k, 0.65),
        tau: rj(rng, cfg.boltTau, 0.28) / (1 + k * 0.22),
        ph: rng() * TAU,
      });
    }
    const md = applyEnv(modal(n, parts), envPerc(n, 0.0003, 0.012));
    addInto(out, md, 0, cfg.mechGain);
    for (const t of cfg.bolts) {
      const len = m(3.5);
      const c = biquad(white(rng, len), 'bp', rj(rng, 2600, 0.25), 0.9);
      applyEnv(c, envPerc(len, 0.00008, 0.0009));
      addInto(out, c, s(t * rj(rng, 1, 0.08)), cfg.boltGain * rj(rng, 1, 0.3));
    }
  }
  // 3) Body: bandpass noise with a downward frequency sweep + spectral tilt.
  {
    const f0 = rj(rng, cfg.bodyF0, 0.18), f1 = rj(rng, cfg.bodyF1, 0.18);
    let body = biquad(white(rng, n), 'bp', (u) => f0 * Math.pow(f1 / f0, Math.min(1, u * cfg.sweepSpeed)), rj(rng, cfg.bodyQ, 0.2));
    applyEnv(body, envPerc(n, 0.0004, rj(rng, cfg.bodyTau, 0.25)));
    body = spectralShape(body, tiltCurve(cfg.tilt + rj(rng, 0, 1), cfg.crackLP || 13000));
    addInto(out, body, 0, cfg.bodyGain);
  }
  // 4) Punch: damped low-frequency mode, fixed pitch (no glide).
  {
    const f = rj(rng, cfg.punchF, 0.07);
    const md = modal(n, [
      { f, a: 1, tau: rj(rng, cfg.punchTau, 0.25), ph: 0 },
      { f: f * 2.02, a: 0.32, tau: cfg.punchTau * 0.5, ph: 0.2 },
    ]);
    applyEnv(md, envPerc(n, 0.0006, 0.03));
    addInto(out, md, 0, cfg.punchGain);
  }
  // 5) Tail: low-pass noise + multi-tap reflections with exponential diffuse decay.
  {
    const nz = onePole(white(rng, n), rj(rng, cfg.tailLP, 0.2), 'lp');
    applyEnv(nz, envPerc(n, 0.0012, rj(rng, cfg.tailTau, 0.25)));
    addInto(out, nz, s(rj(rng, cfg.tailAt, 0.3)), cfg.tailGain);
    addInto(out, reflections(out, cfg.room, rng, cfg.wet), 0, 1);
  }
  const y = saturate(out, rj(rng, cfg.drive, 0.12), 0.65);
  fadeShort(y, 0.06, 2.0);
  return y;
}

// ---------------------------------------------------------- material hits ---
function materialHit(mat, opt, rng) {
  const n = s(opt.dur);
  const out = buf(n);
  if (mat === 'concrete') {
    let lp = biquad(white(rng, n), 'lp', rj(rng, opt.lp || 1700, 0.22), 0.8);
    applyEnv(lp, envPerc(n, 0.0004, rj(rng, 0.012, 0.3)));
    addInto(out, lp, 0, 0.8);
    const th = modal(n, [
      { f: rj(rng, opt.f || 165, 0.09), a: 1, tau: rj(rng, 0.02, 0.28), ph: 0 },
      { f: rj(rng, (opt.f || 165) * 1.93, 0.09), a: 0.3, tau: 0.012, ph: 0.7 },
    ]);
    addInto(out, saturate(applyEnv(th, envPerc(n, 0.0005, 0.02)), 1.7, 0.5), 0, 0.95);
    const grit = biquad(white(rng, n), 'hp', rj(rng, 1200, 0.2), 0.7);
    addInto(out, applyEnv(grit, envPerc(n, 0.0002, 0.006)), 0, 0.3);
  } else if (mat === 'metal') {
    const md = modal(n, metalPartials(rj(rng, opt.f || 720, 0.1), opt.modes || 7, opt.tau || 0.075, rng, 0.04));
    addInto(out, applyEnv(md, envPerc(n, 0.0002, 0.09)), 0, 1.0);
    const t = biquad(white(rng, n), 'bp', rj(rng, 3200, 0.25), 1.1);
    addInto(out, applyEnv(t, envPerc(n, 0.0001, 0.003)), 0, 0.55);
    const body = modal(n, [{ f: rj(rng, opt.body || 190, 0.08), a: 1, tau: 0.03, ph: 0 }]);
    addInto(out, applyEnv(body, envPerc(n, 0.0004, 0.025)), 0, 0.55);
  } else if (mat === 'sand') {
    let fr = biquad(white(rng, n), 'bp', (u) => rj(rng, 1450, 0.2) * (1 - 0.45 * u), 0.6);
    const grain = smoothRand(n, rng, rr(rng, 1.1, 2.4));
    for (let i = 0; i < n; i++) fr[i] *= 0.25 + 0.75 * grain[i];
    applyEnv(fr, envPerc(n, 0.002, rj(rng, 0.055, 0.3), 0.001));
    addInto(out, fr, 0, 1.0);
    const low = onePole(white(rng, n), rj(rng, 480, 0.2), 'lp');
    addInto(out, applyEnv(low, envPerc(n, 0.001, 0.02)), 0, 0.4);
  } else if (mat === 'water') {
    let sp = biquad(white(rng, n), 'bp', (u) => rj(rng, 2900, 0.2) * Math.pow(0.45, u), 0.7);
    applyEnv(sp, envPerc(n, 0.0008, rj(rng, 0.055, 0.3)));
    addInto(out, sp, 0, 0.9);
    const hiss = biquad(white(rng, n), 'hp', rj(rng, 3600, 0.2), 0.7);
    addInto(out, applyEnv(hiss, envPerc(n, 0.002, 0.03)), 0, 0.32);
    const drops = opt.drops || 4;
    for (let k = 0; k < drops; k++) {
      const len = m(14);
      const f = rr(rng, 850, 2600);
      const d = modal(len, [{ f, a: 1, tau: 0.004, ph: 0 }]);
      applyEnv(d, envPerc(len, 0.0004, 0.004));
      addInto(out, d, rr(rng, m(6), Math.max(m(7), n - len)), rr(rng, 0.12, 0.3));
    }
    const plop = modal(n, [{ f: rj(rng, 150, 0.1), a: 1, tau: 0.014, ph: 0 }]);
    addInto(out, applyEnv(plop, envPerc(n, 0.0006, 0.014)), 0, 0.28);
  }
  addInto(out, reflections(out, opt.room || 'tight', rng, opt.wet ?? 0.22), 0, 1);
  fadeShort(out, 0.1, 1.2);
  return softClip(out, 0.5);
}

// --------------------------------------------------------------- ticks ------
function tick(cfg, rng) {
  const n = s(cfg.dur);
  const out = buf(n);
  const f = rj(rng, cfg.f, 0.055);
  const md = modal(n, [
    { f, a: 1, tau: rj(rng, cfg.tau, 0.2), ph: 0 },
    { f: f * (cfg.ratio || 2.01), a: cfg.second ?? 0.35, tau: cfg.tau * 0.45, ph: 1.1 },
  ]);
  addInto(out, applyEnv(md, envPerc(n, 0.0002, cfg.tau)), 0, 1);
  const nz = biquad(white(rng, n), 'hp', rj(rng, cfg.noiseHP, 0.2), 0.8);
  addInto(out, applyEnv(nz, envPerc(n, 0.00008, 0.0018)), 0, cfg.noiseGain ?? 0.5);
  if (cfg.thump) {
    const th = modal(n, [{ f: rj(rng, cfg.thumpF, 0.05), a: 1, tau: cfg.thumpTau, ph: 0 }]);
    addInto(out, applyEnv(th, envPerc(n, 0.0005, cfg.thumpTau)), 0, cfg.thumpGain);
  }
  fadeShort(out, 0.05, 0.8);
  return out;
}

// ------------------------------------------------------------ whooshes -----
function whoosh(cfg, rng) {
  const n = s(cfg.dur);
  const out = buf(n);
  const f0 = rj(rng, cfg.f0, 0.2), f1 = rj(rng, cfg.f1, 0.2);
  let air = biquad(white(rng, n), 'bp', (u) => {
    const shape = cfg.up ? Math.sin(Math.PI * Math.min(1, u * cfg.speed)) : u;
    return f0 * Math.pow(f1 / f0, shape);
  }, rj(rng, cfg.q || 0.75, 0.2));
  const swell = buf(n);
  const A = Math.max(1, s(cfg.attack)), R = Math.max(1, s(cfg.release));
  for (let i = 0; i < n; i++) {
    const a = Math.min(1, (i + 1) / A);
    const r = Math.exp(-Math.max(0, i - A) / R);
    swell[i] = a * r;
  }
  applyEnv(air, swell);
  addInto(out, air, 0, 1);
  if (cfg.thump) {
    const th = modal(n, [{ f: rj(rng, cfg.thumpF, 0.08), a: 1, tau: cfg.thumpTau, ph: 0 }]);
    addInto(out, applyEnv(th, envPerc(n, 0.001, cfg.thumpTau)), 0, cfg.thumpGain);
  }
  addInto(out, reflections(out, cfg.room || 'tight', rng, cfg.wet ?? 0.2), 0, 1);
  fadeShort(out, 0.15, 1.5);
  return saturate(out, 1.3, 0.4);
}

// ------------------------------------------------------------ explosion ----
function boom(cfg, rng) {
  const n = s(cfg.dur);
  const out = buf(n);
  {
    const len = m(6);
    const c = biquad(white(rng, len), 'hp', rj(rng, 2400, 0.2), 0.8);
    addInto(out, applyEnv(c, envPerc(len, 0.0001, 0.0018)), 0, 0.8);
  }
  {
    const f = rj(rng, cfg.punchF, 0.06);
    const md = modal(n, [
      { f, a: 1, tau: rj(rng, 0.22, 0.25), ph: 0 },
      { f: f * 1.51, a: 0.4, tau: 0.12, ph: 0.4 },
      { f: f * 2.03, a: 0.22, tau: 0.07, ph: 1.0 },
    ]);
    addInto(out, applyEnv(md, envPerc(n, 0.0015, 0.16)), 0, 1.2);
  }
  {
    const f0 = rj(rng, 5200, 0.18), f1 = rj(rng, 320, 0.18);
    let body = biquad(white(rng, n), 'lp', (u) => f0 * Math.pow(f1 / f0, Math.min(1, u * 1.3)), 0.8);
    applyEnv(body, envPerc(n, 0.002, rj(rng, 0.30, 0.22)));
    body = spectralShape(body, tiltCurve(-4.5));
    addInto(out, body, 0, 1.2);
  }
  for (let k = 0; k < 5; k++) {
    const len = m(rr(rng, 20, 60));
    const d = biquad(white(rng, len), 'bp', rr(rng, 900, 4200), 0.8);
    applyEnv(d, envPerc(len, 0.0005, rr(rng, 0.006, 0.02)));
    addInto(out, d, rr(rng, m(18), n - len - 1), rr(rng, 0.1, 0.3));
  }
  addInto(out, reflections(out, cfg.room, rng, cfg.wet), 0, 1);
  const y = saturate(out, 1.9, 0.7);
  fadeShort(y, 0.06, 3.0);
  return y;
}

// ---------------------------------------------------------- short designs ---
function shortDesign(key, rng) {
  switch (key) {
    case 'mech': {
      const n = s(0.36), out = buf(n);
      const md = modal(n, metalPartials(rj(rng, 340, 0.08), 8, 0.09, rng, 0.05));
      addInto(out, applyEnv(md, envADSR(n, 0.002, 0.16, 0.3, 0.14)), 0, 0.8);
      let servo = biquad(white(rng, n), 'bp', (u) => 900 + 500 * Math.sin(TAU * 3 * u), 1.1);
      addInto(out, applyEnv(servo, envADSR(n, 0.02, 0.1, 0.45, 0.12)), 0, 0.45);
      for (let k = 0; k < 7; k++) {
        const len = m(5);
        const c = biquad(white(rng, len), 'bp', rj(rng, 2100, 0.3), 1.2);
        applyEnv(c, envPerc(len, 0.0001, 0.0012));
        addInto(out, c, s(0.012 + k * 0.042 * rj(rng, 1, 0.08)), rr(rng, 0.25, 0.55));
      }
      addInto(out, reflections(out, 'forge', rng, 0.5), 0, 1);
      fadeShort(out, 0.15, 2.0);
      return saturate(out, 1.4, 0.5);
    }
    case 'crack': {
      const n = s(0.085), out = buf(n);
      const c = biquad(white(rng, n), 'hp', rj(rng, 3600, 0.2), 0.8);
      applyEnv(c, envPerc(n, 0.0001, rj(rng, 0.0022, 0.3)));
      addInto(out, c, 0, 1);
      const sub = modal(n, [{ f: rj(rng, 210, 0.1), a: 1, tau: 0.006 }]);
      addInto(out, applyEnv(sub, envPerc(n, 0.0003, 0.006)), 0, 0.3);
      addInto(out, reflections(out, 'outdoor', rng, 0.7), 0, 1);
      fadeShort(out, 0.05, 1.0);
      return out;
    }
    case 'whizby': {
      const n = s(0.22), out = buf(n);
      let nz = biquad(white(rng, n), 'bp', (u) => 900 * Math.pow(5.5, Math.sin(Math.PI * Math.min(1, u))), 1.4);
      const swell = buf(n);
      for (let i = 0; i < n; i++) swell[i] = Math.pow(Math.sin(Math.PI * i / (n - 1)), 1.6);
      applyEnv(nz, swell);
      addInto(out, nz, 0, 0.9);
      // Fixed-pitch whistle component with amplitude doppler (no cartoon glide).
      const w = modal(n, [{ f: rj(rng, 2100, 0.12), a: 1, tau: 0.2, ph: 0 }]);
      for (let i = 0; i < n; i++) w[i] *= 0.35 * Math.pow(Math.sin(Math.PI * i / (n - 1)), 2);
      addInto(out, w, 0, 0.45);
      addInto(out, reflections(out, 'outdoor', rng, 0.35), 0, 1);
      fadeShort(out, 0.2, 1.5);
      return out;
    }
    case 'hurt': {
      const n = s(0.16), out = buf(n);
      const th = modal(n, [{ f: rj(rng, 92, 0.1), a: 1, tau: 0.055, ph: 0 }]);
      addInto(out, applyEnv(th, envPerc(n, 0.0008, 0.05)), 0, 0.9);
      const nz = biquad(white(rng, n), 'lp', rj(rng, 1400, 0.2), 0.8);
      addInto(out, applyEnv(nz, envPerc(n, 0.001, 0.03)), 0, 0.5);
      const breath = biquad(white(rng, n), 'bp', rj(rng, 700, 0.2), 0.7);
      addInto(out, applyEnv(breath, envADSR(n, 0.01, 0.05, 0.25, 0.06)), 0, 0.3);
      fadeShort(out, 0.1, 1.5);
      return saturate(out, 1.7, 0.6);
    }
    case 'death':
    case 'deathElite': {
      const elite = key === 'deathElite';
      const n = s(elite ? 0.85 : 0.60), out = buf(n);
      const th = modal(n, [{ f: rj(rng, elite ? 62 : 78, 0.07), a: 1, tau: 0.16, ph: 0 }]);
      addInto(out, applyEnv(th, envPerc(n, 0.001, 0.14)), 0, 0.9);
      let air = biquad(white(rng, n), 'lp', (u) => 3200 * Math.pow(0.16, u), 0.8);
      addInto(out, applyEnv(air, envADSR(n, 0.006, 0.2, 0.35, 0.3)), 0, 0.8);
      if (elite) {
        const md = modal(n, metalPartials(rj(rng, 420, 0.1), 7, 0.16, rng, 0.05));
        addInto(out, applyEnv(md, envPerc(n, 0.002, 0.2)), 0, 0.65);
      }
      addInto(out, reflections(out, elite ? 'forge' : 'underground', rng, elite ? 0.9 : 0.7), 0, 1);
      fadeShort(out, 0.2, 3.0);
      return saturate(out, 1.5, 0.45);
    }
    case 'swing':
      return whoosh({ dur: 0.24, f0: 420, f1: 2600, q: 0.7, attack: 0.055, release: 0.055, speed: 1.0, up: true, wet: 0.2 }, rng);
    case 'blade': {
      const n = s(0.27), out = buf(n);
      addInto(out, whoosh({ dur: 0.27, f0: 900, f1: 4200, q: 1.1, attack: 0.04, release: 0.06, speed: 1.0, up: true, wet: 0 }, rng), 0, 0.8);
      const md = modal(n, metalPartials(rj(rng, 1150, 0.1), 6, 0.11, rng, 0.04));
      addInto(out, applyEnv(md, envPerc(n, 0.002, 0.11, 0.03)), s(0.03), 0.7);
      addInto(out, reflections(out, 'hall', rng, 0.4), 0, 1);
      fadeShort(out, 0.15, 2.0);
      return out;
    }
    case 'break': {
      const n = s(0.32), out = buf(n);
      for (let k = 0; k < 9; k++) {
        const len = m(rr(rng, 8, 34));
        const z = biquad(white(rng, len), 'bp', rr(rng, 1800, 7200), rr(rng, 0.8, 2.0));
        applyEnv(z, envPerc(len, 0.0001, rr(rng, 0.002, 0.011)));
        addInto(out, z, rr(rng, 0, m(95)), rr(rng, 0.15, 0.5));
      }
      for (let k = 0; k < 5; k++) {
        const len = m(90);
        const md = modal(len, metalPartials(rr(rng, 900, 3200), 3, 0.045, rng, 0.06));
        applyEnv(md, envPerc(len, 0.0002, 0.045));
        addInto(out, md, rr(rng, 0, m(70)), rr(rng, 0.1, 0.25));
      }
      const low = modal(n, [{ f: rj(rng, 130, 0.1), a: 1, tau: 0.03 }]);
      addInto(out, applyEnv(low, envPerc(n, 0.0005, 0.03)), 0, 0.45);
      addInto(out, reflections(out, 'tight', rng, 0.45), 0, 1);
      fadeShort(out, 0.08, 2.0);
      return saturate(out, 1.4, 0.4);
    }
    case 'shield': {
      const n = s(0.30), out = buf(n);
      const parts = [
        { f: rj(rng, 330, 0.05), a: 1, tau: 0.18, ph: 0 },
        { f: rj(rng, 495, 0.05), a: 0.6, tau: 0.16, ph: 0.7 },
        { f: rj(rng, 660, 0.05), a: 0.4, tau: 0.13, ph: 1.4 },
        { f: rj(rng, 990, 0.05), a: 0.22, tau: 0.11, ph: 2.1 },
      ];
      const md = modal(n, parts);
      addInto(out, applyEnv(md, envADSR(n, 0.006, 0.10, 0.5, 0.14)), 0, 0.8);
      const sh = smoothRand(n, rng, 3.0);
      const air = biquad(white(rng, n), 'bp', rj(rng, 2500, 0.2), 1.4);
      for (let i = 0; i < n; i++) air[i] *= 0.2 + 0.8 * sh[i];
      addInto(out, applyEnv(air, envADSR(n, 0.01, 0.09, 0.4, 0.12)), 0, 0.4);
      addInto(out, reflections(out, 'hall', rng, 0.5), 0, 1);
      fadeShort(out, 0.3, 2.0);
      return out;
    }
    case 'beam': {
      const n = s(0.48), out = buf(n);
      const f = rj(rng, 175, 0.07);
      const parts = [
        { f, a: 1, tau: 4, ph: 0 }, { f: f * 2, a: 0.5, tau: 4, ph: 0.4 },
        { f: f * 3.01, a: 0.28, tau: 4, ph: 1.0 }, { f: f * 4.98, a: 0.16, tau: 4, ph: 1.7 },
      ];
      const core = modal(n, parts);
      const trem = buf(n);
      for (let i = 0; i < n; i++) trem[i] = 0.75 + 0.25 * Math.sin(TAU * rr(rng, 17, 23) * i / SR);
      for (let i = 0; i < n; i++) core[i] *= trem[i];
      addInto(out, applyEnv(core, envADSR(n, 0.012, 0.1, 0.75, 0.12)), 0, 0.9);
      const hiss = biquad(white(rng, n), 'bp', rj(rng, 3400, 0.2), 1.2);
      addInto(out, applyEnv(hiss, envADSR(n, 0.01, 0.12, 0.4, 0.13)), 0, 0.32);
      addInto(out, reflections(out, 'hall', rng, 0.45), 0, 1);
      fadeShort(out, 0.5, 2.5);
      return saturate(out, 1.4, 0.4);
    }
    case 'flash': {
      const n = s(0.75), out = buf(n);
      const c = biquad(white(rng, n), 'hp', rj(rng, 3000, 0.2), 0.7);
      addInto(out, applyEnv(c, envPerc(n, 0.0001, 0.035)), 0, 1);
      const ring = modal(n, metalPartials(rj(rng, 2100, 0.1), 6, 0.22, rng, 0.04));
      addInto(out, applyEnv(ring, envPerc(n, 0.001, 0.24)), 0, 0.55);
      const th = modal(n, [{ f: rj(rng, 88, 0.08), a: 1, tau: 0.09 }]);
      addInto(out, applyEnv(th, envPerc(n, 0.001, 0.09)), 0, 0.5);
      addInto(out, reflections(out, 'hall', rng, 0.75), 0, 1);
      fadeShort(out, 0.05, 3.0);
      return saturate(out, 1.7, 0.6);
    }
    case 'throw':
      return whoosh({ dur: 0.19, f0: 300, f1: 1300, q: 0.6, attack: 0.03, release: 0.045, speed: 1.0, up: true, wet: 0.15 }, rng);
    case 'arm': {
      const n = s(0.14), out = buf(n);
      for (let k = 0; k < 3; k++) {
        const len = m(7);
        const c = biquad(white(rng, len), 'bp', rj(rng, [1800, 2900, 3600][k], 0.2), 1.3);
        applyEnv(c, envPerc(len, 0.0001, 0.0012));
        addInto(out, c, s([0.002, 0.036, 0.082][k] * rj(rng, 1, 0.08)), rr(rng, 0.4, 0.8));
      }
      const md = modal(n, metalPartials(rj(rng, 1400, 0.1), 4, 0.03, rng, 0.05));
      addInto(out, applyEnv(md, envPerc(n, 0.0002, 0.03)), 0, 0.3);
      fadeShort(out, 0.05, 1.0);
      return out;
    }
    case 'pickup': {
      const n = s(0.12), out = buf(n);
      const f = rj(rng, 880, 0.05);
      const md = modal(n, [
        { f, a: 1, tau: 0.045, ph: 0 },
        { f: f * 1.5, a: 0.45, tau: 0.038, ph: 0.5 },
      ]);
      addInto(out, applyEnv(md, envPerc(n, 0.0006, 0.05)), 0, 0.9);
      const c = biquad(white(rng, n), 'hp', rj(rng, 4200, 0.2), 0.8);
      addInto(out, applyEnv(c, envPerc(n, 0.0001, 0.0016)), 0, 0.5);
      addInto(out, reflections(out, 'tight', rng, 0.3), 0, 1);
      fadeShort(out, 0.05, 1.0);
      return out;
    }
    case 'heal': {
      const n = s(0.38), out = buf(n);
      const parts = [220, 330, 440, 660].map((f, k) => ({ f: rj(rng, f, 0.03), a: 0.8 / (1 + k * 0.4), tau: 1, ph: rng() * TAU }));
      const pad = modal(n, parts);
      addInto(out, applyEnv(pad, envADSR(n, 0.06, 0.10, 0.65, 0.16)), 0, 0.75);
      const air = biquad(white(rng, n), 'bp', rj(rng, 1800, 0.2), 0.9);
      addInto(out, applyEnv(air, envADSR(n, 0.05, 0.12, 0.4, 0.14)), 0, 0.3);
      addInto(out, reflections(out, 'hall', rng, 0.45), 0, 1);
      fadeShort(out, 1.0, 2.5);
      return out;
    }
    case 'jump':
      return whoosh({ dur: 0.13, f0: 260, f1: 900, q: 0.6, attack: 0.012, release: 0.03, speed: 1.0, up: true, thump: true, thumpF: 120, thumpTau: 0.02, thumpGain: 0.5, wet: 0.1 }, rng);
    case 'land':
      return materialHit('concrete', { dur: 0.16, f: 130, lp: 1300, wet: 0.3, room: 'hall' }, rng);
    case 'slide': {
      const n = s(0.38), out = buf(n);
      let fr = biquad(white(rng, n), 'bp', (u) => 1900 * Math.pow(0.35, u), 0.6);
      const grain = smoothRand(n, rng, 2.0);
      for (let i = 0; i < n; i++) fr[i] *= 0.3 + 0.7 * grain[i];
      addInto(out, applyEnv(fr, envADSR(n, 0.03, 0.12, 0.6, 0.12)), 0, 0.9);
      const low = onePole(white(rng, n), 420, 'lp');
      addInto(out, applyEnv(low, envADSR(n, 0.03, 0.1, 0.5, 0.12)), 0, 0.35);
      addInto(out, reflections(out, 'tight', rng, 0.2), 0, 1);
      fadeShort(out, 0.5, 2.0);
      return out;
    }
    case 'stage': {
      const n = s(0.55), out = buf(n);
      const parts = [110, 165, 220].map((f, k) => ({ f: rj(rng, f, 0.03), a: 0.8 / (1 + k * 0.3), tau: 2, ph: rng() * TAU }));
      addInto(out, applyEnv(modal(n, parts), envADSR(n, 0.10, 0.10, 0.8, 0.18)), 0, 0.8);
      let rise = biquad(white(rng, n), 'bp', (u) => 350 * Math.pow(7, u), 0.8);
      const swell = buf(n);
      for (let i = 0; i < n; i++) swell[i] = Math.pow(i / (n - 1), 1.5);
      applyEnv(rise, swell);
      addInto(out, rise, 0, 0.5);
      addInto(out, reflections(out, 'hall', rng, 0.6), 0, 1);
      fadeShort(out, 0.5, 2.5);
      return out;
    }
    case 'victory':
    case 'defeat': {
      const win = key === 'victory';
      const n = s(win ? 0.95 : 0.85), out = buf(n);
      const chord = win ? [146.83, 185.0, 220.0, 293.66] : [146.83, 174.61, 220.0, 261.63];
      const parts = chord.map((f, k) => ({ f: rj(rng, f, 0.015), a: 0.85 / (1 + k * 0.25), tau: 3, ph: rng() * TAU }));
      addInto(out, applyEnv(modal(n, parts), envADSR(n, 0.02, 0.16, 0.6, 0.35)), 0, 0.85);
      const th = modal(n, [{ f: rj(rng, 73.42, 0.02), a: 1, tau: 0.2 }]);
      addInto(out, applyEnv(th, envPerc(n, 0.002, 0.2)), 0, 0.6);
      const air = biquad(white(rng, n), 'lp', win ? 2600 : 1400, 0.7);
      addInto(out, applyEnv(air, envADSR(n, 0.02, 0.2, 0.35, 0.3)), 0, 0.35);
      addInto(out, reflections(out, 'hall', rng, 0.7), 0, 1);
      fadeShort(out, 0.5, 3.0);
      return out;
    }
    case 'boss': {
      const n = s(0.85), out = buf(n);
      const parts = [55, 82.5, 110, 164.8].map((f, k) => ({ f: rj(rng, f, 0.02), a: 1 / (1 + k * 0.3), tau: 1.5, ph: rng() * TAU }));
      addInto(out, applyEnv(modal(n, parts), envADSR(n, 0.03, 0.2, 0.7, 0.3)), 0, 0.9);
      const md = modal(n, metalPartials(rj(rng, 260, 0.08), 6, 0.24, rng, 0.04));
      addInto(out, applyEnv(md, envPerc(n, 0.003, 0.3)), 0, 0.55);
      let air = biquad(white(rng, n), 'lp', (u) => 2400 * Math.pow(0.12, u), 0.8);
      addInto(out, applyEnv(air, envADSR(n, 0.02, 0.2, 0.4, 0.3)), 0, 0.6);
      addInto(out, reflections(out, 'underground', rng, 0.9), 0, 1);
      fadeShort(out, 0.5, 3.0);
      return saturate(out, 1.6, 0.5);
    }
    default:
      throw new Error('unhandled short design: ' + key);
  }
}

// ----------------------------------------------------------- loop beds ------
function exactBin(f, L) { return Math.round(f * L / SR) * SR / L; }
function chordTone(src, f, amp, L, lfoCycles, phase) {
  const w = TAU * f / SR;
  const cr = Math.cos(w), ci = Math.sin(w);
  let zr = Math.cos(phase), zi = Math.sin(phase);
  for (let i = 0; i < src.length; i++) {
    const lfo = 0.72 + 0.28 * Math.cos(TAU * lfoCycles * i / L + phase);
    src[i] += amp * lfo * zi;
    const nr = zr * cr - zi * ci;
    zi = zr * ci + zi * cr; zr = nr;
  }
}
function musicLayer(combat, rng) {
  const L = s(3.0), F = m(180), N = L + F;
  const src = buf(N);
  const q = (f) => exactBin(f, L);
  // Both layers share the same D-minor-ish pitch set, loop length and pulse grid.
  const chord = [q(73.42), q(110.0), q(146.83), q(174.61), q(220.0)];
  for (let k = 0; k < chord.length; k++) {
    chordTone(src, chord[k], (combat ? 0.95 : 1.1) / (1 + k * 0.5), L, combat ? 4 : 2, k * 0.5);
  }
  chordTone(src, q(36.71), combat ? 0.5 : 0.32, L, 2, 0.9); // sub weight
  const pulses = combat ? 12 : 4;
  for (let p = 0; p < pulses; p++) {
    const at = Math.round(p * L / pulses);
    const len = m(combat ? 95 : 160);
    const kick = modal(len, [{ f: combat ? q(58.27) : q(73.42), a: 1, tau: combat ? 0.05 : 0.14, ph: 0 }]);
    applyEnv(kick, envPerc(len, 0.001, combat ? 0.05 : 0.14));
    addInto(src, kick, at, combat ? (p % 3 === 0 ? 0.55 : 0.22) : 0.16);
    if (combat && p % 3 === 0) {
      const hn = biquad(white(rng, len), 'bp', rj(rng, 2300, 0.3), 1.0);
      applyEnv(hn, envPerc(len, 0.0003, 0.012));
      addInto(src, hn, at, 0.15);
    }
  }
  const air = onePole(pink(rng, N), combat ? 1000 : 650, 'lp');
  for (let i = 0; i < N; i++) air[i] *= 0.5 + 0.3 * Math.cos(TAU * 2 * i / L);
  addInto(src, air, 0, combat ? 0.24 : 0.14);
  const shaped = spectralShape(src, (f) => (f > 2400 ? Math.exp(-(f - 2400) / 1700) : 1) * (f < 45 ? 0.7 : 1));
  const loop = makeLoop(shaped, L, F);
  fadeShort(loop, 0.4, 0.4);
  return loop;
}
function ambience(kind, rng) {
  const L = s(kind === 'ambienceUnderground' ? 3.5 : 3.0), F = m(180), N = L + F;
  const src = buf(N);
  const q = (f) => exactBin(f, L);
  const cfg = {
    ambienceHall:        { drone: [55, 82.41, 110], air: 850, airGain: 0.22, tilt: -3, taps: 3, tapF: 430, room: 'hall' },
    ambienceForge:       { drone: [49, 73.42, 98], air: 1400, airGain: 0.30, tilt: -1.5, taps: 7, tapF: 720, room: 'forge' },
    ambienceUnderground: { drone: [41.2, 61.74, 82.41], air: 420, airGain: 0.24, tilt: -5, taps: 5, tapF: 950, room: 'underground' },
    ambienceOutdoor:     { drone: [65.41], air: 1100, airGain: 0.34, tilt: -2, taps: 2, tapF: 0, room: 'outdoor' },
  }[kind];
  for (let k = 0; k < cfg.drone.length; k++) {
    chordTone(src, q(cfg.drone[k]), 0.75 / (1 + k * 0.6), L, 1 + (k % 2), k * 0.7);
  }
  const air = onePole(pink(rng, N), cfg.air, 'lp');
  for (let i = 0; i < N; i++) {
    const wind = 0.55 + 0.35 * Math.cos(TAU * (kind === 'ambienceOutdoor' ? 3 : 2) * i / L);
    air[i] *= wind;
  }
  addInto(src, air, 0, cfg.airGain);
  // Sparse, periodic texture taps whose tails wrap through the crossfade.
  for (let k = 0; k < cfg.taps; k++) {
    const at = Math.round((k + 0.35) * L / cfg.taps + rr(rng, -m(30), m(30)));
    if (kind === 'ambienceUnderground' || kind === 'ambienceOutdoor') {
      const len = m(70);
      const f = rr(rng, 900, 2200);
      const d = modal(len, [{ f, a: 1, tau: 0.012, ph: 0 }]);
      applyEnv(d, envPerc(len, 0.0005, 0.012));
      addInto(src, d, at, rr(rng, 0.06, 0.14));
    } else if (cfg.tapF) {
      const len = m(140);
      const md = modal(len, metalPartials(rj(rng, cfg.tapF, 0.2), 4, 0.06, rng, 0.05));
      applyEnv(md, envPerc(len, 0.0004, 0.06));
      addInto(src, md, at, rr(rng, 0.05, 0.12));
    }
  }
  const shaped = spectralShape(src, tiltCurve(cfg.tilt, kind === 'ambienceOutdoor' ? 6000 : 3500));
  const loop = makeLoop(shaped, L, F);
  fadeShort(loop, 0.4, 0.4);
  return loop;
}

// ------------------------------------------------------------ WAV writer ----
function normalize(x, target) {
  let peak = 0;
  for (let i = 0; i < x.length; i++) {
    if (!Number.isFinite(x[i])) x[i] = 0;
    const a = Math.abs(x[i]);
    if (a > peak) peak = a;
  }
  if (peak > 1e-9) scale(x, target / peak);
  return peak;
}
function toWav(x) {
  const n = x.length;
  const data = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) {
    let v = Math.round(x[i] * 32767);
    if (v > 32767) v = 32767;
    else if (v < -32767) v = -32767;
    data.writeInt16LE(v, i * 2);
  }
  const h = Buffer.alloc(44);
  h.write('RIFF', 0, 'ascii');
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVE', 8, 'ascii');
  h.write('fmt ', 12, 'ascii');
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);          // PCM
  h.writeUInt16LE(1, 22);          // mono
  h.writeUInt32LE(SR, 24);
  h.writeUInt32LE(SR * 2, 28);     // byte rate
  h.writeUInt16LE(2, 32);          // block align
  h.writeUInt16LE(16, 34);         // bits per sample
  h.write('data', 36, 'ascii');
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}
function peakDb(wav) {
  let peak = 0;
  for (let i = 44; i < wav.length; i += 2) {
    const a = Math.abs(wav.readInt16LE(i)) / 32768;
    if (a > peak) peak = a;
  }
  return 20 * Math.log10(Math.max(peak, 1e-9));
}

// ---------------------------------------------------------------- groups ----
const CRITICAL = new Set([
  'pistol', 'sniper', 'distant', 'enemyShot', 'hit', 'hitWeak', 'kill',
  'ui', 'boom', 'stepConcrete', 'impactConcrete',
]);
const LOOPS = new Set([
  'ambienceHall', 'ambienceForge', 'ambienceUnderground', 'ambienceOutdoor',
  'musicCalm', 'musicCombat',
]);
const TICKS = {
  hit:      { dur: 0.055, f: 940, tau: 0.009, ratio: 2.02, second: 0.3, noiseHP: 2800, noiseGain: 0.65 },
  hitWeak:  { dur: 0.040, f: 690, tau: 0.007, ratio: 2.05, second: 0.2, noiseHP: 2200, noiseGain: 0.45 },
  kill:     { dur: 0.095, f: 1180, tau: 0.014, ratio: 1.5, second: 0.28, noiseHP: 3600, noiseGain: 0.8, thump: true, thumpF: 165, thumpTau: 0.016, thumpGain: 0.45 },
  switch:   { dur: 0.060, f: 1450, tau: 0.005, ratio: 2.1, second: 0.18, noiseHP: 4200, noiseGain: 0.8 },
  ui:       { dur: 0.038, f: 1720, tau: 0.0045, ratio: 2.02, second: 0.22, noiseHP: 4800, noiseGain: 0.6 },
  pop:      { dur: 0.055, f: 240, tau: 0.012, ratio: 1.98, second: 0.25, noiseHP: 1600, noiseGain: 0.45, thump: true, thumpF: 105, thumpTau: 0.014, thumpGain: 0.5 },
};

function render(key, variant, rng) {
  if (Object.prototype.hasOwnProperty.call(GUNS, key)) return gunshot(GUNS[key], rng);
  if (key === 'boom') return boom({ dur: 0.95, punchF: 48, room: 'underground', wet: 1.0 }, rng);
  if (key === 'flash') return shortDesign('flash', rng);
  if (Object.prototype.hasOwnProperty.call(TICKS, key)) return tick(TICKS[key], rng);
  const mat = /^(step|impact)(Concrete|Metal|Sand|Water)$/.exec(key);
  if (mat) {
    const isStep = mat[1] === 'step';
    const material = mat[2].toLowerCase();
    const opt = {
      concrete: { dur: isStep ? 0.10 : 0.13, f: isStep ? 175 : 145, lp: isStep ? 1900 : 1600, wet: isStep ? 0.18 : 0.3, room: 'hall' },
      metal:    { dur: isStep ? 0.13 : 0.24, f: isStep ? 850 : 720, modes: isStep ? 5 : 8, tau: isStep ? 0.04 : 0.09, body: 190, wet: isStep ? 0.25 : 0.45, room: 'forge' },
      sand:     { dur: isStep ? 0.11 : 0.13, wet: 0.12, room: 'tight' },
      water:    { dur: isStep ? 0.14 : 0.22, drops: isStep ? 3 : 6, wet: 0.22, room: 'hall' },
    }[material];
    return materialHit(material, opt, rng);
  }
  if (LOOPS.has(key)) {
    if (key === 'musicCalm') return musicLayer(false, rng);
    if (key === 'musicCombat') return musicLayer(true, rng);
    return ambience(key, rng);
  }
  return shortDesign(key, rng);
}

const GROUP_KEYS = [
  'pistol', 'sniper', 'distant', 'enemyShot', 'mech', 'crack', 'whizby',
  'hit', 'hitWeak', 'kill', 'hurt', 'death', 'deathElite',
  'impactConcrete', 'impactMetal', 'impactSand', 'impactWater',
  'stepConcrete', 'stepMetal', 'stepSand', 'stepWater',
  'swing', 'blade', 'break', 'shield', 'pop', 'beam', 'boom', 'flash',
  'throw', 'arm', 'pickup', 'heal', 'switch', 'ui', 'jump', 'land', 'slide',
  'stage', 'victory', 'defeat', 'boss',
  'ambienceHall', 'ambienceForge', 'ambienceUnderground', 'ambienceOutdoor',
  'musicCalm', 'musicCombat',
];

// ------------------------------------------------------------------ main ----
function main() {
  fs.mkdirSync(SFX_DIR, { recursive: true });
  // Only the 174 names declared in GROUP_KEYS are written. Other files in the
  // sfx directory (e.g. real-recording overrides applied by other tooling) are
  // left intact, so run this builder before any such override step.
  const groups = {};
  let totalBytes = 0, fileCount = 0;
  const rows = [];
  for (const key of GROUP_KEYS) {
    const isLoop = LOOPS.has(key);
    const count = isLoop ? 1 : 4;
    const files = [];
    let groupBytes = 0, dur = 0, peak = -Infinity, seam = null;
    for (let v = 0; v < count; v++) {
      const rng = rngFor(key, v);
      const x = render(key, v, rng);
      normalize(x, isLoop ? PEAK_LOOP : PEAK_SHORT);
      const wav = toWav(x);
      const name = key + '_' + v + '.wav';
      fs.writeFileSync(path.join(SFX_DIR, name), wav);
      files.push(name);
      groupBytes += wav.length;
      totalBytes += wav.length;
      fileCount++;
      if (v === 0) {
        dur = (wav.length - 44) / 2 / SR;
        peak = peakDb(wav);
      }
      if (isLoop) {
        const first = wav.readInt16LE(44) / 32768;
        const last = wav.readInt16LE(wav.length - 2) / 32768;
        seam = Math.abs(first - last);
      }
    }
    groups[key] = { files, critical: CRITICAL.has(key) };
    rows.push({ key, critical: CRITICAL.has(key), n: count, dur, peak, bytes: groupBytes, seam });
  }
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify({ version: 1, rate: SR, groups }, null, 2) + '\n');

  console.log('group                crit  files   dur(s)   peak(dBFS)   bytes    seam');
  for (const r of rows) {
    console.log(
      r.key.padEnd(20) + (r.critical ? ' Y  ' : ' -  ') +
      String(r.n).padStart(3) + '   ' + r.dur.toFixed(3).padStart(7) + '   ' +
      r.peak.toFixed(2).padStart(7) + '   ' + String(r.bytes).padStart(9) +
      (r.seam === null ? '' : '   ' + r.seam.toFixed(6))
    );
  }
  console.log('groups=' + GROUP_KEYS.length + ' files=' + fileCount +
    ' totalBytes=' + totalBytes + ' totalMB=' + (totalBytes / 1048576).toFixed(2));
}
main();
