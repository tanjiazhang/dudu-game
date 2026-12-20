// 原创科幻「可见特效」资产模块（独立模块，只依赖 three 与已登记的 BufferGeometryUtils）。
// 与 frontier-props.mjs 的 merged()/kit()/frontierSlashArc()/frontierImpactFx() 同构：
// 程序化部件 -> 单一 BufferGeometry（一个 Mesh / 一个 draw call），几何归一化到半径 1（或保持原语义尺寸），
// 只带 position + normal，可直接挂现有 MeshBasicMaterial / PointsMaterial / LineBasicMaterial，不需要改材质。
//
// 美术基准：八边倒角切角框、菱形识别块、发光条、扫描环/刻度；
// 青绿 0x82dbff / 0x8ce6e8 / 0x97e4d2、琥珀 0xffc477 / 0xffc992、深色 0x18212d。
// 本模块只做「形状」：颜色一律由调用点现有材质决定（drawArc 的 color.setHex、TEAMS[team].color 等语义不变）。
//
// ============ 生命周期划分（集成务必遵守）============
// 【长生命周期共享 / 模块缓存，由 disposeFrontierFx() 统一释放】
//   frontierArcDots()      替代 SphereGeometry(1,8,6)      -> render.mjs:194 arcDots（View 常驻）
//   frontierArcDisc()      替代 circleGeo                  -> render.mjs:197 arcDisc（View 常驻）
//   frontierArcRing()      替代 thinRingGeo                -> render.mjs:197/198/199 arcRing/arcPulse/arcGrid/arcAir（View 常驻）
//   frontierBubbleGeometry() 替代 bubbleGeo                -> render.mjs:203/205 bubbles + 331 bubbleBurst（View 常驻）
//   frontierSwingArc()     替代 swingArcGeo                -> render.mjs:53/107 第三人称挥刀弧（模块常量）
//   frontierIndicatorRing() 替代 ringGeo 的 indicator 用途 -> render.mjs:118（模块常量）
// 以上 6 个返回同一缓存单例，绝不能进入会被 geometry.dispose() 的 fx/pops/casings/clearScene 循环，
// 也不要在 setWorld() 里调用 disposeFrontierFx()（只在 View 整体销毁 / 热重载时调用）。
// 注意 clearScene()（render.mjs:146）的排除表硬引用了 circleGeo / ringGeo，替换模块常量后需同步把新共享几何
// 加入排除表（或保证 map 子树内不再挂这些几何），否则换关卡会误释放共享几何。
//
// 【实例自有 / 每次调用都 new，可被现有释放循环安全 dispose】
//   frontierSparkGeometry(n)     -> render.mjs:294/300 的 Points 几何；fx 循环 467 行 f.a.geometry.dispose()
//   frontierSparkMaterial(c,s)   -> render.mjs:294/300 的 PointsMaterial；fx 循环 467 行 f.a.material.dispose()
//   frontierBubbleMaterial()     -> render.mjs:205 bubbles 材质（常驻）/ 329 bubbleBurst 材质（pops 464 行 p.mat.dispose()）
//   frontierMarkerGeometry(team) -> render.mjs:119 marker 几何，进 own[]，remove() 282 行 dispose
//   frontierTrailMaterial(color) -> render.mjs:195 arcLineMat / 201 bulletTrails / 292 beam-impact 短线材质
// 这些不进模块缓存，disposeFrontierFx() 不会碰它们。
//
// 【归一/尺寸契约】半径 1 归一：arcDots / arcDisc / arcRing / bubbleGeometry / indicatorRing；
// swingArc 保持 .52~.98 半径、0~PI*.98 角度、rotateX(-PI/2) 的 XZ 平面朝向；
// markerGeometry 保持 ±.20（red ±.22/.17）、z=0 的 XY 面片朝向；
// sparkGeometry 的 position 是「微结构偏移簇」，顶点数必须等于 n（与 f.v 长度逐分量对应）。
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const PAL=Object.freeze({
 trim:0x82dbff,teal:0x8ce6e8,mint:0x97e4d2,amber:0xffc477,amberSoft:0xffc992,dark:0x18212d
});
void PAL; // 形状模块不产出颜色，常量仅作美术基准记录。

// ---- 缓存：仅长生命周期共享几何 ----
const CACHE=new Map();
function shared(key,make){
 let g=CACHE.get(key);
 if(!g){g=make();g.userData.frontierFxShared=key;CACHE.set(key,g);}
 return g;
}

// XZ 平面极坐标：与 RingGeometry/CircleGeometry 经 rotateX(-PI/2) 后的角度方向严格对齐。
// Rx(-PI/2) 把 XY 的 (cos a, sin a, 0) 映射到 XZ 的 (cos a, 0, -sin a)。
const Q=(a,r)=>[Math.cos(a)*r,0,-Math.sin(a)*r];
// 让 BoxGeometry 的局部 +z 轴（缩放的 d 分量）指向径向 Q(a,1)。
const RY=(a)=>Math.PI/2+a;

// 标准部件基几何池（每次工厂调用独立创建，bake 结束时统一 dispose）。
function base(){
 return {
  box:new T.BoxGeometry(1,1,1),
  octa:new T.OctahedronGeometry(1,0),
  ring:(inner,outer,seg)=>new T.RingGeometry(inner,outer,seg),
  disc:(seg)=>new T.CircleGeometry(1,seg),
  torus:(r,tube,radial,tubular)=>new T.TorusGeometry(r,tube,radial,tubular),
  arc:(inner,outer,seg,start,len)=>new T.RingGeometry(inner,outer,seg,1,start,len)
 };
}
// 手写三角形面片（XY 平面，z 轻微分层），用于 marker 的切角轮廓。
function triGeo(verts){
 const pos=[];
 for(const v of verts)pos.push(v[0],v[1],v[2]);
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 return g;
}
// 与 frontier-props.mjs 的 merged(parts) 同构：部件烘焙成单一 BufferGeometry。
// parts 元素：[geo,x,y,z,w,h,d,rx=0,ry=0,rz=0]；统一只保留 position + normal，保证合批属性一致。
function bake(parts){
 const gs=parts.map(([geo,x,y,z,w,h,d,rx=0,ry=0,rz=0])=>{
  const c=geo.index?geo.toNonIndexed():geo.clone();
  for(const k of Object.keys(c.attributes))if(k!=='position'&&k!=='normal')c.deleteAttribute(k);
  if(!c.getAttribute('normal'))c.computeVertexNormals();
  c.applyMatrix4(new T.Matrix4().compose(
   new T.Vector3(x,y,z),
   new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)),
   new T.Vector3(w,h,d)));
  return c;
 });
 const out=mergeGeometries(gs);
 for(const g of gs)g.dispose();
 const inputs=new Set(parts.map(p=>p[0]));
 for(const g of inputs)g.dispose();
 if(!out)throw new Error('frontier-fx: 几何合并失败');
 out.computeBoundingBox();out.computeBoundingSphere();
 return out;
}

// ---------------- 1. 投掷弹道点（InstancedMesh 120） ----------------
// frontierArcDots() -> BufferGeometry，归一化半径 1。
// 替换 render.mjs:194 的 new T.SphereGeometry(1,8,6)；setMatrixAt 的 makeScale(.022~.034) 语义不变。
// 造型：菱形识别核 + 三轴发光条（伸到 ±1）+ 八边切角赤道环 + 四枚轴向菱形刻度。
export function frontierArcDots(){
 return shared('arcDots',()=>{
  const B=base(),parts=[
   [B.octa,0,0,0,.46,.46,.46],
   [B.box,0,0,0,.10,.10,2.0],
   [B.box,0,0,0,2.0,.10,.10],
   [B.box,0,0,0,.10,2.0,.10],
   [B.torus(.84,.045,3,8),0,0,0,1,1,1,-Math.PI/2]
  ];
  for(let j=0;j<4;j++){
   const a=j*Math.PI/2,[x,y,z]=Q(a,.84);
   parts.push([B.octa,x,y,z,.13,.13,.13]);
  }
  return bake(parts);
 });
}

// ---------------- 2. 落点圆盘 ----------------
// frontierArcDisc() -> BufferGeometry，归一化半径 1，躺 XZ 平面（CircleGeometry(1,28)+rotateX(-PI/2) 语义）。
// 替换 render.mjs:197 的 circleGeo；arcDisc.scale.setScalar(R*.92) 与 opacity=.012*... 语义不变。
// 造型：八边切角底盘 + 双层内扫描环 + 八向放射刻度条/菱形识别块（低不透明度加色下形成刻度光栅）。
export function frontierArcDisc(){
 return shared('arcDisc',()=>{
  const B=base(),parts=[[B.disc(8),0,0,0,1,1,1,-Math.PI/2]];
  for(const r of [.28,.54,.80])parts.push([B.ring(r-.009,r+.009,24),0,0,0,1,1,1,-Math.PI/2]);
  for(let j=0;j<8;j++){
   const a=j*Math.PI/4+Math.PI/8,[x,y,z]=Q(a,.88);
   parts.push([B.box,x,y,z,.05,.012,.20,0,RY(a),0]);
   const [x2,y2,z2]=Q(a,.62);
   parts.push([B.octa,x2,y2,z2,.055,.012,.055,0,RY(a),0]);
  }
  return bake(parts);
 });
}

// ---------------- 3. 落点扫描环 ----------------
// frontierArcRing() -> BufferGeometry，归一化半径 1，躺 XZ 平面（RingGeometry(.978,1,48)+rotateX(-PI/2) 语义）。
// 替换 render.mjs:197/198/199 的 thinRingGeo；arcRing/arcPulse/arcGrid/arcAir 共用同一缓存单例，
// scale.setScalar(R) / .22+.78*ph / .55+.12*sin 与各自 material.opacity/color 语义不变。
// 造型：主细环 + 内层扫描环 + 八向切角块 + 八道扫描刻度 + 四枚菱形识别块（非纯圆环）。
export function frontierArcRing(){
 return shared('arcRing',()=>{
  const B=base(),parts=[
   [B.ring(.965,1,48),0,0,0,1,1,1,-Math.PI/2],
   [B.ring(.90,.916,32),0,0,0,1,1,1,-Math.PI/2]
  ];
  for(let j=0;j<8;j++){
   const a=j*Math.PI/4,[x,y,z]=Q(a,.95);
   parts.push([B.box,x,y,z,.10,.012,.10,0,RY(a),0]);
   const a2=j*Math.PI/4+Math.PI/8,[x2,y2,z2]=Q(a2,.935);
   parts.push([B.box,x2,y2,z2,.018,.010,.075,0,RY(a2),0]);
  }
  for(let j=0;j<4;j++){
   const a=j*Math.PI/2+Math.PI/4,[x,y,z]=Q(a,.86);
   parts.push([B.octa,x,y,z,.055,.012,.055,0,RY(a),0]);
  }
  return bake(parts);
 });
}

// ---------------- 4. 火花粒子几何 / 材质 ----------------
// frontierSparkGeometry(n=13) -> 每个实例独立的 BufferGeometry（fx 循环 467 行会 geometry.dispose()）。
// 替换 render.mjs:294 的 new T.BufferGeometry() + setAttribute('position', Float32BufferAttribute(p,3))，
// 以及 render.mjs:300 boom 分支的同构构造。必须传 n（3/5/13/10/14 均可）：
//   position.count === n、array.length === n*3，与现有 f.v（v 数组）长度逐分量严格一致，
//   fx 循环 468 行 arr.array[k]+=f.v[k]*dt / k%3===1 时 f.v[k]-=dt*9 的积分方式完全不变。
// 造型：n 个顶点按黄金角 + 高低层错落组成「菱形/十字微结构簇」（相对爆点 ±.02 量级的初始偏移），
// 并带 color 顶点属性（近白的青/琥珀/薄荷亮度阶梯，与材质 color 相乘后保留主色、只加冷暖刻度）。
// 【集成关键】工厂的 position 是相对原点的微结构偏移，必须在 event() 里把几何平移到爆点：
//   const g=frontierSparkGeometry(n); g.translate(e.x,e.y,e.z);   // 替换 new T.BufferGeometry()+setAttribute
// 不要再用 setAttribute('position', Float32BufferAttribute(p,3)) 覆盖（会抹掉微结构偏移）。
// translate 不改变 array.length，fx 积分与 color 顶点色都保持兼容。
// 【若必须使用无参固定几何】默认 n=13：需让 event() 里的 v 数组按 13*3 补零、并给 Points 设
// setDrawRange(0,n)，否则 fx 循环遍历整个 arr.array 时 f.v[k] 越界为 NaN。推荐直接传 n，无需改积分。
// 双兼容：即使集成时保留了 setAttribute('position', ...) 覆盖，color 属性顶点数同为 n，
// 几何仍可用（只是失去微结构初始偏移，退化为普通点簇）。
export function frontierSparkGeometry(n=13){
 const count=Math.max(1,Math.floor(Number(n))||13);
 const g=new T.BufferGeometry(),pos=new Float32Array(count*3),col=new Float32Array(count*3);
 const tones=[[1,1,1],[.86,.96,1],[1,.94,.84],[.84,1,.96]];
 for(let i=0;i<count;i++){
  const a=i*2.399963229728653,r=.012+.010*(i%3);
  pos[i*3]=Math.cos(a)*r;
  pos[i*3+1]=(i%2?.5:-.5)*.018+(i%3-1)*.006;
  pos[i*3+2]=Math.sin(a)*r;
  const [cr,cg,cb]=tones[i%4];
  col[i*3]=cr;col[i*3+1]=cg;col[i*3+2]=cb;
 }
 const pa=new T.Float32BufferAttribute(pos,3);pa.setUsage(T.DynamicDrawUsage);
 g.setAttribute('position',pa);
 g.setAttribute('color',new T.Float32BufferAttribute(col,3));
 g.setDrawRange(0,count);
 g.computeBoundingBox();g.computeBoundingSphere();
 g.userData.frontierFx={kind:'spark',count,own:true};
 return g;
}
// frontierSparkMaterial(color,size) -> 每个实例独立的 PointsMaterial（fx 循环 467 行会 material.dispose()）。
// 替换 render.mjs:294/300 的 new T.PointsMaterial({...})；可改 opacity / size / color / blending。
export function frontierSparkMaterial(color=0xa8e3ef,size=.11){
 return new T.PointsMaterial({color,size,transparent:true,opacity:1,depthWrite:false,
  vertexColors:true,sizeAttenuation:true,blending:T.AdditiveBlending});
}

// ---------------- 5. 泡泡弹 / 泡泡碎裂 ----------------
// frontierBubbleGeometry() -> BufferGeometry，归一化半径 1（长生命周期共享缓存单例）。
// 替换 render.mjs:203 的 new T.SphereGeometry(1,14,10)；bubbles 的 setMatrixAt(makeScale(rad*wob,...))
// 与 bubbleBurst 的 m.scale.setScalar(size) 语义不变。
// 造型：轻扰动二十面棱面壳（切角晶体泡）+ 三正交八边扫描环箍 + 六枚轴向菱形识别块。
export function frontierBubbleGeometry(){
 return shared('bubble',()=>{
  const B=base();
  const shell=new T.IcosahedronGeometry(1,1),p=shell.attributes.position;
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i),s=1+.055*Math.sin(x*6+y*4+z*5);
   p.setXYZ(i,x*s,y*s,z*s);
  }
  shell.computeVertexNormals();
  const hoop=B.torus(.97,.022,3,12);
  const parts=[
   [shell,0,0,0,.93,.93,.93],
   [hoop,0,0,0,1,1,1],
   [hoop,0,0,0,1,1,1,-Math.PI/2],
   [hoop,0,0,0,1,1,1,0,0,Math.PI/2]
  ];
  for(const s of [-1,1])for(const v of [[1,0,0],[0,1,0],[0,0,1]])
   parts.push([B.octa,v[0]*s*.90,v[1]*s*.90,v[2]*s*.90,.08,.08,.08]);
  return bake(parts);
 });
}
// frontierBubbleMaterial() -> 每个实例独立的 MeshBasicMaterial（pops 循环 464 行 p.mat.dispose() 安全）。
// 替换 render.mjs:205 的 MeshStandardMaterial 与 329 的 MeshBasicMaterial；
// transparent / opacity / side / depthWrite 语义兼容：bubbles 用 .30、bubbleBurst 需显式设 .92。
export function frontierBubbleMaterial(){
 return new T.MeshBasicMaterial({color:0xdff7ff,transparent:true,opacity:.30,
  depthWrite:false,side:T.FrontSide,blending:T.AdditiveBlending});
}

// ---------------- 6. 第三人称挥刀弧 ----------------
// frontierSwingArc() -> BufferGeometry（长生命周期共享缓存单例）。
// 替换 render.mjs:53 的 swingArcGeo（RingGeometry(.52,.98,20,1,0,PI*.98) + rotateX(-PI/2)）与 107 行的使用。
// 朝向/尺寸语义不变：躺 XZ 平面、半径 .52~.98、角度 0~PI*.98；
// 424 行的 arc.material.opacity / arc.rotation.y / arc.scale.setScalar() 语义不变。
// 造型：六段切角扫描弧带 + 内外发光细弧 + 沿弧刻度条 + 两端菱形识别块。
export function frontierSwingArc(){
 return shared('swingArc',()=>{
  const B=base(),span=Math.PI*.98,seg=6,parts=[];
  for(let j=0;j<seg;j++){
   const a0=j*span/seg+.012,a1=(j+1)*span/seg-.012;
   parts.push([B.arc(.62,.94,4,a0,a1-a0),0,0,0,1,1,1,-Math.PI/2]);
  }
  parts.push([B.arc(.94,.98,24,0,span),0,0,0,1,1,1,-Math.PI/2]);
  parts.push([B.arc(.52,.55,24,0,span),0,0,0,1,1,1,-Math.PI/2]);
  for(let j=0;j<=8;j++){
   const a=j*span/8,[x,y,z]=Q(a,.75);
   parts.push([B.box,x,y,z,.045,.012,.16,0,RY(a),0]);
  }
  for(const a of [0,span]){
   const [x,y,z]=Q(a,.90);
   parts.push([B.octa,x,y,z,.08,.02,.08,0,RY(a),0]);
  }
  return bake(parts);
 });
}

// ---------------- 7. 角色状态指示环 ----------------
// frontierIndicatorRing() -> BufferGeometry，归一化半径 1，躺 XZ 平面（RingGeometry(.88,1,28)+rotateX(-PI/2) 语义）。
// 替换 render.mjs:118 的 ringGeo 用途；indicator.scale.setScalar(boss?1.5:.77)、position.y=.035、
// 410/430 行 material.opacity 语义不变。几何不进 own[]（只有材质进），故为共享。
// 造型：主环 + 内扫描环 + 八向切角块/菱形识别块 + 八道扫描刻度。
export function frontierIndicatorRing(){
 return shared('indicatorRing',()=>{
  const B=base(),parts=[
   [B.ring(.88,1,28),0,0,0,1,1,1,-Math.PI/2],
   [B.ring(.70,.725,24),0,0,0,1,1,1,-Math.PI/2]
  ];
  for(let j=0;j<8;j++){
   const a=j*Math.PI/4,[x,y,z]=Q(a,.94);
   parts.push([B.box,x,y,z,.10,.012,.10,0,RY(a),0]);
   const [x2,y2,z2]=Q(a,.79);
   parts.push([B.octa,x2,y2,z2,.05,.012,.05,0,RY(a),0]);
   const a2=j*Math.PI/4+Math.PI/8,[x3,y3,z3]=Q(a2,.88);
   parts.push([B.box,x3,y3,z3,.016,.010,.06,0,RY(a2),0]);
  }
  return bake(parts);
 });
}

// ---------------- 8. 队友头顶标记 ----------------
// frontierMarkerGeometry(team='blue') -> 每个 actor 独立的 BufferGeometry（进 own[]，remove() 282 行 dispose）。
// 替换 render.mjs:119 的自绘三角/菱形 BufferGeometry 整段；尺寸与朝向语义对齐：
//   red 保留 (0,.22)/(-.17,-.11)/(.17,-.11) 三角轮廓，blue 保留 (0,.20)/(-.15,0)/(0,-.20)/(.15,0) 菱形轮廓，
//   z=0 的 XY 面片（429 行 marker.rotation.y 朝向相机、MeshBasicMaterial side:DoubleSide 不变）。
// 造型：切角主轮廓 + 中央十字发光条 + 四角切角刻度 + 内嵌菱形识别块，全部合批成单一几何。
export function frontierMarkerGeometry(team='blue'){
 const B=base(),red=team==='red',parts=[];
 const tri=(vs)=>parts.push([triGeo(vs),0,0,0,1,1,1]);
 if(red){
  tri([[0,.22,0],[-.17,-.11,0],[.17,-.11,0]]);
 }else{
  tri([[0,.20,0],[-.15,0,0],[0,-.20,0]]);
  tri([[0,.20,0],[0,-.20,0],[.15,0,0]]);
 }
 // 中央十字发光条（几何条，材质单色下形成轮廓层次）
 parts.push([B.box,0,0,.002,.26,.018,.006]);
 parts.push([B.box,0,0,.002,.018,.30,.006]);
 // 四角切角刻度
 for(const [x,y] of [[-.20,.17],[.20,.17],[-.20,-.17],[.20,-.17]])
  parts.push([B.box,x,y,.002,.05,.012,.006]);
 // 内嵌菱形识别块
 tri([[0,.075,.003],[-.055,0,.003],[0,-.075,.003]]);
 tri([[0,.075,.003],[0,-.075,.003],[.055,0,.003]]);
 return bake(parts);
}

// ---------------- 9. 弹道线 / beam-impact 短线材质 ----------------
// frontierTrailMaterial(color) -> 每个实例独立的 LineBasicMaterial（fx 循环 467 行 dispose 安全）。
// 替换 render.mjs:195 arcLineMat、201 bulletTrails 的 LineBasicMaterial、292 beam/impact 短线的材质。
// 可改 opacity / color（drawArc 482 行 arcLineMat.color.setHex(col) 语义不变）；
// 加色混合让细线读成发光条，不改变 geometry 的 setDrawRange / setXYZ 语义。
export function frontierTrailMaterial(color=0xffc08a){
 return new T.LineBasicMaterial({color,transparent:true,opacity:1,depthWrite:false,
  blending:T.AdditiveBlending});
}

// ---------------- 10. 共享缓存释放 ----------------
// disposeFrontierFx() -> number，释放并清空 6 个长生命周期共享几何缓存，返回释放数量。
// 只在 View 整体销毁 / 热重载时调用；禁止挂在 setWorld / fx / pops / casings / clearScene 循环。
// 清空后再次调用任一共享工厂会重建缓存（实例自有工厂不受影响）。
export function disposeFrontierFx(){
 let n=0;
 for(const g of CACHE.values()){g.dispose();n++;}
 CACHE.clear();
 return n;
}
