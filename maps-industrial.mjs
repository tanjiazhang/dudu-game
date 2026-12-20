// 工业 / 废墟主题地图模板：只负责「每关专属几何」。
// 纯数据模块，不 import 任何模块，不触碰 DOM/window；模板只经 ctx.add / ctx.put 追加几何，返回 undefined。
// 公共骨架（楼板、楼梯、外墙、立柱、通用掩体、pads、items、patrols）由集成层保留。
// 约定：x/y/z 为盒中心，w/h/d 为全尺寸；楼层基准 0/4/8；掩体档位高度取 ctx.H。
// 所有实心几何满足 |x|+w/2<=15.4（避开 x=+-18/+-19 楼梯井与 x=16 滑铲道）、
// |x|-w/2>2.9（保证三层楼板南北主线和 (0,8,-22) 出口通畅）。

// 三档标准掩体：底面贴楼板，中心 y = 楼层基准 + H[tier]/2。
function cv(c, f, x, z, w, d, tier, kind, extra = {}) {
  return c.add(x, 4 * f + c.H[tier] / 2, z, w, c.H[tier], d, kind, { tier, ...extra });
}
// 贴地薄装饰（mark/trim/belt/water/lava/beam），默认 y=floor+.014、h=.028。
function fl(c, f, x, z, w, d, kind, extra = {}, y = .014, h = .028) {
  return c.add(x, 4 * f + y, z, w, h, d, kind, { solid: false, ...extra });
}
// 任意高度的薄装饰（顶灯、低台阶、边条）。
function dc(c, f, x, z, w, h, d, kind, y, extra = {}) {
  return c.add(x, 4 * f + y, z, w, h, d, kind, { solid: false, ...extra });
}
const lamp = (c, f, x, z, y = 3.42) => dc(c, f, x, z, .66, .16, .66, 'light', y);
const step = (c, f, x, z, w = 2.2, d = 1.8) => dc(c, f, x, z, w, .32, d, 'step', .16);
// 护栏 rail 必须是实心件；细窄立边不占用掩体档位。
function gr(c, f, x, z, w, d) {
  return c.add(x, 4 * f + .55, z, w, 1.1, d, 'rail');
}
// 沿轨移动的铸件：partPosition 的 x 由 m.railX 决定（缺省 -8），z 在 z / z2 间切换，不改 y。
function railCast(c, id, f, z, z2, kind, tier, w, d, extra = {}) {
  return c.put(id, -8, 4 * f + c.H[tier] / 2, z, w, c.H[tier], d, kind, { move: 'rail', z2, tier, ...extra });
}
// 可推移钢盾车：x 由 m.carts[id] 驱动并被限制在 [-12,12]，z 固定。
function shieldCart(c, id, x, z, hp = 170) {
  return c.put(id, x, c.H.crouch / 2, z, 2.4, c.H.crouch, 1.4, 'cart',
    { move: 'cart', baseX: x, tier: 'crouch', hp });
}
// 缆绳闸门：缆绳 id 固定 service-cable，闸门 active:'cable'。side 决定闸门所在侧。
function cableGate(c, f, x, z, side) {
  c.put('service-shutter', x, 4 * f + c.H.stand / 2, z, 3.1, c.H.stand, .46, 'steel',
    { active: 'cable', tier: 'stand' });
  // 缆绳必须实心：collisionIndex 只收 solid，rayWorld 打不到缆绳就无法用刀/子弹触发 active:'cable' 闸门。
  // 这是模板中「薄装饰 solid:false」约定的唯一例外；与 service-shutter 留 .6 米以上间隙，且位于侧翼、不挡南北主线。
  // 缆绳放在闸门朝内的一侧（-side）：朝外（+side）会贴近公共骨架 x=+-14 立柱，其 fits 的 r=.32 膨胀范围
  // 会把缆绳正前方 2 米的标准站位压成 prone，射线打到 foundation 而非缆绳。
  c.put('service-cable', x - side * 2.3, 4 * f + 1.01, z + .36, .16, 1.65, .16, 'light',
    { hp: 35, cable: true });
  for (const s of [-1, 1]) c.add(x + s * 1.85, 4 * f + 1.52, z, .5, 3.04, .6, 'pillar');
}

export const MAP_TEMPLATES = Object.freeze({
  // 熔炉车间 + 浇铸广场：一层开阔浇铸广场与熔渣/传送带，二层狭窄检修廊夹一条移动铸件轨道，
  // 三层控制桥高台。掩体密度按 疏-密-疏 交替，长视线由二层双管壁和三层钢盾切段。
  'foundry': ctx => {
    const c = ctx, v = c.variant;
    const side = [1, -1, 1][v], off = [0, 1.1, -1.1][v];
    const beltZ = [2, -3, 6][v], lavaZ = [-10, -14, -7][v], castZ = [-16, -12, 4][v];

    // 一层：浇铸广场（导流线、传送带、熔渣池、可破坏木箱与钢盾）
    fl(c, 0, 0, beltZ, 26, 1.5, 'belt', { active: 'whenOn' }, .031, .062);
    for (const x of [-6 - off, 6 + off]) for (const z of [-16, -8, 0, 8])
      fl(c, 0, x, z, .42, 3, 'mark');
    fl(c, 0, side * 9.5, lavaZ, 6, 7, 'lava', { active: 'whenOff' }, .035, .066);
    fl(c, 0, -side * 9.5, lavaZ + 4, 5.5, 6, 'lava', { active: 'whenOff' }, .035, .066);
    for (const [x, z] of [[-8.6 + off, 11], [9.5 + off, -2], [-5.6 + off, -13]])
      cv(c, 0, x, z, 2.3, 1.9, 'crouch', 'crate', { hp: 110 });
    for (const [x, z] of [[6.5, -8], [-7.5, -17], [11.5, -12]])
      cv(c, 0, x, z, 2.6, 1.2, 'prone', 'sand');
    for (const x of [-11.5, 11.5]) for (const z of [-6, -15])
      cv(c, 0, x, z, 2.6, 1.2, 'stand', 'steel');
    for (const x of [-4 - v * 1.2, 4 + v * 1.2]) for (const z of [-12, 0, 12])
      lamp(c, 0, x, z);
    for (const x of [-13.5, 13.5]) fl(c, 0, x, 0, .14, 28, 'trim', {}, .05, .1);

    // 二层：狭窄检修廊（长管墙）+ 移动铸件轨道 + 月台护栏
    for (const x of [-4.6 - off * .3, 4.6 + off * .3])
      cv(c, 1, x, -6, 1.2, 11, 'stand', 'pipe');
    for (const x of [-9 - off, 9 + off]) {
      cv(c, 1, x, -6, 2.4, 2.2, 'crouch', 'crate', { hp: 120 });
      cv(c, 1, x, 6, 2.6, 2, 'stand', 'steel');
    }
    for (const x of [-6.5, 6.5]) cv(c, 1, x, 13, 2.4, 1.4, 'prone', 'sand');
    railCast(c, 'foundry-cast', 1, -3, castZ, 'steel', 'stand', 3.2, 2.1);
    fl(c, 1, 0, -3, 1.8, 26, 'belt', {}, .031, .06);
    for (const x of [-13.2, 13.2]) gr(c, 1, x, -6, .12, 18);
    for (const x of [-4.6, 4.6]) for (const z of [-14, -2]) lamp(c, 1, x, z, 3.42);
    step(c, 1, 0, 4);
    for (const x of [-13, 13]) fl(c, 1, x, -2, .14, 24, 'trim', {}, .05, .1);

    // 三层：控制桥高台（稀疏站姿钢盾 + 中箱节奏）
    for (const x of [-8 - off, 8 + off]) cv(c, 2, x, -13, 2.6, 2.2, 'stand', 'steel');
    for (const x of [-5.5 - off, 5.5 + off]) cv(c, 2, x, -3, 2.2, 1.8, 'crouch', 'crate', { hp: 100 });
    for (const x of [-11, 11]) cv(c, 2, x, -6, 2.4, 1.5, 'prone', 'sand');
    for (const x of [-4.5, 4.5]) cv(c, 2, x, 14, 2.2, 1.6, 'crouch', 'crate', { hp: 95 });
    for (const x of [-6, 6]) for (const z of [-16, -6]) lamp(c, 2, x, z, 3.42);
    for (const x of [-7 - off, 7 + off]) for (const z of [-18, -2])
      fl(c, 2, x, z, .42, 2.6, 'mark');
    for (const x of [-12.8, 12.8]) gr(c, 2, x, -2, .12, 12);
    for (const x of [-13, 13]) fl(c, 2, x, -2, .14, 20, 'trim', {}, .05, .1);
  },

  // 淹水管廊 + 干区高台：低管道只允许匍匐穿越，干区从二层/三层绕行；
  // 排水后积水消失（water/watergate 均为 whenOff），水闸为趴姿可跳过。
  'pumpworks': ctx => {
    const c = ctx, v = c.variant;
    const dry = [1, -1, 1][v], off = [0, 1.2, -1.2][v];
    const poolZ = [-8, -12, -5][v], cartX = [-8, 8, -6][v];

    // 低管道顶盖（建筑结构，非三档掩体）与排水闸：保留既有物理契约。
    c.put('pumpworks-culvert', 0, 1.08, -9, 4.6, .85, 8.8, 'pipe');
    c.put('watergate', 0, c.H.prone / 2, -4.75, 3.7, c.H.prone, .5, 'steel',
      { active: 'whenOff', tier: 'prone' });
    for (const x of [-2.35, 2.35]) fl(c, 0, x, -9, .14, 8.8, 'trim');
    fl(c, 0, dry * 9.5, poolZ, 6.5, 9, 'water', { active: 'whenOff' }, .031, .062);
    fl(c, 0, -dry * 9.5, poolZ + 3, 5.5, 7, 'water', { active: 'whenOff' }, .031, .062);
    shieldCart(c, 'pumpworks-shield', cartX, 2, 180);

    // 一层：淹水管廊两侧干区掩体节奏
    for (const x of [-6 - off, 6 + off]) cv(c, 0, x, 8, 2.2, 2, 'crouch', 'crate', { hp: 110 });
    for (const x of [-10, 10]) {
      cv(c, 0, x, -16, 2.4, 1.6, 'stand', 'pipe');
      cv(c, 0, x, 3, 2.4, 1.2, 'prone', 'sand');
    }
    for (const x of [-4.5 - off, 4.5 + off]) for (const z of [-18, -6, 6, 18])
      fl(c, 0, x, z, .42, 2.4, 'mark');
    for (const x of [-7 - v, 7 + v]) for (const z of [-14, 6]) lamp(c, 0, x, z, 2.9);
    step(c, 0, 0, 11);

    // 二层：干区高台绕行主道
    for (const x of [-6.5 - off, 6.5 + off]) gr(c, 1, x, -2, .12, 20);
    for (const x of [-9 - off, 9 + off]) cv(c, 1, x, -8, 2.4, 2.2, 'stand', 'steel');
    for (const x of [-6 - off, 6 + off]) cv(c, 1, x, -15, 2.2, 1.8, 'crouch', 'crate', { hp: 120 });
    for (const x of [-10, 10]) cv(c, 1, x, 6, 2.4, 1.6, 'prone', 'sand');
    fl(c, 1, 0, -2, 1.6, 30, 'belt', {}, .031, .06);
    for (const x of [-8 - off, 8 + off]) for (const z of [-16, -6, 4])
      fl(c, 1, x, z, .42, 2.4, 'mark');
    for (const x of [-6, 6]) for (const z of [-13, 3]) lamp(c, 1, x, z, 3.42);
    step(c, 1, 0, 12);
    for (const x of [-13, 13]) fl(c, 1, x, -2, .14, 24, 'trim', {}, .05, .1);

    // 三层：泵控室俯瞰位
    for (const x of [-8 - off, 8 + off]) cv(c, 2, x, -14, 2.6, 2.2, 'stand', 'steel');
    for (const x of [-5.5, 5.5]) cv(c, 2, x, -4, 2.2, 1.8, 'crouch', 'crate', { hp: 100 });
    for (const x of [-11.5, 11.5]) cv(c, 2, x, -8, 2.2, 1.4, 'prone', 'sand');
    for (const x of [-12.8, 12.8]) gr(c, 2, x, -4, .12, 12);
    for (const x of [-6 - off, 6 + off]) for (const z of [-16, -2])
      fl(c, 2, x, z, .42, 2.4, 'mark');
    for (const x of [-6, 6]) for (const z of [-14, -2]) lamp(c, 2, x, z, 3.42);
    for (const x of [-13, 13]) fl(c, 2, x, -4, .14, 20, 'trim', {}, .05, .1);
  },

  // 编组月台 + 道岔长道：二层月台为中央防守据点，两条长道提供远距视线压制，
  // 一层检修地道与三层信号高架形成高低差；缆绳闸控制侧翼地道开合。
  'rail-yard': ctx => {
    const c = ctx, v = c.variant;
    const side = [1, -1, 1][v], track = [10, 12, 8][v], shift = [0, 1.3, -1.3][v];
    const carZ = [11, -3, -14][v], gateZ = [-6, -9, -3][v], cartX = [-7, 7, -5][v];

    cableGate(c, 0, side * 11, gateZ, side);
    shieldCart(c, 'rail-yard-shield', cartX, 4, 180);
    railCast(c, 'rail-yard-car', 1, -3, carZ, 'steel', 'stand', 3.6, 2.2);
    c.put('rail-yard-signal', side * 7.5, 4 + c.H.stand / 2, -11, 2.8, c.H.stand, .6, 'steel',
      { active: 'whenOn', tier: 'stand' });

    // 一层：检修地道 + 道岔导流线
    for (const x of [-8 - shift, 8 + shift]) cv(c, 0, x, 10, 2.6, 2.2, 'crouch', 'crate', { hp: 120 });
    for (const x of [-11, 11]) cv(c, 0, x, -15, 2.4, 1.6, 'stand', 'steel');
    for (const x of [-6.5, 6.5]) cv(c, 0, x, -18, 2.4, 1.5, 'prone', 'sand');
    for (const x of [-track, track]) fl(c, 0, x, 0, .42, 32, 'mark');
    for (const x of [-5 - v, 5 + v]) for (const z of [-14, 0, 14]) lamp(c, 0, x, z, 2.9);
    step(c, 0, 0, -20);

    // 二层：编组月台据点 + 两条长道岔道
    for (const x of [-track, track]) fl(c, 1, x, 0, 1.6, 34, 'belt', {}, .031, .06);
    for (let j = 0; j < 4; j++) for (const x of [-track, track])
      fl(c, 1, x, -15 + j * (6 + v), 1.2, 2.4, 'mark');
    for (const x of [-6 - shift, 6 + shift]) gr(c, 1, x, -2, .12, 20);
    for (const x of [-9 - shift, 9 + shift]) {
      cv(c, 1, x, 2, 2.8, 2.4, 'stand', 'steel');
      cv(c, 1, x, -8, 2.6, 2, 'crouch', 'crate', { hp: 130 });
    }
    for (const x of [-5.5 - shift, 5.5 + shift]) cv(c, 1, x, -14, 2.4, 1.6, 'prone', 'sand');
    for (const x of [-12, 12]) cv(c, 1, x, -14, 2.2, 1.8, 'crouch', 'crate', { hp: 110 });
    for (const x of [-5, 5]) for (const z of [-16, 0, 14]) lamp(c, 1, x, z, 3.42);
    for (const x of [-13, 13]) fl(c, 1, x, -2, .14, 24, 'trim', {}, .05, .1);

    // 三层：信号高架
    for (const x of [-8 - shift, 8 + shift]) cv(c, 2, x, -14, 2.6, 2.2, 'stand', 'steel');
    for (const x of [-5.5, 5.5]) cv(c, 2, x, -4, 2.2, 1.8, 'crouch', 'crate', { hp: 100 });
    for (const x of [-11.5, 11.5]) cv(c, 2, x, -8, 2.2, 1.4, 'prone', 'sand');
    for (const x of [-12.8, 12.8]) gr(c, 2, x, -4, .12, 12);
    for (const x of [-7, 7]) for (const z of [-16, -2]) fl(c, 2, x, z, .42, 2.4, 'mark');
    for (const x of [-6, 6]) for (const z of [-14, -2]) lamp(c, 2, x, z, 3.42);
    step(c, 2, 0, 12);
    for (const x of [-13, 13]) fl(c, 2, x, -4, .14, 20, 'trim', {}, .05, .1);
  },

  // 窄轨矿巷 + 熔渣采场：一层双管墙形成窄巷，采场熔渣按 variant 换侧；
  // 二层矿巷上层与三层采场高台提供侧翼，移动矿车沿窄轨改向。
  'mine-shaft': ctx => {
    const c = ctx, v = c.variant;
    const width = [4.6, 5.4, 4.1][v], slag = [-14, -10, -17][v];
    const z2 = [-18, -6, -12][v], side = [1, -1, 1][v], cartX = [-6, 6, -7][v];

    // 熔渣（供电时涌出）、窄轨矿车、分区闸门
    fl(c, 0, side * 9, slag, 6, 7, 'lava', { active: 'whenOn' }, .035, .066);
    fl(c, 0, -side * 9, slag + 4, 5, 6, 'lava', { active: 'whenOn' }, .035, .066);
    railCast(c, 'mine-shaft-ore', 0, -6, z2, 'cart', 'stand', 3.2, 2);
    shieldCart(c, 'mine-shaft-shield', cartX, 0, 160);
    c.put('mine-shaft-gate', side * 7.5, 4 + c.H.stand / 2, -12, 2.8, c.H.stand, .6, 'steel',
      { active: 'whenOff', tier: 'stand' });

    // 一层：窄巷双管墙 + 窄轨标线 + 采场掩体
    for (const x of [-width, width]) cv(c, 0, x, -11, 1.1, 12, 'stand', 'pipe');
    fl(c, 0, 0, -11, .6, 12, 'mark');
    fl(c, 0, 0, -11, 1.5, 12, 'belt', {}, .031, .06);
    for (const x of [-8 - width * .3, 8 + width * .3])
      cv(c, 0, x, -16, 2.2, 1.8, 'crouch', 'crate', { hp: 120 });
    for (const x of [-11, 11]) {
      cv(c, 0, x, 6, 2.4, 1.6, 'prone', 'sand');
      cv(c, 0, x, -20, 2.4, 1.8, 'stand', 'steel');
    }
    for (const x of [-6.5, 6.5]) cv(c, 0, x, 11, 2.2, 1.6, 'crouch', 'crate', { hp: 95 });
    for (const x of [-11, 11]) for (const z of [slag - 4, slag, slag + 4])
      fl(c, 0, x, z, .42, 2.2, 'mark');
    for (const x of [-width, width]) for (const z of [-16, -6]) lamp(c, 0, x, z, 2.9);
    step(c, 0, 0, -4);

    // 二层：矿巷上层
    for (const x of [-5 - width * .2, 5 + width * .2])
      cv(c, 1, x, -8, 1.2, 10, 'stand', 'pipe');
    for (const x of [-9, 9]) cv(c, 1, x, -14, 2.4, 2, 'crouch', 'crate', { hp: 130 });
    for (const x of [-11, 11]) cv(c, 1, x, 2, 2.4, 1.6, 'stand', 'steel');
    for (const x of [-13, 13]) gr(c, 1, x, -6, .12, 16);
    fl(c, 1, 0, -8, 1.4, 20, 'belt', {}, .031, .06);
    for (const x of [-6, 6]) for (const z of [-15, -3]) lamp(c, 1, x, z, 3.42);
    step(c, 1, 0, 8);
    for (const x of [-13.4, 13.4]) fl(c, 1, x, -6, .14, 22, 'trim', {}, .05, .1);

    // 三层：采场高台
    for (const x of [-8, 8]) cv(c, 2, x, -13, 2.6, 2.2, 'stand', 'steel');
    for (const x of [-5.5, 5.5]) cv(c, 2, x, -4, 2.2, 1.8, 'crouch', 'crate', { hp: 100 });
    for (const x of [-11.5, 11.5]) cv(c, 2, x, -8, 2.2, 1.4, 'prone', 'sand');
    for (const x of [-12.8, 12.8]) gr(c, 2, x, -4, .12, 12);
    for (const x of [-7, 7]) for (const z of [-16, -2]) fl(c, 2, x, z, .42, 2.4, 'mark');
    for (const x of [-6, 6]) for (const z of [-14, -2]) lamp(c, 2, x, z, 3.42);
    for (const x of [-13, 13]) fl(c, 2, x, -4, .14, 20, 'trim', {}, .05, .1);
  },

  // 废弃电站 + 分区供电据点：二层双束扫光（x=+-9 与 m.on 绑定）把场地切成三段供电区，
  // 两块供电闸交替显隐形成分区推进，三层内堡配电场为防守核心，一层为废弃机组区。
  'derelict-power': ctx => {
    const c = ctx, v = c.variant;
    const zone = [0, 1.5, -1.5][v], side = [1, -1, 1][v], cartX = [-7, 7, -9][v];
    const beamZ = [-10, -8, -12][v], beamD = [24, 20, 22][v];

    for (const x of [-9, 9]) fl(c, 1, x, beamZ, 4, beamD, 'beam', {}, .034, .064);
    c.put('derelict-zone-a', side * 7, 4 + c.H.stand / 2, -6 + zone, 3, c.H.stand, .6, 'steel',
      { active: 'whenOff', tier: 'stand' });
    c.put('derelict-zone-b', -side * 7, 4 + c.H.stand / 2, -6 - zone, 3, c.H.stand, .6, 'steel',
      { active: 'whenOn', tier: 'stand' });
    shieldCart(c, 'derelict-shield', cartX, 6, 170);
    fl(c, 1, 0, -6 + zone, .42, 30, 'mark');

    // 一层：废弃机组区（长导流带 + 警示节奏 + 可破坏木箱）
    fl(c, 0, 0, 0, .6, 30, 'belt', {}, .031, .06);
    for (const x of [-6 - zone, 6 + zone]) cv(c, 0, x, 8, 2.6, 2.2, 'crouch', 'crate', { hp: 110 });
    for (const x of [-10, 10]) {
      cv(c, 0, x, -14, 2.4, 1.8, 'stand', 'pipe');
      cv(c, 0, x, 2, 2.4, 1.5, 'prone', 'sand');
    }
    for (const x of [-5 - zone, 5 + zone]) for (const z of [-16, -4, 8])
      fl(c, 0, x, z, .42, 2.4, 'mark');
    for (const x of [-6, 6]) for (const z of [-14, 4]) lamp(c, 0, x, z, 2.9);
    step(c, 0, 0, -20);
    for (const x of [-13, 13]) fl(c, 0, x, 0, .14, 26, 'trim', {}, .05, .1);

    // 二层：分区推进主道
    for (const x of [-9 - zone, 9 + zone])
      cv(c, 1, x, -15, 2.4, 2, 'crouch', 'crate', { hp: 125 });
    for (const x of [-5.5, 5.5]) cv(c, 1, x, 4, 2.2, 1.8, 'stand', 'steel');
    for (const x of [-11, 11]) cv(c, 1, x, -18, 2.2, 1.6, 'prone', 'sand');
    for (const x of [-13, 13]) gr(c, 1, x, -4, .12, 18);
    for (const x of [-6, 6]) for (const z of [-16, -2, 12]) lamp(c, 1, x, z, 3.42);
    for (const x of [-8, 8]) for (const z of [-12, 0]) fl(c, 1, x, z, .42, 2.4, 'mark');
    for (const x of [-13.4, 13.4]) fl(c, 1, x, -4, .14, 22, 'trim', {}, .05, .1);

    // 三层：内堡配电场
    for (const x of [-7 - zone, 7 + zone]) cv(c, 2, x, -13, 2.6, 2.2, 'stand', 'steel');
    for (const x of [-4.8, 4.8]) cv(c, 2, x, -4, 2.2, 1.8, 'crouch', 'crate', { hp: 120 });
    for (const x of [-11, 11]) cv(c, 2, x, -8, 2.2, 1.4, 'prone', 'sand');
    for (const x of [-12.8, 12.8]) gr(c, 2, x, -4, .12, 12);
    fl(c, 2, 0, -12, .5, 18, 'mark');
    for (const x of [-6, 6]) for (const z of [-15, -3]) lamp(c, 2, x, z, 3.42);
    step(c, 2, 0, 12);
    for (const x of [-13, 13]) fl(c, 2, x, -4, .14, 20, 'trim', {}, .05, .1);
  }
});
