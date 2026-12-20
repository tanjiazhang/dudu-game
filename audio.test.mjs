// 音频引擎回归测试：模拟 AudioContext 全分支冒烟 + 采样库契约 + 混音/空间化数值。
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,readdirSync} from 'node:fs';
import {AudioEngine} from './audio.mjs';

const param = (v = 0) => ({value: v, setValueAtTime(x) { this.value = x; return this; },
  linearRampToValueAtTime(x) { this.value = x; return this; },
  exponentialRampToValueAtTime(x) { this.value = x; return this; },
  cancelScheduledValues() { return this; }, setTargetAtTime(x) { this.value = x; return this; }});

function fakeContext() {
  const node = extra => ({connect(x) { return x; }, disconnect() {}, ...extra});
  const ctx = {
    state: 'running', currentTime: 10, sampleRate: 32000,
    destination: node({}), listener: {positionX: param(), positionY: param(), positionZ: param(),
      forwardX: param(), forwardY: param(), forwardZ: param(), upX: param(), upY: param(), upZ: param()},
    createGain: () => node({gain: param(1)}),
    createDynamicsCompressor: () => node({threshold: param(), knee: param(), ratio: param(), attack: param(), release: param()}),
    createConvolver: () => node({buffer: null}),
    createBiquadFilter: () => node({type: 'lowpass', frequency: param(1000), Q: param(1)}),
    createStereoPanner: () => node({pan: param(0)}),
    createPanner: () => node({panningModel: '', distanceModel: '', refDistance: 1, maxDistance: 100, rolloffFactor: 1,
      positionX: param(), positionY: param(), positionZ: param(), setPosition() {}}),
    createOscillator: () => node({type: 'sine', frequency: param(440), start() {}, stop() {}, onended: null}),
    createBufferSource: () => node({buffer: null, loop: false, playbackRate: param(1), start() {}, stop() {}, onended: null}),
    createBuffer: (ch, len, rate) => {
      const data = Array.from({length: ch}, () => new Float32Array(len));
      return {numberOfChannels: ch, duration: len / rate, sampleRate: rate, getChannelData: i => data[i]};
    },
    decodeAudioData: data => Promise.resolve({duration: (data.byteLength || 2048) / 64000, numberOfChannels: 1}),
    resume() { this.state = 'running'; return Promise.resolve(); },
  };
  return ctx;
}

function engine() {
  globalThis.window = {AudioContext: function () { return fakeContext(); }};
  const a = new AudioEngine();
  a.boot();
  return a;
}

const EVENTS = ['shot','enemyShot','hit','hurt','death','pickup','impact','pop','break','shield','reload','step',
  'jump','land','slide','heal','switch','ui','stage','victory','defeat','swing','beam','kill','boss','arm','throw',
  'boom','flash','whizby','lowHealth','tinnitus'];

test('全部分支在无采样库时走程序化兜底且不抛错', () => {
  const a = engine();
  const listener = {x: 0, y: 0, z: 0};
  for (const name of EVENTS) {
    for (const opt of [{}, {pos: {x: 8, y: 0, z: 12}, listener, yaw: 0.7, occluded: true, key: name + 'x'},
      {w: 1, mat: 'metal', weak: true, elite: true, heavy: true, loud: 1.2, kind: 'boss', self: false}]) {
      a.play(name, opt);
    }
  }
  assert.ok(a.voices.length <= a.maxVoices);
  assert.ok(a.irs.hall && a.irs.forge && a.irs.underground && a.irs.outdoor);
});

test('voice 上限与优先级抢占：高优先级不被低优先级挤掉', () => {
  const a = engine();
  a.maxVoices = 6;
  for (let i = 0; i < 12; i++) a.play('step', {key: 's' + i, mat: 'concrete'});
  assert.equal(a.voices.length, 6);
  a.play('hit', {weak: true, key: 'confirm'});
  assert.ok(a.voices.length <= 6);
  assert.ok(a.voices.some(v => v.p >= 90), '命中确认应抢占脚步');
});

test('同源节流：不同声源互不吞音', () => {
  const a = engine();
  a.last.clear();
  const l = {x: 0, y: 0, z: 0};
  a.play('shot', {pos: {x: 1, y: 0, z: 1}, listener: l, yaw: 0, key: 'pA'});
  a.play('shot', {pos: {x: 2, y: 0, z: 2}, listener: l, yaw: 0, key: 'pB'});
  assert.equal(a.last.size, 2);
});

test('空间化：距离单调衰减、远场不硬切、遮挡与前后可分辨', () => {
  const a = engine(), l = {x: 0, y: 0, z: 0};
  let g = 1;
  for (const d of [0, 5, 10, 20, 40, 80]) {
    const s = a.spatial({x: d, y: 0, z: 0}, l, 0);
    assert.ok(s.gain <= g + 1e-9, `${d}m 增益不应回升`);
    assert.ok(s.gain > 0.1, `${d}m 仍需可听`);
    assert.ok(s.lp >= 2200, '远场保留方位线索');
    g = s.gain;
  }
  const near = a.spatial({x: 8, y: 0, z: 0}, l, 0);
  const occluded = a.spatial({x: 8, y: 0, z: 0}, l, 0, true);
  assert.ok(occluded.gain < near.gain && occluded.lp < near.lp && occluded.send > near.send);
  assert.ok(a.spatial({x: 8, y: 0, z: 0}, l, 0).pan > 0.9);
  assert.ok(a.spatial({x: -8, y: 0, z: 0}, l, 0).pan < -0.9);
  const front = a.spatial({x: 0, y: 0, z: -8}, l, 0);
  const rear = a.spatial({x: 0, y: 0, z: 8}, l, 0);
  assert.ok(rear.gain < front.gain);
});

test('混音状态：分路音量、夜间模式、空间模式、分区、强度、中断恢复', () => {
  const a = engine();
  a.setMix({master: 0.6, sfx: 0.5, ui: 0.4, ambient: 0.3, music: 0.2});
  assert.equal(a.mix.music, 0.2);
  a.setVolume(0.3);
  assert.equal(a.mix.master, 0.3);
  a.setRange('night');
  assert.equal(a.comp.ratio.value, 8);
  a.setRange('full');
  assert.equal(a.limiter.threshold.value, -1.5);
  a.setSpatial('stereo'); assert.equal(a.spatialMode, 'stereo');
  a.setSpatial('hrtf'); assert.equal(a.spatialMode, 'hrtf');
  a.setZone('underground'); assert.equal(a.zone, 'underground');
  a.setListener({x: 3, y: 2, z: 4}, 1.2);
  assert.equal(a.ctx.listener.positionY.value, 3.6);
  a.setIntensity(0.8); assert.equal(a.intensity, 0.8);
  a.ctx.state = 'interrupted'; a.boot();
  assert.equal(a.ctx.state, 'running');
  a._duck(-9); a._duckBeds(-60);
});

test('采样库契约：组、变体、WAV 格式与峰值', () => {
  const man = JSON.parse(readFileSync('audio/manifest.json', 'utf8'));
  assert.equal(man.version, 1);
  assert.equal(man.rate, 32000);
  const keys = Object.keys(man.groups);
  assert.ok(keys.length >= 48);
  for (const required of ['pistol','sniper','distant','enemyShot','hit','hitWeak','kill','ui','boom',
    'stepConcrete','impactConcrete','ambienceHall','ambienceForge','ambienceUnderground','ambienceOutdoor','musicCalm','musicCombat'])
    assert.ok(man.groups[required], `缺少组 ${required}`);
  let count = 0;
  for (const [key, g] of Object.entries(man.groups)) {
    assert.ok(Array.isArray(g.files) && g.files.length >= 1, `${key} 无文件`);
    for (const f of g.files) {
      assert.ok(f.startsWith(key + '_'), `${f} 命名不符契约`);
      const path = 'audio/sfx/' + f;
      assert.ok(existsSync(path), `${path} 不存在`);
      const buf = readFileSync(path);
      assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
      assert.equal(buf.toString('ascii', 8, 12), 'WAVE');
      assert.equal(buf.readUInt16LE(22), 1, `${f} 应为单声道`);
      assert.equal(buf.readUInt32LE(24), 32000, `${f} 采样率应为 32k`);
      assert.equal(buf.readUInt16LE(34), 16, `${f} 应为 16-bit`);
      const n = (buf.length - 44) / 2;
      let peak = 0;
      for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(buf.readInt16LE(44 + i * 2)));
      assert.ok(peak <= 32767, `${f} 削波`);
      assert.ok(peak > 2000, `${f} 静音`);
      count++;
    }
  }
  assert.ok(count >= 170, `采样数偏少：${count}`);
  assert.ok(readdirSync('audio/sfx').length === count, '目录存在未登记的散文件');
});

test('round-robin 不重复上一变体', () => {
  const a = engine();
  a.samples.set('pistol', [{duration: .3}, {duration: .3}, {duration: .3}, {duration: .3}]);
  let prev = null;
  for (let i = 0; i < 60; i++) {
    const b = a._rr('pistol');
    assert.notEqual(b, prev, '连续两发不应使用同一变体');
    prev = b;
  }
});

test('采样加载与环境床/自适应音乐启动', async () => {
  const a = engine();
  const man = JSON.parse(readFileSync('audio/manifest.json', 'utf8'));
  globalThis.fetch = async url => {
    if (url === '/audio/manifest.json') return {ok: true, json: async () => man};
    return {ok: true, arrayBuffer: async () => new ArrayBuffer(8192)};
  };
  await a.loadLibrary();
  assert.ok(a.loaded);
  assert.ok(a.samples.size >= 48);
  assert.ok(a.ambVoice, '应启动当前区域的环境床');
  assert.ok(a.musicVoices, '应启动两层自适应音乐');
  a.setIntensity(1);
  assert.equal(a.musicVoices.calm.gain.gain.value, 0);
  a.setZone('forge');
  assert.equal(a.zone, 'forge');
  a.play('shot', {w: 1, self: true});
  a.play('shot', {w: 0, self: false, pos: {x: 30, y: 0, z: 0}, listener: {x: 0, y: 0, z: 0}, yaw: 0});
  assert.ok(a.voices.length > 0);
});
