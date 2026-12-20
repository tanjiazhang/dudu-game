import {buildCoverKit,COVER_KIT_PROTOTYPES} from './cover-kit.mjs';
// 蓝图几何构建器：第 2-50 关的空间结构全部由 blueprint 的 site/shape/main/houses/road 决定，第 1 关仍由 legacy 骨架生成。
// 纯函数 + ctx：只 import 纯函数掩体原型库，顶层无 DOM/window 依赖；id 分配与越层/越界裁剪由调用方完成。
// 约定：f*4 是第 f 层地面；带 tier 的掩体 h=H[tier]、y=f*4+H[tier]/2、不使用 base；
// 楼梯只 push 定义（16 级踏板与 .28 宽护栏由 world.mjs 统一生成），上层楼板按楼梯洞网格切分。
// 结构族：indoor 多层主楼（楼板洞/外墙/内隔墙/立柱/掩体/屋顶）、非 indoor 局部小房子（门洞/屋顶/二层楼板）、
// road 纵深夹道、square/arena 中央开阔区与周边环、通用照明标线与终端 pads。
const TIERS=['prone','crouch','stand'];
const COVER_KIND={prone:'sand',crouch:'crate',stand:'steel'};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const hash=s=>{let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
const rand=(seed,i)=>{let x=(seed^Math.imul(i+1,0x9e3779b1))>>>0;x=Math.imul(x^(x>>>16),0x85ebca6b);x=(x^(x>>>13))>>>0;return x/4294967296;};
const xzOf=v=>Array.isArray(v)?[v[0],v[1]]:(v&&typeof v==='object'?[v.x,v.z]:null);
const padOf=v=>Array.isArray(v)?(v.length>=3?{x:v[0],f:v[1],z:v[2]}:{x:v[0],f:0,z:v[1]}):(v&&typeof v==='object'?{x:v.x,f:v.f??v.floor??0,z:v.z}:null);
const uniq=a=>[...new Set(a)].sort((u,v)=>u-v);

export function buildBlueprint(bp,ctx){
 const {add,put,p,H,stairs,pads,parts,topo,index,cfg}=ctx;
 if(!bp||typeof bp!=='object')return;
 const {key='',site='outdoor',shape='rect',hx=24,hz=26}=bp;
 const L=clamp(Math.round(bp.levels??1),1,4),seed=hash(key||`stage-${index}`),R=i=>rand(seed,i);
 const F=f=>f*4,bx=hx-1,bz=hz-1;              // 边界中心；宽 .8 后外沿 hx-.6/hz-.6，留足裁剪余量
 const main=bp.main??{};
 let mw=Math.min(main.w??2*bx,2*bx-1),md=Math.min(main.d??2*bz,2*bz-1);
 let armX=Math.max(4,mw*.22),armZ=Math.max(4,md*.22);
 const roadW=bp.road?.w??(site==='road'?8:0);
 const houseBoxes=(Array.isArray(bp.houses)?bp.houses:[]).map((h,j)=>Array.isArray(h)
  ?{x:h[0],z:h[1],w:h[2],d:h[3],levels:h[4]??1,door:'s',j}
  :{x:h.x,z:h.z,w:h.w??h.width,d:h.d??h.depth,levels:h.levels??1,door:h.door??'s',j});

 // 保留点（spawn / exit / 终端）：实心掩体与隔墙需离同层保留点 >=1.2m
 const sp=xzOf(bp.spawn)??[topo?.spawn?.x??0,topo?.spawn?.z??0];
 const ex=xzOf(bp.exit)??[topo?.exit?.x??0,topo?.exit?.z??0];
 const spawnF=Math.round((topo?.spawn?.y??0)/4);
 const exitF=Array.isArray(bp.exit)?(bp.exit[2]??0):(bp.exit?.f??Math.round((topo?.exit?.y??0)/4));
 const padEntries=Array.isArray(bp.pads)?bp.pads.map((v,j)=>[String(j),v]):Object.entries(bp.pads??{});
 const padMap=new Map();
 for(const [label,v] of padEntries){const q=v==null?null:padOf(v);if(q&&Number.isFinite(q.x)&&Number.isFinite(q.z))padMap.set(label,q);}
 const reserved=[{x:sp[0],z:sp[1],f:spawnF},{x:ex[0],z:ex[1],f:exitF}];
 for(const q of padMap.values())reserved.push({x:q.x,z:q.z,f:q.f|0});
 // 上层撤离点/终端必须踩到楼板：把主楼轮廓扩到覆盖这些点（仍收在裁剪范围内），
 // 十字翼则按上层终端位置加宽两臂，保证终端落在翼内而不是挑空角。
 if(site==='indoor'){
  const up=[...padMap.values()].filter(q=>(q.f|0)>0),upper=[...up,{x:ex[0],z:ex[1],f:exitF}].filter(q=>(q.f|0)>0);
  mw=Math.min(2*bx-1,Math.max(mw,2*Math.max(0,...upper.map(q=>Math.abs(q.x)+2.5))));
  md=Math.min(2*bz-1,Math.max(md,2*Math.max(0,...upper.map(q=>Math.abs(q.z)+2.5))));
  armX=Math.max(4,mw*.22);armZ=Math.max(4,md*.22);
  if(shape==='cross'){
   armX=Math.min(mw/2-.5,Math.max(armX,...up.map(q=>Math.abs(q.x)+2.2),4));
   armZ=Math.min(md/2-.5,Math.max(armZ,...up.map(q=>Math.abs(q.z)+2.2),4));
  }
 }

 const fits=(x,z,w,d)=>Number.isFinite(x)&&Number.isFinite(z)&&w>0&&d>0&&Math.abs(x)+w/2<=hx-.5&&Math.abs(z)+d/2<=hz-.5;
 const blocked=(f,x,z,w,d,r=1.2)=>reserved.some(q=>{
  if((q.f|0)!==(f|0))return false;
  const dx=Math.max(0,Math.abs(q.x-x)-w/2),dz=Math.max(0,Math.abs(q.z-z)-d/2);
  return dx*dx+dz*dz<r*r;
 });
 const inHouse=(x,z,w,d)=>houseBoxes.some(h=>Math.abs(x-h.x)<h.w/2+w/2+.7&&Math.abs(z-h.z)<h.d/2+d/2+.7);
 // 除楼梯洞带状保护外，再保留上下端通行站位：入口在 s.level 层 (s.x, s.start+.9)，
 // 出口在 s.level+1 层 (s.x, s.end-.78)；用与 blocked 相同的盒到圆心最近距离算法，圆盘半径 1.4 覆盖 fits 的 .32 半径并留出走位余量。
 const nearStair=(f,x,z,w,d)=>stairs.some(s=>{
  if(s.level!==f&&s.level+1!==f)return false;
  if(Math.abs(x-s.x)<s.w/2+w/2+.5&&z+d/2>s.end-.8&&z-d/2<s.start+.7)return true;
  const r=1.4,hold=(ex,ez)=>{
   const dx=Math.max(0,Math.abs(ex-x)-w/2),dz=Math.max(0,Math.abs(ez-z)-d/2);
   return dx*dx+dz*dz<r*r;
  };
  return (s.level===f&&hold(s.x,s.start+.9))||(s.level+1===f&&hold(s.x,s.end-.78));
 });
 const inLane=(x,z,w,d)=>roadW>0&&Math.abs(x)-w/2<roadW/2+1;
 // 上层楼板轮廓：atrium 中庭挑空、cross 十字翼、square 切角矩形、rect/long 完整矩形
 const onDeck=(f,x,z,w,d)=>{
  if(site!=='indoor')return true;
  const ax=Math.abs(x)+w/2,az=Math.abs(z)+d/2;
  if(ax>mw/2||az>md/2)return false;
  if(f===0)return true;
  if(shape==='atrium'&&ax<armX&&az<armZ)return false;
  if(shape==='cross'&&!(ax<=armX||az<=armZ))return false;
  if(shape==='square'&&ax>mw*.36&&az>md*.36)return false;
  return true;
 };
 const can=(f,x,z,w,d,allowHouse=false,allowLane=false)=>f>=0&&f<L&&fits(x,z,w,d)
  &&!blocked(f,x,z,w,d)&&!nearStair(f,x,z,w,d)&&onDeck(f,x,z,w,d)
  &&(allowHouse||!inHouse(x,z,w,d))&&(allowLane||!inLane(x,z,w,d));
 const A=(x,y,z,w,h,d,kind,opts)=>add(x,y,z,w,h,d,kind,opts);
 const cover=(f,x,z,tier,w=2,d=1.2,allowHouse=false,allowLane=false)=>
  can(f,x,z,w,d,allowHouse,allowLane)?A(x,F(f)+H[tier]/2,z,w,H[tier],d,COVER_KIND[tier],{tier}):null;
 const seg=(f,x,z,w,h,d,kind,opts)=>can(f,x,z,w,d)?A(x,F(f)+h/2,z,w,h,d,kind,opts):null;
 // 楼梯 start 安全区间：洞 = [start-10.55, start+.45]，必须收在场地内
 const zLo=-hz+11.05,zHi=hz-.95;
 const pushStair=(id,x,start,level,side)=>{const s=clamp(start,zLo,zHi);
  stairs.push({id,x,start:s,end:s-10,w:3.2,y:level*4,side:side<0?-1:1,level});};

 // 1. 地基：覆盖整个场地，底层完整避免坠落出界
 A(0,-.19,0,2*(hx-.6),.38,2*(hz-.6),'foundation');

 // 2. 边界：indoor 每层高外墙；road 两侧连续长墙形成纵深夹道；outdoor/arena 矮墙 + 分段护栏
 if(site==='indoor'){
  // 外墙贴着每层楼板轮廓（内侧留 .4），顶层也不会走出甲板边缘；仍在 ±(hx-.6)/±(hz-.6) 之内
  const wx=mw/2+.4,wz=md/2+.4;
  for(let f=0;f<L;f++){
   const hh=f===L-1?3.2:3.6;
   for(const x of [-wx,wx]){A(x,F(f)+1.6,0,.8,hh,2*wz,'wall');A(x,F(f)+2.55,0,.86,.17,2*wz,'trim',{solid:false});}
   for(const z of [-wz,wz]){A(0,F(f)+1.6,z,2*wx,hh,.8,'wall');A(0,F(f)+2.55,z,2*wx,.17,.86,'trim',{solid:false});}
  }
 }else if(site==='road'){
  for(const x of [-bx,bx])A(x,1.6,0,.8,3.2,2*bz,'wall');
  for(const z of [-bz,bz])for(const side of [-1,1])A(side*(bx+2)/2,1.4,z,bx-2,2.8,.8,'wall'); // 端墙留 4m 中门
 }else{
  for(const x of [-bx,bx])A(x,.8,0,.8,1.6,2*bz,'wall');
  for(const z of [-bz,bz])A(0,.8,z,2*bx,1.6,.8,'wall');
  for(let k=-3;k<=3;k++){
   const x=k*bx/3.5;
   for(const z of [-bz,bz])A(x,1.72,z,1.6,.24,.16,'rail',{solid:false});
  }
 }

 // 3. 楼梯定义：indoor 每层两侧一对；非 indoor 只在双层小房子外侧推一组（不在室内主楼里嵌房子）
 if(site==='indoor'){
  const stX=shape==='cross'?Math.max(2.4,armX-2.6):shape==='square'?mw*.30:shape==='atrium'?mw/2-4.4:Math.min(mw/2-4.4,11);
  const lo=Math.max(zLo,-md/2+11.2),hi=Math.min(zHi,md/2-.45); // 洞与落脚点都落在楼板轮廓内
  const holesOf=f=>stairs.filter(s=>s.level+1===f).map(s=>[s.x-1.8,s.x+1.8,s.end-.55,s.start+.45]);
  const inHole=(f,x,z)=>holesOf(f).some(h=>x>h[0]-.4&&x<h[1]+.4&&z>h[2]-.4&&z<h[3]+.4);
  const deckFree=(f,x,z)=>onDeck(f,x,z,1.2,1.2)&&!inHole(f,x,z);
  // 贪心选位：不同层同侧楼梯洞交错，起点/落脚点必须踩在实板上，且不吞掉同层终端
  for(let level=0;level<L-1;level++)for(const side of [-1,1]){
   const xs=[stX,Math.max(2.4,stX-3),Math.min(mw/2-2,stX+2)].map(v=>side*clamp(v,2.4,mw/2-2));
   const zs=[8+2*(level%2),10+2*(level%2),12].flatMap(v=>[side*v,-side*v]);
   let chosen=null;
   for(const x of xs)for(const z0 of zs){
    if(chosen)break;
    const start=clamp(z0,lo,hi),end=start-10;
    if(Math.abs(x)+1.8>mw/2||end-.55<-md/2||start+.45>md/2)continue;
    const clash=stairs.some(s=>s.level===level&&Math.abs(s.x-x)<4.2
     &&!(end-.55>s.start+.45+.6||start+.45<s.end-.55-.6));
    if(clash||!deckFree(level,x,start+.9)||!deckFree(level+1,x,end-.9))continue;
    if(reserved.some(q=>(q.f|0)===level+1&&q.x>x-2.6&&q.x<x+2.6&&q.z>end-1.35&&q.z<start+1.25))continue;
    if(reserved.some(q=>(q.f|0)===level&&Math.abs(q.x-x)<2.4&&Math.abs(q.z-(start+.9))<2.4))continue;
    chosen={x,start};
   }
   pushStair(`bp-st${level}${side<0?'w':'e'}`,chosen?.x??side*stX,chosen?.start??clamp(side*8,lo,hi),level,side);
  }
 }else{
  // 双层房子：楼梯贴在门屋外侧，顶端落在房子 z 范围附近，便于二层楼板接出平台
  for(const h of houseBoxes)if(h.levels===2){
   const dir=h.x<0?1:-1,x=clamp(h.x+dir*(h.w/2+1.9),-(hx-2.6),hx-2.6);
   const end=clamp(h.z+h.d*.25,-hz+5.5,hz-13.5); // 留出端墙与出生通道的余量
   pushStair(`bp-hs${h.j}`,x,end+10,0,dir);
  }
 }

 // 4. 多层室内主楼：每层楼板按楼梯洞网格切分，shape 决定上层轮廓，底层由地基保证完整
 if(site==='indoor'){
  for(let f=1;f<L;f++){
   const holes=stairs.filter(s=>s.level+1===f).map(s=>[
    clamp(s.x-1.8,-mw/2,mw/2),clamp(s.x+1.8,-mw/2,mw/2),
    clamp(s.end-.55,-md/2,md/2),clamp(s.start+.45,-md/2,md/2)]);
   const xs=[-mw/2,mw/2,...holes.flatMap(h=>h.slice(0,2))];
   const zs=[-md/2,md/2,...holes.flatMap(h=>h.slice(2))];
   if(shape==='atrium'||shape==='cross'||shape==='square'){
    xs.push(-armX,armX,-mw*.36,mw*.36);zs.push(-armZ,armZ,-md*.36,md*.36);
   }
   const ux=uniq(xs),uz=uniq(zs);
   for(let i=0;i<ux.length-1;i++)for(let j=0;j<uz.length-1;j++){
    const w=ux[i+1]-ux[i],d=uz[j+1]-uz[j];if(w<=.02||d<=.02)continue;
    const x=(ux[i]+ux[i+1])/2,z=(uz[j]+uz[j+1])/2;
    if(!fits(x,z,w,d))continue;
    if(holes.some(h=>x>h[0]&&x<h[1]&&z>h[2]&&z<h[3]))continue; // 楼梯洞不铺板
    if(shape==='atrium'&&Math.abs(x)<armX&&Math.abs(z)<armZ)continue;
    if(shape==='cross'&&!(Math.abs(x)<armX||Math.abs(z)<armZ))continue;
    if(shape==='square'&&Math.abs(x)>mw*.36&&Math.abs(z)>md*.36)continue;
    A(x,F(f)-.19,z,w,.38,d,'deck');
   }
  }
  for(let f=0;f<L;f++){
   // 内隔墙：两段短墙、中间大通口，不横跨全宽，保证各层连通
   for(const z of [-md*.28,md*.28])for(const side of [-1,1])seg(f,side*(mw*.30),z,mw*.22,3,.5,'wall');
   for(const x of [-mw*.32,0,mw*.32])for(const z of [-md*.32,0,md*.32])seg(f,x,z,1,3.4,1,'pillar');
   if(f===L-1)A(0,F(f)+3.35,0,mw,.18,md,'deck',{solid:false}); // 顶层薄板屋顶（视觉封顶，不挡顶层通行）
  }
 }

 // 5. 局部小房子：四面墙 + 门洞；单层加薄屋顶，双层加二层楼板 / 楼梯定义 / 二层栏杆 / 内部掩体
 const GAP=1.9,WT=.5,WH=3;
 const wallLine=(h,f,axis,fixed,a,b,doorHere)=>{
  const segs=doorHere?[[a,(a+b)/2-GAP/2],[(a+b)/2+GAP/2,b]]:[[a,b]];
  for(const [s,e] of segs){if(e-s<.35)continue;
   const x=axis==='x'?(s+e)/2:fixed,z=axis==='x'?fixed:(s+e)/2,w=axis==='x'?e-s:WT,d=axis==='x'?WT:e-s;
   if(!fits(x,z,w,d)||blocked(0,x,z,w,d))continue;
   A(x,F(f)+WH/2,z,w,WH,d,'wall');
  }
 };
 const doorClear=(h,x,z,w,d)=>{
  if(h.door==='e'||h.door==='w')return Math.abs(z-h.z)-d/2>GAP/2+.15;
  if(h.door==='n'||h.door==='s')return Math.abs(x-h.x)-w/2>GAP/2+.15;
  return true;
 };
 const houseCovers=(h,f)=>{
  const hw=h.w/2,hd=h.d/2,corners=[[-1,-1],[1,1],[-1,1],[1,-1]];
  for(let k=0;k<4;k++){
   const [sx,sz]=corners[(k+seed)%4],x=h.x+sx*(hw-.9),z=h.z+sz*(hd-.9);
   if(doorClear(h,x,z,.9,.9))cover(f,x,z,TIERS[(k+h.j)%3],.9,.9,true,true);
  }
 };
 const railLine=(h,axis,fixed,a,b,gapHere)=>{
  const rt=.18,ry=F(1)+.55,rh=1.1;
  const segs=gapHere?[[a,(a+b)/2-1.1],[(a+b)/2+1.1,b]]:[[a,b]];
  for(const [s,e] of segs){if(e-s<.3)continue;
   const x=axis==='x'?(s+e)/2:fixed,z=axis==='x'?fixed:(s+e)/2,w=axis==='x'?e-s:rt,d=axis==='x'?rt:e-s;
   if(!fits(x,z,w,d)||blocked(1,x,z,w,d))continue;
   A(x,ry,z,w,rh,d,'rail');
  }
 };
 for(const h of houseBoxes){
  const hw=h.w/2,hd=h.d/2,x0=h.x-hw,x1=h.x+hw,z0=h.z-hd,z1=h.z+hd;
  wallLine(h,0,'x',z0,x0,x1,h.door==='s'); // n=+z, s=-z, e=+x, w=-x
  wallLine(h,0,'x',z1,x0,x1,h.door==='n');
  wallLine(h,0,'z',x0,z0,z1,h.door==='w');
  wallLine(h,0,'z',x1,z0,z1,h.door==='e');
  if(h.levels===1){
   A(h.x,3.14,h.z,h.w+.4,.16,h.d+.4,'deck',{solid:false}); // 单层屋顶：y≈3.1 薄板，地面可通行
   houseCovers(h,0);
  }else{
   A(h.x,3.81,h.z,h.w-.6,.38,h.d-.6,'deck');               // 二层楼板：顶面 4.0
   const dir=h.x<0?1:-1,st=stairs.find(s=>s.id===`bp-hs${h.j}`);
   if(st){
    // 楼梯顶平台 + 连接桥：平台止于 st.end-.7（不与上行斜坡共面），桥接到二层楼板
    A(st.x,3.81,st.end-2.85,3.4,.38,4.3,'deck');
    const lx=Math.min(st.x-2.4,h.x),rx=Math.max(st.x+1,h.x);
    const bzC=Math.min(clamp(st.end-1.9,z0+1.2,z1-1.2),st.end-1.9); // 不侵入上行斜坡
    A((lx+rx)/2,3.81,bzC,rx-lx,.38,2.4,'deck');
    if(!blocked(1,st.x,st.end-5.3,3.4,.4))A(st.x,F(1)+.6,st.end-5.3,3.4,1.2,.4,'rail');
   }
   railLine(h,'x',z0,x0,x1,false);railLine(h,'x',z1,x0,x1,false);
   railLine(h,'z',dir<0?x0:x1,z0,z1,false);
   railLine(h,'z',dir<0?x1:x0,z0,z1,true);                   // 靠楼梯一面留 2.2m 开口
   A(h.x,F(1)+3,h.z,.6,.12,.6,'light',{solid:false});
   houseCovers(h,0);houseCovers(h,1);
  }
 }

 // 6. 纵深道路：两侧连续侧廊、横向连接段、沿 z 的掩体带，中央通路不放横跨全宽的实心墙
 if(roadW>0){
  for(const side of [-1,1])A(side*(bx-3),.7,0,.6,1.4,2*bz-4,'wall');
  for(let k=0;k<6;k++){
   const z=-bz+5+k*(2*bz-10)/5;
   for(const side of [-1,1])seg(0,side*(bx-5),z,4,2.4,.6,'wall');
  }
  for(let k=0;k<10;k++){
   const z=-bz+3+k*(2*bz-6)/9,side=k%2?1:-1,x=side*(roadW/2+2.4+R(900+k)*2);
   cover(0,x,z,TIERS[(k+seed)%3],2,1.2);
  }
  for(let k=0;k<8;k++)A(0,.02,-bz+4+k*(2*bz-8)/7,roadW,.024,1.2,'mark',{solid:false});
  put('bp-lane',0,.02,0,roadW-.6,.04,2*bz-4,'belt',{solid:false});
 }

 // 7. 方形场地：中央开阔 + 周边结构/掩体环；其它室外形状按 shape 给不同空间骨架
 if(shape==='square'||site==='arena'){
  const r=Math.min(hx,hz)*.62;
  for(let k=0;k<14;k++){
   const a=2*Math.PI*k/14+R(700)*.4,x=Math.cos(a)*r,z=Math.sin(a)*r;
   cover(0,x,z,TIERS[(k+seed)%3],2.1,1.2);
   if(k%3===0)seg(0,x*.86,z*.86,1,3,1,'pillar');
  }
 }else if(!roadW&&site!=='indoor'){
  if(shape==='cross'){
   for(const z of [-bz*.5,bz*.5])for(const side of [-1,1])seg(0,side*(bx-5),z,5,2.4,.6,'wall');
  }else if(shape==='atrium'){
   const r=Math.min(hx,hz)*.5;
   for(let k=0;k<8;k++){const a=2*Math.PI*k/8;seg(0,Math.cos(a)*r,Math.sin(a)*r,3,2.4,.6,'wall');}
  }else{
   for(let k=0;k<10;k++)seg(0,(R(500+k)*2-1)*(hx-6),(R(600+k)*2-1)*(hz-6),1,2.8,1,'pillar');
  }
 }
 if(!roadW)put('bp-spine',0,.02,0,.5,.04,Math.min(2*bz-4,16),'belt',{solid:false});

 // 8. 通用照明 / 标线：位置随 key 确定性变化，全部 solid:false
 for(let f=0;f<(site==='indoor'?L:1);f++){
  for(let k=0;k<8;k++)
   A((R(1000+f*20+k)*2-1)*(bx-3),F(f)+3,(R(1100+f*20+k)*2-1)*(bz-3),.6,.12,.6,'light',{solid:false});
  for(let k=0;k<6;k++){
   const z=-bz+3+k*(2*bz-6)/5;
   for(const side of [-1,1])A(side*(bx-(3+R(1200+k)*3)),F(f)+.012,z,.38,.024,2.4,'mark',{solid:false});
  }
 }

 // 9. 终端 pads 与掩体：候选点确定性环 + 规则网格兜底，保证每关 prone/crouch/stand 至少各一次
 const spots=f=>{
  const out=[],n=site==='indoor'?26:30,rx=(site==='indoor'?mw/2:hx)-4,rz=(site==='indoor'?md/2:hz)-4;
  for(let k=0;k<n;k++){
   const a=2*Math.PI*(k+.5)/n+R(200+f*40+k)*.18,rr=.45+.5*R(300+f*40+k);
   out.push([Math.cos(a)*rx*rr,Math.sin(a)*rz*rr]);
  }
  for(let k=0;k<60;k++)out.push([(k%10-4.5)*(2*hx-10)/10,(Math.floor(k/10)-2.5)*(2*hz-10)/6]);
  return out;
 };
 const placeFloor=f=>{
  const got=new Set(),list=spots(f);
  for(let k=0;k<list.length;k++){
   const [x,z]=list[k],tier=TIERS[(k+seed)%3],b=cover(f,x,z,tier,2,1.2);
   if(b)got.add(tier);
   if(k>16&&got.size===3)break;
  }
  for(const tier of TIERS)if(!got.has(tier)){
   let done=false;
   for(let ix=-6;ix<=6&&!done;ix++)for(let iz=-6;iz<=6&&!done;iz++)
    done=!!cover(f,ix*(hx-6)/6,iz*(hz-6)/6,tier,1.4,.9);
  }
 };
 if(site==='indoor')for(let f=0;f<L;f++)placeFloor(f);
 else placeFloor(0); // 室外只有地面一层；二层掩体只放在双层房子楼板上（houseCovers）

 // 10. 终端 pads：按 bp.pads 摆放 main/supply/vent，并按 bp.exit 补 exit
 const vals=[...padMap.values()],mp=padMap.get('main')??vals[0],spd=padMap.get('supply')??vals[1],vpd=padMap.get('vent')??vals[2];
 if(mp)p('main',mp.x,mp.f|0,mp.z,cfg?.console??'主控终端','main');
 if(spd)p('supply',spd.x,spd.f|0,spd.z,'补给终端','supply');
 if(vpd)p('vent',vpd.x,vpd.f|0,vpd.z,cfg?.final?'终核泄压阀':'核心泄压阀','vent');
 p('exit',ex[0],exitF|0,ex[1],cfg?.final?'完成撤离':'开启下一关','exit');

 // 追加：原型掩体库（COVER_KIT_PROTOTYPES 的 12 个原型按 theme 子族 + seed 确定性铺放），
 // 复用本函数的 can/A/H/F/R/seed/padMap 组装 ctx；不改上面 10 个步骤的几何语义。
 buildCoverKit(bp,{add:A,can,H,F,R,seed,site,shape,hx,hz,L,theme:bp.theme??'sci-fi',padMap,cfg,parts});
}
