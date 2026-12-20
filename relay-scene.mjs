import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const box=new T.BoxGeometry(),yAxis=new T.Vector3(0,1,0),TAU=Math.PI*2;
// 原创科幻色板，与 frontier-scene.mjs / characters.mjs 对齐：分层壳体、深色关节、青绿发光、琥珀警示。
const P=Object.freeze({shell:0xd3dbe4,shellDim:0x9fb0bd,shellDark:0x384453,joint:0x18212d,
 glow:0x82dbff,teal:0x8ce6e8,mint:0x97e4d2,amber:0xffc477});
const rgbOf=c=>[(c>>>16)&255,(c>>>8)&255,c&255];
const rgba=(c,a)=>`rgba(${c[0]},${c[1]},${c[2]},${a})`;
const mul=(c,k)=>c.map(v=>Math.max(0,Math.min(255,Math.round(v*k))));
// map 存在时基色置白，让程序化贴图携带 base 颜色；无 document 时回落到纯色，不破坏合批语义。
const standard=(color,roughness=.58,metalness=.30,map=null)=>new T.MeshStandardMaterial({color:map?0xffffff:color,roughness,metalness,...(map?{map}:{})});
const lit=(color,intensity,map=null)=>new T.MeshStandardMaterial({color:map?0xffffff:color,emissive:color,emissiveIntensity:intensity,roughness:.50,metalness:.22,...(map?{map}:{})});
const flat=(color,extra={})=>new T.MeshBasicMaterial({color,...extra});
const canvasOK=()=>typeof document!=='undefined'&&!!document&&typeof document.createElement==='function';
function lcg(seed){let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
function hash(str){let h=2166136261>>>0;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}return h>>>0;}

// 贴图规格：结构密集的甲板/墙板/拉丝/壳板/显示面用 256，其余细部用 128。
// roughness .43-.64 / metalness .27-.37，发光条为例外。
const SPEC=Object.freeze({
 deck:{kind:'deck',size:256,color:0x536271,rough:.58,metal:.31},
 lane:{kind:'mark',size:128,color:0x3f505e,rough:.56,metal:.31},
 rubber:{kind:'belt',size:128,color:0x222c36,rough:.62,metal:.28},
 shadow:{kind:'grille',size:128,color:0x2e3b49,rough:.60,metal:.29},
 bay:{kind:'wall',size:256,color:0x415465,rough:.56,metal:.31},
 steel:{kind:'steel',size:256,color:0x8fa2b2,rough:.48,metal:.36},
 porcelain:{kind:'plate',size:256,color:0xd3dbe4,rough:.50,metal:.31},
 warm:{kind:'hazard',size:128,color:0xc28a55,rough:.55,metal:.30},
 housing:{kind:'vents',size:128,color:0x384453,rough:.52,metal:.34},
 glass:{kind:'panel',size:256,color:0x223a4b,rough:.43,metal:.34},
 white:{kind:'glow',size:128,color:0xffe9c8,emissive:0xdcefff,intensity:.80},
 cyan:{kind:'glow',size:128,color:0x82dbff,emissive:0x82dbff,intensity:1.05},
 amber:{kind:'glow',size:128,color:0xffc477,emissive:0xffc477,intensity:.55},
 blue:{kind:'mark',size:128,color:0x477d93,rough:.54,metal:.32},
 red:{kind:'mark',size:128,color:0x9a5548,rough:.56,metal:.30}
});

// ---------------- Canvas 2D 绘制助手（纯 ctx 调用，模块顶层不访问 document） ----------------
const F=(c,x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h);};
const L=(c,x1,y1,x2,y2,col,lw=1)=>{c.strokeStyle=col;c.lineWidth=lw;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();};
const CH=(c,x,y,w,h,cut,fill,stroke,lw=1)=>{
 c.beginPath();c.moveTo(x+cut,y);c.lineTo(x+w-cut,y);c.lineTo(x+w,y+cut);c.lineTo(x+w,y+h-cut);
 c.lineTo(x+w-cut,y+h);c.lineTo(x+cut,y+h);c.lineTo(x,y+h-cut);c.lineTo(x,y+cut);c.closePath();
 if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=lw;c.stroke();}
};
const BOLT=(c,x,y,r,E)=>{
 c.fillStyle=rgba(E.dark,.90);c.beginPath();c.arc(x,y,r+1.2,0,TAU);c.fill();
 c.fillStyle=rgba(mul(E.shell,.82),.92);c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
 c.strokeStyle=rgba(E.dark,.85);c.lineWidth=1;c.beginPath();c.moveTo(x-r*.62,y);c.lineTo(x+r*.62,y);c.stroke();
 c.fillStyle=rgba(E.white,.36);c.beginPath();c.arc(x-r*.3,y-r*.3,r*.28,0,TAU);c.fill();
};
const VENTS=(c,x,y,w,h,n,E)=>{
 const t=Math.max(1,h/(n*3));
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
const TEXT=(c,s,x,y,size,col)=>{c.font=`bold ${Math.max(7,Math.round(size))}px monospace`;c.textAlign='left';c.fillStyle=col;c.fillText(s,x,y);};
const GLOW=(c,x,y,w,h,col,halo)=>{
 c.save();c.shadowColor=rgba(halo,.92);c.shadowBlur=Math.max(4,h*1.5);
 const g=c.createLinearGradient(x,y,x,y+h);
 g.addColorStop(0,rgba(halo,.18));g.addColorStop(.5,rgba(col,1));g.addColorStop(1,rgba(halo,.18));
 c.fillStyle=g;c.fillRect(x,y,w,h);c.restore();
 F(c,x,y+h*.40,w,Math.max(1,h*.20),rgba(E_GLOWWHITE,.72));
};
const E_GLOWWHITE=[255,255,255];
const SCAN=(c,x,y,w,h,col,step)=>{for(let v=y;v<y+h;v+=step)F(c,x,v,w,1,col);};

// 一次写入：确定性拉丝/磨损底纹 + 按 kind 的切角板、格栅、散热缝、警示斜纹、编号、发光条、扫描线。
function paintRelay(ctx,S,kind,base){
 const rgb=rgbOf(base),rnd=lcg(hash(`${kind}:${base}:${S}`));
 const E={S,rgb,rnd,shell:rgbOf(P.shell),shellDim:rgbOf(P.shellDim),shellDark:rgbOf(P.shellDark),
  dark:rgbOf(P.joint),glow:rgbOf(P.glow),teal:rgbOf(P.teal),mint:rgbOf(P.mint),warn:rgbOf(P.amber),white:E_GLOWWHITE};
 F(ctx,0,0,S,S,rgba(rgb,1));
 for(let k=0;k<90;k++){
  const x=rnd()*S,y=rnd()*S,w=S*(.02+rnd()*.16),h=Math.max(1,S*.006);
  F(ctx,x,y,w,h,rgba(rnd()>.5?E.shell:E.dark,.05+rnd()*.10));
 }
 switch(kind){
  case 'deck':{
   const g=S/2,cut=g*.10;
   for(let j=0;j<2;j++)for(let i=0;i<2;i++){
    const x=i*g,y=j*g;
    CH(ctx,x+3,y+3,g-6,g-6,cut,rgba(mul(rgb,.94+(i+j)%2*.10),1),rgba(E.dark,.72),2);
    CH(ctx,x+7,y+7,g-14,g-14,cut,null,rgba(E.shell,.16),1);
    for(const [bx,by] of [[cut+4,cut+4],[g-cut-4,cut+4],[cut+4,g-cut-4],[g-cut-4,g-cut-4]])BOLT(ctx,x+bx,y+by,Math.max(2,S*.012),E);
    VENTS(ctx,x+g*.58,y+g*.62,g*.28,g*.20,4,E);
   }
   for(let k=0;k<=2;k++){L(ctx,0,k*g,S,k*g,rgba(E.dark,.58),2);L(ctx,k*g,0,k*g,S,rgba(E.dark,.58),2);}
   F(ctx,0,S*.5-3,S,2,rgba(E.warn,.55));F(ctx,0,S*.5+3,S,1,rgba(E.glow,.48));
   for(let x=0;x<S;x+=S/16)F(ctx,x,S*.5-1,S/32,2,rgba(E.teal,.62));
   TEXT(ctx,'DK-07',S*.05,S*.19,S*.085,rgba(E.mint,.72));
   break;
  }
  case 'mark':{
   F(ctx,0,0,S,S,rgba(E.dark,.55));F(ctx,0,S*.18,S,S*.64,rgba(rgb,.94));
   HAZARD(ctx,0,S*.18,S,S*.64,E,S/10);
   F(ctx,0,S*.16,S,2,rgba(E.glow,.72));F(ctx,0,S*.82,S,2,rgba(E.glow,.72));
   for(let x=0;x<S;x+=S/8)F(ctx,x,S*.09,S/16,2,rgba(E.shell,.65));
   TEXT(ctx,'LN/04',S*.04,S*.94,S*.07,rgba(E.mint,.68));
   break;
  }
  case 'belt':{
   for(let k=-S;k<S;k+=S/8)L(ctx,k,0,k+S,S,rgba(E.dark,.30),Math.max(1,S*.012));
   for(const y of [0,S*.5]){
    F(ctx,0,y,S,Math.max(2,S*.035),rgba(E.dark,.82));F(ctx,0,y+S*.035,S,1,rgba(E.shell,.20));
    for(let k=0;k<4;k++)BOLT(ctx,S*(k+.5)/4,y+S*.017,Math.max(1.6,S*.011),E);
   }
   for(let x=0;x<S;x+=S/16){F(ctx,x,0,S/32,S*.08,rgba(E.dark,.55));F(ctx,x,S*.92,S/32,S*.08,rgba(E.dark,.55));}
   F(ctx,0,S*.30,S,1,rgba(E.glow,.28));F(ctx,0,S*.70,S,1,rgba(E.glow,.28));
   break;
  }
  case 'grille':{
   CH(ctx,2,2,S-4,S-4,S*.07,rgba(E.dark,.55),rgba(E.shell,.20),2);
   VENTS(ctx,S*.10,S*.14,S*.80,S*.72,7,E);
   for(const [x,y] of [[10,10],[S-10,10],[10,S-10],[S-10,S-10]])BOLT(ctx,x,y,Math.max(1.8,S*.013),E);
   F(ctx,0,S*.5-1,S,2,rgba(E.glow,.18));
   break;
  }
  case 'wall':{
   const g=S/2,cut=g*.12;
   for(let j=0;j<2;j++)for(let i=0;i<2;i++){
    const x=i*g,y=j*g,cx=x+g*.5;
    CH(ctx,x+3,y+3,g-6,g-6,cut,rgba(mul(rgb,.92+(i+j)%2*.12),1),rgba(E.dark,.80),2);
    CH(ctx,x+7,y+7,g-14,g-14,cut,null,rgba(E.shell,.14),1);
    F(ctx,cx-5,y+cut,10,g-2*cut,rgba(E.dark,.70));F(ctx,cx-4,y+cut,2,g-2*cut,rgba(E.shell,.28));
    for(let k=1;k<4;k++)BOLT(ctx,cx,y+cut+(g-2*cut)*k/4,Math.max(2,S*.012),E);
    VENTS(ctx,x+g*.12,y+g*.66,g*.30,g*.16,3,E);
   }
   for(let k=0;k<=2;k++){L(ctx,0,k*g,S,k*g,rgba(E.dark,.70),2);L(ctx,k*g,0,k*g,S,rgba(E.dark,.62),2);}
   TEXT(ctx,'BY-12',S*.04,S*.94,S*.075,rgba(E.mint,.68));
   for(let k=0;k<4;k++){F(ctx,k*S/4+S*.03,S*.485,S*.045,S*.016,rgba(E.warn,.75));F(ctx,k*S/4+S*.03,S*.485+S*.026,S*.022,S*.009,rgba(E.glow,.55));}
   break;
  }
  case 'steel':{
   for(let y=0;y<S;y+=Math.max(2,S/64))F(ctx,0,y,S,1,rgba(y%(S/8)<2?E.dark:E.shell,.06));
   const g=S/4,cut=g*.15;
   for(let j=0;j<4;j++)for(let i=0;i<4;i++){
    const x=i*g,y=j*g;
    CH(ctx,x+2,y+2,g-4,g-4,cut,rgba(mul(rgb,.92+(i+j)%2*.10),1),rgba(E.dark,.70),1.5);
    if((i+j)%2===0)VENTS(ctx,x+g*.22,y+g*.62,g*.56,g*.14,4,E);
    BOLT(ctx,x+cut+3,y+cut+3,Math.max(1.6,S*.009),E);
   }
   for(let k=0;k<=4;k++){L(ctx,k*g,0,k*g,S,rgba(E.dark,.50),1.5);L(ctx,0,k*g,S,k*g,rgba(E.dark,.50),1.5);}
   TEXT(ctx,'S-08',S*.05,S*.94,S*.055,rgba(E.mint,.70));
   F(ctx,S*.80,S*.90,S*.14,S*.03,rgba(E.warn,.70));
   break;
  }
  case 'plate':{
   CH(ctx,3,3,S-6,S-6,S*.085,rgba(mul(rgb,.96),1),rgba(E.dark,.78),2.5);
   CH(ctx,10,10,S-20,S-20,S*.075,null,rgba(E.shell,.42),1.5);
   CH(ctx,16,16,S-32,S-32,S*.07,null,rgba(E.dark,.28),1);
   for(const [x,y] of [[S*.10,S*.10],[S*.90,S*.10],[S*.10,S*.90],[S*.90,S*.90]]){
    F(ctx,x-7,y-7,14,14,rgba(E.shellDark,.75));BOLT(ctx,x,y,Math.max(2,S*.016),E);
   }
   VENTS(ctx,S*.14,S*.64,S*.30,S*.16,4,E);
   GLOW(ctx,S*.52,S*.18,S*.34,S*.045,E.glow,E.teal);
   TEXT(ctx,'P-04',S*.14,S*.30,S*.10,rgba(E.dark,.55));
   for(let k=0;k<5;k++)F(ctx,S*.14+k*S*.15,S*.88,S*.06,S*.016,rgba(E.dark,.42));
   break;
  }
  case 'hazard':{
   F(ctx,0,0,S,S,rgba(E.dark,.62));
   HAZARD(ctx,0,S*.20,S,S*.60,E,S/10);
   F(ctx,0,S*.18,S,2,rgba(E.glow,.55));F(ctx,0,S*.82,S,2,rgba(E.glow,.55));
   for(let k=0;k<6;k++)F(ctx,S*.05+k*S*.15,S*.06,S*.055,S*.02,rgba(k%2?E.mint:E.glow,.75));
   TEXT(ctx,'CAUTION',S*.04,S*.95,S*.07,rgba(E.white,.78));
   break;
  }
  case 'vents':{
   F(ctx,0,0,S,S,rgba(E.dark,.42));
   for(const x of [S*.18,S*.5,S*.82]){F(ctx,x-5,0,10,S,rgba(E.dark,.72));F(ctx,x-4,0,2,S,rgba(E.shell,.24));}
   VENTS(ctx,S*.08,S*.16,S*.84,S*.68,8,E);
   for(const y of [S*.12,S*.88])for(let k=0;k<4;k++)BOLT(ctx,S*(k+.5)/4,y,Math.max(1.8,S*.012),E);
   F(ctx,0,S*.06,S,S*.022,rgba(E.warn,.60));
   TEXT(ctx,'HX-21',S*.04,S*.95,S*.06,rgba(E.mint,.62));
   break;
  }
  case 'panel':{
   CH(ctx,3,3,S-6,S-6,S*.08,rgba(E.dark,.88),rgba(E.glow,.50),2);
   CH(ctx,10,10,S-20,S-20,S*.065,rgba(mul(rgb,.96),1),rgba(E.dark,.80),1.5);
   GRID(ctx,14,14,S-28,S-28,S/16,rgba(E.glow,.16),1);
   GRID(ctx,14,14,S-28,S-28,S/4,rgba(E.glow,.26),1);
   for(let k=0;k<7;k++){
    const h=S*(.04+((k*7)%9)*.012);
    F(ctx,S*.16+k*S*.095,S*.68-h,S*.055,h,rgba(k%3===0?E.warn:E.teal,.72));
    F(ctx,S*.16+k*S*.095,S*.68,S*.055,2,rgba(E.white,.30));
   }
   F(ctx,S*.10,S*.14,S*.80,S*.045,rgba(E.dark,.78));
   for(let k=0;k<6;k++)F(ctx,S*.13+k*S*.11,S*.155,S*.035,S*.018,rgba(k%2?E.mint:E.glow,.88));
   TEXT(ctx,'SYS/07',S*.12,S*.60,S*.075,rgba(E.teal,.90));
   SCAN(ctx,10,0,S-20,S,rgba(E.dark,.10),Math.max(3,S/32));
   break;
  }
  case 'glow':{
   F(ctx,0,0,S,S,rgba(mul(rgb,.34),1));
   GLOW(ctx,S*.08,S*.40,S*.84,S*.20,rgb,E.teal);
   for(const x of [0,S-S*.09])F(ctx,x,S*.32,S*.09,S*.36,rgba(E.dark,.85));
   for(let x=S*.14;x<S*.86;x+=S*.10){F(ctx,x,S*.66,S*.035,S*.06,rgba(E.warn,.55));F(ctx,x,S*.28,S*.02,S*.05,rgba(E.white,.45));}
   F(ctx,S*.08,S*.38,S*.84,2,rgba(E.white,.48));
   SCAN(ctx,0,0,S,S,rgba(E.dark,.08),Math.max(3,S/24));
   break;
  }
 }
 SCAN(ctx,0,0,S,S,rgba(E.dark,.05),Math.max(4,S/32));
}

// 科幻 HUD 标牌：切角边框 + 编号刻线 + 菱形识别块 + 状态点 + 发光条 + 扫描线。
function paintPlacard(ctx,W,H,label,sub,tint){
 const E={dark:rgbOf(P.joint),shell:rgbOf(P.shell),shellDark:rgbOf(P.shellDark),
  glow:rgbOf(P.glow),teal:rgbOf(P.teal),mint:rgbOf(P.mint),warn:rgbOf(P.amber),white:E_GLOWWHITE};
 F(ctx,0,0,W,H,'#101b26');
 for(let y=0;y<H;y+=6)F(ctx,0,y,W,1,rgba(E.glow,.045));
 GRID(ctx,0,0,W,H,32,rgba(E.teal,.06),1);
 CH(ctx,6,6,W-12,H-12,26,'#1a2a38',tint,3);
 CH(ctx,14,14,W-28,H-28,20,null,rgba(E.glow,.38),1.5);
 F(ctx,30,20,W-60,4,tint);F(ctx,30,28,W*.36,2,rgba(E.teal,.55));
 F(ctx,422,24,60,4,tint);
 TEXT(ctx,'ID / '+label,30,52,18,rgba(E.mint,.82));
 TEXT(ctx,'R-07 / ARRAY',W-160,52,15,rgba(E.shell,.42));
 // 菱形识别块
 ctx.beginPath();ctx.moveTo(62,76);ctx.lineTo(94,108);ctx.lineTo(62,140);ctx.lineTo(30,108);ctx.closePath();
 ctx.fillStyle=tint;ctx.globalAlpha=.22;ctx.fill();ctx.globalAlpha=1;
 ctx.strokeStyle=rgba(E.glow,.85);ctx.lineWidth=2;ctx.stroke();
 ctx.beginPath();ctx.moveTo(62,91);ctx.lineTo(79,108);ctx.lineTo(62,125);ctx.lineTo(45,108);ctx.closePath();
 ctx.fillStyle=rgba(E.dark,.80);ctx.fill();
 ctx.fillStyle=rgba(E.mint,.95);ctx.beginPath();ctx.arc(62,108,7,0,TAU);ctx.fill();
 // 文字内容保持完整：大号编号 + 副标题
 ctx.font='bold 78px monospace';ctx.textAlign='left';ctx.fillStyle='#ecf3f2';ctx.fillText(label,108,120);
 ctx.font='bold 23px monospace';ctx.fillStyle='#c6d8d8';ctx.fillText(sub,110,158);
 F(ctx,110,140,W-140,2,rgba(E.shellDark,.85));F(ctx,110,140,92,2,tint);
 F(ctx,110,146,120,2,rgba(E.teal,.55));
 // 状态点与编号刻线
 for(let k=0;k<3;k++){
  const col=k===0?E.mint:k===1?E.glow:E.warn;
  ctx.fillStyle=rgba(col,.20);ctx.beginPath();ctx.arc(440+k*22,166,9,0,TAU);ctx.fill();
  ctx.fillStyle=rgba(col,.92);ctx.beginPath();ctx.arc(440+k*22,166,5,0,TAU);ctx.fill();
 }
 for(let k=0;k<14;k++)F(ctx,30+k*10,H-24,5,k%3===0?8:4,rgba(E.shell,.38));
 SCAN(ctx,10,10,W-20,H-20,rgba(E.dark,.10),5);
 F(ctx,14,96,W-28,1,rgba(E.glow,.32));
}

function plate(cut){
 const p=new T.Shape();p.moveTo(-.5+cut,-.5);p.lineTo(.5-cut,-.5);p.lineTo(.5,-.5+cut);p.lineTo(.5,.5-cut);p.lineTo(.5-cut,.5);p.lineTo(-.5+cut,.5);p.lineTo(-.5,.5-cut);p.lineTo(-.5,-.5+cut);p.closePath();
 return new T.ExtrudeGeometry(p,{depth:1,bevelEnabled:false}).translate(0,0,-.5);
}
const cutPlate=plate(.090),steepPlate=plate(.20);
const gradientVertex=`varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;
const orbitFragment=`varying vec3 v;
void main(){float r=length(v.xy);float f=sin(r*13.0)*.12+sin(r*4.4)*.18;float edge=smoothstep(20.,21.3,r)*(1.-smoothstep(25.4,27.,r));float gap=1.-.83*exp(-17.*abs(r-23.));vec3 c=mix(vec3(.16,.36,.43),vec3(.42,.63,.61),.5+f);gl_FragColor=vec4(c,edge*gap*.59);}`;
const gradientFragment=`varying vec3 v;
void main(){vec3 d=normalize(v);float up=smoothstep(-.2,.67,d.y);float band=exp(-7.0*abs(d.y-.08));float sun=pow(max(0.0,dot(d,normalize(vec3(.76,.23,-.42)))),19.0);
vec3 c=mix(vec3(.052,.099,.122),vec3(.011,.023,.048),up)+band*vec3(.10,.19,.20)+sun*vec3(.42,.34,.24);
gl_FragColor=vec4(c,1.0);}`;
const planetFragment=`varying vec3 v;
void main(){vec3 n=normalize(v);vec3 l=normalize(vec3(-.72,.52,.12));float diffuse=smoothstep(-.14,.76,dot(n,l));
float b=sin(n.y*39.0+sin(n.x*7.0)*.85+sin(n.z*5.0)*.66)*.5+.5;float broad=sin(n.y*12.0+sin(n.z*8.0)*.28)*.5+.5;
vec3 surface=mix(vec3(.16,.36,.44),vec3(.65,.76,.72),.19+.37*b+.35*broad);gl_FragColor=vec4(surface*(.18+.82*diffuse),1.0);}`;

export function buildRelayScene(root,world){
 const own=root.userData.disposable,batches=new Map(),p=new T.Vector3(),s=new T.Vector3(),q=new T.Quaternion(),e=new T.Euler(),mx=new T.Matrix4(),ax=new T.Vector3();
 // 贴图创建放在函数内，Node / 无 document 环境返回 null，材质回落到纯色（无异常、无泄漏）。
 function tx(kind,size,base){
  if(!canvasOK())return null;
  let cv,ctx;
  try{cv=document.createElement('canvas');cv.width=cv.height=size;ctx=cv.getContext('2d');}catch{return null;}
  if(!ctx||typeof ctx.fillRect!=='function'||typeof ctx.beginPath!=='function')return null;
  try{paintRelay(ctx,size,kind,base);}catch{return null;}
  const t=new T.CanvasTexture(cv);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;t.needsUpdate=true;
  own.push(t);return t;
 }
 const m={orbit:new T.ShaderMaterial({vertexShader:gradientVertex,fragmentShader:orbitFragment,side:T.DoubleSide,transparent:true,depthWrite:false,toneMapped:false})};
 for(const [key,sp] of Object.entries(SPEC)){
  const map=tx(sp.kind,sp.size,sp.color);
  if(sp.emissive!==undefined)m[key]=lit(sp.color,sp.intensity,map);
  else m[key]=standard(sp.color,sp.rough,sp.metal,map);
 }
 Object.values(m).forEach(a=>own.push(a));
 function add(g,mat,x,y,z,w,h,d,rx=0,ry=0,rz=0){
  const key=mat;let list=batches.get(key);if(!list){list=[];batches.set(key,list);}
  const geo=g.index?g.toNonIndexed():g.clone();mx.compose(p.set(x,y,z),q.setFromEuler(e.set(rx,ry,rz)),s.set(w,h,d));geo.applyMatrix4(mx);list.push(geo);
 }
 function beam(mat,a,b,w,d=w){
  const geo=box.toNonIndexed();p.fromArray(a);ax.fromArray(b).sub(p);const len=ax.length();p.addScaledVector(ax,.5);q.setFromUnitVectors(yAxis,ax.normalize());mx.compose(p,q,s.set(w,len,d));geo.applyMatrix4(mx);
  const list=batches.get(mat)??[];list.push(geo);batches.set(mat,list);
 }
 const B=(mat,...v)=>add(box,mat,...v),P=(mat,...v)=>add(cutPlate,mat,...v),H=(mat,...v)=>add(steepPlate,mat,...v);
 const frame=(geometry,material)=>{const object=new T.Mesh(geometry,material);root.add(object);return object;};
 let shadowMap=null;
 if(canvasOK()){
  try{
   const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=64;
   const shadowCtx=shadowCanvas.getContext('2d');
   if(shadowCtx&&typeof shadowCtx.createRadialGradient==='function'&&typeof shadowCtx.fillRect==='function'){
    const falloff=shadowCtx.createRadialGradient(32,32,8,32,32,32);
    falloff.addColorStop(0,'rgba(12,16,24,.56)');falloff.addColorStop(.61,'rgba(12,16,24,.27)');falloff.addColorStop(1,'rgba(12,16,24,0)');
    shadowCtx.fillStyle=falloff;shadowCtx.fillRect(0,0,64,64);
    shadowMap=new T.CanvasTexture(shadowCanvas);
   }
  }catch{shadowMap=null;}
 }
 const groundShade=flat(shadowMap?0xffffff:0x18212d,shadowMap?{map:shadowMap,transparent:true,depthWrite:false}:{transparent:true,opacity:.22,depthWrite:false});
 own.push(groundShade);if(shadowMap)own.push(shadowMap);
 const groundPlane=new T.PlaneGeometry();
 const sky=frame(new T.SphereGeometry(123,24,12),new T.ShaderMaterial({vertexShader:gradientVertex,fragmentShader:gradientFragment,side:T.BackSide,depthWrite:false,toneMapped:false}));own.push(sky.material);sky.renderOrder=-3;sky.name='relay-sky';
 const planet=frame(new T.SphereGeometry(18,32,16),new T.ShaderMaterial({vertexShader:gradientVertex,fragmentShader:planetFragment,toneMapped:false}));own.push(planet.material);planet.position.set(27,15,-77);planet.name='relay-planet';
 const orbit=frame(new T.RingGeometry(20,27,64),m.orbit);orbit.material.side=T.DoubleSide;orbit.position.copy(planet.position);orbit.rotation.set(1.32,.30,-.21);
 let seed=74;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const stars=[];for(let i=0;i<224;i++){const phase=rand()*Math.PI*2,y=.13+rand()*.86,r=Math.sqrt(1-y*y);stars.push(Math.cos(phase)*r*111,y*111,Math.sin(phase)*r*111);}
 const starGeo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(stars,3)),starMat=new T.PointsMaterial({color:0xbfe6e0,size:1.05,sizeAttenuation:false,transparent:true,opacity:.63,depthWrite:false,fog:false,toneMapped:false});own.push(starMat);root.add(new T.Points(starGeo,starMat));

 // The pedestrian deck uses broad calm fields; brighter lines only mark decisions.
 B(m.deck,0,-.20,0,48,.40,52);
 B(m.lane,0,.008,0,10,.016,37.2);
 for(const side of [-1,1]){
  B(m.rubber,side*22.63,.011,0,2.56,.019,50.7);
  B(m.shadow,side*16.9,.010,0,7.7,.014,46);
  for(const x of [5.05,13.02,20.70])B(m.rubber,side*x,.016,0,.064,.017,45.2);
  for(const z of [-20,-13,-6,1,8,15,22]){
   B(m.shadow,side*9.03,.016,z,7.85,.011,.045);
   B(m.lane,side*16.87,.020,z,7.6,.012,.06);
  }
  for(const z of [-15.7,-8.2,8.2,15.7]){
   B(m.porcelain,side*6.12,.021,z,1.7,.012,.072);
   B(m.porcelain,side*6.94,.020,z-.59,.072,.010,1.24);
  }
  B(side>0?m.blue:m.red,0,.020,side*21.83,7.8,.017,6.55);
  for(const x of [-3.7,3.7])B(m.porcelain,x,.034,side*21.8,.12,.013,5.7);
  for(let i=0;i<6;i++)B(m.warm,(i-2.5)*.38,.027,side*17.66,.23,.018,.24,0,side*.57);
 }

 for(const b of world.parts){
  const {art,x,y,z,w,h,d}=b;if(!art)continue;
  if(['corePlinth','module','console','gatePost'].includes(art))add(groundPlane,groundShade,x,.039,z,w+.7,d+.75,1,-Math.PI/2);
  if(art==='corePlinth'){
   P(m.housing,x,y,z,w,h,d);B(m.rubber,x,.57,z,w*.87,.065,d*.87);
   for(const side of [-1,1]){
    B(m.amber,0,.61,side*2.795,4.62,.055,.038);
    B(m.warm,side*3.55,.36,0,.06,.24,3.6);
    // 分层装甲裙板、切角卡扣、青色发光条与琥珀警示刻线
    P(m.steel,x,y+.20,z+side*(d*.5-.035),w*.90,.30,.075);
    for(const u of [-2.55,0,2.55]){H(m.porcelain,x+u,y+.20,z+side*(d*.5+.015),.26,.26,.045,0,0,Math.PI/4);B(m.cyan,x+u,y+.20,z+side*(d*.5+.045),.30,.045,.03);}
    for(let k=-3;k<=3;k++)B(k%2?m.warm:m.shadow,x+k*.62,y-.21,z+side*(d*.5+.012),.34,.055,.03);
    B(m.porcelain,side*(w*.5-.03),y+.18,0,.07,.30,d*.72);
   }
  }else if(art==='coreBlock'){
   P(m.steel,x,y,z,w,h,d);B(m.housing,x,2.12,z,w*.89,.11,d*.8);
   for(const side of [-1,1]){
    P(m.shadow,0,1.41,side*2.12,3.65,.91,.06);P(m.porcelain,0,1.41,side*2.16,3.42,.72,.075);
    B(m.lane,0,1.38,side*2.21,1.56,.21,.035);
    for(const u of [-1.58,1.58])B(m.cyan,u,1.4,side*2.213,.064,.18,.025);
    // 菱形青色识别块、散热缝、琥珀警示带与切角卡扣
    H(m.cyan,0,1.41,side*2.238,.24,.24,.04,0,0,Math.PI/4);
    for(let k=-2;k<=2;k++)B(m.shadow,k*.62,1.05,side*2.232,.30,.045,.03);
    for(const u of [-2.05,2.05]){B(m.warm,u,1.98,side*2.232,.48,.055,.03);H(m.steel,u,1.41,side*2.232,.20,.20,.035,0,0,Math.PI/4);}
    B(m.porcelain,0,2.12,side*1.72,w*.80,.05,.05);
   }
  }else if(art==='module'||art==='console'){
   const tall=art==='module',coat=tall?m.porcelain:m.steel;
   P(m.shadow,x,y,z,w,h,d);
   P(coat,x,y+.05,z,w*1.006,h*.83,d*1.006);
   B(m.rubber,x,.14,z,w*.98,.17,d*1.014);
   for(const side of [-1,1]){
    P(m.housing,x,y-.06,z+side*d*.505,w*.74,h*.61,.068);
    B(tall?m.bay:m.glass,x,y+(tall?.02:.10),z+side*(d*.505+.051),w*.61,h*.27,.043);
    for(let k=0;k<3;k++)B(m.shadow,x+(k-1)*w*.18,y-h*.16,z+side*(d*.505+.055),w*.097,.059,.028);
    if(tall)B(m.warm,x,y+h*.33,z+side*d*.51,w*.77,.12,.048);
    else B(m.porcelain,x,y+h*.264,z+side*d*.506,w*.60,.058,.052);
    // 面板切角卡扣、散热缝、琥珀警示刻线与菱形识别
    for(let k=0;k<4;k++)B(m.shadow,x+(k-1.5)*w*.15,y+h*.08,z+side*(d*.505+.075),w*.065,.042,.026);
    H(tall?m.cyan:m.amber,x,y+h*.10,z+side*(d*.505+.085),.20,.20,.035,0,0,Math.PI/4);
    for(const u of [-w*.30,w*.30])B(m.amber,x+u,y-h*.30,z+side*(d*.505+.075),w*.14,.05,.026);
   }
   for(const side of [-1,1]){
    P(m.housing,x+side*w*.507,y-.03,z,d*.72,h*.64,.09,0,side*Math.PI/2);
    B(m.bay,x+side*w*.532,y+.03,z,.065,h*.35,d*.61);
    for(let k=-2;k<=2;k++)B(m.shadow,x+side*w*.549,y-h*.11,z+k*d*.095,.04,.045,d*.061);
    if(tall)B(m.warm,x+side*w*.55,y+h*.25,z,.036,.115,d*.56);
    // 侧面分层卡扣与散热格栅
    H(m.porcelain,x+side*(w*.532+.012),y+.03,z,.22,.22,.045,0,side*Math.PI/2,Math.PI/4);
    for(let k=0;k<3;k++)B(m.shadow,x+side*(w*.549+.01),y+h*.16,z+(k-1)*d*.18,.026,.05,d*.09);
    B(m.cyan,x+side*(w*.549+.012),y-h*.28,z,.026,.05,d*.44);
   }
   if(!tall){P(m.housing,x,h-.02,z,w*.90,.106,d*.79);B(m.glass,x,h+.038,z,w*.56,.027,d*.46);}
  }else if(art==='gatePost'){
   H(m.steel,x,y,z,w,h,d);P(m.porcelain,x,y+.13,z,w*.82,h*.82,d*1.025);
   const inside=x-Math.sign(x)*w*.38;
   B(m.housing,inside,y,z,w*.20,h*.76,d*1.06);
   for(const side of [-1,1])B(m.white,inside,y+.22,z+side*d*.543,.075,h*.57,.044);
   // 门柱：分层壳体卡扣、散热缝、琥珀警示与菱形识别
   P(m.housing,x,y-.30,z,w*.86,.26,d*1.035);
   for(const side of [-1,1]){
    H(m.steel,x,y+h*.30,z+side*(d*.5+.02),.26,.26,.04,0,0,Math.PI/4);
    for(let k=0;k<4;k++)B(m.shadow,x,y-.10+k*.24,z+side*(d*.5+.025),w*.32,.036,.026);
    B(m.amber,x,y-h*.36,z+side*(d*.5+.01),w*.58,.06,.035);
    B(m.cyan,x,y+h*.38,z+side*(d*.5+.025),w*.34,.045,.03);
   }
  }else if(art==='gateHeader'){
   const side=Math.sign(z);P(m.porcelain,x,y,z,w,h,d);B(m.shadow,x,y-.24,z,w*.82,.12,d*1.035);
   B(m.white,x,y-h*.48,z,w*.8,.041,d*.48);
   for(const x of [-1,1])beam(m.steel,[x*4.49,4.51,z],[x*5.69,3.04,z],.44,.97);
   for(const x of [-2.6,2.6])B(m.warm,x,y+.22,z+side*(d/2+.017),.87,.095,.04);
   // 门楣：琥珀警示斜刻、青色发光条、切角识别块（高度仍限制在原有门楣轮廓内）
   B(m.cyan,x,y+.30,z+side*(d/2+.018),3.4,.038,.03);
   for(const u of [-3.5,-2.4,2.4,3.5])B(m.warm,u,y+.06,z+side*(d/2+.019),.44,.07,.03);
   for(const u of [-4.1,4.1])H(m.steel,u,y,z+side*(d/2+.02),.26,.26,.045,0,0,Math.PI/4);
   for(let k=-3;k<=3;k++)B(m.shadow,k*.82,y-.10,z+side*(d/2+.021),.30,.035,.026);
  }else if(art==='canopy'){
   const side=Math.sign(x);P(m.shadow,x,y,z,w,h,d);
   B(m.warm,side*18.01,y-.07,z,.16,.23,3.75);B(m.white,x,y-.15,z,3.5,.06,.16);
   // 顶棚：切角装甲卡扣、散热缝与琥珀/青色识别条
   P(m.steel,x,y+.02,z,w*.86,.11,d*.86);
   for(const u of [-1.2,0,1.2])H(m.porcelain,x,y+.10,z+u,.24,.24,.045,0,0,Math.PI/4);
   for(let k=-2;k<=2;k++)B(m.shadow,x,y-.03,z+k*.62,w*.38,.03,.10);
   B(m.cyan,x,y-.09,z+side*.9,2.4,.04,.045);B(m.amber,x,y-.09,z-side*.9,2.4,.04,.045);
  }else if(art==='endWall'){
   const side=Math.sign(z);B(m.bay,0,1.87,z,w,3.74,d);
   B(m.housing,0,6.75,z,w,.9,d);
   for(let j=-3;j<=3;j++){
    const x=j*6.9;P(m.steel,x,2.15,z-side*.40,6.52,3.15,.38);
    P(j===0?(side>0?m.blue:m.red):m.shadow,x,1.91,z-side*.619,5.70,2.24,.12);
    B(m.porcelain,x,3.22,z-side*.69,4.84,.19,.075);
    if(j!==0)for(let k=-2;k<=2;k++)B(m.rubber,x+k*.43,1.14,z-side*.695,.23,.48,.10);
    B(m.housing,x-3.45,4.86,z,.55,5.1,1.02);
    // 端墙：散热格栅、琥珀警示刻线、切角卡扣与青色识别
    for(let k=-2;k<=2;k++)B(m.shadow,x+k*.72,2.62,z-side*.705,.34,.045,.03);
    B(j===0?m.cyan:m.amber,x,3.43,z-side*.705,2.10,.045,.03);
    H(m.steel,x+2.72,2.15,z-side*.708,.26,.26,.04,0,0,Math.PI/4);
    B(m.porcelain,x-3.45,4.86,z-side*.53,.42,4.4,.05);
    for(let k=0;k<4;k++)B(m.warm,x-3.45,2.9+k*.95,z-side*.56,.30,.055,.03);
   }
  }else if(art==='gallery'){
   const side=Math.sign(x);B(m.bay,x,1.34,z,w,2.68,d);
   B(m.housing,x,6.36,z,.94,1.44,d);
   for(const at of [-22,-14,-6,2,10,18,25]){
    P(m.porcelain,x-side*.43,1.84,at,5.96,2.45,.21,0,-side*Math.PI/2);
    P(m.housing,x-side*.61,1.22,at,5.62,.86,.19,0,-side*Math.PI/2);
    B(m.steel,x-side*.13,3.10,at-3.65,.72,6.22,.45);
    beam(m.housing,[x-side*.30,2.6,at+2.6],[x-side*.30,5.6,at+3.31],.30,.36);
    if(Math.abs(at)<22)B(m.white,x-side*.91,4.4,at,.094,.082,2.9);
    // 画廊：切角卡扣、散热缝、琥珀警示与菱形识别（左右对称）
    H(m.steel,x-side*(.66),2.55,at-2.6,.24,.24,.05,0,-side*Math.PI/2,Math.PI/4);
    for(let k=0;k<4;k++)B(m.shadow,x-side*(.68),1.62,at-2.2+k*.70,.028,.05,.42);
    B(m.amber,x-side*(.94),2.92,at,.05,.065,2.10);
    B(m.cyan,x-side*(.95),1.05,at,.05,.045,3.6);
    if(Math.abs(at)<22)B(m.porcelain,x-side*(.52),3.08,at+2.85,.10,.28,.28);
    if(side<0&&Math.abs(at)<20){
     P(m.shadow,x+.39,4.40,at-.32,5.42,2.28,.27,0,Math.PI/2);
     for(let fin=0;fin<5;fin++)B(m.housing,x+.59,3.68+fin*.35,at-.32,.17,.106,4.67);
     B(m.amber,x+.69,5.29,at-.32,.049,.063,1.98);
    }else if(side>0&&Math.abs(at)<20){
     B(m.steel,x-.50,3.24,at-.32,.43,.18,5.35);
     B(m.bay,x-.73,3.33,at-.32,.088,.072,4.72);
    }
   }
  }
 }

 // The relay antenna, its load-bearing cradle and a sparse equipment layer.
 for(const side of [-1,1]){
  beam(m.porcelain,[side*2.99,1.73,.81],[side*2.20,3.65,.18],.43,.82);
  beam(m.porcelain,[side*2.99,1.73,-.81],[side*2.20,3.65,-.18],.43,.82);
  beam(m.housing,[side*2.45,2.04,-.54],[side*2.52,3.78,0],.37,.52);
  // 天线托架：分层卡扣、散热缝、琥珀警示与青色识别
  P(m.steel,side*2.99,1.73,0,.92,.26,2.20,0,side*.24);
  for(const u of [-.72,.72]){H(m.porcelain,side*2.99,2.02,u,.26,.26,.06,0,side*Math.PI/2,Math.PI/4);B(m.cyan,side*2.99,2.02,u,.16,.05,.16);}
  for(let k=-2;k<=2;k++)B(m.shadow,side*2.99,1.40,k*.42,.48,.04,.20);
  B(m.warm,side*2.20,3.65,0,.42,.08,.42);
  for(const z of [-12,12]){
   beam(m.steel,[side*23.0,6.3,z],[side*12.0,8.25,z],.42,.45);
   beam(m.housing,[side*23,8.65,z],[side*12.0,8.25,z],.29,.36);
   beam(m.housing,[side*18.5,7.1,z],[side*19,8.49,z],.18,.25);
   B(m.white,side*13.72,7.91,z,.98,.052,.20);
   // 支撑臂：切角装甲、散热缝、琥珀警示条
   P(m.porcelain,side*17.8,7.75,z,1.30,.44,.52,0,0,side*.18);
   B(m.amber,side*17.8,7.98,z,1.06,.05,.16);
   for(let k=0;k<3;k++)B(m.shadow,side*(16.2+k*1.1),8.10,z,.42,.04,.20);
   H(m.steel,side*13.2,8.18,z,.24,.24,.10,0,side*Math.PI/2,Math.PI/4);
  }
 }
 const segments=40,cy=5.55,rad=3.40;
 for(let i=0;i<segments;i++){
  const a=i*Math.PI*2/segments,cs=Math.cos(a),sn=Math.sin(a),tw=Math.PI/segments;
  H(i%10<7?m.porcelain:m.steel,cs*rad,cy+sn*rad,0,.69,2*rad*Math.tan(tw)*.978,1.13,0,0,a);
  B(m.housing,cs*(rad-.24),cy+sn*(rad-.24),0,.178,2*(rad-.24)*Math.tan(tw)*1.01,1.19,0,0,a);
  for(const side of [-1,1]){
   B(i%10===0?m.warm:m.shadow,cs*(rad+.11),cy+sn*(rad+.11),side*.561,.22,2*(rad+.11)*Math.tan(tw)*.89,.074,0,0,a);
   if(i%10!==0)B(m.cyan,cs*(rad-.163),cy+sn*(rad-.163),side*.593,.061,2*(rad-.16)*Math.tan(tw)*.93,.052,0,0,a);
   // 环阵：分层装甲卡扣、散热缝、菱形青色识别与琥珀警示
   if(i%5===0){
    P(m.steel,cs*(rad+.32),cy+sn*(rad+.32),0,.32,2*(rad+.32)*Math.tan(tw)*.80,.22,0,0,a);
    B(m.warm,cs*(rad+.47),cy+sn*(rad+.47),0,.11,.12,.09,0,0,a);
   }
   if(i%4===0)B(m.shadow,cs*(rad+.23),cy+sn*(rad+.23),side*.44,.10,.12,.34,0,0,a);
   if(i%10===3)H(m.cyan,cs*(rad+.14),cy+sn*(rad+.14),side*.60,.20,.20,.045,0,0,a+Math.PI/4);
   if(i%10===8)B(m.porcelain,cs*(rad+.05),cy+sn*(rad+.05),side*.578,.26,.055,.035,0,0,a);
  }
 }
 const yoke=frame(new T.TorusGeometry(1.40,.052,7,36),m.warm);yoke.position.y=cy;yoke.rotation.set(.38,.47,-.18);
 const rotor=new T.Group();rotor.name='relay-rotor';rotor.position.y=cy;root.add(rotor);
 const spin=new T.Mesh(new T.TorusGeometry(1.06,.038,6,32),m.cyan),hub=new T.Mesh(new T.OctahedronGeometry(1),m.steel),signal=new T.Mesh(new T.OctahedronGeometry(.41),m.white);
 spin.rotation.set(.32,1.06,.41);hub.scale.set(.53,1.06,.53);signal.scale.set(1.13,.65,1.12);rotor.add(spin,hub,signal);
 // 转子细节随 tick 旋转：沿用现有 B/P/H 同构的合批，仅新增 3 个材质批次。
 const rotorBatches=new Map();
 const rAdd=(g,mat,x,y,z,w,h,d,rx=0,ry=0,rz=0)=>{
  const geo=g.index?g.toNonIndexed():g.clone();mx.compose(p.set(x,y,z),q.setFromEuler(e.set(rx,ry,rz)),s.set(w,h,d));geo.applyMatrix4(mx);
  const list=rotorBatches.get(mat)??[];list.push(geo);rotorBatches.set(mat,list);
 };
 for(let k=0;k<8;k++){
  const a=k*TAU/8,c=Math.cos(a),sn2=Math.sin(a);
  rAdd(box,m.warm,c*1.06,sn2*1.06,0,.16,.16,.14,0,0,a);
  rAdd(steepPlate,m.cyan,c*.78,sn2*.78,.18,.20,.20,.06,0,0,a+Math.PI/4);
 }
 for(const side of [-1,1]){
  rAdd(box,m.porcelain,0,0,side*.58,.30,.30,.10,0,0,Math.PI/4);
  rAdd(box,m.warm,0,side*.86,0,.24,.10,.24);
 }
 for(const [mat,list] of rotorBatches){
  const geometry=mergeGeometries(list);for(const g of list)g.dispose();geometry.computeBoundingSphere();rotor.add(new T.Mesh(geometry,mat));
 }

 function placard(x,y,z,angle,w,h,label,sub,tint){
  let map=null;
  if(canvasOK()){
   try{
    const c=document.createElement('canvas');c.width=512;c.height=192;const ctx=c.getContext('2d');
    if(ctx&&typeof ctx.fillRect==='function'&&typeof ctx.beginPath==='function'){
     paintPlacard(ctx,512,192,label,sub,tint);
     map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;own.push(map);
    }
   }catch{map=null;}
  }
  const material=flat(map?0xffffff:0x1c2633,map?{map}:{});own.push(material);
  const surface=frame(new T.PlaneGeometry(w,h),material);surface.position.set(x,y,z);surface.rotation.y=angle;
 }
 for(const side of [-1,1]){
  const a=side>0?0:Math.PI,tint=side>0?'#80d0e7':'#e18673';
  placard(0,4.63,side*17.50,a,3.10,.57,'R-07','RELAY ARRAY',tint);
  placard(0,2.37,side*25.65,-a+Math.PI,4.22,1.51,side>0?'A / 01':'B / 02','AIRLOCK',tint);
  placard(0,1.65,side*2.24,a,2.3,.31,'R-07','SIGNAL CONTROL','#b6b69e');
  placard(side*-6.85,1.54,side*8.94,a,1.48,.54,'S-03','COOLANT','#c39b6d');
  placard(side*23.55,2.01,side*10,-side*Math.PI/2,3.18,1.09,side>0?'E / 01':'W / 02',side>0?'OBSERVATION':'SERVICE','#c39b6d');
 }
 groundPlane.dispose();
 for(const [material,list] of batches){
  const geometry=mergeGeometries(list);for(const g of list)g.dispose();geometry.computeBoundingSphere();const object=frame(geometry,material);object.receiveShadow=true;
 }
 return {tick(time,low){rotor.rotation.y=low?.28:time*.36;rotor.rotation.z=low?.15:.15+Math.sin(time*.57)*.15;}};
}
