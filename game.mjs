import {makeWorld,makeDuelWorld,duelMapId,STAGES,STAGE_COUNT,FINAL_STAGE,WEAPONS,NADES,STANCES,BUBBLE,clamp,floorOf,aim,rayWorld,rayBox,partActive,partPosition,fits,locomotion,support,playerHit} from './world.mjs';
const TAU=2*Math.PI;
// 最终关由 50 关元数据决定；前 5 关的旧 boss 重试路径仍由 r.boss 语义保证。
const isFinal=n=>n===FINAL_STAGE||!!STAGES[n]?.final;
const eliteTotal=n=>STAGES[n]?.elites?.length??5;
const mechanicOf=n=>STAGES[n]?.mechanic??'none';
// 难度饱和曲线（三段式）：前 5 关逐点等于原线性值；第 6-30 关每关加 .25 并在 n=16 饱和到 7；
// 第 31-50 关每关加 .04 并在 n=49 饱和到 7.8，让 50 关的血量/伤害/攻速/速度保持有限正值。
const tier=n=>n<5?n:n<=29?4+Math.min(n-4,12)*.25:7+Math.min(n-29,20)*.04;
// 拓扑回退：topo 缺省（第 1 关/单挑）时逐项等于旧 3 层 48×52 场地常量，比例系数为 1。
const topoOf=r=>{const t=r.world?.topo??null,floorH=t?.floorH??4,levels=t?.levels??3,hx=t?.hx??24,hz=t?.hz??26;
 const floors=Array.isArray(t?.floors)&&t.floors.length?t.floors:Array.from({length:levels},(_,i)=>i*floorH);
 return {t,floorH,levels,hx,hz,sx:hx/24,sz:hz/26,floors,spawn:t?.spawn??{x:0,y:0,z:22},mid:Math.min(1,levels-1)*floorH};};
const distances=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const near=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const flat=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
const dir=(a,b)=>{const t=distances(a,b)||1;return {x:(b.x-a.x)/t,y:(b.y-a.y)/t,z:(b.z-a.z)/t};};
const cleanInput=()=>({x:0,z:0,sprint:false,crouch:false,prone:false,fire:false,ads:false});
export const TALENTS=['突击','精确','坚守'];
export const DUEL={deaths:10,respawn:3,immune:2,supplyEvery:60};
export function makeRoom(code='单人训练',solo=false,mode='coop',map){const r={code,solo,mode:mode==='duel'?'duel':'coop',players:{},time:0,next:0,ev:[],stage:0,paused:false,won:false,duelWinner:null,nades:{}};if(r.mode==='duel'){r.duelMap=duelMapId(map);startDuel(r);}else startStage(r,0);return r;}
export function startDuel(r){
 r.stage=0;r.world=makeDuelWorld(r.duelMap);r.railPart=false;r.m={on:false,railX:-8,lockSide:0,lockUntil:0,carts:{},ventUntil:0};r.mob={};r.drops={};r.haz={};r.bullets={};r.nades={};r.blocks={};r.destroyed={};r.elites=0;r.boss=false;r.ready=false;r.won=false;r.retry=false;r.duelWinner=null;r.supplyAt=r.time+DUEL.supplyEvery;
 for(const p of Object.values(r.players)){p.deaths=0;p.pvpKills=0;resetPlayer(r,p);}
 event(r,'stage',{stage:0});
}
export function startStage(r,n){
 r.stage=n;r.world=makeWorld(n);r.railPart=r.world.parts.some(b=>b.move==='rail');r.m={on:false,railX:-8,lockSide:0,lockUntil:0,carts:{},ventUntil:0};r.mob={};r.drops={};r.haz={};r.bullets={};r.nades={};r.blocks={};r.destroyed={};r.elites=0;r.boss=false;r.ready=false;r.won=false;r.retry=false;r.supplyAt=r.time+DUEL.supplyEvery;
 for(const pos of r.world.patrols){const [name,kind,hint]=STAGES[n].elites[pos.n];const e=spawnMob(r,pos,kind,name,true,hint);e.order=pos.n;if(kind==='twin'){const b=spawnMob(r,{...pos,x:pos.x+2.25,z:pos.z-.6},'twin','棱甲双生·影体',true,hint);e.twin=b.id;b.twin=e.id;b.shadow=true;}}
 // 每层杂兵数封顶 5（与原 5 个出生点一一对应），前 5 关仍是 3/3/4/4/5。
 const mobCount=clamp(3+Math.floor(n/2),3,5);
 const {levels,floorH,hx,hz,sx,sz}=topoOf(r);
 for(let f=0;f<levels;f++)for(let k=0;k<mobCount;k++)spawnMob(r,{x:clamp([-11,11,2,-11,7][k]*sx,-hx+2,hx-2),y:f*floorH,z:clamp([-18,11,-6,3,-22][k]*sz,-hz+2,hz-2)},k%3===0?'crawler':'grunt',k%3===0?'蚀化爬行者':'残响卫兵');
 for(let j=0;j<r.world.items.length;j++)drop(r,r.world.items[j],['health','ammo','armor'][j%3]);
 for(const p of Object.values(r.players))resetPlayer(r,p);event(r,'stage',{stage:n});
}
function checkpointPos(r,p,boss=r.boss&&!r.ready){if(r.mode==='duel')return p.team==='red'?{x:0,y:0,z:-22}:{x:0,y:0,z:22};const {levels,floorH,hx,hz,spawn}=topoOf(r),n=Object.values(r.players).filter(q=>q.team===p.team).indexOf(p);return {x:clamp((r.solo?0:p.team==='red'?6:-6)+Math.max(0,n)*1.25,-hx/2,hx/2),y:boss?(levels-1)*floorH:(spawn.y??0),z:boss?clamp(spawn.z-9*hz/26,-hz+2,hz-2):spawn.z};}
function resetPlayer(r,p,boss=false){Object.assign(p,checkpointPos(r,p,boss));p.safe={x:p.x,y:p.y,z:p.z};p.pvpRespawn=0;p.slideQueue=0;p.unstuckAt=0;
 Object.assign(p,{yaw:r.mode==='duel'&&p.team==='red'?Math.PI:0,pitch:0,health:p.max,armor:p.defense,energy:100,stance:'stand',slide:0,vy:0,grounded:true,down:0,dead:false,silenced:false,slow:false,wait:0,reload:0,interact:0,action:{},input:cleanInput(),vote:false,wasFiring:false,latch:0,hand:0,ray:null,nades:NADES.map(n=>n.count),armed:null,blindUntil:0,immune:r.time+(r.mode==='duel'?DUEL.immune:1.5)});
 p.ammo=WEAPONS.map((w,i)=>boss?Math.max(p.ammo[i],Math.floor(w.mag/2)):w.mag);p.stock=WEAPONS.map((w,i)=>boss?Math.max(p.stock[i],Math.floor(w.stock/2)):w.stock);}
export function addPlayer(r,id,name,team='blue'){const p={id,name,team:team==='red'?'red':'blue',pvpKills:0,deaths:0,level:1,xp:0,max:100,health:100,defense:30,armor:30,energy:100,kills:0,points:0,build:[0,0,0],weapon:0,mods:[0,0,0],ammo:[],stock:[],kit:1,seq:0};
 r.players[id]=p;resetPlayer(r,p,r.boss&&!r.ready);event(r,'notice',{text:`${name} 加入战斗`});return p;}
export function removePlayer(r,id){delete r.players[id];recheckPause(r);}
function recheckPause(r){const a=Object.values(r.players);r.paused=a.length>0&&a.every(p=>p.vote)&&(r.solo||a.every(p=>checkpoint(r,p)));}
function checkpoint(r,p){return distances(p,checkpointPos(r,p,false))<5||(r.boss&&distances(p,checkpointPos(r,p,true))<5);}
const finite=(x,d=0)=>typeof x==='number'&&Number.isFinite(x)?x:d;
export function command(r,p,msg){if(!p||!msg||typeof msg!=='object')return;
 if(msg.t==='input'){
  p.last=r.time;p.yaw=finite(msg.yaw,p.yaw)%TAU;p.pitch=clamp(finite(msg.pitch,p.pitch),-1.53,1.53);p.seq=clamp(Math.trunc(finite(msg.seq,p.seq)),0,1e9);
  const fire=msg.fire===true;p.input={x:clamp(finite(msg.x),-1,1),z:clamp(finite(msg.z),-1,1),sprint:msg.sprint===true,crouch:msg.crouch===true,prone:msg.prone===true,fire,ads:msg.ads===true};if(fire&&!p.wasFiring&&!r.paused)p.action.trigger=true;p.wasFiring=fire;return;
 }
 if(msg.t!=='act'||typeof msg.a!=='string')return;
 if(msg.a==='pause'){if(r.solo||checkpoint(r,p)||p.vote){p.vote=!p.vote;recheckPause(r);if(!r.solo)event(r,'notice',{text:r.paused?'小队已暂停':p.vote?'已发出检查点暂停投票':'已取消暂停投票'});}else event(r,'notice',{to:p.id,text:'小队只能在出生检查点投票暂停'});return;}
 if(msg.a==='retry'&&r.retry){if(r.boss){delete r.mob.boss;r.haz={};r.bullets={};r.m.ventUntil=0;r.m.on=false;r.retry=false;for(const q of Object.values(r.players))resetPlayer(r,q,true);spawnBoss(r);}else startStage(r,r.stage);return;}
 if(msg.a==='new'&&r.won){if(r.mode==='duel'){startDuel(r);return;}for(const q of Object.values(r.players))Object.assign(q,{level:1,xp:0,max:100,defense:30,points:0,build:[0,0,0],mods:[0,0,0],kit:1,kills:0});startStage(r,0);return;}
 if(msg.a==='gmStage'&&r.mode!=='duel'&&Number.isInteger(msg.v)&&msg.v>=0&&msg.v<STAGES.length){r.paused=false;startStage(r,msg.v);event(r,'notice',{text:`GM：已切换至第 ${msg.v+1} 战区 · ${STAGES[msg.v].name}`});return;}
 if(r.retry||r.won||p.dead||p.down)return;
 if(msg.a==='unstuck'){
  if((p.unstuckAt??0)>r.time){event(r,'notice',{to:p.id,text:'脱困功能尚在冷却'});return;}
  const inside=!fits(r.world,r.m,r.destroyed,p.x,p.y,p.z,STANCES.prone),trapped=(p.stuckFor??0)>.5;
  if(!inside&&!trapped&&p.stance!=='prone'&&p.stance!=='crouch'){event(r,'notice',{to:p.id,text:'仅在低姿态或被卡住时可脱困'});return;}
  const pos=inside||trapped?p.safe:null;Object.assign(p,pos&&fits(r.world,r.m,r.destroyed,pos.x,pos.y,pos.z,STANCES.stand)?pos:checkpointPos(r,p));Object.assign(p,{stance:'stand',slide:0,slideQueue:0,vy:0,grounded:true,stuckFor:0,unstuckAt:r.time+12,teleport:(p.teleport??0)+1});event(r,'unstuck',{to:p.id,text:'已移至安全位置'});return;
 }
 if(r.paused)return;
 if(msg.a==='talent'){
  const i=Number.isInteger(msg.v)?msg.v:-1;if(i<0||i>=3||p.points<1)return;p.points--;p.build[i]++;if(i===2){p.defense+=7;p.armor+=7;p.max+=3;p.health+=3;}event(r,'notice',{to:p.id,text:`${TALENTS[i]}天赋 +1`});return;
 }
 if(msg.a==='respec'&&checkpoint(r,p)){p.points+=p.build.reduce((a,b)=>a+b,0);p.build=[0,0,0];p.max=100+12*(p.level-1);p.defense=30+3*(p.level-1);p.health=Math.min(p.health,p.max);p.armor=Math.min(p.armor,p.defense);return;}
 if(msg.a==='throwable'){throwNade(r,p,msg.v);return;}
 if(msg.a==='weapon'&&Number.isInteger(msg.v)&&msg.v>=0&&msg.v<3){if(p.weapon!==msg.v){cancelArm(r,p);p.weapon=msg.v;p.reload=0;p.wait=Math.max(p.wait,.18/(1+p.build[0]*.12));}return;}
 if(['jump','slide','reload','use','heal'].includes(msg.a))p.action[msg.a]=true;
}
function event(r,type,more={}){r.ev.push({id:++r.next,type,time:r.time,...more});if(r.ev.length>64)r.ev.shift();}
// 布怪防撞：新地图的小房子墙/掩体/立柱会压到旧的固定出生点上。
// 出生点必须同时满足：不与实心件相交、脚下有同层楼板、且至少存在一个 AI 可行移动方向（否则怪出不来也打不到）。
// 不满足时按确定性环形序列在同层就近寻找合法空位，home 也一并修正，避免回巢到嵌入点。
function safeMobPos(r,pos,kind,h){
 if(kind==='boss')return pos; // bossPos 已按 fits 挑过候选
 const {hx,hz,floors}=topoOf(r),lx=Math.max(2,hx-1),lz=Math.max(2,hz-1);
 const decks=r.world.parts.filter(b=>b.solid&&(b.kind==='deck'||b.kind==='foundation'));
 const onFloor=(x,y,z)=>decks.some(b=>Math.abs(b.y+b.h*.5-y)<.05&&Math.abs(x-b.x)<=b.w*.5-.4&&Math.abs(z-b.z)<=b.d*.5-.4);
 const mobile=(x,y,z)=>[0,.82,-.82,1.45,-1.45].some(a=>{
  const nx=x+Math.sin(a)*3.4/60,nz=z+Math.cos(a)*3.4/60;
  return fits(r.world,r.m,r.destroyed,nx,y,nz,1.58,.39);});
 const ok=(x,y,z)=>fits(r.world,r.m,r.destroyed,x,y,z,h,.39)
  &&fits(r.world,r.m,r.destroyed,x,y,z,1.58,.39)
  &&onFloor(x,y,z)&&mobile(x,y,z);
 const findAt=y=>{
  if(ok(pos.x,y,pos.z))return {x:pos.x,y,z:pos.z};
  for(let ring=1;ring<=12;ring++){
   const n=12+ring*4;
   for(let k=0;k<n;k++){
    const a=k*TAU/n+ring*.37,x=clamp(pos.x+Math.cos(a)*ring*.8,-lx,lx),z=clamp(pos.z+Math.sin(a)*ring*.8,-lz,lz);
    if(ok(x,y,z))return {x,y,z};
   }
  }
  // 挑空/局部小房子的上层楼板只在部分区域，环形近邻不够时按确定性网格覆盖全场。
  for(let gx=-lx;gx<=lx;gx+=2.4)for(let gz=-lz;gz<=lz;gz+=2.4){
   const x=clamp(gx,-lx,lx),z=clamp(gz,-lz,lz);
   if(ok(x,y,z))return {x,y,z};
  }
  return null;
 };
 // 优先同层，再按楼层差从近到远回退，绝不留下悬空错层怪。
 const order=[...new Set([pos.y,...floors])].sort((a,b)=>Math.abs(a-pos.y)-Math.abs(b-pos.y));
 for(const y of order){const p=findAt(y);if(p)return p;}
 return pos;
}
function spawnMob(r,pos,kind,name,elite=false,hint=''){
 const p=safeMobPos(r,pos,kind,mobHeight({kind,elite}));
 const t=tier(r.stage),base=elite?246+46*t:62+16*t,max=base+(kind==='twin'?-42:0),id=`e${++r.next}`;
 const e={id,x:p.x,y:p.y,z:p.z,home:{...p},kind,name,elite,hint,max,hp:max,attack:clamp(1.1+Math.random()*1.2,.5,2.3),cast:0,face:0,ward:0,open:0,order:-1};r.mob[id]=e;return e;
}
// 首领出生点优先用 topo.boss，y 吸附到有效楼层、x/z 收进场地；不合法或落在实心部件内时按拓扑推导候选。
function bossPos(r){
 const {t,hx,hz,floors,mid}=topoOf(r),lx=Math.max(0,hx-2),lz=Math.max(0,hz-2);
 const fix=p=>({x:clamp(p.x,-lx,lx),y:floors.reduce((a,b)=>Math.abs(b-p.y)<Math.abs(a-p.y)?b:a,floors[0]??0),z:clamp(p.z,-lz,lz)});
 const base=fix({x:0,y:mid,z:-19*hz/26}),b=t?.boss;
 const cand=[...(b&&Number.isFinite(b.x)&&Number.isFinite(b.y)&&Number.isFinite(b.z)?[fix(b)]:[]),base];
 for(const f of floors)for(const [dx,dz] of [[0,0],[3,0],[-3,0],[0,3],[0,-3],[6,0],[-6,0]])cand.push(fix({x:base.x+dx,y:f,z:base.z+dz}));
 return cand.find(q=>fits(r.world,r.m,r.destroyed,q.x,q.y,q.z,3.35,1.15))??cand[0];
}
function spawnBoss(r){const e=spawnMob(r,bossPos(r),'boss','断层主宰',true);delete r.mob[e.id];Object.assign(e,{id:'boss',hp:1800,max:1800,phase:1,attack:2.1});r.mob.boss=e;r.boss=true;event(r,'boss',{x:e.x,y:e.y,z:e.z});event(r,'notice',{text:'警告：断层主宰已进入环廊'});}
function drop(r,pos,kind,owner){if(r.mode==='duel'&&kind==='ammo')return;const id=`d${++r.next}`;r.drops[id]={id,x:pos.x,y:pos.y,z:pos.z,kind,owner};}
function randomSupplyPos(r){
 const taken=Object.values(r.drops),people=Object.values(r.players),{levels,floorH,hx,hz,sx,sz}=topoOf(r);
 const lx=Math.max(0,hx-2),lz=Math.max(0,hz-2);
 for(let i=0;i<90;i++){
  const f=r.mode==='duel'?0:Math.floor(Math.random()*levels),y=f*floorH;
  const x=clamp(Math.round((Math.random()*42-21)*sx*2)/2,-lx,lx),z=clamp(Math.round((Math.random()*44-22)*sz*2)/2,-lz,lz);
  if(!fits(r.world,r.m,r.destroyed,x,y,z,STANCES.stand,.6))continue;
  if(Math.abs(support(r.world,r.m,r.destroyed,x,z,y+.06)-y)>.05)continue;
  if(taken.some(d=>Math.hypot(d.x-x,d.z-z)<4.5))continue;
  if(people.some(p=>Math.hypot(p.x-x,p.z-z)<6))continue;
  return {x,y,z};
 }
 return null;
}
function spawnSupplies(r){
 for(const kind of ['health','armor']){
  const pos=randomSupplyPos(r);if(!pos)continue;
  drop(r,pos,kind);
  const mine=Object.values(r.drops).filter(d=>d.kind===kind);while(mine.length>6)delete r.drops[mine.shift().id];
 }
 event(r,'notice',{text:'空投补给已刷新：医疗包与护甲'});
}
function hazard(r,kind,pos,rad,delay,life,damage,extra={}){const id=`h${++r.next}`;r.haz[id]={id,kind,x:pos.x,y:pos.y,z:pos.z,rad,start:r.time+delay,end:r.time+delay+life,damage,next:r.time+delay,...extra};return r.haz[id];}
function cover(r,o,t,max=Infinity){const d=dir(o,t),len=Math.min(distances(o,t),max);return rayWorld(r.world,r.m,r.destroyed,o,d,len);}
function eye(a){return {x:a.x,y:a.y+(a.stance?STANCES[a.stance]-.11:a.kind==='boss'?1.9:1.1),z:a.z};}
function shotRay(p){return {o:eye(p),d:aim(p.yaw,p.pitch)};}
function damagePlayer(r,p,n,attacker=null){if(p.dead||p.down||p.immune>r.time)return;n=Math.max(1,n-(p.level-1)*.52-p.build[2]*.52);const armor=Math.min(p.armor,n*.58);p.armor-=armor;p.health=Math.max(0,p.health-n+armor);event(r,'hurt',{to:p.id});if(p.health>0)return;
 p.armed=null;
 const enemy=attacker&&attacker.team!==p.team;
 if(r.mode==='duel'){
  p.deaths=(p.deaths??0)+1;const other=Object.values(r.players).find(q=>q!==p&&q.team!==p.team);const killer=enemy&&attacker?attacker:other;if(enemy&&attacker)attacker.pvpKills++;
  if(p.deaths>=DUEL.deaths){p.dead=true;p.pvpRespawn=0;r.won=true;r.duelWinner=killer?.team??null;event(r,'death',{x:p.x,y:p.y+.9,z:p.z,name:p.name,elite:false});if(enemy&&attacker)event(r,'kill',{to:attacker.id,x:p.x,y:p.y+.9,z:p.z});event(r,'notice',{text:`${killer?.name??'对手'} 赢得单挑 · ${p.name} 阵亡 ${p.deaths} 次`});return;}
  p.dead=true;p.pvpRespawn=r.time+DUEL.respawn;event(r,'death',{x:p.x,y:p.y+.9,z:p.z,name:p.name,elite:false});if(enemy&&attacker)event(r,'kill',{to:attacker.id,x:p.x,y:p.y+.9,z:p.z});event(r,'notice',{to:p.id,text:`你被击倒 · 阵亡 ${p.deaths}/${DUEL.deaths} · ${DUEL.respawn} 秒后重生`});if(attacker)event(r,'notice',{to:attacker.id,text:`击倒 ${p.name} · 对手阵亡 ${p.deaths}/${DUEL.deaths}`});return;
 }
 if(enemy){attacker.pvpKills++;event(r,'notice',{text:`${attacker.name} 击倒敌队玩家 ${p.name}`});}
 const allies=Object.values(r.players).some(q=>q!==p&&q.team===p.team&&!q.dead&&!q.down);p.pvpRespawn=enemy?r.time+(allies?14:5):0;
 if(allies){p.down=r.time+(enemy?14:20);event(r,'notice',{to:p.id,text:'已倒地，可由同队玩家救援'});}else p.dead=true;
 event(r,'death',{x:p.x,y:p.y+.9,z:p.z,name:p.name,elite:false});if(enemy&&attacker)event(r,'kill',{to:attacker.id,x:p.x,y:p.y+.9,z:p.z});
}
function hurtBlock(r,b,n){if(!b?.hp||r.destroyed[b.id])return;const hp=(r.blocks[b.id]??b.hp)-n;r.blocks[b.id]=hp;if(hp<=0){r.destroyed[b.id]=1;const q=partPosition(b,r.m);event(r,'break',{x:q.x,y:b.y,z:q.z});}}
function xp(r,p,n){if(p.level>=15)return;p.xp+=n;while(p.level<15&&p.xp>=75+22*(p.level-1)){p.xp-=75+22*(p.level-1);p.level++;p.points++;p.max+=12;p.health=Math.min(p.max,p.health+32);p.defense+=3;p.armor=Math.min(p.defense,p.armor+9);event(r,'notice',{to:p.id,text:`等级 ${p.level}！按 Tab 分配天赋`});}}
function kill(r,e,p){
 delete r.mob[e.id];event(r,'death',{x:e.x,y:e.y+.8,z:e.z,name:e.name,elite:e.elite});p.kills++;
 const party=Object.values(r.players);for(const q of party)xp(r,q,e.kind==='boss'?185:e.elite?75:20);
 if(e.kind==='boss'){r.ready=true;event(r,'notice',{text:'断层主宰已击破，回上层终端完成撤离！'});return;}
 if(e.elite){const partner=r.mob[e.twin];if(!partner)r.elites++;for(const q of party){const slot=q.weapon;q.mods[slot]++;event(r,'notice',{to:q.id,text:`获得个人改件：${WEAPONS[slot].short}威力提高`});}drop(r,e,'health');
  if(r.elites>=eliteTotal(r.stage)){if(isFinal(r.stage)&&!r.boss)spawnBoss(r);else if(!isFinal(r.stage))r.ready=true;}}
 else if(Math.random()<.68)drop(r,e,['health','ammo','armor'][Math.floor(Math.random()*3)]);
}
const mobHeight=e=>e.kind==='boss'?3.35:e.kind==='crawler'?.78:e.kind==='twin'?1.9:e.elite?1.98:1.57;
function fire(r,p){
 const w=WEAPONS[p.weapon];if(p.wait>1e-6||p.reload>0)return;
 if(w.mag&&p.ammo[p.weapon]<=0){reload(r,p);return;}if(w.mag)p.ammo[p.weapon]--;
 p.wait=w.delay*(p.stance==='slide'?1/(1+p.build[0]*.055):1);const {o,d}=shotRay(p);
 const n=w.damage*(1+p.mods[p.weapon]*.045);p.fireAt=r.time+.32;
 event(r,'shot',{from:p.id,w:p.weapon,x:o.x,y:o.y,z:o.z});
 if(w.speed){launch(r,o,d,w.range,w.speed,n,p.team,p.id,p.weapon,{precision:p.build[1]});return;}
 resolve(r,{...o,d,team:p.team,owner:p.id,w:2,n,precision:p.build[1],melee:true,slide:p.stance==='slide',assault:p.build[0]},w.range);
}
function launch(r,o,d,range,speed,n,team,owner,w,extra={}){const id=`b${++r.next}`,bubble=team==='monster';r.bullets[id]={id,...o,d,range,speed,n,team,owner,w,born:r.time,...extra,...(bubble?{bubble:true,rad:BUBBLE.radius,speed:BUBBLE.speed}:{})};}
function popBubble(r,b,x=b.x,y=b.y,z=b.z){if(!r.bullets[b.id])return;delete r.bullets[b.id];event(r,'pop',{x,y,z,rad:b.rad??BUBBLE.radius});}
function raySphere(o,d,c,rad,max){const ox=c.x-o.x,oy=c.y-o.y,oz=c.z-o.z,proj=ox*d.x+oy*d.y+oz*d.z;if(proj<-rad||proj>max+rad)return null;const d2=ox*ox+oy*oy+oz*oz-proj*proj;if(d2>rad*rad)return null;const t=proj-Math.sqrt(rad*rad-d2);if(t>max)return null;return Math.max(0,t);}
function enemyFire(r,e,p,n,extra={}){const o=eye(e),a=eye(p),d=dir(o,{...a,y:a.y-.24});launch(r,o,d,28,extra.speed??48,n*.75,'monster',e.id,0,extra);e.fireAt=r.time+.38;event(r,'enemyShot',{x:o.x,y:o.y,z:o.z,kind:e.kind});}
function resolve(r,b,max){
 const o=b,d=b.d,p=r.players[b.owner],closest=rayWorld(r.world,r.m,r.destroyed,o,d,max,b.skip);let at=closest.t,target=null,targetHaz=null,targetBubble=null,player=null,weak=false;
 if(b.team!=='monster')for(const t of Object.values(r.bullets)){if(t.team!=='monster'||t.id===b.id)continue;const hit=raySphere(o,d,t,t.rad??BUBBLE.radius,at);if(hit!==null&&hit<at){at=hit;targetBubble=t;}}
 if(b.team!=='monster')for(const e of Object.values(r.mob)){const h=mobHeight(e),ww=e.kind==='boss'?2.30:e.kind==='crawler'?.95:.94;if(Math.abs(o.x-e.x)>max+ww||Math.abs(o.z-e.z)>max+ww)continue;
  let t=rayBox(o,d,e.x,e.y+h*.46,e.z,ww,h*.94,ww,at);
  if(b.melee&&p&&near(p,e)<2&&Math.abs(p.y-e.y)<.7){const a=dir(o,{x:e.x,y:o.y,z:e.z});if(a.x*d.x+a.z*d.z>.72)t=Math.min(t,near(p,e));}
  if(t<at){at=t;target=e;targetBubble=null;const y=o.y+d.y*t;weak=e.kind==='boss'?y>e.y+1.8&&y<e.y+2.6:y>e.y+h*.70;}}
 if(b.team!=='monster')for(const h of Object.values(r.haz)){if(!h.hp)continue;const t=rayBox(o,d,h.x,h.y+.48,h.z,h.kind==='web'?2.2:.9,1.1,.9,at);if(t<at){at=t;target=null;targetHaz=h;targetBubble=null;}}
 for(const q of Object.values(r.players)){if(q.id===b.owner||q.dead||q.down||q.team===b.team)continue;const hit=playerHit(q,o,d,at,b.team==='monster'?(b.rad??BUBBLE.radius):0);
  if(hit&&hit.t<at){at=hit.t;player=q;target=null;targetHaz=null;targetBubble=null;weak=hit.part.name==='head';b.part=hit.part.name;}}
 const end={x:o.x+d.x*at,y:o.y+d.y*at,z:o.z+d.z*at};let n=b.n;
 if(targetBubble){popBubble(r,targetBubble);return true;}
 if(!b.melee&&!b.bubble&&(player||target||targetHaz||closest.part))event(r,'impact',{...end,team:b.team,dx:d.x,dy:d.y,dz:d.z,short:r.time-b.born<.1});
 if(player){damagePlayer(r,player,n*(b.team==='monster'?1:.63)*(weak&&p?1.28:1),p);if(b.pull){const e=r.mob[b.owner];if(e){const v=dir(player,e);shove(r,player,v.x*2.15,v.z*2.15);}}if(p)event(r,'hit',{to:p.id,...end,n:Math.round(n*.63),weak});return true;}
 if(!target&&!targetHaz&&!closest.part)return false;
 if(targetHaz){targetHaz.hp-=n;if(targetHaz.hp<=0){delete r.haz[targetHaz.id];event(r,'break',{x:targetHaz.x,y:targetHaz.y+.5,z:targetHaz.z});}return true;}
 if(!target){const block=closest.part;if(block?.cable){if(b.melee&&p){hurtBlock(r,block,n);event(r,'notice',{to:p.id,text:r.destroyed[block.id]?'缆绳已切断，检修闸开启':'缆绳受损，再切一刀'});}else if(p)event(r,'notice',{to:p.id,text:'靠近后用刀切开闸门缆绳'});}else if(block){hurtBlock(r,block,b.pierce?130:n);if(b.pierce&&block.hp&&!b.skip){b.skip=block.id;b.n*=.72;return false;}}return true;}
 if(!p)return true;
 const e=target,shield=text=>{event(r,'shield',{to:p.id,text});return true;};
 if(e.kind==='cloneDecoy'){delete r.mob[e.id];event(r,'break',{x:e.x,y:e.y+.9,z:e.z});return true;}
 if(e.kind==='boss'&&((e.phase===2&&!r.m.on)||(e.phase===3&&r.m.ventUntil<r.time)))return shield(e.phase===2?'核心护盾：切换上层供电':'核心护盾：打开地下泄压阀');
 const facing=(Math.sin(e.face)*d.x+Math.cos(e.face)*d.z)*-1;if(e.kind==='shield'&&facing>.23&&e.open<r.time)return shield('正面护盾，绕侧面');
 if(e.kind==='reflect'&&e.ward>r.time){if(!b.melee)launch(r,end,{x:-d.x,y:-d.y,z:-d.z},22,56,11.25,'monster',e.id,0);return shield('折镜反射：闪避反弹弹丸');}
 if(e.kind==='twin'&&((Math.floor(r.time/3)%2===0)===!!e.shadow)&&r.mob[e.twin])return shield('双生护盾：攻击另一具身体');
 if(e.ward>r.time)n*=.44;if(weak)n*=1.55+b.precision*.09;if(b.melee&&b.slide)n*=1+b.assault*.08;
 if(e.open>r.time)n*=1.27;if(e.kind==='molten'&&r.m.on)n*=1.28;if(e.kind==='eel'&&r.m.on)n*=1.15;
 e.hp-=n;e.hit=r.time+.28;if(['summon','link'].includes(e.kind)&&e.cast>0){e.cast=0;e.attack=r.time+2.5;}
 event(r,'hit',{to:p.id,...end,n:Math.round(n),weak});if(e.hp<=0)kill(r,e,p);
 else if(e.kind==='boss')bossPhase(r,e);
 return true;
}
function stepBullets(r,dt){for(const b of Object.values(r.bullets)){if(!r.bullets[b.id]||b.born>=r.time)continue;const run=Math.min(b.speed*dt,b.range);if(run<=0||resolve(r,b,run)){if(b.team==='monster'&&r.bullets[b.id])popBubble(r,b);else delete r.bullets[b.id];continue;}b.x+=b.d.x*run;b.y+=b.d.y*run;b.z+=b.d.z*run;b.range-=run;if(b.range<.001){if(b.team==='monster'&&r.bullets[b.id])popBubble(r,b);else delete r.bullets[b.id];}}}
function reload(r,p){const w=WEAPONS[p.weapon];if(p.reload<=0&&w.mag&&p.ammo[p.weapon]<w.mag&&(r.mode==='duel'||p.stock[p.weapon]>0))p.reload=w.reload;}
function use(r,p){if(p.interact>r.time||p.latch>r.time)return;p.interact=r.time+.4;p.hand=r.time+1.35;
 const allies=Object.values(r.players).filter(q=>q!==p&&q.team===p.team&&q.down&&!q.dead&&distances(p,q)<2.4).sort((a,b)=>distances(a,p)-distances(b,p));
 if(allies.length){const q=allies[0];q.down=0;q.pvpRespawn=0;q.health=q.max*.42;q.immune=r.time+2.6;event(r,'notice',{text:`${p.name} 救起了 ${q.name}`});return;}
 const pad=r.world.pads.filter(b=>distances(b,p)<2.45).sort((a,b)=>distances(a,p)-distances(b,p))[0];
 if(pad){
  if(pad.type==='exit'){
   if(isFinal(r.stage)||r.stage+1>=STAGE_COUNT){if(!r.ready){event(r,'notice',{to:p.id,text:r.boss?'首领尚未击破':`还需击破 ${Math.max(0,eliteTotal(r.stage)-r.elites)} 只精英以引出首领`});return;}
    r.won=true;event(r,'notice',{text:'撤离成功，全部战区已清除'});return;}
   startStage(r,r.stage+1);return;}
  if(pad.type==='main'){r.m.on=!r.m.on;event(r,'notice',{text:`${pad.label}：${r.m.on?'已启用':'已复位'}`});return;}
  if(pad.type==='vent'){r.m.ventUntil=r.time+16;event(r,'notice',{text:'泄压完成，核心暴露 16 秒'});return;}
  if(pad.type==='supply'){if((p.supply??-99)>r.time-22){event(r,'notice',{to:p.id,text:'补给终端正在恢复'});return;}p.supply=r.time;p.kit=Math.min(5,p.kit+1);p.armor=p.defense;p.stock[0]=Math.max(p.stock[0],62);p.stock[1]=Math.max(p.stock[1],18);event(r,'notice',{to:p.id,text:'已补给弹药、护甲和血包'});return;}
 }
 const cart=r.world.parts.find(b=>b.move==='cart'&&Math.abs(b.y-.66-p.y)<1&&near(partPosition(b,r.m),p)<2.2);
 if(cart){const next=clamp(partPosition(cart,r.m).x+(Math.sin(p.yaw)>0?-1:1)*1.5,-12,12);r.m.carts[cart.id]=next;event(r,'notice',{to:p.id,text:'已推移钢盾车'});}
}
function pick(r,p){for(const [id,d] of Object.entries(r.drops)){if((d.owner&&d.owner!==p.id)||distances(p,d)>1.22)continue;
 if(d.kind==='health'){if(p.kit>=5)continue;p.kit++;}else if(d.kind==='ammo'){if(p.stock[0]>=150&&p.stock[1]>=60)continue;p.stock[0]=Math.min(150,p.stock[0]+31);p.stock[1]=Math.min(60,p.stock[1]+9);}
 else{if(p.armor>=p.defense)continue;p.armor=Math.min(p.defense,p.armor+24);}delete r.drops[id];event(r,'pickup',{to:p.id,text:{health:'医疗包',ammo:'弹药',armor:'护甲片'}[d.kind]});}}
function shove(r,p,dx,dz){const x=p.x+dx,z=p.z+dz;if(fits(r.world,r.m,r.destroyed,x,p.y,z,STANCES[p.stance])){p.x=x;p.z=z;}}
function melee(r,e,p,n){event(r,'swing',{x:e.x,y:e.y+1,z:e.z,kind:e.kind});if(near(e,p)<2.24&&!cover(r,eye(e),eye(p)).part)damagePlayer(r,p,n);}
function castSkill(r,e,p){
 const k=e.kind,n=13+tier(r.stage)*3,loc={x:p.x,y:p.y,z:p.z},dx=p.x-e.x,dz=p.z-e.z,dd=Math.hypot(dx,dz)||1,clear=!cover(r,eye(e),eye(p)).part;
 switch(k){
 case 'charge': case 'eel': if(k==='eel'&&r.m.on){melee(r,e,p,n);break;}e.dash={x:dx/dd,z:dz/dd,end:r.time+.63};break;
 case 'shield': e.open=r.time+1.8;melee(r,e,p,n+5);break;
 case 'web':hazard(r,'web',loc,2.1,.22,8,0,{hp:55});break;
 case 'summon':for(const j of [-1,1]){const pos={x:e.x+j*1.28,y:e.y,z:e.z+1};if(fits(r.world,r.m,r.destroyed,pos.x,pos.y,pos.z,1))spawnMob(r,pos,'crawler','哨音小怪').expires=r.time+26;}break;
 case 'crane':hazard(r,'crane',loc,3,.95,.48,n+12);break;
 case 'shock':if(!r.m.on){for(const x of [-11,11])hazard(r,'shock',{x,y:0,z:-9},5.8,.8,.36,n+8);}else hazard(r,'shock',loc,2.2,.65,.35,n);break;
 case 'fan':e.open=r.time+2.5;hazard(r,'fan',e,10,.45,.25,n,{angle:e.face,cone:.55,los:true});break;
 case 'mines':for(const j of [-1,1])hazard(r,'mine',{x:p.x+j*1.6,y:p.y,z:p.z+(j===1?1.5:-.4)},1.65,1,12,n+7,{hp:36,one:true});break;
 case 'push':if(!r.m.on)hazard(r,'push',e,15,.48,.30,n,{angle:e.face,cone:.55,los:true,force:2.4});break;
 case 'hook':if(clear)enemyFire(r,e,p,n,{pull:true,speed:40});break;
 case 'leap':{const h=hazard(r,'leap',loc,3.2,.72,.48,n+8,{force:1.4});h.leaper=e.id;e.leapAt=h.start;break;}
 case 'flame':hazard(r,'flame',e,9,.42,2.25,n*.45,{angle:e.face,cone:.58,los:true});break;
 case 'link':{const ally=Object.values(r.mob).filter(q=>q!==e&&q.elite&&Math.abs(q.y-e.y)<.7).sort((a,b)=>near(a,e)-near(b,e))[0];(ally??e).ward=r.time+5;if(ally)event(r,'beam',{x:e.x,y:e.y+1,z:e.z,ex:ally.x,ey:ally.y+1,ez:ally.z});break;}
 case 'molten':for(let i=0;i<4;i++){const a=i*Math.PI*.5;hazard(r,'magma',{x:p.x+Math.cos(a)*2.6,y:p.y,z:p.z+Math.sin(a)*2.6},2.05,.85,4,n*.48);}if(r.m.on)e.open=r.time+2.8;break;
 case 'clone':{const q=spawnMob(r,{x:e.x,y:e.y,z:e.z},'cloneDecoy','镜步者·残影');q.expires=r.time+5;for(const ss of [-1,1]){const x=e.x+ss*4;if(fits(r.world,r.m,r.destroyed,x,e.y,e.z,1.8)){e.x=x;break;}}break;}
 case 'pierce':enemyFire(r,e,p,n,{pierce:true,speed:64});break;
 case 'silence':hazard(r,'silence',loc,4,.7,5,0);break;
 case 'flank':for(const side of [-1,1]){const x=p.x+side*6,z=p.z-2;if(fits(r.world,r.m,r.destroyed,x,p.y,z,1.8)){e.x=x;e.z=z;hazard(r,'leap',e,2,.65,.3,n);break;}}break;
 case 'reflect':e.ward=r.time+2.6;break;
 case 'gravity':hazard(r,'gravity',loc,6,.7,6,n*.24,{hp:75,force:-1.25});break;
 case 'lock':r.m.lockSide=p.x<0?-1:1;r.m.lockUntil=r.time+6;event(r,'notice',{text:'一侧楼梯入口暂锁，另一侧可通行'});hazard(r,'lock',loc,2.3,.55,.4,n);break;
 case 'twin':hazard(r,'link',loc,2.64,e.shadow?.85:.45,.36,n);break;
 case 'demolish':{const b=r.world.parts.filter(b=>b.hp&&partActive(b,r.m,r.destroyed)&&Math.abs(b.y-p.y)<2).sort((a,b)=>near(partPosition(a,r.m),p)-near(partPosition(b,r.m),p))[0];const q=b?{...partPosition(b,r.m),y:p.y}:loc;hazard(r,'demolish',q,3.1,1.95,.48,n+9,{hp:63,block:b?.id});break;}
 case 'latch':{const q=Object.values(r.players).filter(q=>!q.dead&&!q.down&&q.hand>r.time).sort((a,b)=>near(a,e)-near(b,e))[0]??p;hazard(r,'latch',q,2.35,.65,2,0);break;}
 case 'boss':{const phase=e.phase,topo=topoOf(r);if(phase===1)hazard(r,'crane',loc,4.5,1,.5,31,{force:1.8});if(phase===2)for(const x of [-13,-6,0,6,13])hazard(r,'sweep',{x,y:topo.mid,z:-4},1.7,.65+(x+13)*.10,.36,32,{long:23*topo.hz/26});if(phase===3)for(const q of Object.values(r.players).filter(q=>!q.dead&&!q.down))hazard(r,'magma',q,3.7,.82,3.3,22);break;}
 default: if(k==='crawler')melee(r,e,p,n+2);else if(clear)enemyFire(r,e,p,n*.75);
 }
}
function stepMob(r,e,dt){
 if(e.expires&&e.expires<r.time){delete r.mob[e.id];return;}if(e.kind==='cloneDecoy')return;if(e.stunUntil>r.time){e.cast=0;return;}
 const party=Object.values(r.players).filter(p=>!p.dead&&!p.down&&(e.kind==='boss'||Math.abs(e.y-p.y)<1.25));
 const p=party.sort((a,b)=>distances(a,e)-distances(b,e))[0];if(!p||near(p,e)>((e.kind==='boss')?70:24)){e.cast=0;return;}
 const dist=near(p,e),k=e.kind;e.face=flat(e,p);const same=Math.abs(e.y-p.y)<1.3;
 if(e.dash){if(e.dash.end<r.time){delete e.dash;return;}const x=e.x+e.dash.x*dt*13,z=e.z+e.dash.z*dt*13;
  const b=r.world.parts.find(b=>b.hp&&partActive(b,r.m,r.destroyed)&&Math.abs(e.y+.7-b.y)<1.2&&Math.abs(x-partPosition(b,r.m).x)<b.w*.5+.32&&Math.abs(z-partPosition(b,r.m).z)<b.d*.5+.32);if(b)hurtBlock(r,b,150);
  if(fits(r.world,r.m,r.destroyed,x,e.y,z,1.6)){e.x=x;e.z=z;}else{delete e.dash;e.open=r.time+1.4;}
  if(near(e,p)<1.5){damagePlayer(r,p,24+tier(r.stage)*3);delete e.dash;}return;}
 if(e.cast>0){if(r.time>=e.cast){e.cast=0;castSkill(r,e,p);const t=tier(r.stage);e.attack=r.time+(k==='boss'?3.3:clamp(e.elite?4.4-t*.28:2.2-t*.13,.85,4.4))+Math.random()*.55;}return;}
 const los=!cover(r,eye(e),eye(p)).part, close=['charge','shield','crawler','eel'].includes(k);
 if(r.time>=e.attack&&(k==='boss'||(same&&dist<(close?(k==='charge'||k==='eel'?8:2.3):18)&&(los||['crane','shock','mines','leap','flank','gravity','lock','demolish'].includes(k))))){e.cast=r.time+(e.elite?.55:.22);return;}
 if(k==='boss'||!same||dist<(close?1.35:los?7:2.5))return;
 const speed=clamp((close?3.4:2.3)+tier(r.stage)*.20,1,5.2);
 for(const a of [0,.82,-.82,1.45,-1.45]){const x=e.x+Math.sin(e.face+a)*speed*dt,z=e.z+Math.cos(e.face+a)*speed*dt;
  if(!fits(r.world,r.m,r.destroyed,x,e.y,z,1.58,.39))continue;
  if(r.world.stairs.some(s=>s.level+1===floorOf(e.y,r.world.topo?.levels??3)&&Math.abs(x-s.x)<s.w/2+.4&&z>s.end&&z<s.start))continue;
  if(Object.values(r.mob).some(q=>q!==e&&Math.abs(e.y-q.y)<1&&Math.hypot(x-q.x,z-q.z)<.65&&Math.hypot(x-q.x,z-q.z)<near(e,q)))continue;
  e.x=x;e.z=z;break;
 }
}
function bossPhase(r,e){
 if(e.kind!=='boss')return;
 if(e.phase===1&&e.hp<=e.max*.66){e.phase=2;e.hp=e.max*.66;r.m.on=false;event(r,'notice',{text:'阶段二：启动上层供电面板，解除核心护盾'});}
 else if(e.phase===2&&e.hp<=e.max*.32){e.phase=3;e.hp=e.max*.32;r.m.ventUntil=0;event(r,'notice',{text:'阶段三：去地下泄压，核心只暴露 16 秒'});}
}
function cancelArm(r,p){
 if(!p.armed)return false;
 const armed=p.armed;p.armed=null;p.nades[armed.i]=(p.nades[armed.i]??0)+1;
 event(r,'disarm',{from:p.id,i:armed.i,kind:NADES[armed.i].kind});return true;
}
function throwNade(r,p,v){
 if(v===-1||v==='cancel'){cancelArm(r,p);return;}
 const i=Number.isInteger(v)?v:-1;if(i<0||i>=NADES.length)return;
 const def=NADES[i];
 if(p.armed){
  if(p.armed.i!==i){event(r,'notice',{to:p.id,text:`手中${NADES[p.armed.i].short}已拉线，先投出再切换`});return;}
  const armed=p.armed;p.armed=null;
  const o=eye(p),a=aim(p.yaw,p.pitch),sp=def.speed,id=`n${++r.next}`;r.nades??={};
  r.nades[id]={id,i,kind:def.kind,owner:p.id,team:p.team,x:o.x+a.x*.4,y:o.y+a.y*.4-.08,z:o.z+a.z*.4,vx:a.x*sp,vy:a.y*sp+def.up,vz:a.z*sp,fuseAt:armed.fuseAt,born:r.time};
  p.wait=Math.max(p.wait,.28);
  event(r,'throw',{from:p.id,x:o.x,y:o.y,z:o.z,w:i,kind:def.kind});
  return;
 }
 if((p.nades?.[i]??0)<=0){event(r,'notice',{to:p.id,text:`${def.name}已用尽`});return;}
 p.nades[i]--;
 p.armed={i,fuseAt:r.time+def.fuse};
 event(r,'arm',{from:p.id,i,kind:def.kind,x:p.x,y:p.y+1.2,z:p.z});
}
function explode(r,def,pos,owner,opt={}){
 const kind=def.kind,src={x:pos.x,y:pos.y,z:pos.z};
 event(r,'boom',{x:src.x,y:src.y,z:src.z,kind,rad:def.radius,inHand:!!opt.inHand,owner:owner?.id??null});
 if(kind==='frag'){
  const fall=d=>1-clamp((d-1)/def.radius,0,1)*.72;
  for(const q of Object.values(r.players)){
   if(q.dead||q.down)continue;
   const d=Math.hypot(q.x-src.x,q.y+1-src.y,q.z-src.z);if(d>def.radius)continue;
   const dmg=Math.max(8,def.damage*fall(d))*(q===owner?.72:1);
   damagePlayer(r,q,dmg,owner&&owner.team!==q.team?owner:null);
  }
  for(const e of Object.values(r.mob)){
   if(!r.mob[e.id])continue;const h=mobHeight(e),d=Math.hypot(e.x-src.x,e.y+h*.45-src.y,e.z-src.z);
   if(d>def.radius+h*.6)continue;
   const dmg=Math.max(8,def.damage*fall(d))*(e.kind==='boss'?.55:e.kind==='twin'?.5:1);
   e.hp-=dmg;e.hit=r.time+.28;
   if(owner)event(r,'hit',{to:owner.id,x:e.x,y:e.y+h*.62,z:e.z,n:Math.round(dmg),weak:false});
   if(e.hp<=0){if(owner)kill(r,e,owner);else delete r.mob[e.id];}else bossPhase(r,e);
  }
  for(const b of r.world.parts){if(!b.hp||!partActive(b,r.m,r.destroyed))continue;const q=partPosition(b,r.m);if(Math.hypot(q.x-src.x,b.y-src.y,q.z-src.z)<=def.radius)hurtBlock(r,b,def.damage*1.5);}
  for(const h of Object.values(r.haz)){if(h.hp&&Math.hypot(h.x-src.x,h.y+.5-src.y,h.z-src.z)<=def.radius){delete r.haz[h.id];event(r,'break',{x:h.x,y:h.y+.5,z:h.z});}}
  return;
 }
 if(kind==='fire'){
  const gy=support(r.world,r.m,r.destroyed,src.x,src.z,src.y+.4);
  hazard(r,'fire',{x:src.x,y:gy>-4?gy+.03:src.y,z:src.z},def.radius,0,def.duration,def.damage,{owner:owner?.id,team:owner?.team});
  return;
 }
 if(kind==='flash'){
  event(r,'flash',{x:src.x,y:src.y,z:src.z,rad:def.radius});
  for(const q of Object.values(r.players)){
   if(q.dead||q.down)continue;const d=distances(q,{x:src.x,y:src.y,z:src.z});if(d>def.radius)continue;
   if(cover(r,src,eye(q),def.radius).part)continue;
   const dur=clamp(def.duration*(1-.55*d/def.radius),1.1,def.duration);q.blindUntil=Math.max(q.blindUntil??0,r.time+dur);
  }
  for(const e of Object.values(r.mob)){
   if(!r.mob[e.id]||e.kind==='cloneDecoy')continue;if(Math.hypot(e.x-src.x,e.y+1-src.y,e.z-src.z)>def.radius)continue;
   e.stunUntil=Math.max(e.stunUntil??0,r.time+def.stun);e.cast=0;
  }
 }
}
function detonateNade(r,n){const def=NADES[n.i];if(!r.nades?.[n.id])return;delete r.nades[n.id];explode(r,def,{x:n.x,y:n.y,z:n.z},r.players[n.owner]??null,{});}
function stepNades(r,dt){
 for(const n of Object.values(r.nades??{})){
  if(!r.nades[n.id])continue;
  if(r.time>=n.fuseAt){detonateNade(r,n);continue;}
  const def=NADES[n.i];n.vy-=18*dt;
  const speed=Math.hypot(n.vx,n.vy,n.vz),steps=clamp(Math.ceil(speed*dt/.22),1,6),sd=dt/steps;
  let det=false;
  for(let s=0;s<steps&&!det;s++){
   for(const ax of ['x','y','z']){
    const v=n['v'+ax];if(Math.abs(v)<1e-5)continue;
    const delta=v*sd,dirv={x:0,y:0,z:0};dirv[ax]=Math.sign(delta);
    const hit=rayWorld(r.world,r.m,r.destroyed,n,dirv,Math.abs(delta));
    if(hit.t<=Math.abs(delta)&&hit.part){
     if(def.kind!=='frag'){det=true;break;}
     n[ax]+=dirv[ax]*Math.max(0,hit.t-.02);
     if(ax==='y'){n.vy=Math.max(0,Math.abs(n.vy)*.34);n.vx*=.68;n.vz*=.68;if(Math.abs(n.vy)<.5)n.vy=0;}
     else n['v'+ax]=-v*.46;
    }else n[ax]+=delta;
   }
   if(!det&&def.kind==='frag'){
    const floor=rayWorld(r.world,r.m,r.destroyed,n,{x:0,y:-1,z:0},.16);
    if(floor.part&&floor.t<.16){n.vx*=Math.max(0,1-6*sd);n.vz*=Math.max(0,1-6*sd);}
   }
  }
  if(det||r.time>=n.fuseAt||n.y<-4)detonateNade(r,n);
 }
}
function applyHazards(r,active){
 for(const [id,h] of Object.entries(r.haz)){
  if(r.time>h.end){delete r.haz[id];continue;}if(r.time<h.start)continue;
  if(!h.done){h.done=true;if(h.block){const b=r.world.parts.find(b=>b.id===h.block);hurtBlock(r,b,300);}if(h.leaper){const e=r.mob[h.leaper];if(e&&fits(r.world,r.m,r.destroyed,h.x,h.y,h.z,1.8)){e.x=h.x;e.y=h.y;e.z=h.z;e.open=r.time+1;}}}
  const pulse=r.time>=h.next;if(pulse)h.next=r.time+.61;
  for(const p of active){if(Math.abs(p.y-h.y)>1.15)continue;const inside=h.long?Math.abs(p.x-h.x)<h.rad&&Math.abs(p.z-h.z)<h.long:near(p,h)<h.rad;if(!inside)continue;
   if(h.cone&&Math.cos(flat(h,p)-h.angle)<Math.cos(h.cone))continue;if(h.los&&cover(r,{x:h.x,y:h.y+1,z:h.z},eye(p)).part)continue;
   if(h.kind==='web')p.slow=true;if(h.kind==='silence')p.silenced=true;if(h.kind==='latch'){p.latch=r.time+.28;p.hand=0;}
   if(pulse){if(h.damage)damagePlayer(r,p,h.damage);if(h.force){const dq=dir(h,p);shove(r,p,dq.x*h.force,dq.z*h.force);}if(h.one){delete r.haz[id];event(r,'break',{x:h.x,y:h.y+.3,z:h.z});break;}}
  }
  if(h.kind==='fire'&&pulse){
   const owner=r.players[h.owner]??null;
   for(const e of Object.values(r.mob)){if(!r.mob[e.id])continue;if(Math.abs(e.y-h.y)>1.35||near(e,h)>h.rad+.35)continue;e.hp-=h.damage;e.hit=r.time+.2;if(e.hp<=0){if(owner)kill(r,e,owner);else delete r.mob[e.id];}else bossPhase(r,e);}
  }
 }
}
// 机关环境伤害：前 5 关逐点保留原硬编码判定；第 6-50 关按 STAGES[stage].mechanic
// 与世界中实际的 lava/beam 装饰件（含 whenOn/whenOff 显隐）判定，使新机关真正生效。
function environmentDamage(r,p,mech){
 // 地面判定带宽与中层高度都由 topo.floorH 推导（旧场地 floorH=4 时分别等于 .9 与 4），不按 stage 索引写死层数。
 const {floorH,mid}=topoOf(r);
 if(r.stage===2){if(!r.m.on&&p.y<floorH*.225&&Math.abs(p.z+11)<5&&Math.abs(Math.abs(p.x)-10)<4.5)damagePlayer(r,p,8);return;}
 if(r.stage===3){if(Math.abs(p.y-mid)<.8&&Math.abs(p.z+10)<12&&Math.abs(p.x-(r.m.on?9:-9))<1.4&&r.time%3>1.8)damagePlayer(r,p,12);return;}
 if(mech!=='lava'&&mech!=='beam')return;
 for(const b of r.world.parts){
  if(b.solid||b.kind!==mech||!partActive(b,r.m,r.destroyed))continue;
  const q=partPosition(b,r.m);
  if(Math.abs(p.y-b.y)>1)continue;
  if(mech==='beam'&&(r.time%3<=1.8||Math.sign(q.x)!==(r.m.on?1:-1)))continue;
  if(Math.abs(p.x-q.x)>(mech==='beam'?1.4:b.w*.5)||Math.abs(p.z-q.z)>b.d*.5)continue;
  damagePlayer(r,p,mech==='beam'?12:8);break;
 }
}
export function tick(r,dt){
 if(r.paused||r.retry||r.won)return;r.time+=dt;r.nades??={};
 const list=Object.values(r.players);if(!list.length)return;
 const mech=r.mode==='duel'?'none':mechanicOf(r.stage);
 if(r.m.lockUntil<r.time)r.m.lockSide=0;
 // 导轨：按世界是否含 move:'rail' 部件驱动（等价于旧 stage 0/2），新关卡的导轨件也能真正移动；
 // 冷却/换向机关启用（m.on）时按 mechanic 停轨，前 5 关行为不变。
 if(r.mode!=='duel'&&r.railPart){const stopOn=r.stage===2||(r.stage>=5&&mech==='rail');if(!(r.m.on&&stopOn)){const a=Math.sin(r.time*.42);r.m.railX=a*11;}}
 if(r.supplyAt&&r.time>=r.supplyAt){r.supplyAt=r.time+DUEL.supplyEvery;spawnSupplies(r);}
 for(const p of list){p.slow=false;p.silenced=false;if(p.pvpRespawn&&p.pvpRespawn<=r.time){resetPlayer(r,p);p.teleport=(p.teleport??0)+1;event(r,'notice',{to:p.id,text:r.mode==='duel'?`已重生 · ${DUEL.immune} 秒无敌`:'已在本队检查点重生'});}else if(p.down&&p.down<r.time){p.down=0;p.dead=true;}}
 const active=list.filter(p=>!p.dead&&!p.down);if(r.mode!=='duel'&&!active.length&&!list.some(p=>p.pvpRespawn>r.time)){r.retry=true;r.paused=false;event(r,'notice',{text:'小队失去战斗能力，重试检查点'});return;}
 applyHazards(r,active);
 for(const p of active){if(p.dead||p.down)continue;
  if((p.last??0)+.55<r.time)p.input=cleanInput();const i=p.input,a=p.action;p.action={};
  const stage=r.stage;
  if(p.armed&&r.time>=p.armed.fuseAt){const armed=p.armed;p.armed=null;explode(r,NADES[armed.i],{x:p.x,y:p.y+1.15,z:p.z},p,{inHand:true});if(p.dead||p.down)continue;}
  if(a.use)use(r,p);if(stage!==r.stage||r.won)return;
  if(a.heal&&p.kit>0&&p.health<p.max){p.kit--;p.health=Math.min(p.max,p.health+52+p.build[2]*4);event(r,'pickup',{to:p.id,text:'使用医疗包'});}
  p.wait=Math.max(0,p.wait-dt);if(p.reload>0){p.reload=Math.max(0,p.reload-dt);if(p.reload===0){const j=p.weapon;if(r.mode==='duel')p.ammo[j]=WEAPONS[j].mag;else{const n=Math.min(p.stock[j],WEAPONS[j].mag-p.ammo[j]);p.ammo[j]+=n;p.stock[j]-=n;}}}
  const ox=p.x,oz=p.z;
  if(a.reload)reload(r,p);locomotion(p,{...i,jump:a.jump,slide:a.slide},dt,r.world,r.m,r.destroyed);if((i.fire||a.trigger)&&!p.armed)fire(r,p);pick(r,p);
  p.stuckFor=(i.x||i.z)&&Math.abs(p.x-ox)+Math.abs(p.z-oz)<.007?(p.stuckFor??0)+dt:0;
  if(p.stance==='stand'&&p.grounded&&(p.safeAt??0)<r.time&&fits(r.world,r.m,r.destroyed,p.x,p.y,p.z,STANCES.stand,.5)){p.safeAt=r.time+.38;p.safe={x:p.x,y:p.y,z:p.z};}
  if(p.y<-.4){Object.assign(p,checkpointPos(r,p),{vy:0,grounded:true,teleport:(p.teleport??0)+1});damagePlayer(r,p,9);}
  if((p.envAt??0)<r.time){p.envAt=r.time+.65;environmentDamage(r,p,mech);}
 }
 stepNades(r,dt);stepBullets(r,dt);for(const e of Object.values(r.mob))if(r.mob[e.id])stepMob(r,e,dt);
}
export function snapshot(r,id){
 return {t:'state',you:id,code:r.code,mode:r.mode,stage:r.stage,...(r.mode==='duel'?{duelMap:r.duelMap}:{}),time:r.time,elites:r.elites,boss:r.boss,ready:r.ready,retry:r.retry,won:r.won,duelWinner:r.duelWinner??null,supplyAt:r.supplyAt??0,paused:r.paused,m:r.m,destroyed:r.destroyed,players:Object.values(r.players).map(p=>{
 const {id,name,team,pvpKills,deaths,pvpRespawn,teleport,fireAt,immune,x,y,z,yaw,pitch,health,max,armor,defense,energy,stance,down,dead,level,xp,points,build,weapon,ammo,stock,kit,seq,kills,mods,vote,reload,nades,armed,blindUntil}=p;
 return {id,name,team,pvpKills,deaths,pvpRespawn,teleport,fireAt,immune,x,y,z,yaw,pitch,health,max,armor,defense,energy,stance,down,dead,level,xp,points,build,weapon,ammo,stock,kit,seq,kills,mods,vote,reload,nades,armed,blindUntil};}),mob:Object.values(r.mob).map(({id,x,y,z,kind,name,elite,max,hp,face,cast,hit,ward,phase,twin,shadow,open,fireAt,dash,leapAt})=>({id,x,y,z,kind,name,elite,max,hp,face,cast,hit,ward,phase,twin,shadow,open,fireAt,dash:!!dash,leapAt})),bullets:Object.values(r.bullets).map(({id,x,y,z,d,speed,team,w,born})=>({id,x,y,z,d,speed,team,w,born})),nades:Object.values(r.nades??{}).map(({id,i,kind,x,y,z,vx,vy,vz,fuseAt,owner})=>({id,i,kind,x,y,z,vx,vy,vz,fuseAt,owner})),drops:Object.values(r.drops),haz:Object.values(r.haz).map(({id,kind,x,y,z,rad,start,end,long,angle,cone,hp})=>({id,kind,x,y,z,rad,start,end,long,angle,cone,hp})),ev:r.ev.filter(e=>!e.to||e.to===id).slice(-24)};
}
