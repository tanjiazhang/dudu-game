// 前沿掩体原型库：12 个原型按 5 类主题分族，全部由轴对齐盒组合；零 import、纯函数 + ctx、顶层无 DOM/window 逻辑。
// 约定：add(x,y,z,w,h,d,kind,opts) 的 y 为盒中心、w/h/d 为全尺寸；每个部件先经 can(f,x,z,w,d) 过滤。
// 带 tier 的部件一律 h=H[tier]、y=F(f)+H[tier]/2；堆叠上层写 base=F(f)，使 top-base 精确等于 H[tier]。
// kind 只用共享契约的 barrier/slit/container/grate，以及既有 pillar/trim/deck/belt/mark/sand/crate。
// 主题子族：sci-fi 射击孔与网面、industrial 集装箱与门架、urban 矮墙链与通道、ruins 下沉位与箱组、outdoor 野战台与折线墙。
export const COVER_KIT_PROTOTYPES=Object.freeze([
 'zigzag-low','tactical-wall-chain','embrasure','stacked-crates','container-block',
 'container-lane','gate-frame','lattice-fence','trench-pit','firing-plinth','pad-ring','breakable-cache'
]);
const FAMILIES=Object.freeze({
 'sci-fi':Object.freeze(['zigzag-low','embrasure','lattice-fence','firing-plinth','container-block','pad-ring']),
 industrial:Object.freeze(['container-block','container-lane','gate-frame','breakable-cache','tactical-wall-chain','pad-ring']),
 urban:Object.freeze(['tactical-wall-chain','gate-frame','container-lane','breakable-cache','zigzag-low','pad-ring']),
 ruins:Object.freeze(['zigzag-low','trench-pit','stacked-crates','breakable-cache','tactical-wall-chain','pad-ring']),
 outdoor:Object.freeze(['trench-pit','stacked-crates','zigzag-low','lattice-fence','firing-plinth','pad-ring'])
});
const SMALL=Object.freeze(['zigzag-low','trench-pit','breakable-cache','lattice-fence','firing-plinth']);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const bodyOf=fam=>fam.filter(n=>n!=='pad-ring');

export function buildCoverKit(bp,ctx){
 const {add,can,H,F,R,seed,site,shape,hx,hz,L,theme,padMap,cfg}=ctx;
 const legacy=Array.isArray(ctx.parts)?ctx.parts:[]; // 已有实心结构只读快照，避免新掩体压住旧墙/旧掩体或堵死射击孔
 const fam=FAMILIES[theme]??FAMILIES['sci-fi'],body=bodyOf(fam);
 const s=(seed>>>0)+String(bp?.key??'').length,MAX=38,TARGET=29+(cfg?.final?2:0);
 let count=0,seq=0,cur=0,pending=[];
 const placed=[];
 // 角度/朝向/尺寸全部来自 R(i)（由 hash(key) 派生的确定性随机）；site/shape 只做朝向偏置。
 const optsOf=ri=>({ri,u:R(100+ri),v:R(200+ri),dir:R(300+ri)<.5?-1:1,side:R(400+ri)<.5?-1:1,
  swap:(site==='road'||shape==='long')?R(500+ri)<.7:R(500+ri)<.35,three:R(600+ri)<.55});
 const clash=(f,x,z,w,d)=>placed.some(p=>p.f===f&&Math.abs(x-p.x)<(w+p.w)/2-.02&&Math.abs(z-p.z)<(d+p.d)/2-.02);
 const box=(f,x,y,z,w,h,d,kind,opts={})=>{
  if(count>=MAX||!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(z)||!(w>0&&h>0&&d>0))return null;
  if(f<0||f>=L||!can(f,x,z,w,d))return null;
  if(y-h/2<-.5||y+h/2>(L-1)*4+3.6)return null;
  if(Math.abs(x)+w/2>hx-.5||Math.abs(z)+d/2>hz-.5)return null;
  if(clash(f,x,z,w,d))return null;
  if(opts.solid!==false&&legacy.some(b=>b.solid!==false
   &&Math.abs(x-b.x)<(w+b.w)/2-.02&&Math.abs(z-b.z)<(d+b.d)/2-.02
   &&y-h/2<b.y+b.h/2-.02&&y+h/2>b.y-b.h/2+.02))return null;
  const q={f,x,y,z,w,h,d,kind,opts,inst:cur};pending.push(q);return q;
 };
 const tierBox=(f,x,z,w,d,kind,tier,extra)=>box(f,x,F(f)+H[tier]/2,z,w,H[tier],d,kind,{tier,...extra});

 const P={
  // 1. L/折线矮掩体：2-3 段 .8 高 barrier 首尾接成折角，段间错开 .02 避免共面。档位 prone。
  'zigzag-low'(f,x,z,o){
   const W=3.2+o.u*.9,D=2.5+o.v*.8,t=.55;
   tierBox(f,x,z,W,t,'barrier','prone');
   const ex=x+o.dir*(W/2-t/2),ez=z+o.side*(D/2-t/2)+.02;
   tierBox(f,ex,ez,t,D,'barrier','prone');
   if(o.three)tierBox(f,ex-o.dir*W*.275,ez+o.side*(D/2-t/2)+.02,W*.55,t,'barrier','prone');
  },
  // 2. 战术矮墙链：3-4 段短 barrier(prone) + 每两米一根不带 tier 的 pillar。
  'tactical-wall-chain'(f,x,z,o){
   const n=3+(o.u>.55?1:0),gap=2.2+o.v*.7;
   for(let k=0;k<n;k++)tierBox(f,x+o.dir*(k-(n-1)/2)*gap,z+(k%2?.02:-.02),1.5+o.u*.4,.55,'barrier','prone');
   for(let k=0;k<n;k+=2)box(f,x+o.dir*(k-(n-1)/2)*gap,F(f)+.95,z,.34,1.9,.34,'pillar');
  },
  // 3. 带射击孔站姿掩体：左右两块 slit(stand) + 上部 pillar + trim 顶梁，中间 >=1.2m 真空隙。
  embrasure(f,x,z,o){
   const W=3.3+o.u*.5,gap=1.2+o.v*.35,panel=(W-gap)/2,d=.7;
   for(const sg of [-1,1])tierBox(f,x+sg*(gap/2+panel/2),z,panel,d,'slit','stand');
   for(const sg of [-1,1])box(f,x+sg*(W/2-.25),F(f)+2.25,z,.5,.8,d,'pillar');
   box(f,x,F(f)+2.78,z,W,.18,d,'trim',{solid:false});
  },
  // 4. 可攀爬箱组：下层 sand(prone)，上层 crate(stand,base=F(f))，四周内缩 .35 >= .32。
  'stacked-crates'(f,x,z,o){
   const lw=2.3+o.u*.5,ld=1.9+o.v*.4,h=H.stand-H.prone;
   tierBox(f,x,z,lw,ld,'sand','prone');
   box(f,x,F(f)+H.prone+h/2,z,lw-.7,h,ld-.7,'crate',{tier:'stand',base:F(f)});
  },
  // 5. 集装箱大掩体：container(stand) w 3.2-4.0、d 2.0-2.6 + 实心顶沿贴片。
  'container-block'(f,x,z,o){
   const W=3.2+o.u*.8,D=2.0+o.v*.6;
   tierBox(f,x,z,W,D,'container','stand');
   box(f,x,F(f)+H.stand+.08,z,W-.3,.08,D-.3,'trim',{solid:false});
  },
  // 6. 双箱通道：两集装箱并排留 .6-.9 实缝，地面 mark 标出通道（solid:false）。均为 stand。
  'container-lane'(f,x,z,o){
   const gap=.6+o.u*.3,W=2.3+o.v*.7,D=2.0+o.v*.5;
   if(o.swap){
    for(const sg of [-1,1])tierBox(f,x,z+sg*(D+gap)/2,W,D,'container','stand');
    box(f,x,F(f)+.02,z,W,.04,gap,'mark',{solid:false});
   }else{
    for(const sg of [-1,1])tierBox(f,x+sg*(W+gap)/2,z,W,D,'container','stand');
    box(f,x,F(f)+.02,z,gap,.04,D,'mark',{solid:false});
   }
  },
  // 7. 门框通道：两根 pillar + 一根 trim 顶梁（底面 2.24 > 1.85），中间 2.0-2.6m 通行口。
  'gate-frame'(f,x,z,o){
   const span=1.3+o.u*.3,pw=.6,pd=.6;
   for(const sg of [-1,1])box(f,x+sg*span,F(f)+1.1,z,pw,2.2,pd,'pillar');
   box(f,x,F(f)+2.35,z,2*span+pw,.22,pd,'trim',{solid:false});
  },
  // 8. 镂空栅栏：grate 薄网面 solid:false，实心细柱用 barrier(crouch) 承担碰撞。
  'lattice-fence'(f,x,z,o){
   const step=1.6+o.u*.4,n=2+(o.v>.5?1:0);
   for(let k=0;k<n;k++)box(f,x+o.dir*(k-(n-1)/2)*step,F(f)+.95,z,step-.1,1.7,.06,'grate',{solid:false});
   for(let k=0;k<=n;k++)tierBox(f,x+o.dir*(k-n/2)*step,z,.22,.22,'barrier','crouch');
  },
  // 9. 下沉射击位：三面 barrier(prone) 围出凹位 + belt 地面贴片 solid:false。
  'trench-pit'(f,x,z,o){
   const W=2.7+o.u*.5,D=2.3+o.v*.4,t=.5;
   for(const sg of [-1,1])tierBox(f,x+sg*(W/2-t/2),z,t,D,'barrier','prone');
   tierBox(f,x,z+o.side*(D/2-t/2),W,t,'barrier','prone');
   box(f,x,F(f)+.02,z,W-.6,.04,D-.6,'belt',{solid:false});
  },
  // 10. 高台射击平台：sand(prone) 底座 + deck 薄板（顶面 F(f)+.96、宽 2.0）+ slit(stand) 挡板。
  'firing-plinth'(f,x,z,o){
   tierBox(f,x,z,2.1,1.7,'sand','prone');
   box(f,x,F(f)+.88,z,2.0,.16,1.6,'deck');
   tierBox(f,x,z+o.side*1.3,1.8,.35,'slit','stand');
  },
  // 11. 终端环：以 padMap 的 main/supply/vent 为圆心，环半径 2.8-3.9，按 theme 子族挑 3-4 个原型；can() 的 1.2m 保留区生效。
  'pad-ring'(f,x,z,o){
   const pads=[...(padMap??[])].filter(([k])=>k==='main'||k==='supply'||k==='vent')
    .map(([,q])=>({x:q.x,z:q.z,f:clamp(q.f|0,0,L-1)}))
    .filter(q=>Number.isFinite(q.x)&&Number.isFinite(q.z));
   if(!pads.length)return;
   const c=pads[Math.floor(R(7000+o.ri)*pads.length)%pads.length];
   const n=3+(R(7100+o.ri)>.5?1:0),base=2*Math.PI*R(7200+o.ri);
   for(let k=0;k<n;k++){
    const a=base+2*Math.PI*k/n,rr=2.8+1.1*R(7300+o.ri*13+k);
    const name=body[(k+Math.floor(R(7400+o.ri)*body.length))%body.length];
    P[name](c.f,c.x+Math.cos(a)*rr,c.z+Math.sin(a)*rr,optsOf(7500+o.ri*13+k));
   }
  },
  // 12. 可破坏掩体：container 或 barrier(crouch) 带 hp 60..120、solid:true + mark 贴片。
  'breakable-cache'(f,x,z,o){
   const hp=60+Math.floor(R(8000+o.ri)*61);
   if(o.u>.5)tierBox(f,x,z,2.2,1.5,'container','crouch',{hp,solid:true});
   else tierBox(f,x,z,2.6,.6,'barrier','crouch',{hp,solid:true});
   box(f,x,F(f)+H.crouch+.05,z,1.2,.05,.5,'mark',{solid:false});
  }
 };
 // 原型原子提交：一次尝试的部件先入 pending，整组达标才交给 add，避免留下半截掩体或超过密度上限。
 const attempt=(name,f,x,z,o)=>{
  if(count>=MAX)return 0;
  pending=[];cur=++seq;
  P[name](f,x,z,o);
  const n=pending.length,min=name==='pad-ring'?3:2;
  if(n<min||count+n>MAX){pending=[];return 0;}
  for(const q of pending){if(add(q.x,q.y,q.z,q.w,q.h,q.d,q.kind,q.opts)){placed.push(q);count++;}}
  pending=[];return n;
 };
 const cand=(j,ri)=>{
  const a=2*Math.PI*((j*.61803398875+.17*R(9000+ri*29+j))%1),rr=.28+.64*R(9100+ri*29+j);
  return [Math.cos(a)*(hx-4.5)*rr,Math.sin(a)*(hz-4.5)*rr];
 };
 const start=s%body.length;
 // 终端环优先（主题子族决定环上原型），失败时换一个圆心/环角度重试。
 for(let j=0;j<6;j++)if(attempt('pad-ring',0,0,0,optsOf(1000+j)))break;
 // 主题子族轮转：起始原型由 seed/level 决定，楼层与位置由 R 决定，同一子族内也有不同折角朝向。
 for(let k=0;k<16&&count<TARGET;k++){
  const name=body[(start+k)%body.length];
  for(let j=0;j<26;j++){
   const f=clamp((k+(s%L)+j)%L,0,L-1),[x,z]=cand(j,k);
   if(attempt(name,f,x,z,optsOf(2000+k*31+j)))break;
  }
 }
 // 兜底补齐：小原型保证每关稳定新增 18-40 件，且不铺满场地。
 for(let k=0;k<20&&count<20;k++){
  const name=SMALL[(s+k)%SMALL.length];
  for(let j=0;j<20;j++){
   const f=clamp((k+j)%L,0,L-1),[x,z]=cand(j+30,k+40);
   if(attempt(name,f,x,z,optsOf(3000+k*31+j)))break;
  }
 }
 return count;
}
