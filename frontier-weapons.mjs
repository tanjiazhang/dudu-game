// 原创科幻 frontier 武器资产：三把武器的第一人称与第三人称模型。
// 只依赖 three 与 three/addons，可在 Node 中直接 import()（无需 DOM/WebGL）。
// 语言对齐 characters.mjs：八边倒角 panel + sphere 圆角装甲、分层壳体、深色关节、
// 队伍色 trim、菱形胸灯与目镜发光条；发光件用独立 emissive 材质。
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// ---------------------------------------------------------------- 调色板
const C=Object.freeze({
 shell:0xd3dbe4,shellDim:0x9fb0bd,shellDark:0x384453,frame:0x3f4d5b,
 joint:0x18212d,grip:0x19212d,gripHi:0x2b3947,
 metal:0x7d93a2,metalDark:0x56697a,trim:0x4f8ba6,trimHi:0x86b6cc,mint:0x97e4d2
});
const GLOW=Object.freeze({accent:0x82dbff,edge:0x8ce6e8,amber:0xffc477});
const ROLES=Object.freeze(['frame','grip','barrel','edge','accent','hands']);
// 五个合批通道：两个顶点色壳体/金属通道 + 三个独立发光材质通道。
const CHANNELS=Object.freeze(['frame','barrel','accent','edge','amber']);
const ROLE_OF=Object.freeze({frame:'frame',barrel:'barrel',accent:'accent',edge:'edge',amber:'grip'});
const MUZZLES=[[0,.10,-.34],[0,.02,-.85],[0,.05,-.97]];

// ---------------------------------------------------------------- 基础几何
const makePanel=()=>{
 const p=new T.Shape();
 p.moveTo(-.37,-.5);p.lineTo(.37,-.5);p.lineTo(.5,-.28);p.lineTo(.5,.30);p.lineTo(.32,.5);
 p.lineTo(-.32,.5);p.lineTo(-.5,.30);p.lineTo(-.5,-.28);p.closePath();
 const g=new T.ExtrudeGeometry(p,{depth:.68,bevelThickness:.07,bevelSize:.055,bevelSegments:1,steps:1,curveSegments:1});
 g.center();g.computeBoundingBox();const s=g.boundingBox.getSize(new T.Vector3());
 return g.scale(1/s.x,1/s.y,1/s.z);
};
// 断齿短刃的刃形：带折断缺口与锯齿，挤出后旋转为沿 -Z 的薄刃，并归一化到单位盒。
const makeBlade=()=>{
 const s=new T.Shape();
 s.moveTo(-.50,0);s.lineTo(.50,0);s.lineTo(.50,.68);s.lineTo(.38,.88);s.lineTo(.16,1.0);
 s.lineTo(.02,.90);s.lineTo(-.06,.98);s.lineTo(-.16,.82);s.lineTo(-.28,.86);s.lineTo(-.42,.66);
 s.lineTo(-.36,.58);s.lineTo(-.50,.52);s.lineTo(-.38,.44);s.lineTo(-.50,.36);
 s.lineTo(-.40,.28);s.lineTo(-.50,.20);s.closePath();
 const g=new T.ExtrudeGeometry(s,{depth:.14,bevelThickness:.03,bevelSize:.02,bevelSegments:1,steps:1,curveSegments:1});
 g.rotateX(-Math.PI/2);g.center();g.computeBoundingBox();
 const d=g.boundingBox.getSize(new T.Vector3());return g.scale(1/d.x,1/d.y,1/d.z);
};
const normalize=g=>{g.center();g.computeBoundingBox();const s=g.boundingBox.getSize(new T.Vector3());return g.scale(1/(s.x||1),1/(s.y||1),1/(s.z||1));};
const box=new T.BoxGeometry(1,1,1);
const G=Object.freeze({
 box,panel:makePanel(),blade:makeBlade(),
 sphere:new T.SphereGeometry(.5,12,8),diamond:new T.OctahedronGeometry(.5),
 cyl:new T.CylinderGeometry(.5,.5,1,12),cylZ:new T.CylinderGeometry(.5,.5,1,12).rotateX(Math.PI/2),
 hex:new T.CylinderGeometry(.5,.5,1,6),hexZ:new T.CylinderGeometry(.5,.5,1,6).rotateX(Math.PI/2),
 taperZ:new T.CylinderGeometry(.36,.5,1,12).rotateX(Math.PI/2),
 tubeZ:new T.CylinderGeometry(.5,.5,1,16,1,true).rotateX(Math.PI/2),
 cone:new T.ConeGeometry(.5,1,4),coneZ:new T.ConeGeometry(.5,1,4).rotateX(-Math.PI/2),
 torus:new T.TorusGeometry(.42,.10,6,16)
});

// ---------------------------------------------------------------- 合批工具
const _m=new T.Matrix4(),_v=new T.Vector3(),_q=new T.Quaternion(),_e=new T.Euler(),_s=new T.Vector3();
function emit(parts,ch,geo,color,x,y,z,w,h,d,rx=0,ry=0,rz=0){
 const list=parts[ch]??(parts[ch]=[]);
 const g=geo.index?geo.toNonIndexed():geo.clone();
 _m.compose(_v.set(x,y,z),_q.setFromEuler(_e.set(rx,ry,rz)),_s.set(w,h,d));
 g.applyMatrix4(_m);
 if(ch==='frame'||ch==='barrel'){
  const c=new T.Color(color||C.frame),n=g.attributes.position.count,a=new Float32Array(n*3);
  for(let i=0;i<n;i++){a[i*3]=c.r;a[i*3+1]=c.g;a[i*3+2]=c.b;}
  g.setAttribute('color',new T.BufferAttribute(a,3));
 }
 list.push(g);
}
function builder(){
 const parts={};
 const P=(ch,geo,c,x,y,z,w,h,d,rx=0,ry=0,rz=0)=>emit(parts,ch,geo,c,x,y,z,w,h,d,rx,ry,rz);
 const F=(geo,c,x,y,z,w,h,d,rx=0,ry=0,rz=0)=>P('frame',geo,c,x,y,z,w,h,d,rx,ry,rz);
 const M=(geo,c,x,y,z,w,h,d,rx=0,ry=0,rz=0)=>P('barrel',geo,c,x,y,z,w,h,d,rx,ry,rz);
 const A=(geo,x,y,z,w,h,d,rx=0,ry=0,rz=0)=>P('accent',geo,0,x,y,z,w,h,d,rx,ry,rz);
 const E=(geo,x,y,z,w,h,d,rx=0,ry=0,rz=0)=>P('edge',geo,0,x,y,z,w,h,d,rx,ry,rz);
 const W=(geo,x,y,z,w,h,d,rx=0,ry=0,rz=0)=>P('amber',geo,0,x,y,z,w,h,d,rx,ry,rz);
 return {parts,P,F,M,A,E,W};
}
const live=new Set();
function createKit(){
 const mat={
  frame:new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.55,metalness:.34}),
  // 深灰镜筒/圆柱在暗光下读不出结构：给 barrel 顶点色通道一层微弱冷色自发光托底。
  barrel:new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.48,metalness:.48,
   emissive:0x324a5c,emissiveIntensity:.34}),
  accent:new T.MeshStandardMaterial({color:GLOW.accent,emissive:GLOW.accent,emissiveIntensity:1.10,roughness:.35}),
  edge:new T.MeshStandardMaterial({color:GLOW.edge,emissive:GLOW.edge,emissiveIntensity:.86,roughness:.41}),
  amber:new T.MeshStandardMaterial({color:GLOW.amber,emissive:GLOW.amber,emissiveIntensity:.94,roughness:.43}),
  hands:new T.MeshStandardMaterial({color:C.grip,roughness:.84,metalness:.05})
 };
 const kit={mat,geos:new Set(),surface:Object.fromEntries(Object.entries(mat).map(([k,m])=>[k,{emissiveIntensity:m.emissiveIntensity??0,roughness:m.roughness,metalness:m.metalness}]))};
 live.add(kit);
 return kit;
}
function finish(parts,kit,g){
 for(const ch of CHANNELS){
  const list=parts[ch];if(!list?.length)continue;
  const geo=list.length===1?list[0]:mergeGeometries(list);
  if(!geo)throw new Error(`frontier-weapons: 无法合批 ${ch}`);
  if(list.length>1)for(const p of list)p.dispose();
  geo.computeBoundingSphere();
  const o=new T.Mesh(geo,kit.mat[ch]);o.name=`frontier-${ch}`;
  Object.assign(o.userData,{wpnRole:ROLE_OF[ch],wpnOwn:true,wpnKind:true,
   frontierGeometry:geo,frontierMaterial:kit.mat[ch],frontierSurface:kit.surface[ch],frontierParts:list.length,frontierChannel:ch});
  g.add(o);kit.geos.add(geo);
 }
}
function disposeKit(kit){
 let n=0;for(const geo of kit.geos){geo.dispose();n++;}kit.geos.clear();
 for(const m of Object.values(kit.mat)){m.dispose();n++;}
 live.delete(kit);return n;
}
const attachDispose=(o,kit)=>{Object.defineProperty(o,'dispose',{value:()=>disposeKit(kit),configurable:true});return o;};

// ---------------------------------------------------------------- 第一人称：哨兵手枪
function pistolFP(b){
 const {F,M,A,E,W}=b;
 // 机匣主体与分层装甲板
 F(G.box,C.frame,0,0,-.115,.17,.19,.41);
 F(G.panel,C.shell,0,.078,-.12,.162,.065,.38);
 F(G.panel,C.shellDark,0,-.075,-.12,.150,.055,.34);
 F(G.panel,C.shellDark,0,.005,-.305,.155,.16,.055,-.16);
 F(G.panel,C.shellDark,0,.005,.085,.155,.16,.050,.18);
 F(G.box,C.joint,0,.112,-.12,.115,.022,.36);
 for(let k=0;k<9;k++)M(G.box,C.metal,0,.128,-.28+k*.040,.100,.014,.014);
 for(const s of [-1,1]){
  F(G.panel,C.frame,s*.084,-.005,-.12,.300,.125,.022,0,Math.PI/2,0);
  F(G.panel,C.shell,s*.092,.028,-.18,.220,.055,.012,0,Math.PI/2,0);
  F(G.box,C.joint,s*.090,.012,-.10,.006,.018,.140);
  for(let k=0;k<5;k++)F(G.box,C.joint,s*.095,.078,-.05-k*.052,.004,.026,.020);
  for(let k=0;k<3;k++)M(G.hex,C.metalDark,s*.098,-.045,-.06-k*.100,.014,.014,.008,0,0,Math.PI/2);
  A(G.box,s*.101,.048,-.14,.004,.020,.230);
  A(G.box,s*.101,.012,-.14,.004,.008,.160);
  F(G.box,C.trim,s*.093,-.052,-.24,.005,.020,.070);
 }
 E(G.box,0,.138,-.12,.030,.006,.260);
 // 机械瞄具与紧凑光学瞄具
 for(const s of [-1,1])F(G.panel,C.frame,s*.050,.155,.045,.022,.060,.045);
 M(G.box,C.metal,0,.168,-.29,.020,.050,.022);A(G.box,0,.186,-.29,.010,.014,.010);
 F(G.panel,C.frame,0,.168,-.055,.095,.075,.115);
 F(G.box,C.joint,0,.168,-.112,.062,.050,.012);
 A(G.cylZ,0,.168,-.119,.056,.056,.006);
 E(G.torus,0,.168,-.119,.060,.060,.012);
 for(const s of [-1,1])F(G.box,C.shell,s*.050,.185,-.055,.014,.050,.110);
 F(G.box,C.shell,0,.205,-.055,.100,.012,.110);
 W(G.box,.052,.168,-.020,.006,.012,.014);
 // 枪管、消焰器、散热槽
 M(G.cylZ,C.metal,0,.025,-.355,.062,.062,.130);
 M(G.cylZ,C.metalDark,0,.025,-.405,.048,.048,.045);
 M(G.hexZ,C.metal,0,.025,-.422,.082,.082,.042);
 E(G.torus,0,.025,-.442,.072,.072,.020);
 F(G.box,C.joint,0,.025,-.443,.040,.040,.008);
 for(let k=0;k<4;k++)F(G.box,C.joint,0,.058,-.34-k*.025,.024,.010,.012);
 for(let k=0;k<5;k++)M(G.hexZ,C.metalDark,0,.025,-.30-k*.024,.072,.072,.010);
 // 握把、护手、扳机
 F(G.panel,C.grip,0,-.150,.045,.130,.260,.160,-.18);
 F(G.panel,C.gripHi,0,-.150,-.038,.120,.210,.028,-.18);
 for(const s of [-1,1]){
  F(G.panel,C.frame,s*.070,-.150,.045,.120,.180,.012,0,Math.PI/2,0);
  for(let k=0;k<5;k++)F(G.box,C.joint,s*.078,-.075-k*.037,.045,.005,.014,.090);
  A(G.box,s*.079,-.165,.045,.006,.100,.030);
 }
 F(G.torus,C.frame,0,-.055,-.055,.105,.105,.022,0,Math.PI/2,0);
 M(G.box,C.metalDark,0,-.045,-.055,.014,.050,.018,.30);
 // 能量匣、释放钮、弹药指示与识别灯
 F(G.box,C.frame,0,-.235,.075,.110,.070,.120,-.18);
 M(G.hex,C.metal,.082,-.055,.005,.026,.026,.014,0,0,Math.PI/2);
 W(G.cyl,.086,-.055,.005,.018,.006,.018,0,0,Math.PI/2);
 F(G.box,C.mint,-.093,-.012,-.21,.004,.018,.055);
 for(let k=0;k<5;k++)A(G.box,-.096,-.012,-.240+k*.018,.004,.012,.010);
 A(G.diamond,0,.010,.105,.055,.045,.016);
 for(const s of [-1,1])A(G.diamond,s*.075,-.005,.105,.020,.020,.010);
}

// ---------------------------------------------------------------- 第一人称：长夜狙击
function sniperFP(b){
 const {F,M,A,E,W}=b;
 // 机匣与分层壳体
 F(G.box,C.frame,0,0,-.23,.165,.180,.82);
 F(G.panel,C.shell,0,.082,-.25,.155,.060,.70);
 F(G.panel,C.shellDark,0,-.080,-.25,.150,.050,.66);
 F(G.panel,C.shellDark,0,0,-.655,.155,.175,.060,-.16);
 F(G.panel,C.shellDark,0,0,.175,.155,.175,.060,.14);
 F(G.box,C.joint,0,.108,-.25,.105,.020,.74);
 for(let k=0;k<16;k++)M(G.box,C.metal,0,.124,-.59+k*.044,.095,.012,.013);
 for(const s of [-1,1]){
  F(G.panel,C.frame,s*.082,-.005,-.25,.640,.130,.020,0,Math.PI/2,0);
  F(G.panel,C.shell,s*.090,.040,-.30,.420,.045,.010,0,Math.PI/2,0);
  F(G.box,C.joint,s*.092,-.020,-.25,.004,.020,.520);
  A(G.box,s*.094,.055,-.26,.004,.010,.400);
  for(let k=0;k<7;k++)F(G.box,C.joint,s*.096,.075,-.42+k*.055,.004,.024,.018);
  for(let k=0;k<4;k++)M(G.hex,C.metalDark,s*.096,-.052,-.10-k*.140,.014,.014,.008,0,0,Math.PI/2);
 }
 // 枪管、开槽隔热罩、消焰器
 M(G.cylZ,C.metal,0,.025,-.735,.058,.058,.420);
 M(G.cylZ,C.metalDark,0,.025,-.840,.070,.070,.140);
 for(let k=0;k<7;k++)M(G.hexZ,C.metal,0,.025,-.60-k*.042,.078,.078,.014);
 for(let k=0;k<5;k++)F(G.box,C.joint,0,.062,-.66-k*.042,.022,.012,.020);
 M(G.hexZ,C.metal,0,.025,-.935,.086,.086,.075);
 E(G.torus,0,.025,-.972,.076,.076,.022);
 F(G.box,C.joint,0,.025,-.974,.038,.038,.010);
 for(const s of [-1,1])for(let k=0;k<3;k++)F(G.box,C.joint,s*.044,.025,-.90-k*.022,.012,.020,.012);
 F(G.panel,C.frame,0,.158,-.585,.050,.075,.100);E(G.box,0,.196,-.585,.018,.016,.018);
 // 镜筒、镜片、调节旋钮与镜座：亮色金属边环 / 镜身刻线 / 边缘发光条，避免暗光下读成纯黑圆柱
 M(G.tubeZ,C.metalDark,0,.255,-.23,.115,.115,.400);
 M(G.taperZ,C.metal,0,.255,-.465,.148,.148,.100);
 M(G.cylZ,C.metalDark,0,.255,-.030,.128,.128,.075);
 A(G.cylZ,0,.255,-.516,.124,.124,.006);
 E(G.torus,0,.255,-.516,.150,.150,.016);
 E(G.torus,0,.255,.010,.100,.100,.012);
 A(G.diamond,0,.255,.012,.042,.042,.006);
 // 目镜 / 物镜端亮环 + 中央分段环
 F(G.torus,C.shell,0,.255,-.012,.148,.148,.030);
 E(G.torus,0,.255,-.012,.152,.152,.012);
 F(G.torus,C.shellDim,0,.255,-.467,.176,.176,.030);
 for(const z of [-.40,-.23])M(G.torus,C.shellDim,0,.255,z,.136,.136,.026);
 for(const z of [-.34,-.12]){M(G.torus,C.shell,0,.255,z,.135,.135,.028);F(G.box,C.frame,0,.175,z,.075,.130,.050);}
 // 筒身与物镜罩的六向刻线：细亮线勾出圆柱体积
 for(let k=0;k<6;k++){
  const a=k*Math.PI/3,r=.059,x=Math.sin(a)*r,y=.255+Math.cos(a)*r,rz=Math.PI/2-a;
  F(G.box,C.shellDim,x,y,-.23,.006,.010,.290,0,0,rz);
  F(G.box,C.shell,Math.sin(a)*.073,.255+Math.cos(a)*.073,-.465,.006,.010,.070,0,0,rz);
 }
 // 两条沿筒身的青色边缘发光条
 for(const a of [-Math.PI/4,Math.PI/4])E(G.box,Math.sin(a)*.061,.255+Math.cos(a)*.061,-.23,.006,.012,.260,0,0,Math.PI/2-a);
 F(G.panel,C.frame,0,.175,-.23,.090,.100,.300);
 // 镜座分件：亮色侧梁 + 侧梁识别灯
 for(const s of [-1,1]){F(G.panel,C.shellDim,s*.052,.175,-.23,.016,.080,.270);A(G.box,s*.062,.175,-.23,.004,.010,.190);}
 M(G.cyl,C.metal,0,.335,-.23,.055,.060,.055);
 for(let k=0;k<8;k++){const a=k*Math.PI/4;F(G.box,C.joint,Math.sin(a)*.030,.335,-.23+Math.cos(a)*.030,.008,.062,.008,0,a,0);}
 W(G.cyl,0,.368,-.23,.030,.010,.030);
 M(G.cyl,C.metal,.092,.255,-.23,.048,.048,.048,0,0,Math.PI/2);
 W(G.cyl,.120,.255,-.23,.024,.006,.024,0,0,Math.PI/2);
 F(G.box,C.frame,-.085,.255,-.10,.020,.020,.060,0,0,.40);
 M(G.sphere,C.metal,-.100,.275,-.08,.026,.026,.026);
 // 枪托、贴腮板、镂空与导轨
 F(G.panel,C.frame,0,.035,.34,.185,.215,.340);
 F(G.panel,C.shell,0,.145,.32,.145,.055,.240);
 F(G.panel,C.shellDark,0,.030,.505,.195,.215,.030);
 for(const s of [-1,1]){F(G.panel,C.frame,s*.094,.025,.34,.240,.130,.012,0,Math.PI/2,0);F(G.box,C.joint,s*.098,.010,.31,.006,.070,.160);}
 F(G.box,C.joint,0,.035,.30,.100,.085,.140);
 M(G.box,C.metal,0,-.085,.30,.045,.045,.280);
 // 握把、扳机护圈、能量匣
 F(G.panel,C.grip,0,-.155,.06,.130,.270,.150,-.22);
 for(const s of [-1,1]){F(G.panel,C.frame,s*.070,-.155,.06,.120,.190,.012,0,Math.PI/2,0);for(let k=0;k<6;k++)F(G.box,C.joint,s*.078,-.07-k*.034,.06,.005,.012,.085);}
 F(G.torus,C.frame,0,-.055,-.055,.105,.105,.022,0,Math.PI/2,0);
 M(G.box,C.metalDark,0,-.045,-.055,.014,.050,.018,.30);
 F(G.panel,C.frame,0,-.115,-.19,.105,.200,.130,-.10);
 for(const s of [-1,1])A(G.box,s*.056,-.12,-.19,.004,.110,.075);
 M(G.cyl,C.metal,.085,-.045,-.10,.024,.024,.014,0,0,Math.PI/2);
 W(G.cyl,.094,-.045,-.10,.016,.006,.016,0,0,Math.PI/2);
 // 弹药指示、警示琥珀、识别条与两脚架
 F(G.box,C.mint,-.095,.015,-.40,.004,.020,.080);
 for(let k=0;k<5;k++)W(G.box,-.098,.015,-.43+k*.018,.004,.012,.010);
 A(G.diamond,0,.020,.19,.050,.040,.014);
 for(const s of [-1,1]){
  M(G.cyl,C.metalDark,s*.088,-.190,-.64,.016,.200,.016,0,0,s*.28);
  F(G.box,C.joint,s*.105,-.290,-.64,.040,.014,.050);
 }
}

// ---------------------------------------------------------------- 第一人称：断齿短刃
function bladeFP(b){
 const {F,M,A,E,W}=b;
 // 握柄缠纹、尾锤与挂绳环
 F(G.panel,C.grip,0,-.03,.06,.135,.175,.300);
 F(G.panel,C.frame,0,-.03,.20,.120,.150,.045);
 for(let k=0;k<8;k++)F(G.torus,C.gripHi,0,-.03,-.06+k*.034,.155,.195,.020,0,0,.30);
 F(G.diamond,C.frame,0,-.03,.225,.120,.120,.050);
 A(G.torus,0,-.03,.255,.060,.060,.016);
 // 护手与启动钮
 F(G.panel,C.frame,0,.02,-.21,.230,.085,.085);
 for(const s of [-1,1]){F(G.panel,C.shell,s*.105,.04,-.21,.050,.055,.070,0,0,s*.32);M(G.cylZ,C.metal,s*.115,.04,-.21,.035,.035,.050);}
 E(G.box,0,.068,-.21,.140,.010,.040);
 A(G.diamond,0,.068,-.21,.030,.014,.030);
 W(G.cyl,.085,-.01,-.155,.022,.008,.022,0,0,Math.PI/2);
 // 刃面、中脊、血槽与能量刃
 M(G.blade,C.metal,0,.032,-.52,.125,.075,.620);
 M(G.box,C.shell,0,.032,-.52,.045,.048,.560);
 F(G.box,C.joint,0,.073,-.52,.030,.006,.480);
 E(G.box,0,.079,-.52,.020,.007,.500);
 for(const s of [-1,1]){
  M(G.box,C.shell,s*.058,.032,-.52,.012,.028,.600);
  E(G.box,s*.064,.032,-.52,.006,.012,.580);
  F(G.box,C.mint,s*.062,.055,-.52,.006,.006,.400);
 }
 // 断齿、切角与刃尖
 for(let k=0;k<4;k++)M(G.cone,C.metal,-.045,.078,-.34-k*.130,.035,.050,.045,0,0,.40);
 F(G.box,C.joint,-.040,.075,-.62,.030,.008,.050);
 M(G.coneZ,C.shell,0,.04,-.855,.075,.075,.110);
 E(G.diamond,0,.04,-.88,.045,.045,.045);
 // 发光识别条与充能指示
 A(G.box,.070,-.03,.06,.006,.090,.180);
 A(G.box,-.070,-.03,.06,.006,.090,.180);
 F(G.box,C.mint,-.072,-.03,.06,.004,.012,.100);
}
const FP=[pistolFP,sniperFP,bladeFP];

// ---------------------------------------------------------------- 第三人称：与 actorWeapons 同量级
function pistolTP(b){
 const {F,M,A,E,W}=b;
 F(G.box,C.frame,0,.03,-.13,.115,.130,.340);
 F(G.panel,C.shell,0,.095,-.12,.112,.042,.300);
 F(G.panel,C.shellDark,0,-.028,-.13,.105,.040,.300);
 F(G.box,C.joint,0,.133,-.13,.075,.014,.290);
 for(let k=0;k<6;k++)M(G.box,C.metal,0,.145,-.26+k*.045,.070,.010,.010);
 for(const s of [-1,1]){
  F(G.panel,C.frame,s*.058,.02,-.13,.220,.085,.014,0,Math.PI/2,0);
  F(G.panel,C.shell,s*.064,.06,-.17,.150,.032,.008,0,Math.PI/2,0);
  for(let k=0;k<3;k++)F(G.box,C.joint,s*.066,.09,-.08-k*.045,.004,.018,.014);
  A(G.box,s*.066,.035,-.13,.003,.008,.150);
  M(G.hex,C.metalDark,s*.068,-.005,-.05,.010,.010,.006,0,0,Math.PI/2);
 }
 F(G.panel,C.shellDark,0,.03,-.295,.112,.125,.035,-.15);
 F(G.panel,C.shellDark,0,.03,.035,.112,.125,.035,.15);
 M(G.cylZ,C.metal,0,.10,-.300,.052,.052,.080);
 M(G.hexZ,C.metal,0,.10,-.330,.068,.068,.030);
 E(G.torus,0,.10,-.345,.058,.058,.014);
 F(G.box,C.joint,0,.10,-.347,.030,.030,.006);
 for(let k=0;k<3;k++)M(G.hexZ,C.metalDark,0,.10,-.25-k*.022,.060,.060,.008);
 F(G.panel,C.grip,0,-.075,.03,.095,.190,.115,-.18);
 for(const s of [-1,1]){F(G.panel,C.frame,s*.050,-.075,.03,.085,.130,.008,0,Math.PI/2,0);A(G.box,s*.052,-.09,.03,.003,.055,.010);}
 F(G.torus,C.frame,0,-.005,-.045,.070,.070,.016,0,Math.PI/2,0);
 M(G.hex,C.metal,.061,-.03,-.01,.018,.018,.010,0,0,Math.PI/2);
 W(G.cyl,.066,-.03,-.01,.012,.005,.012,0,0,Math.PI/2);
 for(const s of [-1,1])F(G.panel,C.frame,s*.050,.155,.005,.016,.038,.030);
 M(G.box,C.metal,0,.165,-.275,.014,.035,.016);A(G.box,0,.180,-.275,.008,.010,.008);
 F(G.box,C.mint,-.068,.06,-.20,.003,.012,.040);
 for(let k=0;k<3;k++)A(G.box,-.070,.06,-.215+k*.015,.003,.008,.008);
 A(G.diamond,0,.03,.055,.032,.026,.010);
}
function sniperTP(b){
 const {F,M,A,E,W}=b;
 F(G.box,C.frame,0,.02,-.26,.100,.120,.620);
 F(G.panel,C.shell,0,.078,-.28,.095,.038,.520);
 F(G.panel,C.shellDark,0,-.035,-.28,.090,.036,.500);
 F(G.box,C.joint,0,.095,-.28,.068,.014,.540);
 for(let k=0;k<11;k++)M(G.box,C.metal,0,.108,-.52+k*.045,.062,.010,.010);
 for(const s of [-1,1]){
  F(G.panel,C.frame,s*.050,.01,-.28,.460,.085,.012,0,Math.PI/2,0);
  F(G.panel,C.shell,s*.056,.045,-.32,.300,.028,.008,0,Math.PI/2,0);
  for(let k=0;k<5;k++)F(G.box,C.joint,s*.058,.065,-.36+k*.055,.003,.018,.014);
  A(G.box,s*.058,.025,-.28,.003,.007,.300);
 }
 F(G.panel,C.shellDark,0,.02,-.565,.098,.115,.038,-.14);
 F(G.panel,C.shellDark,0,.02,.045,.098,.115,.038,.14);
 M(G.cylZ,C.metal,0,.02,-.675,.045,.045,.340);
 for(let k=0;k<6;k++)M(G.hexZ,C.metal,0,.02,-.56-k*.045,.056,.056,.010);
 M(G.hexZ,C.metal,0,.02,-.840,.064,.064,.050);
 E(G.torus,0,.02,-.858,.056,.056,.016);
 F(G.box,C.joint,0,.02,-.860,.028,.028,.006);
 for(const s of [-1,1])for(let k=0;k<2;k++)F(G.box,C.joint,s*.034,.02,-.80-k*.020,.008,.014,.010);
 // 镜筒、镜片与调节旋钮
 M(G.tubeZ,C.metalDark,0,.175,-.26,.080,.080,.300);
 M(G.taperZ,C.metal,0,.175,-.425,.105,.105,.070);
 M(G.cylZ,C.metalDark,0,.175,-.090,.092,.092,.050);
 A(G.cylZ,0,.175,-.462,.080,.080,.005);
 E(G.torus,0,.175,-.462,.108,.108,.012);
 E(G.cylZ,0,.175,-.062,.070,.070,.004);
 F(G.torus,C.shellDim,0,.175,-.062,.100,.100,.020);
 for(const z of [-.34,-.16]){M(G.torus,C.shell,0,.175,z,.095,.095,.020);F(G.box,C.frame,0,.125,z,.050,.090,.036);}
 for(let k=0;k<6;k++){
  const a=k*Math.PI/3,r=.041,rz=Math.PI/2-a;
  F(G.box,C.shellDim,Math.sin(a)*r,.175+Math.cos(a)*r,-.26,.005,.008,.220,0,0,rz);
 }
 for(const a of [-Math.PI/4,Math.PI/4])E(G.box,Math.sin(a)*.042,.175+Math.cos(a)*.042,-.26,.005,.009,.200,0,0,Math.PI/2-a);
 M(G.cyl,C.metal,0,.235,-.26,.038,.042,.038);W(G.cyl,0,.258,-.26,.020,.008,.020);
 M(G.cyl,C.metal,.070,.175,-.26,.034,.034,.034,0,0,Math.PI/2);
 // 枪托、握把与能量匣
 F(G.panel,C.frame,0,.03,.24,.120,.170,.280);
 F(G.panel,C.shell,0,.115,.23,.100,.040,.190);
 F(G.panel,C.shellDark,0,.03,.375,.125,.170,.025);
 F(G.box,C.joint,0,.03,.22,.065,.060,.100);
 F(G.panel,C.grip,0,-.09,.02,.100,.200,.120,-.20);
 for(const s of [-1,1])F(G.panel,C.frame,s*.052,-.09,.02,.085,.140,.008,0,Math.PI/2,0);
 F(G.torus,C.frame,0,-.015,-.045,.072,.072,.016,0,Math.PI/2,0);
 F(G.panel,C.frame,0,-.075,-.17,.080,.150,.100,-.10);
 for(const s of [-1,1])A(G.box,s*.042,-.08,-.17,.003,.080,.055);
 W(G.cyl,.061,-.02,-.09,.014,.005,.014,0,0,Math.PI/2);
 F(G.box,C.mint,-.054,.055,-.40,.003,.014,.055);
 for(let k=0;k<3;k++)W(G.box,-.056,.055,-.42+k*.018,.003,.009,.008);
 A(G.diamond,0,.02,.065,.036,.028,.010);
 for(const s of [-1,1]){M(G.cyl,C.metalDark,s*.060,-.135,-.57,.012,.140,.012,0,0,s*.26);F(G.box,C.joint,s*.072,-.205,-.57,.028,.010,.034);}
}
function bladeTP(b){
 const {F,M,A,E,W}=b;
 F(G.panel,C.grip,0,0,.02,.085,.100,.260);
 for(let k=0;k<7;k++)F(G.torus,C.gripHi,0,0,-.09+k*.038,.105,.125,.014,0,0,.28);
 F(G.diamond,C.frame,0,0,.155,.085,.085,.040);
 F(G.panel,C.frame,0,.045,-.15,.220,.050,.070);
 for(const s of [-1,1]){F(G.panel,C.shell,s*.100,.055,-.15,.040,.040,.060,0,0,s*.30);M(G.cylZ,C.metal,s*.108,.055,-.15,.026,.026,.040);}
 E(G.box,0,.075,-.15,.080,.006,.024);
 W(G.cyl,.055,-.02,-.115,.016,.006,.016,0,0,Math.PI/2);
 M(G.blade,C.metal,0,.05,-.57,.155,.060,.780);
 M(G.box,C.shell,0,.05,-.57,.045,.040,.700);
 F(G.box,C.joint,0,.083,-.57,.024,.005,.600);
 E(G.box,0,.088,-.57,.012,.004,.560);
 for(const s of [-1,1]){
  M(G.box,C.shell,s*.072,.05,-.57,.010,.022,.740);
  E(G.box,s*.077,.05,-.57,.003,.007,.700);
  F(G.box,C.mint,s*.074,.068,-.57,.004,.005,.500);
 }
 for(let k=0;k<4;k++)M(G.cone,C.metal,-.050,.080,-.36-k*.160,.026,.038,.038,0,0,.40);
 M(G.coneZ,C.shell,0,.05,-.960,.070,.070,.090);
 E(G.diamond,0,.05,-.985,.026,.026,.026);
 A(G.box,.045,0,.02,.003,.045,.110);
 F(G.box,C.mint,-.045,0,.02,.003,.010,.080);
}
const TP=[pistolTP,sniperTP,bladeTP];

// ---------------------------------------------------------------- 对外契约
/**
 * 第一人称武器模型。尺寸/朝向/原点与 render.mjs 的 gunModel(i,style) 对齐：
 * -Z 为枪口方向，原点位于机匣，尺寸约 0.1-0.9 单位；刀自带 scale 1.16。
 * @param {number} i 武器编号 0/1/2
 * @returns {T.Group} 带 userData.classicHands=[right,left]、dispose() 的 Group
 */
export function frontierGunModel(i){
 const wid=Math.min(2,Math.max(0,Number.isFinite(i)?Math.trunc(i):0));
 const g=new T.Group();g.name=`frontier-gun-${wid}`;
 const kit=createKit(),b=builder();FP[wid](b);finish(b.parts,kit,g);
 // 经典体素手套占位（updateHands 会隐藏这两个 Mesh）
 const mk=(x,y,z,w,h,d)=>{
  const o=new T.Mesh(G.panel,kit.mat.hands);o.position.set(x,y,z);o.scale.set(w,h,d);
  Object.assign(o.userData,{wpnRole:'hands',wpnOwn:true,wpnKind:true});g.add(o);return o;
 };
 const right=mk(.105,-.23,.16,.19,.18,.28),left=mk(-.106,-.24,-.26,.20,.17,.29);
 g.userData.classicHands=[right,left];
 g.userData.frontierWeapon=wid;
 if(wid===2)g.scale.setScalar(1.16);
 return attachDispose(g,kit);
}

/**
 * 第三人称三把武器，尺寸/挂点与 render.mjs 的 actorWeapons(style) 对齐。
 * @returns {{root:T.Group,models:T.Group[],muzzles:number[][],flash:T.Mesh,dispose:Function}}
 */
export function frontierActorWeapons(){
 const root=new T.Group();root.name='frontier-actor-weapons';
 const kit=createKit(),models=[];
 for(let wid=0;wid<3;wid++){
  const g=new T.Group();g.name=`frontier-actor-${wid}`;const b=builder();TP[wid](b);finish(b.parts,kit,g);
  g.userData.frontierWeapon=wid;g.visible=false;root.add(g);models.push(g);
 }
 const flash=new T.Mesh(new T.OctahedronGeometry(.11,0),new T.MeshBasicMaterial({color:0xffe2a8,transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false}));
 flash.name='frontier-muzzle-flash';flash.visible=false;root.add(flash);
 kit.geos.add(flash.geometry);kit.mat.flash=flash.material;
 const result={root,models,muzzles:MUZZLES.map(v=>v.slice()),flash};
 return attachDispose(result,kit);
}

/** 供测试使用的部件角色名（与 applyWeaponStyle 的角色集合完全一致）。 */
export function frontierWeaponRoles(){return ROLES.slice();}

/** applyWeaponStyle 会替换带 wpnRole 的网格 geometry；调用本函数可恢复合批几何与自有材质参数。 */
export function restoreFrontierWeapons(root){
 let n=0;
 root?.traverse?.(o=>{
  if(!o.isMesh||!o.userData.frontierGeometry)return;
  if(o.geometry!==o.userData.frontierGeometry)o.geometry=o.userData.frontierGeometry;
  const m=o.userData.frontierMaterial,s=o.userData.frontierSurface;
  if(m&&o.material!==m)o.material=m;
  if(m&&s){m.emissiveIntensity=s.emissiveIntensity;m.roughness=s.roughness;m.metalness=s.metalness;}
  n++;
 });
 return n;
}

/** 释放所有由本模块创建的几何与材质（含尚未手动 dispose 的实例）。 */
export function disposeFrontierWeapons(){let n=0;for(const kit of [...live])n+=disposeKit(kit);return n;}
