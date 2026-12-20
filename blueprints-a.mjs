// 关卡结构蓝图 A 组：对应 makeWorld index 1..10（第 2-11 关）。纯数据模块，不 import 任何模块，不触碰 DOM/window。
// 坐标约定：世界边界为 ±hx / ±hz；spawn/exit/pads/main/houses 的 x,z 为平面中心；pads 与 exit 的 f 为楼层序号 0..levels-1。
// 构造差异来自场地形状、主楼层数、局部小房子层数与门洞朝向、以及纵深窄长道路，不靠配色或掩体挪位。
// 室内主楼关卡一律 houses:[]，主楼内部不再嵌独立小房子；非室内关卡一律 main:null，楼层数由小房子最高层数决定。

export const BLUEPRINTS_A=[
 // 2 双层室内：中庭式主楼整层贯通，控制台在上层，撤离点在上层另一端。
 {key:'a-02-ring-pump',site:'indoor',shape:'atrium',hx:28,hz:30,levels:2,
  main:{levels:2,w:40,d:44,x:0,z:0},houses:[],road:null,
  spawn:[0,26],exit:[0,-26,1],
  pads:{main:[9,1,-9],supply:[-9,0,18],vent:[9,0,-18]},
  theme:'sci-fi',name:'环轨泵站 · 双层中庭主楼'},

 // 3 室外单层 + 四座一层小房子：宽矩形场地，门屋分列四角，中央留空作控制台区。
 {key:'a-03-dune-posts',site:'outdoor',shape:'rect',hx:30,hz:24,levels:1,
  main:null,
  houses:[
   {x:-16,z:10,w:6,d:5,levels:1,door:'e'},
   {x:16,z:10,w:6,d:5,levels:1,door:'w'},
   {x:-16,z:-10,w:6,d:5,levels:1,door:'e'},
   {x:16,z:-10,w:6,d:5,levels:1,door:'w'}],
  road:null,
  spawn:[0,20],exit:[0,-20,0],
  pads:{main:[0,0,0],supply:[-6,0,18],vent:null},
  theme:'outdoor',name:'砂丘哨点 · 四座单层门屋'},

 // 4 纵深窄长道路：hx 远小于 hz，z 向夹道贯穿全场，两侧各一座单层门房形成视线收束。
 {key:'a-04-deep-causeway',site:'road',shape:'long',hx:14,hz:32,levels:1,
  main:null,
  houses:[
   {x:-7,z:12,w:4,d:5,levels:1,door:'e'},
   {x:7,z:-10,w:4,d:5,levels:1,door:'w'}],
  road:{axis:'z',w:8,d:56},
  spawn:[0,28],exit:[0,-28,0],
  pads:{main:[0,0,-6],supply:[0,0,18],vent:null},
  theme:'industrial',name:'纵深引道 · 窄长夹道与两座单层门房'},

 // 5 三层室内方形主楼：正方形占地，三层甲板与中庭竖向叠加，撤离点在顶层。
 {key:'a-05-foundry-atrium',site:'indoor',shape:'square',hx:27,hz:27,levels:3,
  main:{levels:3,w:44,d:44,x:0,z:0},houses:[],road:null,
  spawn:[0,23],exit:[0,-23,2],
  pads:{main:[10,2,-10],supply:[-10,0,16],vent:[-10,1,-16]},
  theme:'industrial',name:'方形铸楼 · 三层中庭'},

 // 6 方形场地：四角门屋对角分置两座双层、两座单层，中央开阔校场。
 {key:'a-06-quad-yard',site:'arena',shape:'square',hx:30,hz:30,levels:2,
  main:null,
  houses:[
   {x:-16,z:14,w:6,d:5,levels:2,door:'e'},
   {x:16,z:14,w:6,d:5,levels:1,door:'w'},
   {x:-16,z:-14,w:6,d:5,levels:1,door:'s'},
   {x:16,z:-14,w:6,d:5,levels:2,door:'n'}],
  road:null,
  spawn:[0,26],exit:[0,-26,0],
  pads:{main:[0,0,0],supply:[-6,0,20],vent:[6,0,-20]},
  theme:'urban',name:'方形校场 · 双层对角门屋'},

 // 7 十字形室外聚落：五个分支上散布小房子，其中三座双层带屋顶，中央一座压住十字交点。
 {key:'a-07-cross-hamlet',site:'outdoor',shape:'cross',hx:30,hz:28,levels:2,
  main:null,
  houses:[
   {x:-18,z:12,w:6,d:5,levels:2,door:'s'},
   {x:18,z:12,w:5,d:5,levels:1,door:'w'},
   {x:-18,z:-12,w:5,d:5,levels:2,door:'n'},
   {x:18,z:-12,w:6,d:5,levels:1,door:'n'},
   {x:0,z:0,w:6,d:6,levels:2,door:'e'}],
  road:null,
  spawn:[0,24],exit:[0,-24,0],
  pads:{main:[10,0,4],supply:[-10,0,20],vent:[10,0,-20]},
  theme:'ruins',name:'十字废村 · 三栋双层门楼'},

 // 8 四层室内：十字形主楼四层叠高，控制台置于顶层，纵向两端分别为出生与撤离。
 {key:'a-08-spire-fourdeck',site:'indoor',shape:'cross',hx:30,hz:32,levels:4,
  main:{levels:4,w:48,d:52,x:0,z:0},houses:[],road:null,
  spawn:[0,28],exit:[0,-28,3],
  pads:{main:[12,3,-12],supply:[-12,0,20],vent:[12,1,16]},
  theme:'sci-fi',name:'折光尖塔 · 四层十字主楼'},

 // 9 纵深窄长道路 + 双层小房子：z 向长街两侧四座门面，两座双层带屋顶，形成高低错落的深巷。
 {key:'a-09-canyon-street',site:'road',shape:'long',hx:16,hz:34,levels:2,
  main:null,
  houses:[
   {x:-8,z:16,w:5,d:6,levels:2,door:'e'},
   {x:8,z:16,w:5,d:5,levels:1,door:'w'},
   {x:-8,z:-12,w:5,d:5,levels:1,door:'s'},
   {x:8,z:-16,w:5,d:6,levels:2,door:'n'}],
  road:{axis:'z',w:10,d:62},
  spawn:[0,30],exit:[0,-30,0],
  pads:{main:[0,0,-2],supply:[0,0,24],vent:[0,0,-24]},
  theme:'urban',name:'峡谷长街 · 双层门面夹道'},

 // 10 宽扁矩形场地：五座单层门屋围出中央方坪，进深短、横向宽，与窄长道路形成反差。
 {key:'a-10-depot-yard',site:'arena',shape:'rect',hx:34,hz:22,levels:1,
  main:null,
  houses:[
   {x:-20,z:12,w:6,d:5,levels:1,door:'e'},
   {x:20,z:12,w:6,d:5,levels:1,door:'w'},
   {x:-20,z:-12,w:6,d:5,levels:1,door:'e'},
   {x:20,z:-12,w:6,d:5,levels:1,door:'w'},
   {x:0,z:0,w:6,d:6,levels:1,door:'n'}],
  road:null,
  spawn:[0,18],exit:[0,-18,0],
  pads:{main:[10,0,6],supply:[-10,0,16],vent:[10,0,-16]},
  theme:'industrial',name:'装卸方坪 · 五座单层门屋'},

 // 11 围合中庭：四座门屋沿方形内院周边布置，对角两座双层带屋顶，中央为完全开敞的院心。
 {key:'a-11-courtyard-ring',site:'outdoor',shape:'atrium',hx:28,hz:28,levels:2,
  main:null,
  houses:[
   {x:-14,z:10,w:6,d:5,levels:2,door:'s'},
   {x:14,z:10,w:6,d:5,levels:1,door:'w'},
   {x:-14,z:-10,w:6,d:5,levels:1,door:'e'},
   {x:14,z:-10,w:6,d:5,levels:2,door:'n'}],
  road:null,
  spawn:[0,24],exit:[0,-24,0],
  pads:{main:[0,0,0],supply:[-6,0,18],vent:[6,0,-18]},
  theme:'ruins',name:'围合中庭 · 双层门楼与院落'}
];
