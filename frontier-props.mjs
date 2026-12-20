// 原创科幻 frontier 动态可见物资产（独立模块，仅依赖 three / three 官方 addons）。
// 设计语言与 characters.mjs 的 armor() 对齐：八边倒角 panel + sphere 圆角壳体、
// 分层壳体 0xd3dbe4 / 0x384453、深色关节 0x18212d、菱形能量芯与目镜发光条、
// roughness .43-.64 / metalness .27-.37、青蓝发光 0x82dbff / 0x8ce6e8 / 0x97e4d2、警示琥珀 0xffc477。
// 生命周期约定：pickup 只释放 m[] 材质；haz 释放 fill/rim/geo/marker.material；
// nades 只释放 material；fx 释放单个 Mesh 的 geometry/material；map（pad）由 clearScene 释放几何与 userData.dispose 材质。
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export const FRONTIER_PALETTE=Object.freeze({
 shell:0xd3dbe4,shellDark:0x384453,joint:0x18212d,
 trim:0x82dbff,teal:0x8ce6e8,mint:0x97e4d2,amber:0xffc477,glow:0x82dbff
});
export const FRONTIER_PICKUP_COLORS=Object.freeze({health:0x78f6a6,ammo:0xf9bc62,armor:0x71dfff});
export const FRONTIER_NADE_COLORS=Object.freeze({frag:0x7f9a6a,fire:0xff8a3c,flash:0xf4f6ff});
export const FRONTIER_HEAT=Object.freeze({web:0xc3aeff,silence:0xb3a1ff,gravity:0xb7a8ff,shock:0x6ee9ff,fan:0x7be3ef,push:0x8ecdea,latch:0xa5b7ff,link:0xf38df2,fire:0xff6a2a});
const NADE_ORDER=['frag','fire','flash'];
// 与 characters.mjs 的 WEAPON_STYLES.frontier 一致：保证 applyWeaponStyle(root,'frontier') 前后无色差。
const ROLE=Object.freeze({
 frame:{color:0x3f4d5b,roughness:.58,metalness:.36},
 grip:{color:0x19212d,roughness:.83,metalness:.08},
 barrel:{color:0x7d93a2,roughness:.48,metalness:.48},
 edge:{color:0x8ce6e8,emissive:0x8ce6e8,emissiveIntensity:.55,roughness:.41,metalness:0},
 accent:{color:0x82dbff,emissive:0x82dbff,emissiveIntensity:.90,roughness:.35,metalness:0}
});
function roleMat(role){
 const r=ROLE[role]??ROLE.frame;
 return new T.MeshStandardMaterial({color:r.color,roughness:r.roughness,metalness:r.metalness,
  emissive:r.emissive??0x000000,emissiveIntensity:r.emissiveIntensity??0});
}
// 对应 render.mjs 中 shell 的 neon(col,.55) 类型色。
const kindGlow=(c)=>new T.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:.55,roughness:.41,metalness:.08});
const std=(c,r=.52,mt=.30,em=0,ei=0)=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:mt,
 ...(em?{emissive:em,emissiveIntensity:ei}:{})});
const neon=(c,int=.8)=>std(c,.41,.10,c,int);
const basic=(c,opacity=1,extra={})=>new T.MeshBasicMaterial({color:c,transparent:true,opacity,depthWrite:false,side:T.DoubleSide,...extra});

// ---- 模块级共享几何（永不 dispose；被 applyWeaponStyle 换掉也不会泄漏）----
function makeGeos(){
 const p=new T.Shape();
 p.moveTo(-.37,-.5);p.lineTo(.37,-.5);p.lineTo(.5,-.28);p.lineTo(.5,.30);p.lineTo(.32,.5);p.lineTo(-.32,.5);p.lineTo(-.5,.30);p.lineTo(-.5,-.28);p.closePath();
 const panel=new T.ExtrudeGeometry(p,{depth:.68,bevelThickness:.07,bevelSize:.055,bevelSegments:1,steps:1,curveSegments:1});
 panel.center();panel.computeBoundingBox();const s=panel.boundingBox.getSize(new T.Vector3());panel.scale(1/s.x,1/s.y,1/s.z);
 const ring=new T.RingGeometry(.88,1,28);ring.rotateX(-Math.PI/2);
 const thinRing=new T.RingGeometry(.965,1,32);thinRing.rotateX(-Math.PI/2);
 const disc=new T.CircleGeometry(1,32);disc.rotateX(-Math.PI/2);
 const torus=new T.TorusGeometry(.5,.035,6,28);torus.rotateX(-Math.PI/2);
 return {panel,box:new T.BoxGeometry(1,1,1),sphere:new T.SphereGeometry(.5,12,8),
  octa:new T.OctahedronGeometry(.5,0),cyl:new T.CylinderGeometry(.5,.5,1,12),
  hex:new T.CylinderGeometry(.5,.5,1,6),cone:new T.ConeGeometry(.5,1,8),
  ring,thinRing,disc,torus,torusV:new T.TorusGeometry(.5,.035,6,28)};
}
let G=null;
const geos=()=>G??(G=makeGeos());

// 把若干部件烘焙成一个独立 BufferGeometry（供 fx / pad / tracer 单 Mesh 生命周期使用）。
function merged(parts,disposeInputs=false){
 const gs=parts.map(([geo,x,y,z,w,h,d,rx=0,ry=0,rz=0])=>{
  const c=geo.index?geo.toNonIndexed():geo.clone();
  c.applyMatrix4(new T.Matrix4().compose(new T.Vector3(x,y,z),
   new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)),new T.Vector3(w,h,d)));
  return c;
 });
 const out=mergeGeometries(gs);for(const g of gs)g.dispose();
 if(disposeInputs)for(const [geo] of parts)geo.dispose();
 if(!out)throw new Error('frontier-props: 几何合并失败');
 out.computeBoundingSphere();return out;
}

// 实例装配器：收集该实例自有的材质与几何，挂 userData.frontierOwn / frontierGeo。
function kit(root){
 const mats=new Set(),geometries=new Set();
 const add=(geo,mat,x,y,z,w,h,d,rx=0,ry=0,rz=0)=>{
  const a=new T.Mesh(geo,mat);a.position.set(x,y,z);a.scale.set(w,h,d);a.rotation.set(rx,ry,rz);
  root.add(a);if(mat)mats.add(mat);return a;
 };
 return {add,mats,own(m){mats.add(m);return m;},geo(g){geometries.add(g);return g;},
  finish(){root.userData.frontierOwn=[...mats];root.userData.frontierGeo=[...geometries];return root;}};
}
// 释放：传 Object3D（或含 g / a 的包装）释放该实例自有资源；不传则释放模块共享几何池。
export function disposeFrontierProps(root){
 const r=root?.isObject3D?root:root?.g?.isObject3D?root.g:root?.a?.isObject3D?root.a:null;
 if(!r){if(!G)return 0;const n=Object.keys(G).length;for(const g of Object.values(G))g.dispose();G=null;return n;}
 const s=new Set();r.traverse(o=>{for(const m of o.userData.frontierOwn??[])s.add(m);for(const g of o.userData.frontierGeo??[])s.add(g);});
 for(const x of s)x.dispose();return s.size;
}

// ---------------- 1. 地面掉落 / 拾取物 ----------------
// frontierPickup(kind:'health'|'ammo'|'armor') -> {g:Group,m:Material[]}
// g 由 drops 循环设置 position / rotation.y / 悬浮；m 由 remove('pickups') 逐个 dispose，几何为共享池。
export function frontierPickup(kind='health'){
 const Q=geos(),col=FRONTIER_PICKUP_COLORS[kind]??FRONTIER_PICKUP_COLORS.health;
 const g=new T.Group(),k=kit(g),P=FRONTIER_PALETTE;
 const shell=std(P.shellDark,.50,.34),plate=std(P.shell,.43,.37),joint=std(P.joint,.62,.28),
  trim=std(col,.50,.30,col,.22),core=neon(col,.95),amber=std(P.amber,.55,.30,P.amber,.30),
  edge=neon(P.teal,.60),halo=basic(col,.63,{polygonOffset:true,polygonOffsetFactor:-3}),
  halo2=basic(col,.30),scan=basic(P.teal,.34);
 // 底环 y=-.29 半径 .46 + 内层扫描环 + 悬浮环（沿用现有 drops 的悬浮节奏）
 k.add(Q.ring,halo,0,-.29,0,.46,.46,.46);
 k.add(Q.thinRing,halo2,0,-.283,0,.34,.34,.34);
 k.add(Q.torus,scan,0,-.20,0,.72,.72,.72);
 for(let j=0;j<4;j++){const a=j*Math.PI*.5+Math.PI/4;k.add(Q.box,amber,Math.cos(a)*.40,-.288,Math.sin(a)*.40,.055,.018,.055,0,-a,0);}
 // 通用工业细节：状态指示点、悬浮竖环、刻线
 const detail=()=>{
  k.add(Q.torusV,basic(col,.42),0,.01,0,.46,.46,.46);
  for(let j=0;j<3;j++)k.add(Q.octa,core,-.10+j*.10,.205,.10,.022,.022,.022);
  for(let j=0;j<2;j++)k.add(Q.box,joint,-.175,-.02,.055-j*.11,.012,.085,.018);
 };
 if(kind==='health'){
  // 医疗包：横向扁宽切角箱 + 上盖 + 菱形能量芯 + 正面发光十字
  k.add(Q.panel,shell,0,-.01,0,.42,.24,.32);
  k.add(Q.panel,plate,0,.135,0,.44,.09,.34);
  k.add(Q.box,joint,0,.083,0,.42,.022,.33);
  k.add(Q.box,trim,0,.185,-.10,.30,.018,.02);
  k.add(Q.octa,core,0,.21,0,.13,.07,.13);
  k.add(Q.box,core,0,-.01,-.168,.20,.045,.02);
  k.add(Q.box,core,0,-.01,-.17,.045,.17,.02);
  for(const s of [-1,1]){
   k.add(Q.panel,joint,s*.16,.13,.14,.06,.10,.05);
   k.add(Q.box,amber,s*.16,.185,.14,.035,.018,.035);
   k.add(Q.box,joint,s*.215,-.02,-.06,.012,.10,.055);
  }
  k.add(Q.box,amber,0,-.115,-.10,.30,.020,.02,0,0,.22);
  detail();
 }else if(kind==='ammo'){
  // 弹药箱：较高箱体 + 三道弹匣分隔 + 顶部三枚发光弹头
  k.add(Q.panel,shell,0,0,0,.34,.30,.28);
  k.add(Q.panel,plate,0,.17,0,.36,.07,.30);
  k.add(Q.box,joint,0,.13,0,.34,.020,.28);
  for(let j=-1;j<=1;j++){
   k.add(Q.box,joint,j*.09,0,-.145,.018,.22,.02);
   k.add(Q.box,core,j*.09,-.005,-.158,.055,.17,.02);
   k.add(Q.cyl,joint,j*.09,.198,0,.050,.030,.050);
   k.add(Q.cone,core,j*.09,.238,0,.045,.075,.045);
  }
  for(const s of [-1,1])k.add(Q.panel,joint,s*.175,.02,.02,.045,.12,.14,0,0,s*.12);
  for(const s of [-1,1])k.add(Q.box,amber,0,s*.105,-.152,.30,.020,.018,0,0,s*.24);
  for(let j=0;j<3;j++)k.add(Q.box,joint,-.11+j*.11,.205,.10,.025,.014,.025);
  detail();
 }else{
  // 护甲片：立式薄八边板 + 中央菱形胸灯 + 四角卡扣 + 目镜发光条
  k.add(Q.panel,shell,0,.02,0,.30,.30,.10);
  k.add(Q.panel,plate,0,.02,-.06,.26,.26,.04);
  k.add(Q.octa,core,0,.02,-.10,.13,.17,.05);
  k.add(Q.box,edge,0,.12,-.085,.18,.025,.02);
  for(const s of [-1,1])for(const u of [-1,1]){
   k.add(Q.panel,joint,s*.12,.02+u*.11,-.06,.05,.05,.05,0,0,Math.PI/4);
   k.add(Q.octa,amber,s*.12,.02+u*.11,-.085,.022,.022,.022);
  }
  for(const s of [-1,1]){
   k.add(Q.box,trim,s*.135,.02,-.075,.018,.20,.018,0,0,s*.16);
   k.add(Q.box,joint,0,-.055+s*.03,-.085,.16,.012,.016);
  }
  k.add(Q.torus,scan,0,-.02,0,.70,.70,.70);
  detail();
 }
 k.finish();
 return {g,m:[...k.mats]};
}

// ---------------- 2. 第一人称手持投掷物 ----------------
// frontierNadeModel(i:0|1|2) -> Group（必须带 userData.held=i）
// 对齐 nadeModel(i,style)：弹体 .12-.20 单位；右手在 +x 握体、左手在 -x 托底。
export function frontierNadeModel(i=0){
 const Q=geos(),idx=((Math.trunc(i)%3)+3)%3,kind=NADE_ORDER[idx],col=FRONTIER_NADE_COLORS[kind],P=FRONTIER_PALETTE;
 // 手持档专用高饱和类型色：与场上飞行体、HUD 的类型色保持同族但更醒目。
 const tint=kind==='frag'?0xa8ef86:kind==='fire'?0xffa455:0xb9ecff;
 const g=new T.Group(),k=kit(g);
 // 暗环境下给切角壳/白甲片/手套一层微弱冷色托底，避免读成纯黑；发光件提亮但不过曝。
 const shell=std(P.shellDark,.50,.34,0x3a5570,.34),plate=std(P.shell,.43,.37,0x6f8b9c,.30),joint=std(P.joint,.62,.28),
  core=neon(col,1.15),accent=neon(tint,.98),amber=std(P.amber,.55,.30,P.amber,.62),teal=neon(P.teal,.85),
  rim=std(0x9fb0bd,.44,.42,0x53758a,.40),
  glove=std(0x2a3239,.70,.18,0x223b48,.30),gloveHi=std(0x3d4952,.55,.30,0x3b5260,.28),
  handTrim=std(P.teal,.48,.28,P.teal,.55);
 // 右手（+x）握住弹体、左手（-x）托底，保持原有握持关系与体素手套空间
 const rh=k.add(Q.panel,glove,.075,-.075,.095,.12,.15,.16,-.18);
 k.add(Q.panel,gloveHi,.075,.01,.15,.11,.03,.06);
 k.add(Q.box,handTrim,.075,-.005,.175,.07,.012,.012);
 k.add(Q.box,handTrim,.075,-.045,.175,.08,.010,.010);
 k.add(Q.panel,plate,.075,-.075,.175,.075,.055,.018,-.18);
 k.add(Q.octa,accent,.075,-.075,.180,.024,.024,.012);
 const lh=k.add(Q.panel,glove,-.02,-.13,.03,.13,.11,.15,.12);
 k.add(Q.box,handTrim,-.02,-.075,.11,.07,.012,.012);
 k.add(Q.octa,accent,-.02,-.075,.11,.024,.024,.012);
 void rh;void lh;
 if(kind==='frag'){
  // 破片雷：多面切角球壳 + 分层亮金属壳 + 引信 + 保险杆 + 拉环
  k.add(Q.sphere,shell,0,0,0,.155,.19,.155);
  k.add(Q.octa,plate,0,0,0,.18,.20,.18);
  k.add(Q.panel,plate,0,.099,0,.105,.030,.105);
  k.add(Q.panel,rim,0,-.099,0,.105,.030,.105);
  k.add(Q.octa,accent,0,.005,.092,.075,.075,.035);
  k.add(Q.octa,core,0,.005,.108,.050,.050,.014);
  for(let j=0;j<4;j++){const a=j*Math.PI/2;k.add(Q.box,rim,Math.cos(a)*.078,0,Math.sin(a)*.078,.012,.15,.012,0,-a,0);}
  k.add(Q.torus,rim,0,-.02,0,.33,.33,.33);
  k.add(Q.torus,accent,0,.045,0,.33,.33,.33);
  for(let j=0;j<4;j++){const a=j*Math.PI/2+Math.PI/4;k.add(Q.octa,accent,Math.cos(a)*.155,.045,Math.sin(a)*.155,.026,.026,.026);}
  k.add(Q.cyl,rim,0,.112,0,.080,.045,.080);
  k.add(Q.cyl,core,0,.16,0,.055,.060,.055);
  k.add(Q.torus,accent,0,.16,0,.11,.11,.11);
  k.add(Q.box,amber,.055,.075,0,.11,.026,.026);
  k.add(Q.box,accent,.055,.075,.020,.10,.010,.008);
  k.add(Q.box,amber,-.055,.05,0,.022,.09,.022);
  k.add(Q.torusV,teal,-.075,.135,0,.095,.095,.095);
  k.add(Q.octa,amber,0,-.105,.07,.036,.036,.036);
 }else if(kind==='fire'){
  // 燃烧弹：六棱罐体 + 交错切角壳 + 燃料窗 + 点火器 + 发光环箍
  k.add(Q.hex,shell,0,0,0,.115,.21,.115);
  k.add(Q.hex,rim,0,0,0,.125,.215,.125,0,Math.PI/6,0);
  k.add(Q.panel,plate,0,.108,0,.115,.030,.115);
  k.add(Q.panel,rim,0,-.108,0,.115,.030,.115);
  k.add(Q.cyl,plate,0,.13,0,.07,.055,.07);
  k.add(Q.cyl,rim,0,.175,.01,.045,.04,.045);
  k.add(Q.box,rim,0,.06,.058,.115,.105,.02);
  k.add(Q.box,accent,0,.06,.070,.095,.085,.02);
  k.add(Q.box,core,0,.06,.082,.060,.055,.012);
  for(let j=0;j<3;j++){const a=j*Math.PI*2/3+Math.PI/6;k.add(Q.box,accent,Math.cos(a)*.062,0,Math.sin(a)*.062,.014,.150,.014,0,-a,0);}
  for(const y of [-.07,.02,.09])k.add(Q.torus,y===.02?accent:rim,0,y,0,.25,.25,.25);
  k.add(Q.cone,core,0,.205,0,.05,.055,.05);
  k.add(Q.torus,accent,0,.175,0,.11,.11,.11);
  k.add(Q.cyl,amber,0,-.115,0,.12,.025,.12);
  k.add(Q.cyl,accent,0,-.13,0,.10,.012,.10);
  for(let j=-1;j<=1;j++)k.add(Q.box,accent,j*.03,.095,-.062,.012,.035,.012);
  k.add(Q.octa,amber,.055,-.06,.06,.032,.032,.032);
 }else{
  // 闪光弹：白色棱柱 + 交错切角壳 + 环绕式青白发光阵列
  k.add(Q.hex,plate,0,0,0,.125,.175,.125);
  k.add(Q.hex,rim,0,0,0,.135,.180,.135,0,Math.PI/6,0);
  for(let j=0;j<3;j++){const a=j*Math.PI*2/3;k.add(Q.box,accent,Math.cos(a)*.064,0,Math.sin(a)*.064,.014,.140,.014,0,-a,0);}
  k.add(Q.panel,rim,0,.104,0,.115,.035,.115);
  k.add(Q.box,accent,0,.118,0,.095,.040,.095);
  k.add(Q.box,rim,0,0,.067,.07,.06,.02);
  k.add(Q.box,accent,0,.03,.068,.055,.055,.016);
  for(const y of [-.06,.01,.075])k.add(Q.torus,y===.01?accent:core,0,y,0,.27,.27,.27);
  for(let j=0;j<3;j++)k.add(Q.octa,teal,-.04+j*.04,-.095,.05,.026,.026,.026);
  k.add(Q.cyl,accent,0,.14,0,.03,.03,.03);
 }
 k.finish();g.userData.held=i;return g;
}

// ---------------- 3. 场上飞行投掷物 ----------------
// frontierNadeWorld(kind:'frag'|'fire'|'flash') -> Group
// 每个 Mesh 带 wpnRole + wpnOwn=true；类型发光件额外 wpnKind=true（保护类型色）。
// 全部件登记自定义 role 'detail'：applyWeaponStyle 因 s.materials.detail 不存在而完全跳过整件，
// 故球壳 / 六棱罐 / 发光环 / 锥体等主造型不会被无条件替换成 weaponStyle(style).geometry，
// 五套风格切换下几何引用与类型色都不退化；材质外观仍由原来的 role/tone 决定。材质全部实例自有，可安全 dispose。
export function frontierNadeWorld(kind='frag'){
 const Q=geos(),col=FRONTIER_NADE_COLORS[kind]??FRONTIER_NADE_COLORS.frag,P=FRONTIER_PALETTE;
 const g=new T.Group(),k=kit(g);
 const DETAIL={
  shellDark:{c:P.shellDark,r:.50,mt:.34},shell:{c:P.shell,r:.43,mt:.37},joint:{c:P.joint,r:.62,mt:.28},
  amber:{c:P.amber,r:.55,mt:.30,e:P.amber,ei:.28},teal:{c:P.teal,r:.44,mt:.30,e:P.teal,ei:.35},
  blue:{c:P.trim,r:.44,mt:.30,e:P.trim,ei:.30},mint:{c:P.mint,r:.48,mt:.30,e:P.mint,ei:.30},
  kind:{c:col,r:.50,mt:.28,e:col,ei:.30}
 };
 const detailMat=(tone)=>{const d=DETAIL[tone]??DETAIL.shellDark;return std(d.c,d.r,d.mt,d.e??0,d.ei??0);};
 const add=(geo,role,kn,x,y,z,w,h,d,rx=0,ry=0,rz=0,tone='shellDark')=>{
  const mat=kn?kindGlow(col):role==='detail'?detailMat(tone):roleMat(role);
  const a=k.add(geo,mat,x,y,z,w,h,d,rx,ry,rz);
  // role 只用于选择材质外观；对 applyWeaponStyle 暴露自定义角色 'detail' 以跳过几何/材质改写。
  a.userData.wpnRole='detail';a.userData.wpnOwn=true;if(kn)a.userData.wpnKind=true;
  return a;
 };
 if(kind==='frag'){
  // frag .26/.24/.28：球形 / 多面切角壳 + 分瓣刻线 + 保险杆与引信
  add(Q.sphere,'detail',false,0,0,0,.26,.24,.28,0,0,0,'shellDark');
  add(Q.octa,'detail',false,0,0,0,.30,.27,.32,0,0,0,'shell');
  for(let j=0;j<8;j++){const a=j*Math.PI/4;add(Q.box,'grip',false,Math.cos(a)*.128,0,Math.sin(a)*.14,.012,.21,.012,0,a,0,'joint');}
  add(Q.torus,'frame',false,0,0,0,.56,.56,.56,0,0,0,'joint');
  add(Q.octa,'accent',true,0,0,0,.15,.14,.15);
  add(Q.cyl,'barrel',false,0,.145,0,.11,.07,.11,0,0,0,'shell');
  add(Q.cyl,'accent',true,0,.205,0,.045,.10,.045);
  add(Q.octa,'accent',true,0,.265,0,.05,.05,.05);
  add(Q.box,'detail',false,.145,.09,0,.024,.16,.05,0,0,.34,'amber');
  add(Q.sphere,'detail',false,.165,.155,0,.055,.055,.055,0,0,0,'joint');
  add(Q.torusV,'accent',true,.18,.18,0,.12,.12,.12);
  add(Q.box,'detail',false,0,-.10,0,.20,.02,.20,0,.35,0,'amber');
  for(let j=0;j<3;j++)add(Q.octa,'accent',true,-.07+j*.07,-.12,.15,.022,.022,.022);
  add(Q.torus,'detail',false,0,.02,0,.64,.64,.64,0,0,0,'teal');
 }else if(kind==='fire'){
  // fire .18/.34/.18：六棱罐体 + 燃料窗 + 点火器 + 环箍卡扣
  add(Q.hex,'detail',false,0,0,0,.18,.34,.18,0,0,0,'shellDark');
  add(Q.cyl,'detail',false,0,.175,0,.20,.05,.20,0,0,0,'shell');
  add(Q.cyl,'detail',false,0,-.175,0,.20,.05,.20,0,0,0,'shell');
  for(let j=0;j<3;j++){const a=j*Math.PI*2/3;add(Q.box,'accent',true,Math.cos(a)*.095,0,Math.sin(a)*.095,.035,.22,.016,0,-a,0);}
  for(const y of [-.11,0,.11])add(Q.torus,'frame',false,0,y,0,.40,.40,.40,0,0,0,'joint');
  add(Q.cyl,'detail',false,0,.225,0,.085,.06,.085,0,0,0,'shell');
  add(Q.cone,'accent',true,0,.275,0,.07,.09,.07);
  for(let j=0;j<4;j++)add(Q.box,'grip',false,-.07+j*.047,.135,-.085,.012,.05,.012,0,0,0,'amber');
  add(Q.box,'detail',false,0,-.145,0,.19,.026,.19,0,.3,0,'amber');
  for(let j=0;j<3;j++)add(Q.octa,'accent',true,-.05+j*.05,-.19,.09,.02,.02,.02);
  add(Q.torus,'accent',true,0,.02,0,.44,.44,.44);
 }else{
  // flash .21/.3/.21：六棱棱柱 + 环形发光阵列 + 中央能量芯
  add(Q.hex,'detail',false,0,0,0,.21,.3,.21,0,0,0,'shell');
  add(Q.cyl,'frame',false,0,.16,0,.22,.04,.22,0,0,0,'shellDark');
  add(Q.cyl,'frame',false,0,-.16,0,.22,.04,.22,0,0,0,'shellDark');
  for(let j=0;j<5;j++)add(Q.torus,'accent',true,0,-.12+j*.06,0,.44,.44,.44);
  for(let j=0;j<6;j++){const a=j*Math.PI/3;add(Q.box,'accent',true,Math.cos(a)*.105,0,Math.sin(a)*.105,.014,.26,.014,0,-a,0);}
  add(Q.octa,'accent',true,0,0,0,.10,.16,.10);
  add(Q.cyl,'grip',false,0,.205,0,.06,.05,.06,0,0,0,'joint');
  add(Q.octa,'accent',true,0,.245,0,.05,.05,.05);
  for(let j=0;j<3;j++)add(Q.octa,'accent',true,-.06+j*.06,-.20,.10,.022,.022,.022);
  add(Q.torus,'detail',false,0,.02,0,.50,.50,.50,0,0,0,'blue');
 }
 k.finish();return g;
}

// ---------------- 4. 危险区标记 ----------------
// frontierDanger(h) -> {g,fill:MeshBasicMaterial,rim:MeshBasicMaterial}
// g.userData.geo 为每实例独立临时几何、g.userData.marker 为 hp 分支的可旋转 Mesh（remove('haz') 直接释放其 material）。
export function frontierDanger(h={}){
 const Q=geos(),col=FRONTIER_HEAT[h.kind]??0xff703c,rad=Number.isFinite(h.rad)?h.rad:3;
 const g=new T.Group(),k=kit(g);
 const fill=new T.MeshBasicMaterial({color:col,transparent:true,opacity:.17,depthWrite:false,side:T.DoubleSide,
  polygonOffset:true,polygonOffsetFactor:-4});
 const rim=fill.clone();rim.opacity=.82;
 k.own(fill);k.own(rim);
 let tmp;
 if(h.long){
  const len=h.long;
  k.add(Q.box,fill,0,-.009,0,rad*2,.015,len*2);
  for(const s of [-1,1])k.add(Q.box,rim,s*rad,.006,0,.054,.035,len*2);
  for(let j=-3;j<=3;j++)k.add(Q.box,rim,0,.014,j*len/3.5,.16,.012,.10);
  for(const s of [-1,1])k.add(Q.box,rim,0,.02,s*len,rad*2,.05,.06);
  tmp=new T.RingGeometry(.93,1,36);tmp.rotateX(-Math.PI/2);
  k.add(tmp,rim,0,.018,0,rad*.96,rad*.96,rad*.96);
 }else if(h.cone){
  const ang=Number.isFinite(h.angle)?h.angle:0,half=Number.isFinite(h.cone)?h.cone:.55;
  tmp=new T.CircleGeometry(rad,28,Math.PI*.5+ang-half,2*half);tmp.rotateX(-Math.PI/2);
  const a=k.add(tmp,fill,0,0,0,1,1,1);a.rotation.y=Math.PI;
  for(let j=0;j<=10;j++){
   const th=Math.PI*.5+ang-half+2*half*j/10;
   k.add(Q.box,rim,-Math.cos(th)*rad*.97,.015,Math.sin(th)*rad*.97,.07,.02,.12,0,-th,0);
  }
  k.add(Q.thinRing,rim,0,.014,0,rad*.34,rad*.34,rad*.34);
 }else{
  k.add(Q.disc,fill,0,0,0,rad,rad,rad);
  k.add(Q.ring,rim,0,.012,0,rad,rad,rad);
  for(let j=0;j<12;j++){const a=j*Math.PI/6;k.add(Q.box,rim,Math.cos(a)*rad*.90,.016,Math.sin(a)*rad*.90,.09,.02,.16,0,-a,0);}
  tmp=new T.RingGeometry(.90,.94,48);tmp.rotateX(-Math.PI/2);
  k.add(tmp,rim,0,.02,0,rad*.72,rad*.72,rad*.72);
 }
 if(tmp){g.userData.geo=tmp;k.geo(tmp);}
 if(h.hp){
  const mm=new T.MeshStandardMaterial({color:col,emissive:col,emissiveIntensity:.92,roughness:.41,metalness:.12});
  k.own(mm);
  const marker=k.add(Q.octa,mm,0,.32,0,.43,.57,.43,0,.75,0);
  // 子节点复用 mm / rim / fill 材质与共享几何，避免 remove 之外的未释放资源
  const halo=new T.Mesh(Q.torusV,rim);halo.scale.set(.62,.62,.62);marker.add(halo);
  const equator=new T.Mesh(Q.torus,rim);equator.scale.set(.78,.78,.78);marker.add(equator);
  for(const s of [-1,1]){const latch=new T.Mesh(Q.panel,mm);latch.position.set(s*.26,0,0);latch.scale.set(.10,.22,.10);latch.rotation.z=s*.30;marker.add(latch);}
  const beacon=new T.Mesh(Q.octa,mm);beacon.position.y=.34;beacon.scale.set(.10,.10,.10);marker.add(beacon);
  g.userData.marker=marker;
 }
 k.finish();return {g,fill,rim};
}

// ---------------- 5. 交互终端 / 空投标记 ----------------
// frontierPad(kind:'main'|'exit'|'supply'|'vent') -> Group
// 三个烘焙 Mesh（壳体 / 类型发光 / 琥珀警示），几何与材质均每实例独立并挂 userData.dispose，
// 由 render.mjs 的 clearScene(map) 完整释放；替换 setWorld 中 pad 循环的原 ring + 立柱。
export function frontierPad(kind='main'){
 const P=makeGeos(),col=kind==='exit'?0x82dbff:kind==='supply'?0x77f6ac:0xffc477,F=FRONTIER_PALETTE;
 const g=new T.Group(),k=kit(g),shell=[],glow=[],amber=[];
 const put=(bucket,geo,x,y,z,w,h,d,rx=0,ry=0,rz=0)=>bucket.push([geo,x,y,z,w,h,d,rx,ry,rz]);
 // 地面标记环（原版 ring scale .84）与扫描刻度
 put(glow,P.ring,0,.012,0,.84,.84,.84);
 put(glow,P.thinRing,0,.018,0,.62,.62,.62);
 for(let j=0;j<8;j++){const a=j*Math.PI/4;put(amber,P.box,Math.cos(a)*.73,.02,Math.sin(a)*.73,.075,.022,.075,0,-a,0);}
 // 底座与立柱（切角外壳 + 铰链 + 散热缝）
 put(shell,P.panel,0,.06,0,.72,.10,.72);
 put(shell,P.panel,0,.12,0,.60,.06,.60);
 put(shell,P.panel,0,.68,0,.13,1.10,.13);
 put(shell,P.panel,0,.30,0,.20,.10,.20);
 for(const s of [-1,1])put(shell,P.panel,s*.095,.68,.07,.035,.86,.035,0,0,s*.06);
 for(let j=0;j<4;j++)put(shell,P.box,0,.42+j*.14,-.072,.075,.016,.012);
 put(glow,P.box,0,.68,-.072,.055,.86,.014);
 // 顶部终端屏：发光面 + 菱形胸灯 + 目镜发光条 + 状态指示点
 put(shell,P.panel,0,1.23,-.02,.40,.30,.12);
 put(glow,P.box,0,1.23,-.086,.30,.18,.02);
 put(glow,P.octa,0,1.23,-.10,.09,.12,.04);
 put(glow,P.box,0,1.34,-.086,.28,.030,.02);
 for(let j=0;j<3;j++)put(amber,P.octa,-.09+j*.09,1.10,-.09,.026,.026,.026);
 put(glow,P.torus,0,1.00,0,.52,.52,.52);
 put(glow,P.torus,0,.46,0,.38,.38,.38);
 put(glow,P.cyl,0,1.52,0,.02,.22,.02);
 put(glow,P.sphere,0,1.64,0,.05,.05,.05);
 put(amber,P.box,0,.20,-.10,.40,.030,.030,0,0,.24);
 const baked=[[merged(shell),std(F.shellDark,.50,.34)],
  [merged(glow),neon(col,.90)],[merged(amber),std(F.amber,.55,.30,F.amber,.35)]];
 for(const v of Object.values(P))v.dispose();
 for(const [geo,mat] of baked){
  const a=new T.Mesh(geo,mat);a.userData.dispose=true;g.add(a);k.own(mat);k.geo(geo);
 }
 k.finish();return g;
}

// ---------------- 6. 事件特效与弹道几何（可选复用） ----------------
// frontierMuzzleFlash() -> Mesh（共享几何 + 单实例材质），兼容 a.flash.material.opacity / scale / rotation.z。
export function frontierMuzzleFlash(){
 const Q=geos(),m=new T.MeshBasicMaterial({color:0xffe2a8,transparent:true,opacity:0,
  blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide});
 const a=new T.Mesh(Q.octa,m);a.scale.setScalar(.11);a.visible=false;
 for(const [geo,x,y,z,w,h,d] of [[Q.cone,0,0,-1,.55,.55,1.5],[Q.torusV,0,0,0,.62,.62,.62],[Q.octa,0,0,.9,.45,.45,.45]]){
  const c=new T.Mesh(geo,m);c.position.set(x,y,z);c.scale.set(w,h,d);a.add(c);
 }
 a.userData.frontierOwn=[m];a.userData.frontierGeo=[];return a;
}
// frontierImpactFx(kind) -> 单个 Mesh（独立几何 + 独立材质，无子节点），
// 兼容 fx 循环的 material.opacity / scale / grow 与 f.a.geometry.dispose() / f.a.material.dispose()。
export function frontierImpactFx(kind='frag'){
 const col=kind==='fire'?0xff7a35:kind==='flash'?0xfff6d6:0xffb35c;
 const geo=new T.IcosahedronGeometry(1,1),p=geo.attributes.position;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),s=1+.18*Math.sin(x*7+y*5+z*6);
  p.setXYZ(i,x*s,y*s,z*s);
 }
 geo.computeVertexNormals();geo.computeBoundingSphere();
 const m=new T.MeshBasicMaterial({color:col,transparent:true,opacity:kind==='flash'?.85:.6,
  depthWrite:false,blending:kind==='flash'?T.AdditiveBlending:T.NormalBlending});
 const a=new T.Mesh(geo,m);a.scale.setScalar(.3);
 a.userData.frontierOwn=[m];a.userData.frontierGeo=[geo];return a;
}
// frontierCasing() -> 单个 Mesh（烘焙弹壳，独立几何 + 材质），弹壳抛出的粒子积分可自行挂 userData.dispose。
export function frontierCasing(){
 const P=makeGeos();
 const geo=merged([[P.cyl,0,0,0,.035,.10,.035],[P.cyl,0,-.055,0,.042,.016,.042],
  [P.cyl,0,.052,0,.030,.012,.030],[P.octa,0,.062,0,.022,.014,.022]]);
 for(const v of Object.values(P))v.dispose();
 const m=new T.MeshStandardMaterial({color:0xffc477,roughness:.42,metalness:.62,emissive:0xff8a3c,emissiveIntensity:.14});
 const a=new T.Mesh(geo,m);a.userData.dispose=true;a.userData.frontierOwn=[m];a.userData.frontierGeo=[geo];return a;
}
// frontierTracer() -> BufferGeometry（细长切角弹头，替换 bulletTrails 中 heads 的 boxGeo；heads 为长生命周期对象）。
export function frontierTracer(){
 const P=makeGeos();
 const geo=merged([[P.cone,0,.055,0,.055,.11,.055],[P.cyl,0,-.03,0,.045,.07,.045],
  [P.octa,0,-.085,0,.040,.040,.040]]);
 for(const v of Object.values(P))v.dispose();
 geo.userData.frontier=true;return geo;
}
// frontierSlashArc() -> 单个 Mesh（烘焙挥刀弧光，独立几何 + 材质），
// 兼容 arc.material.opacity / arc.rotation.z / arc.scale.setScalar()。
export function frontierSlashArc(){
 const P=makeGeos(),ring=new T.RingGeometry(.16,.47,20,1,Math.PI*.12,Math.PI*.86);
 const geo=merged([[ring,0,0,0,1,1,1],[P.torusV,0,0,0,.94,.94,.94]]);
 ring.dispose();for(const v of Object.values(P))v.dispose();
 const m=new T.MeshBasicMaterial({color:0xdff6ff,transparent:true,opacity:0,side:T.DoubleSide,
  depthWrite:false,depthTest:false,blending:T.AdditiveBlending});
 const a=new T.Mesh(geo,m);a.visible=false;
 a.userData.frontierOwn=[m];a.userData.frontierGeo=[geo];return a;
}
