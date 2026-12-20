// 第 41-50 关（makeWorld index 40..49）地图结构蓝图，纯数据，不 import 任何模块、不依赖 DOM/window。
// 坐标约定：场地边界为 ±hx / ±hz；spawn/exit/pads 的 x,z 收在 ±hx / ±hz 内，楼层 f 为 0..levels-1；
// 小房子外轮廓收在 ±(hx-3) / ±(hz-3) 内，且不压住 spawn/exit/终端（reserved 半径 1.2）。
// 拓扑递进：宽场货台 → 十字聚落 → 多层中庭竖井 → 十字翼主楼 → 纵深窄道 → 围合内庭 → 宽扁石屋场 → 对称方场 → 终局方形竞技场。
// indoor 关卡只允许 main（多层室内主楼），houses 为空；其余 site 一律 main:null，楼层数由小房子最高层数决定。
// 末项 e50 为最终关，vent 非 null 才能生成终核泄压阀（Boss 三阶段破盾依赖）。

export const BLUEPRINTS_E=[
 {
  key:'e41-rail-yard',site:'outdoor',shape:'rect',
  hx:36,hz:28,levels:2,
  main:null,
  houses:[
   {x:-24,z:12,w:8,d:7,levels:2,door:'e'},
   {x:24,z:12,w:8,d:7,levels:1,door:'w'},
   {x:-24,z:-12,w:8,d:7,levels:1,door:'e'},
   {x:24,z:-12,w:8,d:7,levels:2,door:'w'},
   {x:0,z:0,w:8,d:6,levels:1,door:'n'}
  ],
  road:null,
  spawn:[0,23],exit:[0,-23,0],
  pads:{main:[12,0,-8],supply:[-14,0,12],vent:[14,0,12]},
  theme:'industrial',name:'编组轨场 · 宽场四角错层门屋与中央货台'
 },
 {
  key:'e42-vine-cross',site:'outdoor',shape:'cross',
  hx:29,hz:27,levels:2,
  main:null,
  houses:[
   {x:-19,z:11,w:7,d:6,levels:2,door:'s'},
   {x:19,z:11,w:7,d:6,levels:1,door:'w'},
   {x:-19,z:-11,w:7,d:6,levels:1,door:'e'},
   {x:19,z:-11,w:7,d:6,levels:2,door:'n'},
   {x:0,z:0,w:7,d:6,levels:2,door:'e'}
  ],
  road:null,
  spawn:[0,22],exit:[0,-22,0],
  pads:{main:[10,0,4],supply:[-10,0,16],vent:[10,0,-16]},
  theme:'outdoor',name:'藤架十字域 · 五栋错层门屋与交点中枢'
 },
 {
  key:'e43-crystal-shaft',site:'indoor',shape:'atrium',
  hx:23,hz:27,levels:4,
  main:{levels:4,w:34,d:40,x:0,z:0},
  houses:[],road:null,
  spawn:[0,22],exit:[0,-22,3],
  pads:{main:[8,3,-8],supply:[-8,0,16],vent:[8,1,-16]},
  theme:'sci-fi',name:'晶脊竖井 · 四层中庭折光主楼'
 },
 {
  key:'e44-lava-arcade',site:'indoor',shape:'cross',
  hx:27,hz:31,levels:3,
  main:{levels:3,w:40,d:46,x:0,z:0},
  houses:[],road:null,
  spawn:[0,26],exit:[0,-26,2],
  pads:{main:[12,2,-10],supply:[-12,0,18],vent:[12,1,-18]},
  theme:'urban',name:'熔渠骑楼 · 三层十字翼主楼'
 },
 {
  key:'e45-tidal-culvert',site:'road',shape:'long',
  hx:15,hz:38,levels:1,
  main:null,
  houses:[
   {x:-9,z:22,w:5,d:6,levels:1,door:'e'},
   {x:9,z:4,w:5,d:6,levels:1,door:'w'},
   {x:-9,z:-20,w:5,d:6,levels:1,door:'e'}
  ],
  road:{axis:'z',w:8,d:64},
  spawn:[0,33],exit:[0,-33,0],
  pads:{main:[0,0,-6],supply:[0,0,18],vent:null},
  theme:'ruins',name:'潮汐废渠 · 极窄深道三座单层侧屋'
 },
 {
  key:'e46-core-shaft-road',site:'road',shape:'long',
  hx:19,hz:36,levels:2,
  main:null,
  houses:[
   {x:-11,z:24,w:6,d:7,levels:2,door:'e'},
   {x:11,z:10,w:6,d:7,levels:1,door:'w'},
   {x:-11,z:-8,w:6,d:7,levels:1,door:'e'},
   {x:11,z:-24,w:6,d:7,levels:2,door:'w'}
  ],
  road:{axis:'z',w:9,d:60},
  spawn:[0,31],exit:[0,-31,0],
  pads:{main:[0,0,-14],supply:[0,0,16],vent:[0,0,2]},
  theme:'industrial',name:'赤核升井 · 深道四座错层闸屋'
 },
 {
  key:'e47-holo-court',site:'outdoor',shape:'atrium',
  hx:22,hz:22,levels:1,
  main:null,
  houses:[
   {x:-12,z:10,w:6,d:5,levels:1,door:'s'},
   {x:12,z:10,w:6,d:5,levels:1,door:'w'},
   {x:-12,z:-10,w:6,d:5,levels:1,door:'e'},
   {x:12,z:-10,w:6,d:5,levels:1,door:'n'}
  ],
  road:null,
  spawn:[0,18],exit:[0,-18,0],
  pads:{main:[0,0,0],supply:[-6,0,-14],vent:[6,0,14]},
  theme:'outdoor',name:'镜海方阵 · 四座单层院屋围合内庭'
 },
 {
  key:'e48-star-gate-field',site:'arena',shape:'rect',
  hx:38,hz:26,levels:1,
  main:null,
  houses:[
   {x:-26,z:12,w:7,d:6,levels:1,door:'e'},
   {x:-9,z:12,w:7,d:6,levels:1,door:'s'},
   {x:9,z:12,w:7,d:6,levels:1,door:'s'},
   {x:26,z:12,w:7,d:6,levels:1,door:'w'},
   {x:-18,z:-12,w:7,d:6,levels:1,door:'n'},
   {x:18,z:-12,w:7,d:6,levels:1,door:'n'}
  ],
  road:null,
  spawn:[0,21],exit:[0,-21,0],
  pads:{main:[0,0,0],supply:[-30,0,-6],vent:[30,0,0]},
  theme:'ruins',name:'砂海星门 · 宽扁场六座单层石屋横列'
 },
 {
  key:'e49-observation-ring',site:'arena',shape:'square',
  hx:33,hz:33,levels:2,
  main:null,
  houses:[
   {x:-21,z:21,w:8,d:8,levels:2,door:'e'},
   {x:21,z:21,w:8,d:8,levels:2,door:'w'},
   {x:-21,z:-21,w:8,d:8,levels:2,door:'e'},
   {x:21,z:-21,w:8,d:8,levels:2,door:'w'},
   {x:0,z:23,w:7,d:6,levels:1,door:'s'},
   {x:0,z:-23,w:7,d:6,levels:1,door:'n'}
  ],
  road:null,
  spawn:[0,29],exit:[0,-29,0],
  pads:{main:[0,0,0],supply:[-27,0,0],vent:[27,0,0]},
  theme:'urban',name:'终轨观测环 · 方形场四角双层门楼与南北哨屋'
 },
 {
  key:'e50-final-core-arena',site:'arena',shape:'square',
  hx:36,hz:36,levels:2,
  main:null,
  houses:[
   {x:-24,z:24,w:9,d:9,levels:2,door:'e'},
   {x:24,z:24,w:9,d:9,levels:2,door:'w'},
   {x:-24,z:-24,w:9,d:9,levels:2,door:'e'},
   {x:24,z:-24,w:9,d:9,levels:2,door:'w'},
   {x:0,z:26,w:8,d:6,levels:1,door:'s'},
   {x:0,z:-26,w:8,d:6,levels:1,door:'n'},
   {x:-26,z:0,w:6,d:8,levels:1,door:'e'},
   {x:26,z:0,w:6,d:8,levels:1,door:'w'}
  ],
  road:null,
  spawn:[0,32],exit:[0,-32,0],
  pads:{main:[0,1,0],supply:[-30,0,8],vent:[30,0,-8]},
  theme:'sci-fi',name:'寂核王庭 · 终局方形竞技场四角双层门楼与四向核心哨台'
 }
];
