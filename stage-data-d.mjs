// 战役元数据 D 组：50 关战役第 31-40 关（makeWorld index 30..39）。纯数据模块，不 import 任何模块，不触碰 DOM/window。
// 主题递进：冰封轨站 → 地热回灌 → 深空晶矿 → 熔铸带 → 外星菌毯 → 荒漠遗址 → 全息废墟 → 雪原据点 → 都市中庭 → 星港闸门。
// 冷暖配色按关卡序号交替，机关与精英组合围绕多层立体交火、长视线与侧翼迂回、据点防守、分区推进展开。
export const STAGES_D=[
 {
  name:'零度跃迁环',sub:'冰封卫星轨站 / 跃迁环与冷凝长廊',
  goal:'在上层切换跃迁环的冷凝挡板切开长视线，再从下层侧廊绕行接管环控相位台。',
  colors:[0x3c4a5c,0x4e6b86,0x7fc9e6,0xd8f4ff,0x142338],
  floors:['冷凝底舱','跃迁环甲板','观测栈廊'],console:'环控相位台',style:'sci-fi',
  elites:[
   ['霜环钩手','hook','牵引钩会被冷凝立柱挡住'],
   ['冰线射手','pierce','沿长廊穿透薄掩体，借立柱错位'],
   ['锚霜牧者','gravity','投放可击碎的引力锚压住走位'],
   ['凝像诱饵','clone','制造冰晶诱饵后侧移'],
   ['环闸锁卫','lock','短时锁死一侧环闸，另一侧常通']
  ],
  template:'orbital-station',variant:2,zone:'hall',mat:'metal',mechanic:'beam',final:false
 },
 {
  name:'赤砂回灌站',sub:'地热回灌站 / 温水管廊与砂岩高台',
  goal:'先在上层旋开回灌总阀压低热雾，再沿下层温水管廊逐段推进到砂岩调度台。',
  colors:[0x4f4034,0x7d5336,0xe09145,0xffd094,0x35231d],
  floors:['温水渠','回灌泵厅','砂岩调度台'],console:'回灌总阀台',style:'water',
  elites:[
   ['温泉电鳗','eel','温水中突进，关阀后失速'],
   ['弧槽导体','shock','为下层温水充电，先断电闸'],
   ['背阀叶轮','fan','扇叶背面是弱点，绕到侧后'],
   ['喷砂推手','push','喷流推离掩体，回灌停止后失效'],
   ['钳阀寄生体','latch','专抓正在操作总阀的人，需掩护队友']
  ],
  template:'pumpworks',variant:2,zone:'underground',mat:'water',mechanic:'water',final:false
 },
 {
  name:'幽蓝晶井',sub:'深空晶矿 / 竖井窄巷与等离子采场',
  goal:'沿窄轨巷避开等离子束扫线，逐段切断晶脉光束后占领井顶晶脉导控台。',
  colors:[0x33455a,0x3f6f86,0x63d2d8,0xc9f6f2,0x111f33],
  floors:['晶屑坑道','等离子采场','井顶导控层'],console:'晶脉导控台',style:'sci-fi',
  elites:[
   ['晶网织者','web','在窄巷织网封路，火力可清除'],
   ['感压晶雷','mines','布设可射爆的感应晶雷'],
   ['弧脉导体','shock','给采场导轨充能，逼人上高台'],
   ['晶脊跃猎者','leap','从井壁扑下，落点有标记'],
   ['双生晶卫','twin','两具交替免疫，打发光那具']
  ],
  template:'mine-shaft',variant:0,zone:'underground',mat:'concrete',mechanic:'beam',final:false
 },
 {
  name:'熔核浇铸阶',sub:'轨道熔铸带 / 阶梯浇铸台与吊装高轨',
  goal:'打开节流阀停住熔铸带，沿阶梯浇铸台逐层压制吊装火力后接管天车控制桥。',
  colors:[0x4c3a36,0x8a4531,0xe8763a,0xffbb72,0x2d1a1c],
  floors:['渣渠底层','阶梯浇铸台','天车控制桥'],console:'熔铸节流台',style:'forge',
  elites:[
   ['滑轨冲锤','charge','沿浇铸带直线冲撞，闪到轨侧'],
   ['熔冠巨械','molten','熔渣四向扩散，节流后核心易伤'],
   ['吊装监工','crane','标记落点后砸下铸件'],
   ['联锁焊匠','link','与同层精英连线增防，先断一头'],
   ['焊焰扇手','flame','扇形焊焰封住阶梯口，侧向绕开']
  ],
  template:'foundry',variant:0,zone:'forge',mat:'metal',mechanic:'lava',final:false
 },
 {
  name:'荧光菌毯林',sub:'外星生物穹顶 / 菌毯栈道与雾室分区',
  goal:'沿菌毯栈道分区推进，逐间关闭孢子雾室后接管共生主控台。',
  colors:[0x304a48,0x3f7a70,0x8fe3c8,0xddfff0,0x142b31],
  floors:['根须水渠','雾室试验区','菌毯栈道'],console:'共生主控台',style:'outdoor',
  elites:[
   ['孢群呼召者','summon','吹散孢群召援，受击会中断'],
   ['钳附共生体','latch','专抓正在操作终端的人，掩护队友'],
   ['林影迂回者','flank','从同层另一侧现身包抄'],
   ['荧光拟态','clone','留下发光诱饵后横向换位'],
   ['坠孢引者','gravity','投下引力井把人拉出掩体']
  ],
  template:'jungle-lab',variant:1,zone:'outdoor',mat:'concrete',mechanic:'water',final:false
 },
 {
  name:'日冕石阵',sub:'荒漠日冕遗址 / 长影沙道与环形石柱',
  goal:'借石柱长影穿过沙道狙击线，逐座熄灭日冕棱镜后接管日冕核心闸。',
  colors:[0x5a4c3c,0x8a6a42,0xe3ae5c,0xffe2a8,0x33261c],
  floors:['风蚀地道','石阵广场','日冕高台'],console:'日冕核心闸',style:'outdoor',
  elites:[
   ['沙影穿射手','pierce','沿长沙道穿透薄掩体'],
   ['石侧迂回者','flank','从两翼瞬移包抄'],
   ['埋砂雷匠','mines','埋下可射爆的感应雷封锁侧沟'],
   ['闸门锁卫','lock','暂锁一侧阶梯，改走另一路'],
   ['碎柱工兵','demolish','标记并炸碎石柱，别久守一处']
  ],
  template:'desert-ruins',variant:1,zone:'outdoor',mat:'sand',mechanic:'core',final:false
 },
 {
  name:'镜海相位墟',sub:'废弃全息墟 / 相位镜海与折光回廊',
  goal:'重组相位方阵让镜海显出通路，从折光回廊切入中央关闭四角相位锚。',
  colors:[0x3a3c60,0x54509a,0x9d8cf0,0xe6ddff,0x181a3c],
  floors:['矩阵基井','镜海方阵','折光栈廊'],console:'相位重组台',style:'mirror',
  elites:[
   ['镜步诱影','clone','制造全息诱饵后侧移'],
   ['折光祭司','reflect','短时反射弹幕，等盾落下'],
   ['扇扫投影','fan','扇面扫光，攻击后背核心暴露'],
   ['锁光哨','lock','短时锁死一侧光桥'],
   ['零序钳手','latch','使正在操作面板的人短时停手']
  ],
  template:'holo-array',variant:2,zone:'hall',mat:'metal',mechanic:'beam',final:false
 },
 {
  name:'夕照雪垒',sub:'极昼雪原 / 夕照长道与雪垒据点',
  goal:'启动气象干扰台压低夕照眩光，守住雪垒据点后沿侧壕夺取夕照哨塔。',
  colors:[0x6b6a72,0x9a8f92,0xefb27a,0xffe6c2,0x33404f],
  floors:['雪下坑道','雪垒广场','夕照哨塔'],console:'气象干扰台',style:'outdoor',
  elites:[
   ['夕线狙击手','pierce','超长视线压制，借雪垒错位'],
   ['盾墙列兵','shield','正面举盾推进，侧后装甲留缝'],
   ['哨塔鸣笛','summon','吹哨召援，受击可打断'],
   ['风口推手','push','风口喷流推离掩体'],
   ['锚雪牧者','gravity','投放可摧毁的引力锚压住走位']
  ],
  template:'snow-outpost',variant:2,zone:'outdoor',mat:'concrete',mechanic:'none',final:false
 },
 {
  name:'雨幕云廊',sub:'霓虹都市中庭 / 雨幕长廊与双侧骑楼',
  goal:'沿雨幕长廊压制对侧狙击位，经二层骑楼切断光栅并接管中庭总控台。',
  colors:[0x354756,0x48657d,0x78b9e8,0xd6ecff,0x111e30],
  floors:['轨车连廊','中庭广场','环廊骑楼'],console:'中庭总控台',style:'urban',
  elites:[
   ['骑楼钩手','hook','视线通畅会把人拉近，靠柱断线'],
   ['哑场干扰者','silence','投放禁技能立场，离开范围再战'],
   ['廊侧迂回者','flank','从骑楼另一侧瞬移包抄'],
   ['双生巡卫','twin','两具交替免疫，打发光那具'],
   ['雨檐雷匠','mines','在骑楼口布设可射爆的感应雷']
  ],
  template:'urban-atrium',variant:1,zone:'hall',mat:'concrete',mechanic:'rail',final:false
 },
 {
  name:'余烬星港闸',sub:'星港供能残区 / 闸门广场与悬桥高差',
  goal:'重启供能闸恢复悬桥，据点防守期间压制四角援兵并夺下星港总闸台。',
  colors:[0x46383a,0x7c4740,0xe0894a,0xffd39a,0x2b1a20],
  floors:['残核地窖','闸门广场','悬吊总闸桥'],console:'星港总闸台',style:'core',
  elites:[
   ['闸道冲锋体','charge','沿广场中轴直线冲撞，借立柱错位'],
   ['重甲闸卫','shield','正面重盾，从上层俯射侧背'],
   ['联锁供能师','link','给同层精英挂护甲，可打断链接'],
   ['锚域牧者','gravity','投放可击毁的引力锚'],
   ['拆闸工兵','demolish','标记并炸碎掩体，能拆标记']
  ],
  template:'derelict-power',variant:2,zone:'forge',mat:'metal',mechanic:'core',final:false
 }
];
