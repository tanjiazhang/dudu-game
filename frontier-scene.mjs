// 原创科幻 frontier 静态场景可见物资产（独立模块，仅依赖 three）。
// 设计语言与 characters.mjs / frontier-props.mjs 对齐：八边倒角 panel、分层壳体
// 0xd3dbe4 / 0x384453、深色关节 0x18212d、roughness .43-.64 / metalness .27-.37、
// 青蓝发光 0x82dbff / 0x8ce6e8 / 0x97e4d2、琥珀警示 0xffc477。
//
// 兼容契约（对应 render.mjs）：
// - frontierMaterials(cfg) 返回与 render.mjs:31-35 materials(cfg) 完全一致的 24 个 key，
//   值为 THREE.Material；geometry(parts) 合批写出 color 属性，故全部 vertexColors:true。
// - setWorld 第 195 行会 dispose this.mats 里每个材质的 map 与材质自身，材质不共享给别处。
// - 顶层不访问 document/window；canvas 创建放在 makeTexture 内并用 typeof document 守卫，
//   Node 下 map 为 null、color 回落到基色。
// - disposeFrontierScene() 释放模块缓存的 CanvasTexture 与材质，返回释放数量。
import * as T from 'three';

const TAU=Math.PI*2;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const rgbOf=c=>[(c>>>16)&255,(c>>>8)&255,c&255];
const rgba=(c,a)=>`rgba(${c[0]|0},${c[1]|0},${c[2]|0},${a})`;
const mul=(c,k)=>c.map(v=>clamp(Math.round(v*k),0,255));
const mix=(a,b,t)=>a.map((v,i)=>Math.round(v+(b[i]-v)*t));
const mixHex=(a,b,t)=>((mix(rgbOf(a),rgbOf(b),t)[0]<<16)|(mix(rgbOf(a),rgbOf(b),t)[1]<<8)|mix(rgbOf(a),rgbOf(b),t)[2])>>>0;
const WHITE=[255,255,255];

const P=Object.freeze({shell:0xd3dbe4,shellDim:0x9fb0bd,shellDark:0x384453,joint:0x18212d,
 glow:0x82dbff,teal:0x8ce6e8,mint:0x97e4d2,amber:0xffc477});
const DEFAULT_COLORS=[0x43494b,0x8c5b40,0xe4864d,0xffbe86,0x5b4648];
const KINDS=Object.freeze(['wall','foundation','deck','pillar','steel','cart','crate','sand',
 'rail','trim','mark','belt','pipe','step','light','water','lava','beam','panel','mirror',
 'barrier','slit','container','grate']);

// 分辨率：结构密集的承重/箱体/显示/指示类用 256，次要部件用 128。
// roughness / metalness 落在人物素质的 .43-.64 / .27-.37 区间，发光与流体类为例外。
const SPEC=Object.freeze({
 wall:{size:256,rough:.58,metal:.30},foundation:{size:256,rough:.62,metal:.27},
 deck:{size:256,rough:.56,metal:.31},pillar:{size:128,rough:.55,metal:.33},
 steel:{size:256,rough:.48,metal:.36},cart:{size:128,rough:.53,metal:.33},
 crate:{size:256,rough:.60,metal:.28},sand:{size:128,rough:.64,metal:.27},
 rail:{size:128,rough:.50,metal:.35},trim:{size:128,rough:.46,metal:.34},
 mark:{size:256,rough:.58,metal:.29},belt:{size:128,rough:.62,metal:.28},
 pipe:{size:256,rough:.50,metal:.35},step:{size:128,rough:.55,metal:.32},
 light:{size:128,rough:.41,metal:.10},water:{size:128,rough:.42,metal:.30},
 lava:{size:128,rough:.58,metal:.27},beam:{size:128,rough:.44,metal:.18},
 panel:{size:256,rough:.43,metal:.34},mirror:{size:128,rough:.43,metal:.37},
 barrier:{size:256,rough:.62,metal:.32},slit:{size:256,rough:.50,metal:.45},
 container:{size:256,rough:.66,metal:.36},grate:{size:256,rough:.44,metal:.62}
});

// ---------------- 生命周期 ----------------
// batch：本次 frontierMaterials 生成的贴图与材质（换关卡由 frontierMaterials 自动回收）。
// extras：frontierCrateDetail / frontierDecorMesh 的共享资源，仅由 disposeFrontierScene 回收。
let batch=[];
const extras=new Set();
function releaseBatch(){let n=0;for(const x of batch){if(x&&typeof x.dispose==='function'){x.dispose();n++;}}batch=[];return n;}
export function disposeFrontierScene(root){
 let n=releaseBatch();
 const set=new Set();
 if(root?.isObject3D)root.traverse(o=>{for(const x of o.userData?.frontierOwn??[])set.add(x);});
 else for(const x of extras)set.add(x);
 for(const x of set){if(x&&typeof x.dispose==='function'){x.dispose();n++;}extras.delete(x);}
 if(set.has(detailMat)){detailMat=null;detailTex=null;}
 if(!root?.isObject3D)extras.clear();
 return n;
}

// ---------------- 离屏 canvas 与程序化贴图 ----------------
function canvasOK(){return typeof document!=='undefined'&&!!document&&typeof document.createElement==='function';}
function lcg(seed){let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
function hash(str){let h=2166136261>>>0;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}return h>>>0;}
// 可平铺的 value-noise 网格：最后一行/列复制首行/列，保证 RepeatWrapping 无缝。
function noiseGrid(f,rnd){
 const g=new Float32Array((f+1)*(f+1));
 for(let y=0;y<f;y++)for(let x=0;x<f;x++)g[y*(f+1)+x]=rnd();
 for(let y=0;y<f;y++)g[y*(f+1)+f]=g[y*(f+1)];
 for(let x=0;x<=f;x++)g[f*(f+1)+x]=g[x];
 return g;
}
function sample(g,f,u,v){
 const x=u*f,y=v*f,xi=Math.floor(x),yi=Math.floor(y),tx=x-xi,ty=y-yi;
 const sx=tx*tx*(3-2*tx),sy=ty*ty*(3-2*ty),at=(a,b)=>g[Math.min(f,b)*(f+1)+Math.min(f,a)];
 const t=at(xi,yi)+(at(xi+1,yi)-at(xi,yi))*sx;
 const b=at(xi,yi+1)+(at(xi+1,yi+1)-at(xi,yi+1))*sx;
 return t+(b-t)*sy;
}
// 底纹：多频磨损/污渍噪声 + 按 kind 的数学图案，一次 ImageData 写入。
function baseMod(kind,x,y,u,v,S,rnd){
 switch(kind){
  // rail/trim/steel/cart 常用在窄条面（护栏宽 .28、梯级深 .625），逐像素正弦会在斜视角下走样成摩尔纹，改用低频磨损。
  case 'steel':case 'cart':case 'rail':case 'trim':return .97+.04*Math.sin(u*TAU*3+v*TAU*2);
  case 'belt':case 'mark':return ((x+y)%(S/8))<(S/16)?.62:1.16;
  case 'water':return .80+(y%Math.max(4,Math.round(S/32))===0?.30:0)+Math.sin(u*TAU*6+Math.cos(v*TAU*4)*2)*.10;
  case 'lava':return .78+Math.sin(u*14+Math.cos(v*10)*2)*.26;
  case 'beam':return .62+.42*Math.max(0,Math.sin(v*TAU*8));
  case 'light':{const r=Math.hypot(u-.5,v-.5)*2;return .22+.80*Math.max(0,1-r*r);}
  case 'sand':return .84+.26*rnd();
  // step 的 ±x 面只有 .625×h，8×8 棋格在远处接近 Nyquist；降为 4×4 并减半幅度，消除斜向干涉纹。
  case 'deck':case 'foundation':case 'step':return .94+.06*Math.abs(Math.sin(u*TAU*4)*Math.sin(v*TAU*4));
  case 'mirror':return .88+.22*Math.abs(Math.sin(u*TAU*2+v*TAU*3));
  case 'panel':return .70+.10*Math.sin(v*TAU*32);
  case 'crate':case 'wall':case 'pillar':case 'pipe':return .96+.06*Math.sin(u*TAU*2);
  // 4 种新部件统一用低频板面起伏，避免窄面斜视角下与 PATTERN 的密线叠加出摩尔纹。
  case 'barrier':case 'slit':case 'container':case 'grate':return .95+.06*Math.abs(Math.sin(u*TAU*2)*Math.sin(v*TAU*2));
  default:return 1;
 }
}
function paintBase(ctx,S,rgb,kind,rnd){
 const img=ctx.createImageData(S,S),data=img.data;
 const low=noiseGrid(4,rnd),mid=noiseGrid(16,rnd),hi=noiseGrid(Math.max(16,Math.round(S/4)),rnd),hf=Math.max(16,Math.round(S/4));
 for(let y=0;y<S;y++)for(let x=0;x<S;x++){
  const u=x/S,v=y/S;
  const n=.50*sample(low,4,u,v)+.32*sample(mid,16,u,v)+.18*sample(hi,hf,u,v);
  let q=.80+.34*(n-.5);
  const grime=sample(low,4,u,v);if(grime>.62)q*=1-.20*(grime-.62)/.38;
  q*=.97+.06*sample(hi,hf,u,v);
  q*=baseMod(kind,x,y,u,v,S,rnd);
  const i=(y*S+x)*4;
  data[i]=clamp(rgb[0]*q,0,255);data[i+1]=clamp(rgb[1]*q,0,255);data[i+2]=clamp(rgb[2]*q,0,255);data[i+3]=255;
 }
 ctx.putImageData(img,0,0);
}

// ---------------- Canvas 2D 绘制助手 ----------------
const F=(c,x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h);};
const L=(c,x1,y1,x2,y2,col,w)=>{c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();};
const CH=(c,x,y,w,h,cut,fill,stroke,lw=1)=>{
 c.beginPath();c.moveTo(x+cut,y);c.lineTo(x+w-cut,y);c.lineTo(x+w,y+cut);c.lineTo(x+w,y+h-cut);
 c.lineTo(x+w-cut,y+h);c.lineTo(x+cut,y+h);c.lineTo(x,y+h-cut);c.lineTo(x,y+cut);c.closePath();
 if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=lw;c.stroke();}
};
const BOLT=(c,x,y,r,E)=>{
 c.fillStyle=rgba(E.dark,.90);c.beginPath();c.arc(x,y,r+1.2,0,TAU);c.fill();
 c.fillStyle=rgba(mul(E.shell,.82),.92);c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
 c.strokeStyle=rgba(E.dark,.85);c.lineWidth=1;c.beginPath();c.moveTo(x-r*.62,y);c.lineTo(x+r*.62,y);c.stroke();
 c.fillStyle=rgba(WHITE,.36);c.beginPath();c.arc(x-r*.3,y-r*.3,r*.28,0,TAU);c.fill();
};
const VENTS=(c,x,y,w,h,n,E)=>{
 const t=Math.max(2,h/(n*3));
 for(let k=0;k<n;k++){const yy=y+(k+.5)*h/n;F(c,x,yy,w,t,rgba(E.dark,.84));F(c,x,yy+t,w,1,rgba(E.shell,.20));}
 F(c,x-3,y-2,2,h+4,rgba(E.dark,.55));F(c,x+w+1,y-2,2,h+4,rgba(E.dark,.55));
};
const HAZARD=(c,x,y,w,h,E,period)=>{
 const p=period??E.S/16;
 c.save();c.beginPath();c.rect(x,y,w,h);c.clip();
 for(let k=-h-w;k<w+h;k+=p*2)L(c,x+k,y,x+k+h,y+h,rgba(E.warn,.88),p);
 c.restore();F(c,x,y,w,1,rgba(E.dark,.62));F(c,x,y+h-1,w,1,rgba(E.dark,.62));
};
const GRID=(c,x,y,w,h,step,col,lw=1)=>{
 c.strokeStyle=col;c.lineWidth=lw;c.beginPath();
 for(let a=0;a<=w;a+=step){c.moveTo(x+a,y);c.lineTo(x+a,y+h);}
 for(let b=0;b<=h;b+=step){c.moveTo(x,y+b);c.lineTo(x+w,y+b);}
 c.stroke();
};
const TEXT=(c,s,x,y,size,col,align='left')=>{c.font=`bold ${Math.max(7,Math.round(size))}px monospace`;c.textAlign=align;c.fillStyle=col;c.fillText(s,x,y);c.textAlign='left';};
const GLOW=(c,x,y,w,h,col,halo)=>{
 c.save();c.shadowColor=rgba(halo,.92);c.shadowBlur=Math.max(5,h*1.5);
 const g=c.createLinearGradient(x,y,x,y+h);
 g.addColorStop(0,rgba(halo,.18));g.addColorStop(.5,rgba(col,1));g.addColorStop(1,rgba(halo,.18));
 c.fillStyle=g;c.fillRect(x,y,w,h);c.restore();
 F(c,x,y+h*.40,w,Math.max(1,h*.20),rgba(WHITE,.72));
};
const ARROW=(c,x,y,w,h,col)=>{
 c.fillStyle=col;c.beginPath();c.moveTo(x,y);c.lineTo(x+w,y+h*.5);c.lineTo(x,y+h);c.lineTo(x+w*.34,y+h*.5);c.closePath();c.fill();
};

// ---------------- 24 种 kind 的分层结构图案 ----------------
// E 提供 shell / dark / glow / teal / mint / warn 等颜色与随机数。
const PATTERN={};

// wall：2x2 切角装甲板、板缝、竖向加强筋、筋上螺栓、散热缝、编号刻线、琥珀警示块。
PATTERN.wall=(c,S,E)=>{
 const g=S/2,cut=S*.055;
 for(let j=0;j<2;j++)for(let i=0;i<2;i++){
  const x=i*g,y=j*g;
  F(c,x,y,g,g,rgba(E.lo,.55));
  CH(c,x+3,y+3,g-6,g-6,cut,rgba(mul(E.rgb,.94),1),rgba(E.dark,.85),2);
  CH(c,x+6,y+6,g-12,g-12,cut,null,rgba(E.shell,.13),1);
  const cx=x+g*.5;
  F(c,cx-6,y+cut,12,g-2*cut,rgba(E.dark,.74));
  F(c,cx-5,y+cut,3,g-2*cut,rgba(E.shell,.30));
  F(c,cx+3,y+cut,2,g-2*cut,rgba(E.dark,.92));
  for(let k=1;k<4;k++)BOLT(c,cx,y+cut+(g-2*cut)*k/4,3.2,E);
  VENTS(c,x+18,y+g*.62,g*.28,S*.10,4,E);
  if(i===0&&j===1)TEXT(c,'W-0'+(1+Math.round(S/256)),x+18,y+g-18,S*.055,rgba(E.mint,.88));
 }
 for(let k=0;k<=2;k++){L(c,0,k*g,S,k*g,rgba(E.dark,.82),3);L(c,0,k*g+2,S,k*g+2,rgba(E.shell,.14),1);}
 for(let k=0;k<=2;k++)L(c,k*g,0,k*g,S,rgba(E.dark,.55),2);
 for(let k=0;k<4;k++){F(c,k*S/4+8,S*.485,S*.045,S*.018,rgba(E.warn,.78));F(c,k*S/4+8,S*.485+S*.026,S*.022,S*.010,rgba(E.glow,.55));}
};

// foundation：4x4 切角地基板、深十字槽、交点螺栓、稀疏编号与检修口。
PATTERN.foundation=(c,S,E)=>{
 const g=S/4,cut=g*.16;
 for(let j=0;j<4;j++)for(let i=0;i<4;i++){
  const x=i*g,y=j*g;
  CH(c,x+2,y+2,g-4,g-4,cut,rgba(mul(E.rgb,.90+j%2*.12),1),rgba(E.dark,.80),1.5);
  CH(c,x+4,y+4,g-8,g-8,cut,null,rgba(E.shell,.10),1);
  if((i+j)%3===0)BOLT(c,x+g*.5,y+g*.5,2.6,E);
  if(i===3&&j===3)TEXT(c,'FND/04',x+10,y+g-12,S*.042,rgba(E.mint,.60));
 }
 for(let k=0;k<=4;k++){L(c,k*g,0,k*g,S,rgba(E.dark,.72),2);L(c,0,k*g,S,k*g,rgba(E.dark,.72),2);}
 F(c,0,S*.5-2,S,4,rgba(E.dark,.42));F(c,S*.5-2,0,4,S,rgba(E.dark,.42));
 for(let k=0;k<4;k++)F(c,k*g+g*.5-1,S*.5-3,2,6,rgba(E.warn,.55));
};

// deck：防滑点阵（底纹）+ 4 格切角板缝 + 琥珀/青蓝标线 + 刻度 + 编号 + 角螺栓。
PATTERN.deck=(c,S,E)=>{
 const g=S/2,cut=S*.045;
 for(let j=0;j<2;j++)for(let i=0;i<2;i++){
  const x=i*g,y=j*g;
  CH(c,x+3,y+3,g-6,g-6,cut,null,rgba(E.dark,.70),2);
  CH(c,x+5,y+5,g-10,g-10,cut,null,rgba(E.shell,.12),1);
  for(let k=0;k<6;k++)L(c,x+14,y+14+k*g*.14,x+g-14,y+14+k*g*.14,rgba(E.shell,.055),1);
  for(const [bx,by] of [[10,10],[g-10,10],[10,g-10],[g-10,g-10]])BOLT(c,x+bx,y+by,3,E);
 }
 // 主标线：双线 + 中央虚线
 F(c,0,S*.5-9,S,3,rgba(E.warn,.80));F(c,0,S*.5+6,S,3,rgba(E.warn,.80));
 for(let x=0;x<S;x+=S/16)F(c,x,S*.5-1,S/32,2,rgba(E.glow,.72));
 for(let x=0;x<S;x+=S/32){F(c,x,S*.5-20,1,7,rgba(E.shell,.42));F(c,x,S*.5+13,1,7,rgba(E.shell,.42));}
 TEXT(c,'DECK-12',14,S*.5-22,S*.046,rgba(E.mint,.75));
 for(let k=0;k<=2;k++){L(c,0,k*g,S,k*g,rgba(E.dark,.60),2);L(c,k*g,0,k*g,S,rgba(E.dark,.60),2);}
};

// pillar：竖向加强筋、两道环箍、箍上螺栓、顶部琥珀短标与编号。
PATTERN.pillar=(c,S,E)=>{
 for(const x of [S*.22,S*.5,S*.78]){
  F(c,x-6,0,12,S,rgba(E.dark,.66));F(c,x-5,0,3,S,rgba(E.shell,.28));F(c,x+3,0,2,S,rgba(E.dark,.86));
 }
 for(const y of [S*.28,S*.76]){
  F(c,0,y-7,S,14,rgba(E.dark,.80));F(c,0,y-6,S,2,rgba(E.shell,.22));F(c,0,y+5,S,2,rgba(E.dark,.9));
  for(let k=0;k<4;k++)BOLT(c,S*(k+.5)/4,y,3,E);
 }
 F(c,0,S*.06,S,S*.022,rgba(E.warn,.80));
 TEXT(c,'P-0'+Math.round(S/64),8,S*.22,S*.075,rgba(E.mint,.72));
 GRID(c,S*.86,S*.40,S*.12,S*.30,S/16,rgba(E.glow,.20),1);
};

// steel：水平拉丝（底纹）+ 4x4 切角板 + 板边螺栓 + 散热缝 + 编号刻线。
PATTERN.steel=(c,S,E)=>{
 const g=S/4,cut=g*.15;
 for(let j=0;j<4;j++)for(let i=0;i<4;i++){
  const x=i*g,y=j*g;
  CH(c,x+2,y+2,g-4,g-4,cut,rgba(mul(E.rgb,.92+(i+j)%2*.10),1),rgba(E.dark,.72),1.5);
  for(const [bx,by] of [[cut+3,cut+3],[g-cut-3,cut+3],[cut+3,g-cut-3],[g-cut-3,g-cut-3]])BOLT(c,x+bx,y+by,2.4,E);
  if((i+j)%2===0)VENTS(c,x+g*.22,y+g*.64,g*.56,g*.12,5,E);
 }
 for(let k=0;k<=4;k++){L(c,k*g,0,k*g,S,rgba(E.dark,.52),1.5);L(c,0,k*g,S,k*g,rgba(E.dark,.52),1.5);}
 TEXT(c,'S-08',12,S*.94,S*.055,rgba(E.mint,.72));
 F(c,S*.80,S*.90,S*.14,S*.03,rgba(E.warn,.72));
};

// cart：切角板 + 斜向警示带 + 角件 + 螺栓 + 编号。
PATTERN.cart=(c,S,E)=>{
 CH(c,4,4,S-8,S-8,S*.10,rgba(mul(E.rgb,.93),1),rgba(E.dark,.85),2);
 CH(c,8,8,S-16,S-16,S*.095,null,rgba(E.shell,.16),1);
 HAZARD(c,8,S*.62,S-16,S*.16,E,S/12);
 for(const [x,y] of [[16,16],[S-16,16],[16,S-16],[S-16,S-16]]){
  F(c,x-9,y-9,18,18,rgba(E.dark,.82));BOLT(c,x,y,3.6,E);
 }
 F(c,S*.18,S*.18,S*.64,S*.014,rgba(E.glow,.55));
 TEXT(c,'C-03',14,S*.42,S*.10,rgba(E.shell,.82));
};

// crate：箱体外框深缝、四角角件、中央双门分缝、锁扣、琥珀警示斜纹带、编号刻线。
PATTERN.crate=(c,S,E)=>{
 CH(c,3,3,S-6,S-6,S*.075,rgba(mul(E.rgb,.95),1),rgba(E.dark,.88),3);
 CH(c,8,8,S-16,S-16,S*.07,null,rgba(E.shell,.18),1);
 // 角件
 const cs=S*.11;
 for(const [x,y] of [[8,8],[S-8-cs,8],[8,S-8-cs],[S-8-cs,S-8-cs]]){
  CH(c,x,y,cs,cs,cs*.28,rgba(E.shellDark,1),rgba(E.dark,.9),2);
  BOLT(c,x+cs*.5,y+cs*.5,cs*.16,E);
 }
 // 双门分缝
 F(c,S*.5-2,S*.10,4,S*.80,rgba(E.dark,.86));
 F(c,S*.5+2,S*.10,1,S*.80,rgba(E.shell,.24));
 F(c,S*.5-14,S*.46,28,S*.09,rgba(E.dark,.80));
 F(c,S*.5-11,S*.475,22,S*.055,rgba(E.shell,.42));
 BOLT(c,S*.5-8,S*.505,2.2,E);BOLT(c,S*.5+8,S*.505,2.2,E);
 // 警示带
 HAZARD(c,10,S*.70,S-20,S*.13,E,S/16);
 F(c,10,S*.70+S*.13+4,S-20,2,rgba(E.glow,.40));
 // 编号与状态灯
 TEXT(c,'FRT-07',14,S*.26,S*.075,rgba(E.mint,.88));
 TEXT(c,'CARGO',14,S*.34,S*.045,rgba(E.shell,.62));
 F(c,S-34,S*.20,12,6,rgba(E.teal,.85));F(c,S-34,S*.20+10,12,3,rgba(E.warn,.70));
 for(let k=0;k<5;k++)F(c,14+k*S*.045,S*.87,S*.028,S*.014,rgba(E.dark,.55));
};

// sand：粗颗粒（底纹）+ 水平层纹 + 深色裂纹 + 稀疏琥珀颗粒。
PATTERN.sand=(c,S,E)=>{
 for(let k=0;k<4;k++){const y=S*(k+.5)/4;L(c,0,y,S,y,rgba(E.dark,.36),2);L(c,0,y+2,S,y+2,rgba(E.shell,.12),1);}
 for(let k=0;k<7;k++){
  const x=(k*37)%S,y=(k*53)%S;c.strokeStyle=rgba(E.dark,.34);c.lineWidth=1.4;c.beginPath();
  c.moveTo(x,y);c.lineTo(x+S*.08,y+S*.03);c.lineTo(x+S*.14,y-S*.02);c.stroke();
 }
 for(let k=0;k<18;k++)F(c,(k*41)%S,(k*67)%S,2,2,rgba(E.warn,.20));
};

// rail：管状高光 + 环箍 + 箍上螺栓 + 琥珀短标。
PATTERN.rail=(c,S,E)=>{
 const g=c.createLinearGradient(0,0,S,0);
 g.addColorStop(0,rgba(E.dark,.72));g.addColorStop(.22,rgba(E.shell,.30));
 g.addColorStop(.5,rgba(WHITE,.28));g.addColorStop(.78,rgba(E.shell,.22));g.addColorStop(1,rgba(E.dark,.70));
 F(c,0,0,S,S,g);
 for(const y of [S*.22,S*.72]){
  F(c,0,y-6,S,12,rgba(E.dark,.82));F(c,0,y-5,S,2,rgba(E.shell,.26));
  for(let k=0;k<3;k++)BOLT(c,S*(k+.5)/3,y,2.6,E);
 }
 F(c,0,S*.48,S,S*.035,rgba(E.warn,.72));
};

// trim：深色底 + 中央青蓝渐晕发光条 + 两侧高光边 + 等距刻线 + 螺栓。
PATTERN.trim=(c,S,E)=>{
 F(c,0,0,S,S,rgba(E.dark,.72));
 GLOW(c,S*.06,S*.42,S*.88,S*.16,E.glow,E.teal);
 F(c,0,S*.30,S,2,rgba(E.shell,.30));F(c,0,S*.68,S,2,rgba(E.shell,.18));
 for(let x=0;x<S;x+=S/8){F(c,x,S*.30,1,S*.10,rgba(E.dark,.75));BOLT(c,x+S/16,S*.5,2,E);}
 for(let x=0;x<S;x+=S/16)F(c,x,S*.76,S/32,2,rgba(E.warn,.55));
};

// mark：地面指示条 + 斜纹 + 两侧虚线 + 箭头刻线 + 编号。
PATTERN.mark=(c,S,E)=>{
 F(c,0,0,S,S,rgba(E.dark,.60));
 F(c,0,S*.22,S,S*.56,rgba(mul(E.rgb,.92),1));
 HAZARD(c,0,S*.22,S,S*.56,E,S/12);
 F(c,0,S*.20,S,3,rgba(E.glow,.78));F(c,0,S*.77,S,3,rgba(E.glow,.78));
 for(let x=0;x<S;x+=S/8)F(c,x,S*.12,S/16,3,rgba(E.shell,.60));
 for(let x=0;x<S;x+=S/8)F(c,x,S*.85,S/16,3,rgba(E.shell,.60));
 for(let k=0;k<3;k++)ARROW(c,S*.18+k*S*.26,S*.44,S*.10,S*.12,rgba(WHITE,.68));
 TEXT(c,'M-02',12,S*.94,S*.055,rgba(E.mint,.80));
};

// belt：45 度斜纹（底纹）+ 横向接缝 + 齿边 + 螺栓。
PATTERN.belt=(c,S,E)=>{
 for(const y of [0,S*.5]){
  F(c,0,y,S,5,rgba(E.dark,.84));F(c,0,y+5,S,2,rgba(E.shell,.24));
  for(let k=0;k<4;k++)BOLT(c,S*(k+.5)/4,y+2,2.4,E);
 }
 for(let x=0;x<S;x+=S/16){F(c,x,0,S/32,S*.10,rgba(E.dark,.55));F(c,x,S*.90,S/32,S*.10,rgba(E.dark,.55));}
 F(c,0,S*.30,S,1,rgba(E.glow,.28));F(c,0,S*.70,S,1,rgba(E.glow,.28));
 TEXT(c,'BELT',10,S*.46,S*.085,rgba(E.shell,.55));
};

// pipe：水平圆柱渐变 + 环箍 + 箍上螺栓 + 纵向散热缝 + 琥珀流向箭头 + 编号。
PATTERN.pipe=(c,S,E)=>{
 const g=c.createLinearGradient(0,0,0,S);
 g.addColorStop(0,rgba(E.dark,.78));g.addColorStop(.18,rgba(E.shell,.28));
 g.addColorStop(.42,rgba(WHITE,.26));g.addColorStop(.72,rgba(E.rgb,.92));g.addColorStop(1,rgba(E.dark,.80));
 F(c,0,0,S,S,g);
 for(const x of [S*.16,S*.5,S*.84]){
  F(c,x-7,0,14,S,rgba(E.dark,.82));F(c,x-6,0,2,S,rgba(E.shell,.30));F(c,x+5,0,2,S,rgba(E.dark,.9));
  for(let k=0;k<4;k++)BOLT(c,x,S*(k+.5)/4,2.8,E);
 }
 VENTS(c,S*.60,S*.22,S*.20,S*.56,6,E);
 for(let k=0;k<3;k++)ARROW(c,S*.30+k*S*.11,S*.84,S*.055,S*.07,rgba(E.warn,.78));
 TEXT(c,'P-11',12,S*.13,S*.085,rgba(E.mint,.80));
};

// step：格栅 + 边框 + 角螺栓 + 防滑点（底纹）。
PATTERN.step=(c,S,E)=>{
 F(c,6,6,S-12,S-12,rgba(E.dark,.55));
 GRID(c,8,8,S-16,S-16,S/4,rgba(E.dark,.60),2);
 GRID(c,8,8,S-16,S-16,S/4,rgba(E.shell,.10),1);
 CH(c,3,3,S-6,S-6,S*.07,null,rgba(E.shell,.32),2);
 for(const [x,y] of [[12,12],[S-12,12],[12,S-12],[S-12,S-12]])BOLT(c,x,y,2.6,E);
 F(c,0,S*.5-1,S,2,rgba(E.warn,.42));
};

// light：径向渐晕（底纹）+ 中央青蓝渐晕发光条 + 两端暗端帽 + 细刻线。
PATTERN.light=(c,S,E)=>{
 F(c,0,0,S,S,rgba(E.dark,.50));
 GLOW(c,S*.10,S*.40,S*.80,S*.20,E.glow,E.teal);
 for(const x of [0,S-S*.09])F(c,x,S*.34,S*.09,S*.32,rgba(E.dark,.90));
 for(let x=S*.14;x<S*.86;x+=S*.10)F(c,x,S*.66,S*.035,S*.06,rgba(E.warn,.60));
 F(c,S*.10,S*.32,S*.80,2,rgba(WHITE,.42));F(c,S*.10,S*.66,S*.80,2,rgba(WHITE,.24));
};

// water：水平亮线（底纹）+ 波纹弧 + 青蓝反光斑 + 暗涡。
PATTERN.water=(c,S,E)=>{
 for(let k=0;k<6;k++){
  const y=S*(k+.5)/6;c.strokeStyle=rgba(E.glow,.16+k%2*.12);c.lineWidth=2;c.beginPath();
  for(let x=0;x<=S;x+=4)c.lineTo(x,y+Math.sin(x*TAU/S*3+k)*S*.022);
  c.stroke();
 }
 for(let k=0;k<5;k++){const x=(k*47)%S,y=(k*29)%S;F(c,x,y,S*.08,S*.012,rgba(E.teal,.34));}
 F(c,0,S*.48,S,1,rgba(WHITE,.22));
};

// lava：熔流带（底纹）+ 暗壳裂纹 + 亮芯条 + 高亮斑。
PATTERN.lava=(c,S,E)=>{
 for(let k=0;k<4;k++){
  const y=S*(k+.25)/4;F(c,0,y-3,S,6,rgba(E.dark,.62));
  F(c,0,y-1,S,2,rgba([255,214,150],.72));
 }
 for(let k=0;k<9;k++){const x=(k*31)%S,y=(k*61)%S;
  c.strokeStyle=rgba(E.dark,.70);c.lineWidth=2;c.beginPath();c.moveTo(x,y);c.lineTo(x+S*.07,y+S*.05);c.lineTo(x+S*.13,y-S*.01);c.stroke();
  F(c,x+S*.04,y+S*.02,3,3,rgba([255,236,190],.55));
 }
 F(c,0,S*.5-2,S,4,rgba(E.warn,.42));
};

// beam：竖向扫描线（底纹）+ 横向刻度 + 渐晕端帽。
PATTERN.beam=(c,S,E)=>{
 for(let x=0;x<S;x+=S/8)L(c,x,0,x,S,rgba(E.glow,.18),1);
 for(let y=0;y<S;y+=S/16){F(c,0,y,S,1,rgba(E.teal,.22));F(c,S*.5-2,y,4,3,rgba(WHITE,.30));}
 F(c,0,0,S,4,rgba(E.dark,.55));F(c,0,S-4,S,4,rgba(E.dark,.55));
};

// panel：科幻显示屏切角边框 + 细网格 + 数据条 + 状态点 + 编号 + 扫描线。
PATTERN.panel=(c,S,E)=>{
 CH(c,3,3,S-6,S-6,S*.07,rgba(E.dark,.86),rgba(E.glow,.48),2);
 CH(c,10,10,S-20,S-20,S*.06,rgba(E.rgb,.92),rgba(E.dark,.80),1.5);
 GRID(c,14,14,S-28,S-28,S/16,rgba(E.glow,.16),1);
 GRID(c,14,14,S-28,S-28,S/4,rgba(E.glow,.30),1);
 // 数据条
 for(let k=0;k<7;k++){
  const h=S*(.04+((k*7)%9)*.012);
  F(c,S*.16+k*S*.095,S*.68-h,S*.055,h,rgba(k%3===0?E.warn:E.teal,.72));
  F(c,S*.16+k*S*.095,S*.68,S*.055,2,rgba(WHITE,.30));
 }
 F(c,S*.12,S*.72,S*.76,2,rgba(E.glow,.55));
 // 状态条与状态点
 F(c,S*.10,S*.14,S*.80,S*.045,rgba(E.dark,.78));
 for(let k=0;k<6;k++)F(c,S*.13+k*S*.11,S*.155,S*.035,S*.018,rgba(k%2?E.mint:E.glow,.85));
 TEXT(c,'SYS/07',S*.12,S*.60,S*.075,rgba(E.teal,.92));
 for(let y=0;y<S;y+=S/32)F(c,10,y,S-20,1,rgba(E.dark,.10));
};

// mirror：斜向镜面高光 + 切角分块 + 细网格 + 边框螺栓 + 青蓝边光。
PATTERN.mirror=(c,S,E)=>{
 const g=c.createLinearGradient(0,0,S,S);
 g.addColorStop(0,rgba(WHITE,.30));g.addColorStop(.35,rgba(E.teal,.14));
 g.addColorStop(.62,rgba(E.dark,.28));g.addColorStop(1,rgba(WHITE,.22));
 F(c,0,0,S,S,g);
 for(let j=0;j<2;j++)for(let i=0;i<2;i++)CH(c,i*S/2+4,j*S/2+4,S/2-8,S/2-8,S*.055,null,rgba(E.dark,.62),2);
 GRID(c,0,0,S,S,S/16,rgba(E.glow,.12),1);
 for(const [x,y] of [[10,10],[S-10,10],[10,S-10],[S-10,S-10]])BOLT(c,x,y,2.4,E);
 L(c,0,S*.5,S,S*.5,rgba(E.glow,.32),2);
 TEXT(c,'R-'+Math.round(S/64),S*.10,S*.92,S*.075,rgba(E.mint,.62));
};

// barrier：折线矮墙链装甲横板、贯穿琥珀警示带、上下铆钉带、分段缝与编号。
PATTERN.barrier=(c,S,E)=>{
 CH(c,3,3,S-6,S-6,S*.06,rgba(mul(E.rgb,.94),1),rgba(E.dark,.86),2.5);
 for(let k=1;k<3;k++){const y=k*S/3;L(c,0,y,S,y,rgba(E.dark,.72),2);L(c,0,y+2,S,y+2,rgba(E.shell,.18),1);}
 HAZARD(c,6,S*.43,S-12,S*.15,E,S/16);
 F(c,6,S*.43-3,S-12,2,rgba(E.glow,.45));F(c,6,S*.43+S*.15+1,S-12,2,rgba(E.glow,.32));
 for(const y of [S*.14,S*.86]){
  F(c,0,y-5,S,10,rgba(E.dark,.70));F(c,0,y-4,S,2,rgba(E.shell,.24));
  for(let k=0;k<8;k++)BOLT(c,S*(k+.5)/8,y,2.6,E);
 }
 VENTS(c,S*.08,S*.60,S*.22,S*.10,3,E);
 TEXT(c,'BR-0'+Math.round(S/64),S*.10,S*.34,S*.065,rgba(E.mint,.82));
};

// slit：深色射击孔格 + 青蓝发光边框 + 孔缘铆钉 + 刻度与编号。
PATTERN.slit=(c,S,E)=>{
 F(c,0,0,S,S,rgba(E.lo,.48));
 CH(c,4,4,S-8,S-8,S*.07,rgba(mul(E.rgb,.90),1),rgba(E.glow,.60),3);
 CH(c,10,10,S-20,S-20,S*.06,null,rgba(E.teal,.38),1.5);
 const g=S/2;
 for(let j=0;j<2;j++)for(let i=0;i<2;i++){
  const x=i*g,y=j*g;
  CH(c,x+16,y+S*.20,g-32,S*.24,S*.05,rgba(E.dark,.92),rgba(E.teal,.55),2);
  F(c,x+22,y+S*.26,g-44,S*.04,rgba(E.glow,.24));
  for(const bx of [x+20,x+g-20])BOLT(c,bx,y+S*.32,2.2,E);
 }
 GLOW(c,S*.06,S*.47,S*.88,S*.06,E.glow,E.teal);
 for(let x=0;x<S;x+=S/16)F(c,x,S*.92,S/32,2,rgba(E.warn,.45));
 TEXT(c,'SLIT-04',S*.10,S*.16,S*.055,rgba(E.mint,.70));
};

// container：集装箱大面板竖向分缝 + 上下环箍铆钉 + 编号条 + 状态块与警示带。
PATTERN.container=(c,S,E)=>{
 CH(c,3,3,S-6,S-6,S*.05,rgba(mul(E.rgb,.96),1),rgba(E.dark,.88),3);
 const n=6,g=S/n;
 for(let k=0;k<n;k++){
  const x=k*g;
  F(c,x+2,6,g-4,S-12,rgba(mul(E.rgb,.92+(k%2)*.10),1));
  F(c,x,6,2,S-12,rgba(E.dark,.78));F(c,x+3,6,1,S-12,rgba(E.shell,.20));
 }
 for(const y of [S*.10,S*.90]){
  F(c,0,y-4,S,8,rgba(E.dark,.74));F(c,0,y-3,S,2,rgba(E.shell,.22));
  for(let k=0;k<6;k++)BOLT(c,S*(k+.5)/6,y,2.4,E);
 }
 F(c,S*.08,S*.60,S*.84,S*.14,rgba(E.dark,.80));
 F(c,S*.08,S*.60,S*.84,2,rgba(E.glow,.48));
 TEXT(c,'CTN-24',S*.12,S*.70,S*.085,rgba(E.mint,.92));
 for(let k=0;k<4;k++)F(c,S*.70+k*S*.055,S*.24,S*.032,S*.05,rgba(k%2?E.warn:E.teal,.65));
 HAZARD(c,6,S*.80,S-12,S*.06,E,S/20);
};

// grate：45 度双向密线交织成菱形镂空网面 + 双层网格高光 + 青蓝边框铆钉。
PATTERN.grate=(c,S,E)=>{
 const step=S/16;
 F(c,0,0,S,S,rgba(E.dark,.55));
 c.save();c.beginPath();c.rect(0,0,S,S);c.clip();
 for(let k=-S;k<S*2;k+=step){
  L(c,k,0,k+S,S,rgba(E.dark,.86),Math.max(1.5,S*.012));
  L(c,k,0,k-S,S,rgba(E.dark,.86),Math.max(1.5,S*.012));
 }
 c.restore();
 GRID(c,0,0,S,S,step*2,rgba(E.shell,.16),1);
 GRID(c,0,0,S,S,S/4,rgba(E.glow,.22),1.5);
 CH(c,4,4,S-8,S-8,S*.05,null,rgba(E.teal,.42),3);
 for(const [x,y] of [[10,10],[S-10,10],[10,S-10],[S-10,S-10]])BOLT(c,x,y,2.4,E);
 F(c,0,S*.5-1,S,2,rgba(E.warn,.30));
};

// detail：frontierCrateDetail 用的中性机械细节贴图（铆钉 / 刻线 / 渐晕），由顶点色上色。
PATTERN.detail=(c,S,E)=>{
 F(c,0,0,S,S,rgba(WHITE,.92));
 GRID(c,0,0,S,S,S/8,rgba(E.dark,.10),1);
 for(let k=0;k<4;k++)for(let j=0;j<4;j++)BOLT(c,S*(k+.5)/4,S*(j+.5)/4,2.2,E);
 F(c,0,S*.5-2,S,4,rgba(E.dark,.14));
 for(let x=0;x<S;x+=S/16)F(c,x,S*.86,S/32,2,rgba(E.dark,.18));
};

function structure(ctx,S,kind,E){
 const fn=PATTERN[kind];if(!fn)return;
 ctx.save();fn(ctx,S,E);ctx.restore();
}

function makeTexture(kind,base,C,S){
 if(!canvasOK())return null;
 let cv,ctx;
 try{cv=document.createElement('canvas');cv.width=cv.height=S;ctx=cv.getContext('2d');}catch{return null;}
 if(!ctx||typeof ctx.createImageData!=='function'||typeof ctx.putImageData!=='function')return null;
 const rgb=rgbOf(base),rnd=lcg(hash(`${kind}:${base}:${C.join('-')}`));
 const E={S,rgb,lo:mul(rgb,.52),hi:mul(rgb,1.28),rnd,
  shell:rgbOf(P.shell),shellDim:rgbOf(P.shellDim),shellDark:rgbOf(P.shellDark),
  dark:rgbOf(P.joint),glow:rgbOf(P.glow),teal:rgbOf(P.teal),mint:rgbOf(P.mint),warn:rgbOf(P.amber)};
 try{paintBase(ctx,S,rgb,kind,rnd);structure(ctx,S,kind,E);}catch{return null;}
 const tex=new T.CanvasTexture(cv);
 tex.colorSpace=T.SRGBColorSpace;
 tex.wrapS=tex.wrapT=T.RepeatWrapping;
 tex.magFilter=T.LinearFilter;
 tex.minFilter=T.LinearMipmapLinearFilter;
 tex.generateMipmaps=true;
 tex.anisotropy=8;
 tex.needsUpdate=true;
 return tex;
}

// ---------------- frontierMaterials ----------------
// cfg.colors = [stone, wall, warm, hot, sky]（与 world.mjs STAGES[].colors 一致）。
// 基色以 frontier 冷钢色板为主，混入关卡色 0.10-0.35，保留各关卡辨识度。
function baseColors(C){
 const [stone,wall,warm,hot,sky]=C;
 return {
  wall:mixHex(P.shellDark,wall,.22),foundation:mixHex(0x2b3644,stone,.26),
  deck:mixHex(0x4a5966,stone,.20),pillar:mixHex(P.shellDark,stone,.10),
  steel:mixHex(0x7d93a2,stone,.14),cart:mixHex(0x4f6673,wall,.18),
  crate:mixHex(0x8c9aa6,warm,.12),sand:mixHex(0x6b6a5c,stone,.35),
  rail:mixHex(0x64798a,stone,.14),trim:mixHex(0x2f3e4c,wall,.12),
  mark:mixHex(P.amber,warm,.35),belt:mixHex(0x2b3642,warm,.10),
  pipe:mixHex(0x4a6470,sky,.14),step:mixHex(0x536471,stone,.16),
  light:mixHex(P.glow,hot,.28),water:mixHex(0x3c969f,sky,.35),
  lava:mixHex(0xf86c2e,warm,.22),beam:mixHex(0x9062d7,sky,.30),
  panel:mixHex(0x233747,sky,.18),mirror:mixHex(0x8fa9bd,sky,.22),
  barrier:mixHex(P.shellDark,wall,.24),slit:mixHex(P.joint,sky,.30),
  container:mixHex(P.shellDim,warm,.26),grate:mixHex(P.teal,stone,.62)
 };
}
export function frontierMaterials(cfg={}){
 releaseBatch();
 const raw=Array.isArray(cfg?.colors)&&cfg.colors.length>=5?cfg.colors:DEFAULT_COLORS;
 const C=raw.slice(0,5).map(v=>(Number(v)||0)>>>0);
 const base=baseColors(C),out={};
 for(const kind of KINDS){
  const sp=SPEC[kind],b=base[kind],tex=makeTexture(kind,b,C,sp.size);
  if(tex)batch.push(tex);
  let m;
  if(kind==='light')m=new T.MeshStandardMaterial({color:tex?0xffffff:b,map:tex,
   emissive:new T.Color(b),emissiveMap:tex,emissiveIntensity:1.65,
   roughness:sp.rough,metalness:sp.metal,vertexColors:true});
  else if(kind==='beam')m=new T.MeshStandardMaterial({color:tex?0xffffff:b,map:tex,
   emissive:new T.Color(b),emissiveIntensity:.40,transparent:true,opacity:.54,
   polygonOffset:true,polygonOffsetFactor:-3,roughness:sp.rough,metalness:sp.metal,vertexColors:true});
  else if(kind==='lava')m=new T.MeshStandardMaterial({color:tex?0xffffff:b,map:tex,
   emissive:0xff4e1c,emissiveIntensity:.42,roughness:sp.rough,metalness:sp.metal,vertexColors:true});
  else m=new T.MeshStandardMaterial({color:tex?0xffffff:b,map:tex,
   roughness:sp.rough,metalness:sp.metal,vertexColors:true});
  batch.push(m);out[kind]=m;
 }
 return out;
}

// ---------------- 合批工具（与 render.mjs geometry(parts) 同构） ----------------
const BOX=new T.BoxGeometry(1,1,1);
const FACE=[.94,.86,1,.63,.88,.96];
function mergeBoxes(boxes){
 const pos=[],nor=[],uv=[],col=[],idx=[],g=BOX.attributes,nd=BOX.index.array;
 for(const b of boxes){
  const o=pos.length/3;
  for(let i=0;i<g.position.count;i++){
   const k=Math.floor(i/4),ns=k<2?b.d:k<4?b.w:b.w,nt=k<2?b.h:k<4?b.d:b.h,c=b.c??WHITE,f=FACE[k]/255;
   pos.push(b.x+g.position.getX(i)*b.w,b.y+g.position.getY(i)*b.h,b.z+g.position.getZ(i)*b.d);
   nor.push(g.normal.getX(i),g.normal.getY(i),g.normal.getZ(i));
   uv.push(g.uv.getX(i)*Math.max(1,ns/2.8),g.uv.getY(i)*Math.max(1,nt/2.8));
   col.push(c[0]*f,c[1]*f,c[2]*f);
  }
  for(const i of nd)idx.push(o+i);
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 geo.setAttribute('normal',new T.Float32BufferAttribute(nor,3));
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geo.setAttribute('color',new T.Float32BufferAttribute(col,3));
 geo.setIndex(idx);geo.computeBoundingSphere();
 return geo;
}

// ---------------- 可选：远景装饰 ----------------
// 返回 render.mjs:208 的 decor(kind,x,y,z,w,h,d) 可直接合批的 parts 数组。
// 只使用 KINDS 内的材质 kind 名，保证 this.mats[name] 存在；坐标在 world 边界之外，纯视觉、不参与碰撞。
export function frontierDecorParts(stage=0,dims=null){
 // 50 关远景：s 同时影响剪影高度、剪影/发光面/立管 kind 分布与横向节奏；仍只使用 KINDS 内的材质 kind，
 // 坐标始终在 world 边界之外，返回纯装饰 parts，不写入 collisionIndex。
 // dims={hx,hz,levels} 由 render.mjs 依 world.topo 传入；缺省回退旧 24/26/3，全部比例为 1（第 1 关逐字段一致）。
 // x/z 按半尺寸外推到 ±(hx+10..hx+24)/±(hz+8..hz+24)，y 基准按 levels 缩放。
 const s=Number.isFinite(stage)?clamp(Math.round(stage),0,49):0,out=[];
 const hx=dims?.hx??24,hz=dims?.hz??26,levels=dims?.levels??3;
 const kx=(hx+22)/46,kx2=(hx+8)/32,kz=(hz+8)/34,ky=levels/3,baseY=4*ky;
 const phase=s%5,band=Math.floor(s/5);
 const silhouette=s%7===0?'crate':s%5===2?'steel':'wall',facing=s%3===1?'mirror':'panel',riser=s%4===0?'beam':'pipe';
 const push=(kind,x,y,z,w,h,d)=>out.push({kind,x,y,z,w,h,d});
 for(let j=0;j<16;j++){
  const x=(-46+j*6.1+phase*.7)*kx,hh=(4+((j*29+s*11+band*7)%12))*ky,z=(-34-(j%3)*3.4-(s%3)*.8)*kz,w=3+j%4+band*.12,d=5+j%3;
  push(silhouette,x,baseY+hh/2,z,w,hh,d);
  push('trim',x,baseY+hh+.10,z,w+.6,.22,d+.6);
  push(facing,x,baseY+hh*.62,z-d*.5-.02,w*.52,hh*.34,.10);
  if(j%3===1)push('light',x,baseY+hh+.32,z,.36,.36,.36);
  if(j%2===0)push(riser,x+w*.5+.15,baseY+hh*.5,z+d*.4,.26,hh*.8,.26);
  push('mark',x,baseY+.03,z+3.2*kz,w*.8,.024,1.1);
  push('pillar',x-w*.5-.5,baseY+hh*.35,z,.48,hh*.7,.48);
 }
 for(let j=0;j<10;j++)for(const side of [-1,1]){
  const z=(-28+j*6.0-(s%4)*.5)*kz,x=side*(32+j%2*4+phase*.4)*kx2,hh=(4+(j*3+s*2)%11)*ky;
  push('pillar',x,baseY+hh/2,z,3+j%2,hh,3.1);
  push('trim',x,baseY+hh+.10,z,3.4+j%2,.20,3.3);
  if(j%3===0)push('light',x,baseY+hh+.32,z,.50,.28,.50);
  push('rail',x,baseY+.12,z,3.4,.12,.12);
 }
 for(let j=0;j<6;j++)push('belt',(-40+j*15+s%3)*kx,baseY*3.1,(-42-(s%2))*kz,6,.16,.5);
 return out;
}

// 可选：把远景装饰直接合批成单个多材质 Mesh（材质取自 frontierMaterials 返回值）。
export function frontierDecorMesh(mats={},stage=0){
 const parts=frontierDecorParts(stage),by=new Map(),kinds=[];
 for(const p of parts){if(!by.has(p.kind)){by.set(p.kind,[]);kinds.push(p.kind);}by.get(p.kind).push(p);}
 const ordered=[],groups=[];let start=0;
 for(const k of kinds){const a=by.get(k);ordered.push(...a);groups.push({start,count:a.length*36,materialIndex:kinds.indexOf(k)});start+=a.length*36;}
 const geo=mergeBoxes(ordered);
 for(const g of groups)geo.addGroup(g.start,g.count,g.materialIndex);
 const list=kinds.map(k=>{
  if(mats[k])return mats[k];
  const f=new T.MeshStandardMaterial({color:0x556270,vertexColors:true,roughness:.58,metalness:.30});
  extras.add(f);return f;
 });
 const mesh=new T.Mesh(geo,list);
 mesh.castShadow=true;mesh.receiveShadow=true;
 return mesh;
}

// ---------------- 可选：掩体/箱体细节 ----------------
// frontierCrateDetail(w=1,h=1,d=1,opts={}) -> THREE.Mesh
// 局部坐标以 (0,0,0) 为中心，w/h/d 与 world.mjs 的 part 同义（外接尺寸）；
// 把返回 Mesh 放到 (b.x,b.y,b.z) 即与对应掩体对齐。细节条外扩 e=0.012 避免 z-fighting。
// 几何为非共享（由 clearScene 自动 dispose），材质由模块共享并在 userData.frontierOwn 登记。
let detailMat=null,detailTex=null;
function getDetailMat(){
 if(detailMat)return detailMat;
 detailTex=makeTexture('detail',0xdfe7ee,DEFAULT_COLORS,128);
 detailMat=new T.MeshStandardMaterial({color:detailTex?0xffffff:0xdfe7ee,map:detailTex,vertexColors:true,
  roughness:.50,metalness:.33,emissive:new T.Color(0x82dbff),emissiveIntensity:.06});
 if(detailTex)extras.add(detailTex);extras.add(detailMat);
 return detailMat;
}
export function frontierCrateDetail(w=1,h=1,d=1,opts={}){
 w=Math.max(.3,Number(w)||1);h=Math.max(.3,Number(h)||1);d=Math.max(.3,Number(d)||1);
 const glow=opts.glow!==false,amber=opts.amber!==false,e=.012,boxes=[];
 const steel=rgbOf(0xd3dbe4),dark=rgbOf(0x18212d),cyan=rgbOf(0x82dbff),warn=rgbOf(0xffc477),teal=rgbOf(0x8ce6e8);
 const put=(x,y,z,bw,bh,bd,c)=>boxes.push({x,y,z,w:bw,h:bh,d:bd,c});
 const hx=w/2,hy=h/2,hz=d/2;
 // 四角立柱与顶底环箍
 for(const sx of [-1,1])for(const sz of [-1,1]){
  put(sx*(hx-.045),0,sz*(hz-.045),.09,h,.09,steel);
  put(sx*(hx-.045),hy-e,sz*(hz-.045),.13,.045,.13,dark);
  put(sx*(hx-.045),-hy+e,sz*(hz-.045),.13,.045,.13,dark);
 }
 for(const sy of [-1,1])for(const sz of [-1,1])put(0,sy*(hy-.045),sz*(hz+e),w*.86,.045,.045,steel);
 for(const sy of [-1,1])for(const sx of [-1,1])put(sx*(hx+e),sy*(hy-.045),0,.045,.045,d*.86,steel);
 // 正面铭牌、发光条、警示带
 put(0,hy*.35,hz+e,w*.38,h*.22,.02,dark);
 if(glow){put(-w*.22,hy*.35,hz+e*1.6,w*.30,h*.035,.02,cyan);put(w*.22,hy*.35,hz+e*1.6,w*.30,h*.035,.02,teal);}
 if(amber)for(let k=0;k<5;k++)put(-w*.36+k*w*.18,-hy*.55,hz+e*1.5,w*.10,h*.055,.02,k%2?dark:warn);
 for(let k=0;k<4;k++)put(-w*.34+k*w*.22,0,hz+e*1.5,.05,.05,.03,steel);
 // 背面与侧面细条
 if(glow)put(0,-hy*.20,-hz-e*1.6,w*.52,h*.028,.02,cyan);
 for(const sx of [-1,1])put(sx*(hx+e*1.6),0,0,.02,h*.60,d*.42,dark);
 // 顶面刻线
 put(0,hy+e,0,w*.42,.018,d*.06,steel);
 const mesh=new T.Mesh(mergeBoxes(boxes),getDetailMat());
 mesh.castShadow=true;mesh.receiveShadow=true;
 mesh.userData.frontierOwn=detailTex?[detailMat,detailTex]:[detailMat];
 return mesh;
}
