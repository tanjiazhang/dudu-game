// 第 12-21 关（makeWorld index 11..20）地图结构蓝图，纯数据模块，不 import 任何模块、不依赖 DOM。
// 差异来自空间构造：多层室内主楼、方形中庭、室外混合 1/2 层小房子、方形场地、纵深窄道加侧翼房。
// 约束：indoor 必有 main 且 houses 为空；非 indoor 的 main 必为 null；小房子不与出生点/出口/终端重叠。
export const BLUEPRINTS_B = [
  {
    key: 'b12-forge-spine', site: 'indoor', shape: 'long',
    hx: 18, hz: 30, levels: 4,
    main: {levels: 4, w: 26, d: 44, x: 0, z: 0}, houses: [], road: null,
    spawn: [0, 24], exit: [0, -24, 3],
    pads: {main: [8, 2, 4], supply: [-8, 0, 14], vent: [6, 1, -12]},
    theme: 'industrial', name: '四层纵长熔炉主楼'
  },
  {
    key: 'b13-glass-atrium', site: 'indoor', shape: 'atrium',
    hx: 24, hz: 24, levels: 3,
    main: {levels: 3, w: 36, d: 36, x: 0, z: 0}, houses: [], road: null,
    spawn: [0, 18], exit: [0, -18, 2],
    pads: {main: [10, 2, -6], supply: [-10, 0, 10], vent: [8, 1, -12]},
    theme: 'sci-fi', name: '方形玻璃中庭三层环廊'
  },
  {
    key: 'b14-cross-bridge', site: 'indoor', shape: 'cross',
    hx: 28, hz: 24, levels: 3,
    main: {levels: 3, w: 44, d: 32, x: 0, z: 0}, houses: [], road: null,
    spawn: [0, 18], exit: [0, -18, 2],
    pads: {main: [12, 2, -6], supply: [-12, 0, 8], vent: [10, 1, -10]},
    theme: 'sci-fi', name: '十字叠层舰桥主楼'
  },
  {
    key: 'b15-double-hall', site: 'indoor', shape: 'rect',
    hx: 26, hz: 22, levels: 2,
    main: {levels: 2, w: 38, d: 30, x: 0, z: 0}, houses: [], road: null,
    spawn: [18, 0], exit: [-18, 0, 1],
    pads: {main: [10, 1, -6], supply: [-8, 0, 10], vent: [6, 0, -10]},
    theme: 'industrial', name: '双层宽厅动力主楼'
  },
  {
    key: 'b16-mixed-yard', site: 'outdoor', shape: 'square',
    hx: 26, hz: 26, levels: 2, main: null,
    houses: [
      {x: -15, z: 14, w: 8, d: 8, levels: 2, door: 'e'},
      {x: 15, z: 14, w: 8, d: 8, levels: 1, door: 'w'},
      {x: -15, z: -14, w: 8, d: 8, levels: 1, door: 'e'},
      {x: 15, z: -14, w: 8, d: 8, levels: 2, door: 'w'},
      {x: 0, z: 15, w: 7, d: 6, levels: 1, door: 'n'},
      {x: 0, z: -15, w: 7, d: 6, levels: 2, door: 's'}
    ],
    road: null,
    spawn: [0, 21], exit: [0, -21, 0],
    pads: {main: [0, 0, 0], supply: [-8, 0, -4], vent: [8, 0, 4]},
    theme: 'outdoor', name: '方场六屋一二层混合院落'
  },
  {
    key: 'b17-ruin-row', site: 'outdoor', shape: 'rect',
    hx: 30, hz: 22, levels: 2, main: null,
    houses: [
      {x: -18, z: 9, w: 9, d: 8, levels: 2, door: 'n'},
      {x: -2, z: 9, w: 9, d: 8, levels: 2, door: 'e'},
      {x: 14, z: 9, w: 9, d: 8, levels: 2, door: 'n'},
      {x: -2, z: -9, w: 10, d: 8, levels: 2, door: 's'}
    ],
    road: null,
    spawn: [24, 0], exit: [-24, 0, 0],
    pads: {main: [0, 0, 0], supply: [8, 0, -8], vent: [-10, 0, -8]},
    theme: 'ruins', name: '横宽废墟四栋双层石屋'
  },
  {
    key: 'b18-stagger-lane', site: 'outdoor', shape: 'long',
    hx: 20, hz: 30, levels: 1, main: null,
    houses: [
      {x: -10, z: 16, w: 8, d: 7, levels: 1, door: 'e'},
      {x: 10, z: 6, w: 8, d: 7, levels: 1, door: 'w'},
      {x: -10, z: -6, w: 8, d: 7, levels: 1, door: 'e'},
      {x: 10, z: -16, w: 8, d: 7, levels: 1, door: 'w'}
    ],
    road: null,
    spawn: [0, 24], exit: [0, -24, 0],
    pads: {main: [0, 0, 0], supply: [0, 0, 10], vent: [0, 0, -10]},
    theme: 'urban', name: '纵长单层错列屋巷'
  },
  {
    key: 'b19-deep-road', site: 'road', shape: 'long',
    hx: 17, hz: 32, levels: 2, main: null,
    houses: [
      {x: -9, z: 18, w: 7, d: 7, levels: 2, door: 'e'},
      {x: 9, z: 10, w: 7, d: 7, levels: 1, door: 'w'},
      {x: -9, z: -8, w: 7, d: 7, levels: 1, door: 'e'},
      {x: 9, z: -18, w: 7, d: 7, levels: 2, door: 'w'}
    ],
    road: {axis: 'z', w: 8, d: 52},
    spawn: [0, 26], exit: [0, -26, 0],
    pads: {main: [0, 0, 0], supply: [-2, 0, 10], vent: [2, 0, -10]},
    theme: 'urban', name: '纵深窄道四座侧翼屋'
  },
  {
    key: 'b20-arena-corners', site: 'arena', shape: 'square',
    hx: 24, hz: 24, levels: 1, main: null,
    houses: [
      {x: -14, z: 14, w: 9, d: 9, levels: 1, door: 'e'},
      {x: 14, z: 14, w: 9, d: 9, levels: 1, door: 'w'},
      {x: -14, z: -14, w: 9, d: 9, levels: 1, door: 'e'},
      {x: 14, z: -14, w: 9, d: 9, levels: 1, door: 'w'}
    ],
    road: null,
    spawn: [0, 20], exit: [0, -20, 0],
    pads: {main: [0, 0, 0], supply: [-6, 0, -6], vent: [6, 0, 6]},
    theme: 'urban', name: '方形场地四角单层房'
  },
  {
    key: 'b21-slim-road', site: 'road', shape: 'rect',
    hx: 16, hz: 30, levels: 1, main: null,
    houses: [
      {x: -8, z: 14, w: 7, d: 8, levels: 1, door: 'e'},
      {x: 8, z: 2, w: 7, d: 8, levels: 1, door: 'w'},
      {x: -8, z: -14, w: 7, d: 8, levels: 1, door: 'e'}
    ],
    road: {axis: 'z', w: 6, d: 48},
    spawn: [0, 24], exit: [0, -24, 0],
    pads: {main: [0, 0, -4], supply: [1, 0, 8], vent: [-1, 0, -8]},
    theme: 'ruins', name: '窄幅深道三座单层侧屋'
  }
];
