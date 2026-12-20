// 多样风格地图模板：5 张非科幻主流风格关卡的「每关专属几何」。
// 只通过 ctx.add / ctx.put 追加部件，不新增 pads、不修改已有 parts、不 import 任何模块、不触碰 DOM/window。
// 公共骨架（外墙、楼板、楼梯、立柱、pads、机关基座）由集成层保留，这里只负责空间结构与掩体节奏。
// 约定：楼层基准 0/4/8；掩体高度严格取 ctx.H[tier] 且底面贴楼板；薄装饰一律 solid:false；护栏 rail 保持实心。

// 明确禁区：main / exit / supply pad、出生区、滑铲区、楼梯井所在的外侧带、端墙带。
// 用部件盒半尺寸加玩家半径 0.45 做余量，避免贴边卡住。
function forbidden(f, x, z, w, d) {
  const hx = w / 2 + .45, hz = d / 2 + .45;
  if (f === 2 && Math.abs(x - 7.5) < 4 + hx && Math.abs(z - 9) < 2.6 + hz) return true;
  if (f === 2 && Math.abs(x) < 3 + hx && Math.abs(z + 22) < 2.6 + hz) return true;
  if (f === 0 && Math.abs(x + 7) < 2.2 + hx && Math.abs(z - 19) < 2.2 + hz) return true;
  if (f === 0 && Math.hypot(x, z - 22) < 5 + hx) return true;
  if (f === 0 && Math.abs(x - 16) < 1.5 + hx && z > 18.5 - hz && z < 24.5 + hz) return true;
  if (Math.abs(x) + hx > 16) return true;
  if (Math.abs(z) + hz > 18.6) return true;
  return false;
}

function cover(add, H, f, x, z, w, d, tier, kind, opts = {}) {
  if (forbidden(f, x, z, w, d)) return null;
  return add(x, f * 4 + H[tier] / 2, z, w, H[tier], d, kind, { ...opts, tier });
}

function deco(add, f, x, z, w, d, kind, h = .024, opts = {}) {
  return add(x, f * 4 + h / 2, z, w, h, d, kind, { ...opts, solid: false });
}

function block(add, f, x, z, w, h, d, kind, opts = {}) {
  if (forbidden(f, x, z, w, d)) return null;
  return add(x, f * 4 + h / 2, z, w, h, d, kind, opts);
}

export const MAP_TEMPLATES = Object.freeze({
  // 寒带哨所：中轴留 34 米超长狙击视线不摆实体，两侧雪丘按 prone/crouch 交替形成掩体节奏，
  // 外侧钢墙切出雪壕侧翼迂回走廊；8 层瞭望塔台提供高低差与防守据点。
  'snow-outpost': ({ add, put, H, variant }) => {
    const C = (f, x, z, w, d, t, k, o) => cover(add, H, f, x, z, w, d, t, k, o);
    const D = (f, x, z, w, d, k, h, o) => deco(add, f, x, z, w, d, k, h, o);
    const B = (f, x, z, w, h, d, k) => block(add, f, x, z, w, h, d, k);
    const shift = [0, 1.6, -1.6][variant];
    const side = [1, -1, 1][variant];
    const gateZ = [-3, 3, -7][variant];
    const gateActive = ['whenOn', 'whenOff', 'lockLeft'][variant];
    const sledZ = [-6, -10, -13][variant], sledTo = [9, -9, 3][variant];
    for (const f of [0, 1, 2]) {
      for (const x of [-5.4, 5.4]) D(f, x + side * .35, 0, .38, 32, 'mark');
      D(f, 0, 0, 1.4, 32, 'belt', .03);
      for (let i = 0; i < 4; i++) {
        const z = -13.2 + i * 8 + shift;
        const tier = (i + variant) % 2 ? 'crouch' : 'prone';
        C(f, -7.8 * side, z, 3.1, 1.45, tier, 'sand');
        C(f, 7.8 * side, z + (variant === 2 ? 1.7 : -.6), 3.1, 1.45, tier, 'sand');
      }
      for (const s of [-1, 1]) for (const z of [-9, 5]) C(f, s * (12.5 + variant * .3), z + shift * .4, .9, 4.2, 'stand', 'steel');
      for (const z of [-12, -2, 8]) for (const x of [-9.6, 9.6]) D(f, x, z + variant * .5, .55, .55, 'light', .06);
    }
    for (const s of [-1, 1]) for (const z of [-15, -5]) B(2, s * 12.2, z, 1.03, 3.2, 1.03, 'pillar');
    for (const s of [-1, 1]) B(2, s * 10.9, -11, .24, 1.05, 8, 'rail');
    put('snow-sled', -8, 4 + H.stand / 2, sledZ, 3.2, H.stand, 1.7, 'steel', { move: 'rail', z2: sledTo, tier: 'stand' });
    put('snow-gate', 10.6, 4 + H.crouch / 2, gateZ, .9, H.crouch, 3.0, 'steel', { active: gateActive, tier: 'crouch' });
    for (let i = 0; i < 3; i++) D(0, -3 + i * 2.4, -16 + variant * .7, .5, 2.2, 'trim', .03);
  },

  // 荒漠遗迹：冷月长道沿中轴贯通，4 层广场以旋转石阵构成环形防守圈并留四向缺口，
  // 残垣与石柱把窄廊和开阔广场交替切开，0/8 层按区推进。
  'desert-ruins': ({ add, put, H, variant }) => {
    const C = (f, x, z, w, d, t, k, o) => cover(add, H, f, x, z, w, d, t, k, o);
    const D = (f, x, z, w, d, k, h, o) => deco(add, f, x, z, w, d, k, h, o);
    const B = (f, x, z, w, h, d, k) => block(add, f, x, z, w, h, d, k);
    const rot = [0, .36, .72][variant];
    const lane = [3.2, 4.4, 2.6][variant];
    const shift = [0, 1.7, -1.7][variant];
    for (const f of [0, 1, 2]) {
      for (const s of [-1, 1]) D(f, s * lane, 0, .34, 32, 'mark');
      D(f, 0, 0, 2 * lane, 32, 'belt', .03);
      for (const s of [-1, 1]) for (const z of [-12, -4, 4, 12]) D(f, s * (lane + .7), z + shift * .25, .9, 1.5, 'trim', .04);
    }
    for (let i = 0; i < 8; i++) {
      const a = rot + i * Math.PI / 4, x = Math.cos(a) * 8.2, z = Math.sin(a) * 8.2;
      C(1, x, z, 2.1, 2.1, ['prone', 'crouch', 'stand'][(i + variant) % 3], 'crate', { hp: 110 });
      if (i % 2 === 0) D(1, x, z, 2.5, 2.5, 'light', .05);
    }
    for (const s of [-1, 1]) for (const z of [-13, 13]) B(1, s * 12.4, z + shift * .4, .9, 3.4, 4.4, 'wall');
    for (const s of [-1, 1]) for (const z of [-9, 9]) B(0, s * 12.4, z + shift * .3, 1.03, 3.2, 1.03, 'pillar');
    for (const f of [0, 2]) for (const s of [-1, 1]) for (const z of [-11, -2, 7]) {
      C(f, s * (6.6 + (f === 2 ? 1.4 : 0)), z + shift * .5, 2.3, 1.4, z === -2 ? 'stand' : 'prone', 'crate', { hp: 95 });
    }
    const baseX = [-6, 6, -9][variant];
    put('ruins-cart', baseX, 4 + H.crouch / 2, -8 + shift * .4, 2.2, H.crouch, 1.5, 'cart', { move: 'cart', baseX, tier: 'crouch' });
    put('ruins-gate', 9.8, 4 + H.crouch / 2, [-2, 4, -6][variant], .9, H.crouch, 3.0, 'crate', { hp: 120, active: ['whenOff', 'whenOn', 'lockRight'][variant], tier: 'crouch' });
    for (let i = 0; i < 3; i++) D(0, -4 + i * 3, 15 - variant * .6, .6, 2.6, 'mark', .03);
  },

  // 都市中庭：双侧骑楼立柱与实心护栏夹出长视线通廊，beam 固定在 x=±9 与 m.on 绑定，
  // mirror 隔断按 stand/crouch 分档切出窄通道，中庭广场与骑楼形成开阔与狭窄交替。
  'urban-atrium': ({ add, put, H, variant }) => {
    const C = (f, x, z, w, d, t, k, o) => cover(add, H, f, x, z, w, d, t, k, o);
    const D = (f, x, z, w, d, k, h, o) => deco(add, f, x, z, w, d, k, h, o);
    const B = (f, x, z, w, h, d, k) => block(add, f, x, z, w, h, d, k);
    const shift = [0, 1.3, -1.3][variant];
    const flip = [1, -1, 1][variant];
    for (const f of [0, 1, 2]) for (const s of [-1, 1]) {
      for (const z of [-16, -8, 0, 8]) B(f, s * 12.9, z + shift * .4, 1.03, 3.0, 1.03, z === -8 || z === 8 ? 'panel' : 'pillar');
      B(f, s * 11.7, -6, .24, 1.0, 20, 'rail');
      D(f, s * 11.7, 4 + variant, 1.6, 7, 'trim', .06);
    }
    for (const x of [-9, 9]) D(1, x, -3, 4, 22, 'beam', .068);
    for (const f of [0, 1, 2]) {
      for (const s of [-1, 1]) for (const z of [-14, -5, 3]) C(f, s * 5.6 * flip, z + shift * .6, .75, 3.4, z === -5 ? 'stand' : 'crouch', 'mirror');
      for (const z of [-12, 0, 12]) D(f, 0, z + shift, .7, 3.2, 'mark');
      D(f, 0, -3, 10.8, 30, 'belt', .03);
    }
    put('atrium-shuttle', -8, 4 + H.stand / 2, -6, 2.6, H.stand, 1.4, 'mirror', { move: 'rail', z2: [8, -8, 2][variant], tier: 'stand' });
    put('atrium-gate', 9.9, 8 + H.crouch / 2, -12, .8, H.crouch, 3.0, 'panel', { active: ['whenOn', 'whenOff', 'lockLeft'][variant], tier: 'crouch' });
  },

  // 雨林研究站：湿室用水带与 belt 分区，管墙掩体控制推进节奏，
  // 8 层树冠栈道由实心护栏和栈道面构成高低差，中央与控制台 pad 保持空旷。
  'jungle-lab': ({ add, put, H, variant }) => {
    const C = (f, x, z, w, d, t, k, o) => cover(add, H, f, x, z, w, d, t, k, o);
    const D = (f, x, z, w, d, k, h, o) => deco(add, f, x, z, w, d, k, h, o);
    const B = (f, x, z, w, h, d, k) => block(add, f, x, z, w, h, d, k);
    const wetX = [10.4, 8.6, 12.2][variant];
    const band = [-2, 4, -6][variant];
    const flip = [1, -1, 1][variant];
    for (const s of [-1, 1]) D(0, s * wetX, band, 3.2, 12, 'water', .06, { active: 'whenOff' });
    for (const f of [0, 1]) for (const z of [-12, -4, 4, 12]) D(f, 0, z + band * .2, 22, .5, 'belt', .04);
    for (const f of [0, 1, 2]) for (const s of [-1, 1]) for (const z of [-13, -5, 3]) {
      C(f, s * 6.9 * flip, z + band * .15, .85, 3.2, z === -5 ? 'stand' : 'crouch', 'pipe');
    }
    for (const s of [-1, 1]) {
      B(2, s * 13.3, -9, .24, 1.1, 12, 'rail');
      D(2, s * 13.3, -9, 1.7, 12, 'belt', .04);
    }
    for (const z of [-14, -6]) D(2, 0, z, 26, .6, 'belt', .05);
    for (const f of [0, 1, 2]) for (const z of [-10, 0, 10]) for (const x of [-9.6, 9.6]) D(f, x, z + variant * .6, .5, .5, 'light', .06);
    const baseX = [-7, 7, -9][variant];
    put('lab-cart', baseX, 4 + H.crouch / 2, -11 + band * .1, 2.1, H.crouch, 1.4, 'cart', { move: 'cart', baseX, tier: 'crouch' });
    put('lab-gate', 10.2, 4 + H.stand / 2, [-3, 3, -9][variant], .8, H.stand, 3.0, 'pipe', { active: ['whenOff', 'whenOn', 'lockRight'][variant], tier: 'stand' });
  },

  // 最终 Boss 竞技场：中央仅一座 prone 王座台，8 层 z>8 的检查点区域保持开阔，
  // 四角能量锚用 panel 立板与 light 顶帽表达，环形挡板段留四向缺口形成可绕行回廊。
  'fortress-arena': ({ add, put, H, variant }) => {
    const C = (f, x, z, w, d, t, k, o) => cover(add, H, f, x, z, w, d, t, k, o);
    const D = (f, x, z, w, d, k, h, o) => deco(add, f, x, z, w, d, k, h, o);
    const B = (f, x, z, w, h, d, k) => block(add, f, x, z, w, h, d, k);
    const rot = [0, .28, .56][variant];
    const shift = [0, 1.4, -1.4][variant];
    C(2, 0, -2, 3.8, 2.8, 'prone', 'steel');
    D(2, 0, -2, 2.6, 1.9, 'mark');
    for (const s of [-1, 1]) for (const t of [-1, 1]) {
      const x = s * (9.8 + variant * .4), z = t * 14.2;
      C(2, x, z, 1.9, 1.9, 'stand', 'panel');
      D(2, x, z, 2.3, 2.3, 'light', .08);
      D(1, x * .9, z * .9, 1.5, 1.5, 'panel', .06);
    }
    for (let i = 0; i < 12; i++) {
      if (i % 3 === 0) continue;
      const a = rot + i * Math.PI / 6, x = Math.cos(a) * 12.6, z = Math.sin(a) * 12.6;
      C(2, x, z, 2.4, .9, i % 2 ? 'crouch' : 'stand', 'steel');
    }
    for (const f of [0, 1]) for (const s of [-1, 1]) for (const z of [-12, 0, 10]) {
      C(f, s * (8.6 + variant * .3), z + shift * .4, 2.4, 1.3, z === 0 ? 'stand' : 'prone', 'steel');
    }
    for (let i = 0; i < 8; i++) {
      const a = rot + i * Math.PI / 4;
      D(2, Math.cos(a) * 11.2, Math.sin(a) * 11.2, .7, .7, 'light', .07);
    }
    for (const s of [-1, 1]) for (const z of [-8, 8]) B(1, s * 13.1, z, 1.2, 2.6, .7, 'panel');
    for (let i = 0; i < 4; i++) D(2, -5 + i * 3.2, -16 + variant * .7, .6, 2.4, 'trim', .04);
    put('arena-gate', -10.4, 4 + H.stand / 2, [-2, 3, -6][variant], .9, H.stand, 3.0, 'steel', { active: ['whenOn', 'whenOff', 'lockLeft'][variant], tier: 'stand' });
  }
});
