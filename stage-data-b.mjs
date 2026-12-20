// 30 关战役第 11-20 关元数据，纯数据文件，不依赖任何模块。
// 冷暖配色按关卡序号交替，机关与精英技能围绕多层立体交火组合。
export const STAGES_B = [
  {
    name: '熔变环芯',
    sub: '环芯反应塔 / 中央炉心与环形回廊',
    goal: '沿环形回廊逐层夺取冷却节点，启动中央炉心泄压桥后占领上层控制台。',
    colors: [0x4a3b36, 0x7b4b3a, 0xd8703a, 0xffc27a, 0x3a2320],
    floors: ['炉底泄压沟', '环芯回廊', '悬桥控制层'],
    console: '炉心泄压控制台',
    style: 'core',
    elites: [
      ['炉心冲锋体', 'charge', '沿环廊直线冲撞，可用立柱卡停'],
      ['环盾守卫', 'shield', '正面能量盾，需从上层俯射侧背'],
      ['熔浆喷吐者', 'molten', '脚下四向余火圈，炉心供电时更凶'],
      ['相位链卫', 'link', '与同层精英连光束增防，先断链'],
      ['引力炉监', 'gravity', '在炉心投下引力井拉离掩体']
    ],
    template: 'reactor-core', variant: 0,
    zone: 'hall', mat: 'metal', mechanic: 'core', final: false
  },
  {
    name: '沉舰泵廊',
    sub: '水下泵站 / 淹水管廊与干区高台',
    goal: '先在上层旋开排水总阀，再沿下层灌水管廊迂回包抄泵机大厅。',
    colors: [0x30474c, 0x2b6169, 0x57b9bd, 0xa8e9e6, 0x173038],
    floors: ['灌水管廊', '泵机大厅', '阀控夹层'],
    console: '总阀控制台',
    style: 'water',
    elites: [
      ['洄游电鳗', 'eel', '积水通电时突进，排水后失速'],
      ['弧光放电体', 'shock', '为下层积水充电，先断电闸'],
      ['叶轮守阀', 'fan', '阀轮背面是弱点，绕到侧后'],
      ['浮雷播撒者', 'mines', '布下可射爆的浮雷'],
      ['逆流喷口', 'push', '喷流推离掩体，排水后失效']
    ],
    template: 'pumpworks', variant: 1,
    zone: 'underground', mat: 'water', mechanic: 'water', final: false
  },
  {
    name: '云璃中庭',
    sub: '都市中庭 / 长视线通廊与双侧骑楼',
    goal: '沿中庭长廊压制对侧狙击位，经二层骑楼迂回切断光栅并启动广播台。',
    colors: [0x6b6257, 0x9b8060, 0xe0a55a, 0xffe0ae, 0x6a5340],
    floors: ['地铁连廊', '中庭广场', '环廊骑楼'],
    console: '中庭广播控制台',
    style: 'urban',
    elites: [
      ['穿廊射手', 'pierce', '穿掩体的高能弹，别站直线'],
      ['骑楼迂回者', 'flank', '瞬移到侧翼包抄，注意两翼'],
      ['静默干扰者', 'silence', '投放禁技能立场，离开范围再战'],
      ['折光幕墙', 'reflect', '反射盾开启时停火近身'],
      ['钩索巡警', 'hook', '视线通畅会把人拉近，靠柱断线']
    ],
    template: 'urban-atrium', variant: 2,
    zone: 'hall', mat: 'concrete', mechanic: 'beam', final: false
  },
  {
    name: '天梯竖井',
    sub: '轨交升降井 / 三层平台与竖井吊笼',
    goal: '乘吊笼在三层平台间换位，从竖井侧廊逐段断电后接管升降主控。',
    colors: [0x3a4257, 0x4a5c78, 0x6fb6d8, 0xbfe9f5, 0x1b2338],
    floors: ['井底检修层', '中层转运台', '井顶观景层'],
    console: '升降主控台',
    style: 'sci-fi',
    elites: [
      ['吊笼钩手', 'hook', '竖井无遮挡时会钩拽，贴柱断视线'],
      ['井道跃击者', 'leap', '落点会有砸地冲击，看标记闪开'],
      ['平台爆破工', 'demolish', '专打身边掩体，别久守一处'],
      ['锁梯哨兵', 'lock', '暂锁一侧楼梯口，改走另一侧'],
      ['双生梯卫', 'twin', '两具身体交替免疫，打发光那具']
    ],
    template: 'elevator-shaft', variant: 0,
    zone: 'hall', mat: 'metal', mechanic: 'rail', final: false
  },
  {
    name: '赤脉矿井',
    sub: '深层矿脉 / 窄巷与熔渣采场交替',
    goal: '穿过窄轨矿巷抵住采场伏击，启动冷却风机再夺下矿脉调度台。',
    colors: [0x4b3730, 0x7a4834, 0xd4723c, 0xffb066, 0x341f1c],
    floors: ['排水矿坑', '熔渣采场', '调度栈台'],
    console: '矿脉调度台',
    style: 'industrial',
    elites: [
      ['熔渣喷匠', 'flame', '扇形持续喷焰，侧向绕开'],
      ['矿壁盾工', 'shield', '正面钢盾，借高低差打侧背'],
      ['轨蛛母巢', 'web', '在窄巷织网封路，火力可清除'],
      ['矿车撞手', 'charge', '沿直轨冲撞，闪到轨侧'],
      ['塌方爆破者', 'demolish', '炸掉附近掩体，逼你换防位']
    ],
    template: 'mine-shaft', variant: 2,
    zone: 'underground', mat: 'concrete', mechanic: 'lava', final: false
  },
  {
    name: '星环观测廊',
    sub: '环轨观测环 / 中央镜芯与外圈长视廊',
    goal: '绕外圈观测廊避开中央直射线，切掉镜芯光束后开启环站总控。',
    colors: [0x3b4658, 0x50617a, 0x75c6de, 0xd2f2ff, 0x141d33],
    floors: ['环下机舱', '中央观测环', '外圈眺望台'],
    console: '环站观测总控',
    style: 'sci-fi',
    elites: [
      ['折镜卫士', 'reflect', '反射盾开启时停火，绕后打'],
      ['环链共振体', 'link', '与同层精英连线增防，先断一头'],
      ['失重引导者', 'gravity', '投下引力井把人拉出掩体'],
      ['穿环射线手', 'pierce', '沿环廊直射线穿透掩体'],
      ['残影测绘者', 'clone', '留下诱饵并横向换位，辨真身']
    ],
    template: 'observation-ring', variant: 1,
    zone: 'hall', mat: 'metal', mechanic: 'beam', final: false
  },
  {
    name: '雨林生域站',
    sub: '雨林研究站 / 树冠栈道与湿室分区',
    goal: '沿树冠栈道分区推进，逐间关闭湿室喷雾后接管生态主控台。',
    colors: [0x3c4a36, 0x4f6b45, 0xd9a34e, 0xffd99a, 0x2b3a2c],
    floors: ['根系水渠', '湿室试验区', '树冠栈道'],
    console: '生态主控台',
    style: 'outdoor',
    elites: [
      ['藤网织者', 'web', '在栈道口结网封路，射穿可清'],
      ['孢群呼召者', 'summon', '吹散孢群召援，受击会中断'],
      ['钳附寄生体', 'latch', '专抓正在操作终端的人，掩护队友'],
      ['冠层跃猎者', 'leap', '从树冠扑下，落点有标记'],
      ['哑场干扰者', 'silence', '湿室内投放静默立场']
    ],
    template: 'jungle-lab', variant: 0,
    zone: 'outdoor', mat: 'concrete', mechanic: 'water', final: false
  },
  {
    name: '轨道船坞',
    sub: '星舰干坞 / 龙骨平台与吊装高轨',
    goal: '在龙骨三层平台间压制交叉火力，关闭吊装高轨后启动船坞总装台。',
    colors: [0x3c4756, 0x56687f, 0x76b8d6, 0xcfe8f6, 0x172235],
    floors: ['龙骨底舱', '干坞装配坪', '吊装高轨'],
    console: '总装调度台',
    style: 'sci-fi',
    elites: [
      ['吊装监工', 'crane', '标记落点后砸落舰段'],
      ['磁轨冲锋体', 'charge', '沿装配坪直线突进'],
      ['焊焰喷射者', 'flame', '扇形焊焰封住通道'],
      ['钳锁机臂', 'latch', '锁定正在操作终端的目标'],
      ['双生坞卫', 'twin', '两具交替免疫，看发光那具']
    ],
    template: 'shipyard', variant: 2,
    zone: 'forge', mat: 'metal', mechanic: 'rail', final: false
  },
  {
    name: '壁垒供能堡',
    sub: '废弃要塞电站 / 分区供电与防守据点',
    goal: '逐区恢复供电打开内堡闸门，守住配电据点后接管要塞主电闸。',
    colors: [0x4e4138, 0x76604a, 0xd68c46, 0xffc98a, 0x3b2d28],
    floors: ['旧电缆沟', '内堡配电场', '城墙电闸台'],
    console: '要塞主电闸',
    style: 'industrial',
    elites: [
      ['弧闸放电体', 'shock', '未供电时给下层充电，先合闸'],
      ['余烬熔甲', 'molten', '四向余火圈，供电时更猛'],
      ['堡门盾卫', 'shield', '正面重盾，从上层俯射侧背'],
      ['雷区布设者', 'mines', '布设可射爆的感应雷'],
      ['锁门哨长', 'lock', '暂锁一侧楼梯，改走另一路']
    ],
    template: 'derelict-power', variant: 1,
    zone: 'forge', mat: 'metal', mechanic: 'core', final: false
  },
  {
    name: '月夜沙遗',
    sub: '荒漠遗迹 / 冷月长道与环形石阵',
    goal: '借石阵掩体穿过长视线沙道，开启遗迹核心为最终竞技场预热。',
    colors: [0x54524c, 0x6c6a62, 0xd9b072, 0xbfe0f0, 0x1d2740],
    floors: ['地下墓道', '石阵广场', '风蚀高台'],
    console: '遗迹核心闸',
    style: 'outdoor',
    elites: [
      ['沙道穿射手', 'pierce', '沿长道穿透掩体的射线'],
      ['石阵迂回者', 'flank', '从两翼瞬移包抄'],
      ['遗迹反射像', 'reflect', '反射开启时停火近身'],
      ['重力古核', 'gravity', '投下重力场拉离掩体'],
      ['双生石卫', 'twin', '两具交替免疫，打发光那具']
    ],
    template: 'desert-ruins', variant: 0,
    zone: 'outdoor', mat: 'sand', mechanic: 'core', final: false
  }
];
