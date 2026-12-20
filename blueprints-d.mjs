// 第 31-40 关（makeWorld index 30..39）地图结构蓝图，纯数据模块，不 import 任何模块、不依赖 DOM/window。
// 坐标约定：场地边界为 ±hx / ±hz；spawn/exit/pads 的 x,z 为平面中心，pads 与 exit 的 f 为楼层序号 0..levels-1；
// 小房子中心与包围盒均收在 ±(hx-3) / ±(hz-3) 内且互不重叠。
// 宏观拓扑差异：三层/四层/双层室内主楼（中庭挑空、十字翼、长厅）、宽幅与十字室外门屋群、
// 方形竞技场角楼、超深窄道夹街、环形挑空中庭；indoor 一律 houses:[]，其余一律 main:null。
// 十关 hx:hz 组合互不相同，且不与 A/B/C 组的 25 种组合重复。

export const BLUEPRINTS_D=[
 // 31 三层室内中庭空井：窄横宽进深占地，整层环廊围绕中央挑空，撤离与主控均在顶层。
 {
  key:'d31-void-well',site:'indoor',shape:'atrium',
  hx:22,hz:32,levels:3,
  main:{levels:3,w:32,d:46,x:0,z:0},houses:[],road:null,
  spawn:[0,27],exit:[0,-27,2],
  pads:{main:[8,2,-8],supply:[-8,0,18],vent:[8,1,-18]},
  theme:'sci-fi',name:'空井泵塔 · 三层中庭挑空主楼'
 },
 // 32 宽扁室外场：双排七栋门屋，双层带屋顶者与单层门屋交错，中央横向通道完全开敞。
 {
  key:'d32-ruin-terraces',site:'outdoor',shape:'rect',
  hx:34,hz:26,levels:2,
  main:null,
  houses:[
   {x:-22,z:11,w:8,d:7,levels:2,door:'e'},
   {x:-7,z:11,w:7,d:6,levels:1,door:'s'},
   {x:9,z:11,w:7,d:6,levels:2,door:'w'},
   {x:23,z:11,w:8,d:7,levels:1,door:'w'},
   {x:-16,z:-11,w:8,d:7,levels:1,door:'e'},
   {x:0,z:-11,w:9,d:7,levels:2,door:'n'},
   {x:16,z:-11,w:8,d:7,levels:1,door:'w'}
  ],
  road:null,
  spawn:[0,21],exit:[0,-21,0],
  pads:{main:[14,0,0],supply:[-26,0,0],vent:null},
  theme:'ruins',name:'宽幅废墟双排门屋 · 七栋错层与横向通道'
 },
 // 33 极窄极深引道：hx 仅 15、hz 达 36，z 向长墙夹出纵深通路，四座错层侧屋沿街交替。
 {
  key:'d33-slag-causeway',site:'road',shape:'long',
  hx:15,hz:36,levels:2,
  main:null,
  houses:[
   {x:-7,z:22,w:6,d:7,levels:2,door:'e'},
   {x:7,z:10,w:6,d:7,levels:1,door:'w'},
   {x:-7,z:-4,w:6,d:7,levels:1,door:'e'},
   {x:7,z:-20,w:6,d:7,levels:2,door:'w'}
  ],
  road:{axis:'z',w:8,d:64},
  spawn:[0,31],exit:[0,-31,0],
  pads:{main:[0,0,-28],supply:[0,0,28],vent:[0,0,0]},
  theme:'industrial',name:'极深熔渣引道 · 四座错层侧屋纵列'
 },
 // 34 正方单层校场：四角单层哨屋，中央留出完整开阔区与环形掩体带，无上层结构。
 {
  key:'d34-open-drill-square',site:'arena',shape:'square',
  hx:29,hz:29,levels:1,
  main:null,
  houses:[
   {x:-19,z:19,w:8,d:8,levels:1,door:'e'},
   {x:19,z:19,w:8,d:8,levels:1,door:'w'},
   {x:-19,z:-19,w:8,d:8,levels:1,door:'e'},
   {x:19,z:-19,w:8,d:8,levels:1,door:'w'}
  ],
  road:null,
  spawn:[0,24],exit:[0,-24,0],
  pads:{main:[0,0,0],supply:[-24,0,8],vent:null},
  theme:'urban',name:'正方校场 · 四角单层哨屋与中央开阔区'
 },
 // 35 四层十字翼舰核：主楼四层叠高，上层楼板只在两臂内铺设，终端分布在不同层与翼端。
 {
  key:'d35-cross-deck-core',site:'indoor',shape:'cross',
  hx:23,hz:31,levels:4,
  main:{levels:4,w:36,d:46,x:0,z:0},houses:[],road:null,
  spawn:[0,26],exit:[0,-26,3],
  pads:{main:[0,3,0],supply:[-14,0,20],vent:[14,1,-18]},
  theme:'sci-fi',name:'四层十字翼舰核 · 立体交叉挑空主楼'
 },
 // 36 十字荒野驿站：五个分支各一座单层屋，中央岔口完全开敞，无任何屋顶或二层楼板。
 {
  key:'d36-crossway-outpost',site:'outdoor',shape:'cross',
  hx:33,hz:25,levels:1,
  main:null,
  houses:[
   {x:-20,z:0,w:8,d:7,levels:1,door:'e'},
   {x:20,z:0,w:8,d:7,levels:1,door:'w'},
   {x:0,z:13,w:7,d:7,levels:1,door:'s'},
   {x:0,z:-13,w:7,d:7,levels:1,door:'n'},
   {x:0,z:0,w:7,d:7,levels:1,door:'n'}
  ],
  road:null,
  spawn:[0,20],exit:[0,-20,0],
  pads:{main:[10,0,0],supply:[-10,0,0],vent:null},
  theme:'outdoor',name:'十字荒野驿站 · 五座单层分支屋与中央岔口'
 },
 // 37 超深城市峡街：hz 达 38 的纵深夹道，五座门面双层与单层交替，形成高低错落的长巷。
 {
  key:'d37-canyon-avenue',site:'road',shape:'long',
  hx:19,hz:38,levels:2,
  main:null,
  houses:[
   {x:-9,z:24,w:7,d:8,levels:1,door:'e'},
   {x:9,z:12,w:7,d:8,levels:2,door:'w'},
   {x:-9,z:-2,w:7,d:8,levels:2,door:'e'},
   {x:9,z:-16,w:7,d:8,levels:1,door:'w'},
   {x:-9,z:-28,w:7,d:8,levels:2,door:'e'}
  ],
  road:{axis:'z',w:10,d:68},
  spawn:[0,33],exit:[0,-33,0],
  pads:{main:[0,0,-24],supply:[0,0,30],vent:[0,0,4]},
  theme:'urban',name:'超深城市峡街 · 五座错层门面夹道'
 },
 // 38 大方形竞技场：对角双层角楼与四角单层门屋混搭，主控置于二层，周边环掩体。
 {
  key:'d38-grand-arena-core',site:'arena',shape:'square',
  hx:31,hz:31,levels:2,
  main:null,
  houses:[
   {x:-20,z:20,w:8,d:8,levels:2,door:'e'},
   {x:20,z:20,w:8,d:8,levels:1,door:'w'},
   {x:-20,z:-20,w:8,d:8,levels:1,door:'e'},
   {x:20,z:-20,w:8,d:8,levels:2,door:'w'},
   {x:0,z:22,w:7,d:6,levels:1,door:'s'},
   {x:0,z:-22,w:7,d:6,levels:2,door:'n'}
  ],
  road:null,
  spawn:[0,26],exit:[0,-26,0],
  pads:{main:[0,1,0],supply:[26,0,0],vent:[-26,0,0]},
  theme:'industrial',name:'大方形竞技场 · 双层角楼与单层门屋环'
 },
 // 39 双层宽进深长厅：完整矩形楼板无挑空，两层通厅与中轴隔墙，撤离点在二层。
 {
  key:'d39-long-hall-station',site:'indoor',shape:'rect',
  hx:25,hz:33,levels:2,
  main:{levels:2,w:38,d:48,x:0,z:0},houses:[],road:null,
  spawn:[0,28],exit:[0,-28,1],
  pads:{main:[12,1,-12],supply:[-12,0,18],vent:[12,0,-18]},
  theme:'ruins',name:'双层宽进深长厅主楼 · 完整矩形甲板'
 },
 // 40 环形挑空中庭聚落：六栋错层门屋沿院心周边围合，中央开敞并由环形矮墙分段。
 {
  key:'d40-hollow-court',site:'outdoor',shape:'atrium',
  hx:35,hz:29,levels:2,
  main:null,
  houses:[
   {x:-22,z:14,w:8,d:7,levels:2,door:'e'},
   {x:0,z:16,w:8,d:6,levels:1,door:'s'},
   {x:22,z:14,w:8,d:7,levels:2,door:'w'},
   {x:-24,z:-12,w:7,d:7,levels:1,door:'e'},
   {x:0,z:-16,w:9,d:6,levels:2,door:'n'},
   {x:24,z:-12,w:7,d:7,levels:1,door:'w'}
  ],
  road:null,
  spawn:[0,24],exit:[0,-24,0],
  pads:{main:[12,0,0],supply:[-12,0,0],vent:null},
  theme:'outdoor',name:'环形挑空中庭 · 六栋错层门屋围合院心'
 }
];
