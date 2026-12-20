export const STAGES = [
 {name:'红砂货站',sub:'废弃装卸站 / 移动货箱',goal:'扳动控制台改变吊箱位置；用刀切缆绳可开检修闸。',colors:[0x43494b,0x8c5b40,0xe4864d,0xffbe86,0x5b4648],floors:['检修井','货场','栈桥'],console:'扳道控制台',style:'rail',elites:[['撞箱兽','charge','冲锋撞碎木箱'],['铁颚','shield','正面盾，挥击后露出破绽'],['轨蛛','web','织网封路，火力可清除'],['鸣笛傀儡','summon','吹哨召援，受击可打断'],['吊臂监工','crane','标记落点后砸落货箱']]},
 {name:'潮汐泵站',sub:'淹水设施 / 排水绕后',goal:'去上层拉下排水闸，再从下层低管道绕向泵房。',colors:[0x35494b,0x296e72,0x5ccac4,0x9cefe2,0x3b5965],floors:['管廊','泵房','泵控室'],console:'排水控制台',style:'water',elites:[['潜鳗','eel','积水中会突进，排水可限制'],['弧鳍','shock','为下层积水充电'],['背阀蟹','fan','水压扇面，攻击后背阀暴露'],['浮囊母体','mines','放置可射爆的浮雷'],['逆流看守','push','喷流推离掩体，排水后失效']]},
 {name:'熔芯铸造厂',sub:'高热车间 / 冷却与传送',goal:'打开冷却阀，停掉移动铸件并削弱热区和巨像。',colors:[0x50404a,0x774a37,0xf68043,0xffb065,0x69414a],floors:['冷却沟','传送线','控制桥'],console:'应急冷却阀',style:'forge',elites:[['熔钩','hook','可被实心掩体拦住的牵引钩'],['锻翼','leap','跳砸目标位置并震开玩家'],['灰炉','flame','持续热浪逼迫换位'],['铆钉巫','link','给同层精英挂护甲，可打断'],['坩埚巨像','molten','熔渣扩散，冷却后核心易伤']]},
 {name:'折光观测塔',sub:'实验天井 / 镜阵扫光',goal:'旋转塔顶镜阵，让扫光换侧，重新选择过道。',colors:[0x3f4059,0x604c77,0xb692ee,0xead7ff,0x484767],floors:['机房','镜廊','观测台'],console:'镜阵换向器',style:'mirror',elites:[['镜步者','clone','制造诱饵后侧移'],['相位弩手','pierce','相位射击削穿木质薄掩体'],['静默钟','silence','封住冲刺和滑铲的技能区'],['攀塔影','flank','在同一楼层另一侧现身包抄'],['折镜祭司','reflect','短时反射来袭弹幕，等盾落下']]},
 {name:'零点核心',sub:'深层反应堆 / 供电与泄压',goal:'在上层切供电调整挡板，去下层泄压击破核心。',colors:[0x3b4456,0x4e527d,0x78a6ff,0xc7e8ff,0x433f66],floors:['泄压室','环廊','控制台'],console:'挡板供电控制',style:'core',elites:[['重力牧者','gravity','投放可摧毁的引力锚'],['门锁猎手','lock','暂锁一侧楼梯，另一侧常开'],['棱甲双生','twin','两具身体交替受护盾保护'],['裂相工兵','demolish','标记并炸碎掩体，能拆标记'],['零序守卫','latch','使正在操作面板的人短时停手']]}
];
export const STANCES={stand:1.73,crouch:1.08,prone:.56,slide:.73};
export const COVER_HEIGHTS=Object.freeze({prone:.80,crouch:1.40,stand:1.85});
export const COVER_TIERS=Object.freeze(['prone','crouch','stand']);
export const JUMP=Object.freeze({speed:6.2,gravity:17,apex:6.2*6.2/(2*17)});
export const WEAPONS=[{name:'哨兵手枪',short:'手枪',mag:14,stock:84,damage:30,delay:.10,reload:1.05,range:36,speed:120},{name:'长夜狙击',short:'狙击',mag:5,stock:28,damage:50,delay:1.0,reload:1.7,range:68,speed:160},{name:'断齿短刃',short:'刀',mag:0,stock:0,damage:30,delay:.48,reload:0,range:2.6}];
export const NADES=[{kind:'frag',name:'手雷',short:'手雷',count:2,fuse:4,radius:6.2,damage:92,speed:15,up:3.2},{kind:'fire',name:'燃烧弹',short:'燃烧',count:1,fuse:4,radius:2.8,duration:6,damage:10,speed:13.5,up:3.0},{kind:'flash',name:'闪光弹',short:'闪光',count:1,fuse:4,radius:13,duration:4.2,stun:2.4,speed:16,up:3.0}];
export const BUBBLE={speed:18,radius:.36};
const duelGoal='先击倒对手 10 次获胜；阵亡 3 秒后重生并获得 2 秒无敌。';
export const DUEL_MAP={name:'沙城对决',sub:'单挑专用地图 / 三路交火',goal:duelGoal,route:'西侧长道、中央中路和东侧短道相连，南北出生点对称。',colors:[0x6b573d,0x8c6d49,0xe0a45c,0xffd596,0x3a2e24],floors:['沙城地面','沙城地面','沙城地面'],console:'',style:'duel',elites:[]};
export const DEFAULT_DUEL_MAP='relay';
export const DUEL_MAPS=Object.freeze({relay:{name:'星环中继站',sub:'环轨通信站 / 中继大厅与检修廊',goal:duelGoal,route:'从两端气闸进入中继大厅，沿中央环阵两侧通行；外侧设观测廊和检修廊，南北掩体按 180° 对称布置。',colors:[0x606b77,0x626b7a,0x8ce6e8,0xffedd5,0x12192b],floors:['环站甲板','环站甲板','环站甲板'],console:'',style:'relay',elites:[]},sand:DUEL_MAP});
export function duelMapId(id){return typeof id==='string'&&Object.hasOwn(DUEL_MAPS,id)?id:DEFAULT_DUEL_MAP;}
export function mapKey(state){return state.mode==='duel'?duelMapId(state.duelMap??'sand'):state.stage;}
export const TEAMS={blue:{name:'苍蓝队',mark:'◆',color:0x66d9ff},red:{name:'赤红队',mark:'▲',color:0xff785e},monster:{name:'异化体',mark:'✷',color:0xffb868}};
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const SLIDE={time:1.05,length:5,cost:15};
export const floorOf=y=>clamp(Math.round(y/4),0,2);
export function aim(yaw,pitch){const c=Math.cos(pitch);return {x:-Math.sin(yaw)*c,y:Math.sin(pitch),z:-Math.cos(yaw)*c};}
export function makeWorld(index){
 const cfg=STAGES[index], parts=[],stairs=[],items=[],pads=[],exits=[],patrols=[];
 const H=COVER_HEIGHTS;
 const put=(id,x,y,z,w,h,d,kind,opts={})=>{const b={id,x,y,z,w,h,d,kind,solid:true,...opts};parts.push(b);return b;};
 const add=(x,y,z,w,h,d,k,opts)=>put(`b${parts.length}`,x,y,z,w,h,d,k,opts);
 for(const side of [-1,1])for(let level=0;level<2;level++){
  const x=side*(18+(index%2));const start=level===0?13:-2;const end=start-10;
  stairs.push({id:`st${level}${side}`,x,start,end,w:3.2,y:level*4,side,level});
 }
 if(index===4)stairs.push({id:'ventstair',x:12,start:-8,end:-18,w:3.2,y:0,side:0,level:0});
 function slab(level){const holes=stairs.filter(s=>s.level+1===level).map(s=>[s.x-1.8,s.x+1.8,s.end-.55,s.start+.45]);
  const xs=[-24,24,...holes.flatMap(h=>h.slice(0,2))].sort((a,b)=>a-b),zs=[-26,26,...holes.flatMap(h=>h.slice(2))].sort((a,b)=>a-b);
  for(let i=0;i<xs.length-1;i++)for(let j=0;j<zs.length-1;j++){
   const x=(xs[i]+xs[i+1])/2,z=(zs[j]+zs[j+1])/2;
   if(!holes.some(h=>x>h[0]&&x<h[1]&&z>h[2]&&z<h[3]))add(x,level*4-.19,z,xs[i+1]-xs[i],.38,zs[j+1]-zs[j],level===0?'foundation':'deck');
  }
 }
 for(let f=0;f<3;f++)slab(f);
 for(const s of stairs){for(let j=0;j<16;j++){
  const z=s.start-(j+.5)*.625,h=(j+1)*.25;add(s.x,s.y+h/2,z,s.w,h,.637,'step',{solid:false});
  const railH=h+1.05;add(s.x-s.w/2+.12,s.y+railH/2,z,.24,railH,.66,'rail');add(s.x+s.w/2-.12,s.y+railH/2,z,.24,railH,.66,'rail');
 }
  // 顶部踏板：楼梯最高一级到楼板洞边界之间补一块同高板面，填平视觉缝隙（不参与碰撞，通行仍由 support 的连续斜坡判定）
  const topEdge=s.start-15.5*.625-.637/2, holeEnd=s.end-.55, gapZ=(topEdge+holeEnd)/2, gapD=topEdge-holeEnd+.02;
  add(s.x,s.y+4-.19,gapZ,s.w,.38,gapD,'deck',{solid:false});
  add(s.x-1.8,s.y+4.24,(s.start+s.end)/2,.13,.48,10.4,'trim',{solid:false});add(s.x+1.8,s.y+4.24,(s.start+s.end)/2,.13,.48,10.4,'trim',{solid:false});
 }
 for(const x of [-24.4,24.4])for(let f=0;f<3;f++){
  add(x,f*4+1.6,0,.8,f===2?3.2:3.6,52,'wall');add(x,f*4+2.55,0,.86,.17,52,'trim',{solid:false});
 }
 for(const z of [-26.4,26.4])for(let f=0;f<3;f++){
  add(0,f*4+1.6,z,48,f===2?3.2:3.6,.8,'wall');add(0,f*4+2.55,z,48,.17,.86,'trim',{solid:false});
 }
 for(let f=0;f<3;f++){
  const y=f*4;
  for(const x of [-14,14])for(const z of [-20,-7,6,19]){
   add(x,y+1.7,z,1.03,3.4,1.03,'pillar');add(x,y+.2,z,1.45,.4,1.45,'trim',{solid:false});
   add(x,y+2.76,z+(z<0?.56:-.56),.62,.16,.14,'light',{solid:false});
  }
  for(const z of [-21,-13,-4,5,15,23]){
   add(index%2===0?-10:10,y+.012,z,.38,.024,2.4,'mark',{solid:false});
   add(index%2===0?10:-10,y+.012,z,.38,.024,2.4,'mark',{solid:false});
  }
  add(-2,y+H.prone/2,14,4.1,H.prone,.73,'sand',{tier:'prone'});add(8,y+H.prone/2,5,2.8,H.prone,.72,'sand',{tier:'prone'});
  add(-8,y+H.stand/2,-4,1.2,H.stand,4.4,'steel',{tier:'stand'});add(6,y+H.stand/2,-11,3.6,H.stand,.87,'steel',{tier:'stand'});
  add(-3,y+H.crouch/2,-17,3.4,H.crouch,1.2,'crate',{hp:110,tier:'crouch'});add(4,y+H.crouch/2,18,2.2,H.crouch,1.2,'crate',{hp:95,tier:'crouch'});
  add(index===4?16:12,y+H.crouch/2,-19,2.1,H.crouch,2,'crate',{hp:95,tier:'crouch'});add(-12,y+H.prone/2,9,1.6,H.prone,1.2,'crate',{hp:90,tier:'prone'});
  add(8,y+.6,-23,3,.16,.11,'trim',{solid:false});add(8,y+.3,-23,3,.09,.11,'trim',{solid:false});
  const key=`cart${f}`;put(key,-5,y+H.crouch/2,-1,2.25,H.crouch,.64,'cart',{move:'cart',baseX:-5,tier:'crouch'});
  add((index-2)*2,y+.16,2,2.35,.32,2.3,'step');add((index-2)*2,y+.32,0,2.35,.64,1.8,'step');
 }
 if(index===0){
  for(const [x,z] of [[-11,-10],[13,-13],[-10,17],[14,12]]){add(x,H.prone/2,z,3.2,H.prone,2.35,'crate',{hp:140,tier:'prone'});add(x,H.prone+(H.stand-H.prone)/2,z,2.4,H.stand-H.prone,1.6,'crate',{hp:95,tier:'stand',base:0});}
  for(const x of [-6,6])add(x,4.03,7,.12,.04,22,'rail',{solid:false});
  put('service-shutter',0,1.91,8,4.4,2.26,.48,'steel',{active:'cable'});put('service-cable',2.06,1.01,8.36,.16,1.65,.16,'light',{hp:35,cable:true});add(-2.46,1.52,8,.54,3.04,.61,'pillar');add(2.46,1.52,8,.54,3.04,.61,'pillar');
  for(const z of [-14,-5,4,13])add(13,8+H.prone/2,z,3.1,H.prone,.65,'sand',{tier:'prone'});
 }else if(index===1){
  for(const x of [-10,10]){add(x,4+H.stand/2,-3.5,3.5,H.stand,4.8,'pipe',{tier:'stand'});add(x,4+H.stand-.17,-3.5,4.1,.23,5.1,'trim',{solid:false});add(x,4+H.prone/2,1,3.6,H.prone,1,'steel',{tier:'prone'});}
  for(const x of [-9,9]){add(x,8+H.stand/2,-15,1.3,H.stand,3.4,'pipe',{tier:'stand'});add(x,2.88,-13,2.4,.53,17,'pipe',{solid:false});}
 }else if(index===2){
  for(const x of [-7,7]){add(x,H.stand/2,-2,2.7,H.stand,3.75,'steel',{tier:'stand'});add(x,2.15,1.1,2.1,.18,1.6,'light',{solid:false});}
  for(const x of [-13,13])for(const z of [-10,1,12])add(x,4+H.stand/2,z,2.1,H.stand,2.1,'steel',{tier:'stand'});
  for(const [x,z,tier] of [[-6,15,'prone'],[0,12,'crouch'],[6,9,'prone']]){const h=H[tier];add(x,8+h/2,z,2.6,h,2.4,'steel',{tier});}
 }else if(index===3){
  for(const [x,z] of [[-12,13],[12,-10],[-4,-4],[4,11]]){add(x,4+H.stand/2,z,2.25,H.stand,.75,'mirror',{tier:'stand'});add(x,4+H.stand+.03,z,2.25,.12,.95,'light',{solid:false});}
  for(const x of [-8,8]){add(x,8+H.stand/2,-6,.71,H.stand,6.8,'mirror',{tier:'stand'});add(x,H.stand/2,4,.9,H.stand,7.0,'steel',{tier:'stand'});}
 }else{
  for(const x of [-10,10]){add(x,H.stand/2,4,2.8,H.stand,2.9,'pipe',{tier:'stand'});add(x,8+H.stand/2,-10,2.1,H.stand,2.1,'steel',{tier:'stand'});}
  for(const x of [-5,5]){add(x,5.64,-19,2.35,3.28,2.35,'pillar');add(x,6.78,-19,2.51,.17,2.48,'light',{solid:false});}
  for(const x of [-4,4])add(x,4+H.prone/2,10,1.9,H.prone,2.2,'steel',{tier:'prone'});
 }
 const p=(id,x,f,z,label,type)=>pads.push({id,x,y:f*4,z,label,type});
 p('main',index===0?6:9,2,9,cfg.console,'main');p('exit',0,2,-22,index===4?'离开核心':'开启下一关','exit');
 p('supply',-7,0,19,'补给终端','supply');
 if(index===4)p('vent',8,0,-18,'核心泄压阀','vent');
 if(index===1){
  for(const x of [-2.1,2.1])add(x,H.crouch/2,-9,.5,H.crouch,8.8,'steel',{tier:'crouch'});
  add(0,1.08,-9,4.6,.85,8.8,'pipe');put('watergate',0,H.prone/2,-4.75,3.7,H.prone,.5,'steel',{active:'whenOff',tier:'prone'});
  for(const x of [-11,11])add(x,.031,-9,10,.055,13,'water',{solid:false,active:'whenOff'});
 }
 if(index===0||index===2){
  add(1,6.85,-3,25,.2,.35,'rail',{solid:false});
  put('railcar',-8,4+H.stand/2,-3,3.7,H.stand,2.2,index===0?'crate':'steel',{move:'rail',z2:index===0?11:-3,tier:'stand'});
  add(1,4.03,-3,25,.04,2.4,'belt',{solid:false});
 }
 if(index===2)for(const x of [-10,10])add(x,.035,-11,9,.066,10,'lava',{solid:false,active:'whenOff'});
 if(index===3){for(const x of [-9,9])add(x,4.034,-10,4,.064,24,'beam',{solid:false});for(const x of [-4,4])add(x,4+H.stand/2,-15,.18,H.stand,4.6,'mirror',{tier:'stand'});}
 if(index===4){for(const [side,x] of [[-1,-8],[1,8]])put(`corewall${side}`,x,4+H.stand/2,-14,4,H.stand,.72,'steel',{active:side===-1?'whenOff':'whenOn',tier:'stand'});for(const s of stairs.filter(s=>s.level===0))put(`lock${s.side}`,s.x,.46,13.5,3.28,.92,.26,'steel',{active:s.side===-1?'lockLeft':'lockRight'});}
 for(let i=0;i<pads.length;i++){const v=pads[i]; add(v.x,v.y+.48,v.z,.9,.96,.68,'panel');add(v.x,v.y+1,v.z,.78,.13,.57,'light',{solid:false});}
 const mid=[[-10,0,-4],[9,1,7],[-7,1,-17],[10,2,-10],[0,2,-17]];
 const pattern=[mid,[[-10,0,-12],[10,0,-10],[-4,1,2],[10,2,-6],[0,2,-17]],[[-10,0,-15],[8,0,-12],[-8,1,-18],[5,1,-16],[0,2,-15]],[[-10,0,-5],[9,1,-19],[9,2,1],[-7,2,-7],[0,2,-17]],[[-9,0,-13],[10,0,-4],[-6,1,4],[8,1,0],[0,2,-16]]][index];
 for(let i=0;i<5;i++){const [x,f,z]=pattern[i];patrols.push({x,y:4*f,z,n:i});}
 for(const [x,f,z] of [[1,0,21],[-5,0,20],[11,1,16],[-11,1,-16],[7,2,16],[-6,2,-13]])items.push({x,y:f*4,z});
 const spawn={x:0,y:0,z:22};exits.push({x:0,y:8,z:-22});return {index,cfg,parts,stairs,pads,items,patrols,spawn,exits,...collisionIndex(parts)};
}
const DUEL_ROWS=[
'########################',
'#......................#',
'#..CC..............CC..#',
'#......................#',
'#..########..########..#',
'#..##....##..##....##..#',
'#..##....##..##....##..#',
'#........##..##........#',
'#........##..##........#',
'#..##....##..##....##..#',
'#..#####........#####..#',
'#...............#####..#',
'#...............#####..#',
'#..#####...............#',
'#..#####...............#',
'#..#####........#####..#',
'#..##....##..##....##..#',
'#........##..##........#',
'#........##..##........#',
'#..##....##..##....##..#',
'#..##....##..##....##..#',
'#..########..########..#',
'#......................#',
'#..CC..............CC..#',
'#......................#',
'########################'];
export function makeDuelWorld(id){
 return duelMapId(id)==='relay'?makeRelayWorld():makeSandWorld();
}
function makeSandWorld(){
 const parts=[],stairs=[],items=[],pads=[],exits=[],patrols=[],H=COVER_HEIGHTS;
 const put=(id,x,y,z,w,h,d,kind,opts={})=>{const b={id,x,y,z,w,h,d,kind,solid:true,...opts};parts.push(b);return b;};
 const add=(x,y,z,w,h,d,k,opts)=>put(`b${parts.length}`,x,y,z,w,h,d,k,opts);
 add(0,-.19,0,48,.38,52,'foundation');
 for(const x of [-24.4,24.4])add(x,2.4,0,.8,4.8,53.6,'wall');
 for(const z of [-26.4,26.4])add(0,2.4,z,49.6,4.8,.8,'wall');
 const cx=c=>-23+2*c,cz=r=>-25+2*r;
 for(let r=1;r<25;r++){
  const row=DUEL_ROWS[r];let c=1;
  while(c<23){
   if(row[c]==='#'){
    let e=c;while(e<23&&row[e]==='#')e++;
    add((cx(c)+cx(e-1))/2,1.85,cz(r),(e-c)*2,3.7,2,'wall');c=e;
   }else if(row[c]==='C'){add(cx(c),H.crouch/2,cz(r),1.72,H.crouch,1.72,'crate',{tier:'crouch'});c++;}
   else c++;
  }
 }
 const crate=(x,z,w=1.8,d=1.8,tier='crouch',y=0)=>add(x,y+H[tier]/2,z,w,H[tier],d,'crate',{tier});
 const stack=(x,z)=>{const base=H.prone,top=H.stand-base;add(x,base/2,z,2,base,2,'crate',{tier:'prone'});add(x,base+top/2,z,1.3,top,1.3,'crate',{tier:'stand',base:0});};
 crate(-1.0,-12,1.8,1.8);crate(1.0,-7.5,1.6,1.6,'prone');
 crate(-4.6,.6,2.2,2.2);crate(4.6,-2.2,2.2,2.2);stack(-2.6,3.6);stack(3.2,-4.2);
 crate(-5.9,4.3,1.7,1.7,'prone');crate(5.9,3.4,1.7,1.7,'prone');
 crate(-21.0,-9,1.8,2.6);crate(-19.0,4,1.8,2.6);crate(-21.2,14,1.7,1.7,'prone');crate(-19.2,-16,1.7,1.7,'prone');
 crate(21.0,9,1.8,2.6);crate(19.0,-4,1.8,2.6);crate(21.2,-15,1.7,1.7,'prone');crate(19.2,15,1.7,1.7,'prone');
 crate(-10.2,-11,1.8,1.8);crate(-8.2,-7.6,1.6,1.6,'prone');crate(-10.2,12.8,1.8,1.8);crate(-8.2,9.2,1.6,1.6,'prone');
 crate(10.2,-11,1.8,1.8);crate(8.2,-7.6,1.6,1.6,'prone');crate(10.2,12.8,1.8,1.8);crate(8.2,9.2,1.6,1.6,'prone');
 crate(-8.2,20.4,2,2);crate(8.2,-20.4,2,2);crate(8.2,20.4,1.6,1.6,'prone');crate(-8.2,-20.4,1.6,1.6,'prone');
 for(const z of [-16,-8,8,16])add(0,.012,z,.72,.024,3.2,'mark',{solid:false});
 for(const [x,z] of [[-11,-5.2],[11,-5.2],[-11,5.2],[11,5.2]])add(x,3.56,z,.34,.24,.34,'light',{solid:false});
 for(const z of [-20,-10,10,20])for(const x of [-17,17])add(x,.012,z,1.9,.024,.3,'trim',{solid:false});
 return {index:-1,duel:true,cfg:DUEL_MAP,parts,stairs,pads,items,patrols,spawn:{x:0,y:0,z:22},exits,...collisionIndex(parts)};
}
function makeRelayWorld(){
 const parts=[],stairs=[],items=[],pads=[],exits=[],patrols=[],H=COVER_HEIGHTS;
 const add=(x,y,z,w,h,d,kind,art)=>{const b={id:`relay-${parts.length}`,x,y,z,w,h,d,kind,solid:true,...(art?{art}:{})};parts.push(b);return b;};
 const room=(x,z,w,d,h,kind='panel',art='module',tier)=>{const b=add(x,h/2,z,w,h,d,kind,art);if(tier)b.tier=tier;return b;};
 add(0,-.19,0,48,.38,52,'foundation');
 for(const s of [-1,1]){
  add(s*24.4,3.60,0,.8,7.2,53.6,'wall','gallery');add(0,3.6,s*26.4,49.6,7.2,.8,'wall','endWall');
  room(s*5.72,s*16.8,2.08,1.34,3.18,'panel','gatePost');
  room(-s*5.72,s*16.8,2.08,1.34,3.18,'panel','gatePost');
  add(0,4.60,s*16.8,9.38,.82,1.34,'panel','gateHeader');
  add(s*20.98,3.75,s*21,5.81,.24,4.1,'panel','canopy');
  add(-s*20.98,3.75,s*21,5.81,.24,4.1,'panel','canopy');
  for(const [x,z,w,d,art,tier] of [[2.4,13.2,2.24,1.44,'console','prone'],[-6.85,6.55,2.46,4.60,'module','stand'],[10.2,8.5,2.96,4.84,'module','stand'],[-12.5,11.3,3.60,3.20,'module','stand'],[14.35,1.0,2.84,4.40,'console','crouch'],[-12.4,1.95,2.45,4.41,'module','stand'],[19.2,10.6,2.52,3.18,'console','crouch'],[-19.45,15.5,2.80,3.16,'console','crouch'],[12.55,19.4,3.42,1.4,'console','prone'],[-9.4,19.0,2.52,1.48,'console','prone'],[6.2,2.45,1.52,1.72,'console','prone']]){
   room(s*x,s*z,w,d,H[tier],art==='console'?'steel':'panel',art,tier);
  }
 }
 room(0,0,7.12,5.6,H.prone,'steel','corePlinth','prone');
 add(0,H.prone+1.48/2,0,5.45,1.48,4.2,'panel','coreBlock');
 return {index:-1,duel:true,cfg:DUEL_MAPS.relay,parts,stairs,pads,items,patrols,spawn:{x:0,y:0,z:22},exits,...collisionIndex(parts)};
}
export function partPosition(b,m){
 if(b.move==='rail')return {x:m.railX??-8,z:m.on?b.z2:b.z};
 if(b.move==='cart')return {x:(m.carts?.[b.id]??b.baseX),z:b.z};return b;
}
export function partActive(b,m,destroyed={}){
 if(destroyed[b.id])return false;
 return !b.active||(b.active==='cable'&&!destroyed['service-cable'])||(b.active==='whenOn'&&m.on)||(b.active==='whenOff'&&!m.on)||(b.active==='lockLeft'&&m.lockSide===-1)||(b.active==='lockRight'&&m.lockSide===1);
}
const axes=['x','y','z'];
export function rayBox(o,d,x,y,z,w,h,l,max=Infinity){
 let a=0,b=max;
 for(const k of axes){const c=k==='x'?x:k==='y'?y:z,half=(k==='x'?w:k==='y'?h:l)*.5,lo=c-half,hi=c+half,delta=d[k],start=o[k];
  if(Math.abs(delta)<1e-8){if(start<lo||start>hi)return Infinity;continue;}const p=(lo-start)/delta,q=(hi-start)/delta;a=Math.max(a,Math.min(p,q));b=Math.min(b,Math.max(p,q));if(a>b)return Infinity;}
 return a;
}
const cell=(x,z)=>`${Math.floor(x/5)}:${Math.floor(z/5)}`;
function collisionIndex(parts){const solids=parts.filter(b=>b.solid),grid=new Map(),moving=[];for(const b of solids){if(b.move){moving.push(b);continue;}for(let x=Math.floor((b.x-b.w*.5-.55)/5);x<=Math.floor((b.x+b.w*.5+.55)/5);x++)for(let z=Math.floor((b.z-b.d*.5-.55)/5);z<=Math.floor((b.z+b.d*.5+.55)/5);z++){const k=`${x}:${z}`;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(b);}}return {solids,grid,moving};}
function rayCandidates(world,o,d,max){if(!Number.isFinite(max)||max>14)return world.solids;const a=world.grid.get(cell(o.x,o.z)),x=o.x+d.x*max,z=o.z+d.z*max;if(cell(o.x,o.z)===cell(x,z))return a?[...a,...world.moving]:world.moving;
 const found=new Set(world.moving);for(let i=Math.floor(Math.min(o.x,x)/5);i<=Math.floor(Math.max(o.x,x)/5);i++)for(let j=Math.floor(Math.min(o.z,z)/5);j<=Math.floor(Math.max(o.z,z)/5);j++)for(const b of world.grid.get(`${i}:${j}`)??[])found.add(b);return found;}
export function rayWorld(world,m,destroyed,o,d,max=Infinity,skip=null){let best=max,part=null;
 for(const b of rayCandidates(world,o,d,max)){if(b.id===skip||!partActive(b,m,destroyed))continue;const p=partPosition(b,m);const t=rayBox(o,d,p.x,b.y,p.z,b.w,b.h,b.d,best);if(t<best){best=t;part=b;}}
 for(const s of world.stairs){if(rayBox(o,d,s.x,s.y+2,(s.start+s.end)*.5,s.w,4,10,best)===Infinity)continue;for(let j=0;j<16;j++){const h=(j+1)*.25,t=rayBox(o,d,s.x,s.y+h*.5,s.start-(j+.5)*.625,s.w,h,.625,best);if(t<best){best=t;part=s;}}}
 return {t:best,part};
}
export function fits(world,m,destroyed,x,y,z,height,r=.32){
 if(Math.abs(x)>23.7||Math.abs(z)>25.7)return false;
 for(const group of [world.grid.get(cell(x,z))??[],world.moving])for(const b of group){if(!partActive(b,m,destroyed))continue;const p=partPosition(b,m);if(y+height<=b.y-b.h*.5+.025||y>=b.y+b.h*.5-.039)continue;
  if(Math.abs(x-p.x)<b.w*.5+r&&Math.abs(z-p.z)<b.d*.5+r)return false;}
 return true;
}
export function support(world,m,destroyed,x,z,maxY){let best=-5;
 for(const b of world.parts){if(!b.solid||!partActive(b,m,destroyed))continue;const p=partPosition(b,m),top=b.y+b.h*.5;
  if(top<=maxY&&top>best&&Math.abs(x-p.x)<=b.w*.5+.06&&Math.abs(z-p.z)<=b.d*.5+.06)best=top;}
 for(const s of world.stairs){if(Math.abs(x-s.x)>s.w/2+.035||z<s.end-.64||z>s.start+.08)continue;const y=s.y+clamp((s.start-z)/10,0,1)*4;if(y<=maxY&&y>best)best=y;}
 return best;
}
// 投掷物弹道预测：与 game.mjs stepNades 相同的重力、反弹与摩擦规则，供客户端实时绘制抛物线
export function predictThrow(world,m,destroyed,o,vel,fuse,kind,def={}){
 const dt=1/60,maxT=Math.max(0,fuse),p={x:o.x,y:o.y,z:o.z},v={x:vel.x,y:vel.y,z:vel.z},pts=[{x:p.x,y:p.y,z:p.z,seg:0}];
 let t=0,bounces=0,byFuse=false,det=false,hitKind=null,guard=0;
 while(guard++<600){
  if(t>=maxT-1e-9){byFuse=true;break;}
  t+=dt;v.y-=18*dt;
  const speed=Math.hypot(v.x,v.y,v.z),steps=clamp(Math.ceil(speed*dt/.22),1,6),sd=dt/steps;
  for(let s=0;s<steps&&!det;s++){
   for(const ax of ['x','y','z']){
    const av=v[ax];if(Math.abs(av)<1e-5)continue;
    const delta=av*sd,dirv={x:0,y:0,z:0};dirv[ax]=Math.sign(delta);
    const hit=rayWorld(world,m,destroyed,p,dirv,Math.abs(delta));
    if(hit.t<=Math.abs(delta)&&hit.part){
     if(kind!=='frag'){det=true;hitKind=hit.part.kind??'solid';break;}
     p[ax]+=dirv[ax]*Math.max(0,hit.t-.02);hitKind=hit.part.kind??'solid';
     if(ax==='y'){v.y=Math.max(0,Math.abs(v.y)*.34);v.x*=.68;v.z*=.68;if(Math.abs(v.y)<.5)v.y=0;}
     else v[ax]=-av*.46;
     if(ax!=='y'||Math.abs(av)>1.5)bounces++;
    }else p[ax]+=delta;
   }
   if(!det&&kind==='frag'){
    const floor=rayWorld(world,m,destroyed,p,{x:0,y:-1,z:0},.16);
    if(floor.part&&floor.t<.16){v.x*=Math.max(0,1-6*sd);v.z*=Math.max(0,1-6*sd);}
   }
  }
  pts.push({x:p.x,y:p.y,z:p.z,seg:bounces});
  if(det||p.y<-4)break;
  if(t>=maxT-1e-9){byFuse=true;break;}
 }
 const explode={x:p.x,y:p.y,z:p.z};
 return {points:pts,explode,byFuse,bounces,hit:det?hitKind:null,dist:Math.hypot(explode.x-o.x,explode.z-o.z),kind,radius:def.radius??0};
}
export function locomotion(p,i,dt,world,m,destroyed){
 p.stance??='stand';p.slide??=0;p.energy??=100;p.vy??=0;p.grounded??=true;
 const ix=clamp(i.x||0,-1,1),iz=clamp(i.z||0,-1,1),len=Math.hypot(ix,iz)||1,cy=Math.cos(p.yaw),sy=Math.sin(p.yaw);
 let vx=(ix*cy-iz*sy)/len,vz=(-ix*sy-iz*cy)/len;
 const running=i.sprint&&iz>.1&&p.stance==='stand'&&p.energy>6&&!p.silenced;
 p.slideQueue=i.slide?.22:Math.max(0,(p.slideQueue??0)-dt);
 if(p.slideQueue>0&&!p.slide&&p.grounded&&!i.prone&&p.energy>=SLIDE.cost&&!p.silenced&&fits(world,m,destroyed,p.x,p.y,p.z,STANCES.slide)){
  p.slide=SLIDE.time;p.slideQueue=0;p.energy-=SLIDE.cost;p.sx=ix||iz?vx:-sy;p.sz=ix||iz?vz:-cy;
 }
 const before=p.slide,after=Math.max(0,before-dt),base=i.prone?'prone':i.crouch?'crouch':'stand';let desired=before>0?'slide':base;
 const can=(x,y,z,st)=>fits(world,m,destroyed,x,y,z,STANCES[st]);
 const posture=(x,y,z,first)=>can(x,y,z,first)?first:can(x,y,z,'crouch')?'crouch':can(x,y,z,'prone')?'prone':null;
 desired=posture(p.x,p.y,p.z,desired)??'prone';p.stance=desired;p.slide=desired==='slide'?after:0;
 let travel=desired==='slide'?SLIDE.length*(before-after)/SLIDE.time*(.52+.48*(before+after)/SLIDE.time):(desired==='prone'?2.15:desired==='crouch'?3.35:running?7.05:4.9)*dt;
 if(p.slow&&desired!=='slide')travel*=.56;
 p.energy=clamp(p.energy+(desired==='slide'?0:running?-13:18)*dt,0,100);
 if(desired==='slide'){vx=p.sx;vz=p.sz;}
 let jumped=false;if(i.jump&&p.grounded&&desired==='stand'&&p.energy>5){p.vy=JUMP.speed;p.grounded=false;p.energy-=6;jumped=true;}
 for(const [ax,v] of [['x',vx],['z',vz]]){if(!v)continue;const x=p.x+(ax==='x'?v*travel:0),z=p.z+(ax==='z'?v*travel:0);let y=p.y;
  if(p.grounded)y=Math.max(y,support(world,m,destroyed,x,z,y+.34));
  const st=can(x,y,z,desired)?desired:null;if(st){p.x=x;p.z=z;p.y=y;}}
 const g=support(world,m,destroyed,p.x,p.z,p.y+.09);
 const land=y=>{const st=posture(p.x,y,p.z,desired);if(!st)return false;p.y=y;p.stance=st;p.vy=0;p.grounded=true;return true;};
 if(p.grounded&&p.y-g<.35&&land(g))return;
 p.grounded=false;p.vy=Math.max(-18,p.vy-JUMP.gravity*dt);
 const next=p.y+p.vy*dt, below=support(world,m,destroyed,p.x,p.z,p.y+.001);
 if(p.vy<=0&&next<=below){if(land(below))return;}
 if(can(p.x,next,p.z,desired)){p.y=next;}else if(p.vy>0){p.vy=0;if(jumped)p.grounded=true;}else if(p.y-below<.4){land(below);}
}
export const HIT_PARTS=[
 {name:'head',x:0,y:1.60,z:0,w:.48,h:.40,d:.40},
 {name:'torso',x:0,y:1.03,z:0,w:.68,h:.62,d:.46},
 {name:'armL',x:-.53,y:1.14,z:0,w:.30,h:.54,d:.34},
 {name:'armR',x:.53,y:1.14,z:0,w:.30,h:.54,d:.34},
 {name:'legL',x:-.16,y:.52,z:0,w:.36,h:1.04,d:.36},
 {name:'legR',x:.16,y:.52,z:0,w:.36,h:1.04,d:.36}
];
export function playerPose(q){const st=q.stance??'stand';return {lean:st==='prone'?1.44:st==='slide'?.76:st==='crouch'?.28:0,rise:st==='prone'?.20:st==='slide'?.08:0,scaleY:st==='slide'?.57:st==='crouch'?.70:1};}
export function playerHit(q,o,d,max=Infinity,pad=0){
 const pose=playerPose(q),rx=o.x-q.x,ry=o.y-q.y-pose.rise,rz=o.z-q.z,yaw=q.yaw??0,cy=Math.cos(yaw),sy=Math.sin(yaw);
 const ax=rx*cy-rz*sy,az=rx*sy+rz*cy,c=Math.cos(pose.lean),s=Math.sin(pose.lean);
 const lo={x:ax,y:ry*c+az*s,z:-ry*s+az*c},ld={x:d.x*cy-d.z*sy,y:d.y*c+(d.x*sy+d.z*cy)*s,z:-d.y*s+(d.x*sy+d.z*cy)*c};
 let best=max,part=null;
 for(const b of HIT_PARTS){const t=rayBox(lo,ld,b.x,b.y*pose.scaleY,b.z,b.w+pad*2,b.h*pose.scaleY+pad*2,b.d+pad*2,best);if(t<best){best=t;part=b;}}
 return part?{t:best,part}:null;
}
