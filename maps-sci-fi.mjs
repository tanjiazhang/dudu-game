// 科幻主题地图模板：只负责「每关专属几何」，公共骨架（slab/stairs/walls/pillars/通用掩体/
// cart0..2/pads/items）由集成层在 makeWorld 中保留。模板仅通过 ctx.add / ctx.put 追加部件，
// 不修改已有 parts，不新增 pads，不返回值，不依赖任何模块或浏览器宿主环境。
//
// 坐标约定：x,y,z 为盒中心，w,h,d 为全尺寸；楼层基准 y = f*4（f=0/1/2）。
// 掩体高度严格取 ctx.H[tier]，复合堆叠上层内缩 >= 0.32 且用 base 记录地面基准。

const OUTER = [
  [-11, -21.5, 2.4, 1.8], [11, -21.5, 2.4, 1.8],
  [-6, -22, 2.4, 2], [6, -22, 2.4, 2],
  [-11, -15, 2.2, 2], [11, -15, 2.2, 2],
  [-11, -8.5, 2, 2], [11, -8.5, 2, 2],
  [-11, -4.5, 2, 2], [11, -4.5, 2, 2],
  [-9.5, 6.5, 2, 2], [11, 5.5, 2, 2],
  [-9.5, 12, 2, 2], [11, 12, 2, 2],
  [-11, 16, 2, 2], [11, 16, 2, 2],
  [6.5, 21, 2.2, 2]
];
const INNER = [
  [-5.5, -14.5, 2.2, 1.8], [5.5, -14.5, 2.2, 1.8],
  [-5.5, -6, 2.2, 1.8], [5.5, -6, 2.2, 1.8],
  [-5.5, 7.5, 2.2, 1.8], [5.5, 7.5, 2.2, 1.8],
  [-5.5, 12, 2.2, 1.8], [5.5, 12, 2.2, 1.8],
  [-6.5, 16, 2.2, 1.8], [6.5, 16, 2.2, 1.8],
  [6.5, 21, 2.2, 2]
];
const TECH = ['steel', 'pipe', 'mirror'];

// 单层标准掩体：h = H[tier]，y = 楼层基准 + H[tier]/2。
const cover = (c, x, z, w, d, tier, kind, f, opts = {}) => {
  const h = c.H[tier];
  return c.add(x, f * 4 + h / 2, z, w, h, d, kind, { tier, ...opts });
};
// 薄装饰：一律 solid:false，贴在楼板面上方 0.02。
const flat = (c, x, z, f, w, d, kind = 'light', opts = {}) =>
  c.add(x, f * 4 + .02, z, w, .04, d, kind, { solid: false, ...opts });
const dec = (c, x, y, z, w, h, d, kind, opts = {}) =>
  c.add(x, y, z, w, h, d, kind, { solid: false, ...opts });
const glow = (c, x, z, f, w, d) => dec(c, x, f * 4 + 1.95, z, w, .12, d, 'light');
// 结构立柱：建筑结构，不属三档掩体，不带 tier。
const post = (c, x, z, f, kind = 'pillar') => c.add(x, f * 4 + 1.7, z, .9, 3.4, .9, kind);
// 下趴上站堆叠：上层四周内缩 0.4 / 0.35 >= 0.32，base 为地面基准。
const stack = (c, x, z, f, kind = 'crate') => {
  cover(c, x, z, 2.6, 2.2, 'prone', kind, f);
  const up = c.H.stand - c.H.prone;
  c.add(x, f * 4 + c.H.prone + up / 2, z, 1.8, up, 1.5, kind, { tier: 'stand', base: f * 4 });
};
// 机关闸门：active 仅用 whenOn / whenOff，按站姿掩体高度规范化。
const gate = (c, id, x, z, f, active, w = 2.4, d = .7) =>
  c.put(id, x, f * 4 + c.H.stand / 2, z, w, c.H.stand, d, 'steel', { active, tier: 'stand' });
// 横向轨道机关：partPosition 只用 m.railX 与 z2 改 x/z，不改 y，无垂直移动。
const shuttle = (c, id, x, z, z2, f, tier = 'crouch', kind = 'steel') =>
  c.put(id, x, f * 4 + c.H[tier] / 2, z, 2.2, c.H[tier], 1.8, kind, { move: 'rail', z2, tier });
// 推移机关：partPosition 用 m.carts[id] 改 x，baseX 为初始位置。
const sled = (c, id, x, z, f, tier = 'crouch', kind = 'cart') =>
  c.put(id, x, f * 4 + c.H[tier] / 2, z, 2.4, c.H[tier], 1.6, kind, { move: 'cart', baseX: x, tier });
// 扫光带：渲染层硬编码 x = ±9 与 m.on 绑定，因此 x 固定 ±9 且 solid:false。
const beams = (c, z, d) => {
  for (const x of [-9, 9]) dec(c, x, 4.034, z, 4, .064, d, 'beam');
};

export const MAP_TEMPLATES = Object.freeze({
  // 环形回廊 + 中央核心：三层同轴中空堆芯，切角矩形环廊留下可双向绕行的缺口，
  // 环内辐条光带把长视线切成短段，外层与内层档位节奏逐层变化。
  'orbital-station': c => {
    const v = c.variant, s = v === 1 ? -1 : 1;
    for (let f = 0; f < 3; f++) {
      for (const dx of [-3.2, 3.2]) for (const dz of [-2, 2])
        cover(c, dx, -7 + dz, 1.6, 1.4, f === 0 ? 'prone' : 'stand', 'pipe', f);
      dec(c, 0, f * 4 + 1.7, -7, 1.3, 3.4, 1.3, 'light');
      glow(c, 0, -7, f, 2.2, 2.2);
      OUTER.forEach(([x, z, w, d], i) => {
        if ((i + f + v) % 3 === 0) return;
        cover(c, x, z, w, d, ['stand', 'crouch', 'prone'][(i + f + v) % 3], TECH[(i + v) % 3], f);
      });
      for (const x of [-6.5, 6.5]) flat(c, x, -4, f, .42, 20, 'mark');
      flat(c, s * 2.6, -7, f, .5, 7, 'belt');
      for (const z of [-18, 10]) glow(c, s * 10.5, z, f, 1.2, 2.4);
    }
    for (const [x, z] of [[-7, -17], [7, -17], [-7, 16], [7, 16]]) post(c, x, z, 1);
    gate(c, 'orb-gate-w', -5.5 * s, -6, 1, v === 2 ? 'whenOn' : 'whenOff');
    gate(c, 'orb-gate-e', 5.5 * s, -6, 1, v === 2 ? 'whenOff' : 'whenOn');
    sled(c, 'orb-trolley', -6, -19.5, 1);
    beams(c, [-10, -6, -14][v], [24, 20, 18][v]);
  },

  // 堆芯 + 泄压环廊：底层密集内环（防守据点），中层内外双排窄廊（分区推进），
  // 顶层稀疏镜面长视线狙击道；泄压池与闸门朝向按 variant 换向。
  'reactor-core': c => {
    const v = c.variant, s = v === 2 ? -1 : 1, z2 = [-16, -18, 12][v];
    // 底层堆芯八向管阵，围出中空泄压腔。
    for (const dx of [-4.4, 4.4]) for (const dz of [-2.4, 0, 2.4])
      cover(c, dx, -6 + dz, 1.6, 1.5, dx > 0 ? 'stand' : 'crouch', 'pipe', 0);
    dec(c, 0, 1.7, -6, 1.4, 3.4, 1.4, 'light');
    for (const [x, z] of [[-11, -21.5], [11, -21.5], [-9.5, 6.5], [11, 12]])
      cover(c, x, z, 2.2, 2, 'prone', 'steel', 0);
    // 中层泄压环廊：外排与内排错位留缝，构成窄通道。
    for (let i = 0; i < OUTER.length; i++) {
      if ((i + v) % 3 === 0) continue;
      const [x, z, w, d] = OUTER[i];
      cover(c, x, z, w, d, i % 2 ? 'stand' : 'crouch', TECH[(i + v) % 3], 1);
    }
    for (let i = 0; i < INNER.length - 1; i++) {
      if ((i + 2 * v) % 3 === 0) continue;
      const [x, z, w, d] = INNER[i];
      cover(c, x, z, w, d, (i + v) % 2 ? 'prone' : 'stand', 'steel', 1);
    }
    // 顶层长视线：两侧镜板夹出狙击道，中间留贯通走廊。
    for (const z of [-16, -8.5, 14.5]) {
      cover(c, -9, z, 1.6, 3, 'stand', 'mirror', 2);
      cover(c, 9, z + (v === 1 ? 1.5 : 0), 1.6, 3, 'stand', 'mirror', 2);
    }
    for (let f = 0; f < 3; f++) {
      for (const x of [-3, 3]) flat(c, x, -6 + f, f, .36, 22, 'mark');
      flat(c, s * 6.5, -4, f, .6, 18, 'belt');
      glow(c, 0, -6, f, 2.4, 2.4);
    }
    // 泄压池：位置与显隐状态随 variant 变化，均为薄装饰。
    flat(c, s * 11, v === 1 ? 10 : -10, 0, 4, 8, v === 2 ? 'water' : 'lava', { active: 'whenOff' });
    flat(c, -s * 11, v === 2 ? -6 : 12, 1, 3.6, 7, 'water', { active: 'whenOff' });
    gate(c, 'core-vent-w', -5.5 * s, -9.5, 1, v === 1 ? 'whenOn' : 'whenOff');
    gate(c, 'core-vent-e', 5.5 * s, -9.5, 1, v === 1 ? 'whenOff' : 'whenOn');
    shuttle(c, 'core-carrier', -8, -19.5, z2, 0);
  },

  // 全息矩阵 + 分区推进：三道横向分区隔断逐段开合，隔断缺口左右交替；
  // 每段配全息光柱、传送带与不同档位的镜面掩体，形成密-疏-密的推进节奏。
  'holo-array': c => {
    const v = c.variant, s = v === 1 ? -1 : 1;
    const zones = [12, -6, -22];
    for (let q = 0; q < zones.length; q++) {
      const z = zones[q], gap = (q + v) % 2 === 0 ? 1 : -1;
      for (const x of [-10.5, -5.5, 5.5, 10.5]) {
        if (Math.sign(x) === gap && Math.abs(x) < 8) continue;
        const tier = ['stand', 'crouch', 'prone'][(q + v + (x > 0 ? 1 : 0)) % 3];
        cover(c, x, z, 2.2, 1.7, tier, q === 1 ? 'mirror' : 'steel', q === 2 ? 2 : q);
      }
      for (const f of [0, 2]) {
        flat(c, s * 3.4, z, f, .4, 5.6, 'mark');
        flat(c, -s * 8, z, f, 1.1, 4.4, 'belt');
      }
      dec(c, s * 2.2, 4 + 1.7, z, 1.2, 3.4, 1.2, 'light');
      glow(c, -s * 8, z, 1, 2, 1.4);
    }
    // 阵列基座：三层同 x 不同 z 的低掩体节奏，避开公共货车的横向推移带。
    for (let f = 0; f < 3; f++) {
      for (const z of [-19, -14.5, 5, 16]) {
        const x = (f + v) % 2 ? 4.6 : -4.6;
        cover(c, x, z, 2.2, 1.8, (f + v) % 2 ? 'prone' : 'crouch', TECH[(f + v) % 3], f);
      }
      for (const x of [-7, 7]) flat(c, x, -3, f, .3, 26, 'light');
      flat(c, s * 4.6, -3, f, .5, 24, 'mark');
    }
    for (const [x, z, f] of [[-7, -19, 1], [7, -19, 1], [-7, 19, 2], [7, 19, 2]]) post(c, x, z, f);
    // 可跳上的下趴 + 内缩站姿上层，构成矩阵侧翼的高低差节奏。
    stack(c, -10.5, 15.5, 1); stack(c, 10.5, 15.5, 1);
    gate(c, 'holo-phase-w', -5.5 * s, -9, 1, v === 2 ? 'whenOn' : 'whenOff');
    gate(c, 'holo-phase-e', 5.5 * s, -9, 1, v === 2 ? 'whenOff' : 'whenOn');
    shuttle(c, 'holo-float', -8, -19.5, [12, -16, -8][v], 2);
    beams(c, [-10, -8, -12][v], [24, 22, 18][v]);
  },

  // 三层升降井 + 竖井侧廊：同一竖井在三层同轴开口，井框立柱与光柱贯通三层；
  // 每层侧廊落在交替一侧，井口由 whenOn/whenOff 闸门分段，形成垂直交火视线。
  'elevator-shaft': c => {
    const v = c.variant, s = v === 2 ? -1 : 1;
    for (let f = 0; f < 3; f++) {
      for (const dx of [-3, 3]) for (const dz of [-3, 3]) post(c, dx, -8 + dz, f);
      dec(c, 0, f * 4 + 1.7, -8, 1.5, 3.4, 1.5, 'light');
      flat(c, 0, -8, f, 2.4, 2.4, 'panel');
      glow(c, 0, -8, f, 2.6, 2.6);
      // 侧廊：按楼层与 variant 交替落在一侧或双侧，窄廊掩体按短间距排布。
      const sides = f === (v % 3) ? [-1, 1] : [s * (f % 2 ? 1 : -1)];
      for (const side of sides) {
        for (const z of [-22.5, -14, 6.5, 12, 16]) {
          if ((z + f + v + (side < 0 ? 1 : 0)) % 4 === 0) continue;
          cover(c, side * 10.5, z, 2, 1.8, (f + v) % 2 ? 'crouch' : 'stand', TECH[(f + v) % 3], f);
        }
        flat(c, side * 7.8, -4, f, .4, 26, 'mark');
        flat(c, side * 3.6, -8, f, .6, 8, 'belt');
      }
    }
    for (const [x, z, f] of [[-6, -18, 0], [6, -18, 0], [-6, 18, 2], [6, 18, 2]]) post(c, x, z, f);
    gate(c, 'shaft-lock-w', -5.5 * s, -8, 1, v === 1 ? 'whenOn' : 'whenOff');
    gate(c, 'shaft-lock-e', 5.5 * s, -8, 1, v === 1 ? 'whenOff' : 'whenOn');
    sled(c, 'shaft-car', -6, -19.5, 0);
    flat(c, s * 11, v === 1 ? 10 : -18, 0, 3.6, 7, 'water', { active: 'whenOff' });
  },

  // 星舰干坞 + 龙骨平台：两条纵向低台夹出长龙骨通道，横向肋骨把窄廊与开阔广场交替切开；
  // 两台轨道吊台沿 z 换位，构成移动掩体与高低差节奏。
  'shipyard': c => {
    const v = c.variant, s = v === 2 ? -1 : 1;
    const keel = [-20, -14, -8, 5, 12.5, 15.5];
    for (let f = 0; f < 3; f++) {
      for (let i = 0; i < keel.length; i++) {
        if ((i + f + v) % 4 === 0) continue;
        for (const side of [-1, 1]) {
          cover(c, side * 4.6, keel[i], 2.2, 1.7, (i + f) % 2 ? 'prone' : 'crouch', 'steel', f);
        }
      }
      // 横向肋骨：左右各一段，中间保留可通行的龙骨广场。
      for (const z of [-14.5, -6, 12.5, 18]) {
        if ((z + f * 3 + v) % 8 === 0) continue;
        for (const side of [-1, 1])
          cover(c, side * 10.5, z + (side * s === 1 ? .8 : -.8), 2.4, 1.6, 'stand', TECH[(f + v) % 3], f);
      }
      for (const x of [-2.2, 2.2]) flat(c, x, -2, f, .55, 30, 'belt');
      flat(c, 0, -2, f, .34, 30, 'mark');
      for (const z of [-16, 4, 14]) glow(c, s * 4.6, z, f, 1.4, 2.2);
    }
    for (const [x, z, f] of [[-7, -21, 1], [7, -21, 1], [-7, 20, 2], [7, 20, 2]]) post(c, x, z, f);
    gate(c, 'dock-gate-w', -5.5 * s, -6, 1, v === 1 ? 'whenOn' : 'whenOff');
    gate(c, 'dock-gate-e', 5.5 * s, -6, 1, v === 1 ? 'whenOff' : 'whenOn');
    shuttle(c, 'keel-cradle-a', -8, -18.5, [-8, 12, -16][v], 1);
    shuttle(c, 'keel-cradle-b', -8, 15.5, [5, -6, 20][v], 2, 'prone', 'crate');
  },

  // 深空观测环 + 旋转廊桥：顶层外环镜板形成 360° 观测回廊，径向桥段按供电显隐，
  // 底层与中层以不同半径的同心环段交替，长扫光带与导流线切分环内视线。
  'observation-ring': c => {
    const v = c.variant, s = v === 1 ? -1 : 1;
    for (let f = 0; f < 3; f++) {
      for (let i = 0; i < OUTER.length; i++) {
        if ((i + 2 * f + v) % 3 === 0) continue;
        const [x, z, w, d] = OUTER[i];
        cover(c, x, z, w, d, f === 2 ? 'stand' : (i % 2 ? 'crouch' : 'prone'),
          f === 2 ? 'mirror' : TECH[(i + v) % 3], f);
      }
      for (const x of [-6.8, 6.8]) flat(c, x, -3, f, .34, 24, 'mark');
      flat(c, s * 3.2, -3, f, .5, 22, 'belt');
      for (const z of [-18, 0, 16]) glow(c, s * 9, z, f, 1.1, 2.6);
    }
    // 旋转廊桥：四段径向低台，位置随 variant 旋转，供电切换显隐的桥头闸门。
    for (let i = 0; i < 4; i++) {
      const x = (i % 2 ? 1 : -1) * (5.6 + v * .4), z = (i < 2 ? -1 : 1) * (7 + v);
      cover(c, x, z, 2.2, 1.7, 'prone', 'steel', 1);
      flat(c, x, z, 1, 2.6, 2.2, 'panel');
    }
    for (const [x, z, f] of [[-6, -17, 0], [6, -17, 0], [-6, 17, 2], [6, 17, 2]]) post(c, x, z, f);
    gate(c, 'obs-bridge-w', -5.5 * s, -13, 1, v === 2 ? 'whenOn' : 'whenOff');
    gate(c, 'obs-bridge-e', 5.5 * s, -13, 1, v === 2 ? 'whenOff' : 'whenOn');
    sled(c, 'obs-anchor', -6, -19.5, 1);
    beams(c, [-10, -12, -8][v], [24, 20, 22][v]);
  }
});
